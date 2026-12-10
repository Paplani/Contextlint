import { describe, expect, it } from 'vitest';
import {
  baseName,
  countChars,
  hashString,
  safeEntrypoint,
  safeModel,
  safeToolName,
  safeVersion,
  summarizeCommand,
  toPathRef,
} from './sanitize';

describe('summarizeCommand (4.0 명령 요약)', () => {
  it.each([
    ['npm test -- --run', { head: 'npm', sub: 'test' }],
    ['cd frontend && npm test', { head: 'npm', sub: 'test' }],
    ['cd /Users/alice/secret-repo && uv run pytest', { head: 'uv', sub: 'run' }],
    ['cd "my dir"; pytest tests/test_health.py', { head: 'pytest', sub: null }],
    ['cd /Users/alice/secret-repo', { head: 'other', sub: null }],
    ['  cargo   build --release', { head: 'cargo', sub: 'build' }],
    ['git commit -m "fix: 비밀 메시지"', { head: 'git', sub: 'commit' }],
    ['uv run pytest -q', { head: 'uv', sub: 'run' }],
    ['npm Publish', { head: 'npm', sub: null }],
    ['npm /Users/someone/project', { head: 'npm', sub: null }],
    ['make', { head: 'make', sub: null }],
    ['python3 script.py', { head: 'other', sub: null }],
    ['echo hello', { head: 'other', sub: null }],
    ['', { head: 'other', sub: null }],
  ])('%j → %j', (command, expected) => {
    expect(summarizeCommand(command)).toEqual(expected);
  });

  it('문자열이 아니면 null', () => {
    expect(summarizeCommand(undefined)).toBeNull();
    expect(summarizeCommand(['npm', 'test'])).toBeNull();
  });
});

describe('경로', () => {
  it('디렉터리를 뺀 파일명만 남긴다', () => {
    expect(baseName('/home/dev/app/src/index.ts')).toBe('index.ts');
    expect(baseName('C:\\Users\\dev\\app\\main.py')).toBe('main.py');
    expect(baseName('/home/dev/app/src/')).toBe('src');
    expect(baseName('README.md')).toBe('README.md');
  });

  it('같은 경로는 같은 해시, 다른 경로는 다른 해시', () => {
    expect(hashString('/a/b.ts')).toBe(hashString('/a/b.ts'));
    expect(hashString('/a/b.ts')).not.toBe(hashString('/a/c.ts'));
    expect(toPathRef('/a/b.ts')).toEqual({ hash: hashString('/a/b.ts'), fileName: 'b.ts' });
    expect(toPathRef('')).toBeNull();
    expect(toPathRef(42)).toBeNull();
  });
});

describe('값 모양 검사', () => {
  it('entrypoint', () => {
    expect(safeEntrypoint('cli')).toBe('cli');
    expect(safeEntrypoint('sdk-ts')).toBe('sdk-ts');
    expect(safeEntrypoint('someone@example.com')).toBe('other');
    expect(safeEntrypoint(undefined)).toBeNull();
  });

  it('model', () => {
    expect(safeModel('claude-sonnet-4-5')).toBe('claude-sonnet-4-5');
    expect(safeModel('<synthetic>')).toBe('<synthetic>');
    expect(safeModel('claude-3-5-sonnet-v2@20241022')).toBe('claude-3-5-sonnet-v2@20241022');
    expect(safeModel('someone@example.com')).toBeNull();
    expect(safeModel('has space')).toBeNull();
  });

  it('tool name과 version', () => {
    expect(safeToolName('mcp__github__create_issue')).toBe('mcp__github__create_issue');
    expect(safeToolName('someone@example.com')).toBe('other');
    expect(safeVersion('2.1.30')).toBe('2.1.30');
    expect(safeVersion('/Users/someone')).toBeNull();
  });
});

describe('countChars', () => {
  it('ASCII와 비ASCII를 나눠 세고 서러게이트 쌍은 1글자로 센다', () => {
    const into = { ascii: 0, nonAscii: 0 };
    countChars('ab 가나😀', into);
    expect(into).toEqual({ ascii: 3, nonAscii: 3 });
  });
});
