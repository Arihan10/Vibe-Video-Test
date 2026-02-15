from fastapi import FastAPI

from app.api.v1.routes_subtitle import router as subtitle_router


app = FastAPI(title="Vibe-Video API", version="0.1.0")


@app.get("/health")
def health():
    return {"status": "ok"}


app.include_router(subtitle_router, prefix="/api/v1", tags=["subtitle"])


