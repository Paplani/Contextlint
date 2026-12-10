// 12절 "4MB짜리 한 줄" fixture. 저장소에 4MB 파일을 넣지 않으려고 시험할 때 만든다.
// 도구 결과 본문에 ASCII와 한글(UTF-8 3바이트)을 섞어, 청크 경계에서 한글이 잘리는 경우도 함께 시험한다.

export const HUGE_ASCII_CHARS = 2_500_000;
export const HUGE_NON_ASCII_CHARS = 600_000;

export function buildHugeLineSession(): string {
  const body = 'a'.repeat(HUGE_ASCII_CHARS) + '가'.repeat(HUGE_NON_ASCII_CHARS);
  const toolUse = {
    type: 'assistant',
    isSidechain: false,
    message: {
      id: 'msg_HUGE',
      model: 'claude-sonnet-4-5',
      content: [{ type: 'tool_use', id: 'toolu_HUGE', name: 'Read', input: { file_path: '/home/dev/sample-app/big.log' } }],
      usage: { input_tokens: 1, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0, output_tokens: 5 },
    },
  };
  const toolResult = {
    type: 'user',
    isSidechain: false,
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_HUGE', content: body }] },
  };
  return `${JSON.stringify(toolUse)}\n${JSON.stringify(toolResult)}\n`;
}
