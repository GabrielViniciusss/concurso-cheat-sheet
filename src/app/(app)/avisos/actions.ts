"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/auth/routes";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { createClient } from "@/lib/supabase/server";

// The bell in the app shell shows the unread count: refresh the layout, not only this page.
function refreshCount() {
  revalidatePath("/", "layout");
}

/** Opening a notice marks it read and goes to its link. */
export async function openNotice(id: string): Promise<void> {
  const user = await requireUser();
  if (!isUuid(id)) redirect("/avisos");
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("href, read_at").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!data) redirect("/avisos");
  if (!data.read_at) await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
  refreshCount();
  if (data.href) redirect(safeNextPath(data.href, "/avisos"));
}

export async function markAllNoticesRead(): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  refreshCount();
}

export async function deleteNotice(id: string): Promise<void> {
  const user = await requireUser();
  if (!isUuid(id)) return;
  const supabase = await createClient();
  await supabase.from("notifications").delete().eq("id", id).eq("user_id", user.id);
  refreshCount();
}
