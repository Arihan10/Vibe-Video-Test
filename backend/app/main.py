from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.transcription.service import TranscriptionError, transcribe
from app.transcription.models import TranscriptionResult
from app.analysis.service import AnalysisError, analyze
from app.analysis.models import AnalysisResult
from app.sequencing.service import analyze_sequence, SequencingError
from app.sequencing.models import SequenceResult
from app.editing.service import edit_clips, refine_edit, EditingError
from app.editing.models import EditResult, RefineRequest

app = FastAPI(title="Vibe-Video API", version="0.1.0")

# Configure CORS to allow frontend to access backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],  # Next.js dev server
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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


@app.post("/api/sequence", response_model=SequenceResult)
async def sequence_analyze(
    files: list[UploadFile] = File(...),
    max_concurrent: int | None = Query(None, description="Max concurrent analyses"),
):
    """Analyze multiple video clips in parallel."""
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")
    if not settings.assemblyai_api_key:
        raise HTTPException(status_code=500, detail="ASSEMBLYAI_API_KEY is not set")
    if not settings.gemini_api_key:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not set")

    # Build clip list: (clip_id, file_obj, filename)
    clips = []
    for i, f in enumerate(files):
        if not f.filename:
            raise HTTPException(status_code=400, detail=f"File at index {i} has no filename")
        clips.append((f.filename, f.file, f.filename))

    try:
        result = await analyze_sequence(
            clips,
            assemblyai_api_key=settings.assemblyai_api_key,
            gemini_api_key=settings.gemini_api_key,
            max_concurrent=max_concurrent,
        )
    except SequencingError as e:
        raise HTTPException(status_code=502, detail=str(e))
    finally:
        for f in files:
            await f.close()

    return result


@app.post("/api/edit", response_model=EditResult)
async def edit_video(
    files: list[UploadFile] = File(...),
    max_concurrent: int | None = Query(None, description="Max concurrent analyses"),
):
    """
    Full editing pipeline: analyze clips → convert to editor format → Claude edits.
    
    Accepts multiple video clips, analyzes them in parallel, then sends the
    formatted data to Claude Opus 4.5 for intelligent editing decisions.
    
    Returns:
        - sequencing: Claude's editing decisions (final_transcript + timeline)
        - metadata: Full clip data with transcriptions, segments, and word timestamps
    """
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")
    if not settings.assemblyai_api_key:
        raise HTTPException(status_code=500, detail="ASSEMBLYAI_API_KEY is not set")
    if not settings.gemini_api_key:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not set")
    if not settings.anthropic_api_key:
        raise HTTPException(status_code=500, detail="ANTHROPIC_API_KEY is not set")

    # Build clip list: (clip_id, file_obj, filename)
    clips = []
    for i, f in enumerate(files):
        if not f.filename:
            raise HTTPException(status_code=400, detail=f"File at index {i} has no filename")
        clips.append((f.filename, f.file, f.filename))

    try:
        result = await edit_clips(
            clips,
            assemblyai_api_key=settings.assemblyai_api_key,
            gemini_api_key=settings.gemini_api_key,
            anthropic_api_key=settings.anthropic_api_key,
            max_concurrent=max_concurrent,
        )
    except EditingError as e:
        raise HTTPException(status_code=502, detail=str(e))
    finally:
        for f in files:
            await f.close()

    return result


@app.post("/api/ai", response_model=EditResult)
async def refine_video_edit(request: RefineRequest):
    """
    Refine an existing edit with user feedback.
    
    Continues the conversation with Claude, providing:
    - The original clip data (from metadata)
    - The previous editing decisions (sequencing)
    - The user's refinement request
    
    Returns updated sequencing with the same metadata.
    """
    if not settings.anthropic_api_key:
        raise HTTPException(status_code=500, detail="ANTHROPIC_API_KEY is not set")

    try:
        result = await refine_edit(
            request,
            anthropic_api_key=settings.anthropic_api_key,
        )
    except EditingError as e:
        raise HTTPException(status_code=502, detail=str(e))

    return result