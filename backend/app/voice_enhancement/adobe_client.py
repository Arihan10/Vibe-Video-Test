"""Adobe API client for voice enhancement."""

from __future__ import annotations

import base64
import hashlib
import logging
import time
from dataclasses import dataclass
from typing import BinaryIO

import requests

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class UploadInfo:
    """Info returned from direct upload endpoint."""
    signed_id: str
    upload_url: str
    headers: dict[str, str]


@dataclass(frozen=True)
class EnhancementJob:
    """Enhancement job details."""
    job_id: str
    track_name: str
    status: str
    enhance_speech_audio_url: str | None
    duration: float | None
    model_version: str


class AdobeVoiceEnhancementError(RuntimeError):
    """Raised when Adobe API operations fail."""
    pass


class AdobeVoiceEnhancementClient:
    """Client for Adobe's voice enhancement API."""

    def __init__(self, bearer_token: str, *, timeout_s: float = 60.0) -> None:
        self._bearer_token = bearer_token
        self._timeout_s = timeout_s
        self._base_url = "https://phonos-server-flex.adobe.io"
        self._api_key = "phonos-server-prod"

    def _headers(self) -> dict[str, str]:
        """Common headers for API requests."""
        return {
            "authorization": f"Bearer {self._bearer_token}",
            "x-api-key": self._api_key,
            "content-type": "application/json",
            "accept": "application/json",
        }

    def _calculate_md5(self, file_obj: BinaryIO) -> tuple[str, int]:
        """Calculate MD5 checksum and file size."""
        file_obj.seek(0)
        md5_hash = hashlib.md5()
        byte_size = 0

        while chunk := file_obj.read(8192):
            md5_hash.update(chunk)
            byte_size += len(chunk)

        file_obj.seek(0)
        checksum = base64.b64encode(md5_hash.digest()).decode()
        return checksum, byte_size

    def request_upload(
        self,
        filename: str,
        file_obj: BinaryIO,
        content_type: str = "audio/mpeg",
    ) -> UploadInfo:
        """
        Request a signed upload URL from Adobe.

        Step 1 of the enhancement flow.
        """
        checksum, byte_size = self._calculate_md5(file_obj)
        logger.debug(f"   File size: {byte_size / 1024 / 1024:.2f} MB, MD5: {checksum[:20]}...")

        url = f"{self._base_url}/rails/active_storage/direct_uploads"
        body = {
            "blob": {
                "filename": filename,
                "content_type": content_type,
                "byte_size": byte_size,
                "checksum": checksum,
            }
        }

        headers = self._headers()
        headers["x-folder-path"] = "QuickActionJobs"

        resp = requests.post(url, headers=headers, json=body, timeout=self._timeout_s)

        if not resp.ok:
            logger.error(f"   Upload request failed: {resp.status_code}")
            raise AdobeVoiceEnhancementError(
                f"Upload request failed ({resp.status_code}): {resp.text}"
            )

        data = resp.json()
        signed_id = data.get("signed_id")
        direct_upload = data.get("direct_upload", {})
        upload_url = direct_upload.get("url")
        upload_headers = direct_upload.get("headers", {})

        if not signed_id or not upload_url:
            logger.error("   Upload response missing required fields")
            raise AdobeVoiceEnhancementError("Upload response missing required fields")

        return UploadInfo(
            signed_id=signed_id,
            upload_url=upload_url,
            headers=upload_headers,
        )

    def upload_to_s3(
        self,
        file_obj: BinaryIO,
        upload_info: UploadInfo,
    ) -> None:
        """
        Upload file to S3 using the signed URL.

        Step 1.5 of the enhancement flow (intermediate step).
        """
        file_obj.seek(0)
        logger.debug(f"   Uploading to S3: {upload_info.upload_url[:60]}...")

        resp = requests.put(
            upload_info.upload_url,
            headers=upload_info.headers,
            data=file_obj,
            timeout=self._timeout_s,
        )

        if not resp.ok:
            logger.error(f"   S3 upload failed: {resp.status_code}")
            raise AdobeVoiceEnhancementError(
                f"S3 upload failed ({resp.status_code}): {resp.text}"
            )

    def create_enhancement_job(
        self,
        track_name: str,
        signed_id: str,
        model_version: str = "v2",
    ) -> str:
        """
        Create an enhancement job.

        Step 2 of the enhancement flow.
        Returns the job ID.
        """
        url = f"{self._base_url}/api/v1/enhance_speech_tracks"
        params = {"time": str(int(time.time() * 1000))}

        # The job_id should be generated server-side, but we need to send
        # a placeholder based on the API example
        import uuid
        job_id = str(uuid.uuid4())

        body = {
            "id": job_id,
            "track_name": track_name,
            "model_version": model_version,
            "signed_id": signed_id,
        }

        logger.debug(f"   Creating job with model {model_version}")

        resp = requests.post(
            url,
            headers=self._headers(),
            params=params,
            json=body,
            timeout=self._timeout_s,
        )

        if not resp.ok:
            logger.error(f"   Job creation failed: {resp.status_code}")
            raise AdobeVoiceEnhancementError(
                f"Job creation failed ({resp.status_code}): {resp.text}"
            )

        data = resp.json()
        returned_job_id = data.get("id")

        if not returned_job_id:
            logger.error("   Job creation response missing id")
            raise AdobeVoiceEnhancementError("Job creation response missing id")

        return str(returned_job_id)

    def get_job_status(self, job_id: str) -> EnhancementJob:
        """
        Get the status of an enhancement job.

        Step 3 of the enhancement flow.
        """
        url = f"{self._base_url}/api/v1/enhance_speech_tracks/{job_id}"
        params = {"time": str(int(time.time() * 1000))}

        resp = requests.get(
            url,
            headers=self._headers(),
            params=params,
            timeout=self._timeout_s,
        )

        if not resp.ok:
            logger.error(f"   Status fetch failed: {resp.status_code}")
            raise AdobeVoiceEnhancementError(
                f"Status fetch failed ({resp.status_code}): {resp.text}"
            )

        data = resp.json()
        has_url = data.get("enhance_speech_audio_url") is not None

        logger.debug(f"   Job status: {'completed' if has_url else 'processing'}")

        return EnhancementJob(
            job_id=data.get("id", ""),
            track_name=data.get("track_name", ""),
            status="processing" if not has_url else "completed",
            enhance_speech_audio_url=data.get("enhance_speech_audio_url"),
            duration=data.get("duration"),
            model_version=data.get("model_version", "v2"),
        )

    def download_enhanced_audio(self, audio_path: str) -> bytes:
        """
        Download the enhanced audio file.

        Two-step process:
        1. GET the enhanced_audio endpoint with Adobe auth → Returns JSON with S3 URL
        2. GET the S3 URL → Download the actual file
        """
        # Step 1: Get the S3 download URL from Adobe API
        if audio_path.startswith("/"):
            url = f"{self._base_url}{audio_path}"
        else:
            url = audio_path

        logger.info(f"Getting download URL from: {url[:80]}...")

        resp = requests.get(
            url,
            headers=self._headers(),
            timeout=self._timeout_s,
        )

        if not resp.ok:
            logger.error(f"Failed to get download URL: {resp.status_code}")
            raise AdobeVoiceEnhancementError(
                f"Failed to get download URL ({resp.status_code}): {resp.text}"
            )

        # Parse the JSON response to get the S3 URL
        data = resp.json()
        s3_url = data.get("url")

        if not s3_url:
            logger.error("Response missing 'url' field")
            raise AdobeVoiceEnhancementError("Download URL response missing 'url' field")

        logger.info(f"Got S3 URL, downloading file...")
        logger.debug(f"S3 URL: {s3_url[:80]}...")

        # Step 2: Download from S3 (no auth headers needed, URL is pre-signed)
        s3_resp = requests.get(s3_url, timeout=self._timeout_s)

        if not s3_resp.ok:
            logger.error(f"S3 download failed: {s3_resp.status_code}")
            raise AdobeVoiceEnhancementError(
                f"S3 download failed ({s3_resp.status_code}): {s3_resp.text[:200]}"
            )

        logger.info(f"Downloaded {len(s3_resp.content) / 1024 / 1024:.2f} MB")
        return s3_resp.content

    def enhance_blocking(
        self,
        file_obj: BinaryIO,
        filename: str,
        *,
        content_type: str = "audio/mpeg",
        model_version: str = "v2",
        poll_interval_s: float = 2.0,
        max_wait_s: float = 300.0,
    ) -> EnhancementJob:
        """
        Complete enhancement flow: upload → create job → poll until complete.

        Args:
            file_obj: Audio file to enhance
            filename: Original filename
            content_type: MIME type of the audio
            model_version: Adobe model version (default "v2")
            poll_interval_s: Seconds between status checks
            max_wait_s: Maximum time to wait for completion

        Returns:
            EnhancementJob with completed status and download URL

        Raises:
            AdobeVoiceEnhancementError: If any step fails or timeout occurs
        """
        logger.info(f"[1/4] Requesting upload URL for: {filename}")
        # Step 1: Request upload URL
        upload_info = self.request_upload(filename, file_obj, content_type)
        logger.info(f"   ✓ Got signed_id: {upload_info.signed_id[:20]}...")

        logger.info("[2/4] Uploading to S3...")
        # Step 1.5: Upload to S3
        self.upload_to_s3(file_obj, upload_info)
        logger.info("   ✓ Upload complete")

        logger.info("[3/4] Creating enhancement job...")
        # Step 2: Create enhancement job
        job_id = self.create_enhancement_job(filename, upload_info.signed_id, model_version)
        logger.info(f"   ✓ Job created: {job_id}")

        logger.info("[4/4] Waiting for enhancement to complete...")
        # Step 3: Poll until complete
        start_time = time.time()
        poll_count = 0
        while True:
            poll_count += 1
            job = self.get_job_status(job_id)

            if job.enhance_speech_audio_url is not None:
                elapsed = time.time() - start_time
                logger.info(f"   ✓ Enhancement complete after {elapsed:.1f}s ({poll_count} checks)")
                return job

            if time.time() - start_time > max_wait_s:
                logger.error(f"   ✗ Timed out after {max_wait_s}s")
                raise AdobeVoiceEnhancementError(f"Enhancement timed out after {max_wait_s}s")

            elapsed = time.time() - start_time
            if poll_count % 5 == 0:  # Log every 5th poll
                logger.info(f"   ... still processing ({elapsed:.0f}s elapsed)")

            time.sleep(poll_interval_s)
