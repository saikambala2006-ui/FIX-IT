from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.deps import require_manager_or_admin
from app.models.models import (
    Review,
    ReviewDecision,
    Submission,
    SubmissionStatus,
    TicketStatus,
    User,
    UserRole,
)
from app.routers.submissions import serialize_submission
from app.schemas.schemas import ReviewCreate, SubmissionOut
from app.services.audit import create_notification, log_activity

router = APIRouter(tags=["Reviews"])


@router.post("/submissions/{submission_id}/review", response_model=SubmissionOut)
def review_submission(
    submission_id: str,
    payload: ReviewCreate,
    current_user: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
):
    submission = db.query(Submission).filter(Submission.id == submission_id).first()
    if not submission:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission not found")

    ticket = submission.ticket
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Associated ticket not found")

    if submission.developer_id == current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You cannot review your own submission")

    if current_user.role == UserRole.MANAGER and ticket.project.manager_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot review submissions belonging to a project you do not manage",
        )

    if submission.status != SubmissionStatus.PENDING_REVIEW:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This submission has already been reviewed",
        )

    review = Review(
        submission_id=submission.id,
        ticket_id=ticket.id,
        reviewer_id=current_user.id,
        decision=payload.decision,
        feedback=payload.feedback.strip() if payload.feedback else None,
    )
    db.add(review)

    if payload.decision == ReviewDecision.APPROVED:
        submission.status = SubmissionStatus.APPROVED
        ticket.status = TicketStatus.APPROVED
        notif_title = f"Submission Approved: {ticket.ticket_key}"
        notif_msg = f"{current_user.name} approved your submission v{submission.version} for {ticket.ticket_key}."
        if review.feedback:
            notif_msg += f" Feedback: {review.feedback}"
        notif_type = "SUBMISSION_APPROVED"
        action = "SUBMISSION_APPROVED"
    else:
        submission.status = SubmissionStatus.REJECTED
        ticket.status = TicketStatus.IN_PROGRESS
        notif_title = f"Submission Rejected: {ticket.ticket_key}"
        notif_msg = f"{current_user.name} requested changes on v{submission.version} for {ticket.ticket_key}. Feedback: {review.feedback}"
        notif_type = "SUBMISSION_REJECTED"
        action = "SUBMISSION_REJECTED"

    create_notification(
        db,
        submission.developer_id,
        notif_title,
        notif_msg,
        notif_type,
        "ticket",
        ticket.id,
    )
    log_activity(
        db,
        current_user.id,
        action,
        "review",
        review.id,
        f"{current_user.name} {payload.decision.value.lower()} submission v{submission.version} for {ticket.ticket_key}.",
    )
    db.commit()
    db.refresh(submission)
    return serialize_submission(submission)
