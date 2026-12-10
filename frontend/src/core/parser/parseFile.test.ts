// 12절 파서 fixture 10종. 모든 fixture는 합성 데이터다(src/fixtures/synthetic/).
import { describe, expect, it } from 'vitest';
import { buildHugeLineSession, HUGE_ASCII_CHARS, HUGE_NON_ASCII_CHARS } from '../../fixtures/synthetic/hugeLine';
import { fixtureFile, textFile } from '../../fixtures/synthetic/loadFixture';
import { parseFile, parseStatus } from './parseFile';
import type { Chain, ParsedSession } from './types';

const parse = (name: string) => parseFile(fixtureFile(name));
const ids = (chain: Chain) => chain.calls.map((call) => call.id);

function totalUsage(session: ParsedSession) {
  return session.main.calls.reduce(
    (sum, { usage }) => ({
      input: sum.input + usage.input,
      cacheRead: sum.cacheRead + usage.cacheRead,
      cacheCreation: sum.cacheCreation + usage.cacheCreation,
      output: sum.output + usage.output,
    }),
    { input: 0, cacheRead: 0, cacheCreation: 0, output: 0 },
  );
}

describe('1. 같은 message.id가 여러 줄에 나옴', () => {
  it('usage는 id마다 한 번만 세고 tool_use는 모든 줄에서 모은다', async () => {
    const session = await parse('duplicate-message-id.jsonl');
    expect(ids(session.main)).toEqual(['msg_A', 'msg_B']);
    // 줄마다 더했다면 input은 10×3 + 4×2 = 38이 된다.
    expect(totalUsage(session)).toEqual({ input: 14, cacheRead: 45000, cacheCreation: 5800, output: 420 });

    const [callA, callB] = session.main.calls;
    expect(callA?.toolUses.map((t) => [t.name, t.path?.fileName])).toEqual([['Read', 'package.json']]);
    expect(callA?.textChars).toBe('package.json을 확인할게요.'.length);
    expect(callA?.thinkingChars).toBe('먼저 파일을 읽자'.length);
    expect(callB?.toolUses).toEqual([
      expect.objectContaining({ id: 'toolu_B1', name: 'Read', offset: 10, limit: 50, command: null }),
      expect.objectContaining({ id: 'toolu_B2', name: 'Bash', path: null, command: { head: 'npm', sub: 'test' } }),
    ]);
  });

  it('도구 결과는 글자 수와 오류 여부만 남긴다', async () => {
    const session = await parse('duplicate-message-id.jsonl');
    expect(session.main.toolResults).toEqual([
      { seq: 4, toolUseId: 'toolu_A1', isError: false, asciiChars: '{"name":"sample-app"}'.length, nonAsciiChars: 0, imageCount: 0 },
      { seq: 7, toolUseId: 'toolu_B1', isError: false, asciiChars: 'export const x = 1;'.length, nonAsciiChars: 0, imageCount: 0 },
      { seq: 8, toolUseId: 'toolu_B2', isError: true, asciiChars: 'Exit code 1\nFAIL src/index.test.ts'.length, nonAsciiChars: 0, imageCount: 0 },
    ]);
    expect(session.recordCounts).toEqual({ assistant: 5, user: 4 });
    expect(session.entrypoint).toBe('cli');
    expect(session.version).toBe('2.1.30');
    expect(parseStatus(session)).toBe('OK');
  });
});

describe('2. 모르는 레코드 종류', () => {
  it('종류별 개수만 세고 실패로 처리하지 않는다', async () => {
    const session = await parse('unknown-record-types.jsonl');
    expect(session.ignoredRecords).toEqual({
      'file-history-snapshot': 1,
      'queue-operation': 1,
      'system:turn_duration': 1,
      summary: 1,
      attachment: 1,
      'future-record-type': 1,
      unknown: 1,
    });
    expect(session.parseFailedLines).toBe(0);
    expect(ids(session.main)).toEqual(['msg_C']);
  });
});

describe('3. 마지막 줄이 잘림', () => {
  it('truncatedTail만 표시하고 실패 수에는 넣지 않는다', async () => {
    const session = await parse('truncated-tail.jsonl');
    expect(session.truncatedTail).toBe(true);
    expect(session.parseFailedLines).toBe(0);
    expect(session.lineCount).toBe(3);
    expect(ids(session.main)).toEqual(['msg_D']);
    expect(parseStatus(session)).toBe('OK');
  });
});

describe('4. CRLF', () => {
  it('LF 파일과 결과가 같다', async () => {
    const crlf = await parse('crlf.jsonl');
    const lf = await parse('duplicate-message-id.jsonl');
    expect(crlf.parseFailedLines).toBe(0);
    expect({ ...crlf, fileName: '' }).toEqual({ ...lf, fileName: '' });
  });
});

