import { describe, expect, it } from "vitest";
import { copyTitle, exactEmailMatch, ownerFolderOf, shareSchema } from "./share-model";

describe("shareSchema", () => {
  it("normalizes the e-mail", () => {
    expect(shareSchema.parse({ email: "  Ana.Souza@Example.COM " }).email).toBe("ana.souza@example.com");
  });
  it("refuses what is not an e-mail", () => {
    expect(shareSchema.safeParse({ email: "ana" }).success).toBe(false);
    expect(shareSchema.safeParse({ email: "%@example.com" }).success).toBe(false);
  });
});

describe("exactEmailMatch", () => {
  const users = [
    { id: "1", email: "ana@example.com" },
    { id: "2", email: "mariana@example.com" },
    { id: "3", email: null },
  ];
  it("takes only the exact address, never a substring hit", () => {
    expect(exactEmailMatch(users, "ana@example.com")).toBe("1");
    expect(exactEmailMatch(users, "ANA@example.com")).toBe("1");
    expect(exactEmailMatch(users, "na@example.com")).toBeNull();
  });
});

describe("ownerFolderOf", () => {
  it("reads the owner folder", () => {
    expect(ownerFolderOf("abc/file.pdf")).toBe("abc");
    expect(ownerFolderOf("file.pdf")).toBeNull();
    expect(ownerFolderOf("abc/../x.pdf")).toBeNull();
  });
});

describe("copyTitle", () => {
  it("marks and cuts the title", () => {
    expect(copyTitle("Direito")).toBe("Direito (cópia)");
    expect(copyTitle("x".repeat(300))).toHaveLength(200);
  });
});
