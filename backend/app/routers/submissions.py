import os
import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.models import (
    Project,
    Submission,
    SubmissionStatus,
    Ticket,
    TicketStatus,
    User,
    UserRole,
)
from app.schemas.schemas import (
    AttachmentMeta,
    ReviewOut,
    SubmissionCreate,
    SubmissionOut,
    UserBrief,
)
from app.services.audit import create_notification, log_activity

router = APIRouter(tags=["Submissions"])
settings = get_settings()

ALLOWED_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif",
    ".txt", ".md", ".json", ".py", ".js", ".ts", ".tsx", ".css", ".html", ".sql",
}


def serialize_submission(sub: Submission) -> SubmissionOut:
    return SubmissionOut(
        id=sub.id,
        ticket_id=sub.ticket_id,
        ticket_key=sub.ticket.ticket_key if sub.ticket else None,
        ticket_title=sub.ticket.title if sub.ticket else None,
        project_id=sub.ticket.project_id if sub.ticket else None,
        project_name=sub.ticket.project.name if sub.ticket and sub.ticket.project else None,
        developer_id=sub.developer_id,
        developer=UserBrief.model_validate(sub.developer) if sub.developer else None,
        version=sub.version,
        explanation=sub.explanation,
        github_repo_url=sub.github_repo_url,
        github_pr_url=sub.github_pr_url,
        code_snippets=sub.code_snippets or {},
        attachments=[AttachmentMeta(**a) for a in (sub.attachments or [])],
        completion_notes=sub.completion_notes,
        status=sub.status,
        submitted_at=sub.submitted_at,
        reviews=[
            ReviewOut(
                id=r.id,
                submission_id=r.submission_id,
                ticket_id=r.ticket_id,
                reviewer_id=r.reviewer_id,
                reviewer=UserBrief.model_validate(r.reviewer) if r.reviewer else None,
                decision=r.decision,
                feedback=r.feedback,
                reviewed_at=r.reviewed_at,
            )
            for r in (sub.reviews or [])
        ],
    )


@router.get("/submissions", response_model=List[SubmissionOut])
def list_submissions(
    ticket_id: Optional[str] = Query(default=None),
    status_filter: Optional[SubmissionStatus] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Submission)

    if current_user.role == UserRole.DEVELOPER:
        q = q.filter(Submission.developer_id == current_user.id)
    elif current_user.role == UserRole.MANAGER:
        managed_project_ids = [
            p.id for p in db.query(Project).filter(Project.manager_id == current_user.id).all()
        ]
        if not managed_project_ids:
            return []
        ticket_ids = [
            t.id for t in db.query(Ticket).filter(Ticket.project_id.in_(managed_project_ids)).all()
        ]
        if not ticket_ids:
            return []
        q = q.filter(Submission.ticket_id.in_(ticket_ids))

    if ticket_id:
        q = q.filter(Submission.ticket_id == ticket_id)
    if status_filter:
        q = q.filter(Submission.status == status_filter)

    subs = q.order_by(Submission.submitted_at.desc()).all()
    return [serialize_submission(s) for s in subs]


@router.post("/tickets/{ticket_id}/submissions", response_model=SubmissionOut, status_code=status.HTTP_201_CREATED)
def create_submission(
    ticket_id: str,
    payload: SubmissionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")

    if current_user.role != UserRole.DEVELOPER:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only developers can submit solutions")
    if ticket.assigned_developer_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not assigned to this ticket")
    if ticket.status == TicketStatus.APPROVED:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Ticket is already approved")

    latest = (
        db.query(Submission)
        .filter(Submission.ticket_id == ticket.id)
        .order_by(Submission.version.desc())
        .first()
    )
    next_version = (latest.version + 1) if latest else 1

    submission = Submission(
        ticket_id=ticket.id,
        developer_id=current_user.id,
        version=next_version,
        explanation=payload.explanation.strip(),
        github_repo_url=payload.github_repo_url,
        github_pr_url=payload.github_pr_url,
        code_snippets=payload.code_snippets,
        attachments=[a.model_dump() for a in payload.attachments],
        completion_notes=payload.completion_notes,
        status=SubmissionStatus.PENDING_REVIEW,
    )
    db.add(submission)
    ticket.status = TicketStatus.IN_REVIEW
    db.flush()

    if ticket.project and ticket.project.manager_id:
        create_notification(
            db,
            ticket.project.manager_id,
            f"Submission Received: {ticket.ticket_key}",
            f"{current_user.name} submitted solution v{next_version} for {ticket.ticket_key}: {ticket.title}.",
            "SUBMISSION_RECEIVED",
            "submission",
            submission.id,
        )

    log_activity(
        db,
        current_user.id,
        "SUBMISSION_CREATED",
        "submission",
        submission.id,
        f"{current_user.name} submitted v{next_version} for {ticket.ticket_key}.",
    )
    db.commit()
    db.refresh(submission)
    return serialize_submission(submission)


@router.post("/uploads", response_model=AttachmentMeta, status_code=status.HTTP_201_CREATED)
async def upload_attachment(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    if not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Filename is required")

    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File type '{ext}' is not permitted. Allowed types: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum size of {settings.MAX_UPLOAD_SIZE_MB} MB",
        )

    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    safe_name = f"{uuid.uuid4().hex}{ext}"
    dest = os.path.join(settings.UPLOAD_DIR, safe_name)
    with open(dest, "wb") as f:
        f.write(content)

    return AttachmentMeta(
        filename=os.path.basename(file.filename),
        url=f"/uploads/{safe_name}",
        size=len(content),
        content_type=file.content_type or "application/octet-stream",
    )
