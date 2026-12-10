"""ContextLint API.

Day 1에는 health만 둔다. suggest-patch, events, admin/stats는 Day 4(MVP_SPEC.md 7절).
"""

from fastapi import FastAPI

app = FastAPI(title="ContextLint API", version="0.1.0")


@app.get("/api/v1/health")
def health() -> dict[str, bool]:
    return {"ok": True}
