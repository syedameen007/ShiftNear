import { NextRequest, NextResponse } from "next/server";
import { ensureProfileForUser } from "@/lib/supabase/profiles";
import { createRouteClient } from "@/lib/supabase/route";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";

function verificationFailure(request: NextRequest) {
  const url = new URL("/login", request.url);
  url.searchParams.set("error", "email-verification");
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code || !isSupabaseAdminConfigured()) return verificationFailure(request);

  const client = createRouteClient(request);
  if (!client) return verificationFailure(request);

  const { error } = await client.supabase.auth.exchangeCodeForSession(code);
  if (error) return client.finish(verificationFailure(request));

  const {
    data: { user },
    error: userError,
  } = await client.supabase.auth.getUser();
  if (userError || !user) return client.finish(verificationFailure(request));

  try {
    const profile = await ensureProfileForUser(user);
    const redirectTo = profile.onboarding_completed_at ? "/dashboard" : "/onboarding";
    return client.finish(NextResponse.redirect(new URL(redirectTo, request.url)));
  } catch {
    return client.finish(verificationFailure(request));
  }
}
