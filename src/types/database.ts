export type UserRole = "worker" | "employer" | "admin";
export type JobType = "ONE_DAY" | "TEMPORARY" | "WEEKEND" | "PART_TIME" | "FULL_TIME" | "RECURRING" | "URGENT";
export type JobStatus = "DRAFT" | "ACTIVE" | "FILLED" | "PAUSED" | "EXPIRED" | "CANCELLED" | "UNDER_REVIEW";
export type ApplicationStatus = "APPLIED" | "VIEWED" | "SHORTLISTED" | "SELECTED" | "REJECTED" | "WITHDRAWN" | "CANCELLED";
export type PaymentUnit = "PER_HOUR" | "PER_SHIFT" | "PER_DAY" | "PER_WEEK" | "PER_MONTH" | "NEGOTIABLE";
export type PaymentFrequency = "AFTER_SHIFT" | "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY" | "NEGOTIABLE";
export type ScheduleKind = "SPECIFIC" | "RECURRING" | "FLEXIBLE";
export type VerificationStatus = "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED";
export type AssignmentStatus =
  | "SELECTED"
  | "WITHDRAWN"
  | "OFFERED"
  | "CONFIRMED"
  | "CHECKED_IN"
  | "COMPLETED"
  | "CANCELLED"
  | "NO_SHOW"
  | "DISPUTED";
export type PaymentMethod = "CASH" | "UPI" | "BANK_TRANSFER" | "OTHER";
export type PaymentStatus =
  | "NOT_STARTED"
  | "PENDING"
  | "PAID"
  | "SETTLEMENT_PENDING"
  | "SETTLED"
  | "FAILED"
  | "REFUNDED"
  | "DISPUTED";
export type NotificationType =
  | "MATCHING_JOB"
  | "APPLICATION_SUBMITTED"
  | "APPLICATION_VIEWED"
  | "APPLICATION_SHORTLISTED"
  | "APPLICATION_SELECTED"
  | "APPLICATION_REJECTED"
  | "APPLICATION_WITHDRAWN"
  | "SHIFT_REMINDER"
  | "EMPLOYER_MESSAGE"
  | "WORKER_MESSAGE"
  | "VACANCY_REMINDER"
  | "VACANCY_AUTO_PAUSED"
  | "AVAILABILITY_CONFIRMED"
  | "WORKER_CHECKED_IN"
  | "WORK_COMPLETED"
  | "PAYMENT_UPDATED"
  | "VERIFICATION_UPDATED";
