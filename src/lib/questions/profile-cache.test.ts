import { beforeEach, describe, expect, it, vi } from "vitest";

const revalidateTag = vi.fn();
let row: unknown = null;

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidateTag: (...args: unknown[]) => revalidateTag(...args) }));
vi.mock("@/lib/supabase/admin", () => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: row }) };
  return { createAdminClient: () => ({ from: () => query }) };
});

const { bancaProfileTag, expireBancaProfile, expireExamProfile, expireProfileOfExam, expireProfileOfQuestion } = await import("./profile-cache");

beforeEach(() => {
  revalidateTag.mockClear();
  row = null;
});

describe("banca profile invalidation", () => {
  it("expires the banca's tag without serving a stale copy", () => {
    expireBancaProfile("b1");
    expect(revalidateTag).toHaveBeenCalledWith(bancaProfileTag("b1"), { expire: 0 });
    expireBancaProfile(null);
    expect(revalidateTag).toHaveBeenCalledTimes(1);
  });

  it("expires only for published exams (an exam in review is not in the profile)", () => {
    expireExamProfile({ status: "review", banca: { id: "b1" } });
    expireExamProfile(null);
    expect(revalidateTag).not.toHaveBeenCalled();
    expireExamProfile({ status: "published", banca: { id: "b1" } });
    expect(revalidateTag).toHaveBeenCalledWith("banca-profile:b1", { expire: 0 });
  });

  it("finds the banca of an exam or of a question", async () => {
    row = { banca_id: "b2", status: "published" };
    await expireProfileOfExam("e1");
    expect(revalidateTag).toHaveBeenLastCalledWith("banca-profile:b2", { expire: 0 });

    row = { exam: { banca_id: "b3", status: "published" } };
    await expireProfileOfQuestion("q1");
    expect(revalidateTag).toHaveBeenLastCalledWith("banca-profile:b3", { expire: 0 });

    // A question typed in by hand or an inédita has no exam: nothing to expire.
    row = { exam: null };
    await expireProfileOfQuestion("q2");
    expect(revalidateTag).toHaveBeenCalledTimes(2);
  });
});
