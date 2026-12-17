import re
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.deps import get_current_user, require_manager_or_admin
from app.models.models import Project, ProjectMember, Ticket, TicketStatus, User, UserRole
from app.schemas.schemas import (
    ProjectCreate,
    ProjectMemberAdd,
    ProjectMemberOut,
    ProjectOut,
    ProjectUpdate,
    UserBrief,
)
from app.services.audit import create_notification, log_activity

router = APIRouter(prefix="/projects", tags=["Projects"])


def _serialize_project(db: Session, project: Project) -> ProjectOut:
    members_count = db.query(ProjectMember).filter(ProjectMember.project_id == project.id).count()
    tickets_count = db.query(Ticket).filter(Ticket.project_id == project.id).count()
    approved_count = (
        db.query(Ticket)
        .filter(Ticket.project_id == project.id, Ticket.status == TicketStatus.APPROVED)
        .count()
    )
    return ProjectOut(
        id=project.id,
        code=project.code,
        name=project.name,
        description=project.description,
        project_type=project.project_type,
        technologies=project.technologies or [],
        github_url=project.github_url,
        docs_url=project.docs_url,
        start_date=project.start_date,
        target_date=project.target_date,
        status=project.status,
        manager_id=project.manager_id,
        manager=UserBrief.model_validate(project.manager) if project.manager else None,
        members_count=members_count,
        tickets_count=tickets_count,
        approved_tickets_count=approved_count,
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


def _check_project_access(db: Session, project: Project, user: User) -> None:
    if user.role == UserRole.ADMIN:
        return
    if user.role == UserRole.MANAGER:
        if project.manager_id != user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not manage this project")
        return
    is_member = (
        db.query(ProjectMember)
        .filter(ProjectMember.project_id == project.id, ProjectMember.user_id == user.id)
        .first()
    )
    if not is_member:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not assigned to this project")


@router.get("", response_model=List[ProjectOut])
def list_projects(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == UserRole.ADMIN:
        projects = db.query(Project).order_by(Project.created_at.desc()).all()
    elif current_user.role == UserRole.MANAGER:
        projects = (
            db.query(Project)
            .filter(Project.manager_id == current_user.id)
            .order_by(Project.created_at.desc())
            .all()
        )
    else:
        member_project_ids = [
            m.project_id
            for m in db.query(ProjectMember).filter(ProjectMember.user_id == current_user.id).all()
        ]
        if not member_project_ids:
            return []
        projects = (
            db.query(Project)
            .filter(Project.id.in_(member_project_ids))
            .order_by(Project.created_at.desc())
            .all()
        )
    return [_serialize_project(db, p) for p in projects]


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    current_user: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
):
    manager_id = current_user.id
    if current_user.role == UserRole.ADMIN and payload.manager_id:
        mgr = db.query(User).filter(User.id == payload.manager_id, User.role.in_([UserRole.MANAGER, UserRole.ADMIN])).first()
        if not mgr:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid manager_id")
        manager_id = mgr.id

    raw_code = payload.code or re.sub(r"[^A-Z0-9]", "", payload.name.upper())[:4] or "PRJ"
    code = raw_code.upper()
    suffix = 1
    while db.query(Project).filter(Project.code == code).first():
        code = f"{raw_code[:3]}{suffix}"
        suffix += 1

    project = Project(
        code=code,
        name=payload.name.strip(),
        description=payload.description.strip(),
        project_type=payload.project_type,
        technologies=payload.technologies,
        github_url=payload.github_url,
        docs_url=payload.docs_url,
        start_date=payload.start_date,
        target_date=payload.target_date,
        status=payload.status,
        manager_id=manager_id,
    )
    db.add(project)
    db.flush()

    for dev_id in set(payload.member_ids):
        dev = db.query(User).filter(User.id == dev_id, User.is_active == True).first()
        if dev:
            db.add(ProjectMember(project_id=project.id, user_id=dev.id, role_in_project="Developer"))
            create_notification(
                db,
                dev.id,
                f"Added to Project: {project.name}",
                f"{current_user.name} added you to project {project.code} ({project.name}).",
                "PROJECT_MEMBER_ADDED",
                "project",
                project.id,
            )

    log_activity(
        db,
        current_user.id,
        "PROJECT_CREATED",
        "project",
        project.id,
        f"{current_user.name} created project {project.code} ({project.name}).",
    )
    db.commit()
    db.refresh(project)
    return _serialize_project(db, project)


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    _check_project_access(db, project, current_user)
    return _serialize_project(db, project)


@router.patch("/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: str,
    payload: ProjectUpdate,
    current_user: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    if current_user.role == UserRole.MANAGER and project.manager_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not manage this project")

    for field in ["name", "description", "project_type", "technologies", "github_url", "docs_url", "start_date", "target_date", "status"]:
        val = getattr(payload, field)
        if val is not None:
            setattr(project, field, val)
    if current_user.role == UserRole.ADMIN and payload.manager_id is not None:
        project.manager_id = payload.manager_id

    log_activity(db, current_user.id, "PROJECT_UPDATED", "project", project.id, f"Updated project {project.code}.")
    db.commit()
    db.refresh(project)
    return _serialize_project(db, project)


@router.get("/{project_id}/members", response_model=List[ProjectMemberOut])
def list_project_members(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    _check_project_access(db, project, current_user)
    return db.query(ProjectMember).filter(ProjectMember.project_id == project_id).all()


@router.post("/{project_id}/members", response_model=ProjectMemberOut, status_code=status.HTTP_201_CREATED)
def add_project_member(
    project_id: str,
    payload: ProjectMemberAdd,
    current_user: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    if current_user.role == UserRole.MANAGER and project.manager_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not manage this project")

    user = db.query(User).filter(User.id == payload.user_id, User.is_active == True).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active user not found")

    existing = (
        db.query(ProjectMember)
        .filter(ProjectMember.project_id == project_id, ProjectMember.user_id == payload.user_id)
        .first()
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="User is already a member of this project")

    member = ProjectMember(project_id=project_id, user_id=payload.user_id, role_in_project=payload.role_in_project)
    db.add(member)
    create_notification(
        db,
        user.id,
        f"Added to Project: {project.name}",
        f"{current_user.name} added you to project {project.code} ({project.name}).",
        "PROJECT_MEMBER_ADDED",
        "project",
        project.id,
    )
    log_activity(db, current_user.id, "MEMBER_ADDED", "project", project.id, f"Added {user.name} to {project.code}.")
    db.commit()
    db.refresh(member)
    return member


@router.delete("/{project_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_project_member(
    project_id: str,
    user_id: str,
    current_user: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    if current_user.role == UserRole.MANAGER and project.manager_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not manage this project")

    member = (
        db.query(ProjectMember)
        .filter(ProjectMember.project_id == project_id, ProjectMember.user_id == user_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")

    db.delete(member)
    log_activity(db, current_user.id, "MEMBER_REMOVED", "project", project.id, f"Removed member {user_id} from {project.code}.")
    db.commit()
