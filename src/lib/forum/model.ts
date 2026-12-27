// Pure forum rules: shapes, thread building, sorting, error messages and citations. Tested in model.test.ts.

export const MAX_BODY = 10000;
export const MIN_TITLE = 3;
export const MAX_TITLE = 200;
export const MIN_REASON = 3;
export const MAX_REASON = 1000;

export const RATE_LIMITED_MESSAGE = "Muitas publicações seguidas; espere um minuto.";
export const BLOCKED_MESSAGE = "Sua conta está bloqueada no fórum. Você continua lendo, mas não pode publicar.";
const GENERIC = "Algo deu errado. Tente de novo em instantes.";

export type ForumSort = "useful" | "recent";
export const SORT_PARAMS: Record<ForumSort, string> = { useful: "uteis", recent: "recentes" };
export const SORT_LABELS: Record<ForumSort, string> = { useful: "Mais úteis", recent: "Recentes" };

export function parseSort(value: unknown, fallback: ForumSort): ForumSort {
  if (value === SORT_PARAMS.useful) return "useful";
  if (value === SORT_PARAMS.recent) return "recent";
  return fallback;
}

/** A post as the pages show it (names and dates already resolved on the server). */
export type ForumPost = {
  id: string;
  authorId: string | null;
  authorName: string;
  mine: boolean;
  questionId: string | null;
  examId: string | null;
  parentId: string | null;
  roleId: string | null;
  title: string | null;
  body: string;
  aiAnswer: boolean;
  hidden: boolean;
  pinned: boolean;
  usefulCount: number;
  replyCount: number;
  edited: boolean;
  deleted: boolean;
  createdAt: string;
  createdLabel: string;
  votedByMe: boolean;
};

export type ForumThread = { root: ForumPost; replies: ForumPost[]; lastActivity: string };

/**
 * Roots with their replies (oldest first). A reply whose root the person cannot see is dropped; a deleted root
 * stays only while it still has replies, so the discussion keeps its context.
 */
export function buildThreads(posts: ForumPost[]): ForumThread[] {
  const roots = new Map<string, ForumThread>();
  for (const post of posts) {
    if (!post.parentId) roots.set(post.id, { root: post, replies: [], lastActivity: post.createdAt });
  }
  for (const post of posts) {
    if (!post.parentId) continue;
    const thread = roots.get(post.parentId);
    if (!thread) continue;
    thread.replies.push(post);
    if (post.createdAt > thread.lastActivity) thread.lastActivity = post.createdAt;
  }
  const threads = [...roots.values()].filter((t) => !t.root.deleted || t.replies.some((r) => !r.deleted));
  for (const thread of threads) thread.replies.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return threads;
}

type Sortable = { root: Pick<ForumPost, "pinned" | "usefulCount" | "createdAt">; lastActivity: string };

/** Pinned first; then the most useful (ties by latest activity) or the latest activity. */
export function sortThreads<T extends Sortable>(threads: T[], sort: ForumSort): T[] {
  return [...threads].sort((a, b) => {
    if (a.root.pinned !== b.root.pinned) return a.root.pinned ? -1 : 1;
    if (sort === "useful" && a.root.usefulCount !== b.root.usefulCount) return b.root.usefulCount - a.root.usefulCount;
    return b.lastActivity.localeCompare(a.lastActivity);
  });
}

// Pagination: the forums show FORUM_PAGE_SIZE discussions per "Carregar mais", counted in the URL (?pagina=N means
// the first N pages), so sorting, the cargo filter and reloading keep working without client state.
export const FORUM_PAGE_SIZE = 50;
export const MAX_FORUM_PAGES = 40;

/** `?pagina=` → how many pages to show (1 when missing or invalid, at most MAX_FORUM_PAGES). */
export function parsePages(value: unknown): number {
  const n = typeof value === "string" && /^\d{1,4}$/.test(value) ? Number(value) : 1;
  return Math.min(Math.max(n, 1), MAX_FORUM_PAGES);
}

/** The ids of a page plus one more the person must see (a linked post's discussion), without repeating it. */
export function withFocus(ids: string[], focus: string | null): string[] {
  return focus && !ids.includes(focus) ? [...ids, focus] : ids;
}

/** Items in the order of `ids` (the database's order); ids without an item are skipped. */
export function inIdOrder<T>(items: T[], ids: string[], idOf: (item: T) => string): T[] {
  const byId = new Map(items.map((item) => [idOf(item), item]));
  return ids.flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  });
}

/** Whether "Carregar mais" applies, and what it says. */
export function moreLabel(shown: number, total: number, pages: number): string | null {
  if (shown >= total || pages >= MAX_FORUM_PAGES) return null;
  const next = Math.min(FORUM_PAGE_SIZE, total - shown);
  return `Carregar mais ${next}`;
}

/** Topics of a concurso forum for a cargo: that cargo's topics plus the general ones (no cargo). */
export function matchesRole(topicRoleId: string | null, filter: string | null): boolean {
  return !filter || !topicRoleId || topicRoleId === filter;
}

/** Plain text of a Markdown post, cut at `max` characters. */
export function excerpt(markdown: string, max = 160): string {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#*_`>|~\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
}

export const postAnchor = (id: string) => `p-${id}`;

/** Where a post lives: the question's forum or the concurso topic page (the same routes the reply notice uses). */
export function postHref(post: { id: string; parentId: string | null; questionId: string | null }): string {
  if (post.questionId) return `/questoes/${post.questionId}/forum#${postAnchor(post.id)}`;
  return `/forum/${post.parentId ?? post.id}#${postAnchor(post.id)}`;
}

type DbError = { code?: string | null; hint?: string | null; message?: string | null } | null | undefined;

/** Database errors of a forum write → a message people can act on. */
export function forumErrorMessage(error: DbError): string {
  if (!error) return GENERIC;
  if (error.hint === "rate_limited" || error.message?.includes("rate limited")) return RATE_LIMITED_MESSAGE;
  if (error.message?.includes("parent not available")) return "Essa publicação não aceita mais respostas.";
  if (error.message?.includes("needs a title")) return "Dê um título ao tópico.";
  if (error.message?.includes("post deleted")) return "Esta publicação foi apagada.";
  if (error.code === "42501") return "Você não pode publicar aqui.";
  if (error.code === "23505") return "Você já fez isso nesta publicação.";
  return GENERIC;
}

// Citing: a bare path to a question or material in the text becomes a link.
const CITATION = /(^|[\s(])(\/(questoes|materiais)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?![\w-])/gi;

export type CitationSegment = { type: "text"; value: string } | { type: "link"; href: string; label: string };

export function citationSegments(text: string): CitationSegment[] {
  const segments: CitationSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(CITATION)) {
    const start = match.index + match[1].length;
    if (start > last) segments.push({ type: "text", value: text.slice(last, start) });
    const href = match[2].toLowerCase();
    segments.push({ type: "link", href, label: match[3].toLowerCase() === "questoes" ? "Questão citada" : "Material citado" });
    last = start + match[2].length;
  }
  if (last < text.length) segments.push({ type: "text", value: text.slice(last) });
  return segments;
}

/** The body of a post published from a saved doubt (the person can still edit it before publishing). */
export function doubtPostBody(doubt: { question: string; answer: string }): string {
  const question = doubt.question.trim().replace(/\s+/g, " ");
  const body = `**Minha dúvida:** ${question}\n\n**Resposta da IA:**\n\n${doubt.answer.trim()}`;
  return body.length > MAX_BODY ? `${body.slice(0, MAX_BODY - 1)}…` : body;
}
