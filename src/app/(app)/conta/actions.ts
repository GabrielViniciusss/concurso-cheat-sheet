"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient as createStatelessClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { supabasePublicEnv } from "@/lib/env";
import { requireUser } from "@/lib/auth/session";
import { authErrorMessage, GENERIC_ERROR } from "@/lib/auth/errors";
import {
  changePasswordSchema,
  deleteAccountSchema,
  fieldErrorsOf,
  profileSchema,
  type FormState,
} from "@/lib/auth/schemas";
import { deletePrivateExams, deleteUserFiles } from "@/lib/account/delete-user-data";

// Checks a password without touching the caller's session cookies.
async function passwordMatches(email: string, password: string): Promise<boolean> {
  const { url, publishableKey } = supabasePublicEnv();
  const client = createStatelessClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (!error) await client.auth.signOut({ scope: "local" });
  return !error;
}

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: parsed.data.displayName, timezone: parsed.data.timezone })
    .eq("id", user.id);
  if (error) return { error: GENERIC_ERROR };

  revalidatePath("/", "layout");
  return { success: "Perfil atualizado." };
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  if (!(await passwordMatches(user.email, parsed.data.current))) {
    return { fieldErrors: { current: ["Senha atual incorreta."] } };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: authErrorMessage(error) };

  return { success: "Senha alterada." };
}

export async function deleteAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = deleteAccountSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  if (!(await passwordMatches(user.email, parsed.data.password))) {
    return { fieldErrors: { password: ["Senha incorreta."] } };
  }

  const admin = createAdminClient();
  try {
    await deleteUserFiles(admin, user.id);
    await deletePrivateExams(admin, user.id);
  } catch {
    return { error: "Não foi possível apagar seus arquivos. Nada foi excluído; tente de novo." };
  }

  // Private rows reference auth.users with ON DELETE CASCADE, so this removes them.
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: GENERIC_ERROR };

  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/?aviso=conta-excluida");
}
