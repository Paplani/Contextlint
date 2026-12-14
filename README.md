# ContextLint

> **Claude Code 세션 로그(`.jsonl`)와 `CLAUDE.md`를 브라우저에서 진단하고, `CLAUDE.md`에 추가할 섹션을 만들어 주는 웹 서비스**

## 핵심 원칙
1. **로그인 없이 10초 체험:** `.jsonl` / `CLAUDE.md` 드래그&드롭 또는 1클릭 샘플 세션 체험
2. **프라이버시 우선 (Zero Raw-Code Upload):** 원본 세션 로그와 코드는 브라우저(WebWorker) 내부에서만 파싱·마스킹
3. **결정론적 진단(\$0) + 경량 LLM 패치(1회):** 토큰·캐시·중복 읽기·명령 실패 연쇄·린트는 클라이언트 코드로 계산, `CLAUDE.md` 패치 생성만 익명 요약 JSON으로 경량 LLM 호출

## 폴더 구조
```text
contextlint/
├── docs/           # MVP 설계서, 검토 결정, 도그푸딩 기록
├── frontend/       # React + TypeScript + Vite + Tailwind + Recharts (클라이언트 파서·진단 UI)
└── backend/        # FastAPI + SQLite(WAL) + SlowAPI (패치 생성 API · Trace/비용 로깅)
```

상세 설계는 [docs/MVP_SPEC.md](docs/MVP_SPEC.md) 참고.
