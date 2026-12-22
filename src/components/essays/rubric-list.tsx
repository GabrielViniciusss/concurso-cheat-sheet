import { formatScore, rubricTotal, type Rubric } from "@/lib/essays/model";

export function RubricList({ rubric }: { rubric: Rubric }) {
  return (
    <div className="grid gap-2">
      <ol className="grid gap-2">
        {rubric.map((item, i) => (
          <li key={i} className="grid gap-0.5 rounded-lg border bg-card px-3 py-2">
            <p className="flex items-baseline justify-between gap-3 font-medium">
              <span>{item.criterio}</span>
              <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{formatScore(item.pontos)} pts</span>
            </p>
            {item.descricao && <p className="text-sm text-muted-foreground">{item.descricao}</p>}
          </li>
        ))}
      </ol>
      <p className="text-sm text-muted-foreground">Total: {formatScore(rubricTotal(rubric))} pontos</p>
    </div>
  );
}
