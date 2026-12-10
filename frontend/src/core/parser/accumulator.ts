// 줄 하나를 JSON.parse한 직후 3.3 화이트리스트 필드만 꺼내 모은다(3.2-3, 3.3).
// 파싱한 객체와 줄 문자열은 addLine()이 끝나면 어디에서도 참조하지 않는다.
// 본문 텍스트, thinking, 도구 결과 본문, 이미지는 길이나 개수만 숫자로 남긴다.

import {
  baseName,
  countChars,
  isObject,
  safeEntrypoint,
  safeId,
  safeModel,
  safeToolName,
  safeTypeKey,
  safeVersion,
  summarizeCommand,
  toCount,
  toPathRef,
  toTimestamp,
  type JsonObject,
} from './sanitize';
import type { Call, Chain, Compaction, ParsedSession, ToolUse, Usage } from './types';

const SYNTHETIC_MODEL = '<synthetic>';
const SUBAGENT_FILE_RE = /^agent-.*\.jsonl$/i;

function emptyChain(): Chain {
  return { calls: [], toolResults: [], compactions: [] };
}

function readUsage(value: unknown): Usage {
  const usage = isObject(value) ? value : {};
  return {
    input: toCount(usage.input_tokens) ?? 0,
    cacheRead: toCount(usage.cache_read_input_tokens) ?? 0,
    cacheCreation: toCount(usage.cache_creation_input_tokens) ?? 0,
    output: toCount(usage.output_tokens) ?? 0,
  };
}

function readToolUse(block: JsonObject): ToolUse | null {
  const id = safeId(block.id);
  if (id === null) return null;
  const input = isObject(block.input) ? block.input : {};
  const name = safeToolName(block.name);
  return {
    id,
    name,
    // NotebookEdit는 notebook_path를 쓴다. R2에서 같은 경로 수정 여부를 볼 때 필요하다.
    path: toPathRef(input.file_path) ?? toPathRef(input.notebook_path),
    offset: toCount(input.offset),
    limit: toCount(input.limit),
    command: name === 'Bash' ? summarizeCommand(input.command) : null,
  };
}

export class SessionAccumulator {
  private readonly fileName: string;
  private nextSeq = 0;
  private lastLineFailed = false;
  private parseFailedLines = 0;
  private readonly ignoredRecords: Record<string, number> = {};
  private readonly recordCounts = { assistant: 0, user: 0 };
  private entrypoint: string | null = null;
  private version: string | null = null;
  private readonly main = emptyChain();
  private readonly sidechain = emptyChain();
  private readonly callsById = new Map<string, Call>();
  private readonly excludedIds = new Set<string>();
  private readonly seenToolResults = new Set<string>();
  private cost: ParsedSession['cost'] = null;
  private readonly excluded = { synthetic: 0, apiError: 0 };
  private sawMainAssistant = false;

  constructor(fileName: string) {
    this.fileName = baseName(fileName);
  }

  addLine(line: string): void {
    const seq = this.nextSeq++;
    // 실패한 줄이 마지막 줄이 아니었다는 것이 확정되면 그때 실패 수에 더한다(3.2-4).
    if (this.lastLineFailed) {
      this.parseFailedLines++;
      this.lastLineFailed = false;
    }
    let record: unknown;
    try {
      record = JSON.parse(line);
    } catch {
      // 오류 메시지에 줄 내용이 들어 있으므로 메시지는 읽지도 남기지도 않는다(6절 2).
      this.lastLineFailed = true;
      return;
    }
    this.extract(record, seq);
  }

  finish(): ParsedSession {
    const sawAssistant = this.recordCounts.assistant > 0;
    return {
      fileName: this.fileName,
      lineCount: this.nextSeq,
      parseFailedLines: this.parseFailedLines,
      truncatedTail: this.lastLineFailed,
      ignoredRecords: { ...this.ignoredRecords },
      recordCounts: { ...this.recordCounts },
      entrypoint: this.entrypoint,
      version: this.version,
      main: this.main,
      sidechain: this.sidechain,
      cost: this.cost,
      excluded: { ...this.excluded },
      isSubagentFile: SUBAGENT_FILE_RE.test(this.fileName) || (sawAssistant && !this.sawMainAssistant),
    };
  }

  private extract(record: unknown, seq: number): void {
    if (!isObject(record)) {
      this.ignore('unknown');
      return;
    }
    switch (record.type) {
      case 'assistant':
        this.onAssistant(record, seq);
        return;
      case 'user':
        this.onUser(record, seq);
        return;
      case 'system':
        if (record.subtype === 'compact_boundary') this.onCompactBoundary(record, seq);
        else this.ignore(`system:${safeTypeKey(record.subtype)}`);
        return;
      case 'cost-state':
        this.onCostState(record);
        return;
      default:
        this.ignore(safeTypeKey(record.type));
    }
  }

