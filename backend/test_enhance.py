"""Test script for voice enhancement endpoint."""

import requests
import sys
import time
import os
from pathlib import Path
from urllib.parse import quote

def log_step(step: int, total: int, message: str):
    """Log a step in the process."""
    print(f"\n[{step}/{total}] {message}")
    print("-" * 60)

def test_enhance_voice(audio_file_path: str):
    """Test the voice enhancement endpoint."""

    print("\n" + "=" * 60)
    print("🎙️  VOICE ENHANCEMENT TEST")
    print("=" * 60)
    print(f"Input file: {audio_file_path}")

    # Check if file exists
    if not os.path.exists(audio_file_path):
        print(f"❌ Error: File not found: {audio_file_path}")
        return

    file_size = os.path.getsize(audio_file_path) / 1024 / 1024  # MB
    print(f"File size: {file_size:.2f} MB")
    print("=" * 60)

    log_step(1, 4, "Connecting to backend...")
    url = "http://localhost:8000/api/enhance-voice"
    print(f"Endpoint: {url}")

    with open(audio_file_path, "rb") as f:
        filename = os.path.basename(audio_file_path)
        files = {"file": (filename, f, "audio/mpeg")}

        log_step(2, 4, "Uploading audio to Adobe...")
        print(f"Uploading: {filename}")
        upload_start = time.time()

        try:
            response = requests.post(url, files=files, timeout=600)
            upload_time = time.time() - upload_start

            print(f"✓ Upload completed in {upload_time:.2f}s")
            print(f"✓ HTTP Status: {response.status_code}")

            if response.ok:
                log_step(3, 4, "Enhancement complete!")
                result = response.json()

                print(f"✓ Job ID: {result['job_id']}")
                print(f"✓ Track Name: {result['track_name']}")
                print(f"✓ Model Version: {result['model_version']}")
                print(f"✓ Duration: {result.get('duration', 'N/A')}s")
                print(f"✓ Enhanced URL: {result['enhanced_audio_url'][:80]}...")

                # Download the enhanced audio
                log_step(4, 4, "Downloading enhanced audio...")
                download_enhanced_audio(result['enhanced_audio_url'], audio_file_path, result['job_id'])

                print("\n" + "=" * 60)
                print("✅ TEST COMPLETED SUCCESSFULLY")
                print("=" * 60)
            else:
                print(f"\n❌ Enhancement failed!")
                print(f"Status code: {response.status_code}")
                print(f"Response: {response.text}")

        except requests.exceptions.Timeout:
            print("\n❌ Request timed out!")
            print("Enhancement may take several minutes. Try increasing timeout.")
        except requests.exceptions.ConnectionError:
            print("\n❌ Connection error!")
            print("Could not connect to server. Is it running on port 8000?")
        except Exception as e:
            print(f"\n❌ Unexpected error: {type(e).__name__}")
            print(f"Details: {e}")


def download_enhanced_audio(audio_url: str, original_file_path: str, job_id: str):
    """Download the enhanced audio and save it."""

    # Create saved directory if it doesn't exist
    save_dir = Path("saved")
    save_dir.mkdir(exist_ok=True)
    print(f"✓ Save directory: {save_dir.absolute()}")

    # Generate output filename
    original_name = Path(original_file_path).stem
    extension = Path(original_file_path).suffix or ".mp3"
    output_filename = f"{original_name}_enhanced{extension}"
    output_path = save_dir / output_filename

    print(f"✓ Output filename: {output_filename}")
    print(f"\nDownloading from Adobe servers via backend...")

    try:
        download_start = time.time()

        # Download via backend proxy endpoint (handles Adobe authentication)
        backend_url = f"http://localhost:8000/api/download-enhanced-audio?audio_url={quote(audio_url, safe='')}"
        print(f"✓ Using backend proxy")

        # Download the enhanced audio
        response = requests.get(backend_url, timeout=60, stream=True)

        if response.ok:
            # Get total size if available
            total_size = int(response.headers.get('content-length', 0))

            # Save to file with progress
            downloaded = 0
            with open(output_path, "wb") as f:
                for chunk in response.iter_content(chunk_size=8192):
                    if chunk:
                        f.write(chunk)
                        downloaded += len(chunk)
                        if total_size > 0:
                            progress = (downloaded / total_size) * 100
                            print(f"\rProgress: {progress:.1f}% ({downloaded / 1024 / 1024:.2f} MB)", end="", flush=True)

            print()  # New line after progress
            download_time = time.time() - download_start
            file_size = os.path.getsize(output_path) / 1024 / 1024  # MB

            print(f"\n✓ Download completed in {download_time:.2f}s")
            print(f"✓ File size: {file_size:.2f} MB")
            print(f"✓ Saved to: {output_path.absolute()}")
        else:
            print(f"\n❌ Download failed!")
            print(f"Status code: {response.status_code}")
            print(f"Response: {response.text[:200]}")

    except requests.exceptions.Timeout:
        print(f"\n❌ Download timed out!")
    except Exception as e:
        print(f"\n❌ Download error: {type(e).__name__}")
        print(f"Details: {e}")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python test_enhance.py <path_to_audio_file>")
        print("Example: python test_enhance.py test_audio.mp3")
        sys.exit(1)

    test_enhance_voice(sys.argv[1])
