import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BarChart3, FileUp, ListChecks, Sparkles, TriangleAlert, X } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { getMyExam, isUuid } from "@/lib/exams/queries";
import { FORMAT_LABELS } from "@/lib/questions/model";
import { HALF_LIFE_YEARS, SMALL_SAMPLE_EXAMS, SMALL_SAMPLE_QUESTIONS, baseLine, computeProfile, percent, type ProfileArea } from "@/lib/questions/profile";
import { getBanca, loadBancaQuestions, rolesOf } from "@/lib/questions/profile-queries";
import { editalSubjects } from "@/lib/questions/queries";

export const metadata: Metadata = { title: "Perfil da banca" };

type Query = Record<string, string | string[] | undefined>;

function one(query: Query, key: string) {
  const value = query[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

export default function BancaProfilePage({ params, searchParams }: PageProps<"/questoes/bancas/[id]">) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <BancaProfile params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function ProfileSkeleton() {
  return (
    <div className="grid gap-6" aria-label="Carregando">
      <Skeleton className="h-10 w-72 max-w-full" />
      <Skeleton className="h-5 w-96 max-w-full" />
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-36 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}

function Bar({ share }: { share: number }) {
  return (
    <span aria-hidden className="block h-2 w-full overflow-hidden rounded-full bg-muted">
      <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(2, Math.round(share * 100))}%` }} />
    </span>
  );
}

function Stat({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid content-start gap-3 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, share }: { label: string; share: number }) {
  return (
    <div className="grid gap-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="font-medium tabular-nums">{percent(share)}</span>
      </div>
      <Bar share={share} />
    </div>
  );
}

async function BancaProfile({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const [, { id }, query] = await Promise.all([requireUser(), params, searchParams]);
  if (!isUuid(id)) notFound();
  const banca = await getBanca(id);
  if (!banca) notFound();

  const role = one(query, "cargo")?.slice(0, 200);
  const examId = one(query, "concurso");
  const myExam = examId ? await getMyExam(examId) : null;
  const area: ProfileArea = { role };
  if (myExam) area.subjectIds = await editalSubjects(myExam.role.id);

  const questions = await loadBancaQuestions(banca.id);
  const roles = rolesOf(questions);
  const profile = computeProfile(questions, area);
  const narrowed = !!role || !!myExam;
  const bankHref = `/questoes?banca=${banca.id}`;

  return (
    <div className="grid gap-6">
      <header className="grid gap-2">
        <p className="text-sm text-muted-foreground">
          <Link href={bankHref} className="inline-flex min-h-10 items-center text-primary hover:underline">
            Questões da banca
          </Link>
        </p>
        <h1 className="text-3xl font-semibold md:text-4xl">Perfil da banca {banca.name}</h1>
        <p className="max-w-prose text-muted-foreground">
          Calculado pelas questões das provas publicadas: base de <strong className="text-foreground">{baseLine(profile.base)}</strong>.
          Provas recentes pesam mais (o peso cai pela metade a cada {HALF_LIFE_YEARS} anos).
        </p>
      </header>

      {(roles.length > 1 || narrowed) && (
        <form action={`/questoes/bancas/${banca.id}`} className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
          {myExam && <input type="hidden" name="concurso" value={myExam.id} />}
          <div className="grid min-w-56 flex-1 gap-1.5 sm:max-w-md">
            <Label htmlFor="profile-role">Cargo</Label>
            <NativeSelect id="profile-role" name="cargo" defaultValue={role ?? ""}>
              <option value="">Todos os cargos</option>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </NativeSelect>
          </div>
          <Button type="submit" variant="outline">
            Ver
          </Button>
          {myExam && (
            <p className="flex w-full flex-wrap items-center gap-2 text-sm text-muted-foreground">
              Só nas matérias do edital de {myExam.exam.title}.
              <Link
                href={`/questoes/bancas/${banca.id}${role ? `?cargo=${encodeURIComponent(role)}` : ""}`}
                className="inline-flex min-h-10 items-center gap-1 text-primary hover:underline"
              >
                <X className="size-4" aria-hidden /> Ver todas as matérias
              </Link>
            </p>
          )}
        </form>
      )}

      {profile.base.questions === 0 ? (
        <EmptyState
          icon={BarChart3}
          title={narrowed ? "Nenhuma questão da banca neste recorte" : "Ainda não há questões desta banca"}
          action={
            narrowed ? (
              <Button variant="outline" asChild>
                <Link href={`/questoes/bancas/${banca.id}`}>Ver o perfil completo</Link>
              </Button>
            ) : (
              <Button asChild>
                <Link href="/questoes/provas/nova">
                  <FileUp aria-hidden /> Enviar uma prova
                </Link>
              </Button>
            )
          }
        >
          {narrowed
            ? "Tente outro cargo ou todas as matérias."
            : "O perfil sai das provas anteriores publicadas no banco. Envie uma prova desta banca para começar."}
        </EmptyState>
      ) : (
        <>
          {profile.smallSample && (
            <div role="status" className="flex gap-3 rounded-xl border bg-highlight/30 p-4 text-sm">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>
                <strong>Amostra pequena.</strong> Com menos de {SMALL_SAMPLE_QUESTIONS} questões ou de {SMALL_SAMPLE_EXAMS} provas, o
                perfil pode não representar a banca. Use como indicação e envie mais provas para melhorar.
              </p>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            <Stat title="Formato">
              <Row label={FORMAT_LABELS.true_false} share={profile.formats.true_false} />
              <Row label={FORMAT_LABELS.multiple_choice} share={profile.formats.multiple_choice} />
            </Stat>
            <Stat title="Tamanho">
              <p className="text-sm">
                Enunciado: <strong className="tabular-nums">{profile.length.statementWords}</strong> palavras (mediana)
              </p>
              {profile.length.optionWords !== null && (
                <p className="text-sm">
                  Alternativa: <strong className="tabular-nums">{profile.length.optionWords}</strong> palavras (mediana)
                </p>
              )}
            </Stat>
            <Stat title="Estilo">
              <Row label="Comando negativo (NÃO, EXCETO, INCORRETA)" share={profile.style.negative} />
              <Row label='Pede para "julgar"' share={profile.style.julgue} />
              <Row label="Parte de um texto-base" share={profile.style.sharedContext} />
              <Row label="Tem figura ou tabela" share={profile.style.figure} />
            </Stat>
          </div>

          <section aria-labelledby="subjects-title" className="grid gap-3 rounded-xl border bg-card p-4">
            <div className="grid gap-1">
              <h2 id="subjects-title" className="font-semibold">
                O que mais cai
              </h2>
              <p className="text-sm text-muted-foreground">
                Participação de cada matéria nas questões classificadas e, dentro dela, os assuntos mais cobrados.
              </p>
            </div>
            {profile.subjects.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhuma questão desta base tem matéria ainda. A classificação é feita na conferência da prova.
              </p>
            ) : (
              <ol className="grid gap-4">
                {profile.subjects.map((s) => (
                  <li key={s.id} className="grid gap-2">
                    <div className="grid gap-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <Link
                          href={`${bankHref}&materia=${s.id}`}
                          className="inline-flex min-h-10 items-center font-medium text-primary hover:underline"
                        >
                          {s.name}
                        </Link>
                        <span className="text-sm tabular-nums">
                          {percent(s.share)} <span className="text-muted-foreground">· {s.count}</span>
                        </span>
                      </div>
                      <Bar share={s.share} />
                    </div>
                    {s.topics.length > 0 && (
                      <ul className="grid gap-1 pl-4 text-sm text-muted-foreground">
                        {s.topics.map((t) => (
                          <li key={t.id} className="flex justify-between gap-3">
                            <span>{t.name}</span>
                            <span className="tabular-nums">{percent(t.share)} da matéria</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {profile.unclassified > 0 && (
              <p className="text-sm text-muted-foreground">
                {profile.unclassified === 1
                  ? "1 questão sem matéria ficou de fora desta conta."
                  : `${profile.unclassified} questões sem matéria ficaram de fora desta conta.`}
              </p>
            )}
          </section>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href={bankHref}>
                <ListChecks aria-hidden /> Resolver questões da {banca.name}
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={`${bankHref}&origem=ai`}>
                <Sparkles aria-hidden /> Inéditas no estilo da {banca.name}
              </Link>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
