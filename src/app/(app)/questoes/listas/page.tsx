import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, ListChecks, Search } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ListSkeleton } from "@/components/questions/skeletons";
import { Button } from "@/components/ui/button";
import { listMyLists, listProgress } from "@/lib/questions/queries";

export const metadata: Metadata = { title: "Listas de questões" };

export default function ListsPage() {
  return (
    <>
      <PageHeader title="Listas" description="Listas que você montou a partir do banco, do caderno de erros ou questão a questão. Dá para zerar e refazer." />
      <Suspense fallback={<ListSkeleton />}>
        <Lists />
      </Suspense>
    </>
  );
}

async function Lists() {
  const lists = await listMyLists();
  if (!lists.length) {
    return (
      <EmptyState
        icon={ListChecks}
        title="Nenhuma lista ainda"
        action={
          <Button asChild>
            <Link href="/questoes">
              <Search aria-hidden /> Ir ao banco
            </Link>
          </Button>
        }
      >
        No banco, filtre as questões que quer treinar e use “Criar uma lista com estas questões”. Também dá para adicionar uma
        questão de cada vez pela página dela.
      </EmptyState>
    );
  }
  const progress = await listProgress(
    lists.map((l) => l.id),
    Object.fromEntries(lists.map((l) => [l.id, l.count])),
  );
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {lists.map((list) => {
        const p = progress[list.id];
        return (
          <li key={list.id}>
            <Link href={`/questoes/listas/${list.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-muted">
              <div className="grid min-w-0 flex-1 gap-1">
                <span className="font-medium break-words">{list.name}</span>
                <span className="text-sm text-muted-foreground">
                  {list.count} {list.count === 1 ? "questão" : "questões"}
                  {p.answered > 0 && ` · ${p.answered} respondidas · ${p.correct} certas`}
                </span>
              </div>
              {p.total > 0 && (
                <span
                  className="h-2 w-20 shrink-0 overflow-hidden rounded-full bg-muted"
                  role="img"
                  aria-label={`${Math.round((p.answered / p.total) * 100)}% respondida`}
                >
                  <span className="block h-full bg-primary" style={{ width: `${(p.answered / p.total) * 100}%` }} />
                </span>
              )}
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
