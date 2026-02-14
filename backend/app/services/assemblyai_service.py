from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Any, BinaryIO, Dict, Optional

import requests


@dataclass(frozen=True)
class AssemblyAITranscript:
    transcript_id: str
    status: str
    language_code: Optional[str]
    text: str
    words: list[dict]
    raw: dict


class AssemblyAIError(RuntimeError):
    pass


class AssemblyAIClient:
    def __init__(self, api_key: str, *, timeout_s: float = 60.0) -> None:
        self._api_key = api_key
        self._timeout_s = timeout_s
        self._base_url = "https://api.assemblyai.com/v2"

    @property
    def _headers(self) -> Dict[str, str]:
        return {"authorization": self._api_key}

    def upload(self, file_obj: BinaryIO) -> str:
        """
        Upload raw bytes to AssemblyAI and return an `upload_url`.
        """
        url = f"{self._base_url}/upload"
        # AssemblyAI expects the raw bytes as the request body.
        resp = requests.post(
            url,
            headers=self._headers,
            data=file_obj,
            timeout=self._timeout_s,
        )
        if not resp.ok:
            raise AssemblyAIError(f"Upload failed ({resp.status_code}): {resp.text}")
        payload = resp.json()
        upload_url = payload.get("upload_url")
        if not upload_url:
            raise AssemblyAIError(f"Upload response missing upload_url: {payload}")
        return str(upload_url)

    def start_transcript(
        self,
        *,
        audio_url: str,
        config: Optional[Dict[str, Any]] = None,
    ) -> str:
        url = f"{self._base_url}/transcript"
        body: Dict[str, Any] = {"audio_url": audio_url}
        if config:
            body.update(config)
        resp = requests.post(
            url,
            headers={**self._headers, "content-type": "application/json"},
            json=body,
            timeout=self._timeout_s,
        )
        if not resp.ok:
            raise AssemblyAIError(f"Transcribe start failed ({resp.status_code}): {resp.text}")
        payload = resp.json()
        transcript_id = payload.get("id")
        if not transcript_id:
            raise AssemblyAIError(f"Transcribe start response missing id: {payload}")
        return str(transcript_id)

    def get_transcript(self, transcript_id: str) -> dict:
        url = f"{self._base_url}/transcript/{transcript_id}"
        resp = requests.get(url, headers=self._headers, timeout=self._timeout_s)
        if not resp.ok:
            raise AssemblyAIError(f"Transcribe fetch failed ({resp.status_code}): {resp.text}")
        return resp.json()

    def transcribe_blocking(
        self,
        *,
        file_obj: BinaryIO,
        config: Dict[str, Any],
        poll_interval_s: float = 1.0,
        max_wait_s: float = 600.0,
    ) -> AssemblyAITranscript:
        upload_url = self.upload(file_obj)
        transcript_id = self.start_transcript(audio_url=upload_url, config=config)

        start_time = time.time()
        while True:
            payload = self.get_transcript(transcript_id)
            status = payload.get("status")
            if status == "completed":
                return AssemblyAITranscript(
                    transcript_id=transcript_id,
                    status="completed",
                    language_code=payload.get("language_code"),
                    text=payload.get("text") or "",
                    words=payload.get("words") or [],
                    raw=payload,
                )
            if status == "error":
                raise AssemblyAIError(payload.get("error") or "AssemblyAI transcription error")

            if time.time() - start_time > max_wait_s:
                raise AssemblyAIError(f"Timed out waiting for transcription after {max_wait_s}s")

            time.sleep(poll_interval_s)


