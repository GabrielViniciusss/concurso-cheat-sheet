"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { insertAfterSection, onlyAdds } from "@/lib/materials/append-only";
import { linkGlobalMaterial } from "@/lib/materials/global";
import { createAdminClient } from "@/lib/supabase/admin";

// Adds a global material to the person's library (a link row; no copy of the text).
export async function addGlobalToLibrary(globalId: string): Promise<void> {
  await requireUser();
  if (!isUuid(globalId)) redirect("/materiais/comum");
  const id = await linkGlobalMaterial(globalId, null, []);
  revalidatePath("/materiais");
  redirect(`/materiais/${id}`);
}

// The admin approves or rejects an addition to a global material (decision 0009). Approving appends the text
// after the chosen section, checked append-only like every AI addition.
export async function decideGlobalRequest(requestId: string, approve: boolean): Promise<void> {
  const user = await requireUser();
  if (!user.isAdmin || !isUuid(requestId)) return;
  const admin = createAdminClient();
  const { data: request } = await admin
    .from("global_material_requests")
    .select("id, global_material_id, after_section, text, status")
    .eq("id", requestId)
    .maybeSingle();
  if (!request || request.status !== "pending") return;
  if (approve) {
    const { data: global } = await admin.from("global_materials").select("id, content, version").eq("id", request.global_material_id).single();
    if (!global) return;
    const after = insertAfterSection(global.content, request.after_section, request.text);
    if (!onlyAdds(global.content, after)) return;
    const saved = await admin
      .from("global_materials")
      .update({ content: after, version: global.version + 1 })
      .eq("id", global.id)
      .eq("version", global.version);
    if (saved.error) return;
  }
  await admin
    .from("global_material_requests")
    .update({ status: approve ? "approved" : "rejected", decided_at: new Date().toISOString() })
    .eq("id", request.id);
  revalidatePath(`/materiais/comum/${request.global_material_id}`);
  revalidatePath("/materiais/comum");
}
