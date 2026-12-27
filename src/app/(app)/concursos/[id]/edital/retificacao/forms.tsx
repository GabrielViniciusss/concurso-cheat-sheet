"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { FormMessage, SubmitButton, TextareaField } from "@/components/forms";
import { PdfUpload } from "@/components/pdf-upload";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

const NOTE_HINT = "Em poucas palavras, para quem estuda este concurso. Ex.: “Prorrogadas as inscrições e incluído tópico de LGPD”.";

/** "Also read the other cargos": shown when the concurso has more than one; each cargo is one more AI reading. */
function AllRolesField({ others }: { others: number }) {
  if (others < 1) return null;
  return (
    <label className="flex min-h-10 items-start gap-2 text-[0.95rem]">
      <input type="checkbox" name="allRoles" defaultChecked className="mt-1 size-4 accent-primary" />
      <span>
        <span className="font-medium">
          {others === 1 ? "Ler também o outro cargo do concurso" : `Ler também os outros ${others} cargos do concurso`}
        </span>
        <span className="block text-sm text-muted-foreground">
          Só os que o novo PDF traz com o mesmo nome. Cada cargo é uma leitura a mais e conta na sua cota de IA; se a cota
          acabar no meio, os que faltarem você ajusta à mão.
        </span>
      </span>
    </label>
  );
}

export function StartRetificationForm({ action, userId, aiOn, otherRoles }: { action: Action; userId: string; aiOn: boolean; otherRoles: number }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-5 rounded-xl border bg-card p-5 sm:p-6" noValidate>
      <div className="grid gap-1">
        <h3 className="font-heading text-lg font-semibold">Enviar retificação</h3>
        <p className="text-sm text-muted-foreground">
          Envie o PDF da retificação (ou do edital consolidado). Nada muda no concurso até você concluir; ao concluir, quem
          estuda este concurso recebe um aviso com o que mudou.
        </p>
      </div>
      <PdfUpload bucket="editais" userId={userId} name="editalPath" label="Novo PDF do edital" required errors={state.fieldErrors?.editalPath} />
      <TextareaField
        label="O que mudou (opcional)"
        name="note"
        rows={3}
        maxLength={2000}
        defaultValue={state.values?.note}
        hint={NOTE_HINT}
        errors={state.fieldErrors?.note}
      />
      {aiOn ? (
        <div className="grid gap-2">
          <label className="flex min-h-10 items-start gap-2 text-[0.95rem]">
            <input type="checkbox" name="useAi" defaultChecked className="mt-1 size-4 accent-primary" />
            <span>
              <span className="flex items-center gap-1.5 font-medium">
                <Sparkles className="size-4 text-primary" aria-hidden /> Ler o novo PDF com IA e propor as mudanças
              </span>
              <span className="text-sm text-muted-foreground">
                A IA compara datas, regras e conteúdo do seu cargo com o que está cadastrado; você marca o que aplicar.
              </span>
            </span>
          </label>
          <AllRolesField others={otherRoles} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          A IA não está disponível agora: depois de enviar, atualize os dados nas telas de edição e conclua. O site mostra o
          que mudou comparando com os dados de agora.
        </p>
      )}
      <FormMessage state={state} />
      <SubmitButton className="justify-self-start" pendingText="Enviando…">
        Começar a retificação
      </SubmitButton>
    </form>
  );
}

export function ConcludeForm({ action, note, hasChanges }: { action: Action; note: string | null; hasChanges: boolean }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <TextareaField
        label="O que mudou (opcional)"
        name="note"
        id="conclude-note"
        rows={3}
        maxLength={2000}
        defaultValue={note ?? ""}
        hint={NOTE_HINT}
        errors={state.fieldErrors?.note}
      />
      <FormMessage state={state} />
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingText="Concluindo…">Concluir retificação</SubmitButton>
        <p className="text-sm text-muted-foreground">
          {hasChanges
            ? "Registra a nova versão com as mudanças acima e avisa quem estuda este concurso."
            : "Nenhum dado mudou ainda: a versão fica registrada só com o PDF e a nota."}
        </p>
      </div>
    </form>
  );
}

/**
 * Cancel. Edits made during the retificação are already in the concurso: with any, the person must either undo
 * them or publish the version anyway (members would otherwise get them with no version and no notice).
 */
export function CancelForm({
  action,
  conclude,
  hasChanges,
  note,
  children,
}: {
  action: Action;
  conclude: Action;
  hasChanges: boolean;
  note: string | null;
  children?: ReactNode;
}) {
  const [state, formAction] = useActionState(action, {});
  const [concludeState, concludeAction] = useActionState(conclude, {});
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Button variant="outline" onClick={() => setConfirming(true)}>
        Cancelar retificação
      </Button>
    );
  }
  if (!hasChanges) {
    return (
      <form action={formAction} className="grid gap-3 rounded-lg border border-destructive/40 p-4">
        <p className="text-sm">O PDF enviado é apagado e nenhuma versão é registrada. Os dados do concurso não mudaram.</p>
        <FormMessage state={state} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton variant="destructive" pendingText="Cancelando…">
            Cancelar retificação
          </SubmitButton>
          <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
            Voltar
          </Button>
        </div>
      </form>
    );
  }
  return (
    <div className="grid w-full gap-4 rounded-lg border border-destructive/40 p-4">
      <div className="grid gap-1">
        <p className="font-medium">Estas mudanças já estão nos dados do concurso</p>
        <p className="text-sm text-muted-foreground">
          Quem estuda este concurso já as vê. Para não ficarem sem registro, conclua a retificação com elas ou desfaça
          tudo antes de cancelar.
        </p>
      </div>
      {children}
      <FormMessage state={state} />
      <FormMessage state={concludeState} />
      <div className="flex flex-wrap gap-2">
        <form action={concludeAction}>
          <input type="hidden" name="note" value={note ?? ""} />
          <SubmitButton pendingText="Concluindo…">Concluir assim mesmo</SubmitButton>
        </form>
        <form action={formAction}>
          <input type="hidden" name="intent" value="desfazer" />
          <SubmitButton variant="destructive" pendingText="Desfazendo…">
            Desfazer e cancelar
          </SubmitButton>
        </form>
        <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
          Voltar
        </Button>
      </div>
    </div>
  );
}

export function ReadWithAiForm({ action, otherRoles }: { action: Action; otherRoles: number }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3">
      <AllRolesField others={otherRoles} />
      <FormMessage state={state} />
      <SubmitButton variant="outline" className="justify-self-start" pendingText="Preparando a leitura…">
        <Sparkles aria-hidden /> Ler o novo PDF com IA
      </SubmitButton>
    </form>
  );
}
