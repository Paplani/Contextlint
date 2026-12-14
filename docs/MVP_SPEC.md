# ContextLint MVP 최종 스펙 (v1.0)

> 확정일: 2026-12-10
> **우선순위:** 이 문서 > `REVIEW_DECISIONS.md` > `REVIEW_BRIEF.md`. 서로 어긋나면 이 문서를 따릅니다. 처음 설계서 원문은 `REVIEW_BRIEF.md` 2절에 있습니다.
> **근거:**
> - `REVIEW_BRIEF.md`: 1차 검토
> - 2차 검토 결정(agy)
> - 2026-12-10 질문 답변: 백엔드 Day 4 배포, 7일 솔트, 패치 👍/👎와 복사 수 기록, 비콘에 버전과 파싱 실패 수 포함, NETWORK_ERROR 추가, 자동화 라벨 분리
> - 2026-12-11~12 추가 교차검증 결정: CLAUDE.md만 입력 허용, 방문 ID 기준 샘플 전환율, 월 예산 상한, Hook 카드는 v1.1, 파일 찾기 안내 변경
>
> **아직 정하지 않은 것은 10절에 모았습니다.** U1~U3는 Day 4 전에, U5는 Day 5 전에 정하면 됩니다. U4는 2026-12-11에 시작값을, U6은 2026-12-14에 공개로 정했습니다. Day 1~3 작업에는 영향이 없습니다.

## 0. 목표와 성공 지표

**목표:** 7일 안에 도메인과 HTTPS로 실제 배포하고, 실사용자를 모으고, 운영 로그와 피드백으로 개선한 수치를 기록으로 남깁니다.

| 지표 | 정의 | 출처 |
|---|---|---|
| 실사용자 | 7일 솔트 기간 안에 `analysis_completed`를 보낸 서로 다른 IP 해시 수. 목표 50~200. `input`(`upload`, `claude_md_only`, `sample`)별로 따로 셈. 목표에 어느 것을 넣을지는 U2 | `events` |
| 샘플 전환율 | 샘플을 분석한 방문 중, 같은 방문에서 `upload`도 분석한 방문의 비율. `claude_md_only`로 넘어간 비율도 따로 셈. 순서는 따지지 않고, 샘플을 여러 번 돌려도 방문 1개로 셈. 방문은 `visit_id`(6절 10)로 구분 | `events` (`analysis_completed`) |
| 패치 유용성 | 👍 수 / (👍 수 + 👎 수). 👎 사유별 분포도 함께 봄 | `events` (`patch_rated`) |
| 패치 복사율 | 복사된 고유 `patch_id` 수 / 생성된 `patch_id` 수 | `events` (`patch_copied`), `patches` |
| 형식 변화 감지 | 버전별로, 파싱 실패가 1줄 이상 있었던 분석의 비율 | `events` (`analysis_completed`) |
| 개선 기록 | 1차는 Day 5에서 Day 6 사이, 2차는 Day 6에서 Day 7 사이의 위 지표 변화 | admin stats |

IP 해시 방식의 한계도 함께 적어 둡니다.
- 같은 NAT 안의 여러 사람은 1명으로 셉니다.
- 통계 끄기를 켠 사용자는 세지 않습니다.

## 1. 범위

**MVP에 포함**
- Claude Code `.jsonl` 분석: 파일 1개가 세션 1개, 한 번에 최대 5개 선택
- CLAUDE.md / AGENTS.md 정적 린터. **`.jsonl` 없이 CLAUDE.md / AGENTS.md만 올려도** 린트와 패치를 받을 수 있음(`input=claude_md_only`)
- 패치 생성(outline 모드): 추가하면 좋은 섹션을 Markdown 블록으로 만들고 1클릭으로 복사
- `events`, admin stats

**v1.1로 미룸**
- Codex 파서
- 폴더 모드, `derived-from` 체인, 서브에이전트 파일 자동 연결
- 반복 수정 루프(M5)
- 종합 점수(0~100)
- CLAUDE.md 본문을 보내는 opt-in diff. Day 7에 시간이 남거나 피드백에서 요청이 나오면 진행합니다.
- `.claude/settings.json` Hook 카드. 지금 감지 규칙 중 Hook과 이어지는 것이 없어서 근거 없는 템플릿이 됩니다. 피드백에서 요청이 나오면 Day 7 2차 개선 후보로 둡니다.

## 2. 7일 일정

