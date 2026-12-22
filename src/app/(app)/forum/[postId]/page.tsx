import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Bot, EyeOff, MessagesSquare, Pin } from "lucide-react";
import { ForumSkeleton } from "@/components/forum/forum-bits";
import { ForumThreadView } from "@/components/forum/thread";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { topicPage } from "@/lib/forum/queries";

export const metadata: Metadata = { title: "Tópico do fórum" };

// Global route (the reply notice points here): a concurso topic with its replies.
export default function TopicPage({ params }: PageProps<"/forum/[postId]">) {
  return (
    <div className="mx-auto max-w-reading">
      <Suspense fallback={<ForumSkeleton />}>
        <Topic params={params} />
      </Suspense>
    </div>
  );
}

async function Topic({ params }: { params: Promise<{ postId: string }> }) {
  const [user, { postId }] = await Promise.all([requireUser(), params]);
  if (!isUuid(postId)) notFound();
  const page = await topicPage(postId);
  if (!page) notFound();
  if ("redirect" in page) redirect(page.redirect);
  const { thread, exam, roleName, userExamId } = page;
  const { root } = thread;
  const back = userExamId ? `/concursos/${userExamId}/forum` : null;

  return (
    <div className="grid gap-6">
      {back ? (
        <Link href={back} className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Fórum do concurso
        </Link>
      ) : (
        <Link href="/radar" className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Radar de concursos
        </Link>
      )}
      <header className="grid gap-2">
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <MessagesSquare className="size-4 text-primary" aria-hidden />
          <span>Fórum · {exam?.title ?? "Concurso"}</span>
          {roleName && <Badge variant="outline">{roleName}</Badge>}
          {root.pinned && (
            <Badge variant="secondary">
              <Pin aria-hidden /> Fixado
            </Badge>
          )}
          {root.aiAnswer && (
            <Badge variant="outline">
              <Bot aria-hidden /> Resposta da IA
            </Badge>
          )}
          {root.hidden && (
            <Badge variant="destructive">
              <EyeOff aria-hidden /> Oculto
            </Badge>
          )}
        </p>
        <h1 className="text-3xl font-semibold break-words">{root.title ?? "Tópico"}</h1>
      </header>
      <ForumThreadView thread={thread} isAdmin={user.isAdmin} titleAsHeading replyAlwaysOpen afterRootDelete={back ?? "/inicio"} />
    </div>
  );
}
