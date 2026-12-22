import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Bell, CheckCheck, ChevronLeft, ChevronRight, Inbox, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { NoticeKindIcon } from "@/components/notifications/notice-kind-icon";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { KIND_LABELS, relativeTime } from "@/lib/notifications/daily";
import { NOTICES_PAGE_SIZE, listNotices, unreadNoticeCount, type Notice } from "@/lib/notifications/queries";
import { cn } from "@/lib/utils";
import { deleteNotice, markAllNoticesRead, openNotice } from "./actions";

export const metadata: Metadata = { title: "Avisos" };

const UNREAD = "nao-lidos";

export default function NoticesPage({ searchParams }: PageProps<"/avisos">) {
  return (
    <div className="mx-auto max-w-reading">
      <PageHeader
        title="Avisos"
        description="Respostas no fórum, prazos de inscrição, datas de prova, editais atualizados e concursos novos dos seus filtros do Radar."
      />
      <Suspense fallback={<NoticesSkeleton />}>
        <NoticesContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function pageHref(onlyUnread: boolean, page: number): string {
  const params = new URLSearchParams();
  if (onlyUnread) params.set("mostrar", UNREAD);
  if (page > 1) params.set("pagina", String(page));
  const query = params.toString();
  return query ? `/avisos?${query}` : "/avisos";
}

async function NoticesContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const onlyUnread = params.mostrar === UNREAD;
  const rawPage = Array.isArray(params.pagina) ? params.pagina[0] : params.pagina;
  const page = Math.max(1, Math.min(1000, Number(rawPage) || 1));
  const [{ notices, total }, unread] = await Promise.all([listNotices(onlyUnread, page), unreadNoticeCount()]);
  const pages = Math.max(1, Math.ceil(total / NOTICES_PAGE_SIZE));

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Mostrar" className="flex gap-1 rounded-lg border bg-card p-1">
          {[
            { label: "Todos", unread: false },
            { label: unread > 0 ? `Não lidos (${unread})` : "Não lidos", unread: true },
          ].map((tab) => (
            <Link
              key={tab.label}
              href={pageHref(tab.unread, 1)}
              aria-current={tab.unread === onlyUnread ? "page" : undefined}
              className={cn(
                "inline-flex min-h-10 items-center rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                tab.unread === onlyUnread && "bg-primary/10 text-primary hover:text-primary",
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        {unread > 0 && (
          <form action={markAllNoticesRead}>
            <Button type="submit" variant="outline">
              <CheckCheck aria-hidden /> Marcar todos como lidos
            </Button>
          </form>
        )}
      </div>

      {notices.length === 0 ? (
        onlyUnread ? (
          <EmptyState
            icon={CheckCheck}
            title="Nada novo"
            action={
              <Button variant="outline" asChild>
                <Link href="/avisos">Ver todos os avisos</Link>
              </Button>
            }
          >
            Você já leu todos os avisos.
          </EmptyState>
        ) : page > 1 ? (
          <EmptyState icon={Inbox} title="Esta página está vazia" action={<Button variant="outline" asChild><Link href="/avisos">Voltar ao início</Link></Button>} />
        ) : (
          <EmptyState
            icon={Bell}
            title="Nenhum aviso por enquanto"
            action={
              <Button asChild>
                <Link href="/radar">Ir para o Radar</Link>
              </Button>
            }
          >
            Os avisos aparecem aqui quando respondem você no fórum, quando o prazo de inscrição ou a prova de um concurso seu
            se aproxima, quando o edital muda e quando surge um concurso novo num filtro salvo do Radar.
          </EmptyState>
        )
      ) : (
        <ol className="grid gap-3">
          {notices.map((notice) => (
            <li key={notice.id}>
              <NoticeItem notice={notice} timezone={user.timezone} />
            </li>
          ))}
        </ol>
      )}

      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
          {page > 1 ? (
            <Button variant="outline" asChild>
              <Link href={pageHref(onlyUnread, page - 1)}>
                <ChevronLeft aria-hidden /> Anterior
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Página {Math.min(page, pages)} de {pages}
          </span>
          {page < pages ? (
            <Button variant="outline" asChild>
              <Link href={pageHref(onlyUnread, page + 1)}>
                Próxima <ChevronRight aria-hidden />
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      )}

      <p className="text-sm text-muted-foreground">Avisos lidos somem sozinhos depois de 90 dias.</p>
    </div>
  );
}

function NoticeItem({ notice, timezone }: { notice: Notice; timezone: string }) {
  const unread = !notice.readAt;
  return (
    <article
      className={cn(
        "flex gap-3 rounded-xl border bg-card p-4 transition-colors focus-within:border-ring",
        unread && "border-primary/40 bg-primary/5",
      )}
    >
      <span
        className={cn(
          "mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground",
          unread && "bg-primary/15 text-primary",
        )}
      >
        <NoticeKindIcon kind={notice.kind} className="size-4.5" />
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          {notice.kind && <span>{KIND_LABELS[notice.kind]}</span>}
          <span aria-hidden>·</span>
          <time dateTime={notice.createdAt}>{relativeTime(notice.createdAt, timezone)}</time>
          {unread && (
            <span className="inline-flex items-center gap-1 font-medium text-primary">
              <span aria-hidden className="size-2 rounded-full bg-primary" />
              Não lido
            </span>
          )}
        </p>
        <form action={openNotice.bind(null, notice.id)}>
          <button
            type="submit"
            className={cn(
              "min-h-10 text-left text-base leading-snug underline-offset-2 hover:underline focus-visible:underline",
              unread ? "font-semibold" : "font-medium",
            )}
          >
            {notice.title}
          </button>
        </form>
        {notice.body && <p className="text-sm break-words text-muted-foreground">{notice.body}</p>}
      </div>
      <form action={deleteNotice.bind(null, notice.id)} className="shrink-0">
        <Button type="submit" variant="ghost" size="icon" aria-label={`Apagar o aviso “${notice.title}”`} className="size-10 text-muted-foreground hover:text-destructive">
          <Trash2 aria-hidden />
        </Button>
      </form>
    </article>
  );
}

function NoticesSkeleton() {
  return (
    <div className="grid gap-5" aria-label="Carregando">
      <Skeleton className="h-12 w-56 rounded-lg" />
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}
