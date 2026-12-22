import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { runDailyNotices } from "@/lib/notifications/cron";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

// Called once a day by Vercel Cron (vercel.json, "0 15 * * *": an hour after the Radar sync, so the day's new items
// are in; the Radar window in radarMatchWindow ends at 15:00 UTC), which sends "Authorization: Bearer $CRON_SECRET".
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
    const result = await runDailyNotices(createAdminClient(), new Date());
    return NextResponse.json(result, { status: result.errors.length === 0 ? 200 : 500 });
  } catch {
    return NextResponse.json({ error: "notices failed" }, { status: 500 });
  }
}