| Day | 할 일 | 끝났다고 보는 기준 |
|---|---|---|
| 1 | 도메인 구매. 프론트 정적 페이지 배포(Vercel 또는 CF Pages) + HTTPS + 테스트 CI. 스트리밍 파서와 화이트리스트 추출(3절). 합성 샘플 세션 fixture | 운영 URL이 HTTPS로 열림. CI에서 파서 시험 통과 |
| 2 | 지표(4절), 린터(5절), Vitest. 한국어 토큰 계수 보정(5.1) | 4·5절 규칙마다 시험 1개 이상 |
| 3 | 대시보드 UI(8절). 첫 화면 맨 위에 1클릭 샘플, 파일 찾기 안내(3.1), 신뢰 근거 블록, KPI, 차트 1개, 카드, 기준표, 전송 JSON 미리보기. CLAUDE.md만 올린 경우의 화면. Worker와 차트 코드는 첫 로딩 때 함께 받음(오프라인 진단용) | 샘플, 실제 `.jsonl`, CLAUDE.md만 올린 경우 모두 처음부터 끝까지 동작. 페이지를 연 뒤 네트워크를 끊어도 샘플 진단이 됨 |
| 4 | **먼저** 내 세션 3건과 CLAUDE.md만 올린 경우 1건의 요약 JSON으로 LLM 패치 품질을 확인하고 모델과 프롬프트를 정함. 그다음 FastAPI `suggest-patch`, `events`, admin stats, Pytest. **백엔드 Docker 운영 배포**(SQLite WAL, 영구 볼륨) | 패치 샘플 3건이 바로 붙여 넣을 수 있는 구체적 스니펫으로 나옴. 컨테이너를 재시작해도 DB가 남음 |
| 5 | **도그푸딩(2.1)**. 지인 3~5명이 운영 URL에서 사용 → **1차 개선 기록**. 100MB급 합성 파일 성능 확인. 개인정보 안내 마감 | 도그푸딩 Before/After 수치 기록. Chrome과 Safari에서 100MB 파일 분석 완료, 처리 시간 기록 |
| 6 | 공개 런칭: GeekNews, 디스콰이엇, LinkedIn, Reddit r/ClaudeAI·r/ClaudeCode. 글을 올리기 전에 커뮤니티마다 홍보 규정을 확인. **런칭 글 핵심 사례로 도그푸딩 결과(2.1) 사용.** Wi-Fi를 끈 채 진단이 되는 짧은 GIF 첨부(패치 생성은 빼고 진단까지만, 합성 fixture 파일로 녹화) | 커뮤니티별 홍보 규정 확인 기록 |
| 7 | **2차 개선**과 전후 수치 기록. 가드레일 실동작 기록 1쪽(422·429·503 실제 응답, 컨테이너 재시작 후 DB 보존, 개인정보 회귀 CI 통과) | admin stats 스냅숏 2개(패치 복사율, 👍/👎 사유 분포 포함), 가드레일 기록 1쪽 |

### 2.1 Day 5 체크리스트: 도그푸딩

**도그푸딩:** Day 1~4의 실제 개발 세션(`.jsonl`)과 v0 `CLAUDE.md`를 ContextLint에 직접 돌려 진단하고 패치합니다. Before/After 수치를 기록해 Day 6 런칭 글의 핵심 사례로 씁니다.

- [ ] **기준선:** 루트 `CLAUDE.md` v0(40줄 이내 최소본)를 `docs/dogfood/CLAUDE.v0.md`에 보존합니다(2026-12-10 작성). Day 1~4에 `CLAUDE.md`를 고치면 날짜와 내용을 `docs/dogfood/LOG.md`에 적습니다.
- [ ] **진단(Before):**
  - 대상 파일: `~/.claude/projects/<이 저장소 경로>/`의 Day 1~4 세션 파일(서브에이전트 파일 제외)
  - 세션마다 기록할 것: KPI(4.4), R1~R3, T1~T4, M1
  - v0 `CLAUDE.md` 린트 결과도 기록합니다(L1~L3).
- [ ] **패치:** 운영 URL에서 `suggest-patch`로 보강 섹션을 받아 `CLAUDE.md`에 적용합니다. 받은 섹션과 적용 여부를 기록합니다.
- [ ] **After:** U5에서 정한 비교 대상으로 같은 수치를 다시 잽니다.
- [ ] **결과 정리:** Before/After 표를 `docs/dogfood/RESULT.md`에 정리합니다.
  - 런칭 글에는 수치와 대시보드 캡처만 씁니다.
  - **원본 로그, 프롬프트, 실제 경로는 공개하지 않습니다.**
  - 캡처에 파일명이 보이면 가립니다.

## 3. 입력과 파싱 규칙

### 3.1 입력
- `.jsonl` 파일을 끌어다 놓거나 선택합니다. 한 번에 최대 5개이고, **파일마다 따로 분석**하며 화면에서 세션을 골라 봅니다.
- CLAUDE.md / AGENTS.md는 같은 상자에 올립니다. **`.md`만 올리면** 세션 지표 없이 린터 패널과 패치 영역만 보여 주고, `analysis_completed`의 `input`은 `claude_md_only`입니다.
- **서브에이전트 기록만 올린 경우:** 파일명이 `agent-*.jsonl`이거나 assistant 줄이 모두 `isSidechain=true`이면 배지를 붙입니다. 배지 문구는 "서브에이전트 기록이에요. 부모 세션과 따로 집계돼요"입니다.
- **파일 찾기 안내(기본, 셸 없음):** 경로 복사 버튼과 OS별 파일 선택 창 단축키를 보여 줍니다. OS를 감지해 그 OS 안내를 먼저 보여 주고, 다른 OS는 탭으로 둡니다.
  - macOS: 파일 선택 창에서 `Cmd+Shift+G`를 누르고 `~/.claude/projects` 붙여 넣기
  - Windows: 파일 선택 창 주소 표시줄에 `%USERPROFILE%\.claude\projects` 붙여 넣기
  - Linux: 파일 선택 창에서 `Ctrl+L`을 누르고 `~/.claude/projects` 붙여 넣기
  - 안내 문구: "작업 폴더 경로를 `-`로 이은 이름의 폴더(예: `-Users-me-myapp`)를 열고, 수정한 날짜순으로 정렬하면 맨 위가 가장 최근 세션이에요"
  - Day 3에 OS마다 실제로 열리는지 확인합니다. 확인할 기기가 없는 OS는 미확인으로 기록합니다.
