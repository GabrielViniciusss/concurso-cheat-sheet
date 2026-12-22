import { describe, expect, it } from "vitest";
import { parseRobots, patternMatches, robotsAllows } from "./robots";

const TOKEN = "ConcursosCheatsheet";

describe("robots.txt", () => {
  it("allows everything without a file, without rules or without a matching group", () => {
    expect(robotsAllows("", TOKEN, "/prova.pdf")).toBe(true);
    expect(robotsAllows("User-agent: *\n", TOKEN, "/prova.pdf")).toBe(true);
    expect(robotsAllows("User-agent: Googlebot\nDisallow: /\n", TOKEN, "/prova.pdf")).toBe(true);
  });

  it("uses the * group", () => {
    const text = "User-agent: *\nDisallow: /pdf/\n";
    expect(robotsAllows(text, TOKEN, "/pdf/prova.pdf")).toBe(false);
    expect(robotsAllows(text, TOKEN, "/provas/prova.pdf")).toBe(true);
  });

  it("prefers our own group over * (case-insensitive, version ignored)", () => {
    const text = "User-agent: *\nDisallow: /\n\nUser-agent: concursoscheatsheet/1.0\nAllow: /\n";
    expect(robotsAllows(text, TOKEN, "/prova.pdf")).toBe(true);
    const blocked = "User-agent: *\nAllow: /\n\nUser-agent: ConcursosCheatsheet\nDisallow: /arquivos\n";
    expect(robotsAllows(blocked, TOKEN, "/arquivos/x.pdf")).toBe(false);
  });

  it("merges consecutive user-agent lines into one group and splits groups after rules", () => {
    const groups = parseRobots("User-agent: a\nUser-agent: b\nDisallow: /x\nUser-agent: c\nDisallow: /y\n");
    expect(groups).toHaveLength(2);
    expect(groups[0].agents).toEqual(["a", "b"]);
    expect(groups[1].rules).toEqual([{ allow: false, pattern: "/y" }]);
  });

  it("ignores comments, unknown lines, empty Disallow and rules before any user-agent", () => {
    const text = "Disallow: /\n# comment\nUser-agent: * # all\nCrawl-delay: 10\nDisallow:\nSitemap: https://x/s.xml\n";
    expect(robotsAllows(text, TOKEN, "/qualquer.pdf")).toBe(true);
  });

  it("uses the longest match, and Allow wins a tie", () => {
    const text = "User-agent: *\nDisallow: /docs/\nAllow: /docs/provas/\n";
    expect(robotsAllows(text, TOKEN, "/docs/provas/a.pdf")).toBe(true);
    expect(robotsAllows(text, TOKEN, "/docs/outros/a.pdf")).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /a\nAllow: /a\n", TOKEN, "/a")).toBe(true);
  });

  it("supports * and $ in patterns", () => {
    expect(patternMatches("/*.pdf$", "/x/y.pdf")).toBe(true);
    expect(patternMatches("/*.pdf$", "/x/y.pdf?v=1")).toBe(false);
    expect(patternMatches("*.pdf", "/x/y.pdf?v=1")).toBe(true);
    expect(patternMatches("/a*b", "/a/zzz/b/c")).toBe(true);
    expect(patternMatches("/a.b", "/axb")).toBe(false);
    // PCI blocks every PDF like this:
    expect(robotsAllows("User-agent: *\nDisallow: /pdf/\nDisallow: *.pdf\n", TOKEN, "/provas/x.pdf")).toBe(false);
  });

  it("matches the query string and normalizes percent escapes and accents", () => {
    expect(robotsAllows("User-agent: *\nDisallow: /busca?\n", TOKEN, "/busca?q=1")).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /a%2fb\n", TOKEN, "/a%2Fb")).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /edição\n", TOKEN, "/edi%C3%A7%C3%A3o/p.pdf")).toBe(false);
  });

  it("always allows /robots.txt itself", () => {
    expect(robotsAllows("User-agent: *\nDisallow: /\n", TOKEN, "/robots.txt")).toBe(true);
  });
});
