import { describe, expect, it } from 'vitest';
import { inputKind, selectInputFiles } from './selectInputFiles';

function file(name: string, lastModified = 0): { name: string; lastModified: number } {
  return { name, lastModified };
}

describe('inputKind', () => {
  it.each([
    ['session.jsonl', 'session'],
    ['SESSION.JSONL', 'session'],
    ['CLAUDE.md', 'document'],
    ['CLAUDE.local.md', 'document'],
    ['readme.MD', 'document'],
    ['notes.txt', 'unsupported'],
    ['data.json', 'unsupported'],
    ['archive.jsonl.gz', 'unsupported'],
    ['jsonl', 'unsupported'],
  ])('%s → %s', (name, kind) => {
    expect(inputKind(name)).toBe(kind);
  });
});

describe('selectInputFiles', () => {
  it.each([
    [4, 4, 0],
    [5, 5, 0],
    [6, 5, 1],
  ])('.jsonl %i개 → %i개 분석, %i개 제외', (count, kept, skipped) => {
    const files = Array.from({ length: count }, (_, i) => file(`s${i}.jsonl`, i));
    const selection = selectInputFiles(files);
    expect(selection.sessions).toHaveLength(kept);
    expect(selection.skippedSessions).toBe(skipped);
  });

  it('5개를 넘으면 최근에 수정한 5개를 고른다', () => {
    const files = [10, 60, 20, 50, 30, 40, 5].map((t) => file(`s${t}.jsonl`, t));
    expect(selectInputFiles(files).sessions.map((f) => f.lastModified)).toEqual([60, 50, 40, 30, 20]);
  });

  it('.md는 .jsonl 5개 제한과 따로 센다', () => {
    const files = [...Array.from({ length: 5 }, (_, i) => file(`s${i}.jsonl`, i)), file('CLAUDE.md')];
    const selection = selectInputFiles(files);
    expect(selection.sessions).toHaveLength(5);
    expect(selection.document?.name).toBe('CLAUDE.md');
    expect(selection.skippedSessions).toBe(0);
  });

  it.each([
    [['notes.md', 'AGENTS.md', 'claude.MD'], 'claude.MD'],
    [['notes.md', 'agents.md', 'README.md'], 'agents.md'],
    [['notes.md', 'README.md'], 'notes.md'],
  ])('%j 중에서 %s를 고른다', (names, expected) => {
    const selection = selectInputFiles(names.map((name) => file(name)));
    expect(selection.document?.name).toBe(expected);
    expect(selection.skippedDocuments).toBe(names.length - 1);
  });

  it('.md만 올려도 된다', () => {
    const selection = selectInputFiles([file('CLAUDE.md')]);
    expect(selection).toEqual({
      sessions: [],
      document: file('CLAUDE.md'),
      skippedSessions: 0,
      skippedDocuments: 0,
      unsupported: 0,
    });
  });

  it('확장자가 다른 파일은 건너뛰고 수를 센다', () => {
    const selection = selectInputFiles([file('a.jsonl'), file('b.txt'), file('c.png'), file('d.md')]);
    expect(selection.sessions).toHaveLength(1);
    expect(selection.document?.name).toBe('d.md');
    expect(selection.unsupported).toBe(2);
  });
});