- **폴더 열기 명령(보조, 기본으로 접어 둠, 터미널 사용자용 복사 버튼):**
  - macOS: `open ~/.claude/projects`
  - Windows: `explorer %USERPROFILE%\.claude\projects`
  - Linux: `xdg-open ~/.claude/projects`

### 3.2 읽기
1. File 객체를 그대로 Web Worker에 넘깁니다.
2. `file.stream().pipeThrough(new TextDecoderStream())`로 읽고 줄 단위로 나눕니다. 청크 경계에 걸린 줄은 버퍼에 이어 붙이고, 끝의 `\r`은 지우고, 빈 줄은 건너뜁니다.
3. 줄마다 `JSON.parse(line)`을 한 **직후에** 3.3의 필드만 꺼내고, 파싱한 객체와 줄 문자열의 참조를 바로 끊습니다.
   - **파싱하기 전에 문자열을 치환하지 않습니다.**
   - 이미지, 본문 텍스트, thinking, 도구 결과 본문은 길이만 숫자로 남기고 버립니다.
4. 파싱 실패 처리:
   - 마지막 줄만 실패하면 `truncated_tail=true`로 표시하고 실패 수에는 넣지 않습니다(기록 중인 세션).
   - 그 밖의 실패는 `parse_failed_lines`에 더합니다.
5. 분석 중에 새 파일이 들어오면 돌고 있던 Worker를 `terminate()`하고 새 Worker로 바꿉니다. 분석 중에는 파일별 진행 표시(읽은 바이트 기준)를 보여 줍니다.

### 3.3 화이트리스트

