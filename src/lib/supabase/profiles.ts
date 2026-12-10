import type { User } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Profile, UserRole } from "@/types/database";

function initialRole(user: User): UserRole {
  return user.user_metadata?.account_type === "employer" ? "employer" : "worker";
}

export async function ensureProfileForUser(user: User): Promise<Profile> {
  const admin = createAdminClient();
  const role = initialRole(user);

  const { data: existing, error: fetchError } = await admin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (fetchError) throw fetchError;

  let profile = existing as Profile | null;
  if (!profile) {
    const { data: inserted, error: insertError } = await admin
      .from("profiles")
      .upsert(
        {
          id: user.id,
          phone: user.phone ?? null,
          role,
        },
        { onConflict: "id", ignoreDuplicates: true },
      )
      .select("*")
      .single();

    if (insertError) throw insertError;
    profile = inserted as Profile;
  }

  if (profile.role === "worker") {
    await admin
      .from("worker_profiles")
      .upsert({ id: user.id }, { onConflict: "id", ignoreDuplicates: true });
  } else if (profile.role === "employer") {
    await admin
      .from("employer_profiles")
      .upsert({ id: user.id }, { onConflict: "id", ignoreDuplicates: true });
  }

  return profile;
}

export async function getSupabaseProfile(userId: string): Promise<Profile | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return (data as Profile | null) ?? null;
}
