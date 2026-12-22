import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookOpenCheck } from "lucide-react";
import { getTopics, listMyExams } from "@/lib/exams/queries";
import { groupTopics } from "@/lib/exams/topics";
import { getOwnMaterial } from "@/lib/materials/queries";
import { parseSections } from "@/lib/materials/sections";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { saveLinks } from "../../actions";
import { LinksForm, type LinkExam } from "./links-form";

export const metadata: Metadata = { title: "Concursos e tópicos do material" };

export default function MaterialLinksPage({ params }: PageProps<"/materiais/[id]/ligar">) {
  return (
    <div className="mx-auto max-w-reading">
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Links params={params} />
      </Suspense>
    </div>
  );
}

async function Links({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [material, myExams] = await Promise.all([getOwnMaterial(id), listMyExams()]);
  if (!material) notFound();

  const linkedExams = new Set(material.exams.map((exam) => exam.id));
  const linkedTopics = new Map((material.topics ?? []).filter((link) => link.topic).map((link) => [link.topic!.id, link.sections]));
  const exams: LinkExam[] = await Promise.all(
    myExams.map(async (myExam) => {
      const topics = await getTopics(myExam.role.id);
      return {
        id: myExam.id,
        title: myExam.exam.title,
        roleName: myExam.role.name,
        linked: linkedExams.has(myExam.id),
        groups: groupTopics(topics).map((group) => ({
          discipline: group.discipline,
          topics: group.topics.map((topic) => ({ id: topic.id, text: topic.text, linked: linkedTopics.has(topic.id), sections: linkedTopics.get(topic.id) ?? null })),
        })),
      };
    }),
  );

  const sections = material.kind === "markdown" && material.content ? parseSections(material.content).filter((section) => section.number && !section.number.includes(".")) : [];
  const sectionHint = sections.length
    ? `Seções deste material: ${sections.map((section) => `${section.number}. ${section.title}`).join(" · ")}. Deixe em branco para o material inteiro.`
    : "Deixe as seções em branco para o material inteiro.";

  return (
    <>
      <PageHeader title="Concursos e tópicos" description={`Onde “${material.title}” é usado. Os tópicos marcados contam na cobertura do edital.`} />
      {exams.length === 0 ? (
        <EmptyState icon={BookOpenCheck} title="Você ainda não tem concursos" action={<Button asChild><Link href="/concursos/novo">Cadastrar concurso</Link></Button>}>
          Cadastre um concurso para ligar este material aos tópicos do edital.
        </EmptyState>
      ) : (
        <LinksForm action={saveLinks.bind(null, material.id)} exams={exams} sectionHint={sectionHint} cancelHref={`/materiais/${material.id}`} />
      )}
    </>
  );
}
