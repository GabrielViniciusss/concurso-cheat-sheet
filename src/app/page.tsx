import Link from "next/link";
import { Suspense } from "react";
import { Bot, CalendarCheck2, FileText, Highlighter, ListChecks, NotebookPen } from "lucide-react";
import { Logo } from "@/components/logo";
import { Notice } from "@/components/notice";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";

const FEATURES = [
  { icon: FileText, title: "O edital no centro", text: "Matérias, tópicos, pesos e mínimos da prova, lidos do PDF e conferidos por você." },
  { icon: CalendarCheck2, title: "Cronograma e “Hoje”", text: "O que estudar em cada dia, com as seções exatas do material e as questões do tema." },
  { icon: NotebookPen, title: "Seus materiais", text: "Markdown, PDF, links e anotações, ligados aos tópicos do edital." },
  { icon: ListChecks, title: "Questões e erros", text: "Provas reais e inéditas no estilo da banca, com caderno de erros e marcações." },
  { icon: Bot, title: "A IA propõe, você aprova", text: "Nada muda no seu plano sem o seu aceite. E o site funciona sem IA." },
  { icon: Highlighter, title: "Simulados e discursiva", text: "Com as regras do seu edital: peso, desconto por erro e nota mínima." },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <Suspense fallback={null}>
        <Notice />
      </Suspense>
      <header className="mx-auto flex w-full max-w-page items-center justify-between px-4 py-3 sm:px-6">
        <Logo />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button asChild variant="ghost">
            <Link href="/entrar">Entrar</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-page flex-1 px-4 sm:px-6">
        <section className="grid gap-6 py-12 md:py-20">
          <p className="w-fit rounded-full bg-highlight/70 px-3 py-1 text-sm font-medium text-highlight-foreground">
            Estudo para concursos, sem planilha solta
          </p>
          <h1 className="max-w-3xl text-4xl font-semibold sm:text-5xl md:text-6xl">
            Edital, materiais, cronograma e questões num lugar só.
          </h1>
          <p className="max-w-2xl text-lg text-muted-foreground">{siteConfig.description}</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/cadastrar">Criar conta grátis</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/entrar">Já tenho conta</Link>
            </Button>
          </div>
        </section>

        <section aria-labelledby="recursos" className="pb-20">
          <h2 id="recursos" className="sr-only">
            O que dá para fazer
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-xl border bg-card p-5">
                <Icon className="mb-3 size-5 text-primary" aria-hidden />
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="mt-1 text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t py-6 text-center text-sm text-muted-foreground">{siteConfig.name}</footer>
    </div>
  );
}
