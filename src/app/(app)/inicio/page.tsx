import type { Metadata } from "next";
import { Suspense } from "react";
import { BookOpenCheck, CalendarDays, FileText, ListChecks } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { EmptyState } from "@/components/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/notice";

export const metadata: Metadata = { title: "Início" };

export default function HomePage() {
  return (
    <div className="mx-auto max-w-page">
      <Suspense fallback={null}>
        <Notice />
      </Suspense>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent />
      </Suspense>
    </div>
  );
}

function greeting(timezone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hourCycle: "h23", timeZone: timezone }).format(new Date()),
  );
  if (hour < 5) return "Boa noite";
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

async function HomeContent() {
  const user = await requireUser();
  const firstName = user.displayName.split(/\s+/)[0];

  return (
    <>
      <div className="mb-8 grid gap-1.5">
        <h1 className="text-3xl font-semibold md:text-4xl">
          {greeting(user.timezone)}, {firstName}
        </h1>
        <p className="text-muted-foreground">Aqui vai aparecer o “Hoje” de cada concurso que você estiver estudando.</p>
      </div>

      <EmptyState
        icon={BookOpenCheck}
        title="Você ainda não tem concursos"
        action={
          <Button disabled aria-describedby="em-breve">
            Cadastrar concurso
          </Button>
        }
      >
        <p>
          Cadastre o concurso que vai fazer, envie o edital e monte seu cronograma. Tudo no site gira em torno dele.
        </p>
        <p id="em-breve" className="mt-2 text-sm">
          O cadastro de concursos chega na próxima atualização.
        </p>
      </EmptyState>

      <section aria-labelledby="como-funciona" className="mt-10">
        <h2 id="como-funciona" className="mb-4 text-xl font-semibold">
          Como vai funcionar
        </h2>
        <ol className="grid gap-3 md:grid-cols-3">
          {[
            { icon: FileText, title: "Edital", text: "Envie o PDF. Matérias, tópicos e regras da prova ficam organizados." },
            { icon: CalendarDays, title: "Cronograma", text: "Monte o plano com seus dias livres. A IA sugere, você aprova." },
            { icon: ListChecks, title: "Questões", text: "Resolva por tópico, marque as difíceis e revise seus erros." },
          ].map(({ icon: Icon, title, text }, index) => (
            <li key={title} className="flex gap-3 rounded-xl border bg-card p-4">
              <span className="font-heading text-2xl font-semibold text-primary" aria-hidden>
                {index + 1}
              </span>
              <div>
                <p className="flex items-center gap-2 font-semibold">
                  <Icon className="size-4 text-muted-foreground" aria-hidden />
                  {title}
                </p>
                <p className="text-sm text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

function HomeSkeleton() {
  return (
    <div className="grid gap-6" aria-label="Carregando">
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}
