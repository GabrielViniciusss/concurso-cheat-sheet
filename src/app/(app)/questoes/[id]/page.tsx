import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Check, ChevronRight, ExternalLink, EyeOff, Flag, ListPlus, MessagesSquare, NotebookPen, Pencil, Send, ShieldCheck, Trash2, Undo2, X } from "lucide-react";
import { ConfirmAction } from "@/components/confirm-action";
import { SubmitButton } from "@/components/forms";
import { ProposalReviewForm } from "@/components/questions/proposal-review-form";
import { QuestionCard } from "@/components/questions/question-card";
import { AddToListForm, NoteForm, ReportForm } from "@/components/questions/question-tools";
import { ListSkeleton } from "@/components/questions/skeletons";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { isUuid } from "@/lib/exams/queries";
import { questionForumCount } from "@/lib/forum/queries";
import { bookletUrls, getQuestion, listMyLists } from "@/lib/questions/queries";
import { reconsiderIneditas, reviewIneditas, reviewProposal } from "../../admin/moderacao/actions";
import { deleteManualQuestion, proposeQuestion, setHidden } from "../actions";

export const metadata: Metadata = { title: "Questão" };
// Server actions here include "Perguntar à IA" on each question (AI call budget 50 s).
export const maxDuration = 60;

export default function QuestionPage({ params }: PageProps<"/questoes/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={3} />}>
      <QuestionContent params={params} />
    </Suspense>
  );
}

function Panel({ icon: Icon, title, children, open }: { icon: typeof Flag; title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details className="group rounded-xl border bg-card" open={open}>
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-medium">
        <Icon className="size-4.5 text-primary" aria-hidden /> {title}
      </summary>
      <div className="border-t p-4">{children}</div>
    </details>
  );
}