| 레코드 | 꺼내는 필드 |
|---|---|
| `type: assistant` | `message.id`, `message.model`, `message.usage`의 `input_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, `output_tokens`, `isSidechain`, `isApiErrorMessage`, `entrypoint`, `version`, `timestamp`. `content[]`의 `tool_use` 블록에서는 `id`, `name`, `input.file_path`, `input.offset`, `input.limit`, `input.command`(4.0 참고) |
| `type: user` | `content[]`의 `tool_result` 블록에서 `tool_use_id`, `is_error`, 결과 본문의 ASCII 글자 수와 비ASCII 글자 수 |
| `type: system`, `subtype: compact_boundary` | `compactMetadata.trigger`(`auto` 또는 `manual`), `preTokens`, `postTokens`, `timestamp` |
| `type: cost-state` | `totalCostUSD`, `hasUnknownModelCost`. 누적값이라 **마지막 레코드 값을 씀**(실측 83건 모두 증가) |
| 그 밖의 23종 이상 | 종류별 개수만 셈(`ignored_records`). 실패로 처리하지 않음 |

**중복과 제외 규칙**
- **같은 `message.id`가 여러 줄에 나오면** usage는 처음 한 번만 셉니다. 한 줄에 블록이 하나씩 들어 있으므로 `tool_use` 블록은 모든 줄에서 모읍니다. 실측으로는 반복 줄을 그대로 더하면 약 2.4배가 됩니다.
- usage에서 뺄 것: `model == "<synthetic>"`, `isApiErrorMessage == true`.
- `isSidechain == true`인 줄은 "파일 안 서브에이전트"로 따로 모읍니다. 지표는 메인 체인만으로 계산합니다.

**경로와 명령은 브라우저 밖으로 나가지 않습니다.**
- 경로: Worker는 경로 해시와 파일명(디렉터리 제외)만 돌려줍니다. 화면에 표시할 때만 쓰고 네트워크로는 보내지 않습니다. 서버로 보내는 것은 확장자뿐입니다.

## 4. 세션 지표

### 4.0 공통 정의
- **호출:** 메인 체인에서 서로 다른 `message.id` 하나. 3.3의 제외 규칙을 적용합니다.
- **컨텍스트 크기:** `C_t = input + cache_read + cache_creation`. 압축 경계를 기준으로 구간을 나눕니다.
- **토큰 추정:** `estTokens = ascii/4 + nonAscii/1.5`. 계수는 Day 2에 보정합니다. 화면에는 "추정, ±20%"라고 적습니다.
- **명령 요약:** `input.command`의 첫 단어와 하위 명령만 남깁니다.
  - 첫 단어 허용 목록: `npm npx pnpm yarn node python pytest uv pip go cargo make git docker`. 나머지는 `other`.
  - 하위 명령은 `^[a-z0-9:_-]{1,20}$`에 맞을 때만 남깁니다.
- **경계:** 모든 임계값은 `≥`입니다.
- **판정 조건:** 호출이 10회 이상일 때만 경고를 판정합니다.
- **호출이 10회 미만인 세션:**
  - 경고 대신 "표본 부족" Info를 붙입니다. 기본 지표, 차트, 린터는 그대로 보여 줍니다.
  - `entrypoint`가 `sdk-cli` 또는 `sdk-ts`이면 "(자동화 세션 감지)"를 덧붙입니다.

### 4.1 메인 지표 (항상 표시)

| ID | 지표 | 계산식 |
|---|---|---|
| T1 | 토큰 | 입력, 캐시 읽기, 캐시 쓰기, 출력별 합계 |
| T2 | 자동 압축 횟수 | `trigger == auto`의 개수. 수동은 따로 표시 |
| T3 | 첫 호출 컨텍스트 | `C_1` |
| T4 | USD (보조) | `cost-state`가 있으면 그 값을 "Claude Code 기록값"으로 표시. 없으면 `pricing.json`(날짜를 적은 단가표)으로 계산해 "API 단가 환산 추정치"로 표시. 단가표에 없는 모델이 있거나 `hasUnknownModelCost`이면 N/A |

### 4.2 규칙 (KPI의 통과 수에 들어가는 3개)

| ID | 규칙 | 계산식 | 경고 조건 | 화면 표시 |
|---|---|---|---|---|
| R1 | 컨텍스트 폭증 | 압축 횟수 T2. 스파이크는 같은 구간 안의 `ΔC_t = C_t − C_{t−1}` | 자동 압축 **≥ 2** | ΔC ≥ 30,000인 스파이크 목록(Info). 세션 전체에서 결과가 가장 큰 도구 호출 Top 3(이름, 파일명, `estTokens`) |
| R2 | 중복 읽기 | 같은 `(path, offset, limit)`을 다시 Read했고, 그 사이 같은 path에 Edit/Write/MultiEdit/NotebookEdit가 없음. 압축 구간마다 초기화 | 세션에서 **≥ 3**회 | "N회 중복 (약 X.XK 토큰 추정)". 낭비 토큰 = 중복 Read 결과의 `estTokens` 합 |
| R3 | 명령 실패 연쇄 | Bash 호출만 모은 순서에서 `is_error == true`가 이어진 최대 길이. 결과가 없는 호출은 건너뜀 | **≥ 3** | 최대 길이, 실패 사이에 끼인 Edit/Write 수, 실패한 명령 요약 |

R3 참고: Claude Code는 `grep`에서 일치 없음, `diff`에서 다름처럼 의미가 정상인 종료 코드를 이미 `is_error=false`로 기록합니다(`returnCodeInterpretation` 75건 모두). 그래서 따로 처리할 필요가 없습니다.

### 4.3 정보 지표

| ID | 지표 | 계산식 | 경고 조건 |
|---|---|---|---|
| M1 | 캐시 히트율 | 첫 호출을 뺀 `Σ read / Σ C` | 호출 ≥ 10일 때 **< 0.7**이면 경고 배지. 호출이 10회 미만이면 Info |

M1은 규칙 통과 수에 넣지 않습니다. 실측으로는 사람이 연 세션 44개 중 0.7 미만이 0개였습니다.

### 4.4 상단 KPI
- **규칙 통과 수:** 모두 통과하면 "3/3 양호", 아니면 "경고 N건 (양호 X/3)".
- **추정 낭비 토큰 합계:** R2의 낭비 토큰 합계. MVP에서는 이것만 낭비로 셉니다.
- 그 밖에 T1 합계, T2, T3, T4를 표시합니다.

## 5. CLAUDE.md / AGENTS.md 린터 (브라우저에서만)

언어 토글과 관계없이 한국어와 영어 사전을 **항상 함께** 검사합니다. 사전은 **언어별로 15개를 넘기지 않습니다.**
- 코드 블록, 인라인 코드, 인용문 안은 검사하지 않습니다(L3).
- `@경로`로 가져온 줄은 "가져온 파일은 확인 불가"로 표시합니다.

### 5.1 L1 고정 토큰
- `estTokens`로 계산하고 ±20% 추정치임을 표시합니다. 경고는 띄우지 않습니다.
- 세션 파일도 올렸다면 T3(첫 호출 컨텍스트)을 옆에 보여 줍니다.
- **Day 2 보정:** 공개 예문(한국어 3개, 영어 3개)의 실제 토큰 수와 비교해 계수를 고칩니다.

### 5.2 L2 필수 섹션
제목과 본문을 모두 찾고, 하나라도 맞으면 섹션이 있는 것으로 봅니다.

| 섹션 | 없을 때 | 한국어 | 영어 | 공통(명령 패턴) |
|---|---|---|---|---|
| `verify_commands` | **warn** | 검증, 테스트, 빌드, 린트, 타입 검사, 실행 방법, 확인 명령 | test, build, lint, typecheck, verify, how to run | `npm (run )?(test\|build\|lint)`, `pnpm`, `yarn`, `pytest`, `go test`, `cargo (test\|build)`, `make `, `uv run`, `ruff`, `mypy`, `vitest`, `jest` |
| `file_boundaries` | info(tip) | 수정 금지, 건드리지, 읽기 전용, 생성된 파일, 폴더 구조, 경계 | do not edit, don't modify, read-only, generated, off-limits, project structure | — |
| `approval_rules` | info(tip) | 승인, 허락, 묻고, 확인받, 커밋하지, 배포 전 | ask before, approval, permission, confirm, never commit, do not push | — |

### 5.3 L3 모호한 지시어 (tip 등급)
- 한국어: 적절히, 적당히, 가능하면, 가급적, 깔끔하게, 알아서, 필요시, 필요하면, 최대한, 웬만하면, 상황에 맞게
- 영어: appropriately, as needed, if possible, try to, when necessary, best practices, properly, reasonable, as much as possible, robust, clean up

같은 문장에 숫자, 인라인 코드, 명령어가 있으면 넘어갑니다.

## 6. 개인정보와 보안 (절대 규칙)

1. **원본 `.jsonl`과 그 안의 문자열은 브라우저 밖으로 나가지 않습니다.** 네트워크로 나가는 것은 7절 스키마에 맞는 JSON뿐입니다.
2. 서드파티 분석 SDK와 오류 추적 SDK(GA, Sentry 등)를 쓰지 않습니다. 콘솔이나 오류 메시지에 로그 줄 내용을 넣지 않습니다.
3. CSP `connect-src`는 `'self'`와 API 출처만 허용합니다.
4. 패치를 요청하기 전에 "보낼 JSON 미리보기"를 보여 줍니다.
5. 시크릿 정규식 검사(블랙리스트)는 두 곳에만 적용합니다.
   - (1) CLAUDE.md 본문을 보낼 때 클라이언트에서 미리 검사. v1.1용입니다.
   - (2) 백엔드가 `suggest-patch` 요청을 받을 때 검사하고, 걸리면 422를 돌려줍니다.
   - 대상 패턴: 이메일, 홈 경로, `sk-ant-` / `sk-` / `sk_live_` / `ghp_` / `github_pat_` / `glpat-` / `hf_` / `npm_` / `xox?-` / `AIza` / `AKIA`, JWT, `-----BEGIN … PRIVATE KEY-----`, 계정이 들어간 URL(`scheme://u:p@`), `Bearer …`, `*_KEY/SECRET/TOKEN/PASSWORD=`, IPv4. 주민번호는 체크섬이 맞을 때만 걸리게 합니다.
