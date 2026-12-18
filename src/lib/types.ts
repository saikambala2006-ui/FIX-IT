// ============================================================
// Core Data Types for FIX IT Platform
// ============================================================

export type UserRole = 'ADMIN' | 'MANAGER' | 'DEVELOPER';

export type ProjectStatus = 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';

export type TicketCategory =
  | 'BUG'
  | 'FEATURE'
  | 'IMPROVEMENT'
  | 'TASK'
  | 'API'
  | 'DATABASE'
  | 'UI/UX';

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type TicketDifficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export type TicketStatus =
  | 'OPEN'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'REJECTED';

export type SubmissionStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
export type ReviewDecision = 'APPROVED' | 'REJECTED';

export const SUPPORTED_TECHNOLOGIES = [
  'HTML',
  'CSS',
  'JavaScript',
  'React',
  'Python',
  'SQL',
] as const;

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  job_title?: string | null;
  technologies: string[];
  is_active: boolean;
  created_at: string;
  last_active_at?: string | null;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  description: string;
  project_type: string;
  technologies: string[];
  requirements?: string;
  source_files?: ProjectSourceFile[];
  github_url?: string | null;
  docs_url?: string | null;
  start_date?: string | null;
  target_date?: string | null;
  status: ProjectStatus;
  manager_id: string;
  manager?: User | null;
  members_count: number;
  tickets_count: number;
  approved_tickets_count: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectSourceFile {
  id: string;
  filename: string;
  content_type?: string | null;
  size: number;
  uploaded_at: string;
}

export interface ProjectMember {
  id: string;
  project_id: string;
  user_id: string;
  role_in_project: string;
  added_at: string;
  user: User;
}

export interface Ticket {
  id: string;
  ticket_key: string;
  title: string;
  project_id: string;
  project_name?: string | null;
  project_code?: string | null;
  category: TicketCategory;
  description: string;
  problem_statement: string;
  expected_behaviour: string;
  actual_behaviour: string;
  reproduction_steps: string;
  technologies: string[];
  priority: TicketPriority;
  difficulty: TicketDifficulty;
  assigned_developer_id?: string | null;
  assigned_developer?: User | null;
  created_by_id: string;
  created_by?: User | null;
  deadline?: string | null;
  status: TicketStatus;
  submissions_count: number;
  created_at: string;
  updated_at: string;
}

export interface PaginatedTickets {
  items: Ticket[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AttachmentMeta {
  filename: string;
  url: string;
  size: number;
  content_type: string;
}

export interface Review {
  id: string;
  submission_id: string;
  ticket_id: string;
  reviewer_id: string;
  reviewer?: User | null;
  decision: ReviewDecision;
  feedback?: string | null;
  reviewed_at: string;
}

export interface Submission {
  id: string;
  ticket_id: string;
  ticket_key?: string | null;
  ticket_title?: string | null;
  project_id?: string | null;
  project_name?: string | null;
  developer_id: string;
  developer?: User | null;
  version: number;
  explanation: string;
  github_repo_url?: string | null;
  github_pr_url?: string | null;
  code_snippets: Record<string, string>;
  attachments: AttachmentMeta[];
  completion_notes?: string | null;
  status: SubmissionStatus;
  submitted_at: string;
  reviews: Review[];
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  related_entity_type?: string | null;
  related_entity_id?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  actor_id?: string | null;
  actor?: User | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details: string;
  created_at: string;
}

export interface AppSetting {
  key: string;
  value: string;
  description?: string | null;
  updated_at: string;
}
