import { describe, expect, it } from "vitest";
import { authErrorMessage, GENERIC_ERROR } from "./errors";
import { deleteAccountSchema, newPasswordSchema, profileSchema, signUpSchema } from "./schemas";

describe("signUpSchema", () => {
  it("normalizes email and trims the name", () => {
    const parsed = signUpSchema.parse({
      displayName: "  Ana  ",
      email: " Ana@Exemplo.COM ",
      password: "12345678",
      confirm: "12345678",
    });
    expect(parsed).toEqual({ displayName: "Ana", email: "ana@exemplo.com", password: "12345678", confirm: "12345678" });
  });

  it("rejects short passwords and empty names", () => {
    const result = signUpSchema.safeParse({ displayName: " ", email: "a@b.co", password: "123", confirm: "123" });
    expect(result.success).toBe(false);
  });

  it("requires the password confirmation to match", () => {
    const result = signUpSchema.safeParse({ displayName: "Ana", email: "a@b.co", password: "12345678", confirm: "12345679" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].path).toEqual(["confirm"]);
  });
});

describe("newPasswordSchema", () => {
  it("requires both passwords to match", () => {
    expect(newPasswordSchema.safeParse({ password: "abcdefgh", confirm: "abcdefgx" }).success).toBe(false);
    expect(newPasswordSchema.safeParse({ password: "abcdefgh", confirm: "abcdefgh" }).success).toBe(true);
  });
});

describe("profileSchema", () => {
  it("accepts IANA time zones and rejects anything else", () => {
    expect(profileSchema.safeParse({ displayName: "Ana", timezone: "America/Recife" }).success).toBe(true);
    expect(profileSchema.safeParse({ displayName: "Ana", timezone: "Lua/Base" }).success).toBe(false);
  });
});

describe("deleteAccountSchema", () => {
  it("only accepts the exact confirmation word", () => {
    expect(deleteAccountSchema.safeParse({ confirmation: "excluir", password: "x" }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ confirmation: "EXCLUIR", password: "x" }).success).toBe(true);
  });
});

describe("authErrorMessage", () => {
  it("maps known codes and falls back for unknown ones", () => {
    expect(authErrorMessage({ code: "invalid_credentials" })).toBe("E-mail ou senha incorretos.");
    expect(authErrorMessage({ code: "something_new" })).toBe(GENERIC_ERROR);
    expect(authErrorMessage(null)).toBe(GENERIC_ERROR);
  });
});
