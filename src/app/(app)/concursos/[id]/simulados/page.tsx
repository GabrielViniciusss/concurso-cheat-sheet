import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClipboardList, Plus } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { KIND_LABELS, mockState, points } from "@/lib/mocks/model";
import { listMocks, serverTime, type MockSummary } from "@/lib/mocks/queries";
import { loadExam } from "../exam-header";

export const metadata: Metadata = { title: "Simulados" };

export default function MocksPage({ params }: PageProps<"/concursos/[id]/simulados">) {
  return (
    <Suspense fallback={<MocksSkeleton />}>
      <Mocks params={params} />
    </Suspense>
  );
}

function MocksSkeleton() {
  return (
    <div className="grid gap-3" aria-label="Carregando">
      <Skeleton className="h-8 w-48" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-20 w-full" />
      ))}
    </div>
  );
}

async function Mocks({ params }: { params: Promise<{ id: string }> }) {
  const [user, myExam] = await Promise.all([requireUser(), loadExam(params)]);
  const mocks = await listMocks(myExam.id);
  const now = serverTime();
  const newHref = `/concursos/${myExam.id}/simulados/novo`;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h2 className="text-2xl font-semibold">Simulados</h2>
          <p className="text-muted-foreground">Provas no formato do edital, com cronômetro e nota por bloco.</p>
        </div>
        {mocks.length > 0 && (
          <Button asChild>
            <Link href={newHref}>
              <Plus aria-hidden /> Novo simulado
            </Link>
          </Button>
        )}
      </div>

      {mocks.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Nenhum simulado ainda"
          action={
            <Button asChild>
              <Link href={newHref}>
                <Plus aria-hidden /> Novo simulado
              </Link>
            </Button>
          }
        >
          Monte uma prova com questões do banco pelas regras do edital, faça uma prova anterior inteira ou responda a folha de
          respostas de uma prova em PDF.
        </EmptyState>
      ) : (
        <ol className="grid gap-3">
          {mocks.map((mock) => (
            <li key={mock.id}>
              <MockLine mock={mock} href={`/concursos/${myExam.id}/simulados/${mock.id}`} now={now} timezone={user.timezone} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function MockLine({ mock, href, now, timezone }: { mock: MockSummary; href: string; now: number; timezone: string }) {
  const state = mockState(mock, now);
  const score = mock.score;
  return (
    <Link
      href={href}
      className="grid gap-2 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
    >
      <div className="grid min-w-0 gap-1">
        <span className="truncate font-medium">{mock.title}</span>
        <span className="text-sm text-muted-foreground">
          {formatDateTime(mock.finished_at ?? mock.started_at ?? mock.created_at, timezone)} · {KIND_LABELS[mock.kind]} · {mock.questions}{" "}
          {mock.questions === 1 ? "questão" : "questões"}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        {state === "ready" && <Badge variant="outline">Não começou</Badge>}
        {(state === "open" || state === "expired") && <Badge className="bg-highlight text-highlight-foreground">Em andamento</Badge>}
        {state === "finished" && score && (
          <>
            <span className="font-semibold tabular-nums">
              {points(score.score)} <span className="font-normal text-muted-foreground">/ {points(score.max)}</span>
            </span>
            {score.passed === true && <Badge className="bg-success text-success-foreground">Atingiu o mínimo</Badge>}
            {score.passed === false && <Badge variant="destructive">Abaixo do mínimo</Badge>}
            {score.unknown > 0 && <Badge variant="outline">{score.unknown} sem gabarito</Badge>}
          </>
        )}
      </div>
    </Link>
  );
}
