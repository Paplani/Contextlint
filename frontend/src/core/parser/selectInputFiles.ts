// 올린 파일 고르기(MVP_SPEC 3.1, 11절).
// UNSUPPORTED_FORMAT 판정의 앞 절반(확장자)이 여기 있고, 뒤 절반(assistant/user 레코드 0건)은 parseStatus에 있다.

export const MAX_SESSION_FILES = 5;

export type InputKind = 'session' | 'document' | 'unsupported';

interface FileLike {
  name: string;
  lastModified: number;
}

export interface InputSelection<T extends FileLike> {
  /** 분석할 `.jsonl`. 최근에 수정한 것부터 최대 5개. */
  sessions: T[];
  /** 분석할 `.md` 1개. 없으면 null. */
  document: T | null;
  /** 5개 제한으로 빠진 `.jsonl` 수. 0보다 크면 배너를 띄운다. */
  skippedSessions: number;
  /** 고르지 않은 `.md` 수. 0보다 크면 고른 파일명을 배너로 알린다. */
  skippedDocuments: number;
  /** 확장자가 `.jsonl`도 `.md`도 아닌 파일 수(UNSUPPORTED_FORMAT). */
  unsupported: number;
}

export function inputKind(fileName: string): InputKind {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.jsonl')) return 'session';
  if (lower.endsWith('.md')) return 'document';
  return 'unsupported';
}

/** `.md`가 여럿이면 CLAUDE.md, AGENTS.md, 먼저 고른 것 순으로 고른다(대소문자 구분 없음). */
function pickDocument<T extends FileLike>(documents: readonly T[]): T | null {
  for (const preferred of ['claude.md', 'agents.md']) {
    const found = documents.find((file) => file.name.toLowerCase() === preferred);
    if (found !== undefined) return found;
  }
  return documents[0] ?? null;
}

export function selectInputFiles<T extends FileLike>(files: readonly T[]): InputSelection<T> {
  const sessions = files.filter((file) => inputKind(file.name) === 'session');
  const documents = files.filter((file) => inputKind(file.name) === 'document');
  const document = pickDocument(documents);
  // Array.prototype.sort는 안정 정렬이라 수정 시각이 같으면 고른 순서가 유지된다.
  const recent = [...sessions].sort((a, b) => b.lastModified - a.lastModified).slice(0, MAX_SESSION_FILES);
  return {
    sessions: recent,
    document,
    skippedSessions: sessions.length - recent.length,
    skippedDocuments: documents.length - (document === null ? 0 : 1),
    unsupported: files.length - sessions.length - documents.length,
  };
}
