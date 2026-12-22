"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { BookPlus, Check, Loader2, MessageCircleQuestion, MessagesSquare, Trash2, X } from "lucide-react";
import { ConfirmAction } from "@/components/confirm-action";
import { PublishDoubtForm } from "@/components/forum/post-forms";
import { MarkdownView } from "@/components/materials/markdown-view";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import {
  addDoubtToMaterial,
  decideDoubtProposal,
  deleteDoubt,
  materialsForDoubt,
  type AddToMaterialResult,
  type DecideResult,
} from "@/app/(app)/questoes/doubt-actions";
import { doubtPostBody } from "@/lib/forum/model";
import type { DoubtMaterial } from "@/lib/questions/doubts";
import type { SavedDoubt } from "@/lib/questions/queries";

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Sao_Paulo" });

/** "Suas dúvidas salvas (N)" under a question: they come back every time the person redoes it. */
export function QuestionDoubts({ doubts, shared }: { doubts: SavedDoubt[]; shared: boolean }) {
  if (!doubts.length) return null;
  return (
    <details className="rounded-lg border bg-muted/40 [&[open]>summary]:border-b">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 text-sm font-medium">
        <MessageCircleQuestion className="size-4 text-primary" aria-hidden /> Suas dúvidas salvas ({doubts.length})
      </summary>
      <ul className="grid divide-y">
        {doubts.map((doubt) => (
          <li key={doubt.id} className="p-4">
            <DoubtItem doubt={doubt} publishable={shared} />
          </li>
        ))}
      </ul>
    </details>
  );
}

/**
 * One saved doubt: what was asked, the AI's answer, add to a material, publish in the question's forum (only
 * questions of the shared bank have one), delete.
 */
