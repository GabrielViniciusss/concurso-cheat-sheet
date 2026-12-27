import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EditalGeneral, EditalJobState } from "./edital-schemas";

// The shared edital cache may only ever hold a reading under the SHA of the file it came from: a job whose state
// points elsewhere (another SHA, another person's folder) must not write anything.

const USER = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const fake = new TextEncoder().encode("%PDF-1.4 edital falso");
const fakeSha = createHash("sha256").update(fake).digest("hex");
const realSha = "f".repeat(64);

const none = { value: null, page: null };
const general: EditalGeneral = {
  title: { value: "Concurso", page: 1 },
  organization: none,
  banca: none,
  registrationEnd: none,
  examDate: none,
  locations: none,
  phases: [],
  roles: [
    { name: "Analista", vacancies: null, salary: null, page: 1, contentPages: [1], rulesPages: [] },
    { name: "Técnico", vacancies: null, salary: null, page: 1, contentPages: [1], rulesPages: [] },
  ],
};

const db = vi.hoisted(() => ({
  job: null as null | { state: unknown },
  files: new Map<string, Uint8Array>(),
  cache: new Map<string, { pages: number; general: unknown; roles: Record<string, unknown> }>(),
  writes: [] as { op: string; sha?: string }[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/jobs", () => ({ insertJob: vi.fn(async () => ({ id: "job" })), updateJob: vi.fn(async () => true) }));
vi.mock("@/lib/questions/extract/pdf", () => ({
  readPdf: vi.fn(async () => [{ items: [{ str: "texto ".repeat(100) }] }]),
}));
vi.mock("@/lib/ai", () => ({
  generateJson: vi.fn(async (schema: unknown, options: { maxOutputTokens: number }) =>
    options.maxOutputTokens > 16_384
      ? { data: { topics: [] }, result: { model: "m" } }
      : { data: structuredClone(general), result: { model: "m" } },
  ),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: db.job && { id: "job", status: "running", step: 0, error: null, updated_at: "t", state: db.job.state },
            }),
          }),
        }),
      }),
    }),
    storage: {
      from: () => ({
        download: async (path: string) => {
          const bytes = db.files.get(path);
          return bytes ? { data: new Blob([bytes.slice()]), error: null } : { data: null, error: new Error("not found") };
        },
      }),
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: (_: string, sha: string) => ({ maybeSingle: async () => ({ data: db.cache.get(sha) ?? null }) }),
      }),
      upsert: async (row: { sha256: string }) => {
        db.writes.push({ op: "upsert", sha: row.sha256 });
        return { error: null };
      },
      update: () => ({
        eq: async (_: string, sha: string) => {
          db.writes.push({ op: "update", sha });
          return { error: null };
        },
      }),
    }),
  }),
}));

const { advanceEditalJob, startEditalReading } = await import("./edital");
const { generateJson } = await import("@/lib/ai");
const { insertJob } = await import("@/lib/ai/jobs");
const { AiError } = await import("@/lib/ai/errors");

function job(state: Partial<EditalJobState>) {
  db.job = { state: { path: `${USER}/edital.pdf`, sha: fakeSha, pages: 1, phase: "general", ...state } };
}

beforeEach(() => {
  db.job = null;
  db.files = new Map([
    [`${USER}/edital.pdf`, fake],
    [`${OTHER}/edital.pdf`, fake],
  ]);
  db.cache = new Map();
  db.writes = [];
});

