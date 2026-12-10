import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { ensureProfileForUser } from "@/lib/supabase/profiles";
import type { Profile } from "@/types/database";

export async function getAuthenticatedProfile(): Promise<{
  user: User;
  profile: Profile;
} | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return null;
  try {
    const profile = await ensureProfileForUser(user);
    return { user, profile };
  } catch {
    return null;
  }
}

export async function requireAuthenticatedProfile() {
  const result = await getAuthenticatedProfile();
  if (!result) redirect("/login");
  return result;
}
