import Link from "next/link";
import { ArrowRight, CopyCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { catalogMatches } from "@/lib/exams/catalog";
import { createClient } from "@/lib/supabase/server";

// A private concurso that the catalog already has (decision 0013): a one-line hint in the concurso header and the
// full explanation on "Sobre o concurso". Nothing moves or is deleted on its own; the person decides.

export async function CatalogMatchHint({ examId, userExamId }: { examId: string; userExamId: string }) {
  const matches = await catalogMatches(examId);
  if (!matches.length) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.95rem]">
      <CopyCheck className="size-4 shrink-0 text-primary" aria-hidden />
      <span>{matches[0].sameEdital ? "Este concurso já está no catálogo do site." : "Parece que este concurso já está no catálogo do site."}</span>
      <Link href={`/concursos/${userExamId}/sobre#catalogo`} className="inline-flex min-h-10 items-center gap-1 font-medium text-primary underline-offset-2 hover:underline">
        Ver como entrar <ArrowRight className="size-4" aria-hidden />
      </Link>
    </p>
  );
}

export async function CatalogMatchSection({ examId, userExamId }: { examId: string; userExamId: string }) {
  const matches = await catalogMatches(examId);
  if (!matches.length) return null;
  const supabase = await createClient();
  const mine = await supabase
    .from("user_exams")
    .select("id, exam_id")
    .in(
      "exam_id",
      matches.map((match) => match.id),
    );
  const joined = new Map((mine.data ?? []).map((row) => [row.exam_id, row.id]));
  const sure = matches.some((match) => match.sameEdital);

  return (
    <section id="catalogo" aria-labelledby="catalog-match-title" className="grid scroll-mt-24 gap-4 rounded-xl border border-primary/40 bg-card p-5">
      <h2 id="catalog-match-title" className="flex items-center gap-2 font-sans text-base font-semibold">
        <CopyCheck className="size-4.5 text-primary" aria-hidden />
        {sure ? "Este concurso já está no catálogo" : "Parece que este concurso já está no catálogo"}
      </h2>
      <p className="text-[0.95rem]">
        No concurso do catálogo você tem o fórum com todo mundo que estuda para ele, os avisos de retificação do edital e os
        dados conferidos pela administração. Este aqui só existe para você.
      </p>
      <ul className="grid gap-3">
        {matches.map((match) => {
          const joinedId = joined.get(match.id);
          return (
            <li key={match.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/60 p-3">
              <div className="grid gap-0.5">
                <span className="font-medium">{match.title}</span>
                <span className="text-sm text-muted-foreground">
                  {[match.organization, match.sameEdital ? "mesmo edital (o mesmo arquivo PDF)" : "mesmo nome e órgão"].filter(Boolean).join(" · ")}
                </span>
              </div>
              {joinedId ? (
                <Button variant="outline" asChild>
                  <Link href={`/concursos/${joinedId}`}>Abrir o do catálogo</Link>
                </Button>
              ) : (
                <Button asChild>
                  <Link href={`/radar/entrar/${match.id}`}>Entrar no do catálogo</Link>
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <ul className="grid list-disc gap-1 pl-5 text-[0.95rem] text-muted-foreground">
        <li>Entrar no do catálogo não muda nada aqui: este concurso continua com você até você excluí-lo.</li>
        <li>
          O progresso não passa de um para o outro: o cronograma e as ligações de materiais aos tópicos do edital ficam neste.
          Seus materiais continuam na biblioteca, e as respostas às questões valem nos dois, porque são guardadas por questão.
        </li>
        <li>
          Para ficar só com o do catálogo, entre nele e depois exclua este em{" "}
          <Link href={`/concursos/${userExamId}/editar`} className="inline-flex min-h-10 items-center font-medium text-primary underline underline-offset-2">
            Editar concurso
          </Link>
          .
        </li>
      </ul>
    </section>
  );
}
