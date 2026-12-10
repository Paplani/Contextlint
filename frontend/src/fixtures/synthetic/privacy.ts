// 개인정보 회귀 fixture. 시크릿·경로·이메일을 로그 곳곳에 심은 합성 세션을 만든다.
// 모든 값은 가짜다. 저장소의 시크릿 스캐너가 진짜 키로 오인하지 않도록 조각을 이어 붙여 만든다.

const join = (...parts: string[]) => parts.join('');

const HOME = '/Users/jdoe-synthetic';
const PROJECT = `${HOME}/secret-project`;

export const SECRETS = {
  email: join('jdoe.synthetic', '@', 'example.com'),
  homeDir: HOME,
  userName: 'jdoe-synthetic',
  projectDir: 'secret-project',
  credentialsDir: `${PROJECT}/config`,
  windowsPath: join('C:', '\\Users\\', 'jdoe-synthetic', '\\AppData\\token.txt'),
  anthropicKey: join('sk-', 'ant-', 'api03-', 'SYNTHETICxTESTxONLYx0000000000'),
  openaiKey: join('sk-', 'proj-', 'SYNTHETICTESTONLY00000000'),
  githubToken: join('ghp', '_', 'SYNTHETIC0TEST0ONLY0000000000000000000'),
  npmToken: join('npm', '_', 'SYNTHETICTESTONLY000000000000000000000'),
  awsKeyId: join('AKIA', 'SYNTHETIC0TEST00'),
  jwt: join('eyJhbGciOiJIUzI1NiJ9', '.', 'eyJzdWIiOiJzeW50aGV0aWMifQ', '.', 'c3ludGhldGljLXNpZw'),
  privateKey: join('-----BEGIN ', 'OPENSSH PRIVATE KEY-----'),
  dbPassword: 'hunter2-synthetic',
  bearer: join('Bearer ', 'synthetic-bearer-token-000'),
  urlWithAccount: join('https://', 'admin:p4ss', '@', 'internal.example.com/api'),
  ipv4: '192.168.10.24',
  residentNo: '900101-1234567',
  prompt: '우리 회사 결제 모듈의 비밀 설정을 정리해 줘',
  assistantText: '결제 모듈 비밀 설정을 정리하겠습니다',
  thinking: '사용자 홈 디렉터리의 자격 증명 파일을 먼저 봐야 한다',
  toolResultText: 'DB_HOST=db.internal',
  editOld: 'const apiKey = "old-synthetic-value"',
  editNew: 'const apiKey = process.env.SYNTHETIC_KEY',
  branch: 'feature/jdoe-secret-branch',
  imageData: 'iVBORw0KGgoSYNTHETICIMAGEDATA',
  compactSummary: '요약: 결제 모듈 비밀 설정 작업 중',
} as const;

/** 출력 객체에 남아도 되는 값. 3.3에 따라 디렉터리를 뺀 파일명은 화면 표시용으로 남는다. */
export const ALLOWED_FILE_NAMES = ['credentials.json', 'payment.ts', 'notes.ipynb', 'token.txt'] as const;

const S = SECRETS;

function common(extra: Record<string, unknown> = {}) {
  return {
    parentUuid: null,
    isSidechain: false,
    userType: 'external',
    cwd: PROJECT,
    sessionId: '00000000-0000-4000-8000-0000000000aa',
    version: '2.1.30',
    gitBranch: S.branch,
    entrypoint: 'cli',
    timestamp: '2026-12-01T10:00:00.000Z',
    account: { emailAddress: S.email },
    ...extra,
  };
}

const usage = { input_tokens: 5, cache_read_input_tokens: 10000, cache_creation_input_tokens: 100, output_tokens: 50 };

function assistant(id: string, block: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    ...common(extra),
    type: 'assistant',
    message: { id, type: 'message', role: 'assistant', model: 'claude-sonnet-4-5', content: [block], usage },
  };
}

function toolResult(toolUseId: string, content: unknown, isError = false) {
  return {
    ...common(),
    type: 'user',
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: toolUseId, content, is_error: isError }] },
    toolUseResult: { stdout: S.toolResultText, file: { filePath: `${S.credentialsDir}/credentials.json` } },
  };
}

