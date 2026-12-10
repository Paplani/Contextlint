// File을 통째로 읽지 않고 스트림으로 읽는다(3.2-2).
// Safari 호환을 위해 ReadableStream 비동기 반복 대신 reader.read()를 쓴다.

import { SessionAccumulator } from './accumulator';
import { LineSplitter } from './lineSplitter';
import type { ParsedSession } from './types';

export async function parseFile(file: File): Promise<ParsedSession> {
  const accumulator = new SessionAccumulator(file.name);
  const splitter = new LineSplitter((line) => accumulator.addLine(line));
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    splitter.push(value);
  }
  splitter.flush();
  return accumulator.finish();
}

/** 11절 클라이언트 오류 판정. 확장자 검사는 파일을 고를 때 따로 한다. */
export type ParseStatus = 'OK' | 'PARTIAL_PARSE' | 'UNSUPPORTED_FORMAT';

export function parseStatus(session: ParsedSession): ParseStatus {
  if (session.recordCounts.assistant + session.recordCounts.user === 0) return 'UNSUPPORTED_FORMAT';
  return session.parseFailedLines > 0 ? 'PARTIAL_PARSE' : 'OK';
}
