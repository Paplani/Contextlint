# ContextLint 1주 MVP — 2차 검토 요청 문서

> 이 문서 하나로 전체 맥락을 알 수 있게 썼습니다. 원본 설계서, 실제 로그 실측 결과, 1차 검토(Claude) 의견, 미결 질문이 모두 들어 있습니다.
> 작성일: 2026-12-09

---

## 0. 요청 사항 (먼저 읽어 주세요)

**역할:** 1차 검토와 독립적인 시각으로 반대 의견과 빠진 점을 찾는 2차 검토자.

**부탁하는 것**
1. 4절의 각 항목(ID: S·P·M·L·V)에 대해 **반대하거나 보완할 것만** ID를 붙여 답해 주세요. 동의하는 항목은 생략해도 됩니다.
2. 1차 검토가 **놓친 리스크**를 새 ID(`N1`, `N2` …)로 적어 주세요.
3. 5절 질문(Q1~Q6)마다 추천안과 그 이유를 적어 주세요. 최종 결정은 프로젝트 담당자가 합니다.

**지켜 주실 것**
- **3절의 실측 사실은 2026-12 실제 로그에서 확인한 값입니다.** 학습 데이터에 있는 예전 로그 형식과 다르더라도 3절을 우선해 주세요. 형식에 대해 확인되지 않은 주장을 할 때는 `[추정]`이라고 표시해 주세요.
- 일반론보다 **이 프로젝트의 7일 일정과 1인 개발**에 맞춘 구체적인 의견을 원합니다.

**답변 형식** (이 형식 그대로면 1차 검토자에게 붙여 넣어 바로 합칠 수 있습니다)
```
[ID] 반대|보완 — 한 줄 요지
근거: …
제안: …
```

---

## 1. 배경

- **목적:** 기능 개수보다 **실제 배포, 실사용자 피드백, 운영 지표로 개선한 기록**을 남기는 것이 핵심입니다.
- **조건:** 혼자 7일 안에 만듭니다.
- **기술 스택:**
  - 프론트: React + TypeScript + Vite + Tailwind + Recharts, 파싱은 WebWorker
  - 백엔드: FastAPI + SQLite(WAL) + SlowAPI

## 2. 원본 설계서 (원문)

```markdown
# [1주 MVP 설계서] ContextLint — AI 코딩 에이전트 세션 · CLAUDE.md 진단기
목표: 7일 내 도메인·HTTPS 실배포 → 국내외 실사용자 50~200명+ 확보 → 운영 로그·피드백 개선 수치까지 기록

## 1. 핵심 기능 (MVP 3축)
1. 세션 로그(.jsonl) 결정론적 진단 엔진 (클라이언트, $0)
   - Claude Code / Codex .jsonl 브라우저(WebWorker) 파싱 & 비밀값/코드 본문 마스킹
   - 토큰·캐시 히트율·추정 USD 비용 + 6대 안티패턴(반복 수정 루프, 컨텍스트 폭증, 자동 압축,
     중복 파일 읽기, 명령어 실패 연쇄, 종합 효율 점수)
2. CLAUDE.md / AGENTS.md 정적 린터 (클라이언트, $0)
   - 고정 토큰 비용 계산, 필수 섹션 누락 체크(검증 명령어·파일 경계·승인 규칙), 모호한 지시어 탐지
3. 맞춤형 CLAUDE.md 개선 패치 생성기 (FastAPI 백엔드, 경량 LLM 1회)
   - 익명화된 진단 요약 JSON만 전송 → Diff 형태 패치 생성 + IP Rate Limit + SQLite Trace(지연·비용·에러) 로깅

## 2. 7일 실행 체크리스트
- Day 1: ~/.claude, ~/.codex 실제 .jsonl 스키마 분석 → 클라이언트 파서 & 비밀값 마스킹 구현
- Day 2: 6대 안티패턴 진단 로직 + CLAUDE.md 정적 린터 + Vitest 단위 테스트
- Day 3: 대시보드 UI (드래그&드롭, 1클릭 샘플 체험, 차트, 안티패턴 카드, EN/KO 토글)
- Day 4: FastAPI /api/v1/suggest-patch + IP Rate Limit + SQLite Trace 로깅 + Pytest
- Day 5: 실제 세션 5건+ 검증, 대용량 WebWorker 성능 테스트, 프라이버시 안내 마감
- Day 6: Vercel/Cloudflare Pages + 백엔드 Docker 배포 + HTTPS 도메인 + GitHub Actions CI/CD
- Day 7: GeekNews · 디스콰이엇 · 링크드인 · Reddit(r/ClaudeAI) 동시 런칭
```

