"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Play } from "lucide-react";
import { Field, FormMessage, SelectField, SubmitButton, TextareaField } from "@/components/forms";
import { PdfUpload } from "@/components/pdf-upload";
import type { FormState } from "@/lib/auth/schemas";
import { ANSWER_FORMATS, formatDuration } from "@/lib/exams/rules";
import { blockCounts, scaledDuration, type MockSize } from "@/lib/mocks/build";
import { cn } from "@/lib/utils";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;
type Format = "multiple_choice" | "true_false";

function Checkbox({ name, value, checked, defaultChecked, onChange, children }: { name: string; value?: string; checked?: boolean; defaultChecked?: boolean; onChange?: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-muted">
      <input
        type="checkbox"
        name={name}
        value={value}
        checked={checked}
        defaultChecked={defaultChecked}
        onChange={onChange ? (e) => onChange(e.target.checked) : undefined}
        className="size-5 shrink-0 accent-primary"
      />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

function Radio({ name, value, checked, onChange, children }: { name: string; value: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-card px-3 py-2.5 hover:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
        checked && "border-primary bg-primary/5",
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="mt-1 size-4 shrink-0 accent-primary" />
      <span className="grid min-w-0 gap-0.5">{children}</span>
    </label>
  );
}

/** Timer on or off, and the minutes. `suggested` follows the size until the person types their own. */
function TimerFields({ suggested, state }: { suggested: number | null; state: FormState }) {
  const [on, setOn] = useState(state.values ? state.values.timer === "on" : suggested !== null);
  const [typed, setTyped] = useState<string | null>(state.values?.duration ?? null);
  const value = typed ?? (suggested ? String(suggested) : "");
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">Cronômetro</legend>
      <Checkbox name="timer" checked={on} onChange={setOn}>
        Com cronômetro
      </Checkbox>
      {on && (
        <Field
          label="Tempo (minutos)"
          name="duration"
          type="number"
          inputMode="numeric"
          min={1}
          max={1440}
          value={value}
          onChange={(e) => setTyped(e.target.value)}
          errors={state.fieldErrors?.duration}
          hint={Number(value) > 0 ? formatDuration(Number(value)) : "De 1 a 1440 minutos."}
          className="max-w-xs"
        />
      )}
    </fieldset>
  );
}

export type BankFormRules = {
  blocks: { name: string; questions: number; format: Format; weight: number; penalty: number; minScore: number | null }[];
  minTotal: number | null;
  durationMinutes: number | null;
};

/** From the bank, by the concurso's rules: size, timer, and which edital disciplines feed each block. */
export function BankMockForm({ action, rules, disciplines, defaults, banca }: { action: Action; rules: BankFormRules; disciplines: string[]; defaults: string[][]; banca: string | null }) {
  const [state, formAction] = useActionState(action, {});
  const withRules = rules.blocks.length > 0;
  const full = rules.blocks.reduce((sum, b) => sum + b.questions, 0);
  const [sizeKind, setSizeKind] = useState<"full" | "reduced">(state.values?.size === "reduced" ? "reduced" : "full");
  const [reduced, setReduced] = useState(state.values?.questions ?? String(Math.min(full, Math.max(10, Math.round(full / 4)))));
  const [format, setFormat] = useState<Format>((state.values?.format as Format) || "multiple_choice");
  const [penaltyTouched, setPenaltyTouched] = useState(false);
  const [penalty, setPenalty] = useState(state.values ? state.values.penalty === "on" : false);
  const [customCount, setCustomCount] = useState(state.values?.customQuestions ?? "20");

  const size: MockSize = sizeKind === "full" ? { kind: "full" } : { kind: "reduced", questions: Number(reduced) || 0 };
  const counts = withRules ? blockCounts(rules.blocks, size) : [];
  const total = counts.reduce((sum, n) => sum + n, 0);
  const suggested = withRules ? scaledDuration(rules.durationMinutes, full, total) : null;

  return (
    <form action={formAction} className="grid gap-6">
      <Field label="Nome (opcional)" name="title" defaultValue={state.values?.title} errors={state.fieldErrors?.title} placeholder="Ex.: Simulado 1" maxLength={200} />

      {withRules ? (
        <>
          <input type="hidden" name="blocks" value={rules.blocks.length} />
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Tamanho</legend>
            <Radio name="size" value="full" checked={sizeKind === "full"} onChange={() => setSizeKind("full")}>
              <span className="font-medium">Completo</span>
              <span className="text-sm text-muted-foreground">
                {full} questões{rules.durationMinutes ? `, ${formatDuration(rules.durationMinutes)}` : ""}, como no edital
              </span>
            </Radio>
            <Radio name="size" value="reduced" checked={sizeKind === "reduced"} onChange={() => setSizeKind("reduced")}>
              <span className="font-medium">Reduzido</span>
              <span className="text-sm text-muted-foreground">Mesma proporção entre os blocos, com menos questões e tempo proporcional</span>
            </Radio>
            {sizeKind === "reduced" && (
              <Field
                label="Quantas questões"
                name="questions"
                type="number"
                inputMode="numeric"
                min={1}
                max={full}
                value={reduced}
                onChange={(e) => setReduced(e.target.value)}
                errors={state.fieldErrors?.questions}
                className="max-w-xs"
              />
            )}
          </fieldset>

          <fieldset className="grid gap-3">
            <legend className="mb-1 text-sm font-medium">Matérias de cada bloco</legend>
            <p className="text-sm text-muted-foreground">
              As questões do bloco são divididas entre as matérias marcadas
              {banca ? ` pelo que mais cai na ${banca} (perfil da banca)` : ""}
              {banca ? "; sem perfil, " : " "}
              pelo número de tópicos de cada uma no edital.
            </p>
            {disciplines.length === 0 && (
              <p className="rounded-lg border bg-highlight/20 p-3 text-sm">
                O edital deste concurso ainda não tem conteúdo programático: as questões virão de qualquer matéria, no formato de cada bloco.
              </p>
            )}
            {rules.blocks.map((block, i) => (
              <fieldset key={i} className="grid gap-1 rounded-xl border bg-card p-3">
                <legend className="px-1 font-medium">
                  {block.name}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    · {counts[i]} {counts[i] === 1 ? "questão" : "questões"} · {ANSWER_FORMATS[block.format]}
                  </span>
                </legend>
                {disciplines.length > 0 ? (
                  <div className="grid gap-0.5 sm:grid-cols-2">
                    {disciplines.map((d) => (
                      <Checkbox key={d} name={`block-${i}`} value={d} defaultChecked={(defaults[i] ?? []).includes(d)}>
                        {d}
                      </Checkbox>
                    ))}
                  </div>
                ) : (
                  <p className="px-1 text-sm text-muted-foreground">Qualquer matéria.</p>
                )}
                {disciplines.length > 0 && rules.blocks.length > 1 && !(defaults[i] ?? []).length && (
                  <p className="px-1 text-sm text-muted-foreground">Marque as matérias deste bloco.</p>
                )}
              </fieldset>
            ))}
          </fieldset>
        </>
      ) : (
        <fieldset className="grid gap-4">
          <legend className="mb-1 text-sm font-medium">Prova</legend>
          <p className="text-sm text-muted-foreground">
            Este concurso não tem as regras da prova (blocos, pesos, mínimos). Escolha o formato e o tamanho; dá para cadastrar as regras em
            “Editar concurso”.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Número de questões"
              name="customQuestions"
              type="number"
              inputMode="numeric"
              min={1}
              max={500}
              value={customCount}
              onChange={(e) => setCustomCount(e.target.value)}
              errors={state.fieldErrors?.customQuestions}
            />
            <SelectField
              label="Formato"
              name="format"
              value={format}
              onChange={(e) => {
                const next = e.target.value as Format;
                setFormat(next);
                if (!penaltyTouched) setPenalty(next === "true_false");
              }}
              errors={state.fieldErrors?.format}
            >
              <option value="multiple_choice">{ANSWER_FORMATS.multiple_choice}</option>
              <option value="true_false">{ANSWER_FORMATS.true_false}</option>
            </SelectField>
          </div>
          <Checkbox
            name="penalty"
            checked={penalty}
            onChange={(v) => {
              setPenaltyTouched(true);
              setPenalty(v);
            }}
          >
            Desconto por erro (um errado anula um certo)
          </Checkbox>
          {disciplines.length > 0 && (
            <fieldset className="grid gap-1 rounded-xl border bg-card p-3">
              <legend className="px-1 font-medium">Matérias</legend>
              <input type="hidden" name="blocks" value={1} />
              <div className="grid gap-0.5 sm:grid-cols-2">
                {disciplines.map((d) => (
                  <Checkbox key={d} name="block-0" value={d} defaultChecked>
                    {d}
                  </Checkbox>
                ))}
              </div>
            </fieldset>
          )}
        </fieldset>
      )}

      <TimerFields key={withRules ? `${sizeKind}` : "custom"} suggested={suggested} state={state} />

      <FormMessage state={state} />
      <div>
        <SubmitButton size="lg" pendingText="Montando o simulado…">
          Montar simulado
        </SubmitButton>
      </div>
    </form>
  );
}

/** Answer sheet beside the person's own PDF (a prova the bank does not have). */
export function SheetMockForm({ action, userId }: { action: Action; userId: string }) {
  const [state, formAction] = useActionState(action, {});
  const [format, setFormat] = useState<Format>((state.values?.format as Format) || "multiple_choice");
  const [penalty, setPenalty] = useState(state.values?.penalty ?? "0");
  const [penaltyTouched, setPenaltyTouched] = useState(false);
  return (
    <form action={formAction} className="grid gap-6">
      <PdfUpload
        bucket="simulados"
        userId={userId}
        name="path"
        label="PDF da prova"
        hint="Até 50 MB. Fica só com você."
        required
        errors={state.fieldErrors?.path}
      />
      <Field label="Nome (opcional)" name="title" defaultValue={state.values?.title} placeholder="Ex.: TRF 2024 — Técnico" maxLength={200} errors={state.fieldErrors?.title} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label="Número de questões"
          name="questions"
          type="number"
          inputMode="numeric"
          min={1}
          max={500}
          defaultValue={state.values?.questions}
          required
          errors={state.fieldErrors?.questions}
        />
        <SelectField
          label="Formato"
          name="format"
          value={format}
          onChange={(e) => {
            const next = e.target.value as Format;
            setFormat(next);
            if (!penaltyTouched) setPenalty(next === "true_false" ? "1" : "0");
          }}
          errors={state.fieldErrors?.format}
        >
          <option value="multiple_choice">{ANSWER_FORMATS.multiple_choice}</option>
          <option value="true_false">{ANSWER_FORMATS.true_false}</option>
        </SelectField>
        <Field
          label="Desconto por erro"
          name="penalty"
          type="number"
          inputMode="decimal"
          step="0.25"
          min={0}
          max={10}
          value={penalty}
          onChange={(e) => {
            setPenaltyTouched(true);
            setPenalty(e.target.value);
          }}
          errors={state.fieldErrors?.penalty}
          hint="1 = um errado anula um certo; 0 = erro não desconta."
        />
      </div>
      <TextareaField
        label="Gabarito (opcional)"
        name="key"
        rows={3}
        defaultValue={state.values?.key}
        errors={state.fieldErrors?.key}
        hint="Pode deixar para depois de terminar. Aceita “CEECE…”, “ABDCE…” ou numerado (“1 C”, “2-E”); X para anulada."
      />
      <TimerFields suggested={180} state={state} />
      <FormMessage state={state} />
      <div>
        <SubmitButton size="lg" pendingText="Criando…">
          Criar folha de respostas
        </SubmitButton>
      </div>
    </form>
  );
}

export type PriorExamChoice = { id: string; label: string; format: Format; questions: number; highest: number };
export type ConcursoChoice = { id: string; label: string; durationMinutes: number | null };

/**
 * A prior exam as a simulado: questions on screen, or the answer sheet beside the booklet. Either the exam or the
 * concurso is fixed by the page (the prova page fixes the exam; the concurso page fixes the concurso).
 */
export function PriorMockForm({
  action,
  exams,
  concursos,
  defaultExam,
  defaultConcurso,
}: {
  action: Action;
  exams: PriorExamChoice[];
  concursos: ConcursoChoice[];
  defaultExam?: string;
  defaultConcurso?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const [examId, setExamId] = useState(state.values?.priorExamId ?? defaultExam ?? exams[0]?.id ?? "");
  const [concursoId, setConcursoId] = useState(state.values?.userExamId ?? defaultConcurso ?? concursos[0]?.id ?? "");
  const exam = exams.find((e) => e.id === examId);
  const concurso = concursos.find((c) => c.id === concursoId);
  const [mode, setMode] = useState<"questions" | "sheet">((state.values?.mode as "questions" | "sheet") || (exam && exam.questions === 0 ? "sheet" : "questions"));
  const [penalty, setPenalty] = useState<string | null>(state.values?.penalty ?? null);
  const shownPenalty = penalty ?? (exam?.format === "true_false" ? "1" : "0");

  return (
    <form action={formAction} className="grid gap-5">
      {exams.length > 1 ? (
        <SelectField label="Prova" name="priorExamId" value={examId} onChange={(e) => setExamId(e.target.value)} errors={state.fieldErrors?.priorExamId}>
          {exams.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label}
            </option>
          ))}
        </SelectField>
      ) : (
        <input type="hidden" name="priorExamId" value={examId} />
      )}
      {concursos.length > 1 ? (
        <SelectField label="Para qual concurso" name="userExamId" value={concursoId} onChange={(e) => setConcursoId(e.target.value)} errors={state.fieldErrors?.userExamId}>
          {concursos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </SelectField>
      ) : (
        <input type="hidden" name="userExamId" value={concursoId} />
      )}

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Como fazer</legend>
        <Radio name="mode" value="questions" checked={mode === "questions"} onChange={() => setMode("questions")}>
          <span className="font-medium">Questões na tela</span>
          <span className="text-sm text-muted-foreground">
            {exam?.questions ? `As ${exam.questions} questões do banco, na ordem da prova.` : "Esta prova não tem questões no banco."}
          </span>
        </Radio>
        <Radio name="mode" value="sheet" checked={mode === "sheet"} onChange={() => setMode("sheet")}>
          <span className="font-medium">Folha de respostas ao lado do PDF</span>
          <span className="text-sm text-muted-foreground">Você lê o caderno original e marca as respostas; a correção usa o gabarito do banco.</span>
        </Radio>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Desconto por erro"
          name="penalty"
          type="number"
          inputMode="decimal"
          step="0.25"
          min={0}
          max={10}
          value={shownPenalty}
          onChange={(e) => setPenalty(e.target.value)}
          errors={state.fieldErrors?.penalty}
          hint="1 = um errado anula um certo (Cebraspe); 0 = erro não desconta."
        />
        {mode === "sheet" && (
          <Field
            label="Número de questões"
            name="questions"
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            key={examId}
            defaultValue={state.values?.questions ?? (exam?.highest ? String(exam.highest) : "")}
            errors={state.fieldErrors?.questions}
            hint="Da folha de respostas; vem do número da última questão da prova."
          />
        )}
      </div>

      <TimerFields key={concursoId} suggested={concurso?.durationMinutes ?? null} state={state} />
      <FormMessage state={state} />
      <div>
        <SubmitButton pendingText="Preparando…">
          <Play aria-hidden /> Criar simulado
        </SubmitButton>
      </div>
    </form>
  );
}
