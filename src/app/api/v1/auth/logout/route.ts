import { NextRequest, NextResponse } from "next/server";
import { createRouteClient } from "@/lib/supabase/route";

export async function POST(request: NextRequest) {
  const client = createRouteClient(request);
  if (!client) return NextResponse.json({ ok: true });
  await client.supabase.auth.signOut();
  return client.finish(NextResponse.json({ ok: true }));
}
