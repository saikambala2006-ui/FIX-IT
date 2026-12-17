import math
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.deps import get_current_user, require_manager_or_admin
from app.models.models import (
    Project,
    ProjectMember,
    Submission,
    Ticket,
    TicketCategory,
    TicketPriority,
    TicketStatus,
    User,
    UserRole,
)
from app.schemas.schemas import (
    PaginatedTickets,
    TicketCreate,
    TicketOut,
    TicketUpdate,
    UserBrief,
)
from app.services.audit import create_notification, log_activity

router = APIRouter(prefix="/tickets", tags=["Tickets"])


def _serialize_ticket(db: Session, t: Ticket) -> TicketOut:
    subs_count = db.query(Submission).filter(Submission.ticket_id == t.id).count()
    return TicketOut(
        id=t.id,
        ticket_key=t.ticket_key,
        title=t.title,
        project_id=t.project_id,
        project_name=t.project.name if t.project else None,
        project_code=t.project.code if t.project else None,
        category=t.category,
        description=t.description,
        problem_statement=t.problem_statement,
        expected_behaviour=t.expected_behaviour,
        actual_behaviour=t.actual_behaviour,
        reproduction_steps=t.reproduction_steps,
        technologies=t.technologies or [],
        priority=t.priority,
        difficulty=t.difficulty,
        assigned_developer_id=t.assigned_developer_id,
        assigned_developer=UserBrief.model_validate(t.assigned_developer) if t.assigned_developer else None,
        created_by_id=t.created_by_id,
        created_by=UserBrief.model_validate(t.created_by) if t.created_by else None,
        deadline=t.deadline,
        status=t.status,
        submissions_count=subs_count,
        created_at=t.created_at,
        updated_at=t.updated_at,
    )


def _ensure_ticket_access(db: Session, ticket: Ticket, user: User) -> None:
    if user.role == UserRole.ADMIN:
        return
    if user.role == UserRole.MANAGER:
        if ticket.project.manager_id != user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not manage this ticket's project")
        return
    is_member = (
        db.query(ProjectMember)
        .filter(ProjectMember.project_id == ticket.project_id, ProjectMember.user_id == user.id)
        .first()
    )
    if not is_member and ticket.assigned_developer_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not authorized to view this ticket")


