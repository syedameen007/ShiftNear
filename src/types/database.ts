export type UserRole = "worker" | "employer" | "admin";
export type JobType = "ONE_DAY" | "TEMPORARY" | "WEEKEND" | "PART_TIME" | "FULL_TIME" | "RECURRING" | "URGENT";
export type JobStatus = "DRAFT" | "ACTIVE" | "FILLED" | "PAUSED" | "EXPIRED" | "CANCELLED" | "UNDER_REVIEW";
export type ApplicationStatus = "APPLIED" | "SHORTLISTED" | "SELECTED" | "REJECTED" | "WITHDRAWN";
export type PaymentUnit = "PER_HOUR" | "PER_SHIFT" | "PER_DAY" | "PER_WEEK" | "PER_MONTH" | "NEGOTIABLE";
export type PaymentFrequency = "AFTER_SHIFT" | "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY" | "NEGOTIABLE";
export type ScheduleKind = "SPECIFIC" | "RECURRING" | "FLEXIBLE";
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Profile = {
  id: string;
  phone: string | null;
  role: UserRole;
  full_name: string | null;
  avatar_url: string | null;
  onboarding_completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type WorkerProfile = {
  id: string;
  date_of_birth: string | null;
  bio: string | null;
  skills: string[];
  preferred_localities: string[];
  created_at: string;
  updated_at: string;
};

export type EmployerProfile = { id: string; created_at: string; updated_at: string };

export type Business = {
  id: string;
  owner_id: string;
  name: string;
  category: string;
  address: string;
  locality: string;
  city: string;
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

export type SavedJob = { user_id: string; job_id: string; created_at: string };

export type WorkerApplicationSnapshot = {
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  skills: string[];
  preferred_localities: string[];
};

export type Application = {
  id: string;
  job_id: string;
  status: ApplicationStatus;
  worker_snapshot: WorkerApplicationSnapshot;
  applied_at: string;
  updated_at: string;
  shortlisted_at: string | null;
  selected_at: string | null;
  rejected_at: string | null;
  withdrawn_at: string | null;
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
