// 파서 출력 타입. MVP_SPEC.md 3.3 화이트리스트에 있는 값만 담는다.
// 이 객체에는 원본 줄 문자열, 본문 텍스트, 전체 경로, 전체 명령이 들어가지 않는다.

export interface Usage {
  input: number;
  cacheRead: number;
  cacheCreation: number;
  output: number;
}

/** 파일 경로를 화면 표시와 그룹핑에 쓸 수 있는 형태로 바꾼 값. 디렉터리는 남기지 않는다. */
export interface PathRef {
  /** 전체 경로의 해시. 같은 파일인지 비교하는 데만 쓴다(브라우저 안에서만). */
  hash: string;
  /** 디렉터리를 뺀 파일명. 화면 표시용(3.3). */
  fileName: string;
}

/** 4.0 명령 요약: 첫 단어(허용 목록 밖이면 other)와 하위 명령. */
export interface CommandSummary {
  head: string;
  sub: string | null;
}

export interface ToolUse {
  id: string;
  name: string;
  path: PathRef | null;
  offset: number | null;
  limit: number | null;
  command: CommandSummary | null;
}

/** 서로 다른 message.id 하나 = 호출 하나(4.0). */
export interface Call {
  /** 이 message.id가 처음 나온 줄 번호(빈 줄 제외, 0부터). 압축 경계와 순서를 맞출 때 쓴다. */
  seq: number;
  id: string;
  model: string | null;
  timestamp: number | null;
  usage: Usage;
  toolUses: ToolUse[];
  /** 본문 텍스트와 thinking은 길이만 남긴다(3.2). */
  textChars: number;
  thinkingChars: number;
}

export interface ToolResult {
  seq: number;
  toolUseId: string;
  isError: boolean;
  asciiChars: number;
  nonAsciiChars: number;
  imageCount: number;
}

export interface Compaction {
  seq: number;
  trigger: 'auto' | 'manual' | 'unknown';
  preTokens: number | null;
  postTokens: number | null;
  timestamp: number | null;
}

export interface Chain {
  calls: Call[];
  toolResults: ToolResult[];
  compactions: Compaction[];
}

export interface ParsedSession {
  fileName: string;
  /** 빈 줄을 뺀 줄 수. */
  lineCount: number;
  /** 마지막 줄을 뺀 파싱 실패 줄 수(3.2). */
  parseFailedLines: number;
  /** 마지막 줄만 파싱에 실패함 = 기록 중인 세션(3.2). */
  truncatedTail: boolean;
  /** 화이트리스트 밖 레코드의 종류별 개수(3.3). */
  ignoredRecords: Record<string, number>;
  recordCounts: { assistant: number; user: number };
  entrypoint: string | null;
  version: string | null;
  /** 메인 체인. 지표는 이것만으로 계산한다(3.3). */
  main: Chain;
  /** isSidechain=true인 줄. "파일 안 서브에이전트"로 따로 모은다. */
  sidechain: Chain;
  /** cost-state는 누적값이라 마지막 레코드 값(3.3). */
  cost: { totalCostUSD: number; hasUnknownModelCost: boolean } | null;
  /** usage에서 뺀 응답 수(3.3). */
  excluded: { synthetic: number; apiError: number };
  /** 파일명이 agent-*.jsonl이거나 assistant 줄이 모두 isSidechain=true(3.1). */
  isSubagentFile: boolean;
}

export type WorkerRequest = { file: File };
export type WorkerResponse =
  | { ok: true; result: ParsedSession }
  | { ok: false; code: 'WORKER_FAILED' };