  private ignore(key: string): void {
    this.ignoredRecords[key] = (this.ignoredRecords[key] ?? 0) + 1;
  }

  private noteSessionInfo(record: JsonObject): void {
    if (this.entrypoint === null) this.entrypoint = safeEntrypoint(record.entrypoint);
    if (this.version === null) this.version = safeVersion(record.version);
  }

  private chainOf(record: JsonObject): Chain {
    return record.isSidechain === true ? this.sidechain : this.main;
  }

  private onAssistant(record: JsonObject, seq: number): void {
    this.recordCounts.assistant++;
    this.noteSessionInfo(record);
    if (record.isSidechain !== true) this.sawMainAssistant = true;

    const message = isObject(record.message) ? record.message : {};
    // message.id가 없거나 모양이 이상하면 그 줄을 응답 하나로 본다.
    const id = safeId(message.id) ?? `line-${seq}`;

    // 3.3 제외 규칙: <synthetic> 모델과 API 오류 응답은 usage와 호출 수에서 뺀다.
    if (this.excludedIds.has(id)) return;
    const isSynthetic = message.model === SYNTHETIC_MODEL;
    if (isSynthetic || record.isApiErrorMessage === true) {
      this.excludedIds.add(id);
      if (isSynthetic) this.excluded.synthetic++;
      else this.excluded.apiError++;
      return;
    }

    // 같은 message.id가 여러 줄에 나오면 usage는 처음 한 번만 센다(3.3).
    let call = this.callsById.get(id);
    if (call === undefined) {
      call = {
        seq,
        id,
        model: safeModel(message.model),
        timestamp: toTimestamp(record.timestamp),
        usage: readUsage(message.usage),
        toolUses: [],
        textChars: 0,
        thinkingChars: 0,
      };
      this.callsById.set(id, call);
      this.chainOf(record).calls.push(call);
    }

    // tool_use 블록은 한 줄에 하나씩 들어 있으므로 모든 줄에서 모은다.
    const content = Array.isArray(message.content) ? message.content : [];
    for (const block of content) {
      if (!isObject(block)) continue;
      if (block.type === 'tool_use') {
        const toolUse = readToolUse(block);
        if (toolUse !== null && !call.toolUses.some((t) => t.id === toolUse.id)) call.toolUses.push(toolUse);
      } else if (block.type === 'text' && typeof block.text === 'string') {
        call.textChars += block.text.length;
      } else if (block.type === 'thinking' && typeof block.thinking === 'string') {
        call.thinkingChars += block.thinking.length;
      }
    }
  }

  private onUser(record: JsonObject, seq: number): void {
    this.recordCounts.user++;
    this.noteSessionInfo(record);
    const message = isObject(record.message) ? record.message : {};
    // 사용자가 입력한 프롬프트(문자열 content)는 꺼내지 않는다.
    if (!Array.isArray(message.content)) return;

    const chain = this.chainOf(record);
    for (const block of message.content) {
      if (!isObject(block) || block.type !== 'tool_result') continue;
      const toolUseId = safeId(block.tool_use_id);
      if (toolUseId === null || this.seenToolResults.has(toolUseId)) continue;
      this.seenToolResults.add(toolUseId);

      const chars = { ascii: 0, nonAscii: 0 };
      let imageCount = 0;
      const body = block.content;
      if (typeof body === 'string') {
        countChars(body, chars);
      } else if (Array.isArray(body)) {
        for (const part of body) {
          if (!isObject(part)) continue;
          if (part.type === 'text' && typeof part.text === 'string') countChars(part.text, chars);
          else if (part.type === 'image') imageCount++;
        }
      }
      chain.toolResults.push({
        seq,
        toolUseId,
        isError: block.is_error === true,
        asciiChars: chars.ascii,
        nonAsciiChars: chars.nonAscii,
        imageCount,
      });
    }
  }

  private onCompactBoundary(record: JsonObject, seq: number): void {
    this.noteSessionInfo(record);
    const meta = isObject(record.compactMetadata) ? record.compactMetadata : {};
    const trigger: Compaction['trigger'] =
      meta.trigger === 'auto' || meta.trigger === 'manual' ? meta.trigger : 'unknown';
    this.chainOf(record).compactions.push({
      seq,
      trigger,
      preTokens: toCount(meta.preTokens),
      postTokens: toCount(meta.postTokens),
      timestamp: toTimestamp(record.timestamp),
    });
  }

  private onCostState(record: JsonObject): void {
    // 누적값이므로 마지막 레코드 값으로 덮어쓴다(3.3).
    const total = record.totalCostUSD;
    if (typeof total !== 'number' || !Number.isFinite(total) || total < 0) return;
    this.cost = { totalCostUSD: total, hasUnknownModelCost: record.hasUnknownModelCost === true };
  }
}
