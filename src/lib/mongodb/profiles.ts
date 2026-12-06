import type { User } from "@supabase/supabase-js";
import { getMongoDatabase, withoutMongoId } from "@/lib/mongodb/client";
import type { MongoEmployerProfile, MongoProfile, MongoWorkerProfile } from "@/lib/mongodb/models";
import type { Profile, UserRole } from "@/types/database";

function initialRole(user: User): UserRole {
  return user.user_metadata?.account_type === "employer" ? "employer" : "worker";
}

export async function ensureProfileForUser(user: User): Promise<Profile> {
  const db = await getMongoDatabase();
  const now = new Date().toISOString();
  const role = initialRole(user);
  const profileCollection = db.collection<MongoProfile>("profiles");
  await profileCollection.updateOne({ _id: user.id }, {
    $setOnInsert: {
      _id: user.id,
      id: user.id,
      phone: user.phone ?? null,
      role,
      full_name: null,
      avatar_url: null,
      onboarding_completed_at: null,
      created_at: now,
      updated_at: now,
    },
  }, { upsert: true });
  const profile = await profileCollection.findOne({ _id: user.id });
  if (!profile) throw new Error("The account profile could not be created.");

  if (profile.role === "worker") {
    await db.collection<MongoWorkerProfile>("worker_profiles").updateOne({ _id: user.id }, {
      $setOnInsert: { _id: user.id, id: user.id, date_of_birth: null, bio: null, skills: [], preferred_localities: [], created_at: now, updated_at: now },
    }, { upsert: true });
  } else if (profile.role === "employer") {
    await db.collection<MongoEmployerProfile>("employer_profiles").updateOne({ _id: user.id }, {
      $setOnInsert: { _id: user.id, id: user.id, created_at: now, updated_at: now },
    }, { upsert: true });
  }
  return withoutMongoId(profile) as Profile;
}

export async function getMongoProfile(userId: string): Promise<Profile | null> {
  const db = await getMongoDatabase();
  const profile = await db.collection<MongoProfile>("profiles").findOne({ _id: userId });
  return profile ? withoutMongoId(profile) as Profile : null;
}
