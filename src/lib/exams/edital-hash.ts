import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

// edital_sha256 is written only here, with the service role (users lost the grant: migration 20261228150000).
// The hash always comes from the bytes of a PDF in the caller's own folder, never from the request.

export const sha256Hex = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** SHA-256 of an edital PDF in the caller's own folder; null if the path is someone else's or the file is gone. */
export async function hashOwnEdital(userId: string, path: string): Promise<string | null> {
  if (!path.startsWith(`${userId}/`)) return null;
  const file = await createAdminClient().storage.from("editais").download(path);
  if (file.error || !file.data) return null;
  return sha256Hex(new Uint8Array(await file.data.arrayBuffer()));
}

/** Stores a hash the server computed on a concurso or on a draft retificação. */
export async function writeEditalHash(table: "exams" | "exam_edital_versions", id: string, sha: string | null) {
  const { error } = await createAdminClient().from(table).update({ edital_sha256: sha }).eq("id", id);
  if (error) console.error("writeEditalHash", table, error);
  return !error;
}

/** Hashes the caller's PDF and stores it on the concurso (after creating it or swapping its edital). */
export async function hashEditalOf(userId: string, examId: string, path: string) {
  const sha = await hashOwnEdital(userId, path);
  if (sha) await writeEditalHash("exams", examId, sha);
  return sha;
}
