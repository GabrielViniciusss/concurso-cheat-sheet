import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, FileText, Pencil, Sparkles } from "lucide-react";
import { aiAvailable } from "@/lib/ai";
import { getEditalJobFor } from "@/lib/ai/tasks/edital";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import {
  describeChange,
  diffSnapshots,
  groupChanges,
  proposalValue,
  proposeAll,
  readingsFromEdital,
  readSnapshot,
  CHANGE_SECTIONS,
  type CargoProposal,
} from "@/lib/exams/retification";
import { getDraft, loadSnapshot } from "@/lib/exams/retification-server";
import { signedPdfUrl } from "@/lib/materials/queries";
import { createClient } from "@/lib/supabase/server";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { loadExam } from "../../exam-header";
import { ChangeGroups, ReportRetification } from "../retification-bar";
import {
  applyRetification,
  cancelRetification,
  chooseRetificationRole,
  concludeRetification,
  readRetificationWithAi,
  startRetification,
} from "./actions";
import { CancelForm, ConcludeForm, ReadWithAiForm, StartRetificationForm } from "./forms";
import { ProposalForm, type ProposalGroup } from "./proposal-form";
import { RetificationReading } from "./retification-reading";

export const metadata: Metadata = { title: "Retificação do edital" };

export default function RetificationPage({ params }: PageProps<"/concursos/[id]/edital/retificacao">) {
  return (
    <div className="mx-auto grid max-w-reading gap-6">
      <Suspense fallback={<RetificationSkeleton />}>
        <Retification params={params} />
      </Suspense>
    </div>
  );
}

function Heading({ userExamId }: { userExamId: string }) {
  return (
    <div className="grid gap-2">
      <Link
        href={`/concursos/${userExamId}/edital`}
        className="inline-flex min-h-10 items-center gap-1.5 justify-self-start text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Edital
      </Link>
      <h2 className="text-2xl font-semibold">Retificação do edital</h2>
    </div>
  );
}

async function Retification({ params }: { params: Promise<{ id: string }> }) {
  const [user, myExam] = await Promise.all([requireUser(), loadExam(params)]);
  const { exam, role } = myExam;

  if (!exam.canEdit) {
    return (
      <>
        <Heading userExamId={myExam.id} />
        <ReportRetification userExamId={myExam.id} isPublic={exam.isPublic} />
      </>
    );
  }

  const supabase = await createClient();
  const draft = await getDraft(supabase, exam.id);
  if (!draft) {
    const roles = await supabase.from("exam_roles").select("id", { count: "exact", head: true }).eq("exam_id", exam.id);
    return (
      <>
        <Heading userExamId={myExam.id} />
        <StartRetificationForm
          action={startRetification.bind(null, myExam.id)}
          userId={user.id}
          aiOn={aiAvailable()}
          otherRoles={Math.max(0, (roles.count ?? 1) - 1)}
        />
      </>
    );
  }

  const [job, pdfUrl, current] = await Promise.all([
    getEditalJobFor(draft.id),
    draft.editalPath ? signedPdfUrl("editais", draft.editalPath) : Promise.resolve(null),
    loadSnapshot(supabase, exam.id),
  ]);
  const baseline = readSnapshot(draft.baseline);
  const soFar = baseline ? groupChanges(diffSnapshots(baseline, current)) : [];
  const read = job ? readingsFromEdital(job.state, current, role.id) : null;
  const proposals = read ? proposeAll(current, read.readings) : null;
  const proposed = proposals?.reduce((sum, p) => sum + p.proposal.changes.length, 0) ?? 0;
  const canReadWithAi = aiAvailable() && Boolean(draft.editalPath?.startsWith(`${user.id}/`));
  const base = `/concursos/${myExam.id}`;

  return (
    <>
      <Heading userExamId={myExam.id} />

      <section aria-labelledby="draft-title" className="grid gap-3 rounded-xl border bg-card p-5 sm:p-6">
        <h3 id="draft-title" className="font-heading text-lg font-semibold">
          Retificação em andamento
        </h3>
        <p className="text-sm text-muted-foreground">
          Começou em {formatDateTime(draft.createdAt, user.timezone)}. Nada é avisado a quem estuda este concurso até você
          concluir.
        </p>
        <div className="flex flex-wrap gap-2">
          {pdfUrl && (
            <Button variant="outline" asChild>
              <a href={pdfUrl} target="_blank" rel="noopener noreferrer">
                <FileText aria-hidden /> Abrir o novo PDF
              </a>
            </Button>
          )}
          <CancelForm
            action={cancelRetification.bind(null, myExam.id, draft.id)}
            conclude={concludeRetification.bind(null, myExam.id, draft.id)}
            hasChanges={soFar.length > 0}
            note={draft.note}
          >
            {soFar.length > 0 && <ChangeGroups groups={soFar} />}
          </CancelForm>
        </div>
      </section>

      <section aria-labelledby="ai-title" className="grid gap-4 rounded-xl border bg-card p-5 sm:p-6">
        <h3 id="ai-title" className="flex items-center gap-2 font-heading text-lg font-semibold">
          <Sparkles className="size-5 text-primary" aria-hidden /> O que a IA encontrou
        </h3>
        {job && !read ? (
          <RetificationReading
            jobId={job.id}
            initial={job.state}
            roleName={role.name}
            choose={chooseRetificationRole.bind(null, myExam.id, draft.id)}
          />
        ) : proposals && read ? (
          <>
            {proposed > 0 ? (
              <ProposalForm
                action={applyRetification.bind(null, myExam.id, draft.id)}
                note={draft.note}
                groups={proposalGroups(proposals)}
              />
            ) : (
              <p className="text-[0.95rem]">
                {proposals.length > 1
                  ? `A IA não encontrou diferenças entre o novo PDF e os dados dos ${proposals.length} cargos lidos. Confira e conclua abaixo.`
                  : `A IA não encontrou diferenças entre o novo PDF e os dados do cargo “${role.name}”. Confira e conclua abaixo.`}
              </p>
            )}
            <UnreadCargos unread={read.unread} missing={read.missing} />
          </>
        ) : canReadWithAi ? (
          <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              A IA lê o novo PDF e compara datas, regras e conteúdo do seu cargo (e, se marcar, dos outros cargos do
              concurso) com o que está cadastrado. Você marca o que aplicar.
            </p>
            <ReadWithAiForm action={readRetificationWithAi.bind(null, myExam.id, draft.id)} otherRoles={current.roles.length - 1} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {aiAvailable()
              ? "A leitura com IA fica com quem enviou o PDF. Atualize os dados à mão abaixo."
              : "A IA não está disponível agora. Atualize os dados à mão abaixo."}
          </p>
        )}
      </section>

      <section aria-labelledby="manual-title" className="grid gap-4 rounded-xl border bg-card p-5 sm:p-6">
        <div className="grid gap-1">
          <h3 id="manual-title" className="font-heading text-lg font-semibold">
            Mudanças registradas até agora
          </h3>
          <p className="text-sm text-muted-foreground">
            Comparação entre os dados de quando a retificação começou e os de agora. Edite o que faltar:
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={`${base}/editar`}>
              <Pencil aria-hidden /> Datas, vagas e cargo
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={`${base}/edital?editar=conteudo#conteudo`}>
              <Pencil aria-hidden /> Conteúdo programático
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={`${base}/edital?editar=regras#regras`}>
              <Pencil aria-hidden /> Regras da prova
            </Link>
          </Button>
        </div>
        {!baseline ? (
          <Alert>
            <AlertTitle>Não deu para comparar</AlertTitle>
            <AlertDescription>Os dados de quando a retificação começou não foram encontrados. A versão fica registrada sem a lista de mudanças.</AlertDescription>
          </Alert>
        ) : soFar.length === 0 ? (
          <p className="text-[0.95rem] text-muted-foreground">Nenhum dado mudou ainda.</p>
        ) : (
          <ChangeGroups groups={soFar} />
        )}
        <ConcludeForm action={concludeRetification.bind(null, myExam.id, draft.id)} note={draft.note} hasChanges={soFar.length > 0} />
      </section>
    </>
  );
}

