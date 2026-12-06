import { NextResponse } from "next/server";
import { getMongoDatabase, isMongoConfigured, withoutMongoId } from "@/lib/mongodb/client";
import type { MongoJobCategory } from "@/lib/mongodb/models";

export async function GET() {
  if (!isMongoConfigured()) return NextResponse.json({ error: "MongoDB Atlas is not configured." }, { status: 503 });
  try {
    const db = await getMongoDatabase();
    const categories = await db.collection<MongoJobCategory>("job_categories").find({ is_active: true }).sort({ display_order: 1 }).toArray();
    return NextResponse.json({ categories: categories.map((category) => withoutMongoId(category)) });
  } catch {
    return NextResponse.json({ error: "MongoDB Atlas is unavailable. Categories could not be loaded." }, { status: 503 });
  }
}
