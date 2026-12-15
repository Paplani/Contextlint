import type { SectionId } from './dictionary';

export type { SectionId };

export interface Heading {
  level: number;
  text: string;
  line: number;
}

export interface SectionCheck {
  section: SectionId;
  present: boolean;
  severityIfMissing: 'warn' | 'info';
}

export type LintFinding =
  /** L2: 필수 섹션이 없음. 서버로 가는 요약의 `claude_md.lint[]`와 같은 모양에 등급만 더했다. */
  | { rule: 'MISSING_SECTION'; section: SectionId; severity: 'warn' | 'info'; line: null }
  /** L3: 모호한 지시어. term은 사전에 있는 표기 그대로다. */
  | { rule: 'VAGUE_TERM'; term: string; severity: 'tip'; line: number };

export interface LintResult {
  /** L1: 문서 전체의 추정 토큰(±20%). */
  fixedTokensEst: number;
  lineCount: number;
  headings: Heading[];
  sections: SectionCheck[];
  findings: LintFinding[];
  /** `@경로`로 다른 파일을 가져오는 줄. 화면에 "가져온 파일은 확인 불가"로 표시한다. */
  importLines: number[];
}
