import Link from "next/link";
import { FileText, Link2, NotebookPen, ScrollText, Share2, Sparkles, type LucideIcon } from "lucide-react";
import { MATERIAL_KINDS, type MaterialKind, type MaterialListItem } from "@/lib/materials/queries";
import { formatDateTime } from "@/lib/dates";
import { Badge } from "@/components/ui/badge";

export const KIND_ICONS: Record<MaterialKind, LucideIcon> = {
  markdown: ScrollText,
  pdf: FileText,
  link: Link2,
  note: NotebookPen,
};

export function MaterialList({ items, timezone, actions }: { items: MaterialListItem[]; timezone: string; actions?: (item: MaterialListItem) => React.ReactNode }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {items.map((item) => {
        const Icon = KIND_ICONS[item.kind];
        return (
          <li key={item.id} className="relative flex gap-3 rounded-xl border bg-card p-4 transition-colors focus-within:border-ring hover:border-ring/60">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground" aria-hidden>
              <Icon className="size-4.5" />
            </span>
            <div className="grid min-w-0 flex-1 gap-1">
              <Link href={`/materiais/${item.id}`} className="font-semibold after:absolute after:inset-0 hover:underline focus-visible:outline-none">
                {item.title}
              </Link>
              <p className="text-sm text-muted-foreground">
                {MATERIAL_KINDS[item.kind].label} · atualizado {formatDateTime(item.updatedAt, timezone)}
              </p>
              {(item.exams.length > 0 || !item.reviewed || item.sharedBy) && (
                <div className="flex flex-wrap gap-1.5">
                  {item.sharedBy && (
                    <Badge variant="outline">
                      <Share2 aria-hidden /> De {item.sharedBy}
                    </Badge>
                  )}
                  {!item.reviewed && (
                    <Badge className="bg-highlight text-highlight-foreground">
                      <Sparkles aria-hidden /> Gerado por IA, não revisado
                    </Badge>
                  )}
                  {item.exams.map((exam) => (
                    <Badge key={exam.id} variant="secondary">
                      {exam.title}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
            {actions && <div className="relative z-10 flex shrink-0 items-start">{actions(item)}</div>}
          </li>
        );
      })}
    </ul>
  );
}

export function NewMaterialLinks({ userExamId }: { userExamId?: string }) {
  const suffix = userExamId ? `&concurso=${userExamId}` : "";
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(MATERIAL_KINDS) as MaterialKind[]).map((kind) => {
        const Icon = KIND_ICONS[kind];
        return (
          <Link
            key={kind}
            href={`/materiais/novo?tipo=${kind}${suffix}`}
            className="inline-flex h-10 items-center gap-2 rounded-lg border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted"
          >
            <Icon className="size-4 text-primary" aria-hidden />
            {MATERIAL_KINDS[kind].label}
          </Link>
        );
      })}
    </div>
  );
}