README의 핵심 원칙은 세 가지입니다.
1. 로그인 없이 10초 안에 써 볼 수 있다.
2. 원본 로그와 코드는 브라우저에서만 처리하고 서버로 올리지 않는다(Zero Raw-Code Upload).
3. 진단은 결정론적으로 하고, LLM은 패치를 만들 때 한 번만 부른다.

## 3. 실측 사실 (F)

**대상:** 개발자 한 명의 로컬 로그. Claude Code 2.1.x 파일 1,148개 중 표본 약 190개, Codex CLI 0.167과 0.174 파일 48개.
**방법:** 내용은 보지 않고 키·타입·개수·크기만 셌습니다.
**한계:** 한 사람의 사용 패턴이라 다른 사용자의 분포와 다를 수 있습니다.

| ID | 사실 | 수치 |
|---|---|---|
| F1 | 같은 API 응답이 콘텐츠 블록마다 별도 줄로 기록되고, 그 줄마다 usage가 똑같이 반복됨 | assistant 줄 7,852개, 고유 `message.id` 3,297개. 반복 줄 사이 usage 차이 0건. 줄마다 더하면 약 2.4배로 부풀려짐 |
| F2 | 최상위 `type`이 23종. 대화(assistant/user/system) 외 레코드가 많음 | `api-request`, `api-request-blob`, `data-flow-records`, `attachment`, `cost-state`, `file-history-snapshot`, `derived-from` 등. `api-request-blob` 안에도 tool_result 블록이 1,664개 있음 |
| F3 | 자동화(SDK) 세션이 대부분 | 표본 150개 중 126개가 `entrypoint: sdk-cli/sdk-ts`이고 API 호출이 2회 이하. 사람이 연 세션(`cli`, `claude-desktop`)은 24개 |
| F4 | 서브에이전트가 별도 파일 | 1,148개 중 350개가 `<sessionId>/subagents/agent-*.jsonl`. 메인 파일에도 `isSidechain` 줄이 있음 |
| F5 | 파일과 줄 크기 | 파일 p50 0.19MB, p90 3.7MB, p99 27.5MB, 최대 96MB(10MB 초과 41개). 한 줄 최대 3.9MB(1MB 초과 35줄). 이미지 base64 1,166개, 최대 678KB |
| F6 | usage 필드 구성 | `input_tokens`(캐시 읽기 제외), `cache_read_input_tokens`, `cache_creation_input_tokens`(5분과 1시간으로 나뉨), `output_tokens`, `thinking_tokens`, `service_tier`, `speed`, `server_tool_use.web_search_requests`. 모델은 여러 개가 섞이고 `<synthetic>`(usage 0)도 있음 |
| F7 | Claude Code가 비용을 직접 기록함 | `cost-state.totalCostUSD`, `modelUsage`(모델별) |
| F8 | 계정과 신원 필드가 로그에 있음 | `api-request.account`, `attachment.organizationUuid`, `attachment.identity`, 모든 줄의 `cwd`·`gitBranch`. 시스템 컨텍스트로 들어간 사용자 이메일 |
| F9 | Bash 결과 형태 | 같은 버전 안에서도 `toolUseResult` 키 조합이 10가지 이상(`backgroundTaskId`, `persistedOutputPath`, `returnCodeInterpretation` 등). 성공(`is_error=false`)인데 stderr가 있는 경우 296건 |
| F10 | Codex 토큰 기록 | `event_msg/token_count`와 `token_usage_record`가 각 358건으로 1:1(둘 다 더하면 2배). `total_token_usage`는 누적값이고, `last_token_usage`의 합은 마지막 total과 42개 파일 모두에서 같음. `cached_input_tokens ≤ input_tokens`가 358건 모두 성립(cached가 input에 포함되는 구조) |
| F11 | Codex 도구 | 도구 호출이 모두 `exec`(custom_tool_call) 하나. 파일 읽기와 수정이 셸 명령 안에 들어 있음 |
| F12 | 민감 패턴 (파싱한 문자열 값 기준, 걸린 문자열 수) | 홈 경로 `/Users/<이름>` 28,270 / 이메일 828 / IPv4 365 / `*_KEY=값` 형태 200 / 한국 전화번호 형태 34 / 주민번호 형태 3 / AWS 키 형태 3 / Google API 키 형태 1 / 개인키 헤더 2줄 / UUID 113,384 |