@router.get("", response_model=PaginatedTickets)
def list_tickets(
    project_id: Optional[str] = Query(default=None),
    developer_id: Optional[str] = Query(default=None),
    status_filter: Optional[TicketStatus] = Query(default=None, alias="status"),
    priority: Optional[TicketPriority] = Query(default=None),
    category: Optional[TicketCategory] = Query(default=None),
    technology: Optional[str] = Query(default=None),
    overdue_only: bool = Query(default=False),
    search: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Ticket)

    if current_user.role == UserRole.MANAGER:
        managed_ids = [p.id for p in db.query(Project).filter(Project.manager_id == current_user.id).all()]
        if not managed_ids:
            return PaginatedTickets(items=[], total=0, page=page, page_size=page_size, total_pages=1)
        q = q.filter(Ticket.project_id.in_(managed_ids))
    elif current_user.role == UserRole.DEVELOPER:
        member_project_ids = [
            m.project_id
            for m in db.query(ProjectMember).filter(ProjectMember.user_id == current_user.id).all()
        ]
        if member_project_ids:
            q = q.filter(
                (Ticket.assigned_developer_id == current_user.id) | (Ticket.project_id.in_(member_project_ids))
            )
        else:
            q = q.filter(Ticket.assigned_developer_id == current_user.id)

    if project_id:
        q = q.filter(Ticket.project_id == project_id)
    if developer_id:
        q = q.filter(Ticket.assigned_developer_id == developer_id)
    if status_filter:
        q = q.filter(Ticket.status == status_filter)
    if priority:
        q = q.filter(Ticket.priority == priority)
    if category:
        q = q.filter(Ticket.category == category)
    if overdue_only:
        now = datetime.now(timezone.utc)
        q = q.filter(Ticket.deadline != None, Ticket.deadline < now, Ticket.status != TicketStatus.APPROVED)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(
            (Ticket.title.ilike(like))
            | (Ticket.ticket_key.ilike(like))
            | (Ticket.description.ilike(like))
        )

    all_matching = q.order_by(Ticket.created_at.desc()).all()

    if technology:
        tech_lower = technology.strip().lower()
        all_matching = [
            t for t in all_matching if any(item.lower() == tech_lower for item in (t.technologies or []))
        ]

    total = len(all_matching)
    total_pages = max(1, math.ceil(total / page_size))
    offset = (page - 1) * page_size
    page_items = all_matching[offset : offset + page_size]

    return PaginatedTickets(
        items=[_serialize_ticket(db, t) for t in page_items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.post("", response_model=TicketOut, status_code=status.HTTP_201_CREATED)
def create_ticket(
    payload: TicketCreate,
    current_user: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == payload.project_id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    if current_user.role == UserRole.MANAGER and project.manager_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not manage this project")

    assigned_dev = None
    if payload.assigned_developer_id:
        assigned_dev = (
            db.query(User)
            .filter(User.id == payload.assigned_developer_id, User.role == UserRole.DEVELOPER, User.is_active == True)
            .first()
        )
        if not assigned_dev:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Assigned developer not found or inactive")
        is_member = (
            db.query(ProjectMember)
            .filter(ProjectMember.project_id == project.id, ProjectMember.user_id == assigned_dev.id)
            .first()
        )
        if not is_member:
            db.add(ProjectMember(project_id=project.id, user_id=assigned_dev.id, role_in_project="Developer"))

    existing_count = db.query(Ticket).filter(Ticket.project_id == project.id).count()
    seq = 101 + existing_count
    ticket_key = f"{project.code}-{seq}"
    while db.query(Ticket).filter(Ticket.ticket_key == ticket_key).first():
        seq += 1
        ticket_key = f"{project.code}-{seq}"

    initial_status = TicketStatus.ASSIGNED if assigned_dev else TicketStatus.OPEN

    ticket = Ticket(
        ticket_key=ticket_key,
        title=payload.title.strip(),
        project_id=project.id,
        category=payload.category,
        description=payload.description.strip(),
        problem_statement=payload.problem_statement.strip(),
        expected_behaviour=payload.expected_behaviour.strip(),
        actual_behaviour=payload.actual_behaviour.strip(),
        reproduction_steps=payload.reproduction_steps.strip(),
        technologies=payload.technologies,
        priority=payload.priority,
        difficulty=payload.difficulty,
        assigned_developer_id=assigned_dev.id if assigned_dev else None,
        created_by_id=current_user.id,
        deadline=payload.deadline,
        status=initial_status,
    )
    db.add(ticket)
    db.flush()

    if assigned_dev:
        create_notification(
            db,
            assigned_dev.id,
            f"Ticket Assigned: {ticket.ticket_key}",
            f"{current_user.name} assigned you {ticket.priority.value} ticket {ticket.ticket_key}: {ticket.title}.",
            "TICKET_ASSIGNED",
            "ticket",
            ticket.id,
        )

    log_activity(
        db,
        current_user.id,
        "TICKET_CREATED",
        "ticket",
        ticket.id,
        f"{current_user.name} created ticket {ticket.ticket_key} ({ticket.title}).",
    )
    db.commit()
    db.refresh(ticket)
    return _serialize_ticket(db, ticket)


@router.get("/{ticket_id}", response_model=TicketOut)
def get_ticket(
    ticket_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    _ensure_ticket_access(db, ticket, current_user)
    return _serialize_ticket(db, ticket)


@router.patch("/{ticket_id}", response_model=TicketOut)
def update_ticket(
    ticket_id: str,
    payload: TicketUpdate,
    current_user: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    if current_user.role == UserRole.MANAGER and ticket.project.manager_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not manage this project")

    prev_dev_id = ticket.assigned_developer_id

    for field in [
        "title",
        "category",
        "description",
        "problem_statement",
        "expected_behaviour",
        "actual_behaviour",
        "reproduction_steps",
        "technologies",
        "priority",
        "difficulty",
        "deadline",
        "status",
    ]:
        val = getattr(payload, field)
        if val is not None:
            setattr(ticket, field, val)

    if payload.assigned_developer_id is not None:
        dev = (
            db.query(User)
            .filter(User.id == payload.assigned_developer_id, User.role == UserRole.DEVELOPER, User.is_active == True)
            .first()
        )
        if not dev:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid developer")
        ticket.assigned_developer_id = dev.id
        if ticket.status == TicketStatus.OPEN:
            ticket.status = TicketStatus.ASSIGNED
        is_member = (
            db.query(ProjectMember)
            .filter(ProjectMember.project_id == ticket.project_id, ProjectMember.user_id == dev.id)
            .first()
        )
        if not is_member:
            db.add(ProjectMember(project_id=ticket.project_id, user_id=dev.id, role_in_project="Developer"))
        if dev.id != prev_dev_id:
            create_notification(
                db,
                dev.id,
                f"Ticket Assigned: {ticket.ticket_key}",
                f"{current_user.name} assigned you ticket {ticket.ticket_key}: {ticket.title}.",
                "TICKET_ASSIGNED",
                "ticket",
                ticket.id,
            )

    log_activity(db, current_user.id, "TICKET_UPDATED", "ticket", ticket.id, f"Updated ticket {ticket.ticket_key}.")
    db.commit()
    db.refresh(ticket)
    return _serialize_ticket(db, ticket)


@router.post("/{ticket_id}/start", response_model=TicketOut)
def start_working_on_ticket(
    ticket_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    if current_user.role == UserRole.DEVELOPER and ticket.assigned_developer_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Ticket is not assigned to you")
    if ticket.status == TicketStatus.APPROVED:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Approved tickets cannot be reopened")

    ticket.status = TicketStatus.IN_PROGRESS
    log_activity(
        db,
        current_user.id,
        "TICKET_STARTED",
        "ticket",
        ticket.id,
        f"{current_user.name} started working on {ticket.ticket_key}.",
    )
    db.commit()
    db.refresh(ticket)
    return _serialize_ticket(db, ticket)
