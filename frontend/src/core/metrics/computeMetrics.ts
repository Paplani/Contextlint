// 세션 지표 계산(MVP_SPEC 4절). 메인 체인만 본다(3.3). 호출 = 서로 다른 message.id 하나(4.0).
// 입력은 파서가 화이트리스트로 걸러 낸 ParsedSession뿐이고, 여기에는 네트워크 코드가 없다.

import type { Call, CommandSummary, Compaction, ParsedSession, ToolResult } from '../parser/types';
import { estimateCostUSD, PRICING_AS_OF } from './pricing';
import { AUTOMATED_ENTRYPOINTS, EDIT_TOOLS, THRESHOLDS } from './thresholds';
import { estTokens } from './tokens';
import type {
  ContextSpike,
  CostEstimate,
  FailingCommand,
  LargeToolResult,
  RuleStatus,
  SessionMetrics,
  TokenTotals,
} from './types';

const TOP_TOOL_RESULTS = 3;
const TOP_FAILING_COMMANDS = 5;

/** 컨텍스트 크기 C_t = input + cache_read + cache_creation(4.0). */
export function contextTokens(call: Call): number {
  return call.usage.input + call.usage.cacheRead + call.usage.cacheCreation;
}

function resultTokens(result: ToolResult | undefined): number {
  return result === undefined ? 0 : estTokens(result.asciiChars, result.nonAsciiChars);
}

function bySeq(a: { seq: number }, b: { seq: number }): number {
  return a.seq - b.seq;
}

/** 호출마다 "앞에 있는 압축 경계 수"를 돌려준다. 이 값이 같은 호출끼리 같은 구간이다. */
function segmentIndexes(calls: readonly Call[], compactions: readonly Compaction[]): number[] {
  const out: number[] = [];
  let passed = 0;
  for (const call of calls) {
    while (passed < compactions.length && (compactions[passed]?.seq ?? Infinity) < call.seq) passed++;
    out.push(passed);
  }
  return out;
}

function sumTokens(calls: readonly Call[]): TokenTotals {
  const totals: TokenTotals = { input: 0, cacheRead: 0, cacheCreation: 0, output: 0, total: 0 };
  for (const call of calls) {
    totals.input += call.usage.input;
    totals.cacheRead += call.usage.cacheRead;
    totals.cacheCreation += call.usage.cacheCreation;
    totals.output += call.usage.output;
  }
  totals.total = totals.input + totals.cacheRead + totals.cacheCreation + totals.output;
  return totals;
}

/**
 * T4. cost-state가 있으면 그 값을 쓴다. 없으면 단가표로 계산한다.
 * 기록값이 파일 전체(파일 안 서브에이전트 포함)의 비용이므로, 추정치도 메인과 sidechain 호출을 합쳐 계산한다.
 */
function costOf(session: ParsedSession): CostEstimate {
  if (session.cost !== null) {
    if (session.cost.hasUnknownModelCost) return { source: 'unavailable', reason: 'unknown_model' };
    return { source: 'recorded', usd: session.cost.totalCostUSD };
  }
  const calls = [...session.main.calls, ...session.sidechain.calls];
  if (calls.length === 0) return { source: 'unavailable', reason: 'no_calls' };
  const usd = estimateCostUSD(calls);
  if (usd === null) return { source: 'unavailable', reason: 'unknown_model' };
  return { source: 'estimated', usd, pricingAsOf: PRICING_AS_OF };
}

function status(judged: boolean, warn: boolean): RuleStatus {
  if (!judged) return 'not_judged';
  return warn ? 'warn' : 'pass';
}

