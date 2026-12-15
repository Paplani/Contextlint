// 린터 사전(MVP_SPEC 5절). 한국어와 영어 사전을 항상 함께 검사한다.
// 사전은 언어별로 15개를 넘기지 않는다(시험으로 확인).

export type SectionId = 'verify_commands' | 'file_boundaries' | 'approval_rules';

export interface SectionRule {
  section: SectionId;
  /** 섹션이 없을 때의 등급(5.2). */
  severityIfMissing: 'warn' | 'info';
  ko: readonly string[];
  en: readonly string[];
  /** 공통 명령 패턴. 대소문자를 구분한다. */
  commands: readonly RegExp[];
}

export const SECTION_RULES: readonly SectionRule[] = [
  {
    section: 'verify_commands',
    severityIfMissing: 'warn',
    ko: ['검증', '테스트', '빌드', '린트', '타입 검사', '실행 방법', '확인 명령'],
    en: ['test', 'build', 'lint', 'typecheck', 'verify', 'how to run'],
    commands: [
      /\bnpm (run )?(test|build|lint)/,
      /\bpnpm\b/,
      /\byarn\b/,
      /\bpytest\b/,
      /\bgo test\b/,
      /\bcargo (test|build)\b/,
      /\bmake /,
      /\buv run\b/,
      /\bruff\b/,
      /\bmypy\b/,
      /\bvitest\b/,
      /\bjest\b/,
    ],
  },
  {
    section: 'file_boundaries',
    severityIfMissing: 'info',
    ko: ['수정 금지', '건드리지', '읽기 전용', '생성된 파일', '폴더 구조', '경계'],
    en: ['do not edit', "don't modify", 'read-only', 'generated', 'off-limits', 'project structure'],
    commands: [],
  },
  {
    section: 'approval_rules',
    severityIfMissing: 'info',
    ko: ['승인', '허락', '묻고', '확인받', '커밋하지', '배포 전'],
    en: ['ask before', 'approval', 'permission', 'confirm', 'never commit', 'do not push'],
    commands: [],
  },
];

/** L3 모호한 지시어(5.3). */
export const VAGUE_TERMS = {
  ko: ['적절히', '적당히', '가능하면', '가급적', '깔끔하게', '알아서', '필요시', '필요하면', '최대한', '웬만하면', '상황에 맞게'],
  en: [
    'appropriately',
    'as needed',
    'if possible',
    'try to',
    'when necessary',
    'best practices',
    'properly',
    'reasonable',
    'as much as possible',
    'robust',
    'clean up',
  ],
} as const;

export const MAX_TERMS_PER_LANGUAGE = 15;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 한국어: 부분 문자열로 찾는다. 사전의 띄어쓰기는 없어도 맞는 것으로 본다("수정금지"). */
export function koPattern(term: string): RegExp {
  return new RegExp(term.split(' ').map(escapeRegExp).join('\\s*'));
}

/**
 * 영어: 대소문자를 구분하지 않는다.
 * wholeWord가 false면 단어의 앞쪽만 맞춘다("test"는 "tests", "testing"에 맞고 "latest"에는 맞지 않는다).
 */
export function enPattern(term: string, wholeWord: boolean): RegExp {
  const body = term.split(' ').map(escapeRegExp).join('\\s+');
  return new RegExp(`(?<![A-Za-z])${body}${wholeWord ? '(?![A-Za-z])' : ''}`, 'i');
}
