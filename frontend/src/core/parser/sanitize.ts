// 화이트리스트 값을 꺼낼 때 쓰는 작은 함수들.
// 원칙: 출력에 남는 문자열은 고정된 모양(정규식)에 맞거나, 해시이거나, 디렉터리를 뺀 파일명뿐이다.

import type { CommandSummary, PathRef } from './types';

export type JsonObject = Record<string, unknown>;

export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 0 이상의 유한한 정수만 받는다. 그 밖에는 null. */
export function toCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
}

export function toTimestamp(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

const ID_RE = /^[A-Za-z0-9_-]{1,100}$/;
const MODEL_RE = /^[A-Za-z0-9<>._:/@-]{1,100}$/;
const EMAIL_LIKE_RE = /[^@\s]+@[^@\s]+\.[A-Za-z]{2,}/;
const TOOL_NAME_RE = /^[A-Za-z0-9_.:-]{1,80}$/;
const ENTRYPOINT_RE = /^[a-z][a-z0-9_-]{0,31}$/;
const VERSION_RE = /^\d{1,4}(\.\d{1,6}){0,3}$/;
const TYPE_KEY_RE = /^[a-z][A-Za-z0-9_-]{0,40}$/;

export function safeId(value: unknown): string | null {
  return typeof value === 'string' && ID_RE.test(value) ? value : null;
}

/** 모델 이름. `<synthetic>`, Vertex 형식(`…@20241022`)은 통과하고 이메일 모양은 막는다. */
export function safeModel(value: unknown): string | null {
  if (typeof value !== 'string' || !MODEL_RE.test(value)) return null;
  return EMAIL_LIKE_RE.test(value) ? null : value;
}

export function safeToolName(value: unknown): string {
  return typeof value === 'string' && TOOL_NAME_RE.test(value) ? value : 'other';
}

export function safeEntrypoint(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  return typeof value === 'string' && ENTRYPOINT_RE.test(value) ? value : 'other';
}

export function safeVersion(value: unknown): string | null {
  return typeof value === 'string' && VERSION_RE.test(value) ? value : null;
}

/** `ignored_records`의 키. 레코드 종류 이름 모양이 아니면 unknown으로 묶는다. */
export function safeTypeKey(value: unknown): string {
  return typeof value === 'string' && TYPE_KEY_RE.test(value) ? value : 'unknown';
}

/** cyrb53: 빠른 53비트 비암호 해시. 같은 경로인지 비교하는 데만 쓰고 브라우저 밖으로 보내지 않는다. */
export function hashString(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

const MAX_FILE_NAME = 120;

/** 디렉터리를 뺀 파일명. `/`와 `\` 경로를 모두 처리한다. */
export function baseName(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '');
  const name = trimmed.slice(Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\')) + 1);
  return name.length > MAX_FILE_NAME ? name.slice(0, MAX_FILE_NAME) : name;
}

export function toPathRef(value: unknown): PathRef | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  return { hash: hashString(value), fileName: baseName(value) };
}

// 4.0 명령 요약
const COMMAND_HEADS: ReadonlySet<string> = new Set([
  'npm', 'npx', 'pnpm', 'yarn', 'node', 'python', 'pytest', 'uv', 'pip', 'go', 'cargo', 'make', 'git', 'docker',
]);
const SUBCOMMAND_RE = /^[a-z0-9:_-]{1,20}$/;
const LEADING_CD_RE = /^\s*cd\s+(?:"[^"]*"|'[^']*'|\S+)\s*(?:&&|;)\s*/;
const FIRST_TWO_TOKENS_RE = /^\s*(\S+)(?:\s+(\S+))?/;
const COMMAND_SCAN_LIMIT = 256;

/**
 * 첫 단어(허용 목록)와 하위 명령만 남긴다. 전체 명령은 남기지 않는다.
 * `cd <dir> && ...` 형태는 앞의 cd 절을 벗겨내고 실제 실행 명령을 요약한다.
 * 첫 단어가 허용 목록 밖(other)이면 하위 명령도 남기지 않는다.
 */
export function summarizeCommand(value: unknown): CommandSummary | null {
  if (typeof value !== 'string') return null;
  const snippet = value.slice(0, COMMAND_SCAN_LIMIT).replace(LEADING_CD_RE, '');
  const match = FIRST_TWO_TOKENS_RE.exec(snippet);
  const first = match?.[1];
  if (first === undefined || !COMMAND_HEADS.has(first)) return { head: 'other', sub: null };
  const second = match?.[2];
  return { head: first, sub: second !== undefined && SUBCOMMAND_RE.test(second) ? second : null };
}

/** ASCII 글자 수와 비ASCII 글자 수를 센다. 서러게이트 쌍은 1글자로 센다. */
export function countChars(text: string, into: { ascii: number; nonAscii: number }): void {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) into.ascii++;
    else if (code < 0xdc00 || code > 0xdfff) into.nonAscii++;
  }
}
