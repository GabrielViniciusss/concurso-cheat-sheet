import { describe, expect, it } from "vitest";
import { HOME_PATH, isGuestOnlyPath, isPublicPath, safeNextPath } from "./routes";

describe("safeNextPath", () => {
  it("keeps same-site paths with query and hash", () => {
    expect(safeNextPath("/conta")).toBe("/conta");
    expect(safeNextPath("/concursos/1?aba=hoje#bloco-2")).toBe("/concursos/1?aba=hoje#bloco-2");
  });

  it.each([
    "https://evil.example/phish",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "conta",
    "/\u0000x",
    "",
    null,
    undefined,
  ])("falls back for %s", (input) => {
    expect(safeNextPath(input as string | null | undefined)).toBe(HOME_PATH);
  });

  it("uses the given fallback", () => {
    expect(safeNextPath("https://x.y", "/redefinir-senha")).toBe("/redefinir-senha");
  });
});

describe("route access", () => {
  it("treats auth pages and email links as public", () => {
    for (const path of ["/", "/entrar", "/cadastrar", "/recuperar-senha", "/auth/confirm", "/api/cron/limpar-uploads"]) {
      expect(isPublicPath(path)).toBe(true);
    }
  });

  it("protects everything else, including password reset", () => {
    for (const path of ["/inicio", "/conta", "/redefinir-senha", "/entrar-falso", "/concursos/1", "/api/outra"]) {
      expect(isPublicPath(path)).toBe(false);
    }
  });

  it("sends signed-in users away from guest pages only", () => {
    expect(isGuestOnlyPath("/entrar")).toBe(true);
    expect(isGuestOnlyPath("/recuperar-senha")).toBe(false);
  });
});