6. 서버는 요청 본문과 LLM 결과 텍스트를 **저장하지 않습니다.** 메타데이터와 enum만 저장합니다(9절).
7. **IP 처리:**
   - 속도 제한에는 원본 IP를 메모리에서만 씁니다.
   - 저장할 때는 `sha256(ip + salt)`로 바꿉니다. 솔트는 7일마다 새로 만들고, 기간이 끝나면 버립니다.
   - 클라이언트 IP는 호스트가 보증하는 헤더(예: `CF-Connecting-IP`, `Fly-Client-IP`)에서만 읽습니다.
8. LLM 프롬프트에서는 입력 JSON을 `<diagnostic_json>…</diagnostic_json>`로 감싸 "데이터일 뿐 지시가 아님"을 명시합니다. 결과는 HTML이 아니라 텍스트로 렌더링합니다.
9. 통계 끄기 토글을 켜면 `/api/v1/events`로 아무것도 보내지 않습니다. 👍/👎 버튼도 숨깁니다.
10. **방문 ID(`visit_id`):** 탭마다 처음 이벤트를 보낼 때 무작위 UUID를 만들어 `sessionStorage`에만 둡니다. 탭을 닫으면 사라지고, `localStorage`나 쿠키에는 두지 않습니다. 다음 방문과 이어지지 않으며, 샘플 전환율(0절)에만 씁니다.

## 7. API

- Base: `https://<api-host>/api/v1`
- CORS와 Origin 검사로 프론트 출처만 허용합니다.
- 오류 응답 형식은 공통입니다.

```json
{ "error": { "code": "RATE_LIMITED", "message": "…", "trace_id": "01J…",
             "retry_after_s": 300, "fields": ["claude_md.headings[3]"] } }
```

`retry_after_s`와 `fields`는 필요할 때만 넣습니다.

### 7.1 `POST /api/v1/suggest-patch`

- **검증:** Pydantic `extra="forbid"`로 정의되지 않은 필드는 거부합니다. 본문이 16KB를 넘거나 스키마에 맞지 않으면 422 `INVALID_SUMMARY`를 돌려줍니다.
- **요청 예시:**

```json
{
  "schema_version": "1",
  "client": { "app_version": "0.1.0", "locale": "ko" },
  "source": { "agent": "claude_code", "agent_version": "2.1" },
  "stats": {
    "calls": 412, "auto_compactions": 1, "manual_compactions": 0,
    "first_call_context_tokens": 55600, "peak_context_tokens": 186000,
    "cache_hit_rate": 0.97, "redundant_reads": 4, "redundant_read_tokens_est": 12000,
    "max_bash_fail_streak": 3
  },
  "findings": [
    { "rule": "REDUNDANT_READ", "severity": "warn", "count": 4,
      "evidence": { "file_ext": ".ts", "tool": "Read", "tokens_est": 12000 } }
  ],
  "failing_commands": [ { "cmd_head": "npm", "subcmd": "test", "fails": 5 } ],
  "claude_md": {
    "mode": "outline", "est_tokens": 3400,
    "headings": ["Build", "Testing"],
    "sections": { "verify_commands": true, "file_boundaries": false, "approval_rules": false },
    "lint": [ { "rule": "MISSING_SECTION", "section": "file_boundaries", "line": null },
              { "rule": "VAGUE_TERM", "term": "적절히", "line": 12 } ]
  }
}
```

**필드 제약**