export function computeMetrics(session: ParsedSession): SessionMetrics {
  const calls = [...session.main.calls].sort(bySeq);
  const compactions = [...session.main.compactions].sort(bySeq);
  const resultsById = new Map(session.main.toolResults.map((result) => [result.toolUseId, result]));
  const segments = segmentIndexes(calls, compactions);
  const judged = calls.length >= THRESHOLDS.minCallsForVerdict;

  // T2
  const compactionCounts = { auto: 0, manual: 0, unknown: 0 };
  for (const compaction of compactions) compactionCounts[compaction.trigger]++;

  // T3, 차트
  const contextSeries = calls.map(contextTokens);
  const firstCallContext = contextSeries[0] ?? null;
  const peakContext = contextSeries.length > 0 ? Math.max(...contextSeries) : null;
  const compactionMarks = compactions.map((compaction) => ({
    beforeCallNumber: calls.filter((call) => call.seq < compaction.seq).length + 1,
    trigger: compaction.trigger,
  }));

  // R1: 같은 구간 안에서 ΔC_t = C_t − C_{t−1}이 임계값 이상이면 스파이크(Info)
  const spikes: ContextSpike[] = [];
  for (let i = 1; i < calls.length; i++) {
    if (segments[i] !== segments[i - 1]) continue;
    const context = contextSeries[i] ?? 0;
    const delta = context - (contextSeries[i - 1] ?? 0);
    if (delta >= THRESHOLDS.contextSpikeDelta) spikes.push({ callNumber: i + 1, delta, context });
  }

  // 도구 호출을 순서대로 한 번 돌면서 R1(가장 큰 결과), R2, R3을 함께 계산한다.
  const toolResultSizes: LargeToolResult[] = [];

  // R2: 같은 (path, offset, limit)을 다시 읽었고 그 사이 같은 path를 고치지 않음. 압축 구간마다 초기화.
  const readKeysByPath = new Map<string, Set<string>>();
  let redundantReads = 0;
  let wastedTokens = 0;
  let largestWaste: LargeToolResult | null = null;
  let currentSegment = -1;

  // R3: Bash 호출만 모은 순서에서 실패가 이어진 최대 길이. 결과가 없는 호출은 건너뜀.
  let streak = 0;
  let streakEdits = 0;
  let pendingEdits = 0;
  let streakCommands: CommandSummary[] = [];
  let best = { maxStreak: 0, editsBetween: 0, failedCommands: [] as CommandSummary[] };
  const failsByCommand = new Map<string, FailingCommand>();

  calls.forEach((call, index) => {
    const segment = segments[index] ?? 0;
    if (segment !== currentSegment) {
      readKeysByPath.clear();
      currentSegment = segment;
    }
    for (const toolUse of call.toolUses) {
      const result = resultsById.get(toolUse.id);
      const tokens = resultTokens(result);
      if (tokens > 0) {
        toolResultSizes.push({ toolName: toolUse.name, fileName: toolUse.path?.fileName ?? null, tokensEst: tokens });
      }

      if (EDIT_TOOLS.has(toolUse.name)) {
        if (toolUse.path !== null) readKeysByPath.delete(toolUse.path.hash);
        if (streak > 0) pendingEdits++;
      } else if (toolUse.name === 'Read' && toolUse.path !== null && result !== undefined && !result.isError) {
        // 실패했거나 결과가 없는 Read는 읽은 것으로 치지 않는다.
        const key = `${toolUse.offset ?? ''}|${toolUse.limit ?? ''}`;
        let keys = readKeysByPath.get(toolUse.path.hash);
        if (keys === undefined) {
          keys = new Set();
          readKeysByPath.set(toolUse.path.hash, keys);
        }
        if (keys.has(key)) {
          redundantReads++;
          wastedTokens += tokens;
          if (largestWaste === null || tokens > largestWaste.tokensEst) {
            largestWaste = { toolName: toolUse.name, fileName: toolUse.path.fileName, tokensEst: tokens };
          }
        } else {
          keys.add(key);
        }
      } else if (toolUse.name === 'Bash' && result !== undefined) {
        if (result.isError) {
          const command = toolUse.command ?? { head: 'other', sub: null };
          streak++;
          streakEdits += pendingEdits;
          pendingEdits = 0;
          streakCommands.push(command);
          if (streak > best.maxStreak) {
            best = { maxStreak: streak, editsBetween: streakEdits, failedCommands: [...streakCommands] };
          }
          const key = `${command.head} ${command.sub ?? ''}`;
          const entry = failsByCommand.get(key);
          if (entry === undefined) failsByCommand.set(key, { head: command.head, sub: command.sub, fails: 1 });
          else entry.fails++;
        } else {
          streak = 0;
          streakEdits = 0;
          pendingEdits = 0;
          streakCommands = [];
        }
      }
    }
  });

  const largestToolResults = toolResultSizes.sort((a, b) => b.tokensEst - a.tokensEst).slice(0, TOP_TOOL_RESULTS);
  const failingCommands = [...failsByCommand.values()]
    .sort((a, b) => b.fails - a.fails)
    .slice(0, TOP_FAILING_COMMANDS);

  // M1: 첫 호출을 뺀 Σ read / Σ C
  let readSum = 0;
  let contextSum = 0;
  for (let i = 1; i < calls.length; i++) {
    readSum += calls[i]?.usage.cacheRead ?? 0;
    contextSum += contextSeries[i] ?? 0;
  }
  const cacheHitRate = contextSum > 0 ? readSum / contextSum : null;
  let m1Status: SessionMetrics['m1']['status'];
  if (cacheHitRate === null) m1Status = 'na';
  else if (!judged) m1Status = 'info';
  else m1Status = cacheHitRate < THRESHOLDS.cacheHitRateMin ? 'warn' : 'ok';

  const r1Status = status(judged, compactionCounts.auto >= THRESHOLDS.autoCompactionWarn);
  const r2Status = status(judged, redundantReads >= THRESHOLDS.redundantReadWarn);
  const r3Status = status(judged, best.maxStreak >= THRESHOLDS.bashFailStreakWarn);
  const ruleStatuses = [r1Status, r2Status, r3Status];
  const warnings = ruleStatuses.filter((s) => s === 'warn').length;
  const rulesPassed = ruleStatuses.filter((s) => s === 'pass').length;

  return {
    calls: calls.length,
    sample: {
      insufficient: !judged,
      automated: session.entrypoint !== null && AUTOMATED_ENTRYPOINTS.has(session.entrypoint),
    },
    tokens: sumTokens(calls),
    compactions: compactionCounts,
    firstCallContext,
    peakContext,
    contextSeries,
    compactionMarks,
    cost: costOf(session),
    r1: { status: r1Status, autoCompactions: compactionCounts.auto, spikes, largestToolResults },
    r2: { status: r2Status, count: redundantReads, wastedTokensEst: wastedTokens, largest: largestWaste },
    r3: { status: r3Status, ...best },
    failingCommands,
    m1: { status: m1Status, cacheHitRate },
    kpi: { rulesPassed, rulesTotal: 3, warnings, wastedTokensEst: wastedTokens },
  };
}