**세션별 지표 분포** (사람이 연 세션과 SDK 세션이 섞인 표본 149개, 메인 체인 기준)

| 지표 | p50 | p90 | p99 | 최대 |
|---|---|---|---|---|
| 고유 API 호출 수 | 1 | 50 | 259 | 440 |
| 최대 컨텍스트(토큰) | 19.6K | 195K | 506K | 619K |
| 첫 호출 컨텍스트 | 19.6K | 54K | 83K | 83K |
| 컨텍스트 증가 배율(최대/첫 호출) | 1.0 | 3.6 | 11.0 | 13.7 |
| 캐시 히트율 | 0.0 | 0.965 | 0.987 | 0.993 |
| 자동 압축 횟수 | 0 | 0 | 3 | 4 |
| 한 파일 최대 Edit 횟수 | 0 | 1 | 14 | 25 |
| 중복 Read 횟수 | 0 | 0 | 5 | 10 |
| Bash 연속 실패 최대 길이 | 0 | 1 | 4 | 4 |
| Bash 실패율 (Bash를 쓴 세션 26개) | 3.9% | 25% | 28.6% | 28.6% |

p50 값이 대부분 0이나 1인 것은 F3의 SDK 세션 때문입니다.

## 4. 1차 검토 의견 (Claude)

### S. 7일 범위
- **S1.** 가장 큰 리스크는 일정 순서입니다. Day 7에 런칭하면 피드백을 반영할 시간이 0일입니다. 그래서 다음 순서를 제안합니다.
  - Day 1: 도메인을 사고, 빈 페이지를 HTTPS로 배포하고 CI를 붙임
  - Day 5: 지인 3~5명이 먼저 써 봄
  - Day 6: 공개 런칭
  - Day 7: 피드백을 한 번 반영하고 전후 수치를 기록
- **S2.** Codex 파서는 런칭에서 빼고 v1.1로 미룹니다. 형식이 바뀌는 중이고(F10), 도구가 `exec` 하나뿐이라 안티패턴 절반을 계산할 수 없습니다(F11).
- **S3.** 안티패턴을 6개에서 3개로 줄입니다. 컨텍스트 폭증(자동 압축 포함), 중복 읽기, 명령 실패 연쇄만 남깁니다. 반복 수정 루프는 v1.1로 미루고, 종합 효율 점수는 맞는 답이 없어 뺍니다.
- **S4.** USD는 "API 단가 기준 추정치"로 표시하고, 단가표는 JSON 파일 하나로 관리합니다. F7 값이 있으면 그것과 맞춰 봅니다.
- **S5.** 차트는 1개(턴별 컨텍스트 크기와 압축 지점)만 둡니다. EN/KO는 라이브러리 없이 문자열 객체로 처리합니다. 배포는 GitHub Actions가 아니라 플랫폼의 git 자동 배포를 쓰고, Actions는 시험만 돌립니다.
- **S6.** 1클릭 샘플은 합성 데이터로 만듭니다. 실제 로그에는 F8과 F12의 정보가 들어 있습니다. `~/.claude`가 숨김 폴더라 업로드 안내(macOS `Cmd+Shift+.`)가 필요합니다.

### P. 파싱
- **P1.** 파일을 통째로 읽지 않습니다. `file.stream().pipeThrough(new TextDecoderStream())`로 한 줄씩 읽고, 청크 경계에 걸린 줄은 버퍼에 이어 붙입니다. 줄마다 특징 값만 뽑고 원문은 버립니다. File 객체를 Worker에 그대로 넘깁니다.
- **P2.** 이미지 `data`와 수십 KB를 넘는 문자열은 정규식 검사 없이 버립니다(F5).
- **P3.** 토큰은 `message.id` 기준으로 한 번만 셉니다(F1). `<synthetic>`과 `isApiErrorMessage`는 뺍니다.
- **P4.** 레코드 종류는 허용 목록 방식으로 `assistant`, `user`, `system/compact_boundary`만 읽습니다(F2). 모르는 종류는 실패로 처리하지 않고 "N줄 무시"로 표시합니다.
- **P5.** 세션을 다음 기준으로 나눕니다.
  - `compact_boundary`를 기준으로 구간을 나눔
  - `derived-from`은 이어서 연 세션으로 처리
  - 폴더 모드에서는 파일이 달라도 같은 `uuid`면 중복 제거
  - 서브에이전트 파일(F4)은 부모 세션에 연결
