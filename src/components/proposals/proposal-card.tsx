"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";
import { Check, Loader2, Pencil, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PROPOSAL_KINDS, type ProposalKind } from "@/lib/proposals/schemas";
import { cn } from "@/lib/utils";

// A proposal from the AI: what it would change, and Aceitar / Recusar (regra 2: nothing changes before accepting).

export type ProposalState = { error?: string; message?: string; href?: string };

export type CardProposal = {
  id: string;
  kind: ProposalKind;
  title: string;
  summary: string;
  status: "pending" | "accepted" | "rejected";
  result: { href?: string; message?: string } | null;
  preview: ReactNode;
};

export function ProposalCard({
  proposal,
  action: decide,
  onAdjust,
}: {
  proposal: CardProposal;
  action: (prev: ProposalState, formData: FormData) => Promise<ProposalState>;
  onAdjust?: (title: string) => void;
}) {
  const [state, action, pending] = useActionState<ProposalState, FormData>(decide, {});
  const decided = proposal.status !== "pending";
  const href = state.href ?? proposal.result?.href;
  const message = state.message ?? proposal.result?.message;

  return (
    <section
      aria-label={`Proposta: ${proposal.title}`}
      className={cn("grid gap-3 rounded-xl border-2 border-dashed bg-highlight/15 p-4", decided && "border-solid bg-card")}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">Proposta · {PROPOSAL_KINDS[proposal.kind].label}</Badge>
        {proposal.status === "accepted" && <Badge>Aceita</Badge>}
        {proposal.status === "rejected" && <Badge variant="secondary">Recusada</Badge>}
      </div>
      <div>
        <h3 className="font-semibold">{proposal.title}</h3>
        {proposal.summary && <p className="text-sm text-muted-foreground">{proposal.summary}</p>}
      </div>
      {proposal.preview}
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      {message && (
        <p className="text-sm">
          {message}{" "}
          {href && proposal.status !== "rejected" && (
            <Link href={href} className="font-medium text-primary underline underline-offset-4">
              Abrir
            </Link>
          )}
        </p>
      )}
      {!decided && (
        <form action={action} className="flex flex-wrap gap-2">
          <Button type="submit" name="decision" value="accept" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />} Aceitar
          </Button>
          <Button type="submit" name="decision" value="reject" variant="outline" disabled={pending}>
            <X aria-hidden /> Recusar
          </Button>
          {onAdjust && (
            <Button type="button" variant="ghost" onClick={() => onAdjust(proposal.title)} disabled={pending}>
              <Pencil aria-hidden /> Pedir ajuste
            </Button>
          )}
        </form>
      )}
    </section>
  );
}
