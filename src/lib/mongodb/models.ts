import type { Document } from "mongodb";
import type { Application, Business, EmployerProfile, Job, JobCategory, JobRequirements, JobSchedule, Profile, SavedJob, WorkerApplicationSnapshot, WorkerProfile } from "@/types/database";

export type MongoProfile = Profile & { _id: string };
export type MongoWorkerProfile = WorkerProfile & { _id: string };
export type MongoEmployerProfile = EmployerProfile & { _id: string };
export type MongoBusiness = Business & { _id: string };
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
export type MongoJob = Omit<Job, "application_deadline" | "vacancy_expires_at" | "published_at" | "last_confirmed_at" | "capacity_filled_at" | "created_at" | "updated_at"> & {
  _id: string;
  application_deadline: Date;
  vacancy_expires_at: Date;
  published_at: Date | null;
  last_confirmed_at: Date | null;
  capacity_filled_at?: Date | null;
  created_at: Date;
  updated_at: Date;
  location?: { type: "Point"; coordinates: [number, number] };
  schedules: MongoJobSchedule[];
  requirements: MongoJobRequirements;
};

export type MongoSavedJob = Omit<SavedJob, "created_at"> & { _id: string; created_at: Date };
export type MongoApplication = Omit<Application, "applied_at" | "updated_at" | "shortlisted_at" | "selected_at" | "rejected_at" | "withdrawn_at"> & {
  _id: string;
  worker_id: string;
  employer_id: string;
  business_name_snapshot: string;
  worker_snapshot: WorkerApplicationSnapshot;
  applied_at: Date;
  updated_at: Date;
  shortlisted_at: Date | null;
  selected_at: Date | null;
  rejected_at: Date | null;
  withdrawn_at: Date | null;
};
export type MongoAssignment = {
  _id: string;
  id: string;
  job_id: string;
  application_id: string;
  worker_id: string;
  employer_id: string;
  status: "SELECTED" | "WITHDRAWN";
  selected_at: Date;
  withdrawn_at: Date | null;
  created_at: Date;
  updated_at: Date;
};
export type MongoPendingRegistration = { _id: string; role: "worker" | "employer"; created_at: Date; expires_at: Date };

export type DomainCollection = Document;