- **P6.** 진행 중인 세션은 마지막 줄이 잘려 있을 수 있으므로 그 줄의 실패만 허용합니다. Windows의 `\r`을 제거합니다.
- **P7.** 실패 판정은 `is_error` 하나로만 하고, stderr가 있다고 실패로 보지 않습니다(F9).
- **P8.** 파서를 형식별 어댑터로 나누고, 필드가 있는지에 따라 지표마다 계산 가능 여부를 정합니다. usage가 없으면 0이 아니라 N/A로 표시합니다. 런칭 후에는 버전별 파싱 실패율을 익명 숫자로 모아 운영 지표로 씁니다.
- **P9.** Codex에서는 토큰 출처를 하나만 씁니다(F10). 히트율 계산식도 도구별로 따로 둡니다(Claude는 read / (input+read+creation), Codex는 cached / input).

### M. 지표 계산식과 임계값 초안
공통 정의:
- 호출: 메인 체인에서 고유한 `message.id` 하나.
- 컨텍스트 크기 C_t: Claude는 `input + cache_read + cache_creation`, Codex는 `input`.
- 호출이 10회 미만인 세션은 판정하지 않고 "표본 부족"으로 표시합니다.

| ID | 지표 | 계산식 | 초안 기준 | 오탐과 완화 |
|---|---|---|---|---|
| M1 | 캐시 히트율 | P9의 식 | 0.7 미만이면 경고 | 사용자가 5분 넘게 생각하면 캐시가 만료되고, 세션 중 모델을 바꿔도 깨짐. 캐시 쓰기가 튄 지점을 "TTL 만료 추정"으로 표시 |
| M2 | 컨텍스트 폭증 | 구간별 max C / C_first, 한 턴 증가량 ΔC | ΔC ≥ 30K이면 직전 도구 결과를 원인으로 지목. 자동 압축 2회 이상이면 경고 | 일부러 큰 문서를 읽는 경우. 컨텍스트 창 크기는 모델별 표로 관리. 수동 `/compact`는 좋은 습관이므로 구분 (구분 필드는 Day 1에 확인) |
| M3 | 중복 읽기 | 같은 (path, offset, limit)을 다시 Read했는데 그 사이 해당 파일에 Edit/Write가 없음. 압축 구간마다 초기화 | 세션당 3회 이상 | Bash로 바뀐 파일(포매터, `git checkout`, `sed -i`)은 잡아내지 못함. 회수 대신 "낭비 토큰"으로 표시. Codex에서는 계산 불가 |
| M4 | 명령 실패 연쇄 | Bash `is_error`가 연속된 최대 길이 | 3회 이상 | `grep`, `diff`의 exit 1, TDD의 의도된 실패. `returnCodeInterpretation`을 반영하고 "같은 명령을 실패 상태로 재시도"를 더 강한 신호로 봄 |
| M5 | 반복 수정 루프 (v1.1) | 파일 F를 Edit → Bash 실패 → 다시 F를 Edit하는 주기 수 | 3주기 이상 | Edit 횟수만으로는 리팩터링과 구분 안 됨. 이전 `new_string`으로 되돌리는 Edit을 가장 강한 신호로 봄 |
| M6 | 종합 점수 | 빼기를 권장 | — | 가중치 근거가 없어 "점수 근거가 뭐냐"는 반응이 나옴 |

### L. CLAUDE.md 린터
- **L1.** 고정 토큰은 클라이언트에 공식 토크나이저가 없어 ±20~30% 오차가 납니다. CLAUDE.md는 사용자·프로젝트·로컬 계층, `@import`, rules 파일로 나뉘어 있어서 파일 하나만 보면 적게 잡힙니다. 로그의 첫 호출 컨텍스트(p50 19.6K, p90 54K)를 실측값으로 함께 보여 줍니다.
- **L2.** 필수 섹션은 제목만 보지 않고 본문도 검색합니다. 한국어·영어 동의어 사전을 쓰고, import된 파일은 "확인 불가"로 표시합니다.
- **L3.** 모호한 지시어("적절히", "가능하면", "as needed", "try to" 등)는 코드 블록과 인용문을 제외합니다. 같은 문장에 숫자나 명령어가 있으면 넘어갑니다. 결과는 오류가 아니라 제안 등급입니다.

