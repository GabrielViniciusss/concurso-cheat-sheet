import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncRadar } from "@/lib/radar/sync";

// Downloading and reading a day of the Diário Oficial takes time.
export const maxDuration = 300;

// Called once a day by Vercel Cron (vercel.json, "0 14 * * *": on Hobby it fires somewhere in 14:00-14:59 UTC = 11h in
// Brasília, safely after the DOU files are out at 10:00), which sends
// "Authorization: Bearer $CRON_SECRET".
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
    const results = await syncRadar(createAdminClient(), new Date());
    return NextResponse.json({ results }, { status: results.every((result) => result.ok) ? 200 : 500 });
  } catch {
    return NextResponse.json({ error: "radar sync failed" }, { status: 500 });
  }
}
