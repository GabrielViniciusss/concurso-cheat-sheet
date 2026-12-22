"use client";

import { useId, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatScore } from "@/lib/essays/model";

type Row = { key: number; criterio: string; pontos: string; descricao: string };

let next = 0;
const blank = (): Row => ({ key: next++, criterio: "", pontos: "", descricao: "" });

// Espelho as a list of criteria; sent as JSON in one hidden field.
export function RubricEditor({
  name,
  initial,
  maxScore,
  errors,
}: {
  name: string;
  initial: { criterio: string; pontos: number | string; descricao: string }[];
  maxScore: string;
  errors?: string[];
}) {
  const [rows, setRows] = useState<Row[]>(() => initial.map((r) => ({ key: next++, criterio: r.criterio, pontos: String(r.pontos), descricao: r.descricao })));
  const id = useId();
  const sum = rows.reduce((s, r) => s + (Number(r.pontos.replace(",", ".")) || 0), 0);
  const max = Number(maxScore.replace(",", "."));
  const update = (key: number, patch: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const payload = rows.map(({ criterio, pontos, descricao }) => ({ criterio, pontos: pontos.replace(",", "."), descricao }));

  return (
    <fieldset className="grid gap-3" aria-describedby={`${id}-hint`}>
      <legend className="text-sm font-medium">Espelho de correção (opcional)</legend>
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">
        Os critérios que o corretor procura, com os pontos de cada um. Sem espelho, a correção com IA cria os critérios no padrão da banca.
      </p>
      <input type="hidden" name={name} value={JSON.stringify(payload)} />
      {rows.length > 0 && (
        <ol className="grid gap-3">
          {rows.map((row, i) => (
            <li key={row.key} className="grid gap-2 rounded-lg border bg-card p-3 sm:grid-cols-[1fr_7rem_auto] sm:items-end">
              <div className="grid gap-1.5">
                <Label htmlFor={`${id}-c-${row.key}`}>Critério {i + 1}</Label>
                <Input id={`${id}-c-${row.key}`} value={row.criterio} maxLength={200} onChange={(e) => update(row.key, { criterio: e.target.value })} placeholder="Ex.: Conceito de controle externo" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`${id}-p-${row.key}`}>Pontos</Label>
                <Input id={`${id}-p-${row.key}`} value={row.pontos} inputMode="decimal" onChange={(e) => update(row.key, { pontos: e.target.value })} placeholder="2,5" />
              </div>
              <Button type="button" variant="ghost" size="icon" aria-label={`Remover critério ${i + 1}`} onClick={() => setRows((list) => list.filter((r) => r.key !== row.key))}>
                <Trash2 aria-hidden />
              </Button>
              <div className="grid gap-1.5 sm:col-span-3">
                <Label htmlFor={`${id}-d-${row.key}`}>O que o corretor procura</Label>
                <Textarea id={`${id}-d-${row.key}`} value={row.descricao} rows={2} maxLength={2000} onChange={(e) => update(row.key, { descricao: e.target.value })} />
              </div>
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" onClick={() => setRows((list) => (list.length >= 20 ? list : [...list, blank()]))} disabled={rows.length >= 20}>
          <Plus aria-hidden /> Adicionar critério
        </Button>
        {rows.length > 0 && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Soma: {formatScore(sum)} pontos
            {max > 0 && Math.abs(sum - max) > 0.01 && <> · <span className="rounded-sm bg-highlight/70 px-1 text-highlight-foreground">diferente da nota máxima ({formatScore(max)})</span></>}
          </p>
        )}
      </div>
      {errors?.length ? <p className="text-sm text-destructive">{errors[0]}</p> : null}
    </fieldset>
  );
}
