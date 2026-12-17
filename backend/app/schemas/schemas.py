from datetime import datetime
from typing import Dict, List, Optional, Literal
from pydantic import BaseModel, EmailStr, Field, field_validator
from app.models.models import (
    UserRole,
    ProjectStatus,
    TicketCategory,
    TicketPriority,
    TicketDifficulty,
    TicketStatus,
    SubmissionStatus,
    ReviewDecision,
)

SUPPORTED_TECHNOLOGIES = ["HTML", "CSS", "JavaScript", "React", "Python", "SQL"]


class UserBrief(BaseModel):
    id: str
    name: str
    email: str
    role: UserRole
    job_title: Optional[str] = None
    technologies: List[str] = []
    is_active: bool

    model_config = {"from_attributes": True}


class UserOut(UserBrief):
    created_at: datetime
    last_active_at: Optional[datetime] = None


class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    role: UserRole
    job_title: Optional[str] = Field(default=None, max_length=120)
    technologies: List[str] = Field(default_factory=list)


class UserUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    role: Optional[UserRole] = None
    job_title: Optional[str] = Field(default=None, max_length=120)
    technologies: Optional[List[str]] = None
    is_active: Optional[bool] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8, max_length=128)


# ---- Projects ----

class ProjectMemberOut(BaseModel):
    id: str
    project_id: str
    user_id: str
    role_in_project: str
    added_at: datetime
    user: UserBrief

    model_config = {"from_attributes": True}


class ProjectMemberAdd(BaseModel):
    user_id: str
    role_in_project: str = Field(default="Developer", max_length=80)


class ProjectCreate(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    code: Optional[str] = Field(default=None, max_length=20)
    description: str = Field(min_length=5)
    project_type: str = Field(default="Web Application", max_length=80)
    technologies: List[str] = Field(default_factory=list)
    github_url: Optional[str] = Field(default=None, max_length=500)
    docs_url: Optional[str] = Field(default=None, max_length=500)
    start_date: Optional[datetime] = None
    target_date: Optional[datetime] = None
    status: ProjectStatus = ProjectStatus.PLANNING
    manager_id: Optional[str] = None
    member_ids: List[str] = Field(default_factory=list)


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=180)
    description: Optional[str] = Field(default=None, min_length=5)
    project_type: Optional[str] = Field(default=None, max_length=80)
    technologies: Optional[List[str]] = None
    github_url: Optional[str] = Field(default=None, max_length=500)
    docs_url: Optional[str] = Field(default=None, max_length=500)
    start_date: Optional[datetime] = None
    target_date: Optional[datetime] = None
    status: Optional[ProjectStatus] = None
    manager_id: Optional[str] = None


class ProjectOut(BaseModel):
    id: str
    code: str
    name: str
    description: str
    project_type: str
    technologies: List[str]
    github_url: Optional[str] = None
    docs_url: Optional[str] = None
    start_date: Optional[datetime] = None
    target_date: Optional[datetime] = None
    status: ProjectStatus
    manager_id: str
    manager: Optional[UserBrief] = None
    members_count: int = 0
    tickets_count: int = 0
    approved_tickets_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ---- Tickets ----

class TicketCreate(BaseModel):
    title: str = Field(min_length=3, max_length=240)
    project_id: str
    category: TicketCategory
    description: str = Field(min_length=5)
    problem_statement: str = Field(min_length=5)
    expected_behaviour: str = Field(min_length=3)
    actual_behaviour: str = Field(min_length=3)
    reproduction_steps: str = Field(min_length=3)
    technologies: List[str] = Field(default_factory=list)
    priority: TicketPriority = TicketPriority.MEDIUM
    difficulty: TicketDifficulty = TicketDifficulty.INTERMEDIATE
    assigned_developer_id: Optional[str] = None
    deadline: Optional[datetime] = None


class TicketUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=240)
    category: Optional[TicketCategory] = None
    description: Optional[str] = None
    problem_statement: Optional[str] = None
    expected_behaviour: Optional[str] = None
    actual_behaviour: Optional[str] = None
    reproduction_steps: Optional[str] = None
    technologies: Optional[List[str]] = None
    priority: Optional[TicketPriority] = None
    difficulty: Optional[TicketDifficulty] = None
    assigned_developer_id: Optional[str] = None
    deadline: Optional[datetime] = None
    status: Optional[TicketStatus] = None


class TicketOut(BaseModel):
    id: str
    ticket_key: str
    title: str
    project_id: str
    project_name: Optional[str] = None
    project_code: Optional[str] = None
    category: TicketCategory
    description: str
    problem_statement: str
    expected_behaviour: str
    actual_behaviour: str
    reproduction_steps: str
    technologies: List[str]
    priority: TicketPriority
    difficulty: TicketDifficulty
    assigned_developer_id: Optional[str] = None
    assigned_developer: Optional[UserBrief] = None
    created_by_id: str
    created_by: Optional[UserBrief] = None
    deadline: Optional[datetime] = None
    status: TicketStatus
    submissions_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class PaginatedTickets(BaseModel):
    items: List[TicketOut]
    total: int
    page: int
    page_size: int
    total_pages: int


# ---- Submissions & Reviews ----

class AttachmentMeta(BaseModel):
    filename: str
    url: str
    size: int
    content_type: str


class SubmissionCreate(BaseModel):
    explanation: str = Field(min_length=10, max_length=5000)
    github_repo_url: Optional[str] = Field(default=None, max_length=500)
    github_pr_url: Optional[str] = Field(default=None, max_length=500)
    code_snippets: Dict[str, str] = Field(default_factory=dict)
    attachments: List[AttachmentMeta] = Field(default_factory=list)
    completion_notes: Optional[str] = Field(default=None, max_length=3000)


class ReviewOut(BaseModel):
    id: str
    submission_id: str
    ticket_id: str
    reviewer_id: str
    reviewer: Optional[UserBrief] = None
    decision: ReviewDecision
    feedback: Optional[str] = None
    reviewed_at: datetime

    model_config = {"from_attributes": True}


class ReviewCreate(BaseModel):
    decision: ReviewDecision
    feedback: Optional[str] = Field(default=None, max_length=3000)

    @field_validator("feedback")
    @classmethod
    def check_rejection_feedback(cls, v, info):
        if info.data.get("decision") == ReviewDecision.REJECTED and (not v or len(v.strip()) < 5):
            raise ValueError("Meaningful feedback (at least 5 characters) is required when rejecting a submission")
        return v


class SubmissionOut(BaseModel):
    id: str
    ticket_id: str
    ticket_key: Optional[str] = None
    ticket_title: Optional[str] = None
    project_id: Optional[str] = None
    project_name: Optional[str] = None
    developer_id: str
    developer: Optional[UserBrief] = None
    version: int
    explanation: str
    github_repo_url: Optional[str] = None
    github_pr_url: Optional[str] = None
    code_snippets: Dict[str, str]
    attachments: List[AttachmentMeta]
    completion_notes: Optional[str] = None
    status: SubmissionStatus
    submitted_at: datetime
    reviews: List[ReviewOut] = []

    model_config = {"from_attributes": True}


# ---- Notifications & Activity Logs ----

class NotificationOut(BaseModel):
    id: str
    user_id: str
    title: str
    message: str
    type: str
    related_entity_type: Optional[str] = None
    related_entity_id: Optional[str] = None
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ActivityLogOut(BaseModel):
    id: str
    actor_id: Optional[str] = None
    actor: Optional[UserBrief] = None
    action: str
    entity_type: str
    entity_id: Optional[str] = None
    details: str
    created_at: datetime

    model_config = {"from_attributes": True}


class AppSettingOut(BaseModel):
    key: str
    value: str
    description: Optional[str] = None
    updated_at: datetime

    model_config = {"from_attributes": True}


class AppSettingUpdate(BaseModel):
    value: str
