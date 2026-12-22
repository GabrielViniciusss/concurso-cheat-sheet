"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { Bot, Eye, EyeOff, Flag, Loader2, MessageSquareReply, Pencil, Pin, PinOff, ThumbsUp, Trash2 } from "lucide-react";
import { ConfirmAction } from "@/components/confirm-action";
import { FormMessage, SubmitButton, TextareaField } from "@/components/forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deletePost, editPost, replyToPost, reportPost, setUseful, type ForumFormState } from "@/app/(app)/forum/actions";
import { setPostHidden, setPostPinned } from "@/app/(app)/admin/moderacao/actions";
import type { FormState } from "@/lib/auth/schemas";
import { MAX_REASON, MAX_TITLE, postAnchor, type ForumPost, type ForumThread } from "@/lib/forum/model";
import { cn } from "@/lib/utils";
import { ForumEditor } from "./forum-editor";
import { ForumMarkdown } from "./forum-markdown";

type Options = {
  isAdmin: boolean;
  /** Where to go when the author deletes the root (the topic page itself would vanish). */
  afterRootDelete?: string;
};

/** A discussion: the root post, its replies (one level) and the reply form. */
export function ForumThreadView({
  thread,
  isAdmin,
  afterRootDelete,
  titleAsHeading = false,
  replyAlwaysOpen = false,
}: { thread: ForumThread; titleAsHeading?: boolean; replyAlwaysOpen?: boolean } & Options) {
  const [replying, setReplying] = useState(false);
  const [round, setRound] = useState(0);
  const { root, replies } = thread;
  const open = !root.deleted && !root.hidden;
  const onReply = open && !replyAlwaysOpen ? () => setReplying(true) : undefined;
  return (
    <div className="grid gap-3">
      <PostView post={root} isAdmin={isAdmin} afterRootDelete={afterRootDelete} onReply={onReply} showTitle={!titleAsHeading} />
      {replies.length > 0 && (
        <ol className="grid gap-3 border-l-2 pl-3 sm:ml-4 sm:pl-5" aria-label={replies.length === 1 ? "1 resposta" : `${replies.length} respostas`}>
          {replies.map((reply) => (
            <li key={reply.id}>
              <PostView post={reply} isAdmin={isAdmin} onReply={onReply} />
            </li>
          ))}
        </ol>
      )}
      {open && replyAlwaysOpen && <ReplyForm key={round} parentId={root.id} onDone={() => setRound((r) => r + 1)} />}
      {open && !replyAlwaysOpen && replying && <ReplyForm parentId={root.id} onDone={() => setReplying(false)} onCancel={() => setReplying(false)} autoFocus />}
    </div>
  );
}

function PostView({ post, isAdmin, afterRootDelete, onReply, showTitle = true }: { post: ForumPost; onReply?: () => void; showTitle?: boolean } & Options) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const isRoot = !post.parentId;

  return (
    <article
      id={postAnchor(post.id)}
      className={cn(
        "grid scroll-mt-24 gap-3 rounded-xl border bg-card p-4 target:ring-2 target:ring-highlight",
        post.hidden && "border-dashed opacity-80",
        post.pinned && "border-primary/50",
      )}
      aria-label={`Publicação de ${post.authorName}`}
    >
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="font-medium">{post.authorName}</span>
        <span className="text-muted-foreground" aria-hidden>
          ·
        </span>
        <span className="text-muted-foreground">{post.createdLabel}</span>
        {post.edited && !post.deleted && <span className="text-muted-foreground">· editado</span>}
        {post.pinned && (
          <Badge variant="secondary">
            <Pin aria-hidden /> Fixado
          </Badge>
        )}
        {post.aiAnswer && !post.deleted && (
          <Badge variant="outline">
            <Bot aria-hidden /> Resposta da IA
          </Badge>
        )}
        {post.hidden && (
          <Badge variant="destructive">
            <EyeOff aria-hidden /> Oculta pela moderação
          </Badge>
        )}
      </header>

      {showTitle && isRoot && post.title && !editing && <h3 className="text-lg font-semibold">{post.title}</h3>}

      {post.deleted ? (
        <p className="text-sm text-muted-foreground italic">{isRoot ? "Publicação apagada por quem escreveu." : "Resposta apagada por quem escreveu."}</p>
      ) : editing ? (
        <EditForm post={post} onDone={() => setEditing(false)} />
      ) : (
        <ForumMarkdown content={post.body} />
      )}

      {post.hidden && post.mine && !isAdmin && (
        <p className="text-sm text-muted-foreground">Só você vê esta publicação: a moderação a ocultou dos outros.</p>
      )}

      {!post.deleted && !editing && (
        <footer className="-mb-1 flex flex-wrap items-center gap-1">
          <UsefulButton post={post} />
          {onReply && (
            <Button type="button" variant="ghost" onClick={onReply}>
              <MessageSquareReply aria-hidden /> Responder
            </Button>
          )}
          {post.mine && (
            <>
              <Button type="button" variant="ghost" onClick={() => setEditing(true)}>
                <Pencil aria-hidden /> Editar
              </Button>
              <ConfirmAction
                action={async () => {
                  const result = await deletePost(post.id);
                  if (!result.error && isRoot && afterRootDelete) router.push(afterRootDelete);
                }}
                trigger={
                  <>
                    <Trash2 aria-hidden /> Apagar
                  </>
                }
                title="Apagar esta publicação?"
                description={isRoot ? "O texto some; as respostas dos outros continuam. Não dá para desfazer." : "O texto some. Não dá para desfazer."}
                confirm="Apagar"
                pending="Apagando…"
              />
            </>
          )}
          {!post.mine && (
            <Button type="button" variant="ghost" onClick={() => setReporting((v) => !v)} aria-expanded={reporting}>
              <Flag aria-hidden /> Denunciar
            </Button>
          )}
          {isAdmin && (
            <>
              <form action={setPostHidden.bind(null, post.id, !post.hidden)}>
                <SubmitButton variant="ghost" pendingText="Salvando…">
                  {post.hidden ? <Eye aria-hidden /> : <EyeOff aria-hidden />} {post.hidden ? "Mostrar" : "Ocultar"}
                </SubmitButton>
              </form>
              {isRoot && (
                <form action={setPostPinned.bind(null, post.id, !post.pinned)}>
                  <SubmitButton variant="ghost" pendingText="Salvando…">
                    {post.pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />} {post.pinned ? "Desafixar" : "Fixar"}
                  </SubmitButton>
                </form>
              )}
            </>
          )}
        </footer>
      )}
      {reporting && <ReportForm postId={post.id} onClose={() => setReporting(false)} />}
    </article>
  );
}

