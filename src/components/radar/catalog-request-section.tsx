import { Library } from "lucide-react";
import { requestCatalog, withdrawCatalogRequest } from "@/app/(app)/radar/actions";
import { formatDateTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { CatalogRequestForm, WithdrawRequestForm } from "./catalog-request";

/**
 * "Sugerir para o catálogo" on a private concurso, for the person who created it: one pending request at a time;
 * the admin approves (the concurso becomes public and goes to the Radar) or refuses with a note.
 */
export async function CatalogRequestSection({ userExamId, examId, userId, timezone }: { userExamId: string; examId: string; userId: string; timezone: string }) {
  const supabase = await createClient();
  const [exam, requests] = await Promise.all([
    supabase.from("exams").select("created_by, is_public").eq("id", examId).maybeSingle(),
    supabase
      .from("exam_publication_requests")
      .select("id, status, note, decision_note, decided_at, created_at")
      .eq("exam_id", examId)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);
  if (!exam.data || exam.data.is_public || exam.data.created_by !== userId) return null;
  const last = requests.data?.[0];

  return (
    <section aria-labelledby="catalog-request-title" className="grid gap-3 rounded-xl border bg-card p-5">
      <h2 id="catalog-request-title" className="flex items-center gap-2 font-sans text-base font-semibold">
        <Library className="size-4.5 text-primary" aria-hidden /> Catálogo do site
      </h2>
      <p className="text-[0.95rem] text-muted-foreground">
        Este concurso só existe para você. Se os dados estão conferidos com o edital, sugira que ele entre no catálogo: depois
        de aprovado, aparece no Radar, qualquer pessoa pode fazer esse concurso aproveitando o conteúdo e as regras, e só a
        administração edita.
      </p>
      {last?.status === "pending" ? (
        <>
          <p className="text-[0.95rem]">
            <strong className="font-semibold">Pedido enviado</strong> em {formatDateTime(last.created_at, timezone)}, aguardando a
            administração.
          </p>
          <WithdrawRequestForm action={withdrawCatalogRequest.bind(null, userExamId, last.id)} />
        </>
      ) : (
        <>
          {last?.status === "rejected" && (
            <p className="rounded-lg bg-muted p-3 text-[0.95rem]">
              O último pedido foi recusado{last.decided_at ? ` em ${formatDateTime(last.decided_at, timezone)}` : ""}
              {last.decision_note ? `: “${last.decision_note}”` : "."} Corrija o que foi apontado e peça de novo.
            </p>
          )}
          <CatalogRequestForm action={requestCatalog.bind(null, userExamId)} />
        </>
      )}
    </section>
  );
}
