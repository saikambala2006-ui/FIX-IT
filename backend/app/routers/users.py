from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.deps import require_admin, require_manager_or_admin
from app.core.security import hash_password
from app.models.models import User, UserRole
from app.schemas.schemas import UserBrief, UserCreate, UserOut, UserUpdate
from app.services.audit import log_activity

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("", response_model=List[UserOut])
def list_users(
    role: Optional[UserRole] = Query(default=None),
    is_active: Optional[bool] = Query(default=None),
    search: Optional[str] = Query(default=None),
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(User)
    if role:
        q = q.filter(User.role == role)
    if is_active is not None:
        q = q.filter(User.is_active == is_active)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter((User.name.ilike(like)) | (User.email.ilike(like)))
    return q.order_by(User.created_at.desc()).all()


@router.get("/developers", response_model=List[UserBrief])
def list_developers(
    current_user: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
):
    return (
        db.query(User)
        .filter(User.role == UserRole.DEVELOPER, User.is_active == True)
        .order_by(User.name.asc())
        .all()
    )


@router.get("/managers", response_model=List[UserBrief])
def list_managers(
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return (
        db.query(User)
        .filter(User.role == UserRole.MANAGER, User.is_active == True)
        .order_by(User.name.asc())
        .all()
    )


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    email = payload.email.lower().strip()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A user with this email already exists")

    user = User(
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        job_title=payload.job_title,
        technologies=payload.technologies,
        is_active=True,
    )
    db.add(user)
    db.flush()
    log_activity(
        db,
        current_user.id,
        "USER_CREATED",
        "user",
        user.id,
        f"Admin {current_user.name} created {user.role.value} account for {user.name} ({user.email}).",
    )
    db.commit()
    db.refresh(user)
    return user


@router.patch("/{user_id}", response_model=UserOut)
def update_user(
    user_id: str,
    payload: UserUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if user.id == current_user.id and payload.is_active is False:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot deactivate your own admin account")

    if payload.name is not None:
        user.name = payload.name.strip()
    if payload.role is not None:
        user.role = payload.role
    if payload.job_title is not None:
        user.job_title = payload.job_title
    if payload.technologies is not None:
        user.technologies = payload.technologies
    if payload.is_active is not None:
        user.is_active = payload.is_active

    log_activity(
        db,
        current_user.id,
        "USER_UPDATED",
        "user",
        user.id,
        f"Admin {current_user.name} updated user {user.name} (active={user.is_active}, role={user.role.value}).",
    )
    db.commit()
    db.refresh(user)
    return user
