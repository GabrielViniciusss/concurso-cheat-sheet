import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, MessageCircleQuestion, SlidersHorizontal } from "lucide-react";
import { MAIN_NAV, examNav, type NavItem } from "@/components/app-shell/nav-items";
import { Skeleton } from "@/components/ui/skeleton";
import { loadExam } from "../exam-header";

export const metadata: Metadata = { title: "Mais" };

// The phone's "Mais" menu: every section of the concurso that does not fit in the bottom bar.
export default function MorePage({ params }: PageProps<"/concursos/[id]/mais">) {
  return (
    <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
      <More params={params} />
    </Suspense>
  );
}

function LinkList({ title, items }: { title: string; items: NavItem[] }) {
  return (
    <section aria-label={title} className="grid gap-2">
      <h2 className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h2>
      <ul className="divide-y rounded-xl border bg-card">
        {items.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="flex min-h-12 items-center gap-3 px-4 py-3 font-medium hover:bg-muted">
              <Icon className="size-4.5 text-primary" aria-hidden />
              <span className="flex-1">{label}</span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function More({ params }: { params: Promise<{ id: string }> }) {
  const myExam = await loadExam(params);
  const base = `/concursos/${myExam.id}`;
  const items: NavItem[] = [
    ...examNav(myExam.id).slice(4),
    { href: `${base}/cronograma/preferencias`, label: "Preferências de estudo", icon: SlidersHorizontal },
    { href: "/questoes/duvidas", label: "Dúvidas salvas", icon: MessageCircleQuestion },
  ];
  return (
    <div className="grid max-w-md gap-6">
      <LinkList title="Este concurso" items={items} />
      <LinkList title="Geral" items={MAIN_NAV} />
    </div>
  );
}