export type ReportTargetType = "JOB" | "USER" | "MESSAGE" | "PAYMENT";
export type ReportStatus = "OPEN" | "IN_REVIEW" | "RESOLVED" | "DISMISSED";
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Profile = {
  id: string;
  phone: string | null;
  role: UserRole;
  full_name: string | null;
  avatar_url: string | null;
  onboarding_completed_at: string | null;
  is_suspended?: boolean;
  suspended_reason?: string | null;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type WorkerReliabilityStats = {
  completed_assignments: number;
  no_shows: number;
  cancellations: number;
  disputes: number;
  average_rating: number | null;
  review_count: number;
  score: number;
};

export type WorkerProfile = {
  id: string;
  date_of_birth: string | null;
  bio: string | null;
  skills: string[];
  preferred_localities: string[];
  preferred_categories?: string[];
  experience_years?: number | null;
  languages?: string[];
  reliability?: WorkerReliabilityStats;
  created_at: string;
  updated_at: string;
};

export type EmployerProfile = {
  id: string;
  created_at: string;
  updated_at: string;
};

export type Business = {
  id: string;
  owner_id: string;
  name: string;
  category: string;
  address: string;
  locality: string;
  city: string;
  description?: string | null;
  safe_meeting_point?: string | null;
  verification_status?: VerificationStatus;
  verification_notes?: string | null;
  verified_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type BusinessVerification = {
  id: string;
  business_id: string;
  owner_id: string;
  status: VerificationStatus;
  registration_type: string;
  registration_number: string | null;
  representative_name: string;
  document_reference: string | null;
  notes: string | null;
  admin_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  submitted_at: string;
  created_at: string;
  updated_at: string;
};

export type JobCategory = {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
};

export type Job = {
  id: string;
  owner_id: string;
  business_id: string;
  business_name_snapshot: string;
  employer_verified_snapshot: boolean;
  category_id: string;
  title: string;
  description: string;
  job_type: JobType;
  status: JobStatus;
  workers_needed: number;
  applications_count?: number;
  workers_selected_count?: number;
  capacity_filled_at?: string | null;
  address: string;
  locality: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  pay_amount: number | null;
  payment_unit: PaymentUnit;
  payment_frequency: PaymentFrequency;
  is_negotiable: boolean;
  has_food: boolean;
  has_accommodation: boolean;
  application_deadline: string;
  vacancy_expires_at: string;
  published_at: string | null;
  last_confirmed_at: string | null;
  reminder_cycle_started_at?: string | null;
  reminder_stage?: number;
  created_at: string;
  updated_at: string;
};

export type JobSchedule = {
  id: string;
  job_id: string;
  kind: ScheduleKind;
  work_date: string | null;
  start_at: string | null;
  end_at: string | null;
  start_time: string | null;
  end_time: string | null;
  ends_next_day: boolean;
  recurrence_start_date: string | null;
  recurrence_until: string | null;
  recurrence_days: number[];
  break_duration_minutes: number;
  timezone: string;
  created_at: string;
};

export type JobRequirements = {
  job_id: string;
  required_skills: string[];
  minimum_experience_years: number | null;
  language_requirements: string[];
  age_minimum: number | null;
  additional_requirements: string | null;
  created_at: string;
  updated_at: string;
};

export type SavedJob = {
  user_id: string;
  job_id: string;
  created_at: string;
};

export type WorkerApplicationSnapshot = {
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  skills: string[];
  preferred_localities: string[];
  reliability_score?: number;
  completed_assignments?: number;
};

export type Application = {
  id: string;
  job_id: string;
  status: ApplicationStatus;
  worker_snapshot: WorkerApplicationSnapshot;
  applied_at: string;
  updated_at: string;
  viewed_at?: string | null;
  shortlisted_at: string | null;
  selected_at: string | null;
  rejected_at: string | null;
  withdrawn_at: string | null;
};

export type WorkerAvailability = {
  id: string;
  worker_id: string;
  kind: "DATE" | "RECURRING";
  date: string | null;
  day_of_week: number | null;
  start_time: string;
  end_time: string;
  is_available: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type Conversation = {
  id: string;
  job_id: string;
  application_id: string | null;
  worker_id: string;
  employer_id: string;
  job_title_snapshot: string;
  business_name_snapshot: string;
  worker_name_snapshot: string;
  last_message_preview: string | null;
  last_message_at: string | null;
  worker_unread_count: number;
  employer_unread_count: number;
  created_at: string;
  updated_at: string;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_role: UserRole;
  body: string;
  attachment_name?: string | null;
  read_by: string[];
  created_at: string;
};

export type Notification = {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  action_url: string | null;
  metadata?: Record<string, unknown>;
  is_read: boolean;
  read_at: string | null;
  dedupe_key?: string | null;
  created_at: string;
};

export type NotificationPreferences = {
  user_id: string;
  job_matches: boolean;
  application_updates: boolean;
  messages: boolean;
  shift_reminders: boolean;
  vacancy_reminders: boolean;
  payments_and_reviews: boolean;
  push_enabled: boolean;
  updated_at: string;
};

export type Assignment = {
  id: string;
  job_id: string;
  application_id: string;
  worker_id: string;
  employer_id: string;
  job_title_snapshot?: string;
  business_name_snapshot?: string;
  worker_name_snapshot?: string;
  locality_snapshot?: string;
  agreed_pay_amount?: number | null;
  payment_unit?: PaymentUnit;
  is_negotiable?: boolean;
  status: AssignmentStatus;
  worker_confirmed_at?: string | null;
  checked_in_at?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
  no_show_at?: string | null;
  selected_at: string;
  withdrawn_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AssignmentEvent = {
  id: string;
  assignment_id: string;
  job_id: string;
  actor_id: string;
  actor_role: UserRole;
  event_type: string;
  from_status: string | null;
  to_status: string;
  note: string | null;
  created_at: string;
};

export type AttendanceRecord = {
  id: string;
  assignment_id: string;
  job_id: string;
  worker_id: string;
  employer_id: string;
  status: "CHECKED_IN" | "COMPLETED" | "NO_SHOW" | "CANCELLED";
  check_in_at: string | null;
  check_out_at: string | null;
  recorded_by: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type PaymentRecord = {
  id: string;
  assignment_id: string;
  job_id: string;
  worker_id: string;
  employer_id: string;
  amount_due: number;
  amount_paid: number;
  payment_method: PaymentMethod;
  status: PaymentStatus;
  reference_note: string | null;
  paid_at: string | null;
  worker_confirmed_at: string | null;
  dispute_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type Review = {
  id: string;
  assignment_id: string;
  job_id: string;
  reviewer_id: string;
  reviewer_role: "worker" | "employer";
  reviewee_id: string;
  punctuality: number;
  communication: number;
  conduct: number;
  completion: number;
  overall: number;
  comment: string | null;
  created_at: string;
};

export type ReportRecord = {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: string;
  details: string | null;
  status: ReportStatus;
  resolution_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PlatformSettings = {
  id: string;
  launch_areas: string[];
  auto_pause_day_1: number;
  auto_pause_day_2: number;
  auto_pause_cutoff_days: number;
  require_verified_to_publish: boolean;
  enable_mediated_payments: boolean;
  updated_by: string | null;
  updated_at: string;
};

export type SearchJobResult = Omit<Job, "owner_id" | "business_id"> & {
  business_name: string;
  employer_verified: boolean;
  category_name: string;
  category_slug: string;
  schedules: Json;
  distance_km: number | null;
  total_count: number;
};
