// 스트림 청크를 줄 단위로 나눈다(3.2-2).
// - 청크 경계에 걸린 줄은 조각을 모았다가 다음 `\n`에서 한 번만 이어 붙인다.
// - 줄 끝의 `\r`은 지우고, 빈 줄은 건너뛴다.

const BLANK_RE = /^\s*$/;

export class LineSplitter {
  private pending: string[] = [];

  constructor(private readonly onLine: (line: string) => void) {}

  push(chunk: string): void {
    let start = 0;
    let newline = chunk.indexOf('\n');
    while (newline !== -1) {
      const piece = chunk.slice(start, newline);
      if (this.pending.length > 0) {
        this.pending.push(piece);
        this.emit(this.pending.join(''));
        this.pending = [];
      } else {
        this.emit(piece);
      }
      start = newline + 1;
      newline = chunk.indexOf('\n', start);
    }
    if (start < chunk.length) this.pending.push(start === 0 ? chunk : chunk.slice(start));
  }

  /** 마지막 줄에 `\n`이 없을 때 남은 조각을 내보낸다. */
  flush(): void {
    if (this.pending.length > 0) {
      this.emit(this.pending.join(''));
      this.pending = [];
    }
  }

  private emit(raw: string): void {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (!BLANK_RE.test(line)) this.onLine(line);
  }
}
