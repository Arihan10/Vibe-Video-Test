from fastapi import FastAPI, File, HTTPException, UploadFile

from app.config import settings
from app.transcription.service import TranscriptionError, transcribe
from app.transcription.models import TranscriptionResult
from app.analysis.service import AnalysisError, analyze
from app.analysis.models import AnalysisResult

app = FastAPI(title="Vibe-Video API", version="0.1.0")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/subtitle", response_model=TranscriptionResult)
async def subtitle(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing file")
    if not settings.assemblyai_api_key:
        raise HTTPException(status_code=500, detail="ASSEMBLYAI_API_KEY is not set")
    if not settings.gemini_api_key:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not set")

    try:
        result = await transcribe(
            file.file,
            file.filename,
            assemblyai_api_key=settings.assemblyai_api_key,
            gemini_api_key=settings.gemini_api_key,
        )
    except TranscriptionError as e:
        raise HTTPException(status_code=502, detail=str(e))
    finally:
        await file.close()

    return result


@app.post("/api/analyze", response_model=AnalysisResult)
async def analyze_video(file: UploadFile = File(...)):
    """
    Analyze a video clip: generates both a summary analysis and transcription in parallel.
    """
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing file")
    if not settings.assemblyai_api_key:
        raise HTTPException(status_code=500, detail="ASSEMBLYAI_API_KEY is not set")
    if not settings.gemini_api_key:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not set")

    try:
        result = await analyze(
            file.file,
            file.filename,
            assemblyai_api_key=settings.assemblyai_api_key,
            gemini_api_key=settings.gemini_api_key,
        )
    except AnalysisError as e:
        raise HTTPException(status_code=502, detail=str(e))
    finally:
        await file.close()

    return result