"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Bot } from "lucide-react";
import { Field, FormMessage, SelectField, SubmitButton } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { createQuestionPost, createTopic, publishDoubt, type ForumFormState } from "@/app/(app)/forum/actions";
import { MAX_TITLE } from "@/lib/forum/model";
import { ForumEditor } from "./forum-editor";

/** A new discussion in a question's forum. The form clears after publishing. */
export function NewQuestionPostForm({ questionId }: { questionId: string }) {
  const [round, setRound] = useState(0);
  const [published, setPublished] = useState(false);
  const [state, action] = useActionState<ForumFormState, FormData>(async (prev, formData) => {
    const result = await createQuestionPost(questionId, prev, formData);
    if (result.success) {
      setRound((r) => r + 1);
      setPublished(true);
    }
    return result;
  }, {});
  return (
    <form action={action} className="grid gap-3 rounded-xl border bg-card p-4" onChange={() => published && setPublished(false)}>
      <ForumEditor key={round} label="Nova publicação" defaultValue={state.values?.body} errors={state.fieldErrors?.body} rows={4} />
      <FormMessage state={published ? { success: "Publicado." } : { error: state.error }} />
      <div>
        <SubmitButton pendingText="Publicando…">Publicar</SubmitButton>
      </div>
    </form>
  );
}

/** "Novo tópico" in a catalog concurso's forum: title, optional cargo, text. Opens the topic when published. */
export function NewTopicForm({ examId, roles, defaultRoleId }: { examId: string; roles: { id: string; name: string }[]; defaultRoleId: string | null }) {
  const [state, action] = useActionState<ForumFormState, FormData>(createTopic.bind(null, examId), {});
  return (
    <form action={action} className="grid gap-4">
      <Field
        label="Título"
        name="title"
        required
        minLength={3}
        maxLength={MAX_TITLE}
        defaultValue={state.values?.title}
        errors={state.fieldErrors?.title}
        placeholder="Ex.: Saiu a convocação para a prova objetiva?"
      />
      {roles.length > 1 && (
        <SelectField
          label="Cargo"
          name="roleId"
          defaultValue={state.values?.roleId ?? defaultRoleId ?? ""}
          errors={state.fieldErrors?.roleId}
          hint="Deixe “Todos os cargos” quando o assunto vale para o concurso inteiro."
        >
          <option value="">Todos os cargos</option>
          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </SelectField>
      )}
      {roles.length <= 1 && <input type="hidden" name="roleId" value="" />}
      <ForumEditor label="Texto" defaultValue={state.values?.body} errors={state.fieldErrors?.body} rows={10} />
      <FormMessage state={{ error: state.error }} />
      <div>
        <SubmitButton pendingText="Publicando…">Publicar tópico</SubmitButton>
      </div>
    </form>
  );
}

/** A saved doubt to the question's forum, with the "resposta da IA" mark; the text can be edited first. */
export function PublishDoubtForm({ doubtId, defaultBody, onClose }: { doubtId: string; defaultBody: string; onClose: () => void }) {
  const [state, action] = useActionState<ForumFormState, FormData>(publishDoubt.bind(null, doubtId), {});
  if (state.success && state.href) {
    return (
      <section aria-label="Publicado no fórum" className="grid gap-2 rounded-lg border border-dashed p-3">
        <FormMessage state={{ success: state.success }} />
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={state.href}>Ver no fórum</Link>
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </section>
    );
  }
  return (
    <form action={action} className="grid gap-3 rounded-lg border border-dashed p-3" aria-label="Publicar no fórum da questão">
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <Bot className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        Todo mundo que resolve esta questão vê a publicação, com seu nome de exibição e a marca “resposta da IA”. Revise o texto antes de
        publicar.
      </p>
      <ForumEditor label="Texto da publicação" defaultValue={state.values?.body ?? defaultBody} errors={state.fieldErrors?.body} rows={8} />
      <FormMessage state={{ error: state.error }} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Publicando…">Publicar no fórum</SubmitButton>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
