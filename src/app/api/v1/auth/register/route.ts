import { NextRequest, NextResponse } from "next/server";
import { requestOtpSchema } from "@/lib/validations/auth";
import { createRouteClient } from "@/lib/supabase/route";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getMongoDatabase, isMongoConfigured } from "@/lib/mongodb/client";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured() || !isMongoConfigured()) {
    return NextResponse.json({ error: "Phone sign-in and MongoDB Atlas must be configured before registration." }, { status: 503 });
  }
  try { await getMongoDatabase(); } catch { return NextResponse.json({ error: "MongoDB Atlas is unreachable. Check its network access and database user." }, { status: 503 }); }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = requestOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details." }, { status: 400 });
  }

  const client = createRouteClient(request);
  if (!client) return NextResponse.json({ error: "Sign-in is not configured yet." }, { status: 503 });

  const { error } = await client.supabase.auth.signInWithOtp({
    phone: parsed.data.phone,
    options: {
      shouldCreateUser: true,
      data: { account_type: parsed.data.role },
    },
  });

  if (error) {
    return NextResponse.json(
      { error: "We could not send a code. Check the number and try again shortly." },
      { status: 400 },
    );
  }

  return client.finish(NextResponse.json({ ok: true }));
}
