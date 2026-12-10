// Web Worker 진입점. File 객체를 그대로 받아 메인 스레드를 막지 않고 파싱한다(3.2-1).

import { parseFile } from './parseFile';
import type { WorkerRequest, WorkerResponse } from './types';

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  let response: WorkerResponse;
  try {
    response = { ok: true, result: await parseFile(event.data.file) };
  } catch {
    // 오류 메시지에 로그 내용이 섞일 수 있으므로 코드만 돌려준다(6절 2).
    response = { ok: false, code: 'WORKER_FAILED' };
  }
  self.postMessage(response);
};
