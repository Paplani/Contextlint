// 시험에서 합성 fixture를 File로 읽는다. 실제 로그는 쓰지 않는다(CLAUDE.md 개인정보 규칙 4).
import { readFileSync } from 'node:fs';

export function fixtureFile(name: string): File {
  const bytes = readFileSync(new URL(`./${name}`, import.meta.url));
  return new File([bytes], name);
}

export function textFile(text: string, name = 'session.jsonl'): File {
  return new File([text], name);
}
