import { MongoClient, type Db } from "mongodb";
import { seedJobCategories } from "@/lib/mongodb/seed";

declare global {
  var shiftnearMongoClientPromise: Promise<MongoClient> | undefined;
  var shiftnearMongoDbPromise: Promise<Db> | undefined;
}

export class MongoConfigurationError extends Error {
  constructor() {
    super("MongoDB Atlas is not configured.");
    this.name = "MongoConfigurationError";
  }
}

export function isMongoConfigured() {
  return Boolean(process.env.MONGODB_URI);
}

export async function getMongoClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new MongoConfigurationError();
  if (!globalThis.shiftnearMongoClientPromise) {
    const client = new MongoClient(uri, {
      appName: "ShiftNear",
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    globalThis.shiftnearMongoClientPromise = client.connect().catch((error: unknown) => {
      globalThis.shiftnearMongoClientPromise = undefined;
      throw error;
    });
  }
  return globalThis.shiftnearMongoClientPromise;
}

export async function getMongoDatabase(): Promise<Db> {
  if (!globalThis.shiftnearMongoDbPromise) {
    globalThis.shiftnearMongoDbPromise = getMongoClient()
      .then(async (client) => {
        const db = client.db(process.env.MONGODB_DB_NAME || "shiftnear");
        await Promise.all([
          db.collection("profiles").createIndex({ phone: 1 }, { sparse: true }),
          db.collection("profiles").createIndex({ role: 1, created_at: -1 }),
          db.collection("worker_profiles").createIndex({ preferred_localities: 1 }),
          db.collection("employer_profiles").createIndex({ created_at: -1 }),
          db.collection("businesses").createIndex({ owner_id: 1 }, { unique: true }),
          db.collection("businesses").createIndex({ verification_status: 1, updated_at: -1 }),
          db.collection("business_verifications").createIndex({ business_id: 1, created_at: -1 }),
          db.collection("business_verifications").createIndex({ status: 1, submitted_at: -1 }),
          db.collection("job_categories").createIndex({ slug: 1 }, { unique: true }),
          db.collection("job_categories").createIndex({ is_active: 1, display_order: 1 }),
          db.collection("jobs").createIndex({ owner_id: 1, created_at: -1 }),
          db.collection("jobs").createIndex({ status: 1, application_deadline: 1, vacancy_expires_at: 1, published_at: -1 }),
          db.collection("jobs").createIndex({ category_id: 1, job_type: 1, status: 1 }),
          db.collection("jobs").createIndex({ locality: 1, status: 1 }),
          db.collection("jobs").createIndex({ location: "2dsphere" }),
          db.collection("saved_jobs").createIndex({ user_id: 1, job_id: 1 }, { unique: true }),
          db.collection("saved_jobs").createIndex({ user_id: 1, created_at: -1 }),
          db.collection("applications").createIndex({ job_id: 1, worker_id: 1 }, { unique: true }),
          db.collection("applications").createIndex({ worker_id: 1, applied_at: -1 }),
          db.collection("applications").createIndex({ job_id: 1, status: 1, applied_at: 1 }),
          db.collection("application_events").createIndex({ application_id: 1, created_at: 1 }),
          db.collection("assignments").createIndex({ application_id: 1 }, { unique: true }),
          db.collection("assignments").createIndex({ job_id: 1, worker_id: 1 }, { unique: true }),
          db.collection("assignments").createIndex({ worker_id: 1, selected_at: -1 }),
          db.collection("assignments").createIndex({ employer_id: 1, status: 1, selected_at: -1 }),
          db.collection("assignment_events").createIndex({ assignment_id: 1, created_at: 1 }),
          db.collection("attendance_records").createIndex({ assignment_id: 1 }, { unique: true }),
          db.collection("worker_availability").createIndex({ worker_id: 1, kind: 1, date: 1 }),
          db.collection("conversations").createIndex({ job_id: 1, worker_id: 1, employer_id: 1 }, { unique: true }),
          db.collection("conversations").createIndex({ worker_id: 1, updated_at: -1 }),
          db.collection("conversations").createIndex({ employer_id: 1, updated_at: -1 }),
          db.collection("messages").createIndex({ conversation_id: 1, created_at: 1 }),
          db.collection("notifications").createIndex({ user_id: 1, created_at: -1 }),
          db.collection("notifications").createIndex({ user_id: 1, dedupe_key: 1 }, { unique: true, sparse: true }),
          db.collection("reminder_logs").createIndex({ job_id: 1, reminder_type: 1, cycle_key: 1 }, { unique: true }),
          db.collection("payments").createIndex({ assignment_id: 1 }, { unique: true }),
          db.collection("payments").createIndex({ worker_id: 1, created_at: -1 }),
          db.collection("payments").createIndex({ employer_id: 1, created_at: -1 }),
          db.collection("payment_events").createIndex({ payment_id: 1, created_at: 1 }),
          db.collection("reviews").createIndex({ assignment_id: 1, reviewer_id: 1 }, { unique: true }),
          db.collection("reviews").createIndex({ reviewee_id: 1, created_at: -1 }),
          db.collection("reports").createIndex({ status: 1, created_at: -1 }),
          db.collection("blocked_users").createIndex({ blocker_id: 1, blocked_id: 1 }, { unique: true }),
          db.collection("admin_actions").createIndex({ created_at: -1 }),
          db.collection("audit_logs").createIndex({ created_at: -1 }),
          db.collection("pending_registrations").createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
        ]);
        await seedJobCategories(db);
        return db;
      })
      .catch((error: unknown) => {
        globalThis.shiftnearMongoDbPromise = undefined;
        throw error;
      });
  }
  return globalThis.shiftnearMongoDbPromise;
}

export function serializeMongo<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function withoutMongoId<T extends { _id: unknown }>(value: T): Omit<T, "_id"> {
  const copy: Record<string, unknown> = { ...value };
  delete copy._id;
  return serializeMongo(copy) as Omit<T, "_id">;
}