export function buildPrivacySession(): string {
  const lines: unknown[] = [
    { ...common(), type: 'user', message: { role: 'user', content: `${S.prompt} ${S.email} ${S.anthropicKey}` } },
    assistant('msg_P1', { type: 'thinking', thinking: `${S.thinking} ${S.privateKey}`, signature: 'c2ln' }),
    assistant('msg_P1', { type: 'text', text: `${S.assistantText} ${S.jwt}` }),
    assistant('msg_P1', {
      type: 'tool_use',
      id: 'toolu_P1',
      name: 'Read',
      input: { file_path: `${S.credentialsDir}/credentials.json` },
    }),
    toolResult('toolu_P1', `${S.toolResultText}\nDB_PASSWORD=${S.dbPassword}\nAWS_ACCESS_KEY_ID=${S.awsKeyId}\nHOST=${S.ipv4}\nRRN=${S.residentNo}`),
    assistant('msg_P2', {
      type: 'tool_use',
      id: 'toolu_P2',
      name: 'Bash',
      input: { command: `curl -H "Authorization: ${S.bearer}" ${S.urlWithAccount}`, description: S.githubToken },
    }),
    toolResult('toolu_P2', [{ type: 'text', text: `401 for ${S.email}` }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: S.imageData } }], true),
    assistant('msg_P3', {
      type: 'tool_use',
      id: 'toolu_P3',
      name: 'Bash',
      input: { command: `npm publish --token=${S.npmToken} ${HOME}/secret-project` },
    }),
    assistant('msg_P4', {
      type: 'tool_use',
      id: 'toolu_P4',
      name: 'Edit',
      input: { file_path: `${PROJECT}/src/payment.ts`, old_string: S.editOld, new_string: `${S.editNew} // ${S.openaiKey}` },
    }),
    assistant('msg_P5', {
      type: 'tool_use',
      id: 'toolu_P5',
      name: 'Write',
      input: { file_path: S.windowsPath, content: `${S.githubToken}\n${S.privateKey}` },
    }),
    assistant('msg_P6', {
      type: 'tool_use',
      id: 'toolu_P6',
      name: 'NotebookEdit',
      input: { notebook_path: `${PROJECT}/notes.ipynb`, new_source: `print("${S.email}")` },
    }),
    // 화이트리스트 필드 자리에 개인정보가 들어온 경우도 걸러야 한다.
    assistant(
      'msg_P7',
      { type: 'tool_use', id: 'toolu_P7', name: S.email, input: { file_path: 'relative.txt' } },
      { entrypoint: S.email, version: S.homeDir },
    ),
    { ...assistant('msg_P8', { type: 'text', text: 'ok' }), message: { id: S.email, model: S.email, content: [], usage } },
    { ...common(), type: 'system', subtype: 'compact_boundary', content: S.compactSummary, compactMetadata: { trigger: 'auto', preTokens: 170000, postTokens: 9000, preservedSegment: { note: S.compactSummary } } },
    { ...common(), type: 'system', subtype: S.email, content: S.prompt },
    { type: 'file-history-snapshot', snapshot: { trackedFileBackups: { [`${S.credentialsDir}/credentials.json`]: { backupFileName: S.dbPassword } } } },
    { type: S.email, payload: S.anthropicKey },
    { type: 'cost-state', totalCostUSD: 0.42, hasUnknownModelCost: false, modelUsage: { [S.email]: {} } },
  ];
  const jsonLines = lines.map((line) => JSON.stringify(line));
  // 줄 중간이 깨진 경우: 파싱 오류 메시지에 줄 내용이 들어가므로, 메시지가 새어 나가지 않는지도 본다.
  jsonLines.splice(5, 0, `{"type":"user","note":"${S.dbPassword} ${S.email}",,,`);
  // 마지막 줄이 잘린 경우도 같은 이유로 넣는다.
  return `${jsonLines.join('\n')}\n{"type":"assistant","message":{"content":"${S.anthropicKey}`;
}