| 필드 | 제약 |
|---|---|
| `schema_version` | `"1"` |
| `client.locale` | `ko` \| `en` |
| `source.agent` | `claude_code` |
| `source.agent_version` | `^\d{1,3}\.\d{1,3}$` 또는 null |
| `stats.*` | 0 이상의 정수, 상한 10⁹. `cache_hit_rate`는 0~1 또는 null |
| `findings` | 최대 10개. 규칙마다 1개로 묶고 건수는 `count`에 넣음(그래서 실제로는 최대 5개). `evidence`는 그 규칙에서 추정 토큰이 가장 큰 항목의 값 |
| `findings[].rule` | `CONTEXT_SPIKE`, `AUTO_COMPACTION`, `REDUNDANT_READ`, `BASH_FAIL_STREAK`, `LOW_CACHE_HIT` 중 하나 |
| `findings[].severity` | `info` \| `warn` |
| `evidence.file_ext` | `^\.[a-z0-9]{1,8}$` 또는 null |
| `evidence.tool` | 알려진 도구 이름 또는 `other` |
| `failing_commands` | 최대 5개. `cmd_head`는 4.0의 허용 목록. `subcmd`는 `^[a-z0-9:_-]{1,20}$` 또는 null |
| `claude_md` | null 가능(CLAUDE.md를 올리지 않은 경우) |
| `source`, `stats`, `findings`, `failing_commands` | CLAUDE.md만 올린 경우 `source`와 `stats`는 null, 나머지는 빈 목록. `stats`와 `claude_md`가 둘 다 null이면 422 `INVALID_SUMMARY` |
| `claude_md.mode` | `outline`만 허용 |
| `claude_md.headings` | 최대 30개, 각 60자 이하. **자유 텍스트이므로 서버에서 시크릿 검사를 함** |
| `claude_md.lint` | 최대 20개 |
| `claude_md.lint[].term` | 5.3 사전에 있는 값만 허용 |
| `claude_md.body` | **MVP 스키마에 없음** (v1.1) |

- **응답 200:**

```json
{
  "patch_id": "uuid",
  "sections": [
    { "section": "file_boundaries", "title": "File boundaries",
      "markdown": "## File boundaries\n- …", "reason_rules": ["REDUNDANT_READ"] }
  ],
  "model": "…",
  "usage": { "input_tokens": 0, "output_tokens": 0 },
  "est_cost_usd": 0.0
}
```

- `sections`는 최대 5개이고, `markdown`은 섹션마다 4,000자 이하입니다.
- `reason_rules`에는 `findings[].rule` 값이나 린트 규칙 값(`claude_md.lint[].rule`)을 넣습니다. CLAUDE.md만 올린 경우에는 린트 규칙 값만 들어갑니다.
- 서버는 LLM 출력이 이 형식에 맞는지 확인하고, 맞지 않으면 502 `UPSTREAM_ERROR`를 돌려줍니다.
- **비용 제어:**
  - `DAILY_BUDGET_USD`(필수 환경변수, 시작값 1): 넘으면 하드스톱하고 503 `DAILY_BUDGET_EXHAUSTED`를 돌려줍니다.
  - `MONTHLY_BUDGET_USD`(필수 환경변수, 시작값 5): 같은 달 `budget.spent_usd` 합이 넘으면 하드스톱하고 503 `MONTHLY_BUDGET_EXHAUSTED`를 돌려줍니다. 월 운영비 1~2만 원 제약 안에 LLM 비용을 묶기 위한 상한입니다.
  - 두 값은 Day 4에 모델을 고르고 패치 1회 비용을 잰 뒤 조정합니다.
  - 검사 순서는 월 예산 → 하루 예산입니다. 호출 전에 검사하고 호출 후 실제 비용을 기록하므로, 동시에 들어온 요청 수만큼 상한을 조금 넘을 수 있습니다.
  - LLM 호출은 30초 timeout이고 `max_tokens`에 상한을 둡니다.
  - IP별 제한 값은 미정입니다(10절).

### 7.2 `POST /api/v1/events` → 204

`event` 값으로 형식을 나눕니다. 정의되지 않은 필드는 거부합니다(`extra="forbid"`).

```json
{ "event": "analysis_completed", "schema_version": "1", "app_version": "0.1.0", "visit_id": "uuid",
  "input": "upload", "agent": "claude_code", "agent_version": "2.1", "parse_failed_lines": 0 }
{ "event": "patch_copied", "schema_version": "1", "patch_id": "uuid", "section": "file_boundaries" }
{ "event": "patch_rated", "schema_version": "1", "patch_id": "uuid", "rating": "down", "reason": "too_generic" }
```

- `analysis_completed`는 분석이 끝날 때마다 1회 보냅니다.
  - `input`: `upload` | `claude_md_only` | `sample`
  - `visit_id`: UUID v4 형식(6절 10). `analysis_completed`에만 넣고, 다른 이벤트에는 없습니다(DB에는 null).
  - `claude_md_only`이면 `agent`, `agent_version`, `parse_failed_lines`는 null이고, 형식 변화 감지 지표에서 뺍니다.
  - `parse_failed_lines`: 마지막 잘린 줄은 넣지 않습니다.
- `patch_rated`:
  - `rating`: `up` | `down`
  - `reason`: `too_generic` | `not_fit` | `already_exists`. `down`일 때만 넣고, `up`이면 null입니다.
- **서버 처리:** IP 해시(6절 7)를 저장하고, 응답은 항상 204입니다.
- **남용 방지:** 본문이 2KB를 넘거나 형식이 틀리면 422입니다. 같은 IP에서 1분에 30회를 넘는 요청은 저장하지 않고 그대로 204를 돌려줍니다(화면 변화 없음).

### 7.3 `GET /api/v1/admin/stats`
- `Authorization: Bearer <ADMIN_TOKEN>`(환경변수)가 필요하고, 맞지 않으면 401입니다.
- 화면은 없고 `curl`로 봅니다.
- 반환하는 항목:
  - 솔트 기간별 고유 사용자 수(`upload`, `claude_md_only`, `sample` 따로)
  - 일별 샘플 전환율(0절): `sample → upload`, `sample → claude_md_only`
  - 일별 분석 수
  - 버전별 파싱 실패 비율
  - 패치 생성 수, 복사율, 👍 비율, 👎 사유 분포
  - API 지연 p50·p95, 일별 LLM 비용, 당월 누적 LLM 비용
  - 오류 코드별 개수

