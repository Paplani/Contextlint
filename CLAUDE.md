# ContextLint (CLAUDE.md v0)

Claude Code 세션 로그(`.jsonl`)와 CLAUDE.md를 브라우저에서 진단하는 웹 서비스.
기준 스펙은 `docs/MVP_SPEC.md`다.

## 스택
- `frontend/`: React, TypeScript, Vite, Tailwind, Recharts, Web Worker, Vitest (npm)
- `backend/`: FastAPI, Pydantic v2, SlowAPI, SQLite(WAL), Pytest, ruff (uv)

## 검증 명령어
Day 1에 아래 명령이 그대로 동작하게 만든다.

```bash
cd frontend && npm ci && npm run typecheck && npm run lint && npm test && npm run build
cd backend && uv sync && uv run ruff check . && uv run pytest
```

## 개인정보 절대 규칙
1. 원본 `.jsonl`과 그 안의 문자열(코드, 프롬프트, 경로, 이메일, 계정 필드)을 서버나 외부 서비스로 보내지 않는다. 서버로 가는 JSON은 `MVP_SPEC.md` 7절 스키마뿐이다.
2. `frontend/src/core/`(파서, 지표, 린터)에는 네트워크 코드를 넣지 않는다.
3. 서드파티 분석 SDK와 오류 추적 SDK(GA, Sentry 등)를 넣지 않는다. 콘솔, 오류 메시지, 시험 스냅숏에 로그 줄 내용을 넣지 않는다.
4. 실제 로그는 fixture, 샘플, 커밋에 쓰지 않는다. 합성 데이터(`fixtures/synthetic/`)만 쓴다.
5. 서버는 요청 본문과 LLM 결과 텍스트를 저장하지 않는다. IP는 7일 솔트 해시로만 저장한다.
6. `~/.claude`의 실제 로그를 볼 때는 키, 타입, 개수, 크기만 출력한다.
