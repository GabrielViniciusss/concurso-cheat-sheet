import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Bot, EyeOff, Globe, MessageSquare, MessagesSquare, Pin, Plus, ThumbsUp } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { chipClass, ForumSkeleton, LoadMore, SortLinks } from "@/components/forum/forum-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { excerpt, parsePages, parseSort, SORT_PARAMS, type ForumSort } from "@/lib/forum/model";
import { examHasTopics, examTopics } from "@/lib/forum/queries";
import { createClient } from "@/lib/supabase/server";
import { loadExam } from "../exam-header";

export const metadata: Metadata = { title: "Fórum do concurso" };

export default function ExamForumPage({ params, searchParams }: PageProps<"/concursos/[id]/forum">) {
  return (
    <Suspense fallback={<ForumSkeleton />}>
      <ExamForum params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const ALL_ROLES = "todos";

async function ExamForum({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [user, myExam, query] = await Promise.all([requireUser(), loadExam(params), searchParams]);
  const { exam } = myExam;
  const base = `/concursos/${myExam.id}/forum`;

  if (!exam.isPublic) {
    return (
      <EmptyState
        icon={Globe}
        title="Fórum só para concursos do catálogo"
        action={
          <Button asChild>
            <Link href={`/concursos/${myExam.id}/sobre#catalog-request-title`}>Sugerir para o catálogo</Link>
          </Button>
        }
      >
        Este concurso foi cadastrado por você e só você o vê. O fórum é compartilhado entre todos que acompanham um concurso do catálogo:
        sugira este concurso e, quando o administrador aprovar, o fórum abre.
      </EmptyState>
    );
  }

  const supabase = await createClient();
  const { data: roles } = await supabase.from("exam_roles").select("id, name").eq("exam_id", exam.id).order("position");
  const roleList = roles ?? [];
  const roleNames = new Map(roleList.map((role) => [role.id, role.name]));
  const rawRole = typeof query.cargo === "string" ? query.cargo : null;
  const roleFilter = roleList.length < 2 || rawRole === ALL_ROLES ? null : rawRole && roleNames.has(rawRole) ? rawRole : myExam.role.id;
  const sort = parseSort(query.ordem, "recent");
  const pages = parsePages(query.pagina);

  // The database filters by cargo (the cargo's topics plus the general ones) and sorts, a page at a time.
  const { topics, total } = await examTopics(exam.id, roleFilter, { sort, pages });
  const anyTopic = total > 0 || (roleFilter !== null && (await examHasTopics(exam.id)));
  const href = (next: { sort?: ForumSort; role?: string | null; pages?: number }) => {
    const params = new URLSearchParams();
    const role = next.role === undefined ? (roleFilter ?? ALL_ROLES) : (next.role ?? ALL_ROLES);
    if (roleList.length > 1 && role !== myExam.role.id) params.set("cargo", role);
    params.set("ordem", SORT_PARAMS[next.sort ?? sort]);
    if (next.pages && next.pages > 1) params.set("pagina", String(next.pages));
    return `${base}?${params}`;
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid gap-1">
          <h2 className="text-2xl font-semibold">Fórum</h2>
          <p className="max-w-prose text-muted-foreground">
            Edital, prova, dicas de estudo e convocação, com todo mundo que acompanha este concurso. Aparece só seu nome de exibição.
          </p>
        </div>
        <Button asChild className="self-start sm:self-auto">
          <Link href={`${base}/novo`}>
            <Plus aria-hidden /> Novo tópico
          </Link>
        </Button>
      </div>

      {!anyTopic ? (
        <EmptyState
          icon={MessagesSquare}
          title="Nenhum tópico ainda"
          action={
            <Button asChild>
              <Link href={`${base}/novo`}>Abrir o primeiro tópico</Link>
            </Button>
          }
        >
          Pergunte sobre o edital, conte como está estudando ou avise sobre a convocação.
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {roleList.length > 1 ? (
              <nav aria-label="Cargo" className="flex flex-wrap gap-2">
                <Link href={href({ role: null })} aria-current={!roleFilter ? "page" : undefined} className={chipClass} scroll={false}>
                  Todos os cargos
                </Link>
                {roleList.map((role) => (
                  <Link key={role.id} href={href({ role: role.id })} aria-current={roleFilter === role.id ? "page" : undefined} className={chipClass} scroll={false}>
                    {role.name}
                  </Link>
                ))}
              </nav>
            ) : (
              <span />
            )}
            <SortLinks sort={sort} href={(next) => href({ sort: next })} />
          </div>

          {topics.length === 0 ? (
            <EmptyState
              icon={MessagesSquare}
              title="Nenhum tópico deste cargo"
              action={
                <Button variant="outline" asChild>
                  <Link href={href({ role: null })}>Ver todos os cargos</Link>
                </Button>
              }
            >
              Os tópicos sem cargo aparecem em todos os filtros.
            </EmptyState>
          ) : (
            <ol className="grid divide-y rounded-xl border bg-card" aria-label="Tópicos">
              {topics.map(({ post, lastActivity }) => (
                <li key={post.id}>
                  <Link href={`/forum/${post.id}`} className="grid gap-1.5 px-4 py-3 hover:bg-muted">
                    <span className="flex flex-wrap items-center gap-2">
                      {post.pinned && (
                        <Badge variant="secondary">
                          <Pin aria-hidden /> Fixado
                        </Badge>
                      )}
                      {post.hidden && (
                        <Badge variant="destructive">
                          <EyeOff aria-hidden /> Oculto
                        </Badge>
                      )}
                      {post.aiAnswer && (
                        <Badge variant="outline">
                          <Bot aria-hidden /> Resposta da IA
                        </Badge>
                      )}
                      <span className="font-medium">{post.title ?? excerpt(post.body, 80)}</span>
                    </span>
                    {!post.deleted && <span className="text-sm text-muted-foreground">{excerpt(post.body, 140)}</span>}
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                      <span>{post.authorName}</span>
                      {post.roleId && roleNames.has(post.roleId) && <Badge variant="outline">{roleNames.get(post.roleId)}</Badge>}
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="size-3.5" aria-hidden />
                        {post.replyCount === 1 ? "1 resposta" : `${post.replyCount} respostas`}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="size-3.5" aria-hidden />
                        {post.usefulCount === 1 ? "1 útil" : `${post.usefulCount} úteis`}
                      </span>
                      <span>Última atividade {formatDateTime(lastActivity, user.timezone)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          <LoadMore shown={topics.length} total={total} pages={pages} href={(next) => href({ pages: next })} noun="tópicos" />
        </>
      )}
    </div>
  );
}
