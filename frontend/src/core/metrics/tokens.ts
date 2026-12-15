// 토큰 추정(MVP_SPEC 4.0): estTokens = ascii/4 + nonAscii/1.5. 화면에는 "추정, ±20%"라고 적는다.
// 계수는 Day 2에 공개 예문으로 보정한다(5.1). 고칠 곳은 이 두 상수뿐이다.

export const ASCII_CHARS_PER_TOKEN = 4;
export const NON_ASCII_CHARS_PER_TOKEN = 1.5;

export function estTokens(asciiChars: number, nonAsciiChars: number): number {
  return Math.round(asciiChars / ASCII_CHARS_PER_TOKEN + nonAsciiChars / NON_ASCII_CHARS_PER_TOKEN);
}