async function QuestionContent({ params }: { params: Promise<{ id: string }> }) {
  const [user, { id }] = await Promise.all([requireUser(), params]);
  if (!isUuid(id)) notFound();
  const question = await getQuestion(id);
  if (!question) notFound();
  const [urls, lists, forumCount] = await Promise.all([
    bookletUrls([question]),
    listMyLists(),
    question.shared ? questionForumCount(question.id) : Promise.resolve(0),
  ]);
  const own = question.origin === "manual" && question.isMine;

  return (
    <div className="grid gap-6">
      <Link href="/questoes" className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Banco de questões
      </Link>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="grid gap-3">
          <QuestionCard
            question={question}
            bookletUrl={question.exam ? urls[question.exam.bookletPath] : null}
            link={false}
            headingLevel="h1"
          />
          {question.shared && (
            <Link
              href={`/questoes/${question.id}/forum`}
              className="flex min-h-12 items-center gap-3 rounded-xl border bg-card px-4 py-3 hover:bg-muted"
            >
              <MessagesSquare className="size-4.5 text-primary" aria-hidden />
              <span className="grid flex-1">
                <span className="font-medium">Fórum ({forumCount})</span>
                <span className="text-sm text-muted-foreground">
                  {question.mine.answers > 0 ? "Veja o que os outros discutiram sobre esta questão." : "Fica escondido até você responder."}
                </span>
              </span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
            </Link>
          )}
          {question.exam?.officialUrl && (
            <a
              href={question.exam.officialUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex min-h-10 items-center gap-1.5 text-sm text-primary hover:underline"
            >
              Prova oficial <ExternalLink className="size-4" aria-hidden />
            </a>
          )}
          {question.exam && (
            <Link href={`/questoes/provas/${question.exam.id}`} className="inline-flex min-h-10 items-center text-sm text-primary hover:underline">
              Ver a prova inteira
            </Link>
          )}
        </div>

        <aside className="grid gap-3" aria-label="Ferramentas da questão">
          <Panel icon={NotebookPen} title="Anotação" open={!!question.mine.marks.note}>
            <NoteForm questionId={question.id} note={question.mine.marks.note} />
          </Panel>
          <Panel icon={ListPlus} title="Adicionar a uma lista">
            <AddToListForm questionId={question.id} lists={lists.map((l) => ({ id: l.id, name: l.name }))} />
          </Panel>
          {!own && (
            <Panel icon={Flag} title="Reportar problema">
              <ReportForm questionId={question.id} />
            </Panel>
          )}
          {own && (
            <section aria-label="Sua questão" className="grid gap-3 rounded-xl border bg-card p-4">
              <p className="text-sm text-muted-foreground">
                Questão cadastrada por você: só você a vê.
                {question.proposedAt && " Você propôs que ela entre no banco; um administrador vai revisar."}
                {!question.proposedAt &&
                  question.proposalReviewedAt &&
                  ` Sua proposta ao banco foi recusada em ${formatDateTime(question.proposalReviewedAt, user.timezone)}. Você pode editar e propor de novo.`}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" asChild>
                  <Link href={`/questoes/${question.id}/editar`}>
                    <Pencil aria-hidden /> Editar
                  </Link>
                </Button>
                {!question.proposedAt && (
                  <form action={proposeQuestion.bind(null, question.id)}>
                    <SubmitButton variant="outline" pendingText="Enviando…">
                      <Send aria-hidden /> Propor ao banco
                    </SubmitButton>
                  </form>
                )}
                <ConfirmAction
                  action={deleteManualQuestion.bind(null, question.id)}
                  trigger={
                    <>
                      <Trash2 aria-hidden /> Excluir
                    </>
                  }
                  title="Excluir esta questão?"
                  description="A questão e suas respostas a ela somem. Não dá para desfazer."
                  confirm="Excluir questão"
                  pending="Excluindo…"
                />
              </div>
            </section>
          )}
          {question.origin === "community" && question.createdByMe && (
            <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
              Você propôs esta questão e ela está no banco de todos, com o seu nome. Agora só um administrador a edita.
            </p>
          )}
          {user.isAdmin && !own && (
            <div className="grid gap-2 rounded-xl border border-dashed p-4">
              {question.origin === "manual" && question.proposedAt && (
                <div className="grid gap-2 border-b pb-3">
                  <p className="text-sm text-muted-foreground">Questão proposta ao banco. Confira o gabarito: foi o autor que marcou.</p>
                  <ProposalReviewForm action={reviewProposal.bind(null, question.id, question.updatedAt)} />
                </div>
              )}
              {question.review === "pending" && (
                <div className="flex flex-wrap gap-2 border-b pb-3">
                  <form action={reviewIneditas.bind(null, [question.id], true)}>
                    <SubmitButton pendingText="Salvando…">
                      <Check aria-hidden /> Aprovar inédita
                    </SubmitButton>
                  </form>
                  <ConfirmAction
                    action={reviewIneditas.bind(null, [question.id], false)}
                    trigger={
                      <>
                        <X aria-hidden /> Recusar
                      </>
                    }
                    title="Recusar esta inédita?"
                    description="Ela não entra no banco de todos e não conta no ranking. Quem gerou continua vendo a questão, marcada como recusada. A recusa pode ser revista depois."
                    confirm="Recusar"
                    pending="Salvando…"
                  />
                </div>
              )}
              {question.review === "rejected" && (
                <div className="grid gap-2 border-b pb-3">
                  <p className="text-sm text-muted-foreground">Inédita recusada. Você pode rever a decisão.</p>
                  <div className="flex flex-wrap gap-2">
                    <form action={reconsiderIneditas.bind(null, [question.id], true)}>
                      <SubmitButton pendingText="Salvando…">
                        <Check aria-hidden /> Aprovar inédita
                      </SubmitButton>
                    </form>
                    <form action={reconsiderIneditas.bind(null, [question.id], false)}>
                      <SubmitButton variant="outline" pendingText="Salvando…">
                        <Undo2 aria-hidden /> Voltar para a fila
                      </SubmitButton>
                    </form>
                  </div>
                </div>
              )}
              <form action={setHidden.bind(null, "question", question.id, !question.hidden)}>
                <SubmitButton variant="outline" pendingText="Salvando…">
                  <EyeOff aria-hidden /> {question.hidden ? "Mostrar no banco" : "Ocultar do banco"}
                </SubmitButton>
              </form>
              <Link href={
                  question.origin === "manual" && question.proposedAt
                    ? "/admin/moderacao?aba=propostas"
                    : question.review === "pending"
                    ? "/admin/moderacao?aba=ineditas"
                    : question.review === "rejected"
                      ? "/admin/moderacao?aba=ineditas&ver=recusadas"
                      : "/admin/moderacao?aba=questoes"
                } className="inline-flex min-h-10 items-center gap-1.5 text-sm text-primary hover:underline">
                <ShieldCheck className="size-4" aria-hidden /> Moderação
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
