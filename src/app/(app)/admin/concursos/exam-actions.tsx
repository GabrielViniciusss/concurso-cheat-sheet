"use client";

import { useActionState } from "react";
import { BellRing, Library } from "lucide-react";
import { toast } from "sonner";
import { FormMessage, SubmitButton } from "@/components/forms";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";

type Action = () => Promise<FormState>;

// The row may leave the page in the same render that brings the result (a published concurso is no longer private),
// so the success toast fires from the action itself, not from an effect.
function withToast(action: Action): (state: FormState) => Promise<FormState> {
  return async () => {
    const result = await action();
    if (result.success) toast.success(result.success);
    return result;
  };
}

export function PublishExamButton({ action, title, catalogTitle }: { action: Action; title: string; catalogTitle: string | null }) {
  const [state, formAction] = useActionState(withToast(action), {});
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant={catalogTitle ? "outline" : "default"}>
          <Library aria-hidden /> Publicar
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Publicar “{title}” no catálogo?</AlertDialogTitle>
          <AlertDialogDescription>
            Qualquer pessoa com conta passa a ver e a poder entrar neste concurso, que aparece no Radar se as inscrições
            estiverem abertas. Daqui em diante, só a administração edita. Um pedido pendente para ele é aprovado junto.
            {catalogTitle ? ` Atenção: o catálogo já tem “${catalogTitle}”, que parece ser o mesmo concurso.` : ""}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormMessage state={{ error: state.error }} />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <form action={formAction}>
            <SubmitButton pendingText="Publicando…" className="w-full">
              Publicar
            </SubmitButton>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function NotifyDuplicateButton({ action }: { action: Action }) {
  const [state, formAction] = useActionState(withToast(action), {});
  return (
    <form action={formAction} className="grid gap-2">
      <SubmitButton pendingText="Enviando…">
        <BellRing aria-hidden /> Avisar para entrar no do catálogo
      </SubmitButton>
      <FormMessage state={{ error: state.error }} />
    </form>
  );
}
