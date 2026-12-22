"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/questoes", label: "Banco", exact: true },
  { href: "/questoes/listas", label: "Listas" },
  { href: "/questoes/erros", label: "Caderno de erros" },
  { href: "/questoes/duvidas", label: "Minhas dúvidas" },
  { href: "/questoes/provas", label: "Provas" },
  { href: "/questoes/ranking", label: "Ranking" },
];

export function QuestionsTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Seções de questões" className="-mx-4 mb-6 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1">
        {TABS.map((tab) => {
          const active = tab.exact ? pathname === tab.href : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground hover:text-foreground",
                  active && "border-primary text-foreground",
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function QuestionsTabsFallback() {
  return <div className="-mx-4 mb-6 h-11.5 border-b sm:mx-0" />;
}
