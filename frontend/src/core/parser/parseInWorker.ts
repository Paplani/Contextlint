// 메인 스레드에서 Worker를 띄워 파일 하나를 파싱한다. 파일마다 Worker 하나를 쓰고 끝나면 종료한다.

import type { ParsedSession, WorkerRequest, WorkerResponse } from './types';

export class ParseError extends Error {
  readonly code: 'WORKER_FAILED';

  constructor(code: 'WORKER_FAILED') {
    super(code);
    this.name = 'ParseError';
    this.code = code;
  }
}

export function parseInWorker(file: File): Promise<ParsedSession> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./parser.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      worker.terminate();
      if (event.data.ok) resolve(event.data.result);
      else reject(new ParseError(event.data.code));
    };
    worker.onerror = (event) => {
      event.preventDefault();
      worker.terminate();
      reject(new ParseError('WORKER_FAILED'));
    };
    const request: WorkerRequest = { file };
    worker.postMessage(request);
  });
}
