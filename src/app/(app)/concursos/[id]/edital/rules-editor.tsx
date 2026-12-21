"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { FormMessage, SubmitButton } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/auth/schemas";
import { ANSWER_FORMATS, type ExamRules } from "@/lib/exams/rules";

type Draft = {
  blocks: { name: string; questions: string; weight: string; format: string; penalty: string; minScore: string }[];
  minTotal: string;
  durationMinutes: string;
  hasDiscursive: boolean;
  discursive: { lines: string; maxScore: string; minScore: string };
  notes: string;
};

const str = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

function toDraft(rules: ExamRules): Draft {
  return {
    blocks: rules.blocks.map((block) => ({
      name: block.name,
      questions: str(block.questions),
      weight: str(block.weight),
      format: block.format,
      penalty: str(block.penalty),
      minScore: str(block.minScore),
    })),
    minTotal: str(rules.minTotal),
    durationMinutes: str(rules.durationMinutes),
    hasDiscursive: Boolean(rules.discursive),
    discursive: {
      lines: str(rules.discursive?.lines),
      maxScore: str(rules.discursive?.maxScore),
      minScore: str(rules.discursive?.minScore),
    },
    notes: rules.notes,
  };
}

function NumberInput({ label, value, onChange, step = "1", id }: { label: string; value: string; onChange: (value: string) => void; step?: string; id: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" inputMode="decimal" min="0" step={step} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

export function RulesEditor({ rules, action, onDone }: { rules: ExamRules; action: (state: FormState, data: FormData) => Promise<FormState>; onDone?: string }) {
  const [state, formAction] = useActionState(action, {});
  const [draft, setDraft] = useState<Draft>(() => toDraft(rules));
  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));
  const setBlock = (index: number, patch: Partial<Draft["blocks"][number]>) =>
    setDraft((current) => ({ ...current, blocks: current.blocks.map((block, i) => (i === index ? { ...block, ...patch } : block)) }));

  const payload = JSON.stringify({
    blocks: draft.blocks,
    minTotal: draft.minTotal,
    durationMinutes: draft.durationMinutes,
    discursive: draft.hasDiscursive ? draft.discursive : null,
    notes: draft.notes,
  });

  return (
    <form action={formAction} className="grid gap-5">
      <input type="hidden" name="rules" value={payload} />
      <div className="grid gap-3">
        {draft.blocks.length === 0 && <p className="text-sm text-muted-foreground">Nenhum bloco. Adicione um para cada parte da prova (ex.: conhecimentos básicos, específicos).</p>}
        {draft.blocks.map((block, index) => (
          <fieldset key={index} className="grid gap-3 rounded-lg border p-4">
            <legend className="px-1 text-sm font-semibold">Bloco {index + 1}</legend>
            <div className="grid gap-1.5">
              <Label htmlFor={`b${index}-name`}>Nome</Label>
              <Input id={`b${index}-name`} value={block.name} maxLength={80} placeholder="Ex.: Conhecimentos específicos" onChange={(event) => setBlock(index, { name: event.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <NumberInput id={`b${index}-q`} label="Questões" value={block.questions} onChange={(value) => setBlock(index, { questions: value })} />
              <NumberInput id={`b${index}-w`} label="Peso" step="0.01" value={block.weight} onChange={(value) => setBlock(index, { weight: value })} />
              <NumberInput id={`b${index}-p`} label="Desconto por erro" step="0.01" value={block.penalty} onChange={(value) => setBlock(index, { penalty: value })} />
              <NumberInput id={`b${index}-m`} label="Mínimo (pontos)" step="0.01" value={block.minScore} onChange={(value) => setBlock(index, { minScore: value })} />
            </div>
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
              <div className="grid gap-1.5">
                <Label htmlFor={`b${index}-f`}>Formato</Label>
                <NativeSelect id={`b${index}-f`} value={block.format} onChange={(event) => setBlock(index, { format: event.target.value })}>
                  {Object.entries(ANSWER_FORMATS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <Button type="button" variant="ghost" onClick={() => set({ blocks: draft.blocks.filter((_, i) => i !== index) })}>
                <Trash2 aria-hidden /> Remover bloco
              </Button>
            </div>
          </fieldset>
        ))}
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() =>
            set({ blocks: [...draft.blocks, { name: "", questions: "", weight: "1", format: draft.blocks.at(-1)?.format ?? "multiple_choice", penalty: "0", minScore: "" }] })
          }
        >
          <Plus aria-hidden /> Adicionar bloco
        </Button>
        <p className="text-sm text-muted-foreground">
          Desconto por erro: quanto do peso de uma questão um erro tira. No Cebraspe (um errado anula um certo) é 1; sem desconto, 0.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <NumberInput id="minTotal" label="Mínimo no total (pontos)" step="0.01" value={draft.minTotal} onChange={(value) => set({ minTotal: value })} />
        <NumberInput id="duration" label="Duração (minutos)" value={draft.durationMinutes} onChange={(value) => set({ durationMinutes: value })} />
      </div>

      <div className="grid gap-3">
        <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="size-4 accent-primary" checked={draft.hasDiscursive} onChange={(event) => set({ hasDiscursive: event.target.checked })} />
          Tem prova discursiva
        </label>
        {draft.hasDiscursive && (
          <div className="grid grid-cols-3 gap-3">
            <NumberInput id="d-lines" label="Linhas" value={draft.discursive.lines} onChange={(value) => set({ discursive: { ...draft.discursive, lines: value } })} />
            <NumberInput id="d-max" label="Nota máxima" step="0.01" value={draft.discursive.maxScore} onChange={(value) => set({ discursive: { ...draft.discursive, maxScore: value } })} />
            <NumberInput id="d-min" label="Nota mínima" step="0.01" value={draft.discursive.minScore} onChange={(value) => set({ discursive: { ...draft.discursive, minScore: value } })} />
          </div>
        )}
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="notes">Observações</Label>
        <Textarea id="notes" value={draft.notes} maxLength={2000} placeholder="Ex.: eliminado quem zerar qualquer disciplina." onChange={(event) => set({ notes: event.target.value })} />
      </div>

      <FormMessage state={state} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {onDone && (
          <Button variant="ghost" asChild>
            <a href={onDone}>Voltar</a>
          </Button>
        )}
        <SubmitButton pendingText="Salvando…">Salvar regras</SubmitButton>
      </div>
    </form>
  );
}