function UsefulButton({ post }: { post: ForumPost }) {
  const [state, setState] = useState({ voted: post.votedByMe, count: post.usefulCount });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const label = `Útil${state.count ? ` (${state.count})` : ""}`;

  if (post.mine || post.hidden) {
    return (
      <span className="inline-flex min-h-10 items-center gap-1.5 px-3 text-sm text-muted-foreground">
        <ThumbsUp className="size-4" aria-hidden /> {state.count === 1 ? "1 achou útil" : `${state.count} acharam útil`}
      </span>
    );
  }

  const toggle = () => {
    const next = { voted: !state.voted, count: state.count + (state.voted ? -1 : 1) };
    const previous = state;
    setState(next);
    setError(null);
    startTransition(async () => {
      const result = await setUseful(post.id, next.voted);
      if (result.error) {
        setState(previous);
        setError(result.error);
      }
    });
  };

  return (
    <>
      <Button type="button" variant={state.voted ? "secondary" : "ghost"} aria-pressed={state.voted} onClick={toggle} disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <ThumbsUp aria-hidden />} {label}
      </Button>
      {error && (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
    </>
  );
}

function ReplyForm({ parentId, onDone, onCancel, autoFocus }: { parentId: string; onDone: () => void; onCancel?: () => void; autoFocus?: boolean }) {
  const [state, action] = useActionState<ForumFormState, FormData>(async (prev, formData) => {
    const result = await replyToPost(parentId, prev, formData);
    if (result.success) onDone();
    return result;
  }, {});
  return (
    <form action={action} className="grid gap-3 rounded-xl border border-dashed bg-card p-4 sm:ml-4">
      <ForumEditor label="Sua resposta" defaultValue={state.values?.body} errors={state.fieldErrors?.body} rows={4} autoFocus={autoFocus} />
      <FormMessage state={{ error: state.error }} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Publicando…">Publicar resposta</SubmitButton>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        )}
      </div>
    </form>
  );
}

function EditForm({ post, onDone }: { post: ForumPost; onDone: () => void }) {
  const [state, action] = useActionState<ForumFormState, FormData>(async (prev, formData) => {
    const result = await editPost(post.id, prev, formData);
    if (result.success) onDone();
    return result;
  }, {});
  const withTitle = !post.parentId && post.title !== null;
  return (
    <form action={action} className="grid gap-3">
      {withTitle && (
        <div className="grid gap-1.5">
          <Label htmlFor={`title-${post.id}`}>Título</Label>
          <Input id={`title-${post.id}`} name="title" defaultValue={state.values?.title ?? post.title ?? ""} maxLength={MAX_TITLE} required />
          {state.fieldErrors?.title && <p className="text-sm text-destructive">{state.fieldErrors.title[0]}</p>}
        </div>
      )}
      <ForumEditor label="Texto" defaultValue={state.values?.body ?? post.body} errors={state.fieldErrors?.body} rows={6} />
      <FormMessage state={{ error: state.error }} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Salvando…">Salvar</SubmitButton>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function ReportForm({ postId, onClose }: { postId: string; onClose: () => void }) {
  const [state, action] = useActionState<FormState, FormData>(reportPost.bind(null, postId), {});
  if (state.success) {
    return (
      <div className="grid gap-2">
        <FormMessage state={state} />
        <div>
          <Button type="button" variant="ghost" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-3 rounded-lg border border-dashed p-3">
      <TextareaField
        id={`reason-${postId}`}
        label="Por que denunciar?"
        name="reason"
        rows={2}
        maxLength={MAX_REASON}
        defaultValue={state.values?.reason}
        errors={state.fieldErrors?.reason}
        hint="Ofensa, spam, resposta errada de propósito… Só a moderação vê."
      />
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton variant="outline" pendingText="Enviando…">
          Enviar denúncia
        </SubmitButton>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
