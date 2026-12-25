from types import SimpleNamespace
from unittest.mock import Mock, patch

from app.services import transcription


def test_transcribe_audio_returns_transcript_and_word_timestamps():
    response = SimpleNamespace(
        transcript="hello",
        words=[
            SimpleNamespace(model_dump=lambda: {"text": "hello", "start": 0.0, "end": 0.4}),
        ],
    )
    sarvam_client = SimpleNamespace(
        speech_to_text=SimpleNamespace(transcribe=Mock(return_value=response))
    )

    audio = Mock()
    audio.seek = Mock()
    with patch.object(transcription, "get_sarvam_client", return_value=sarvam_client):
        transcript, words = transcription.transcribe_audio(audio, language_code="en-IN")

    assert transcript == "hello"
    assert words == [{"text": "hello", "start": 0.0, "end": 0.4}]
    sarvam_client.speech_to_text.transcribe.assert_called_once_with(
        file=audio,
        model="saaras:v4",
        mode="transcribe",
        language_code="en-IN",
        timestamp_granularity="word",
    )
