import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, MessageCircleQuestion, Search, SearchX, X } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { DoubtItem } from "@/components/questions/saved-doubts";
import { ListSkeleton } from "@/components/questions/skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { listSavedDoubts } from "@/lib/questions/doubts";
import { matchesDoubt } from "@/lib/questions/doubts-model";

export const metadata: Metadata = { title: "Minhas dúvidas" };

const PER_PAGE = 20;

export default function DoubtsPage({ searchParams }: PageProps<"/questoes/duvidas">) {
  return (
    <>
      <PageHeader
        title="Minhas dúvidas"
        description="As respostas da IA que você salvou ao tirar dúvidas nas questões. Ficam aqui mesmo quando a cota de IA acaba."
      />
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <Doubts searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function snippet(markdown: string) {
  const plain = markdown.replace(/[#*_`>|\\[\]]/g, "").replace(/\s+/g, " ").trim();
  return plain.length > 220 ? `${plain.slice(0, 219)}…` : plain;
}

const chip =
  "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-medium hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground";

async function Doubts({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [, query] = await Promise.all([requireUser(), searchParams]);
  const all = await listSavedDoubts();
  if (!all.length) {
    return (
      <EmptyState
        icon={MessageCircleQuestion}
        title="Nenhuma dúvida salva"
        action={
          <Button asChild>
            <Link href="/questoes">Ir ao banco de questões</Link>
          </Button>
        }
      >
        Numa questão, toque em <strong>Perguntar à IA</strong> e, na resposta que ajudou, em <strong>Salvar dúvida</strong>. Ela fica
        presa à questão e aparece aqui.
      </EmptyState>
    );
  }

  const search = typeof query.busca === "string" ? query.busca.trim().slice(0, 200) : "";
  const subject = typeof query.materia === "string" && (isUuid(query.materia) || query.materia === "none") ? query.materia : null;

  const bySubject = new Map<string, { name: string; count: number }>();
  for (const d of all) {
    const key = d.target?.subject?.id ?? "none";
    const entry = bySubject.get(key) ?? { name: d.target?.subject?.name ?? "Sem matéria", count: 0 };
    entry.count += 1;
    bySubject.set(key, entry);
  }

  const shown = all.filter(
    (d) =>
      (!subject || (d.target?.subject?.id ?? "none") === subject) &&
      matchesDoubt([d.question, d.answer, d.target?.statement ?? "", d.target?.label ?? ""], search),
  );
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(query.pagina) || 1));
  const pageItems = shown.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const href = (p: number, s: string | null = subject, q: string = search) => {
    const params = new URLSearchParams();
    if (q) params.set("busca", q);
    if (s) params.set("materia", s);
    if (p > 1) params.set("pagina", String(p));
    const text = params.toString();
    return text ? `/questoes/duvidas?${text}` : "/questoes/duvidas";
  };

  return (
    <div className="grid gap-6">
      <form role="search" action="/questoes/duvidas" className="flex flex-wrap items-end gap-2">
        {subject && <input type="hidden" name="materia" value={subject} />}
        <div className="grid min-w-0 flex-1 basis-64 gap-1.5">
          <Label htmlFor="duvidas-busca">Buscar nas dúvidas</Label>
          <Input id="duvidas-busca" name="busca" type="search" defaultValue={search} placeholder="Ex.: dispensa de licitação" />
        </div>
        <Button type="submit">
          <Search aria-hidden /> Buscar
        </Button>
        {(search || subject) && (
          <Button variant="ghost" asChild>
            <Link href="/questoes/duvidas">
              <X aria-hidden /> Limpar
            </Link>
          </Button>
        )}
      </form>

      {bySubject.size > 1 && (
        <nav aria-label="Matérias" className="flex flex-wrap gap-2">
          <Link href={href(1, null)} aria-current={!subject ? "page" : undefined} className={chip}>
            Todas <span className="tabular-nums opacity-80">{all.length}</span>
          </Link>
          {[...bySubject.entries()].map(([key, s]) => (
            <Link key={key} href={href(1, key)} aria-current={subject === key ? "page" : undefined} className={chip}>
              {s.name} <span className="tabular-nums opacity-80">{s.count}</span>
            </Link>
          ))}
        </nav>
      )}

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {shown.length === all.length
          ? `${all.length} ${all.length === 1 ? "dúvida salva" : "dúvidas salvas"}`
          : `${shown.length} de ${all.length} ${all.length === 1 ? "dúvida" : "dúvidas"}`}
      </p>

      {shown.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Nenhuma dúvida encontrada"
          action={
            <Button variant="outline" asChild>
              <Link href="/questoes/duvidas">Ver todas</Link>
            </Button>
          }
        >
          Tente outras palavras ou outra matéria.
        </EmptyState>
      ) : (
        <ol className="grid gap-4">
          {pageItems.map((d) => (
            <li key={d.id} className="grid gap-4 rounded-xl border bg-card p-4 sm:p-5">
              {d.target ? (
                <Link href={`/questoes/${d.target.id}`} className="group grid gap-1.5 rounded-lg border bg-muted/40 p-3 hover:bg-muted">
                  <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    {d.target.subject && <Badge variant="outline">{d.target.subject.name}</Badge>}
                    {d.target.label}
                  </span>
                  <span className="text-sm">{snippet(d.target.statement)}</span>
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-primary group-hover:underline">
                    Abrir a questão <ChevronRight className="size-4" aria-hidden />
                  </span>
                </Link>
              ) : (
                <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">Esta questão não está mais disponível no banco.</p>
              )}
              <DoubtItem doubt={{ id: d.id, question: d.question, answer: d.answer, createdAt: d.createdAt }} collapsed publishable={!!d.target?.shared} />
            </li>
          ))}
        </ol>
      )}

      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
          {page > 1 ? (
            <Button variant="outline" asChild>
              <Link href={href(page - 1)}>
                <ChevronLeft aria-hidden /> Anteriores
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Página {page} de {pages}
          </span>
          {page < pages ? (
            <Button variant="outline" asChild>
              <Link href={href(page + 1)}>
                Próximas <ChevronRight aria-hidden />
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
