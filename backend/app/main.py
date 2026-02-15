from fastapi import FastAPI, File, HTTPException, UploadFile, Query
from fastapi.responses import Response

from app.config import settings
from app.transcription.service import TranscriptionError, transcribe
from app.transcription.models import TranscriptionResult
from app.analysis.service import AnalysisError, analyze
from app.analysis.models import AnalysisResult
from app.voice_enhancement.service import VoiceEnhancementError, enhance_voice
from app.voice_enhancement.models import VoiceEnhancementResult
from app.voice_enhancement.adobe_client import AdobeVoiceEnhancementClient, AdobeVoiceEnhancementError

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
    """Analyze a video: generate summary and transcription in parallel."""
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


@app.post("/api/enhance-voice", response_model=VoiceEnhancementResult)
async def enhance_voice_endpoint(file: UploadFile = File(...)):
    """Enhance voice audio using Adobe's API."""
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing file")
    if not settings.adobe_bearer_token:
        raise HTTPException(status_code=500, detail="ADOBE_BEARER_TOKEN is not set")

    try:
        result = await enhance_voice(
            file.file,
            file.filename,
            adobe_bearer_token=settings.adobe_bearer_token,
        )
    except VoiceEnhancementError as e:
        raise HTTPException(status_code=502, detail=str(e))
    finally:
        await file.close()

    return result


@app.get("/api/download-enhanced-audio")
async def download_enhanced_audio(audio_url: str = Query(..., description="Adobe audio URL")):
    """Download enhanced audio from Adobe with proper authentication."""
    if not settings.adobe_bearer_token:
        raise HTTPException(status_code=500, detail="ADOBE_BEARER_TOKEN is not set")

    try:
        from fastapi.concurrency import run_in_threadpool

        client = AdobeVoiceEnhancementClient(settings.adobe_bearer_token)
        audio_data = await run_in_threadpool(
            client.download_enhanced_audio,
            audio_url
        )

        return Response(
            content=audio_data,
            media_type="audio/mpeg",
            headers={
                "Content-Disposition": "attachment; filename=enhanced_audio.mp3"
            }
        )
    except AdobeVoiceEnhancementError as e:
        raise HTTPException(status_code=502, detail=str(e))