describe('5. 4MB짜리 한 줄', () => {
  it('여러 청크에 걸친 긴 줄과 청크 경계에 걸린 한글을 정확히 센다', async () => {
    const text = buildHugeLineSession();
    expect(new TextEncoder().encode(text).byteLength).toBeGreaterThan(4 * 1024 * 1024);

    const session = await parseFile(textFile(text, 'huge.jsonl'));
    expect(session.parseFailedLines).toBe(0);
    expect(session.truncatedTail).toBe(false);
    expect(session.main.toolResults).toEqual([
      { seq: 1, toolUseId: 'toolu_HUGE', isError: false, asciiChars: HUGE_ASCII_CHARS, nonAsciiChars: HUGE_NON_ASCII_CHARS, imageCount: 0 },
    ]);
  });
});

describe('6. <synthetic> 모델과 API 오류 응답', () => {
  it('usage와 호출 수에서 뺀다', async () => {
    const session = await parse('synthetic-and-api-error.jsonl');
    expect(ids(session.main)).toEqual(['msg_F', 'msg_I']);
    expect(session.excluded).toEqual({ synthetic: 1, apiError: 1 });
    expect(totalUsage(session).input).toBe(101);
  });
});

describe('7. 자동 압축과 수동 압축', () => {
  it('trigger와 전후 토큰을 꺼내고 호출과 순서를 맞출 수 있다', async () => {
    const session = await parse('compactions.jsonl');
    expect(session.main.compactions).toEqual([
      { seq: 1, trigger: 'auto', preTokens: 167000, postTokens: 12000, timestamp: Date.parse('2026-12-01T10:00:00.000Z') },
      { seq: 3, trigger: 'manual', preTokens: 90000, postTokens: 9000, timestamp: Date.parse('2026-12-01T10:00:00.000Z') },
    ]);
    expect(session.main.calls.map((call) => call.seq)).toEqual([0, 2, 4]);
  });
});

describe('8. isSidechain', () => {
  it('파일 안 서브에이전트를 메인 체인과 따로 모은다', async () => {
    const session = await parse('sidechain.jsonl');
    expect(ids(session.main)).toEqual(['msg_M', 'msg_N']);
    expect(ids(session.sidechain)).toEqual(['msg_S1', 'msg_S2']);
    expect(session.main.toolResults.map((r) => r.toolUseId)).toEqual(['toolu_M1']);
    expect(session.sidechain.toolResults.map((r) => r.toolUseId)).toEqual(['toolu_S1']);
    expect(session.isSubagentFile).toBe(false);
  });

  it('서브에이전트 기록만 올린 경우를 알아본다 (3.1)', async () => {
    const byName = await parseFile(fixtureFile('sidechain.jsonl'));
    expect(byName.isSubagentFile).toBe(false);
    const renamed = await parseFile(
      new File([await fixtureFile('sidechain.jsonl').arrayBuffer()], 'agent-a1b2c3.jsonl'),
    );
    expect(renamed.isSubagentFile).toBe(true);

    const onlySidechain = [
      { type: 'assistant', isSidechain: true, message: { id: 'msg_X', model: 'claude-sonnet-4-5', content: [], usage: {} } },
      { type: 'assistant', isSidechain: true, message: { id: 'msg_Y', model: 'claude-sonnet-4-5', content: [], usage: {} } },
    ];
    const session = await parseFile(textFile(onlySidechain.map((r) => JSON.stringify(r)).join('\n')));
    expect(session.isSubagentFile).toBe(true);
    expect(session.main.calls).toEqual([]);
  });
});

describe('9. cost-state 2건', () => {
  it('누적값이므로 마지막 값을 쓴다', async () => {
    const session = await parse('cost-state.jsonl');
    expect(session.cost).toEqual({ totalCostUSD: 0.57, hasUnknownModelCost: false });
    expect(session.ignoredRecords).toEqual({});
  });
});

describe('10. 줄 중간의 JSON 깨짐', () => {
  it('실패 수에 더하고 나머지 줄은 계속 읽는다', async () => {
    const session = await parse('broken-middle-line.jsonl');
    expect(session.parseFailedLines).toBe(1);
    expect(session.truncatedTail).toBe(false);
    expect(ids(session.main)).toEqual(['msg_Q', 'msg_R']);
    expect(parseStatus(session)).toBe('PARTIAL_PARSE');
  });

  it('중간과 마지막 줄이 모두 깨지면 중간만 실패로 센다', async () => {
    const text = '{"type":"user","message":{"content":"a"}}\n{broken\n{"type":"user","message":{"content":"b"}}\n{"type":"assi';
    const session = await parseFile(textFile(text));
    expect(session.parseFailedLines).toBe(1);
    expect(session.truncatedTail).toBe(true);
  });
});

describe('11절 클라이언트 오류 판정', () => {
  it('assistant/user 레코드가 0건이면 UNSUPPORTED_FORMAT', async () => {
    expect(parseStatus(await parseFile(textFile('hello\nworld\n', 'notes.jsonl')))).toBe('UNSUPPORTED_FORMAT');
    expect(parseStatus(await parseFile(textFile('{"a":1}\n{"b":2}\n')))).toBe('UNSUPPORTED_FORMAT');
    expect(parseStatus(await parseFile(textFile('')))).toBe('UNSUPPORTED_FORMAT');
  });
});
