import { describe, expect, it } from "vitest";
import { groupPrivateExams, isProbableDuplicate, toPrivateExamRow, type PrivateExamRow } from "./duplicates";

const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);

function exam(id: string, overrides: Partial<PrivateExamRow> = {}): PrivateExamRow {
  return {
    id,
    title: `Concurso ${id}`,
    organization: null,
    banca: null,
    editalSha256: null,
    hasEdital: false,
    roles: 1,
    members: 1,
    createdBy: `user-${id}`,
    createdAt: `2026-12-0${id.length}T10:00:00Z`,
    matchKey: `concurso ${id}|`,
    pendingRequestId: null,
    catalog: null,
    notifiedAt: null,
    ...overrides,
  };
}

describe("groupPrivateExams", () => {
  it("joins copies with the same edital file", () => {
    const groups = groupPrivateExams([exam("1", { editalSha256: SHA_A }), exam("2", { editalSha256: SHA_A }), exam("3", { editalSha256: SHA_B })]);
    expect(groups.map((group) => group.exams.map((row) => row.id).sort())).toEqual([["1", "2"], ["3"]]);
    expect(groups[0].reasons).toEqual(["edital"]);
    expect(groups[1].reasons).toEqual([]);
  });

  it("joins copies with the same normalized title and organization", () => {
    const groups = groupPrivateExams([exam("1", { matchKey: "tjpb|tribunal" }), exam("2", { matchKey: "tjpb|tribunal" }), exam("3", { matchKey: "tjpb|" })]);
    expect(groups[0].exams.map((row) => row.id).sort()).toEqual(["1", "2"]);
    expect(groups[0].reasons).toEqual(["title"]);
    expect(groups).toHaveLength(2);
  });

  it("joins through a third copy and gives both reasons", () => {
    // 1 and 2 share the file, 2 and 3 share the title: one group.
    const groups = groupPrivateExams([
      exam("1", { editalSha256: SHA_A, matchKey: "x|" }),
      exam("2", { editalSha256: SHA_A, matchKey: "y|" }),
      exam("3", { matchKey: "y|" }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].exams).toHaveLength(3);
    expect(groups[0].reasons).toEqual(["edital", "title"]);
  });

  it("puts probable duplicates first: copies, or a single copy of a catalog concurso", () => {
    const catalog = { id: "pub", title: "TJPB", sameEdital: false };
    const groups = groupPrivateExams([
      exam("1", { createdAt: "2026-12-20T00:00:00Z" }),
      exam("2", { createdAt: "2026-12-01T00:00:00Z", catalog }),
      exam("3", { createdAt: "2026-12-02T00:00:00Z", editalSha256: SHA_A }),
      exam("4", { createdAt: "2026-12-03T00:00:00Z", editalSha256: SHA_A }),
    ]);
    expect(groups.map((group) => group.exams[0].id)).toEqual(["4", "2", "1"]);
    expect(groups.map(isProbableDuplicate)).toEqual([true, true, false]);
    expect(groups[1].catalog).toEqual(catalog);
  });

  it("prefers a catalog match by the same edital for the group", () => {
    const byTitle = { id: "p1", title: "Por nome", sameEdital: false };
    const byFile = { id: "p2", title: "Por arquivo", sameEdital: true };
    const [group] = groupPrivateExams([
      exam("1", { editalSha256: SHA_A, catalog: byTitle, createdAt: "2026-12-10T00:00:00Z" }),
      exam("2", { editalSha256: SHA_A, catalog: byFile }),
    ]);
    expect(group.catalog).toEqual(byFile);
  });

  it("does not join concursos without an edital file just because both lack one", () => {
    const groups = groupPrivateExams([exam("1"), exam("2")]);
    expect(groups).toHaveLength(2);
    expect(groups.every((group) => !isProbableDuplicate(group))).toBe(true);
  });
});

describe("toPrivateExamRow", () => {
  it("maps the database row and leaves catalog empty without a match", () => {
    const row = toPrivateExamRow({
      id: "1",
      title: "TJPB",
      organization: "Tribunal",
      banca: "FCC",
      edital_sha256: null,
      has_edital: true,
      roles: 2,
      members: 1,
      created_by: "u",
      created_at: "2026-12-01T00:00:00Z",
      match_key: "tjpb|tribunal",
      pending_request_id: null,
      catalog_id: null,
      catalog_title: null,
      catalog_same_edital: null,
      notified_at: null,
    });
    expect(row.catalog).toBeNull();
    expect(row.matchKey).toBe("tjpb|tribunal");
    expect(row.hasEdital).toBe(true);
  });
});
