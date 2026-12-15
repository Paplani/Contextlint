// 세션 지표 출력(MVP_SPEC 4절). 파서 출력(ParsedSession)만으로 계산하며 브라우저 밖으로 나가지 않는다.

import type { CommandSummary } from '../parser/types';

/** pass: 통과, warn: 경고, not_judged: 호출 10회 미만이라 판정하지 않음(4.0). */
export type RuleStatus = 'pass' | 'warn' | 'not_judged';

export interface TokenTotals {
  input: number;
  cacheRead: number;
  cacheCreation: number;
  output: number;
  total: number;
}

export type CostEstimate =
  /** cost-state에 기록된 값. 화면 문구: "Claude Code 기록값". */
  | { source: 'recorded'; usd: number }
  /** 단가표로 계산한 값. 화면 문구: "API 단가 환산 추정치". */
  | { source: 'estimated'; usd: number; pricingAsOf: string }
  /** N/A. */
  | { source: 'unavailable'; reason: 'unknown_model' | 'no_calls' };

export interface ContextSpike {
  /** 메인 체인에서 몇 번째 호출인지(1부터). */
  callNumber: number;
  delta: number;
  context: number;
}

export interface LargeToolResult {
  toolName: string;
  /** 디렉터리를 뺀 파일명. 경로가 없는 도구면 null. */
  fileName: string | null;
  tokensEst: number;
}

export interface FailingCommand {
  head: string;
  sub: string | null;
  fails: number;
}

export interface SessionMetrics {
  calls: number;
  sample: {
    /** 호출이 10회 미만이라 경고를 판정하지 않음("표본 부족"). */
    insufficient: boolean;
    /** entrypoint가 sdk-cli 또는 sdk-ts("자동화 세션 감지"). */
    automated: boolean;
  };
  /** T1 */
  tokens: TokenTotals;
  /** T2 */
  compactions: { auto: number; manual: number; unknown: number };
  /** T3. 호출이 없으면 null. */
  firstCallContext: number | null;
  peakContext: number | null;
  /** 호출별 컨텍스트 크기 C_t(차트용). */
  contextSeries: number[];
  /** 압축이 일어난 위치: 이 호출 번호(1부터) 바로 앞. */
  compactionMarks: { beforeCallNumber: number; trigger: 'auto' | 'manual' | 'unknown' }[];
  /** T4 */
  cost: CostEstimate;
  /** R1 컨텍스트 폭증 */
  r1: { status: RuleStatus; autoCompactions: number; spikes: ContextSpike[]; largestToolResults: LargeToolResult[] };
  /** R2 중복 읽기 */
  r2: { status: RuleStatus; count: number; wastedTokensEst: number; largest: LargeToolResult | null };
  /** R3 명령 실패 연쇄 */
  r3: { status: RuleStatus; maxStreak: number; editsBetween: number; failedCommands: CommandSummary[] };
  /** 세션 전체에서 실패한 Bash 명령 요약, 실패 수가 많은 순으로 최대 5개. */
  failingCommands: FailingCommand[];
  /** M1 캐시 히트율. 규칙 통과 수에는 넣지 않는다. */
  m1: { status: 'ok' | 'warn' | 'info' | 'na'; cacheHitRate: number | null };
  /** 4.4 상단 KPI */
  kpi: { rulesPassed: number; rulesTotal: 3; warnings: number; wastedTokensEst: number };
}
