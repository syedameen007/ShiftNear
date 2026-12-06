import { NextRequest, NextResponse } from "next/server";
import { verifyOtpSchema } from "@/lib/validations/auth";
import { createRouteClient } from "@/lib/supabase/route";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isMongoConfigured } from "@/lib/mongodb/client";
import { ensureProfileForUser } from "@/lib/mongodb/profiles";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured() || !isMongoConfigured()) {
    return NextResponse.json({ error: "Phone sign-in and MongoDB Atlas must be configured before registration." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = verifyOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details." }, { status: 400 });
  }

  const client = createRouteClient(request);
  if (!client) return NextResponse.json({ error: "Sign-in is not configured yet." }, { status: 503 });

  const { error } = await client.supabase.auth.verifyOtp({
    phone: parsed.data.phone,
    token: parsed.data.token,
    type: "sms",
  });
  if (error) {
    return NextResponse.json({ error: "That code is invalid or expired. Try again." }, { status: 400 });
  }

  const { data: { user }, error: userError } = await client.supabase.auth.getUser();
  if (userError || !user) {
    return NextResponse.json({ error: "We could not confirm your sign-in. Please try again." }, { status: 401 });
  }

  let profile;
  try { profile = await ensureProfileForUser(user); }
  catch { return NextResponse.json({ error: "MongoDB Atlas could not save your account. Please try signing in again shortly." }, { status: 503 }); }

  return client.finish(
    NextResponse.json({ ok: true, redirectTo: profile.onboarding_completed_at ? "/dashboard" : "/onboarding" }),
  );
}
