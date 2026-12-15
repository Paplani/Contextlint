import { describe, expect, it } from 'vitest';
import { MAX_TERMS_PER_LANGUAGE, SECTION_RULES, VAGUE_TERMS } from './dictionary';
import { lintClaudeMd } from './lintClaudeMd';
import type { LintFinding, SectionId } from './types';

function present(source: string, section: SectionId): boolean {
  return lintClaudeMd(source).sections.find((check) => check.section === section)?.present ?? false;
}

function vague(source: string): { term: string; line: number }[] {
  return lintClaudeMd(source)
    .findings.filter((f): f is Extract<LintFinding, { rule: 'VAGUE_TERM' }> => f.rule === 'VAGUE_TERM')
    .map((f) => ({ term: f.term, line: f.line }));
}

describe('사전', () => {
  it('언어별로 15개를 넘지 않는다', () => {
    for (const rule of SECTION_RULES) {
      expect(rule.ko.length).toBeLessThanOrEqual(MAX_TERMS_PER_LANGUAGE);
      expect(rule.en.length).toBeLessThanOrEqual(MAX_TERMS_PER_LANGUAGE);
    }
    expect(VAGUE_TERMS.ko.length).toBeLessThanOrEqual(MAX_TERMS_PER_LANGUAGE);
    expect(VAGUE_TERMS.en.length).toBeLessThanOrEqual(MAX_TERMS_PER_LANGUAGE);
  });
});

describe('L1 고정 토큰(5.1)', () => {
  it('estTokens로 계산한다', () => {
    expect(lintClaudeMd('a'.repeat(400)).fixedTokensEst).toBe(100);
    expect(lintClaudeMd('가'.repeat(150)).fixedTokensEst).toBe(100);
    expect(lintClaudeMd('').fixedTokensEst).toBe(0);
  });
});

describe('L2 필수 섹션(5.2)', () => {
  it('아무 섹션도 없으면 3건을 등급과 함께 돌려준다', () => {
    const result = lintClaudeMd('# Project\n\nThis is a web service.\n');
    expect(result.findings).toEqual([
      { rule: 'MISSING_SECTION', section: 'verify_commands', severity: 'warn', line: null },
      { rule: 'MISSING_SECTION', section: 'file_boundaries', severity: 'info', line: null },
      { rule: 'MISSING_SECTION', section: 'approval_rules', severity: 'info', line: null },
    ]);
  });

  it.each<[SectionId, string]>([
    ['verify_commands', '## 검증 명령어'],
    ['verify_commands', '## Testing'],
    ['verify_commands', '타입검사를 먼저 돌린다'],
    ['verify_commands', 'See how to  run the app'],
    ['file_boundaries', '`dist/`는 수정 금지'],
    ['file_boundaries', "Don’t modify the lockfile"],
    ['file_boundaries', 'vendor/ is READ-ONLY'],
    ['approval_rules', '배포 전에 확인받는다'],
    ['approval_rules', 'Ask before deleting files'],
    ['approval_rules', 'Never commit secrets'],
  ])('%s: "%s"가 있으면 있는 것으로 본다', (section, source) => {
    expect(present(source, section)).toBe(true);
  });

  it.each([
    'npm test',
    'npm run build',
    'pnpm i',
    'yarn',
    'pytest -q',
    'go test ./...',
    'cargo build',
    'make check',
    'uv run app',
    'ruff check .',
    'mypy src',
    'vitest run',
    'jest',
  ])('명령 패턴 "%s"는 코드 블록 안에 있어도 verify_commands로 본다', (command) => {
    expect(present(`# Dev\n\n\`\`\`bash\n${command}\n\`\`\`\n`, 'verify_commands')).toBe(true);
  });

  it.each([
    ['verify_commands', 'Use the latest rebuilt image'],
    ['verify_commands', 'npm install'],
    ['verify_commands', 'Makefile을 본다'],
    ['file_boundaries', '# Structure'],
    ['approval_rules', '# Rules'],
  ] as const)('%s: "%s"만으로는 없는 것으로 본다', (section, source) => {
    expect(present(source, section)).toBe(false);
  });

  it('섹션이 모두 있으면 MISSING_SECTION이 없다', () => {
    const source = '## Test\nnpm test\n\n## 경계\n생성된 파일은 수정 금지\n\n## 승인\n커밋하지 않는다\n';
    expect(lintClaudeMd(source).findings).toEqual([]);
  });
});

