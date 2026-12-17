from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

OUTPUT_PATH = r"c:\Users\saika\Downloads\job sim\jobsim\FIX_IT_Project_Overview.pdf"

doc = SimpleDocTemplate(
    OUTPUT_PATH,
    pagesize=LETTER,
    rightMargin=0.75 * inch,
    leftMargin=0.75 * inch,
    topMargin=0.75 * inch,
    bottomMargin=0.75 * inch,
)

styles = getSampleStyleSheet()
title_style = ParagraphStyle(
    "FixItTitle",
    parent=styles["Title"],
    fontSize=22,
    spaceAfter=6,
    textColor=colors.HexColor("#111111"),
)
subtitle_style = ParagraphStyle(
    "FixItSubtitle",
    parent=styles["Normal"],
    fontSize=11,
    textColor=colors.HexColor("#555555"),
    spaceAfter=18,
)
h2_style = ParagraphStyle(
    "FixItH2",
    parent=styles["Heading2"],
    fontSize=14,
    spaceBefore=14,
    spaceAfter=6,
    textColor=colors.HexColor("#111111"),
)
body_style = ParagraphStyle(
    "FixItBody",
    parent=styles["Normal"],
    fontSize=10,
    leading=14,
    spaceAfter=6,
    textColor=colors.HexColor("#222222"),
)

story = []

story.append(Paragraph("FIX IT — Project Architecture &amp; Feature Overview", title_style))
story.append(Paragraph("Software Development &amp; Project Management Platform", subtitle_style))

story.append(Paragraph("1. Executive Overview", h2_style))
story.append(Paragraph(
    "FIX IT is an internal software development and project management platform transformed from the existing JobSim UI. "
    "It models the end-to-end engineering workflow of a software company: administrators manage the company and user accounts, "
    "managers create software projects and assign bug/feature tickets, developers investigate problems and submit versioned solutions, "
    "and managers review, approve, or reject submissions with actionable feedback.",
    body_style,
))

story.append(Paragraph("2. Technologies Used", h2_style))
tech_data = [
    ["Layer", "Technologies"],
    ["Frontend Framework", "Next.js 16.4.3 (App Router), React 19.3.0, TypeScript 5"],
    ["Styling & UI", "Tailwind CSS v4, shadcn/ui (@base-ui/react), Lucide Icons, Inter & JetBrains Mono"],
    ["State Management", "Zustand 5.0.16 with persisted auth state and REST API client"],
    ["Built-in Local API & DB", "Next.js Route Handlers (/api/v1/*), Node.js 24 built-in node:sqlite, scrypt, HS256 JWT"],
    ["Python Backend (backend/)", "FastAPI, Uvicorn, SQLAlchemy 2.x, Alembic, Pydantic v2, bcrypt, PyJWT, PostgreSQL (psycopg2)"],
    ["Supported Project Stacks", "HTML, CSS, JavaScript, React, Python, SQL"],
]
tech_table = Table(tech_data, colWidths=[1.9 * inch, 4.9 * inch])
tech_table.setStyle(TableStyle([
    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111111")),
    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
    ("FONTSIZE", (0, 0), (-1, -1), 9),
    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CCCCCC")),
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("PADDING", (0, 0), (-1, -1), 6),
]))
story.append(tech_table)
story.append(Spacer(1, 10))

story.append(Paragraph("3. Application User Roles", h2_style))
roles = [
    "<b>ADMIN:</b> Company-wide access. Creates and activates/deactivates Manager and Developer accounts, views all projects and tickets, monitors company-wide analytics, inspects audit activity logs, and manages application settings.",
    "<b>MANAGER:</b> Creates and edits software projects, manages project members, creates and assigns tickets (BUG, FEATURE, IMPROVEMENT, TASK, API, DATABASE, UI/UX), reviews developer submissions, and approves or rejects work with feedback.",
    "<b>DEVELOPER:</b> Views assigned projects and tickets, inspects problem statements, expected vs. actual behaviour, and reproduction steps, starts work (IN_PROGRESS), submits versioned solutions, and resubmits after manager feedback.",
]
for r in roles:
    story.append(Paragraph(f"• {r}", body_style))

story.append(Paragraph("4. Core Features &amp; Modules", h2_style))
features = [
    "<b>Project Management (/projects, /projects/[id]):</b> Multi-project support with statuses (PLANNING, ACTIVE, ON_HOLD, COMPLETED, ARCHIVED), tech stack tags, repository &amp; documentation links, member management, and ticket completion stats.",
    "<b>Ticket Management (/tasks):</b> Full ticket lifecycle (OPEN -> ASSIGNED -> IN_PROGRESS -> IN_REVIEW -> APPROVED, with REJECTED returning to IN_PROGRESS). Includes search, pagination, and filters for project, developer, status, priority, category, technology, and overdue deadlines.",
    "<b>Developer Workspace (/workspace):</b> Detailed ticket brief, Start Working action, solution submission form (explanation, GitHub repo/PR URLs, code snippets, validated file attachments up to 5 MB, completion notes), and immutable submission version history.",
    "<b>Manager Review System (/submissions):</b> Dedicated review queue where managers approve completed work or reject with mandatory feedback. Developers are strictly blocked from reviewing their own submissions.",
    "<b>Internal Notifications (/notifications):</b> Real-time unread count in header and notifications page for ticket assignments, submissions, approvals, rejections, overdue alerts, and project membership.",
    "<b>Analytics, Audit Logs &amp; Settings (/reports, /activity-logs, /settings):</b> Real database-backed metrics for project progress, ticket distribution, developer workload, full audit trail, and company settings.",
]
for f in features:
    story.append(Paragraph(f"• {f}", body_style))

story.append(Paragraph("5. Database Architecture (9 Normalized Tables)", h2_style))
story.append(Paragraph(
    "The relational schema enforces primary keys, foreign keys, unique constraints, indexes, and timestamps across: "
    "<b>users</b>, <b>projects</b>, <b>project_members</b>, <b>tickets</b>, <b>submissions</b>, <b>reviews</b>, "
    "<b>notifications</b>, <b>activity_logs</b>, and <b>app_settings</b>.",
    body_style,
))

story.append(Paragraph("6. Security &amp; Verification", h2_style))
story.append(Paragraph(
    "Implemented password hashing (scrypt / bcrypt), HS256 JWT authentication, backend role-based authorization on every endpoint, "
    "cross-project access checks, self-approval prevention, and file upload extension/size validation (blocking executables). "
    "Verified with TypeScript type checking, Next.js production build (37 routes), and a 19-step end-to-end workflow and security test suite.",
    body_style,
))

doc.build(story)
print("PDF generated successfully at:", OUTPUT_PATH)
