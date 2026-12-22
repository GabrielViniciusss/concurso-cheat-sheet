import { describe, expect, it } from "vitest";
import {
  buildThreads,
  citationSegments,
  doubtPostBody,
  excerpt,
  forumErrorMessage,
  matchesRole,
  MAX_BODY,
  parseSort,
  postHref,
  RATE_LIMITED_MESSAGE,
  sortThreads,
  type ForumPost,
} from "./model";

const Q = "11111111-1111-4111-8111-111111111111";

function post(id: string, extra: Partial<ForumPost> = {}): ForumPost {
  return {
    id,
    authorId: "a",
    authorName: "Ana",
    mine: false,
    questionId: Q,
    examId: null,
    parentId: null,
    roleId: null,
    title: null,
    body: `texto ${id}`,
    aiAnswer: false,
    hidden: false,
    pinned: false,
    usefulCount: 0,
    replyCount: 0,
    edited: false,
    deleted: false,
    createdAt: "2026-12-20T10:00:00Z",
    createdLabel: "",
    votedByMe: false,
    ...extra,
  };
}

describe("buildThreads", () => {
  it("hangs replies on their root, oldest first, and tracks the last activity", () => {
    const threads = buildThreads([
      post("r2", { parentId: "root", createdAt: "2026-12-20T12:00:00Z" }),
      post("root"),
      post("r1", { parentId: "root", createdAt: "2026-12-20T11:00:00Z" }),
    ]);
    expect(threads).toHaveLength(1);
    expect(threads[0].replies.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(threads[0].lastActivity).toBe("2026-12-20T12:00:00Z");
  });

  it("drops replies without a visible root and deleted roots with nothing left", () => {
    const threads = buildThreads([
      post("orphan", { parentId: "hidden-root" }),
      post("gone", { deleted: true }),
      post("kept", { deleted: true }),
      post("reply", { parentId: "kept" }),
    ]);
    expect(threads.map((t) => t.root.id)).toEqual(["kept"]);
  });
});

describe("sortThreads", () => {
  const t = (id: string, useful: number, last: string, pinned = false) => ({ root: post(id, { usefulCount: useful, pinned }), lastActivity: last });
  const list = [t("old-useful", 5, "2026-12-01"), t("new", 0, "2026-12-20"), t("pinned", 0, "2026-11-01", true), t("mid", 5, "2026-12-10")];

  it("puts pinned first, then the most useful (ties by latest activity)", () => {
    expect(sortThreads(list, "useful").map((x) => x.root.id)).toEqual(["pinned", "mid", "old-useful", "new"]);
  });

  it("puts pinned first, then the latest activity", () => {
    expect(sortThreads(list, "recent").map((x) => x.root.id)).toEqual(["pinned", "new", "mid", "old-useful"]);
  });
});

describe("helpers", () => {
  it("parses the order from the URL", () => {
    expect(parseSort("uteis", "recent")).toBe("useful");
    expect(parseSort("recentes", "useful")).toBe("recent");
    expect(parseSort(undefined, "recent")).toBe("recent");
    expect(parseSort(["uteis"], "recent")).toBe("recent");
  });

  it("filters topics by cargo, keeping the general ones", () => {
    expect(matchesRole("r1", "r1")).toBe(true);
    expect(matchesRole(null, "r1")).toBe(true);
    expect(matchesRole("r2", "r1")).toBe(false);
    expect(matchesRole("r2", null)).toBe(true);
  });

  it("cuts Markdown into plain text", () => {
    expect(excerpt("## Título\n\n**negrito** e [link](https://x.y)")).toBe("Título negrito e link");
    expect(excerpt("a".repeat(50), 10)).toBe(`${"a".repeat(9)}…`);
  });

  it("points at the same routes as the reply notice", () => {
    expect(postHref({ id: "p", parentId: "root", questionId: Q })).toBe(`/questoes/${Q}/forum#p-p`);
    expect(postHref({ id: "p", parentId: "root", questionId: null })).toBe("/forum/root#p-p");
    expect(postHref({ id: "root", parentId: null, questionId: null })).toBe("/forum/root#p-root");
  });
});

describe("forumErrorMessage", () => {
  it("maps the per-minute limit", () => {
    expect(forumErrorMessage({ code: "P0001", hint: "rate_limited", message: "forum: rate limited" })).toBe(RATE_LIMITED_MESSAGE);
    expect(RATE_LIMITED_MESSAGE).toBe("Muitas publicações seguidas; espere um minuto.");
  });

  it("maps a closed thread, a refused insert and anything else", () => {
    expect(forumErrorMessage({ code: "23514", message: "forum: parent not available" })).toMatch(/não aceita mais respostas/);
    expect(forumErrorMessage({ code: "42501", message: "new row violates row-level security policy" })).toMatch(/não pode publicar/);
    expect(forumErrorMessage({ code: "XX000", message: "boom" })).toMatch(/Algo deu errado/);
    expect(forumErrorMessage(null)).toMatch(/Algo deu errado/);
  });
});

describe("citationSegments", () => {
  it("turns bare question and material paths into links", () => {
    const m = "22222222-2222-4222-8222-222222222222";
    expect(citationSegments(`Veja /questoes/${Q} e (/materiais/${m}).`)).toEqual([
      { type: "text", value: "Veja " },
      { type: "link", href: `/questoes/${Q}`, label: "Questão citada" },
      { type: "text", value: " e (" },
      { type: "link", href: `/materiais/${m}`, label: "Material citado" },
      { type: "text", value: ")." },
    ]);
  });

  it("leaves other paths and glued text alone", () => {
    expect(citationSegments(`/radar e x/questoes/${Q} e /questoes/abc`)).toEqual([{ type: "text", value: `/radar e x/questoes/${Q} e /questoes/abc` }]);
  });
});

describe("doubtPostBody", () => {
  it("puts the question and the AI's answer together", () => {
    expect(doubtPostBody({ question: " Por que\na B? ", answer: "Porque sim.\n" })).toBe("**Minha dúvida:** Por que a B?\n\n**Resposta da IA:**\n\nPorque sim.");
  });

  it("fits the forum's limit", () => {
    expect(doubtPostBody({ question: "q", answer: "x".repeat(MAX_BODY) }).length).toBe(MAX_BODY);
  });
});