// One group per section and, with more than one cargo read, per cargo; dates come once, with the person's cargo.
function proposalGroups(proposals: CargoProposal[]): ProposalGroup[] {
  const several = proposals.filter((p) => p.proposal.changes.length > 0).length > 1;
  const groups: ProposalGroup[] = [];
  for (const { roleId, roleName, proposal } of proposals) {
    for (const section of CHANGE_SECTIONS) {
      const items = proposal.changes
        .map((c) => ({ c, d: describeChange(c.change) }))
        .filter(({ d }) => d.section === section)
        .map(({ c, d }) => ({ id: proposalValue(roleId, c.id), text: d.text, checked: c.checked }));
      if (items.length) groups.push({ title: several && section !== "Datas" ? `${section} · ${roleName}` : section, items });
    }
  }
  return groups;
}

/** Cargos of the concurso the AI did not compare: they are adjusted by hand before concluding. */
function UnreadCargos({ unread, missing }: { unread: { name: string; quota: boolean }[]; missing: string[] }) {
  if (unread.length === 0 && missing.length === 0) return null;
  const quota = unread.filter((c) => c.quota).map((c) => c.name);
  const skipped = unread.filter((c) => !c.quota).map((c) => c.name);
  const list = (names: string[]) => names.map((n) => `“${n}”`).join(", ");
  return (
    <Alert>
      <AlertTitle>Cargos que a IA não comparou</AlertTitle>
      <AlertDescription>
        <ul className="grid list-disc gap-1 pl-5">
          {quota.length > 0 && <li>Sem leitura, porque a cota de IA acabou: {list(quota)}.</li>}
          {skipped.length > 0 && <li>Não lidos nesta leitura (só o seu cargo foi pedido): {list(skipped)}.</li>}
          {missing.length > 0 && <li>Não aparecem com o mesmo nome no novo PDF: {list(missing)}.</li>}
        </ul>
        <p className="mt-2">Ajuste esses cargos à mão antes de concluir; as mudanças entram na mesma versão.</p>
      </AlertDescription>
    </Alert>
  );
}

function RetificationSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Carregando">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-40 rounded-xl" />
      <Skeleton className="h-56 rounded-xl" />
    </div>
  );
}
