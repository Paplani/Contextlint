import { describe, expect, it } from 'vitest';
import { LineSplitter } from './lineSplitter';

function split(chunks: string[]): string[] {
  const lines: string[] = [];
  const splitter = new LineSplitter((line) => lines.push(line));
  for (const chunk of chunks) splitter.push(chunk);
  splitter.flush();
  return lines;
}

describe('LineSplitter', () => {
  it('청크 경계에 걸린 줄을 이어 붙인다', () => {
    expect(split(['{"a":', '1}\n{"b"', ':2}\n'])).toEqual(['{"a":1}', '{"b":2}']);
  });

  it('\\r과 \\n이 다른 청크로 나뉘어도 \\r을 지운다', () => {
    expect(split(['{"a":1}\r', '\n{"b":2}\r\n'])).toEqual(['{"a":1}', '{"b":2}']);
  });

  it('마지막 줄에 줄바꿈이 없으면 flush에서 내보낸다', () => {
    expect(split(['{"a":1}\n{"b"'])).toEqual(['{"a":1}', '{"b"']);
  });

  it('빈 줄과 공백만 있는 줄은 건너뛴다', () => {
    expect(split(['\n\n{"a":1}\n   \n\r\n{"b":2}\n\n'])).toEqual(['{"a":1}', '{"b":2}']);
  });

  it('한 글자씩 들어와도 통째로 넣은 것과 결과가 같다', () => {
    const text = '{"x":"가나"}\r\n\n{"y":[1,2]}\n{"z":3}';
    expect(split([...text])).toEqual(split([text]));
  });
});
