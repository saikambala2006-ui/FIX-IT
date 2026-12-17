from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from app.core.security import hash_password
from app.models.models import (
    User,
    UserRole,
    Project,
    ProjectStatus,
    ProjectMember,
    Ticket,
    TicketCategory,
    TicketPriority,
    TicketDifficulty,
    TicketStatus,
    Submission,
    SubmissionStatus,
    Review,
    ReviewDecision,
    Notification,
    ActivityLog,
    AppSetting,
)


def seed_development_data(db: Session) -> None:
    if db.query(User).count() > 0:
        return

    now = datetime.now(timezone.utc)

    # 1. Users: 1 Admin, 2 Managers, 3 Developers
    admin = User(
        name="Elena Vance",
        email="admin@fixit.dev",
        password_hash=hash_password("Admin@123"),
        role=UserRole.ADMIN,
        job_title="VP of Engineering",
        technologies=["Python", "SQL", "React"],
        is_active=True,
        last_active_at=now,
    )
    mgr_1 = User(
        name="Marcus Chen",
        email="marcus@fixit.dev",
        password_hash=hash_password("Manager@123"),
        role=UserRole.MANAGER,
        job_title="Engineering Manager — Core Platform",
        technologies=["React", "JavaScript", "Python", "SQL"],
        is_active=True,
        last_active_at=now - timedelta(hours=1),
    )
    mgr_2 = User(
        name="Priya Nair",
        email="priya@fixit.dev",
        password_hash=hash_password("Manager@123"),
        role=UserRole.MANAGER,
        job_title="Engineering Manager — Data & APIs",
        technologies=["Python", "SQL", "HTML", "CSS"],
        is_active=True,
        last_active_at=now - timedelta(hours=2),
    )
    dev_1 = User(
        name="Sai Karthik",
        email="sai@fixit.dev",
        password_hash=hash_password("Dev@123"),
        role=UserRole.DEVELOPER,
        job_title="Full-Stack Developer",
        technologies=["HTML", "CSS", "JavaScript", "React", "Python", "SQL"],
        is_active=True,
        last_active_at=now - timedelta(minutes=15),
    )
    dev_2 = User(
        name="Aarav Mehta",
        email="aarav@fixit.dev",
        password_hash=hash_password("Dev@123"),
        role=UserRole.DEVELOPER,
        job_title="Frontend Engineer",
        technologies=["HTML", "CSS", "JavaScript", "React"],
        is_active=True,
        last_active_at=now - timedelta(hours=3),
    )
    dev_3 = User(
        name="Sofia Rodriguez",
        email="sofia@fixit.dev",
        password_hash=hash_password("Dev@123"),
        role=UserRole.DEVELOPER,
        job_title="Backend & Database Engineer",
        technologies=["Python", "SQL"],
        is_active=True,
        last_active_at=now - timedelta(hours=5),
    )

    db.add_all([admin, mgr_1, mgr_2, dev_1, dev_2, dev_3])
    db.flush()

    # 2. Projects
    proj_1 = Project(
        code="FIN",
        name="FinFlow Checkout Engine",
        description="Customer checkout, payment retry orchestration, and webhook reconciliation service.",
        project_type="Web Application",
        technologies=["HTML", "CSS", "JavaScript", "React", "Python", "SQL"],
        github_url="https://github.com/fixit-corp/finflow-checkout",
        docs_url="https://docs.fixit.dev/finflow-checkout",
        start_date=now - timedelta(days=30),
        target_date=now + timedelta(days=30),
        status=ProjectStatus.ACTIVE,
        manager_id=mgr_1.id,
    )
    proj_2 = Project(
        code="LED",
        name="LedgerCore Reporting API",
        description="High-throughput financial reporting and SQL aggregation microservice.",
        project_type="Backend API",
        technologies=["Python", "SQL"],
        github_url="https://github.com/fixit-corp/ledgercore-api",
        docs_url="https://docs.fixit.dev/ledgercore-api",
        start_date=now - timedelta(days=20),
        target_date=now + timedelta(days=45),
        status=ProjectStatus.ACTIVE,
        manager_id=mgr_2.id,
    )
    proj_3 = Project(
        code="POR",
        name="Internal Ops Portal",
        description="Internal operations console for audit trails, access control, and SLA tracking.",
        project_type="Internal Tool",
        technologies=["HTML", "CSS", "JavaScript", "React"],
        github_url="https://github.com/fixit-corp/ops-portal",
        docs_url="https://docs.fixit.dev/ops-portal",
        start_date=now - timedelta(days=10),
        target_date=now + timedelta(days=60),
        status=ProjectStatus.PLANNING,
        manager_id=mgr_1.id,
    )
    db.add_all([proj_1, proj_2, proj_3])
    db.flush()

    # 3. Project Members
    memberships = [
        ProjectMember(project_id=proj_1.id, user_id=dev_1.id, role_in_project="Full-Stack Developer"),
        ProjectMember(project_id=proj_1.id, user_id=dev_2.id, role_in_project="Frontend Developer"),
        ProjectMember(project_id=proj_2.id, user_id=dev_1.id, role_in_project="Backend Contributor"),
        ProjectMember(project_id=proj_2.id, user_id=dev_3.id, role_in_project="Database Lead"),
        ProjectMember(project_id=proj_3.id, user_id=dev_2.id, role_in_project="UI Developer"),
    ]
    db.add_all(memberships)
    db.flush()

    # 4. Tickets across statuses
    t1 = Ticket(
        ticket_key="FIN-101",
        title="Prevent duplicate checkout submission on double click",
        project_id=proj_1.id,
        category=TicketCategory.BUG,
        description="Customers clicking Pay Now twice rapidly trigger two payment intent requests.",
        problem_statement="The checkout submit handler lacks an in-flight lock and idempotency key propagation.",
        expected_behaviour="Button disables immediately on first click and a single payment intent is created.",
        actual_behaviour="Two POST /payments requests fire within 150ms, causing duplicate charges.",
        reproduction_steps="1. Open /checkout\n2. Fill valid card details\n3. Double-click Pay Now within 200ms",
        technologies=["React", "JavaScript", "HTML", "CSS"],
        priority=TicketPriority.CRITICAL,
        difficulty=TicketDifficulty.INTERMEDIATE,
        assigned_developer_id=dev_1.id,
        created_by_id=mgr_1.id,
        deadline=now + timedelta(days=2),
        status=TicketStatus.IN_PROGRESS,
    )
    t2 = Ticket(
        ticket_key="FIN-102",
        title="Fix responsive overflow in order summary drawer on mobile",
        project_id=proj_1.id,
        category=TicketCategory.UI_UX,
        description="Line item SKUs overflow horizontally on 375px viewports.",
        problem_statement="Flex container inside OrderSummary.tsx is missing min-w-0 and truncation.",
        expected_behaviour="Long SKU labels wrap or truncate cleanly without horizontal scroll.",
        actual_behaviour="Horizontal scrollbar appears on iPhone SE / 375px screens.",
        reproduction_steps="1. Set viewport to 375x667\n2. Open cart drawer with a 40-char product title",
        technologies=["HTML", "CSS", "React"],
        priority=TicketPriority.MEDIUM,
        difficulty=TicketDifficulty.BEGINNER,
        assigned_developer_id=dev_2.id,
        created_by_id=mgr_1.id,
        deadline=now + timedelta(days=4),
        status=TicketStatus.IN_REVIEW,
    )
    t3 = Ticket(
        ticket_key="LED-201",
        title="Optimize monthly ledger aggregation SQL query",
        project_id=proj_2.id,
        category=TicketCategory.DATABASE,
        description="Monthly reconciliation endpoint times out on accounts with >50k transactions.",
        problem_statement="Missing composite index on (account_id, posted_at) and N+1 Python loop.",
        expected_behaviour="Aggregation completes in under 250ms using a single indexed GROUP BY query.",
        actual_behaviour="Query takes 14.2 seconds and triggers 504 gateway timeout.",
        reproduction_steps="1. Seed 50,000 ledger rows for account A-900\n2. GET /api/v1/ledger/monthly?account=A-900",
        technologies=["Python", "SQL"],
        priority=TicketPriority.HIGH,
        difficulty=TicketDifficulty.ADVANCED,
        assigned_developer_id=dev_3.id,
        created_by_id=mgr_2.id,
        deadline=now - timedelta(days=1),  # Intentionally overdue for realistic dashboard testing
        status=TicketStatus.ASSIGNED,
    )
    t4 = Ticket(
        ticket_key="LED-202",
        title="Add idempotency-key header validation to settlement endpoint",
        project_id=proj_2.id,
        category=TicketCategory.API,
        description="Settlement POST endpoint must validate UUIDv4 Idempotency-Key header.",
        problem_statement="Requests without a valid Idempotency-Key currently return 500 instead of 400.",
        expected_behaviour="Return HTTP 400 with clear JSON error when Idempotency-Key is missing or malformed.",
        actual_behaviour="Unhandled ValueError raises HTTP 500.",
        reproduction_steps="1. POST /api/v1/settlements without Idempotency-Key header",
        technologies=["Python", "SQL"],
        priority=TicketPriority.HIGH,
        difficulty=TicketDifficulty.INTERMEDIATE,
        assigned_developer_id=dev_1.id,
        created_by_id=mgr_2.id,
        deadline=now + timedelta(days=5),
        status=TicketStatus.APPROVED,
    )
    t5 = Ticket(
        ticket_key="POR-301",
        title="Implement role filter bar on audit log table",
        project_id=proj_3.id,
        category=TicketCategory.FEATURE,
        description="Allow compliance officers to filter audit entries by actor role.",
        problem_statement="Audit log table currently loads all entries without role filtering.",
        expected_behaviour="Selecting a role updates the table and URL query parameters.",
        actual_behaviour="Filter dropdown is not yet implemented.",
        reproduction_steps="1. Navigate to /audit\n2. Attempt to filter by role",
        technologies=["React", "JavaScript", "CSS"],
        priority=TicketPriority.LOW,
        difficulty=TicketDifficulty.BEGINNER,
        assigned_developer_id=None,
        created_by_id=mgr_1.id,
        deadline=now + timedelta(days=10),
        status=TicketStatus.OPEN,
    )
    db.add_all([t1, t2, t3, t4, t5])
    db.flush()

    # 5. Submissions & Reviews
    sub_approved = Submission(
        ticket_id=t4.id,
        developer_id=dev_1.id,
        version=1,
        explanation="Added Pydantic header validator for UUIDv4 Idempotency-Key and unit tests covering missing/invalid keys.",
        github_repo_url="https://github.com/fixit-corp/ledgercore-api",
        github_pr_url="https://github.com/fixit-corp/ledgercore-api/pull/42",
        code_snippets={
            "settlement_router.py": "from uuid import UUID\nfrom fastapi import Header, HTTPException\n\ndef validate_idempotency_key(idempotency_key: str = Header(...)):\n    try:\n        return str(UUID(idempotency_key, version=4))\n    except ValueError:\n        raise HTTPException(status_code=400, detail='Invalid Idempotency-Key UUIDv4')"
        },
        attachments=[],
        completion_notes="Verified with pytest; all 6 edge cases pass.",
        status=SubmissionStatus.APPROVED,
        submitted_at=now - timedelta(days=2),
    )
    sub_pending = Submission(
        ticket_id=t2.id,
        developer_id=dev_2.id,
        version=1,
        explanation="Added min-w-0 and truncate classes to OrderSummary flex row and tested at 375px viewport.",
        github_repo_url="https://github.com/fixit-corp/finflow-checkout",
        github_pr_url="https://github.com/fixit-corp/finflow-checkout/pull/88",
        code_snippets={
            "OrderSummary.tsx": "<div className=\"flex items-center justify-between gap-2 min-w-0\">\n  <span className=\"truncate text-sm\">{item.sku}</span>\n</div>"
        },
        attachments=[],
        completion_notes="Tested on Chrome DevTools 375px and 390px viewports.",
        status=SubmissionStatus.PENDING_REVIEW,
        submitted_at=now - timedelta(hours=4),
    )
    db.add_all([sub_approved, sub_pending])
    db.flush()

    rev_approved = Review(
        submission_id=sub_approved.id,
        ticket_id=t4.id,
        reviewer_id=mgr_2.id,
        decision=ReviewDecision.APPROVED,
        feedback="Clean validation and clear HTTP 400 error payload. Approved for merge.",
        reviewed_at=now - timedelta(days=1),
    )
    db.add(rev_approved)

    # 6. Notifications
    notifs = [
        Notification(
            user_id=dev_1.id,
            title="Ticket Assigned: FIN-101",
            message="Marcus Chen assigned you CRITICAL ticket FIN-101: Prevent duplicate checkout submission on double click.",
            type="TICKET_ASSIGNED",
            related_entity_type="ticket",
            related_entity_id=t1.id,
            is_read=False,
        ),
        Notification(
            user_id=dev_1.id,
            title="Submission Approved: LED-202",
            message="Priya Nair approved your solution for LED-202.",
            type="SUBMISSION_APPROVED",
            related_entity_type="ticket",
            related_entity_id=t4.id,
            is_read=True,
        ),
        Notification(
            user_id=mgr_1.id,
            title="New Submission Ready for Review: FIN-102",
            message="Aarav Mehta submitted v1 solution for FIN-102.",
            type="SUBMISSION_RECEIVED",
            related_entity_type="submission",
            related_entity_id=sub_pending.id,
            is_read=False,
        ),
        Notification(
            user_id=dev_3.id,
            title="Ticket Overdue: LED-201",
            message="LED-201 (Optimize monthly ledger aggregation SQL query) has passed its deadline.",
            type="TICKET_OVERDUE",
            related_entity_type="ticket",
            related_entity_id=t3.id,
            is_read=False,
        ),
    ]
    db.add_all(notifs)

    # 7. Activity Logs
    logs = [
        ActivityLog(
            actor_id=admin.id,
            action="USER_SEEDED",
            entity_type="system",
            details="Initialized FIX IT company workspace with default engineering team.",
            created_at=now - timedelta(days=30),
        ),
        ActivityLog(
            actor_id=mgr_1.id,
            action="PROJECT_CREATED",
            entity_type="project",
            entity_id=proj_1.id,
            details="Created project FIN (FinFlow Checkout Engine).",
            created_at=now - timedelta(days=30),
        ),
        ActivityLog(
            actor_id=mgr_2.id,
            action="SUBMISSION_APPROVED",
            entity_type="review",
            entity_id=rev_approved.id,
            details="Approved submission v1 for LED-202 by Sai Karthik.",
            created_at=now - timedelta(days=1),
        ),
        ActivityLog(
            actor_id=dev_2.id,
            action="SUBMISSION_CREATED",
            entity_type="submission",
            entity_id=sub_pending.id,
            details="Submitted solution v1 for FIN-102.",
            created_at=now - timedelta(hours=4),
        ),
    ]
    db.add_all(logs)

    # 8. App Settings
    settings = [
        AppSetting(key="company_name", value="FIX IT Engineering", description="Display name of the company workspace"),
        AppSetting(key="max_upload_mb", value="5", description="Maximum attachment size in MB"),
        AppSetting(key="allow_developer_self_assign", value="false", description="Allow developers to claim OPEN tickets"),
    ]
    db.add_all(settings)
    db.commit()
