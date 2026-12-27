import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Bot, Check, CheckCheck, Copy, ExternalLink, Eye, EyeOff, Pin, PinOff, Send, ShieldCheck, Sparkles, Trash2, Undo2, UserRoundCheck, X } from "lucide-react";
import { ConfirmAction } from "@/components/confirm-action";
import { EmptyState } from "@/components/empty-state";
import { SubmitButton } from "@/components/forms";
import { BlockAuthorForm } from "@/components/forum/block-form";
import { ForumMarkdown } from "@/components/forum/forum-markdown";
import { MarkdownView } from "@/components/materials/markdown-view";
import { PageHeader } from "@/components/page-header";
import { ProposalReviewForm } from "@/components/questions/proposal-review-form";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { excerpt, postHref } from "@/lib/forum/model";
import { forumBlocks, hiddenPosts, moderationCounts, openForumReports, openQuestionReports } from "@/lib/forum/moderation";
import type { PostRow } from "@/lib/forum/queries";
import { ineditasForReview, pendingIneditaCount, type PendingInedita } from "@/lib/questions/inedita-review";
import { DIFFICULTY_LABELS, answerLabel } from "@/lib/questions/model";
import { proposedQuestionCount, proposedQuestions } from "@/lib/questions/proposal-review";
import { cn } from "@/lib/utils";
import {
  deletePostForGood,
  reconsiderIneditas,
  resolveForumReports,
  reviewProposal,
  resolveQuestionReports,
  reviewIneditas,
  setPostHidden,
  setPostPinned,
  setQuestionHidden,
  unblockAuthor,
} from "./actions";

export const metadata: Metadata = { title: "Moderação" };

const TABS = [
  { key: "forum", label: "Denúncias do fórum" },
  { key: "questoes", label: "Questões reportadas" },
  { key: "ineditas", label: "Inéditas" },
  { key: "propostas", label: "Propostas" },
  { key: "ocultas", label: "Publicações ocultas" },
  { key: "bloqueios", label: "Bloqueios" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function ModerationPage({ searchParams }: PageProps<"/admin/moderacao">) {
  return (
    <div className="mx-auto max-w-page">
      <PageHeader title="Moderação" description="Denúncias do fórum e das questões, e a revisão das inéditas e das questões propostas ao banco. Só administradores veem esta página." />
      <Suspense fallback={<ModerationSkeleton />}>
        <Moderation searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function ModerationSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Carregando">
      <Skeleton className="h-11 w-full" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-40 rounded-xl" />
      ))}
    </div>
  );
}

