// 시험용: ParsedSession을 손으로 조립한다. 실제 로그는 쓰지 않는다(CLAUDE.md 개인정보 규칙 4).

import { hashString } from '../parser/sanitize';
import type { Call, Compaction, ParsedSession, ToolResult, ToolUse, Usage } from '../parser/types';

const DEFAULT_MODEL = 'claude-opus-5-5';

export class SessionBuilder {
  private seq = 0;
  private toolSeq = 0;
  private readonly calls: Call[] = [];
  private readonly sidechainCalls: Call[] = [];
  private readonly toolResults: ToolResult[] = [];
  private readonly compactions: Compaction[] = [];
  private entrypoint: string | null = 'cli';
  private cost: ParsedSession['cost'] = null;

  /** 호출 하나를 더한다. 돌려준 객체에 도구 호출을 붙일 수 있다. */
  call(usage: Partial<Usage> = {}, model: string | null = DEFAULT_MODEL): Call {
    const call = this.makeCall(usage, model);
    this.calls.push(call);
    return call;
  }

  sidechainCall(usage: Partial<Usage> = {}, model: string | null = DEFAULT_MODEL): Call {
    const call = this.makeCall(usage, model);
    this.sidechainCalls.push(call);
    return call;
  }

  /** 같은 usage의 호출을 n개 더한다. */
  calls_(n: number, usage: Partial<Usage> = {}): this {
    for (let i = 0; i < n; i++) this.call(usage);
    return this;
  }

  compaction(trigger: Compaction['trigger'] = 'auto'): this {
    this.compactions.push({ seq: this.seq++, trigger, preTokens: null, postTokens: null, timestamp: null });
    return this;
  }

  /** 새 호출을 만들고 Read 도구 호출과 그 결과를 붙인다. */
  read(path: string, opts: { offset?: number; limit?: number; chars?: number; isError?: boolean; noResult?: boolean } = {}): this {
    const toolUse = this.tool('Read', path);
    toolUse.offset = opts.offset ?? null;
    toolUse.limit = opts.limit ?? null;
    this.call().toolUses.push(toolUse);
    if (opts.noResult !== true) this.result(toolUse.id, opts.isError ?? false, opts.chars ?? 400);
    return this;
  }

  edit(path: string, name = 'Edit'): this {
    const toolUse = this.tool(name, path);
    this.call().toolUses.push(toolUse);
    this.result(toolUse.id, false, 40);
    return this;
  }

  bash(outcome: 'ok' | 'fail' | 'no_result', head = 'npm', sub: string | null = 'test'): this {
    const toolUse = this.tool('Bash', null);
    toolUse.command = { head, sub };
    this.call().toolUses.push(toolUse);
    if (outcome !== 'no_result') this.result(toolUse.id, outcome === 'fail', 200);
    return this;
  }

  withEntrypoint(entrypoint: string | null): this {
    this.entrypoint = entrypoint;
    return this;
  }

  withCost(totalCostUSD: number, hasUnknownModelCost = false): this {
    this.cost = { totalCostUSD, hasUnknownModelCost };
    return this;
  }

  build(): ParsedSession {
    return {
      fileName: 'synthetic.jsonl',
      lineCount: this.seq,
      parseFailedLines: 0,
      truncatedTail: false,
      ignoredRecords: {},
      recordCounts: { assistant: this.calls.length + this.sidechainCalls.length, user: this.toolResults.length },
      entrypoint: this.entrypoint,
      version: '2.1',
      main: { calls: this.calls, toolResults: this.toolResults, compactions: this.compactions },
      sidechain: { calls: this.sidechainCalls, toolResults: [], compactions: [] },
      cost: this.cost,
      excluded: { synthetic: 0, apiError: 0 },
      isSubagentFile: false,
    };
  }

  private makeCall(usage: Partial<Usage>, model: string | null): Call {
    const seq = this.seq++;
    return {
      seq,
      id: `msg_${seq}`,
      model,
      timestamp: null,
      usage: { input: 0, cacheRead: 0, cacheCreation: 0, output: 0, ...usage },
      toolUses: [],
      textChars: 0,
      thinkingChars: 0,
    };
  }

  private tool(name: string, path: string | null): ToolUse {
    return {
      id: `toolu_${this.toolSeq++}`,
      name,
      path: path === null ? null : { hash: hashString(path), fileName: path.slice(path.lastIndexOf('/') + 1) },
      offset: null,
      limit: null,
      command: null,
    };
  }

  private result(toolUseId: string, isError: boolean, asciiChars: number): void {
    this.toolResults.push({ seq: this.seq++, toolUseId, isError, asciiChars, nonAsciiChars: 0, imageCount: 0 });
  }
}
