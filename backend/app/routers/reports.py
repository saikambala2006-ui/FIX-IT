from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.deps import get_current_user, require_admin, require_manager_or_admin
from app.models.models import (
    ActivityLog,
    AppSetting,
    Project,
    ProjectMember,
    Review,
    ReviewDecision,
    Submission,
    SubmissionStatus,
    Ticket,
    TicketStatus,
    User,
    UserRole,
)
from app.schemas.schemas import ActivityLogOut, AppSettingOut, AppSettingUpdate, UserBrief
from app.services.audit import log_activity

router = APIRouter(tags=["Reports & Admin"])


@router.get("/reports/dashboard")
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)

    if current_user.role == UserRole.ADMIN:
        total_developers = db.query(User).filter(User.role == UserRole.DEVELOPER, User.is_active == True).count()
        total_managers = db.query(User).filter(User.role == UserRole.MANAGER, User.is_active == True).count()
        total_projects = db.query(Project).count()
        tickets = db.query(Ticket).all()
        recent_activity = db.query(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(10).all()
        recent_tickets = db.query(Ticket).order_by(Ticket.created_at.desc()).limit(6).all()

        return {
            "role": "ADMIN",
            "stats": {
                "total_developers": total_developers,
                "total_managers": total_managers,
                "total_projects": total_projects,
                "total_tickets": len(tickets),
                "open_tickets": sum(1 for t in tickets if t.status in [TicketStatus.OPEN, TicketStatus.ASSIGNED]),
                "in_progress_tickets": sum(1 for t in tickets if t.status == TicketStatus.IN_PROGRESS),
                "pending_reviews": sum(1 for t in tickets if t.status == TicketStatus.IN_REVIEW),
                "approved_tickets": sum(1 for t in tickets if t.status == TicketStatus.APPROVED),
                "rejected_submissions": db.query(Submission).filter(Submission.status == SubmissionStatus.REJECTED).count(),
                "overdue_tickets": sum(
                    1 for t in tickets if t.deadline and t.deadline.replace(tzinfo=timezone.utc) < now and t.status != TicketStatus.APPROVED
                ),
            },
            "recent_tickets": [
                {
                    "id": t.id,
                    "ticket_key": t.ticket_key,
                    "title": t.title,
                    "status": t.status.value,
                    "priority": t.priority.value,
                    "project_name": t.project.name if t.project else None,
                    "assigned_developer": t.assigned_developer.name if t.assigned_developer else None,
                    "created_at": t.created_at,
                }
                for t in recent_tickets
            ],
            "recent_activity": [
                {
                    "id": a.id,
                    "action": a.action,
                    "details": a.details,
                    "actor_name": a.actor.name if a.actor else "System",
                    "created_at": a.created_at,
                }
                for a in recent_activity
            ],
        }

    if current_user.role == UserRole.MANAGER:
        projects = db.query(Project).filter(Project.manager_id == current_user.id).all()
        project_ids = [p.id for p in projects]
        tickets = db.query(Ticket).filter(Ticket.project_id.in_(project_ids)).all() if project_ids else []
        ticket_ids = [t.id for t in tickets]
        member_ids = {
            m.user_id
            for m in (db.query(ProjectMember).filter(ProjectMember.project_id.in_(project_ids)).all() if project_ids else [])
        }
        rejected_subs = (
            db.query(Submission)
            .filter(Submission.ticket_id.in_(ticket_ids), Submission.status == SubmissionStatus.REJECTED)
            .count()
            if ticket_ids
            else 0
        )
        recent_tickets = sorted(tickets, key=lambda x: x.created_at, reverse=True)[:6]
        recent_activity = (
            db.query(ActivityLog)
            .filter((ActivityLog.entity_id.in_(project_ids + ticket_ids)) | (ActivityLog.actor_id == current_user.id))
            .order_by(ActivityLog.created_at.desc())
            .limit(10)
            .all()
            if (project_ids or ticket_ids)
            else []
        )

        return {
            "role": "MANAGER",
            "stats": {
                "projects_managed": len(projects),
                "assigned_developers": len(member_ids),
                "total_tickets": len(tickets),
                "open_tickets": sum(1 for t in tickets if t.status in [TicketStatus.OPEN, TicketStatus.ASSIGNED]),
                "in_progress_tickets": sum(1 for t in tickets if t.status == TicketStatus.IN_PROGRESS),
                "pending_reviews": sum(1 for t in tickets if t.status == TicketStatus.IN_REVIEW),
                "approved_tickets": sum(1 for t in tickets if t.status == TicketStatus.APPROVED),
                "rejected_submissions": rejected_subs,
                "overdue_tickets": sum(
                    1 for t in tickets if t.deadline and t.deadline.replace(tzinfo=timezone.utc) < now and t.status != TicketStatus.APPROVED
                ),
            },
            "recent_tickets": [
                {
                    "id": t.id,
                    "ticket_key": t.ticket_key,
                    "title": t.title,
                    "status": t.status.value,
                    "priority": t.priority.value,
                    "project_name": t.project.name if t.project else None,
                    "assigned_developer": t.assigned_developer.name if t.assigned_developer else None,
                    "created_at": t.created_at,
                }
                for t in recent_tickets
            ],
            "recent_activity": [
                {
                    "id": a.id,
                    "action": a.action,
                    "details": a.details,
                    "actor_name": a.actor.name if a.actor else "System",
                    "created_at": a.created_at,
                }
                for a in recent_activity
            ],
        }

    # DEVELOPER
    assigned_projects_count = db.query(ProjectMember).filter(ProjectMember.user_id == current_user.id).count()
    tickets = db.query(Ticket).filter(Ticket.assigned_developer_id == current_user.id).all()
    subs = db.query(Submission).filter(Submission.developer_id == current_user.id).all()
    upcoming = [
        t for t in tickets if t.deadline and t.status != TicketStatus.APPROVED
    ]
    upcoming.sort(key=lambda x: x.deadline)

    recent_activity = (
        db.query(ActivityLog)
        .filter(ActivityLog.actor_id == current_user.id)
        .order_by(ActivityLog.created_at.desc())
        .limit(8)
        .all()
    )

    return {
        "role": "DEVELOPER",
        "stats": {
            "assigned_projects": assigned_projects_count,
            "total_assigned_tickets": len(tickets),
            "open_tickets": sum(1 for t in tickets if t.status in [TicketStatus.OPEN, TicketStatus.ASSIGNED]),
            "in_progress_tickets": sum(1 for t in tickets if t.status == TicketStatus.IN_PROGRESS),
            "pending_review": sum(1 for t in tickets if t.status == TicketStatus.IN_REVIEW),
            "approved_submissions": sum(1 for s in subs if s.status == SubmissionStatus.APPROVED),
            "rejected_submissions": sum(1 for s in subs if s.status == SubmissionStatus.REJECTED),
            "overdue_tickets": sum(
                1 for t in tickets if t.deadline and t.deadline.replace(tzinfo=timezone.utc) < now and t.status != TicketStatus.APPROVED
            ),
        },
        "upcoming_deadlines": [
            {
                "id": t.id,
                "ticket_key": t.ticket_key,
                "title": t.title,
                "status": t.status.value,
                "priority": t.priority.value,
                "deadline": t.deadline,
                "project_name": t.project.name if t.project else None,
            }
            for t in upcoming[:6]
        ],
        "recent_activity": [
            {
                "id": a.id,
                "action": a.action,
                "details": a.details,
                "actor_name": current_user.name,
                "created_at": a.created_at,
            }
            for a in recent_activity
        ],
    }


@router.get("/reports/analytics")
def get_analytics(
    current_user: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    if current_user.role == UserRole.ADMIN:
        projects = db.query(Project).all()
        tickets = db.query(Ticket).all()
        developers = db.query(User).filter(User.role == UserRole.DEVELOPER).all()
    else:
        projects = db.query(Project).filter(Project.manager_id == current_user.id).all()
        project_ids = [p.id for p in projects]
        tickets = db.query(Ticket).filter(Ticket.project_id.in_(project_ids)).all() if project_ids else []
        dev_ids = {t.assigned_developer_id for t in tickets if t.assigned_developer_id}
        developers = db.query(User).filter(User.id.in_(dev_ids)).all() if dev_ids else []

    ticket_ids = [t.id for t in tickets]
    reviews = db.query(Review).filter(Review.ticket_id.in_(ticket_ids)).all() if ticket_ids else []

    by_category = {}
    by_priority = {}
    by_status = {}
    for t in tickets:
        by_category[t.category.value] = by_category.get(t.category.value, 0) + 1
        by_priority[t.priority.value] = by_priority.get(t.priority.value, 0) + 1
        by_status[t.status.value] = by_status.get(t.status.value, 0) + 1

    project_progress = []
    for p in projects:
        p_tickets = [t for t in tickets if t.project_id == p.id]
        approved = sum(1 for t in p_tickets if t.status == TicketStatus.APPROVED)
        total = len(p_tickets)
        project_progress.append({
            "id": p.id,
            "code": p.code,
            "name": p.name,
            "status": p.status.value,
            "total_tickets": total,
            "completed_tickets": approved,
            "completion_rate": round((approved / total) * 100) if total > 0 else 0,
        })

    developer_workload = []
    for d in developers:
        d_tickets = [t for t in tickets if t.assigned_developer_id == d.id]
        developer_workload.append({
            "id": d.id,
            "name": d.name,
            "email": d.email,
            "assigned": len(d_tickets),
            "in_progress": sum(1 for t in d_tickets if t.status == TicketStatus.IN_PROGRESS),
            "in_review": sum(1 for t in d_tickets if t.status == TicketStatus.IN_REVIEW),
            "completed": sum(1 for t in d_tickets if t.status == TicketStatus.APPROVED),
        })

    return {
        "summary": {
            "total_projects": len(projects),
            "total_tickets": len(tickets),
            "completed_tickets": sum(1 for t in tickets if t.status == TicketStatus.APPROVED),
            "pending_tickets": sum(1 for t in tickets if t.status != TicketStatus.APPROVED),
            "overdue_tickets": sum(
                1 for t in tickets if t.deadline and t.deadline.replace(tzinfo=timezone.utc) < now and t.status != TicketStatus.APPROVED
            ),
            "approved_reviews": sum(1 for r in reviews if r.decision == ReviewDecision.APPROVED),
            "rejected_reviews": sum(1 for r in reviews if r.decision == ReviewDecision.REJECTED),
        },
        "by_category": by_category,
        "by_priority": by_priority,
        "by_status": by_status,
        "project_progress": project_progress,
        "developer_workload": developer_workload,
    }


@router.get("/activity-logs", response_model=List[ActivityLogOut])
def list_activity_logs(
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    logs = db.query(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(100).all()
    return [
        ActivityLogOut(
            id=l.id,
            actor_id=l.actor_id,
            actor=UserBrief.model_validate(l.actor) if l.actor else None,
            action=l.action,
            entity_type=l.entity_type,
            entity_id=l.entity_id,
            details=l.details,
            created_at=l.created_at,
        )
        for l in logs
    ]


@router.get("/settings", response_model=List[AppSettingOut])
def list_settings(
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return db.query(AppSetting).order_by(AppSetting.key.asc()).all()


@router.patch("/settings/{key}", response_model=AppSettingOut)
def update_setting(
    key: str,
    payload: AppSettingUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    setting = db.query(AppSetting).filter(AppSetting.key == key).first()
    if not setting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Setting not found")
    setting.value = payload.value
    log_activity(db, current_user.id, "SETTING_UPDATED", "setting", setting.id, f"Updated setting '{key}' to '{payload.value}'.")
    db.commit()
    db.refresh(setting)
    return setting