describe('L3 모호한 지시어(5.3)', () => {
  it('한국어와 영어를 한 문서에서 함께 찾는다', () => {
    const source = ['# 규칙', '', '코드는 깔끔하게 유지한다.', 'Handle errors properly.', '', '- 가급적 작은 함수로 나눈다'].join('\n');
    expect(vague(source)).toEqual([
      { term: '깔끔하게', line: 3 },
      { term: 'properly', line: 4 },
      { term: '가급적', line: 6 },
    ]);
  });

  it('찾은 지시어는 등급이 tip이고 사전 표기 그대로다', () => {
    expect(lintClaudeMd('Follow Best  Practices').findings).toContainEqual({
      rule: 'VAGUE_TERM',
      term: 'best practices',
      severity: 'tip',
      line: 1,
    });
  });

  it('코드 블록 안은 검사하지 않는다', () => {
    const source = ['```', '적절히 처리한다', 'clean up', '```', '~~~md', '알아서 한다', '~~~', '적당히 한다'].join('\n');
    expect(vague(source)).toEqual([{ term: '적당히', line: 8 }]);
  });

  it('닫히지 않은 코드 블록은 끝까지 코드로 본다', () => {
    expect(vague('```\n적절히\n알아서')).toEqual([]);
  });

  it('인용문 안은 검사하지 않는다', () => {
    expect(vague('> 적절히 처리한다\n>> try to be nice\n적절히 처리한다')).toEqual([{ term: '적절히', line: 3 }]);
  });

  it('인라인 코드 안의 단어는 지시어로 세지 않는다', () => {
    expect(vague('변수 이름은 `robust`로 둔다')).toEqual([]);
  });

  it.each([
    ['숫자', '가능하면 함수는 30줄 이하로 쓴다'],
    ['인라인 코드', '필요하면 `npm run lint`를 돌린다'],
    ['명령어', 'Try to run pytest before pushing'],
  ])('같은 문장에 %s가 있으면 넘어간다', (_label, source) => {
    expect(vague(source)).toEqual([]);
  });

  it('다른 문장의 숫자는 영향을 주지 않는다', () => {
    expect(vague('들여쓰기는 2칸이다. 이름은 적절히 짓는다.')).toEqual([{ term: '적절히', line: 1 }]);
  });

  it('번호 목록의 번호는 숫자로 세지 않는다', () => {
    expect(vague('1. 최대한 단순하게 쓴다')).toEqual([{ term: '최대한', line: 1 }]);
  });

  it('영어는 단어 단위로만 맞춘다', () => {
    expect(vague('Avoid unreasonable limits and improperly cleaned upstream data')).toEqual([]);
  });

  it('같은 줄의 같은 지시어는 한 번만 센다', () => {
    expect(vague('적절히 나누고, 적절히 합친다')).toEqual([{ term: '적절히', line: 1 }]);
  });
});

describe('제목과 가져오기 줄', () => {
  it('코드 블록 밖의 제목만 모은다', () => {
    const source = ['# Title', '## 빌드 ##', '```', '# not a heading', '```', '#no-space', '### Deep'].join('\n');
    expect(lintClaudeMd(source).headings).toEqual([
      { level: 1, text: 'Title', line: 1 },
      { level: 2, text: '빌드', line: 2 },
      { level: 3, text: 'Deep', line: 7 },
    ]);
  });

  it('`@경로`로 가져오는 줄 번호를 돌려준다', () => {
    const source = ['See @docs/rules.md', '- @~/.claude/extra.md', 'mail me@example.com', 'ask @reviewer', '`@docs/x.md`'].join('\n');
    expect(lintClaudeMd(source).importLines).toEqual([1, 2]);
  });

  it('CRLF 문서도 같은 줄 번호를 돌려준다', () => {
    expect(vague('# 제목\r\n\r\n알아서 한다\r\n')).toEqual([{ term: '알아서', line: 3 }]);
  });
});
