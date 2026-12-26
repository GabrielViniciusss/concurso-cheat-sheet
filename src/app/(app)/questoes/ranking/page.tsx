import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Trophy } from "lucide-react";
import { SubmitButton } from "@/components/forms";
import { PageHeader } from "@/components/page-header";
import { ListSkeleton } from "@/components/questions/skeletons";
import { requireUser } from "@/lib/auth/session";
import { RANKING_MIN_ANSWERS, countdown } from "@/lib/questions/model";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { setRankingOptOut } from "../actions";
import { SeasonCountdown } from "./countdown";

export const metadata: Metadata = { title: "Ranking" };

export default function RankingPage() {
  return (
    <>
      <PageHeader
        title="Ranking"
        description="Conta só a primeira resposta de cada questão. A temporada dura dois meses e depois recomeça do zero."
      />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Ranking />
      </Suspense>
    </>
  );
}

type Row = { place: number | null; display_name: string; answered: number; correct: number; accuracy: number | null; is_me: boolean; listed: boolean };

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: "America/Sao_Paulo" });

function Table({ title, rows, metric, empty }: { title: string; rows: Row[]; metric: "accuracy" | "answered"; empty: string }) {
  const listed = rows.filter((r) => r.listed);
  return (
    <section aria-labelledby={`rank-${metric}`} className="grid content-start gap-3">
      <h2 id={`rank-${metric}`} className="text-lg font-semibold">
        {title}
      </h2>
      {listed.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-center text-muted-foreground">{empty}</p>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <table className="w-full text-[0.95rem]">
            <thead className="bg-muted/60 text-left text-xs tracking-wide text-muted-foreground uppercase">
              <tr>
                <th scope="col" className="w-14 px-3 py-2">
                  #
                </th>
                <th scope="col" className="px-3 py-2">
                  Pessoa
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  {metric === "accuracy" ? "Acerto" : "Resolvidas"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {listed.map((r, i) => (
                <tr key={`${r.place}-${i}`} className={cn(r.is_me && "bg-highlight/30 font-semibold")}>
                  <td className="px-3 py-2.5 tabular-nums">{r.place}º</td>
                  <td className="px-3 py-2.5 break-words">
                    {r.display_name}
                    {r.is_me && <span className="ml-1.5 text-sm font-normal text-muted-foreground">(você)</span>}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {metric === "accuracy" ? (
                      <>
                        {Number(r.accuracy).toLocaleString("pt-BR")}% <span className="block text-xs font-normal text-muted-foreground">{r.answered} questões</span>
                      </>
                    ) : (
                      r.answered
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

async function Ranking() {
  const user = await requireUser();
  const supabase = await createClient();
  const [season, accuracy, answered] = await Promise.all([
    supabase.rpc("ranking_season"),
    supabase.rpc("ranking", { kind: "accuracy", min_answers: RANKING_MIN_ANSWERS }),
    supabase.rpc("ranking", { kind: "answered" }),
  ]);
  if (season.error || accuracy.error || answered.error) throw season.error ?? accuracy.error ?? answered.error;
  const { starts_at, ends_at } = season.data[0];
  const me = (answered.data as Row[]).find((r) => r.is_me);
  const optedOut = me ? !me.listed : false;
  const { data: profile } = await supabase.from("profiles").select("ranking_opt_out").eq("id", user.id).single();
  const hidden = profile?.ranking_opt_out ?? optedOut;
  const now = new Date();

  return (
    <div className="grid gap-6">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border bg-card p-4">
        <Trophy className="size-5 text-primary" aria-hidden />
        Temporada de {formatDate(starts_at)} a {formatDate(new Date(new Date(ends_at).getTime() - 1).toISOString())}. Termina em{" "}
        <SeasonCountdown endsAt={ends_at} initial={countdown(new Date(ends_at), now)} />
      </p>

      <div className="rounded-xl border bg-card p-4 text-[0.95rem]">
        {me ? (
          <p>
            Nesta temporada você resolveu <strong>{me.answered}</strong> {me.answered === 1 ? "questão" : "questões"} pela primeira vez e
            acertou <strong>{me.correct}</strong>
            {me.accuracy !== null && ` (${Number(me.accuracy).toLocaleString("pt-BR")}%)`}.
            {me.answered < RANKING_MIN_ANSWERS && ` Faltam ${RANKING_MIN_ANSWERS - me.answered} para entrar no ranking de acerto.`}
          </p>
        ) : (
          <p>
            Nada seu conta no ranking desta temporada ainda: valem as questões de provas publicadas e as inéditas
            aprovadas, não as que você cadastrou.{" "}
            <Link href="/questoes" className="text-primary hover:underline">
              Ir ao banco
            </Link>
          </p>
        )}
        <form action={setRankingOptOut.bind(null, !hidden)} className="mt-3 flex flex-wrap items-center gap-3">
          <span className="text-sm text-muted-foreground">
            {hidden ? "Você está fora do ranking: seu nome não aparece para ninguém." : "Seu nome de exibição aparece no ranking."}
          </span>
          <SubmitButton variant="outline" size="sm" pendingText="Salvando…">
            {hidden ? "Voltar ao ranking" : "Sair do ranking"}
          </SubmitButton>
        </form>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Table
          title="Percentual de acerto"
          rows={accuracy.data as Row[]}
          metric="accuracy"
          empty={`Ninguém chegou a ${RANKING_MIN_ANSWERS} questões nesta temporada ainda.`}
        />
        <Table title="Questões resolvidas" rows={answered.data as Row[]} metric="answered" empty="Ninguém respondeu questões nesta temporada ainda." />
      </div>
      <p className="text-sm text-muted-foreground">
        Para o ranking de acerto é preciso ter pelo menos {RANKING_MIN_ANSWERS} questões na temporada. Questões anuladas e as que você
        reportou não contam.
      </p>
    </div>
  );
}
