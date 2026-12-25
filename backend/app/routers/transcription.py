import os
import tempfile

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.core.deps import get_current_user
from app.services.transcription import SarvamTranscriptionError, transcribe_audio


router = APIRouter(tags=["Transcription"])


@router.post("/transcribe")
def transcribe(
    file: UploadFile = File(...),
    language_code: str = "hi-IN",
    _user=Depends(get_current_user),
):
    suffix = os.path.splitext(file.filename or "")[1]
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as temporary:
            temporary.write(file.file.read())
            temporary_path = temporary.name
        transcript, word_timestamps = transcribe_audio(
            temporary_path,
            language_code=language_code,
        )
        return {"transcript": transcript, "word_timestamps": word_timestamps}
    except SarvamTranscriptionError as error:
        status_code = error.status_code
        if status_code == 402:
            raise HTTPException(status_code=402, detail=str(error))
        if status_code == 403:
            raise HTTPException(status_code=403, detail=str(error))
        if status_code in (429, 503):
            raise HTTPException(status_code=status_code, detail=str(error))
        raise HTTPException(status_code=500, detail=str(error))
    finally:
        if "temporary_path" in locals():
            os.unlink(temporary_path)