### 7.4 `GET /api/v1/health` → 200 `{ "ok": true }`

## 8. 대시보드 UI
- **첫 화면 맨 위:** 1클릭 샘플 체험(합성 데이터). 그 아래 업로드 상자(`.jsonl`, CLAUDE.md / AGENTS.md)와 파일 찾기 안내(3.1).
- **신뢰 근거 블록(첫 화면):** 파일 읽기와 진단은 브라우저 안에서만 돌고, 그 코드에는 네트워크 호출이 금지되어 있음(ESLint 규칙). 분석이 끝나면 파일 내용이 없는 익명 통계 1건만 보내고, 통계 끄기로 막을 수 있음(6절 9). 가짜 비밀 26종을 넣은 회귀 시험. 패치 요청 전에 보낼 JSON 미리보기. GitHub 저장소 링크(U6).
- **결과 화면:**
  1. KPI(4.4)
  2. 차트 1개: 호출별 `C_t` 선. 압축 지점을 표시하고, 150포인트가 넘으면 다운샘플링하며 애니메이션은 끕니다.
  3. 규칙 카드 R1~R3
  4. 정보 카드 T1~T4, M1
  5. 린터 패널
  6. 기준표(4·5절의 임계값 공개)
  7. 패치 영역: 생성, 복사, 👍/👎
- **CLAUDE.md만 올린 경우:** 위 5(린터 패널)와 7(패치 영역)만 보여 줍니다(3.1).
- **여러 세션을 올린 경우:** 패치는 지금 선택한 세션 1개(와 올린 CLAUDE.md)로 만듭니다. 패치 결과는 세션별로 브라우저 메모리에 두어, 같은 세션으로 돌아와도 다시 요청하지 않습니다.
- 패치를 요청하는 동안에는 생성 버튼을 잠급니다.
- EN/KO 토글은 UI 문구와 보고서에만 적용합니다(린터 사전과는 무관).
- **서버 오류는 패치 영역에서만 처리하고 진단 대시보드는 항상 그대로 둡니다.**

## 9. 저장 (SQLite WAL, 영구 볼륨)

| 테이블 | 컬럼 |
|---|---|
| `traces` | id, ts, route, status, error_code, latency_ms, model, input_tokens, output_tokens, cost_usd, schema_version, agent_version, ip_hash |
| `patches` | patch_id, ts, model, sections(enum 목록), finding_rules(enum 목록). **텍스트는 저장하지 않음** |
| `events` | id, ts, day, event, visit_id, input, agent_version, parse_failed_lines, patch_id, section, rating, reason, ip_hash, salt_period |
| `budget` | day, spent_usd |
| `salts` | period_start, salt. 기간이 끝나면 행을 지움 |

## 10. 미확정 (U1~U3는 Day 4 전, U5는 Day 5 전에 결정. U4와 U6은 결정됨. Day 1~3에는 영향 없음)

| 항목 | 무엇이 모호한가 | 예시 | 바뀌는 것 | 제안 |
|---|---|---|---|---|
| U1 | `suggest-patch`의 IP별 호출 제한 값 | 같은 IP에서 10분에 5회 요청 | 429가 언제 뜨는지, 비용 소진 속도 | 10분 3회, 하루 10회 (Gemini 1차) |
| U2 | "실사용자" 목표 수치에 샘플만 해 본 사람과 CLAUDE.md만 올린 사람을 넣을지 | 샘플만 해 본 고유 IP 80, CLAUDE.md만 30, `.jsonl` 업로드 40 | 보고하는 숫자(데이터는 `input` 필드로 모두 남음) | `.jsonl` 업로드만 셈. `claude_md_only`와 샘플은 따로 보고 |
| U3 | `events` 전송이 실패했을 때 화면 동작 | 오프라인에서 👍 클릭 | 오류 표 | 화면 변화 없음, 재시도 없음 |
| U4 | **결정(2026-12-11):** 하루 $1, 월 $5로 시작. Day 4에 패치 1회 비용을 잰 뒤 조정(7.1) | 하루 $3를 30일 쓰면 $90로 월 운영비 제약을 넘음 | 하루·한 달에 만들 수 있는 패치 수 | — |
| U5 | 도그푸딩 After를 무엇으로 잴지. 린트 결과는 패치 직후 바로 비교할 수 있지만, 세션 지표는 패치를 적용한 뒤 새 세션이 있어야 비교할 수 있음 | Before는 v0 린트 tip 2건과 Day 1~4 세션의 중복 읽기 평균 2회. After는 패치를 적용한 린트 tip 0건과 Day 5 세션 2개의 중복 읽기 평균 ?회. 설계를 agy에서 하고 Claude Code에는 작은 작업만 맡기면 세션이 호출 10회 미만이 되어 "표본 부족"으로 판정이 생략될 수 있음 | Day 5 일정(패치 후 세션을 몇 개 더 돌릴지), 런칭 글 수치의 성격 | 둘 다 기록함. 런칭 글의 헤드라인은 "린트 Before/After + Day 1~4 세션에서 발견한 문제"로 하고, 세션 지표 After는 표본 수를 함께 적은 보조 수치로 씀 |
| U6 | **결정(2026-12-14):** 저장소를 공개하고, 첫 화면 신뢰 근거 블록과 런칭 글에 링크를 겁니다. 개인 작업 문서는 `docs/private/`(커밋하지 않음)에 둡니다 | 개발자가 "정말 안 보내나"를 파서 코드와 네트워크 금지 규칙으로 직접 확인함 | 신뢰 근거 블록, 런칭 글 | — |

