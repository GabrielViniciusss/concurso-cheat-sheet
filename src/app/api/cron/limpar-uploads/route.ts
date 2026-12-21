import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { removeOrphanUploads } from "@/lib/storage-cleanup";

// Called once a day by Vercel Cron (vercel.json), which sends "Authorization: Bearer $CRON_SECRET".
function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const result = await removeOrphanUploads(createAdminClient());
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "cleanup failed" }, { status: 500 });
  }
}
