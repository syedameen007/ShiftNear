import type { Document } from "mongodb";
import type {
  Application,
  AssignmentStatus,
  Business,
  BusinessVerification,
  EmployerProfile,
  Job,
  JobCategory,
  JobRequirements,
  JobSchedule,
  NotificationPreferences,
  NotificationType,
  PaymentMethod,
  PaymentStatus,
  PaymentUnit,
  PlatformSettings,
  Profile,
  ReportStatus,
  ReportTargetType,
  SavedJob,
  UserRole,
  WorkerApplicationSnapshot,
  WorkerProfile,
} from "@/types/database";

export type MongoProfile = Profile & { _id: string };
export type MongoWorkerProfile = WorkerProfile & { _id: string };
export type MongoEmployerProfile = EmployerProfile & { _id: string };
export type MongoBusiness = Business & { _id: string };
export type MongoBusinessVerification = Omit<BusinessVerification, "submitted_at" | "reviewed_at" | "created_at" | "updated_at"> & {
  _id: string;
  submitted_at: Date;
  reviewed_at: Date | null;
  created_at: Date;
  updated_at: Date;
};
export type MongoJobCategory = JobCategory & { _id: string };

export type MongoJobSchedule = Omit<JobSchedule, "start_at" | "end_at" | "created_at"> & {
  start_at: Date | null;
  end_at: Date | null;
  created_at: Date;
};

export type MongoJobRequirements = Omit<JobRequirements, "created_at" | "updated_at"> & {
  created_at: Date;
  updated_at: Date;
};

export type MongoJob = Omit<
  Job,
  | "application_deadline"
  | "vacancy_expires_at"
  | "published_at"
  | "last_confirmed_at"
  | "reminder_cycle_started_at"
  | "capacity_filled_at"
  | "created_at"
  | "updated_at"
> & {
  _id: string;
  application_deadline: Date;
  vacancy_expires_at: Date;
  published_at: Date | null;
  last_confirmed_at: Date | null;
  reminder_cycle_started_at?: Date | null;
  reminder_stage?: number;
  capacity_filled_at?: Date | null;
  created_at: Date;
  updated_at: Date;
  location?: { type: "Point"; coordinates: [number, number] };
  schedules: MongoJobSchedule[];
  requirements: MongoJobRequirements;
};

export type MongoSavedJob = Omit<SavedJob, "created_at"> & { _id: string; created_at: Date };

export type MongoApplication = Omit<
  Application,
  "applied_at" | "updated_at" | "viewed_at" | "shortlisted_at" | "selected_at" | "rejected_at" | "withdrawn_at"
> & {
  _id: string;
  worker_id: string;
  employer_id: string;
  business_name_snapshot: string;
  worker_snapshot: WorkerApplicationSnapshot;
  applied_at: Date;
  updated_at: Date;
  viewed_at?: Date | null;
  shortlisted_at: Date | null;
  selected_at: Date | null;
  rejected_at: Date | null;
  withdrawn_at: Date | null;
};

export type MongoApplicationEvent = {
  _id: string;
  id: string;
  application_id: string;
  job_id: string;
  actor_id: string;
  actor_role: UserRole;
  from_status: string | null;
  to_status: string;
  note: string | null;
  created_at: Date;
};

export type MongoAssignment = {
  _id: string;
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
  worker_confirmed_at?: Date | null;
  checked_in_at?: Date | null;
  completed_at?: Date | null;
  cancelled_at?: Date | null;
  no_show_at?: Date | null;
  selected_at: Date;
  withdrawn_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type MongoAssignmentEvent = {
  _id: string;
  id: string;
  assignment_id: string;
  job_id: string;
  actor_id: string;
  actor_role: UserRole;
  event_type: string;
  from_status: string | null;
  to_status: string;
  note: string | null;
  created_at: Date;
};

export type MongoAttendanceRecord = {
  _id: string;
  id: string;
  assignment_id: string;
  job_id: string;
  worker_id: string;
  employer_id: string;
  status: "CHECKED_IN" | "COMPLETED" | "NO_SHOW" | "CANCELLED";
  check_in_at: Date | null;
  check_out_at: Date | null;
  recorded_by: string;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
};

export type MongoWorkerAvailability = {
  _id: string;
  id: string;
  worker_id: string;
  kind: "DATE" | "RECURRING";
  date: string | null;
  day_of_week: number | null;
  start_time: string;
  end_time: string;
  is_available: boolean;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
};

export type MongoConversation = {
  _id: string;
  id: string;
  job_id: string;
  application_id: string | null;
  worker_id: string;
  employer_id: string;
  job_title_snapshot: string;
  business_name_snapshot: string;
  worker_name_snapshot: string;
  last_message_preview: string | null;
  last_message_at: Date | null;
  worker_unread_count: number;
  employer_unread_count: number;
  created_at: Date;
  updated_at: Date;
};

export type MongoMessage = {
  _id: string;
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_role: UserRole;
  body: string;
  attachment_name?: string | null;
  read_by: string[];
  created_at: Date;
};

export type MongoNotification = {
  _id: string;
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  action_url: string | null;
  metadata?: Record<string, unknown>;
  is_read: boolean;
  read_at: Date | null;
  dedupe_key?: string | null;
  created_at: Date;
};

export type MongoNotificationPreferences = Omit<NotificationPreferences, "updated_at"> & {
  _id: string;
  updated_at: Date;
};

export type MongoReminderLog = {
  _id: string;
  id: string;
  job_id: string;
  employer_id: string;
  reminder_type: "DAY_3" | "DAY_6" | "AUTO_PAUSE" | "EXPIRED";
  cycle_key: string;
  status: "SENT" | "PAUSED" | "EXPIRED" | "FAILED";
  error_message: string | null;
  created_at: Date;
};

export type MongoPayment = {
  _id: string;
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
  paid_at: Date | null;
  worker_confirmed_at: Date | null;
  dispute_reason: string | null;
  created_at: Date;
  updated_at: Date;
};

export type MongoPaymentEvent = {
  _id: string;
  id: string;
  payment_id: string;
  assignment_id: string;
  actor_id: string;
  actor_role: UserRole | "system";
  event_type: string;
  from_status: PaymentStatus | null;
  to_status: PaymentStatus;
  note: string | null;
  created_at: Date;
};

export type MongoReview = {
  _id: string;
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
  created_at: Date;
};

export type MongoReport = {
  _id: string;
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: string;
  details: string | null;
  status: ReportStatus;
  resolution_notes: string | null;
  resolved_by: string | null;
  resolved_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type MongoBlockedUser = {
  _id: string;
  id: string;
  blocker_id: string;
  blocked_id: string;
  reason: string | null;
  created_at: Date;
};

export type MongoAdminAction = {
  _id: string;
  id: string;
  admin_id: string;
  action_type: string;
  target_type: string;
  target_id: string;
  notes: string | null;
  metadata?: Record<string, unknown>;
  created_at: Date;
};

export type MongoAuditLog = {
  _id: string;
  id: string;
  actor_id: string;
  actor_role: UserRole | "system";
  action: string;
  resource_type: string;
  resource_id: string;
  details?: Record<string, unknown>;
  created_at: Date;
};

export type MongoPlatformSettings = Omit<PlatformSettings, "updated_at"> & {
  _id: string;
  updated_at: Date;
};

export type MongoPendingRegistration = {
  _id: string;
  role: "worker" | "employer";
  created_at: Date;
  expires_at: Date;
};

export type DomainCollection = Document;
