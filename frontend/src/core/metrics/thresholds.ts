// 지표 임계값(MVP_SPEC 4절). 화면의 기준표(8절)도 이 값을 그대로 보여 준다.
// 경계는 모두 "이상(≥)"이다. M1만 "미만(<)이면 경고"다.

export const THRESHOLDS = {
  /** 호출이 이 수 이상일 때만 경고를 판정한다(4.0). */
  minCallsForVerdict: 10,
  /** R1: 자동 압축 횟수. */
  autoCompactionWarn: 2,
  /** R1: 같은 구간 안에서 컨텍스트가 이만큼 늘면 스파이크(Info). */
  contextSpikeDelta: 30_000,
  /** R2: 중복 읽기 횟수. */
  redundantReadWarn: 3,
  /** R3: Bash 연속 실패 길이. */
  bashFailStreakWarn: 3,
  /** M1: 캐시 히트율이 이 값 미만이면 경고. */
  cacheHitRateMin: 0.7,
} as const;

/** 자동화 세션으로 보는 entrypoint(4.0). */
export const AUTOMATED_ENTRYPOINTS: ReadonlySet<string> = new Set(['sdk-cli', 'sdk-ts']);

/** 같은 경로를 고친 것으로 보는 도구(4.2 R2, R3). */
export const EDIT_TOOLS: ReadonlySet<string> = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
