import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookOpen, Check, Globe, Plus, Sparkles, X } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { getGlobalMaterial } from "@/lib/materials/queries";
import { createClient } from "@/lib/supabase/server";
import { MarkdownView } from "@/components/materials/markdown-view";
import { SubmitButton } from "@/components/forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { markGlobalReviewed } from "../../actions";
import { addGlobalToLibrary, decideGlobalRequest } from "../actions";

export const metadata: Metadata = { title: "Material da biblioteca comum" };

export default function GlobalMaterialPage({ params }: PageProps<"/materiais/comum/[id]">) {
  return (
    <div className="mx-auto max-w-page">
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <GlobalMaterial params={params} />
      </Suspense>
    </div>
  );
}

const STATUS = { pending: "esperando o administrador", approved: "aprovado", rejected: "recusado" } as const;

async function GlobalMaterial({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const material = await getGlobalMaterial(id);
  if (!material) notFound();
  const supabase = await createClient();
  const { data: requests } = await supabase
    .from("global_material_requests")
    .select("id, origin, reason, after_section, text, status, created_at")
    .eq("global_material_id", material.id)
    .order("created_at", { ascending: false })
    .limit(30);
  const here = `/materiais/comum/${material.id}`;

  return (
    <div className="grid gap-6">
      <header className="grid gap-3 border-b pb-5">
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Globe className="size-4" aria-hidden /> Biblioteca comum{material.subject ? ` · ${material.subject}` : ""} · versão {material.version} · atualizado{" "}
          {formatDateTime(material.updated_at, user.timezone)}
        </p>
        <h1 className="text-3xl font-semibold md:text-4xl">{material.title}</h1>
        {!material.reviewed && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-highlight/50 px-3 py-2 text-sm text-highlight-foreground">
            <Sparkles className="size-4" aria-hidden />
            <span className="flex-1">Gerado por IA, ainda não revisado pelo administrador. Confira antes de estudar por ele.</span>
            {user.isAdmin && (
              <form action={markGlobalReviewed.bind(null, material.id, here)}>
                <SubmitButton size="sm" variant="outline" pendingText="Marcando…">
                  Marcar como revisado
                </SubmitButton>
              </form>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {material.myMaterialId ? (
            <Button asChild>
              <Link href={`/materiais/${material.myMaterialId}`}>
                <BookOpen aria-hidden /> Abrir nos meus materiais
              </Link>
            </Button>
          ) : (
            <form action={addGlobalToLibrary.bind(null, material.id)}>
              <SubmitButton pendingText="Adicionando…">
                <Plus aria-hidden /> Adicionar aos meus materiais
              </SubmitButton>
            </form>
          )}
        </div>
      </header>

      {(requests ?? []).length > 0 && (
        <section aria-labelledby="pedidos" className="grid gap-3">
          <h2 id="pedidos" className="font-sans text-base font-semibold">
            {user.isAdmin ? "Pedidos de acréscimo" : "Seus pedidos de acréscimo"}
          </h2>
          {(requests ?? []).map((r) => (
            <article key={r.id} className="grid gap-2 rounded-xl border bg-card p-4">
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <Badge variant={r.status === "pending" ? "outline" : "secondary"}>{STATUS[r.status as keyof typeof STATUS] ?? r.status}</Badge>
                {r.origin === "ai" ? "Sugerido pela IA" : "Pedido por um estudante"} · {r.after_section ? `depois da seção ${r.after_section}` : "no fim"} ·{" "}
                {formatDateTime(r.created_at, user.timezone)}
              </p>
              {r.reason && <p className="text-sm">{r.reason}</p>}
              <details>
                <summary className="cursor-pointer text-sm font-medium text-primary">Ver o texto</summary>
                <div className="mt-2 max-h-96 overflow-y-auto rounded-lg border bg-background/60 p-3">
                  <MarkdownView content={r.text} />
                </div>
              </details>
              {user.isAdmin && r.status === "pending" && (
                <div className="flex flex-wrap gap-2">
                  <form action={decideGlobalRequest.bind(null, r.id, true)}>
                    <SubmitButton size="sm" pendingText="Aprovando…">
                      <Check aria-hidden /> Aprovar
                    </SubmitButton>
                  </form>
                  <form action={decideGlobalRequest.bind(null, r.id, false)}>
                    <SubmitButton size="sm" variant="outline" pendingText="Recusando…">
                      <X aria-hidden /> Recusar
                    </SubmitButton>
                  </form>
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      <article className="max-w-reading min-w-0">
        <MarkdownView content={material.content} />
      </article>
    </div>
  );
}