## 11. 오류 처리 표 (확정)

서버 오류는 모두 **패치 영역에서만** 처리합니다. 진단 대시보드는 그대로 둡니다.

| 상황 | HTTP / 코드 | 사용자 문구 | 화면 동작 |
|---|---|---|---|
| `.jsonl`이나 `.md`가 아니거나, `.jsonl`에 assistant/user 레코드가 0건 | (클라이언트) `UNSUPPORTED_FORMAT` | "Claude Code 세션 로그(.jsonl)나 CLAUDE.md / AGENTS.md만 분석할 수 있어요" **(2026-12-11 문구 변경, 확인 대기)** | 머무름, 다시 선택 |
| 일부 줄을 읽지 못함 | (클라이언트) `PARTIAL_PARSE` | "N줄을 읽지 못해 건너뛰었어요" | 결과 표시 + 배너 |
| Worker 처리 실패 | (클라이언트) `WORKER_FAILED` | "파일을 처리하지 못했어요 (크기 초과 또는 손상된 형식)" | 머무름, 재시도 |
| 서버에 연결하지 못함 | (클라이언트) `NETWORK_ERROR` | "연결이 끊겼어요. 진단 결과는 그대로 있어요" | 패치 영역만 재시도 버튼 |
| 스키마 불일치 또는 16KB 초과 | 422 `INVALID_SUMMARY` | "새 버전이 나왔어요. 새로고침해 주세요" | 새로고침 버튼 |
| 민감정보 감지 | 422 `SENSITIVE_CONTENT` | "민감정보로 보이는 값이 있어 보내지 않았어요" | 머무름, `fields`에 해당하는 항목 표시 |
| 요청 과다 | 429 `RATE_LIMITED` + `Retry-After` | "N분 뒤 다시 시도해 주세요" | 패치 버튼만 카운트다운하며 비활성 |
| 하루 예산 소진 | 503 `DAILY_BUDGET_EXHAUSTED` | "오늘 생성 한도가 찼어요. 진단 결과는 그대로 볼 수 있어요" | 패치 영역만 비활성 |
| 월 예산 소진 **(2026-12-11 추가, 확인 대기)** | 503 `MONTHLY_BUDGET_EXHAUSTED` | "이번 달 생성 한도가 찼어요. 진단 결과는 그대로 볼 수 있어요" | 패치 영역만 비활성 |
| LLM 오류 또는 출력 형식 불일치 | 502 `UPSTREAM_ERROR` | "잠시 후 다시 시도해 주세요" | 패치 영역만 재시도 버튼 |
| LLM 시간 초과 | 504 `UPSTREAM_TIMEOUT` | "잠시 후 다시 시도해 주세요" | 패치 영역만 재시도 버튼 |
| 서버 오류 | 500 `INTERNAL` | "문제가 생겼어요 (추적 ID: …)" | 머무름 |
| admin 토큰 오류 | 401 `UNAUTHORIZED` | (화면 없음) | — |

**상태 배지** (오류가 아님)
- "표본 부족": 4.0 참고. SDK 세션이면 "(자동화 세션 감지)"를 덧붙입니다.
- 서브에이전트 기록: 3.1 참고.

## 12. 시험 기준 (CI)
- **파서 fixture:**
  - 같은 `message.id`가 여러 줄에 나옴
  - 모르는 레코드 종류
  - 마지막 줄이 잘림
  - CRLF
  - 4MB짜리 한 줄
  - `<synthetic>` 모델
  - 자동 압축과 수동 압축
  - `isSidechain`
  - `cost-state` 2건(마지막 값을 써야 함)
  - 줄 중간의 JSON 깨짐
- **지표:** R1~R3, M1마다 임계값 바로 아래·같음·위 3가지 경우를 시험합니다(`≥` 확인).
- **린터:** 섹션마다 있음과 없음, 코드 블록 안의 모호어는 제외되는지, 한국어·영어 혼용 문서.
- **CLAUDE.md만 입력:** `.md`만 올리면 세션 지표 없이 린트 결과가 나오고, 이벤트의 `input`이 `claude_md_only`인지.
- **백엔드(Pytest):**
  - 정의되지 않은 필드는 422
  - 16KB를 넘으면 422
  - 시크릿이 들어 있으면 422 `SENSITIVE_CONTENT`
  - 하루 예산을 넘으면 503 `DAILY_BUDGET_EXHAUSTED`, 월 예산을 넘으면 503 `MONTHLY_BUDGET_EXHAUSTED`
  - `stats`와 `claude_md`가 둘 다 null이면 422, `stats`만 null이면 200
  - 속도 제한을 넘으면 429
  - `events` 형식마다 204와 잘못된 형식에 422(`input=claude_md_only`, UUID가 아닌 `visit_id` 포함), 2KB 초과 422, 같은 IP 1분 30회 초과분은 저장하지 않음
  - admin 토큰이 없으면 401
- **네트워크 금지 규칙:** `npm run lint`가 `src/core`에서 네트워크 API를 쓰면 오류로 잡습니다(CI).
- **개인정보 회귀:** 시크릿 모음(현재 26종)이 든 fixture 세션을 분석했을 때, 나가는 요청 본문에 그 문자열이 하나도 없어야 합니다.
