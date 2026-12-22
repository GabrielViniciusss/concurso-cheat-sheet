import { describe, expect, it } from "vitest";
import { toRows } from "./item";

describe("toRows", () => {
  it("clips to the database limits and drops what cannot be saved", () => {
    const { rows, dropped } = toRows("dou", [
      {
        externalId: "1",
        title: `  ${"x".repeat(400)}  `,
        roles: ["A", "A", " ", "B"],
        education: ["superior", "doutorado" as never],
        uf: "pe",
        region: "lua" as never,
        opensAt: "2027-02-10",
        closesAt: "2027-02-01",
        pageUrl: "javascript:alert(1)",
        editalUrl: "https://example.com/edital.pdf",
        salaryMax: -5,
        examId: "not-a-uuid",
        summary: "y".repeat(5000),
      },
      { externalId: "", title: "sem id" },
      { externalId: "2", title: "   " },
    ]);
    expect(dropped).toBe(2);
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row.title).toHaveLength(300);
    expect(row.roles).toEqual(["A", "B"]);
    expect(row.education).toEqual(["superior"]);
    expect(row.uf).toBeNull();
    expect(row.region).toBeNull();
    expect(row.opens_at).toBeNull();
    expect(row.closes_at).toBe("2027-02-01");
    expect(row.page_url).toBeNull();
    expect(row.edital_url).toBe("https://example.com/edital.pdf");
    expect(row.salary_max).toBeNull();
    expect(row.exam_id).toBeNull();
    expect(row.summary).toHaveLength(4000);
    expect(row.source).toBe("dou");
  });

  it("keeps one row per external id", () => {
    const { rows } = toRows("catalog", [
      { externalId: "a", title: "Primeiro" },
      { externalId: "a", title: "Segundo" },
    ]);
    expect(rows.map((row) => row.title)).toEqual(["Segundo"]);
  });
});
