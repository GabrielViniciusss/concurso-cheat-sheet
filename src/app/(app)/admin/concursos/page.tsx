import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BellRing, CopyCheck, ExternalLink, FileCheck2, Inbox, Library } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { groupPrivateExams, isProbableDuplicate, toPrivateExamRow, type AdminPrivateExamRecord, type ExamGroup, type PrivateExamRow } from "@/lib/exams/duplicates";
import { displayNames } from "@/lib/forum/queries";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { notifyCatalogDuplicate, publishPrivateExam } from "./actions";
import { NotifyDuplicateButton, PublishExamButton } from "./exam-actions";

export const metadata: Metadata = { title: "Concursos" };

const TABS = [
  { key: "duplicados", label: "Prováveis duplicados" },
  { key: "todos", label: "Todos os privados" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function AdminExamsPage({ searchParams }: PageProps<"/admin/concursos">) {
  return (
    <div className="mx-auto max-w-page">
      <PageHeader
        title="Concursos"
        description="Concursos privados de todas as contas, com os que parecem ser o mesmo agrupados. Só administradores veem esta página."
      />
      <Suspense fallback={<AdminExamsSkeleton />}>
        <AdminExams searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function AdminExamsSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Carregando">
      <Skeleton className="h-11 w-full" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-48 rounded-xl" />
      ))}
    </div>
  );
}

async function AdminExams({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  if (!user.isAdmin) notFound();
  const tab: Tab = TABS.some((t) => t.key === query.aba) ? (query.aba as Tab) : "duplicados";

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_private_exams");
  if (error) throw error;
  const rows = (data as AdminPrivateExamRecord[]).map(toPrivateExamRow);
  const groups = groupPrivateExams(rows);
  const duplicates = groups.filter(isProbableDuplicate);
  const names = await displayNames(
    supabase,
    rows.map((row) => row.createdBy),
  );
  const count: Record<Tab, number> = { duplicados: duplicates.length, todos: rows.length };

  return (
    <div className="grid gap-6">
      <nav aria-label="Seções de concursos" className="-mx-4 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
        <ul className="flex min-w-max gap-1">
          {TABS.map((t) => (
            <li key={t.key}>
              <Link
                href={`/admin/concursos?aba=${t.key}`}
                aria-current={tab === t.key ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground hover:text-foreground",
                  tab === t.key && "border-primary text-foreground",
                )}
              >
                {t.label}
                {count[t.key] ? <span className="rounded-full bg-highlight px-1.5 text-xs text-highlight-foreground tabular-nums">{count[t.key]}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="max-w-prose text-sm text-muted-foreground">
        <strong className="font-medium text-foreground">Publicar</strong> tem o mesmo efeito de aprovar um{" "}
        <Link href="/radar/pedidos" className="text-primary underline underline-offset-2">
          pedido para o catálogo
        </Link>
        . Quando o catálogo já tem o concurso, <strong className="font-medium text-foreground">Avisar</strong> manda um aviso a
        quem cadastrou a cópia, com o link para entrar no do catálogo. Nada é apagado nem movido.
      </p>
      {tab === "duplicados" &&
        (duplicates.length === 0 ? (
          <EmptyState icon={CopyCheck} title="Nenhum duplicado provável">
            Concursos privados com o mesmo edital em PDF, ou com o mesmo nome e órgão, aparecem aqui agrupados.
          </EmptyState>
        ) : (
          <ol className="grid gap-4">
            {duplicates.map((group) => (
              <GroupCard key={group.exams[0].id} group={group} names={names} timezone={user.timezone} />
            ))}
          </ol>
        ))}
      {tab === "todos" &&
        (rows.length === 0 ? (
          <EmptyState icon={Library} title="Nenhum concurso privado">
            Quando alguém cadastrar um concurso na mão ou pelo edital, ele aparece aqui até ser publicado.
          </EmptyState>
        ) : (
          <ol className="grid gap-4">
            {groups.map((group) => (
              <GroupCard key={group.exams[0].id} group={group} names={names} timezone={user.timezone} />
            ))}
          </ol>
        ))}
    </div>
  );
}

const REASON_LABELS = { edital: "Mesmo edital em PDF", title: "Mesmo nome e órgão" } as const;

function GroupCard({ group, names, timezone }: { group: ExamGroup; names: Map<string, string>; timezone: string }) {
  return (
    <li className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5">
      {(group.reasons.length > 0 || group.catalog) && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {group.exams.length > 1 && <Badge variant="secondary">{group.exams.length} cópias</Badge>}
          {group.reasons.map((reason) => (
            <Badge key={reason} variant="outline">
              {REASON_LABELS[reason]}
            </Badge>
          ))}
          {group.catalog && (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <Badge>
                <Library aria-hidden /> No catálogo
              </Badge>
              <Link href={`/radar/entrar/${group.catalog.id}`} className="inline-flex min-h-10 items-center gap-1 text-primary hover:underline">
                {group.catalog.title} <ExternalLink className="size-3.5" aria-hidden />
              </Link>
              <span className="text-muted-foreground">({group.catalog.sameEdital ? "mesmo edital" : "mesmo nome e órgão"})</span>
            </span>
          )}
        </div>
      )}
      <ul className="grid divide-y">
        {group.exams.map((exam) => (
          <ExamRow key={exam.id} exam={exam} creator={exam.createdBy ? (names.get(exam.createdBy) ?? "Conta sem nome") : "Conta excluída"} timezone={timezone} />
        ))}
      </ul>
    </li>
  );
}

function ExamRow({ exam, creator, timezone }: { exam: PrivateExamRow; creator: string; timezone: string }) {
  const facts = [
    exam.organization ?? "Sem órgão",
    exam.banca ? `Banca ${exam.banca}` : "Sem banca",
    exam.roles === 1 ? "1 cargo" : `${exam.roles} cargos`,
    exam.members === 1 ? "1 pessoa" : `${exam.members} pessoas`,
  ];
  return (
    <li className="grid gap-3 py-3 first:pt-0 last:pb-0 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
      <div className="grid gap-1">
        <p className="font-semibold">{exam.title}</p>
        <p className="text-sm text-muted-foreground">{facts.join(" · ")}</p>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>
            Por <span className="font-medium text-foreground">{creator}</span> em {formatDateTime(exam.createdAt, timezone)}
          </span>
          {exam.hasEdital ? (
            <Badge variant="outline">
              <FileCheck2 aria-hidden /> Edital em PDF
            </Badge>
          ) : (
            <Badge variant="outline">Sem edital em PDF</Badge>
          )}
          {exam.pendingRequestId && (
            <Link href="/radar/pedidos" className="inline-flex min-h-10 items-center">
              <Badge variant="secondary">
                <Inbox aria-hidden /> Pedido para o catálogo pendente
              </Badge>
            </Link>
          )}
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {exam.catalog &&
          (exam.notifiedAt ? (
            <p className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground">
              <BellRing className="size-4" aria-hidden /> Avisado em {formatDateTime(exam.notifiedAt, timezone)}
            </p>
          ) : exam.createdBy ? (
            <NotifyDuplicateButton action={notifyCatalogDuplicate.bind(null, exam.id, exam.catalog.id)} />
          ) : null)}
        <PublishExamButton action={publishPrivateExam.bind(null, exam.id)} title={exam.title} catalogTitle={exam.catalog?.title ?? null} />
      </div>
    </li>
  );
}
