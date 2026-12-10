// 개인정보 회귀 시험: 시크릿·경로·이메일을 심은 합성 세션을 파싱한 출력에 그 문자열이 하나도 없어야 한다.
import { describe, expect, it } from 'vitest';
import { buildPrivacySession, SECRETS } from '../../fixtures/synthetic/privacy';
import { textFile } from '../../fixtures/synthetic/loadFixture';
import { parseFile } from './parseFile';

/** 출력 객체 안의 모든 문자열(값과 키)을 모은다. */
function collectStrings(value: unknown, into: string[] = []): string[] {
  if (typeof value === 'string') into.push(value);
  else if (Array.isArray(value)) for (const item of value) collectStrings(item, into);
  else if (typeof value === 'object' && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      into.push(key);
      collectStrings(item, into);
    }
  }
  return into;
}

const input = buildPrivacySession();
const session = await parseFile(textFile(input, 'privacy-session.jsonl'));
const outputStrings = collectStrings(session);

describe('개인정보 회귀', () => {
  it.each(Object.entries(SECRETS))('%s: 입력에는 있고 출력에는 없다', (_label, secret) => {
    // 시험이 헛돌지 않도록 입력에 실제로 들어 있는지 먼저 확인한다(JSON 이스케이프 형태 포함).
    expect(input.includes(secret) || input.includes(JSON.stringify(secret).slice(1, -1))).toBe(true);
    expect(outputStrings.filter((s) => s.includes(secret))).toEqual([]);
  });

  it('JSON으로 직렬화해도 남지 않는다 (Worker가 postMessage로 넘기는 형태)', () => {
    const serialized = JSON.stringify(session);
    for (const secret of Object.values(SECRETS)) {
      expect(serialized.includes(secret)).toBe(false);
      expect(serialized.includes(JSON.stringify(secret).slice(1, -1))).toBe(false);
    }
  });

  it('남는 경로 정보는 디렉터리를 뺀 파일명과 해시뿐이다 (3.3)', () => {
    const toolUses = session.main.calls.flatMap((call) => call.toolUses);
    expect(toolUses.flatMap((t) => (t.path ? [t.path.fileName] : []))).toEqual([
      'credentials.json',
      'payment.ts',
      'token.txt',
      'notes.ipynb',
      'relative.txt',
    ]);
    for (const tool of toolUses) {
      if (tool.path) expect(tool.path.hash).toMatch(/^[0-9a-f]{14}$/);
    }
  });

  it('명령은 첫 단어와 하위 명령만 남는다', () => {
    const commands = session.main.calls.flatMap((call) => call.toolUses).flatMap((t) => (t.command ? [t.command] : []));
    expect(commands).toEqual([
      { head: 'other', sub: null },
      { head: 'npm', sub: 'publish' },
    ]);
  });

  it('화이트리스트 자리에 들어온 이상한 값은 버리거나 other로 바꾼다', () => {
    const names = session.main.calls.flatMap((call) => call.toolUses).map((t) => t.name);
    expect(names).toContain('other');
    expect(session.main.calls.map((call) => call.model)).toContain(null);
    expect(Object.keys(session.ignoredRecords).sort()).toEqual(['file-history-snapshot', 'system:unknown', 'unknown']);
  });

  it('깨진 줄과 잘린 마지막 줄은 개수만 남는다', () => {
    expect(session.parseFailedLines).toBe(1);
    expect(session.truncatedTail).toBe(true);
  });
});
