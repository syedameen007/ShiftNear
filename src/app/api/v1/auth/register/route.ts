import { NextRequest, NextResponse } from "next/server";
import { requestEmailVerificationSchema } from "@/lib/validations/auth";
import { createRouteClient } from "@/lib/supabase/route";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getEmailAuthRedirectUrl } from "@/lib/supabase/redirect-url";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase must be configured before registration." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = requestEmailVerificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details." }, { status: 400 });
  }

  const client = createRouteClient(request);
  if (!client) return NextResponse.json({ error: "Sign-in is not configured yet." }, { status: 503 });

  const { error } = await client.supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: getEmailAuthRedirectUrl(request.nextUrl.origin, process.env.NEXT_PUBLIC_APP_URL),
      data: { account_type: parsed.data.role },
    },
  });

  if (error) {
    return NextResponse.json(
      { error: "We could not send a verification email. Check the address and Supabase email delivery settings." },
      { status: 400 },
    );
  }

  return client.finish(NextResponse.json({ ok: true }));
}
