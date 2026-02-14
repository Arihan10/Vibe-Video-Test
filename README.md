# Vibe-Video

## Backend (FastAPI)

### Setup
- Create and activate a virtualenv (recommended)
- Install deps:
  - `pip install -r backend/requirements.txt`
- Set environment variables:
  - `ASSEMBLYAI_API_KEY`
  - `GEMINI_API_KEY`

You can use the template at `backend/env.example` and copy it to a local `.env` in `backend/` (or export vars in your shell).

### Run
From the `backend/` directory:
- `uvicorn app.main:app --reload`

### API
- Health: `GET /health`
- Subtitle pipeline: `POST /api/v1/subtitle`

Example:
- `curl -F "file=@/path/to/video.mp4" "http://localhost:8000/api/v1/subtitle"`

Include word-level timings (debug):
- `curl -F "file=@/path/to/video.mp4" "http://localhost:8000/api/v1/subtitle?include_words=true"`