### V. 프라이버시와 보안
- **V1. 핵심 제안:** 위험한 값을 찾아 가리는 방식(블랙리스트)에서 필요한 필드만 꺼내는 방식(화이트리스트)으로 바꿉니다. Worker는 type, timestamp, model, usage 숫자, 도구 이름, is_error, 경로 해시, 명령어 첫 단어, 압축 여부만 내보내고 원문은 버립니다.
- **V2.** F8의 신원 필드와 경로(`/Users/<실명>`)를 처리합니다. 프로젝트 폴더 이름(`-Users-이름-회사-프로젝트`)처럼 파일명 자체도 노출 경로입니다.
- **V3.** 정규식은 원문 줄이 아니라 파싱한 문자열 값에 적용합니다. 원문에서는 여러 줄짜리 개인키가 `\n`으로 붙어 있어 놓치고, 원문을 치환하면 JSON이 깨집니다.
- **V4.** 놓치기 쉬운 형식을 추가합니다.
  - 환경 변수 덤프(`env`, `cat .env`, `kubectl get secret -o yaml`)
  - curl의 `Authorization:` 헤더와 `?token=`
  - `postgres://u:p@`, base64로 인코딩된 시크릿
  - 접두사 `sk_live_`, `glpat-`, `hf_`, `npm_`
  - 한국 주민번호와 전화번호는 오탐이 많으므로 체크섬으로 검증
- **V5.** 스크린샷 이미지는 가릴 수 없으므로 통째로 버립니다.
- **V6.** Sentry 같은 오류 추적 도구가 파싱 실패 줄을 오류 메시지에 담아 외부로 보낼 수 있으므로 막아야 합니다.
- **V7.** 신뢰 장치로 두 가지를 둡니다. CSP `connect-src`를 자기 API로만 제한하고, 전송 직전에 "보낼 JSON 미리보기"를 보여 줍니다.
- **V8. API 보안:**
  - SlowAPI를 Cloudflare나 Vercel 뒤에 두면, 신뢰할 프록시 설정 없이는 모든 사용자가 같은 IP로 보이거나 위조된 `X-Forwarded-For`를 믿게 됩니다.
  - IP 제한과 별개로 하루 전체 비용 상한을 두고, LLM 호출에 timeout과 `max_tokens`를 겁니다.
  - Trace에는 요청 본문 없이 메타데이터만 남기고, IP는 해시로 저장합니다.
  - LLM이 돌려준 패치는 텍스트로 렌더링합니다(XSS 방지).

**`/api/v1/suggest-patch` 요청 스키마 초안**

서버에서 다음을 지킵니다.
- 정의되지 않은 필드는 거부합니다(`extra="forbid"`).
- 자유 텍스트를 두지 않고 enum과 숫자만 받습니다.
- 본문은 16KB 이하로 제한합니다.
- 시크릿을 한 번 더 검사해 걸리면 422를 돌려줍니다.

```json
{
  "schema_version": "1",
  "client": { "app_version": "0.1.0", "locale": "ko" },
  "source": { "agent": "claude_code", "agent_version": "2.1" },
  "stats": { "sessions": 3, "calls": 412, "cache_hit_rate": 0.91,
             "peak_context_tokens": 186000, "compactions_auto": 1,
             "redundant_reads": 4, "max_bash_fail_streak": 3 },
  "findings": [ { "rule": "REDUNDANT_READ", "severity": "warn", "count": 4,
                  "evidence": { "file_ext": ".ts", "tokens_wasted_est": 12000 } } ],
  "failing_commands": [ { "cmd_head": "pnpm", "subcmd": "test", "fails": 5 } ],
  "claude_md": { "mode": "outline", "est_tokens": 3400,
                 "headings": ["Build", "Testing"],
                 "lint": [ { "rule": "MISSING_SECTION", "section": "approval_rules" } ],
                 "body": null }
}
```

- `cmd_head`는 알려진 도구만 허용하고 나머지는 `other`로 보냅니다.
- 경로는 확장자만 보냅니다.
- 제목은 60자 이하, 30개 이하로 제한합니다.

