import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Globe, Inbox, Search } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Biblioteca comum" };

export default function CommonLibraryPage({ searchParams }: PageProps<"/materiais/comum">) {
  return (
    <div className="mx-auto max-w-page">
      <PageHeader
        title="Biblioteca comum"
        description="Materiais escritos pela IA sobre assuntos que caem em muitos concursos, compartilhados por todos. Para mudar um texto, faça uma cópia adaptada."
      />
      <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
        <Common searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function Common({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const query = first(params.q).trim().slice(0, 100);
  const supabase = await createClient();
  let request = supabase
    .from("global_materials")
    .select("id, title, reviewed, updated_at, subject:subjects ( name )")
    .order("title")
    .limit(300);
  if (query) request = request.ilike("title", `%${query.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  const [{ data }, pending] = await Promise.all([
    request,
    user.isAdmin
      ? supabase.from("global_material_requests").select("id", { count: "exact", head: true }).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
  ]);
  const items = (data ?? []).map((g) => ({ ...g, subject: (g.subject as { name: string } | null)?.name ?? "Sem matéria" }));
  const bySubject = new Map<string, typeof items>();
  for (const item of items) bySubject.set(item.subject, [...(bySubject.get(item.subject) ?? []), item]);

  return (
    <div className="grid gap-6">
      {user.isAdmin && (pending.count ?? 0) > 0 && (
        <p className="flex items-center gap-2 rounded-lg border border-highlight bg-highlight/25 px-4 py-2.5 text-sm" role="status">
          <Inbox className="size-4" aria-hidden /> {pending.count} {pending.count === 1 ? "pedido de acréscimo espera" : "pedidos de acréscimo esperam"} sua
          aprovação: abra o material para decidir.
        </p>
      )}
      <form role="search" className="flex gap-2" action="/materiais/comum">
        <label className="sr-only" htmlFor="busca-comum">
          Buscar pelo título
        </label>
        <Input id="busca-comum" name="q" type="search" placeholder="Buscar pelo título" defaultValue={query} />
        <Button type="submit" variant="outline">
          <Search aria-hidden /> Buscar
        </Button>
      </form>
      {items.length === 0 ? (
        <EmptyState icon={Globe} title={query ? "Nada encontrado" : "A biblioteca comum ainda está vazia"}>
          {query
            ? "Nenhum material com esse título."
            : "Os materiais entram aqui quando alguém pede à IA um material de um tópico do edital (em “Preparar com IA”, dentro do concurso)."}
        </EmptyState>
      ) : (
        [...bySubject].map(([subject, list]) => (
          <section key={subject} aria-label={subject} className="grid gap-2">
            <h2 className="font-sans text-sm font-semibold tracking-wide text-muted-foreground uppercase">{subject}</h2>
            <ul className="divide-y rounded-xl border bg-card">
              {list.map((g) => (
                <li key={g.id}>
                  <Link href={`/materiais/comum/${g.id}`} className="flex min-h-12 items-center gap-3 px-4 py-3 hover:bg-muted">
                    <span className="flex-1 font-medium">{g.title}</span>
                    {!g.reviewed && <Badge variant="outline">não revisado</Badge>}
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
