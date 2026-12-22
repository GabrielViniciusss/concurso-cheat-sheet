import { z } from "zod";

// Sharing a material with another account (spec §4.4, stage 8). Pure: tested in share-model.test.ts.

/** Limits against using "share" to find out which e-mails have an account (see docs/features/materials/sharing.md). */
export const SHARE_LIMITS = { perMaterial: 50, perHour: 20 } as const;

/** Every outcome of "share by e-mail" that is not an error shows this, so the form never tells whether an account exists. */
export const SHARE_NEUTRAL_MESSAGE = "Se existir uma conta com esse e-mail, ela passa a ver o material e recebe um aviso.";

export const shareSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, { error: "E-mail longo demais." })
    .pipe(z.email({ error: "Informe um e-mail válido." })),
});

/** The first folder of an object in the materials bucket: the id of the account that owns the file. */
export function ownerFolderOf(path: string): string | null {
  const [folder, ...rest] = path.split("/");
  return folder && rest.length > 0 && !rest.includes("..") ? folder : null;
}

/** The account whose e-mail is exactly this one, among users returned by a (substring) search. */
export function exactEmailMatch(users: { id: string; email?: string | null }[], email: string): string | null {
  const wanted = email.trim().toLowerCase();
  return users.find((user) => (user.email ?? "").toLowerCase() === wanted)?.id ?? null;
}

/** Title of the recipient's own copy. */
export function copyTitle(title: string) {
  return `${title} (cópia)`.slice(0, 200);
}
