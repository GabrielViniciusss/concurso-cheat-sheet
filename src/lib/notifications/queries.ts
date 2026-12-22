import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isNotificationKind, type NotificationKind } from "./daily";

export const NOTICES_PAGE_SIZE = 30;

export type Notice = {
  id: string;
  kind: NotificationKind | null;
  title: string;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

/** Unread notices of the signed-in person (RLS: only their own). Cached per request: the bell renders twice. */
export const unreadNoticeCount = cache(async (): Promise<number> => {
  const supabase = await createClient();
  const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  if (error) return 0;
  return count ?? 0;
});

export async function listNotices(onlyUnread: boolean, page: number): Promise<{ notices: Notice[]; total: number }> {
  const supabase = await createClient();
  let query = supabase.from("notifications").select("id, kind, title, body, href, read_at, created_at", { count: "exact" });
  if (onlyUnread) query = query.is("read_at", null);
  const from = (page - 1) * NOTICES_PAGE_SIZE;
  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + NOTICES_PAGE_SIZE - 1);
  if (error) throw error;
  return {
    total: count ?? data.length,
    notices: data.map((row) => ({
      id: row.id,
      kind: isNotificationKind(row.kind) ? row.kind : null,
      title: row.title,
      body: row.body,
      href: row.href,
      readAt: row.read_at,
      createdAt: row.created_at,
    })),
  };
}