export function DoubtItem({ doubt, collapsed = false, publishable = false }: { doubt: SavedDoubt; collapsed?: boolean; publishable?: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const answer = <MarkdownView content={doubt.answer} className="text-[0.95rem]" />;
  return (
    <article className="grid gap-3">
      <div className="grid gap-1">
        <p className="font-medium whitespace-pre-wrap">{doubt.question}</p>
        <p className="text-xs text-muted-foreground">Resposta da IA · salva em {dateFormat.format(new Date(doubt.createdAt))}</p>
      </div>
      {collapsed ? (
        <details className="rounded-lg border bg-card p-3 [&[open]>summary]:mb-2">
          <summary className="cursor-pointer text-sm font-medium">Ver a resposta</summary>
          {answer}
        </details>
      ) : (
        <div className="rounded-lg border bg-card p-3">{answer}</div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
          <BookPlus aria-hidden /> Adicionar a um material
        </Button>
        {publishable && (
          <Button type="button" variant="outline" onClick={() => setPublishing((v) => !v)} aria-expanded={publishing}>
            <MessagesSquare aria-hidden /> Publicar no fórum da questão
          </Button>
        )}
        <ConfirmAction
          action={async () => {
            const result = await deleteDoubt(doubt.id);
            if (!result.error) router.refresh();
          }}
          trigger={
            <>
              <Trash2 aria-hidden /> Excluir
            </>
          }
          title="Excluir esta dúvida?"
          description="A pergunta e a resposta salvas somem. O que você já acrescentou a um material continua lá."
          confirm="Excluir dúvida"
          pending="Excluindo…"
        />
      </div>
      {adding && <AddToMaterial doubtId={doubt.id} onClose={() => setAdding(false)} />}
      {publishing && <PublishDoubtForm doubtId={doubt.id} defaultBody={doubtPostBody(doubt)} onClose={() => setPublishing(false)} />}
    </article>
  );
}

function AddToMaterial({ doubtId, onClose }: { doubtId: string; onClose: () => void }) {
  const id = useId();
  const [materials, setMaterials] = useState<DoubtMaterial[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [chosen, setChosen] = useState("");
  const [result, setResult] = useState<AddToMaterialResult | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    materialsForDoubt()
      .then((list) => {
        if (!active) return;
        setMaterials(list);
        setChosen(list[0]?.id ?? "");
      })
      .catch(() => active && setLoadError(true));
    return () => {
      active = false;
    };
  }, []);

  if (result && "kind" in result && result.kind === "proposal") {
    return <DoubtProposal proposalId={result.proposalId} materialTitle={result.materialTitle} text={result.text} onClose={onClose} />;
  }

  return (
    <section aria-label="Adicionar a um material" className="grid gap-3 rounded-lg border border-dashed p-3">
      {loadError ? (
        <p className="text-sm text-destructive" role="alert">
          Não deu para carregar seus materiais. Tente de novo.
        </p>
      ) : materials === null ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Carregando seus materiais…
        </p>
      ) : materials.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Você ainda não tem material de texto ou anotação.{" "}
          <Link href="/materiais/novo" className="font-medium text-primary underline underline-offset-4">
            Criar um material
          </Link>
        </p>
      ) : result && "kind" in result && result.kind === "request" ? (
        <p className="text-sm" role="status">
          {result.message}
        </p>
      ) : (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!chosen) return;
            startTransition(async () => setResult(await addDoubtToMaterial(doubtId, chosen)));
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-material`}>Material</Label>
            <NativeSelect id={`${id}-material`} value={chosen} onChange={(e) => setChosen(e.target.value)}>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                  {m.global ? " (compartilhado)" : m.kind === "note" ? " (anotação)" : ""}
                </option>
              ))}
            </NativeSelect>
            <p className="text-xs text-muted-foreground">
              A explicação entra no fim do material, sem mudar o que já está lá. Material compartilhado vai para o administrador aprovar.
            </p>
          </div>
          {result && "error" in result && (
            <p className="text-sm text-destructive" role="alert">
              {result.error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending || !chosen} aria-busy={pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden />} Propor acréscimo
            </Button>
            <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
              Cancelar
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

function DoubtProposal({ proposalId, materialTitle, text, onClose }: { proposalId: string; materialTitle: string; text: string; onClose: () => void }) {
  const [decision, setDecision] = useState<DecideResult | null>(null);
  const [pending, startTransition] = useTransition();
  const decided = decision?.status !== undefined;
  const decide = (accept: boolean) => startTransition(async () => setDecision(await decideDoubtProposal(proposalId, accept)));

  return (
    <section
      aria-label={`Proposta: acrescentar a ${materialTitle}`}
      className="grid gap-3 rounded-xl border-2 border-dashed bg-highlight/15 p-4 data-[decided=true]:border-solid data-[decided=true]:bg-card"
      data-decided={decided}
    >
      <div>
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Proposta · Acréscimo a um material</p>
        <h3 className="font-semibold">Acrescentar a dúvida a “{materialTitle}”</h3>
        <p className="text-sm text-muted-foreground">Entra no fim do material, numa versão nova. Nada do que já está lá muda.</p>
      </div>
      <details className="rounded-lg border bg-card p-3 [&[open]>summary]:mb-2">
        <summary className="cursor-pointer text-sm font-medium">Ver o texto que entra</summary>
        <MarkdownView content={text} className="text-[0.95rem]" />
      </details>
      {decision?.error && (
        <p className="text-sm text-destructive" role="alert">
          {decision.error}
        </p>
      )}
      {decision?.message && (
        <p className="text-sm" role="status">
          {decision.message}{" "}
          {decision.href && (
            <Link href={decision.href} className="font-medium text-primary underline underline-offset-4">
              Abrir o material
            </Link>
          )}
        </p>
      )}
      {decided ? (
        <div>
          <Button type="button" variant="ghost" onClick={onClose}>
            Fechar
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => decide(true)} disabled={pending} aria-busy={pending}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />} Aceitar
          </Button>
          <Button type="button" variant="outline" onClick={() => decide(false)} disabled={pending}>
            <X aria-hidden /> Recusar
          </Button>
        </div>
      )}
    </section>
  );
}
