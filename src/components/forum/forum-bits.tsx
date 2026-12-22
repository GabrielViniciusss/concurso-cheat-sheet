import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { SORT_LABELS, type ForumSort } from "@/lib/forum/model";

export const chipClass =
  "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-medium hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground";

/** "Mais úteis | Recentes" as links (the order lives in the URL). */
export function SortLinks({ sort, href }: { sort: ForumSort; href: (sort: ForumSort) => string }) {
  return (
    <nav aria-label="Ordenar" className="flex flex-wrap gap-2">
      {(Object.keys(SORT_LABELS) as ForumSort[]).map((key) => (
        <Link key={key} href={href(key)} aria-current={sort === key ? "page" : undefined} className={chipClass} scroll={false}>
          {SORT_LABELS[key]}
        </Link>
      ))}
    </nav>
  );
}

export function ForumSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Carregando">
      <Skeleton className="h-10 w-56 rounded-full" />
      <Skeleton className="h-36 rounded-xl" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-28 rounded-xl" />
      ))}
    </div>
  );
}
