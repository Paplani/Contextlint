// CLAUDE.md / AGENTS.md 정적 린터(MVP_SPEC 5절). 브라우저에서만 돌고 네트워크 코드가 없다.

import { estTokens } from '../metrics/tokens';
import { countChars } from '../parser/sanitize';
import { enPattern, koPattern, SECTION_RULES, VAGUE_TERMS } from './dictionary';
import type { Heading, LintFinding, LintResult, SectionCheck } from './types';

interface Line {
  /** 1부터 센 줄 번호. */
  number: number;
  text: string;
  inCodeBlock: boolean;
  isQuote: boolean;
}

const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})/;
/** 닫는 울타리에는 언어 표기가 붙지 않는다. */
const FENCE_CLOSE_RE = /^\s{0,3}(`{3,}|~{3,})\s*$/;
const QUOTE_RE = /^\s{0,3}>/;
const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const INLINE_CODE_RE = /`[^`\n]+`/g;
/** 목록 기호와 제목 기호. 번호 목록의 숫자를 "숫자가 있는 문장"으로 세지 않으려고 먼저 뗀다. */
const LINE_MARKER_RE = /^\s*(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/;
/** `@경로` 가져오기: 공백 뒤의 @ 다음에 `/`나 `.`이 들어간 경로가 온다(이메일과 @이름은 제외). */
const IMPORT_RE = /(?:^|\s)@[^\s@]*[./][^\s@]*/;
const SENTENCE_SPLIT_RE = /(?<=[.!?。])\s+/;

const SECTION_MATCHERS = SECTION_RULES.map((rule) => ({
  rule,
  patterns: [...rule.ko.map(koPattern), ...rule.en.map((term) => enPattern(term, false))],
}));
const ALL_COMMANDS = SECTION_RULES.flatMap((rule) => rule.commands);
const VAGUE_MATCHERS = [
  ...VAGUE_TERMS.ko.map((term) => ({ term, pattern: koPattern(term) })),
  ...VAGUE_TERMS.en.map((term) => ({ term, pattern: enPattern(term, true) })),
];

function splitLines(text: string): Line[] {
  const lines: Line[] = [];
  let fence: string | null = null;
  text.split(/\r?\n/).forEach((raw, index) => {
    let inCodeBlock = fence !== null;
    if (fence === null) {
      const open = FENCE_RE.exec(raw)?.[1];
      if (open !== undefined) {
        fence = open;
        inCodeBlock = true;
      }
    } else {
      const close = FENCE_CLOSE_RE.exec(raw)?.[1];
      if (close !== undefined && close[0] === fence[0] && close.length >= fence.length) fence = null;
    }
    lines.push({ number: index + 1, text: raw, inCodeBlock, isQuote: !inCodeBlock && QUOTE_RE.test(raw) });
  });
  return lines;
}

/** 곧은 따옴표로 맞춘다("don’t" → "don't"). */
function normalize(text: string): string {
  return text.replace(/[‘’]/g, "'");
}

function findHeadings(lines: readonly Line[]): Heading[] {
  const headings: Heading[] = [];
  for (const line of lines) {
    if (line.inCodeBlock) continue;
    const match = HEADING_RE.exec(line.text);
    const text = match?.[2]?.trim();
    if (match?.[1] !== undefined && text !== undefined && text !== '') {
      headings.push({ level: match[1].length, text, line: line.number });
    }
  }
  return headings;
}

/** L2: 제목과 본문(코드 블록 포함) 어디든 하나라도 맞으면 섹션이 있는 것으로 본다. */
function checkSections(text: string): SectionCheck[] {
  return SECTION_MATCHERS.map(({ rule, patterns }) => ({
    section: rule.section,
    severityIfMissing: rule.severityIfMissing,
    present: patterns.some((pattern) => pattern.test(text)) || rule.commands.some((pattern) => pattern.test(text)),
  }));
}

/** L3: 코드 블록, 인라인 코드, 인용문 밖에서만 찾고, 같은 문장에 숫자, 인라인 코드, 명령어가 있으면 넘어간다. */
function findVagueTerms(lines: readonly Line[]): LintFinding[] {
  const findings: LintFinding[] = [];
  for (const line of lines) {
    if (line.inCodeBlock || line.isQuote) continue;
    const seen = new Set<string>();
    for (const sentence of normalize(line.text).replace(LINE_MARKER_RE, '').split(SENTENCE_SPLIT_RE)) {
      const prose = sentence.replace(INLINE_CODE_RE, ' ');
      const isSpecific = prose !== sentence || /\d/.test(prose) || ALL_COMMANDS.some((pattern) => pattern.test(prose));
      if (isSpecific) continue;
      for (const { term, pattern } of VAGUE_MATCHERS) {
        if (seen.has(term) || !pattern.test(prose)) continue;
        seen.add(term);
        findings.push({ rule: 'VAGUE_TERM', term, severity: 'tip', line: line.number });
      }
    }
  }
  return findings;
}

export function lintClaudeMd(source: string): LintResult {
  const lines = splitLines(source);
  const chars = { ascii: 0, nonAscii: 0 };
  countChars(source, chars);

  const sections = checkSections(normalize(source));
  const missing: LintFinding[] = sections
    .filter((check) => !check.present)
    .map((check) => ({ rule: 'MISSING_SECTION', section: check.section, severity: check.severityIfMissing, line: null }));

  return {
    fixedTokensEst: estTokens(chars.ascii, chars.nonAscii),
    lineCount: lines.length,
    headings: findHeadings(lines),
    sections,
    findings: [...missing, ...findVagueTerms(lines)],
    importLines: lines
      .filter((line) => !line.inCodeBlock && IMPORT_RE.test(line.text.replace(INLINE_CODE_RE, ' ')))
      .map((line) => line.number),
  };
}