async function Moderation({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  if (!user.isAdmin) notFound();
  const tab: Tab = TABS.some((t) => t.key === query.aba) ? (query.aba as Tab) : "forum";
  const [counts, ineditas, propostas] = await Promise.all([moderationCounts(), pendingIneditaCount(), proposedQuestionCount()]);
  const count: Partial<Record<Tab, number>> = { forum: counts.forum, questoes: counts.questions, ineditas, propostas };

  return (
    <div className="grid gap-6">
      <nav aria-label="Seções da moderação" className="-mx-4 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
        <ul className="flex min-w-max gap-1">
          {TABS.map((t) => (
            <li key={t.key}>
              <Link
                href={`/admin/moderacao?aba=${t.key}`}
                aria-current={tab === t.key ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground hover:text-foreground",
                  tab === t.key && "border-primary text-foreground",
                )}
              >
                {t.label}
                {count[t.key] ? <span className="rounded-full bg-highlight px-1.5 text-xs text-highlight-foreground tabular-nums">{count[t.key]}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {tab === "forum" && <ForumReports timezone={user.timezone} />}
      {tab === "questoes" && <QuestionReports timezone={user.timezone} />}
      {tab === "ineditas" && (query.ver === "recusadas" ? <RejectedIneditas timezone={user.timezone} /> : <IneditaQueue timezone={user.timezone} />)}
      {tab === "propostas" && <ProposalQueue timezone={user.timezone} />}
      {tab === "ocultas" && <HiddenPosts timezone={user.timezone} />}
      {tab === "bloqueios" && <Blocks timezone={user.timezone} />}
    </div>
  );
}

function PostSummary({ post, authorName, timezone }: { post: PostRow; authorName: string; timezone: string }) {
  const href = postHref({ id: post.id, parentId: post.parent_id, questionId: post.question_id });
  return (
    <div className="grid gap-2">
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{authorName}</span>
        <span>· {formatDateTime(post.created_at, timezone)}</span>
        <Badge variant="outline">{post.question_id ? "Fórum de questão" : "Fórum de concurso"}</Badge>
        {post.parent_id && <Badge variant="outline">Resposta</Badge>}
        {post.status === "hidden" && (
          <Badge variant="destructive">
            <EyeOff aria-hidden /> Oculta
          </Badge>
        )}
        {post.pinned && (
          <Badge variant="secondary">
            <Pin aria-hidden /> Fixada
          </Badge>
        )}
        {post.ai_answer && (
          <Badge variant="outline">
            <Bot aria-hidden /> Resposta da IA
          </Badge>
        )}
        {post.deleted_at && <Badge variant="outline">Apagada pelo autor</Badge>}
      </p>
      {post.title && !post.parent_id && <p className="font-semibold">{post.title}</p>}
      {post.body ? (
        <details className="rounded-lg border bg-muted/40 p-3 [&[open]>summary]:mb-2">
          <summary className="cursor-pointer text-sm">{excerpt(post.body, 220)}</summary>
          <ForumMarkdown content={post.body} />
        </details>
      ) : null}
      <Link href={href} className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm text-primary hover:underline">
        Ver no fórum <ExternalLink className="size-4" aria-hidden />
      </Link>
    </div>
  );
}

function PostActions({ post }: { post: PostRow }) {
  const hidden = post.status === "hidden";
  return (
    <>
      <form action={setPostHidden.bind(null, post.id, !hidden)}>
        <SubmitButton variant="outline" pendingText="Salvando…">
          {hidden ? <Eye aria-hidden /> : <EyeOff aria-hidden />} {hidden ? "Mostrar" : "Ocultar"}
        </SubmitButton>
      </form>
      {!post.parent_id && (
        <form action={setPostPinned.bind(null, post.id, !post.pinned)}>
          <SubmitButton variant="ghost" pendingText="Salvando…">
            {post.pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />} {post.pinned ? "Desafixar" : "Fixar"}
          </SubmitButton>
        </form>
      )}
      <ConfirmAction
        action={deletePostForGood.bind(null, post.id)}
        trigger={
          <>
            <Trash2 aria-hidden /> Apagar
          </>
        }
        title="Apagar de vez?"
        description={post.parent_id ? "A resposta some para todos. Não dá para desfazer." : "A publicação e todas as respostas somem para todos. Não dá para desfazer."}
        confirm="Apagar de vez"
        pending="Apagando…"
      />
    </>
  );
}

function Reasons({ reasons, timezone }: { reasons: { reason: string; createdAt: string }[]; timezone: string }) {
  return (
    <div className="grid gap-1.5">
      <p className="text-sm font-medium">{reasons.length === 1 ? "1 denúncia" : `${reasons.length} denúncias`}</p>
      <ul className="grid gap-1 text-sm">
        {reasons.slice(0, 5).map((r, i) => (
          <li key={i} className="rounded-md bg-highlight/20 px-2 py-1">
            <span className="whitespace-pre-wrap">{r.reason}</span> <span className="text-muted-foreground">· {formatDateTime(r.createdAt, timezone)}</span>
          </li>
        ))}
        {reasons.length > 5 && <li className="text-muted-foreground">e mais {reasons.length - 5}…</li>}
      </ul>
    </div>
  );
}

async function ForumReports({ timezone }: { timezone: string }) {
  const reports = await openForumReports();
  if (!reports.length) {
    return (
      <EmptyState icon={ShieldCheck} title="Nenhuma denúncia aberta">
        Quando alguém denunciar uma publicação do fórum, ela aparece aqui.
      </EmptyState>
    );
  }
  return (
    <ol className="grid gap-4">
      {reports.map(({ post, authorName, authorBlocked, reasons }) => (
        <li key={post.id} className="grid gap-4 rounded-xl border bg-card p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <PostSummary post={post} authorName={authorName} timezone={timezone} />
          <Reasons reasons={reasons} timezone={timezone} />
          <div className="flex flex-wrap items-center gap-2 border-t pt-3 lg:col-span-2">
            <form action={resolveForumReports.bind(null, post.id)}>
              <SubmitButton pendingText="Salvando…">
                <CheckCheck aria-hidden /> Marcar resolvida
              </SubmitButton>
            </form>
            <PostActions post={post} />
            {post.author_id &&
              (authorBlocked ? (
                <Badge variant="destructive">Autor bloqueado</Badge>
              ) : (
                <BlockAuthorForm userId={post.author_id} authorName={authorName} />
              ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

async function HiddenPosts({ timezone }: { timezone: string }) {
  const posts = await hiddenPosts();
  if (!posts.length) {
    return (
      <EmptyState icon={EyeOff} title="Nenhuma publicação oculta">
        O que você ocultar no fórum aparece aqui, para mostrar de novo ou apagar de vez.
      </EmptyState>
    );
  }
  return (
    <ol className="grid gap-4">
      {posts.map(({ post, authorName }) => (
        <li key={post.id} className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5">
          <PostSummary post={post} authorName={authorName} timezone={timezone} />
          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <PostActions post={post} />
          </div>
        </li>
      ))}
    </ol>
  );
}

async function Blocks({ timezone }: { timezone: string }) {
  const blocks = await forumBlocks();
  if (!blocks.length) {
    return (
      <EmptyState icon={UserRoundCheck} title="Ninguém bloqueado">
        Para bloquear alguém, use “Bloquear autor” numa denúncia do fórum.
      </EmptyState>
    );
  }
  return (
    <ul className="grid divide-y rounded-xl border bg-card">
      {blocks.map((block) => (
        <li key={block.userId} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="grid gap-0.5">
            <span className="font-medium">{block.name}</span>
            <span className="text-sm text-muted-foreground">
              Bloqueado em {formatDateTime(block.createdAt, timezone)}
              {block.reason ? ` · ${block.reason}` : ""}
            </span>
          </div>
          <form action={unblockAuthor.bind(null, block.userId)}>
            <SubmitButton variant="outline" pendingText="Salvando…">
              <UserRoundCheck aria-hidden /> Desbloquear
            </SubmitButton>
          </form>
        </li>
      ))}
    </ul>
  );
}

async function QuestionReports({ timezone }: { timezone: string }) {
  const questions = await openQuestionReports();
  if (!questions.length) {
    return (
      <EmptyState icon={ShieldCheck} title="Nenhuma questão reportada">
        Quando alguém usar “Reportar problema” numa questão, ela aparece aqui.
      </EmptyState>
    );
  }
  return (
    <div className="grid gap-4">
      <p className="max-w-prose text-sm text-muted-foreground">
        <strong className="font-medium text-foreground">Aceitar</strong> diz que a questão tem problema: ela sai do
        ranking de todos. <strong className="font-medium text-foreground">Dispensar</strong> mantém a questão contando.
        Nos dois casos, quem denunciou continua sem ela no próprio Desempenho.
      </p>
      <ol className="grid gap-4">
        {questions.map((q) => (
          <li key={q.id} className="grid gap-4 rounded-xl border bg-card p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="grid gap-2">
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>{q.label}</span>
                {q.hidden && (
                  <Badge variant="destructive">
                    <EyeOff aria-hidden /> Oculta do banco
                  </Badge>
                )}
                {!q.shared && <Badge variant="outline">Questão de uma pessoa</Badge>}
              </p>
              <p className="text-sm">{excerpt(q.statement, 320)}</p>
              <Link href={`/questoes/${q.id}`} className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm text-primary hover:underline">
                Abrir a questão <ExternalLink className="size-4" aria-hidden />
              </Link>
            </div>
            <Reasons reasons={q.reasons} timezone={timezone} />
            <div className="flex flex-wrap items-center gap-2 border-t pt-3 lg:col-span-2">
              <form action={resolveQuestionReports.bind(null, q.id, true)}>
                <SubmitButton pendingText="Salvando…">
                  <CheckCheck aria-hidden /> Aceitar: tem problema
                </SubmitButton>
              </form>
              <form action={resolveQuestionReports.bind(null, q.id, false)}>
                <SubmitButton variant="outline" pendingText="Salvando…">
                  <X aria-hidden /> Dispensar
                </SubmitButton>
              </form>
              {q.shared && (
                <form action={setQuestionHidden.bind(null, q.id, !q.hidden)}>
                  <SubmitButton variant="outline" pendingText="Salvando…">
                    {q.hidden ? <Eye aria-hidden /> : <EyeOff aria-hidden />} {q.hidden ? "Mostrar no banco" : "Ocultar do banco"}
                  </SubmitButton>
                </form>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function IneditaViews({ current, pending }: { current: "pending" | "rejected"; pending: number }) {
  const views = [
    { key: "pending", label: pending ? `Esperando revisão (${pending})` : "Esperando revisão", href: "/admin/moderacao?aba=ineditas" },
    { key: "rejected", label: "Recusadas", href: "/admin/moderacao?aba=ineditas&ver=recusadas" },
  ] as const;
  return (
    <nav aria-label="Inéditas por situação" className="flex flex-wrap gap-2">
      {views.map((v) => (
        <Link
          key={v.key}
          href={v.href}
          aria-current={current === v.key ? "page" : undefined}
          className={cn(
            "inline-flex min-h-10 items-center rounded-full border px-4 text-sm text-muted-foreground hover:text-foreground",
            current === v.key && "border-primary bg-primary/10 text-foreground",
          )}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}

function IneditaCard({ q, timezone, badge, children }: { q: PendingInedita; timezone: string; badge: string; children: React.ReactNode }) {
  return (
    <li className="grid gap-4 rounded-xl border bg-card p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid content-start gap-3">
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="outline" className="border-highlight bg-highlight/30 text-foreground">
            {badge}
          </Badge>
          {[q.subject, q.topic, q.banca ? `Estilo ${q.banca}` : null, q.difficulty ? DIFFICULTY_LABELS[q.difficulty] : null]
            .filter(Boolean)
            .map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
        </p>
        {q.lookalike && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-highlight/20 px-3 py-2 text-sm">
            <Copy className="size-4 shrink-0" aria-hidden />
            <span className="font-medium">Parecida com outra inédita</span>
            <span className="text-muted-foreground">{q.lookalike.approved ? "já aprovada" : "também na fila"}</span>
            <Link href={`/questoes/${q.lookalike.id}`} className="inline-flex min-h-10 items-center gap-1 text-primary hover:underline">
              Comparar <ExternalLink className="size-4" aria-hidden />
            </Link>
          </p>
        )}
        <MarkdownView content={q.statement} />
        {q.format === "multiple_choice" ? (
          <ol className="grid gap-1.5" aria-label="Alternativas">
            {q.options.map((o) => (
              <li
                key={o.letter}
                className={cn("flex gap-2 rounded-md border px-3 py-2", o.letter === q.answer && "border-primary bg-primary/10")}
              >
                <span className="font-semibold">{o.letter})</span>
                <MarkdownView content={o.text} className="min-w-0 flex-1" />
              </li>
            ))}
          </ol>
        ) : null}
        <Link href={`/questoes/${q.id}`} className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm text-primary hover:underline">
          Abrir a questão <ExternalLink className="size-4" aria-hidden />
        </Link>
      </div>
      <div className="grid content-start gap-3 text-sm">
        <p>
          <span className="font-medium">Gabarito:</span> {answerLabel(q.format, q.answer)}
        </p>
        {q.explanation && (
          <details className="rounded-lg border bg-muted/40 p-3 [&[open]>summary]:mb-2">
            <summary className="cursor-pointer font-medium">Explicação</summary>
            <MarkdownView content={q.explanation} />
          </details>
        )}
        {q.aiBasis && (
          <p>
            <span className="font-medium">Base:</span> <span className="text-muted-foreground">{q.aiBasis}</span>
          </p>
        )}
        <p className="text-muted-foreground">
          Gerada por <span className="text-foreground">{q.creatorName}</span> · {formatDateTime(q.createdAt, timezone)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t pt-3 lg:col-span-2">{children}</div>
    </li>
  );
}

async function IneditaQueue({ timezone }: { timezone: string }) {
  const questions = await ineditasForReview("pending");
  if (!questions.length) {
    return (
      <div className="grid gap-4">
        <IneditaViews current="pending" pending={0} />
        <EmptyState icon={Sparkles} title="Nenhuma inédita esperando revisão">
          Quando alguém gerar questões inéditas com a IA, elas aparecem aqui antes de entrar no banco de todos.
        </EmptyState>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <IneditaViews current="pending" pending={questions.length} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-prose text-sm text-muted-foreground">
          Inéditas passaram pelas conferências da IA, mas ninguém as revisou. Até você decidir, só quem gerou vê a questão.{" "}
          <strong className="font-medium text-foreground">Aprovar</strong> põe a questão no banco de todos.{" "}
          <strong className="font-medium text-foreground">Recusar</strong> tira a questão do banco: ela fica só com quem gerou,
          marcada como recusada, e não conta no ranking. Uma recusa pode ser revista em “Recusadas”.
        </p>
        {questions.length > 1 && (
          <ConfirmAction
            action={reviewIneditas.bind(null, questions.map((q) => q.id), true)}
            trigger={
              <>
                <CheckCheck aria-hidden /> Aprovar as {questions.length}
              </>
            }
            title={`Aprovar as ${questions.length} inéditas?`}
            description="Todas entram no banco de todos. Aprove em lote só depois de ler cada uma."
            confirm="Aprovar todas"
            pending="Aprovando…"
            destructive={false}
            className="border"
          />
        )}
      </div>
      <ol className="grid gap-4">
        {questions.map((q) => (
          <IneditaCard key={q.id} q={q} timezone={timezone} badge={q.reviewedAt ? "Voltou para a revisão" : "Inédita, não revisada"}>
            <form action={reviewIneditas.bind(null, [q.id], true)}>
              <SubmitButton pendingText="Salvando…">
                <Check aria-hidden /> Aprovar
              </SubmitButton>
            </form>
            <ConfirmAction
              action={reviewIneditas.bind(null, [q.id], false)}
              trigger={
                <>
                  <X aria-hidden /> Recusar
                </>
              }
              title="Recusar esta inédita?"
              description="Ela não entra no banco de todos e não conta no ranking. Quem gerou continua vendo a questão, marcada como recusada. A recusa pode ser revista depois, em “Recusadas”."
              confirm="Recusar"
              pending="Salvando…"
            />
          </IneditaCard>
        ))}
      </ol>
    </div>
  );
}

async function RejectedIneditas({ timezone }: { timezone: string }) {
  const [questions, pending] = await Promise.all([ineditasForReview("rejected"), pendingIneditaCount()]);
  return (
    <div className="grid gap-4">
      <IneditaViews current="rejected" pending={pending} />
      {questions.length ? (
        <>
          <p className="max-w-prose text-sm text-muted-foreground">
            As recusadas mais recentes primeiro. <strong className="font-medium text-foreground">Aprovar</strong> põe a
            questão no banco de todos; <strong className="font-medium text-foreground">Voltar para a fila</strong> deixa a
            decisão para depois. Nos dois casos, quem gerou recebe um aviso.
          </p>
          <ol className="grid gap-4">
            {questions.map((q) => (
              <IneditaCard
                key={q.id}
                q={q}
                timezone={timezone}
                badge={q.reviewedAt ? `Recusada em ${formatDateTime(q.reviewedAt, timezone)}` : "Recusada"}
              >
                <form action={reconsiderIneditas.bind(null, [q.id], true)}>
                  <SubmitButton pendingText="Salvando…">
                    <Check aria-hidden /> Aprovar
                  </SubmitButton>
                </form>
                <form action={reconsiderIneditas.bind(null, [q.id], false)}>
                  <SubmitButton variant="outline" pendingText="Salvando…">
                    <Undo2 aria-hidden /> Voltar para a fila
                  </SubmitButton>
                </form>
              </IneditaCard>
            ))}
          </ol>
        </>
      ) : (
        <EmptyState icon={Sparkles} title="Nenhuma inédita recusada">
          As inéditas que você recusar aparecem aqui, para aprovar depois ou voltar para a fila.
        </EmptyState>
      )}
    </div>
  );
}

async function ProposalQueue({ timezone }: { timezone: string }) {
  const questions = await proposedQuestions();
  if (!questions.length) {
    return (
      <EmptyState icon={Send} title="Nenhuma questão proposta">
        Quando alguém usar “Propor ao banco” numa questão que cadastrou, ela aparece aqui.
      </EmptyState>
    );
  }
  return (
    <div className="grid gap-4">
      <p className="max-w-prose text-sm text-muted-foreground">
        Questões que as pessoas cadastraram à mão e propuseram ao banco. Até você decidir, só o autor vê.{" "}
        <strong className="font-medium text-foreground">Aceitar no banco</strong> põe a questão no banco de todos, com o
        nome do autor; ele não edita mais e ela conta no ranking dos outros.{" "}
        <strong className="font-medium text-foreground">Recusar</strong> deixa a questão só com o autor, que pode editar e
        propor de novo. Confira o gabarito: foi o autor que marcou.
      </p>
      <ol className="grid gap-4">
        {questions.map((q) => (
          <li key={q.id} className="grid gap-4 rounded-xl border bg-card p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="grid content-start gap-3">
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <Badge variant="outline">Proposta ao banco</Badge>
                {[q.subject, q.topic, q.difficulty ? DIFFICULTY_LABELS[q.difficulty] : null]
                  .filter(Boolean)
                  .map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
              </p>
              <MarkdownView content={q.statement} />
              {q.format === "multiple_choice" ? (
                <ol className="grid gap-1.5" aria-label="Alternativas">
                  {q.options.map((o) => (
                    <li
                      key={o.letter}
                      className={cn("flex gap-2 rounded-md border px-3 py-2", o.letter === q.answer && "border-primary bg-primary/10")}
                    >
                      <span className="font-semibold">{o.letter})</span>
                      <MarkdownView content={o.text} className="min-w-0 flex-1" />
                    </li>
                  ))}
                </ol>
              ) : null}
              <Link href={`/questoes/${q.id}`} className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm text-primary hover:underline">
                Abrir a questão <ExternalLink className="size-4" aria-hidden />
              </Link>
            </div>
            <div className="grid content-start gap-3 text-sm">
              <p>
                <span className="font-medium">Gabarito:</span> {answerLabel(q.format, q.answer)}
              </p>
              {q.explanation ? (
                <details className="rounded-lg border bg-muted/40 p-3 [&[open]>summary]:mb-2">
                  <summary className="cursor-pointer font-medium">Explicação</summary>
                  <MarkdownView content={q.explanation} />
                </details>
              ) : (
                <p className="text-muted-foreground">Sem explicação.</p>
              )}
              {!q.subject && <p className="text-muted-foreground">Sem matéria: ela não aparece nos filtros por matéria.</p>}
              <p className="text-muted-foreground">
                Proposta por <span className="text-foreground">{q.authorName}</span> · {formatDateTime(q.proposedAt, timezone)}
              </p>
            </div>
            <div className="border-t pt-3 lg:col-span-2">
              <ProposalReviewForm action={reviewProposal.bind(null, q.id, q.updatedAt)} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