## 5. 미결 질문 (담당자 결정 대기)

| ID | 무엇이 모호한가 | 데이터 예시 | 답에 따라 바뀌는 것 | 1차 제안 |
|---|---|---|---|---|
| Q1 | "실사용자 50~200명"을 무엇으로 셀지(방문, 분석 완료, 패치 생성) | 방문 1,000 / 분석 120 / 패치 15 | 분석이 브라우저에서만 일어나서 지금 구조로는 서버가 분석 횟수를 볼 수 없음. 숫자만 받는 `/api/v1/events`가 필요한지 | "세션 1개 이상 분석을 끝낸 고유 브라우저(일 단위 익명 ID)"로 세고 events API 추가 |
| Q2 | 패치를 만들 때 CLAUDE.md 본문을 보내는지. "익명 요약 JSON만"과 "Diff 패치 생성"이 서로 맞지 않음 | CLAUDE.md에 `배포: ssh deploy@10.0.3.4` 같은 줄 | 스키마의 `body` 필드, 개인정보 안내 문구, 결과 형태(diff 또는 추가 섹션) | 기본은 outline 모드로 추가 섹션만 제안하고 diff는 클라이언트에서 계산. 본문 전송은 직접 동의할 때만 |
| Q3 | 무엇을 한 세션으로 묶을지(파일 하나, 폴더, SDK 세션 포함 여부) | F3: 표본의 84%가 SDK 세션이고, 포함하면 히트율 중앙값이 0 | 모든 결과 숫자, 업로드 UI | 사람이 연 세션만 기본으로 집계. 서브에이전트는 부모에 합산하되 따로 표시. SDK 세션은 토글로 포함 |
| Q4 | 임계값 경계(`≥`인지 `>`인지)와 판정할 최소 호출 수 | 연속 실패가 정확히 3회인 세션 | 경고가 뜨는 비율 | 모두 `≥`, 최소 10회 호출, 기준표를 화면에 공개 |
| Q5 | USD 기준이 API 표준 단가인지 실제로 낸 돈인지. 구독 사용자에게 API 단가는 의미가 없음 | 구독 사용자 세션의 `totalCostUSD`가 $12 | 표시 문구, 단가표 유지 여부, 개선 효과를 $로 말할지 토큰으로 말할지 | "API 단가 환산 추정치"로 표시하고 토큰을 함께 보여 줌 |
| Q6 | 오류 처리 표가 이대로 맞는지 | 아래 표 | 프론트 상태 처리와 API 오류 응답 형식 | 아래 표 |

| 상황 | HTTP / 코드 | 사용자 문구 | 화면 동작 |
|---|---|---|---|
| 지원하지 않는 파일 | (클라이언트) `UNSUPPORTED_FORMAT` | "Claude Code 세션 로그(.jsonl)만 분석할 수 있어요" | 머무름, 다시 선택 |
| 일부 줄을 읽지 못함 | (클라이언트) `PARTIAL_PARSE` | "N줄을 읽지 못해 건너뛰었어요" | 결과 표시 + 배너 |
| 브라우저 처리 실패 | (클라이언트) `WORKER_FAILED` | "파일이 너무 커요. 세션 파일 하나로 다시 시도해 주세요" | 머무름, 재시도 |
| 스키마 불일치 | 422 `INVALID_SUMMARY` | "새 버전이 나왔어요. 새로고침해 주세요" | 새로고침 버튼 |
| 민감정보 감지 | 422 `SENSITIVE_CONTENT` | "민감정보로 보이는 값이 있어 보내지 않았어요" | 머무름, 해당 항목 표시 |
| 요청 과다 | 429 `RATE_LIMITED` + `Retry-After` | "N분 뒤 다시 시도해 주세요" | 버튼 카운트다운 |
| 하루 예산 소진 | 503 `DAILY_BUDGET_EXHAUSTED` | "오늘 생성 한도가 찼어요. 진단 결과는 그대로 볼 수 있어요" | 패치 버튼만 비활성 |
| LLM 오류·시간 초과 | 502/504 `UPSTREAM_*` | "잠시 후 다시 시도해 주세요" | 재시도 버튼 |
| 서버 오류 | 500 `INTERNAL` | "문제가 생겼어요 (추적 ID: …)" | 머무름 |
