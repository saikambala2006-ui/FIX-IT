import os
import time
from pathlib import Path
from typing import Any, BinaryIO, Optional, Union

from sarvamai import SarvamAI
from dotenv import load_dotenv
FileSource = Union[str, Path, BinaryIO]


class SarvamTranscriptionError(RuntimeError):
    def __init__(self, message: str, status_code: Optional[int] = None):
        super().__init__(message)
        self.status_code = status_code


_client: Optional[SarvamAI] = None


def get_sarvam_client() -> SarvamAI:
    global _client
    if _client is None:
        load_dotenv()
        api_key = os.getenv("SARVAM_API_KEY")
        if not api_key:
            raise SarvamTranscriptionError("SARVAM_API_KEY environment variable is not set")
        _client = SarvamAI(api_subscription_key=api_key)
    return _client


def _status_code(error: Exception) -> Optional[int]:
    status_code = getattr(error, "status_code", None)
    if status_code is not None:
        return status_code
    response = getattr(error, "response", None)
    return getattr(response, "status_code", None)


def _as_dict(value: Any) -> Any:
    if isinstance(value, dict):
        return value
    if hasattr(value, "model_dump"):
        return value.model_dump()
    if hasattr(value, "dict"):
        return value.dict()
    return value


def transcribe_audio(
    source: FileSource,
    language_code: str = "hi-IN",
    *,
    max_retries: int = 3,
) -> tuple[str, list[Any]]:
    client = get_sarvam_client()

    def call(file_object: BinaryIO) -> Any:
        for attempt in range(max_retries + 1):
            try:
                if hasattr(file_object, "seek"):
                    file_object.seek(0)
                return client.speech_to_text.transcribe(
                    file=file_object,
                    model="saaras:v4",
                    mode="transcribe",
                    language_code=language_code,
                    timestamp_granularity="word",
                )
            except Exception as error:
                status_code = _status_code(error)
                if status_code == 402:
                    raise SarvamTranscriptionError(
                        "Sarvam account has insufficient credits (402)",
                        status_code,
                    ) from error
                if status_code == 403:
                    raise SarvamTranscriptionError(
                        "Sarvam authentication failed (403). Check SARVAM_API_KEY.",
                        status_code,
                    ) from error
                if status_code in (429, 503) and attempt < max_retries:
                    time.sleep(2**attempt)
                    continue
                if status_code in (429, 503):
                    raise SarvamTranscriptionError(
                        f"Sarvam transcription temporarily unavailable ({status_code})",
                        status_code,
                    ) from error
                raise

    if isinstance(source, (str, Path)):
        with open(source, "rb") as audio:
            response = call(audio)
    else:
        response = call(source)

    word_timestamps = getattr(response, "words", None) or []
    transcript = getattr(response, "transcript", "")
    if isinstance(response, dict):
        transcript = response.get("transcript", "")
        word_timestamps = response.get("words") or []
    return transcript, [_as_dict(word) for word in word_timestamps]


# Usage:
# transcript, words = transcribe_audio("audio.wav", language_code="hi-IN")