describe("edital reading and the shared cache", () => {
  it("stores the general reading under the SHA of the bytes it read", async () => {
    job({});
    await advanceEditalJob("job", USER);
    expect(db.writes).toEqual([{ op: "upsert", sha: fakeSha }]);
  });

  it("writes nothing when the state's SHA is not the file's", async () => {
    job({ sha: realSha });
    await expect(advanceEditalJob("job", USER)).rejects.toThrow(/mudou/);
    expect(db.writes).toEqual([]);
  });

  it("writes nothing for a role when the state's SHA is not the file's", async () => {
    job({ sha: realSha, phase: "role", general, roleIndex: 1 });
    db.cache.set(realSha, { pages: 1, general, roles: {} });
    await expect(advanceEditalJob("job", USER)).rejects.toThrow(/mudou/);
    expect(db.writes).toEqual([]);
  });

  it("does not share a role the cached reading of the file does not list", async () => {
    job({ phase: "role", general: { ...general, roles: [{ ...general.roles[0], name: "Cargo inventado" }] }, roleIndex: 0 });
    db.cache.set(fakeSha, { pages: 1, general, roles: {} });
    await advanceEditalJob("job", USER);
    expect(db.writes).toEqual([]);
  });

  it("shares a role the cached reading of the file lists", async () => {
    job({ phase: "role", general, roleIndex: 1 });
    db.cache.set(fakeSha, { pages: 1, general, roles: {} });
    await advanceEditalJob("job", USER);
    expect(db.writes).toEqual([{ op: "update", sha: fakeSha }]);
  });

  it("refuses a file outside the caller's folder", async () => {
    job({ path: `${OTHER}/edital.pdf` });
    await expect(advanceEditalJob("job", USER)).rejects.toThrow(/não foi encontrado/);
    expect(db.writes).toEqual([]);
    await expect(startEditalReading(USER, `${OTHER}/edital.pdf`)).rejects.toThrow(/não foi encontrado/);
  });
});

describe("retificação: the concurso's other cargos", () => {
  it("records them at the start, by name", async () => {
    await startEditalReading(USER, `${USER}/edital.pdf`, { targetId: "draft", alsoRoles: ["Técnico", "técnico ", "Escrivão"] });
    const state = vi.mocked(insertJob).mock.lastCall?.[1].state as EditalJobState;
    expect(state.wanted).toEqual(["tecnico", "escrivao"]);
  });

  it("reads each one the new PDF lists, one step each, after the chosen cargo", async () => {
    job({ phase: "role", general, roleIndex: 0, wanted: ["tecnico", "escrivao"] });
    const first = await advanceEditalJob("job", USER);
    expect(first.role).toBeDefined();
    expect(first.phase).toBe("role"); // Técnico is still to read; Escrivão is not in the PDF

    job(first);
    const calls = vi.mocked(generateJson).mock.calls.length;
    const second = await advanceEditalJob("job", USER);
    expect(vi.mocked(generateJson).mock.calls.length).toBe(calls + 1);
    expect(Object.keys(second.extra ?? {})).toEqual(["tecnico"]);
    expect(second.phase).toBe("done");
  });

  it("uses the shared cache of the file for another cargo", async () => {
    db.cache.set(fakeSha, { pages: 1, general, roles: { tecnico: { rules: {}, disciplines: [] } } });
    job({ phase: "role", general, roleIndex: 0, role: { rules: {}, disciplines: [] } as never, wanted: ["tecnico"] });
    const calls = vi.mocked(generateJson).mock.calls.length;
    const state = await advanceEditalJob("job", USER);
    expect(vi.mocked(generateJson).mock.calls.length).toBe(calls);
    expect(state.extra?.tecnico).toBeDefined();
    expect(state.phase).toBe("done");
  });

  it("stops at the quota with what was read: the rest is marked unread", async () => {
    job({ phase: "role", general, roleIndex: 0, role: { rules: {}, disciplines: [] } as never, wanted: ["tecnico"] });
    vi.mocked(generateJson).mockRejectedValueOnce(new AiError("quota_user"));
    const state = await advanceEditalJob("job", USER);
    expect(state.unread).toEqual(["tecnico"]);
    expect(state.extra).toBeUndefined();
    expect(state.phase).toBe("done");
  });

  it("keeps the step to try again when the AI is only unavailable", async () => {
    job({ phase: "role", general, roleIndex: 0, role: { rules: {}, disciplines: [] } as never, wanted: ["tecnico"] });
    vi.mocked(generateJson).mockRejectedValueOnce(new AiError("unavailable"));
    await expect(advanceEditalJob("job", USER)).rejects.toThrow();
  });
});
