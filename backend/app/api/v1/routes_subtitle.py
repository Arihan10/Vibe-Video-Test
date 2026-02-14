from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.core.config import settings
from app.schemas.subtitle import SubtitleResponse, SubtitleSegment
from app.services.assemblyai_service import AssemblyAIClient, AssemblyAIError
from app.services.gemini_service import GeminiClient


router = APIRouter()


@router.post("/subtitle", response_model=SubtitleResponse)
async def subtitle(
    file: UploadFile = File(...),
    include_words: bool = Query(False, description="Include word-level timestamps in response"),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing file")
    if not settings.assemblyai_api_key:
        raise HTTPException(status_code=500, detail="ASSEMBLYAI_API_KEY is not set")
    if not settings.gemini_api_key:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not set")

    aai_config = {
        "speaker_labels": True,
        "format_text": True,
        "punctuate": True,
        "language_detection": True,
    }

    aai = AssemblyAIClient(settings.assemblyai_api_key)
    gem = GeminiClient(settings.gemini_api_key)

    try:
        file.file.seek(0)
        transcript = await run_in_threadpool(
            aai.transcribe_blocking,
            file_obj=file.file,
            config=aai_config,
        )
    except AssemblyAIError as e:
        raise HTTPException(status_code=502, detail=str(e))
    finally:
        await file.close()

    segments_result = await run_in_threadpool(
        gem.segment_words,
        transcript_id=transcript.transcript_id,
        words=transcript.words,
    )

    return SubtitleResponse(
        transcript_id=transcript.transcript_id,
        language_code=transcript.language_code,
        text=transcript.text,
        segments=[SubtitleSegment(**s) for s in segments_result.segments],
        words=transcript.words if include_words else None,
    )


