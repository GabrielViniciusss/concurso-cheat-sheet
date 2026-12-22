import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeft, ExternalLink, Inbox } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { DecideForm } from "@/components/radar/decide-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { formatDate, formatDateTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { decideCatalogRequest } from "../actions";

export const metadata: Metadata = { title: "Pedidos para o catálogo" };

export default function CatalogRequestsPage() {
  return (
    <div className="mx-auto max-w-reading">
      <Button variant="ghost" asChild className="mb-4 -ml-3">
        <Link href="/radar">
          <ChevronLeft aria-hidden /> Radar
        </Link>
      </Button>
      <PageHeader
        title="Pedidos para o catálogo"
        description="Concursos cadastrados por usuários que pediram para entrar no catálogo. Aprovar publica o concurso para todos e o põe no Radar."
      />
      <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
        <Requests />
      </Suspense>
    </div>
  );
}

type RequestRow = {
  id: string;
  note: string;
  status: "pending" | "approved" | "rejected";
  decision_note: string;
  decided_at: string | null;
  created_at: string;
  requested_by: string | null;
  exam: {
    id: string;
    title: string;
    organization: string | null;
    official_url: string | null;
    edital_path: string | null;
    registration_end: string | null;
    exam_date: string | null;
    banca: { name: string } | null;
    roles: { name: string; position: number }[];
  } | null;
};

const SELECT = `id, note, status, decision_note, decided_at, created_at, requested_by,
  exam:exams!exam_publication_requests_exam_id_fkey ( id, title, organization, official_url, edital_path, registration_end, exam_date,
    banca:bancas ( name ), roles:exam_roles!exam_roles_exam_id_fkey ( name, position ) )`;

async function Requests() {
  const user = await requireUser();
  if (!user.isAdmin) notFound();
  const supabase = await createClient();
  const [pending, decided] = await Promise.all([
    supabase.from("exam_publication_requests").select(SELECT).eq("status", "pending").order("created_at"),
    supabase.from("exam_publication_requests").select(SELECT).neq("status", "pending").order("decided_at", { ascending: false }).limit(10),
  ]);
  if (pending.error) throw pending.error;
  const pendingRows = pending.data as unknown as RequestRow[];
  const decidedRows = (decided.data ?? []) as unknown as RequestRow[];
  // Display names only (never e-mails); admins read every profile.
  const ids = [...new Set([...pendingRows, ...decidedRows].flatMap((row) => (row.requested_by ? [row.requested_by] : [])))];
  const profiles = ids.length ? await supabase.from("profiles").select("id, display_name").in("id", ids) : { data: [] };
  const names = new Map((profiles.data ?? []).map((profile) => [profile.id, profile.display_name]));
  const who = (row: RequestRow) => (row.requested_by ? (names.get(row.requested_by) ?? "Conta sem nome") : "Conta excluída");

  return (
    <div className="grid gap-8">
      {pendingRows.length === 0 ? (
        <EmptyState icon={Inbox} title="Nenhum pedido aguardando">
          Quando alguém sugerir um concurso para o catálogo (na página “Sobre o concurso”), ele aparece aqui.
        </EmptyState>
      ) : (
        <ol className="grid gap-4">
          {pendingRows.map((row) => {
            const exam = row.exam;
            const roles = [...(exam?.roles ?? [])].sort((a, b) => a.position - b.position).map((role) => role.name);
            return (
              <li key={row.id} className="grid gap-4 rounded-xl border bg-card p-5">
                <div className="grid gap-1">
                  <h2 className="font-sans text-lg font-semibold">{exam?.title ?? "Concurso removido"}</h2>
                  <p className="text-sm text-muted-foreground">
                    Pedido por {who(row)} em {formatDateTime(row.created_at, user.timezone)}
                  </p>
                </div>
                {exam && (
                  <dl className="grid gap-1 text-[0.95rem] sm:grid-cols-[9rem_minmax(0,1fr)]">
                    <dt className="text-muted-foreground">Órgão</dt>
                    <dd>{exam.organization ?? "—"}</dd>
                    <dt className="text-muted-foreground">Banca</dt>
                    <dd>{exam.banca?.name ?? "—"}</dd>
                    <dt className="text-muted-foreground">Cargos</dt>
                    <dd>{roles.length ? roles.join(", ") : "—"}</dd>
                    <dt className="text-muted-foreground">Inscrições até</dt>
                    <dd>{exam.registration_end ? formatDate(exam.registration_end) : "—"}</dd>
                    <dt className="text-muted-foreground">Prova</dt>
                    <dd>{exam.exam_date ? formatDate(exam.exam_date) : "—"}</dd>
                    <dt className="text-muted-foreground">Edital em PDF</dt>
                    <dd>{exam.edital_path ? "enviado" : "não enviado"}</dd>
                    <dt className="text-muted-foreground">Link oficial</dt>
                    <dd className="min-w-0">
                      {exam.official_url ? (
                        <a href={exam.official_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-primary underline underline-offset-2">
                          {exam.official_url} <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                        </a>
                      ) : (
                        "—"
                      )}
                    </dd>
                  </dl>
                )}
                {row.note && <p className="rounded-lg bg-muted p-3 text-[0.95rem]">“{row.note}”</p>}
                {exam && <DecideForm id={row.id} action={decideCatalogRequest.bind(null, row.id)} />}
              </li>
            );
          })}
        </ol>
      )}

      {decidedRows.length > 0 && (
        <section aria-labelledby="decided-title" className="grid gap-3">
          <h2 id="decided-title" className="text-lg font-semibold">
            Decididos recentemente
          </h2>
          <ul className="grid gap-2 text-[0.95rem]">
            {decidedRows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-4 py-3">
                <Badge variant={row.status === "approved" ? "default" : "outline"}>{row.status === "approved" ? "Aprovado" : "Recusado"}</Badge>
                <span className="font-medium">{row.exam?.title ?? "Concurso removido"}</span>
                <span className="text-muted-foreground">
                  · {who(row)}
                  {row.decided_at ? ` · ${formatDateTime(row.decided_at, user.timezone)}` : ""}
                </span>
                {row.decision_note && <span className="w-full text-sm text-muted-foreground">“{row.decision_note}”</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
