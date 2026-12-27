import { describe, expect, it } from "vitest";
import { extraRoles, type EditalGeneral, type EditalJobState, type EditalRole } from "@/lib/ai/tasks/edital-schemas";
import { EMPTY_RULES, type ExamRules } from "./rules";
import {
  applyProposal,
  describeChange,
  diffSnapshots,
  groupChanges,
  planTopicWrites,
  planUndo,
  proposalValue,
  proposeAll,
  proposeFromReading,
  readingsFromEdital,
  tickedFor,
  readChanges,
  readingFromEdital,
  type EditalSnapshot,
  type ReadingInput,
} from "./retification";

const block = (name: string, questions: number, extra: Partial<ExamRules["blocks"][number]> = {}) => ({
  name,
  questions,
  weight: 1,
  format: "true_false" as const,
  penalty: 1,
  minScore: null,
  ...extra,
});

function snapshot(overrides: Partial<EditalSnapshot> = {}, rules: Partial<ExamRules> = {}): EditalSnapshot {
  return {
    registrationEnd: "2027-02-10",
    examDate: "2027-03-15",
    roles: [
      {
        id: "r1",
        name: "Agente",
        vacancies: "120",
        salary: "R$ 10.000",
        rules: { ...EMPTY_RULES, blocks: [block("Conhecimentos Básicos", 50), block("Conhecimentos Específicos", 70)], ...rules },
        topics: [
          { id: "t1", discipline: "Direito Administrativo", text: "Atos administrativos" },
          { id: "t2", discipline: "Direito Administrativo", text: "Lei 8.112/1990" },
          { id: "t3", discipline: "Informática", text: "Redes de computadores" },
          { id: "t4", discipline: "Informática", text: "Segurança da informação" },
        ],
      },
    ],
    ...overrides,
  };
}

const texts = (changes: ReturnType<typeof diffSnapshots>) => changes.map((c) => describeChange(c).text);

describe("diff between two snapshots", () => {
  it("says what changed in dates, cargo and rules, in plain Portuguese", () => {
    const before = snapshot();
    const after = snapshot(
      { registrationEnd: "2027-02-20", examDate: null },
      { blocks: [block("Conhecimentos Básicos", 50), block("Conhecimentos específicos", 80, { weight: 2 }), block("Discursiva objetiva", 10)], durationMinutes: 270 },
    );
    after.roles[0].vacancies = "150";
    expect(texts(diffSnapshots(before, after))).toEqual([
      "Inscrições: até 10/02/2027 → até 20/02/2027",
      "Data da prova: 15/03/2027 → sem data",
      "Vagas: 120 → 150",
      "Bloco Conhecimentos específicos: 70 → 80 questões; peso 1 → 2",
      "Bloco novo: Discursiva objetiva (10 questões, peso 1, certo ou errado, um erro desconta 1)",
      "Duração: — → 4 h 30 min",
    ]);
  });

  it("tells topics added, removed, renamed (same id), moved and a renamed matéria", () => {
    const before = snapshot();
    const after = snapshot();
    after.roles[0].topics = [
      { id: "t1", discipline: "Direito Administrativo", text: "Atos administrativos: conceito e espécies" },
      { id: "t5", discipline: "Direito Administrativo", text: "Licitações" },
      { id: "t3", discipline: "Noções de Informática", text: "Redes de computadores" },
      { id: "t4", discipline: "Noções de Informática", text: "Segurança da informação" },
    ];
    expect(texts(diffSnapshots(before, after))).toEqual([
      "Matéria renomeada: Informática → Noções de Informática",
      "Tópico alterado em Direito Administrativo: “Atos administrativos” → “Atos administrativos: conceito e espécies”",
      "Tópico novo em Direito Administrativo: Licitações",
      "Tópico retirado de Direito Administrativo: Lei 8.112/1990",
    ]);
  });

  it("reports nothing when nothing changed, and blocks and discursive removed", () => {
    expect(diffSnapshots(snapshot(), snapshot())).toEqual([]);
    const before = snapshot({}, { discursive: { lines: 30, maxScore: 20, minScore: null }, minTotal: 60 });
    const after = snapshot({}, { blocks: [block("Conhecimentos Básicos", 50)], minTotal: 70 });
    expect(texts(diffSnapshots(before, after))).toEqual([
      "Bloco retirado: Conhecimentos Específicos",
      "Mínimo no total: 60 → 70 pontos",
      "Discursiva: 30 linhas, nota até 20 → sem discursiva",
    ]);
  });

  it("groups by section and keeps only well-formed stored changes", () => {
    const changes = diffSnapshots(snapshot(), snapshot({ examDate: "2027-03-22" }));
    expect(groupChanges(changes)).toEqual([{ title: "Datas", items: ["Data da prova: 15/03/2027 → 22/03/2027"] }]);
    expect(readChanges([...changes, { kind: "nope" }, "x"])).toEqual(changes);
    expect(readChanges(null)).toEqual([]);
  });
});

const reading = (overrides: Partial<ReadingInput> = {}): ReadingInput => ({
  registrationEnd: "2027-02-20",
  examDate: null,
  vacancies: "120",
  salary: null,
  rules: { blocks: [block("CONHECIMENTOS BÁSICOS", 50), block("Conhecimentos Específicos", 80)], minTotal: null, durationMinutes: null, discursive: null },
  disciplines: [
    { name: "DIREITO ADMINISTRATIVO", topics: ["Atos administrativos.", "Lei nº 8.112/1990 e alterações", "Licitações e contratos"] },
    { name: "Noções de Informática", topics: ["Redes de computadores", "Segurança da informação", "Computação em nuvem"] },
  ],
  ...overrides,
});

describe("proposal from an AI reading of the new PDF", () => {
  it("proposes only real differences: a date found, a block changed, topics added and renamed", () => {
    const proposal = proposeFromReading(snapshot(), "r1", reading());
    const lines = proposal.changes.map((c) => [describeChange(c.change).text, c.checked]);
    expect(lines).toEqual([
      ["Inscrições: até 10/02/2027 → até 20/02/2027", true],
      ["Bloco Conhecimentos Específicos: 70 → 80 questões", true],
      ["Tópico alterado em Direito Administrativo: “Lei 8.112/1990” → “Lei nº 8.112/1990 e alterações”", true],
      ["Tópico novo em Direito Administrativo: Licitações e contratos", true],
      ["Matéria renomeada: Informática → Noções de Informática", false],
      ["Tópico novo em Informática: Computação em nuvem", true],
    ]);
  });

  it("never proposes to erase what the reading did not find", () => {
    const proposal = proposeFromReading(snapshot(), "r1", reading({ registrationEnd: null, rules: null, disciplines: [] }));
    expect(proposal.changes).toEqual([]);
  });

  it("leaves a whole matéria missing from the reading unticked", () => {
    const proposal = proposeFromReading(snapshot(), "r1", reading({ disciplines: [{ name: "Direito Administrativo", topics: ["Atos administrativos", "Lei 8.112/1990"] }] }));
    const removals = proposal.changes.filter((c) => c.change.kind === "topic_removed");
    expect(removals.map((c) => [c.op, c.checked])).toEqual([
      [{ op: "topic_remove", id: "t3" }, false],
      [{ op: "topic_remove", id: "t4" }, false],
    ]);
  });

  it("applies only the ticked changes, keeping ids of renamed topics and the new edital's order", () => {
    const current = snapshot();
    const proposal = proposeFromReading(current, "r1", reading());
    const ids = (kind: string) => proposal.changes.filter((c) => c.change.kind === kind).map((c) => c.id);
    const ticked = new Set([...ids("topic_renamed"), ...ids("topic_added"), ...ids("block_changed")]);
    const applied = applyProposal(current.roles[0], proposal, ticked);

    expect(applied.exam).toEqual({});
    expect(applied.rules?.blocks.map((b) => [b.name, b.questions])).toEqual([
      ["Conhecimentos Básicos", 50],
      ["Conhecimentos Específicos", 80],
    ]);
    expect(applied.topics).toEqual([
      { id: "t1", discipline: "Direito Administrativo", text: "Atos administrativos" },
      { id: "t2", discipline: "Direito Administrativo", text: "Lei nº 8.112/1990 e alterações" },
      { discipline: "Direito Administrativo", text: "Licitações e contratos" },
      { id: "t3", discipline: "Informática", text: "Redes de computadores" },
      { id: "t4", discipline: "Informática", text: "Segurança da informação" },
      { discipline: "Informática", text: "Computação em nuvem" },
    ]);

    const plan = planTopicWrites(current.roles[0].topics, applied.topics!);
    expect(plan.remove).toEqual([]);
    expect(plan.update).toEqual([
      { id: "t2", discipline: "Direito Administrativo", text: "Lei nº 8.112/1990 e alterações", position: 1 },
      { id: "t3", discipline: "Informática", text: "Redes de computadores", position: 3 },
      { id: "t4", discipline: "Informática", text: "Segurança da informação", position: 4 },
    ]);
    expect(plan.insert).toEqual([
      { discipline: "Direito Administrativo", text: "Licitações e contratos", position: 2 },
      { discipline: "Informática", text: "Computação em nuvem", position: 5 },
    ]);
  });

  it("renames a matéria and removes topics when ticked", () => {
    const current = snapshot();
    const proposal = proposeFromReading(current, "r1", reading({ disciplines: [{ name: "Noções de Informática", topics: ["Redes de computadores"] }] }));
    const ticked = new Set(proposal.changes.filter((c) => c.change.kind !== "topic_removed" || c.change.discipline === "Informática").map((c) => c.id));
    const applied = applyProposal(current.roles[0], proposal, ticked);
    expect(applied.topics).toEqual([
      { id: "t1", discipline: "Direito Administrativo", text: "Atos administrativos" },
      { id: "t2", discipline: "Direito Administrativo", text: "Lei 8.112/1990" },
      { id: "t3", discipline: "Noções de Informática", text: "Redes de computadores" },
    ]);
    expect(planTopicWrites(current.roles[0].topics, applied.topics!).remove).toEqual(["t4"]);
  });

  it("reads the cargo chosen in a finished edital reading", () => {
    expect(readingFromEdital({ path: "u/x.pdf", sha: "a", pages: 1, phase: "role" })).toBeNull();
    const input = readingFromEdital({
      path: "u/x.pdf",
      sha: "a",
      pages: 1,
      phase: "done",
      roleIndex: 0,
      general: {
        title: { value: "PF", page: 1 },
        organization: { value: null, page: null },
        banca: { value: null, page: null },
        registrationEnd: { value: "2027-02-20", page: 2 },
        examDate: { value: null, page: null },
        locations: { value: null, page: null },
        phases: [],
        roles: [{ name: "Agente", vacancies: "150", salary: null, page: 3, contentPages: [], rulesPages: [] }],
      },
    });
    expect(input).toMatchObject({ registrationEnd: "2027-02-20", vacancies: "150", rules: null, disciplines: [] });
  });
});

describe("every cargo of the concurso in a retificação", () => {
  const none = { value: null, page: null };
  const editalRole = (name: string, vacancies: string | null = null) => ({ name, vacancies, salary: null, page: 1, contentPages: [], rulesPages: [] });
  const general: EditalGeneral = {
    title: { value: "PF", page: 1 },
    organization: none,
    banca: none,
    registrationEnd: { value: "2027-02-20", page: 2 },
    examDate: none,
    locations: none,
    phases: [],
    roles: [editalRole("Agente de Polícia", "150"), editalRole("Escrivão de Polícia", "90"), editalRole("Papiloscopista")],
  };
  const content = (topics: string[]): EditalRole => ({
    rules: { blocks: [block("Conhecimentos Básicos", 50)], minTotal: null, durationMinutes: null, discursive: null, notes: "", page: 1 },
    disciplines: [{ name: "Português", page: 1, topics }],
  });
  const role = (id: string, name: string, topics: string[] = []) => ({
    id,
    name,
    vacancies: "100",
    salary: null,
    rules: { ...EMPTY_RULES, blocks: [block("Conhecimentos Básicos", 50)] },
    topics: topics.map((text, i) => ({ id: `${id}-t${i}`, discipline: "Português", text })),
  });
  const current: EditalSnapshot = {
    registrationEnd: "2027-02-10",
    examDate: null,
    roles: [role("a", "Agente de Polícia", ["Crase"]), role("e", "ESCRIVÃO DE POLÍCIA", ["Crase"]), role("d", "Delegado"), role("p", "Papiloscopista")],
  };
  const state = (extra: Partial<EditalJobState> = {}): EditalJobState => ({
    path: "u/x.pdf",
    sha: "a",
    pages: 3,
    phase: "done",
    general,
    roleIndex: 0,
    role: content(["Crase"]),
    wanted: ["escrivao de policia", "delegado", "papiloscopista"],
    ...extra,
  });

  it("lists the other cargos to read: those of the PDF with a wanted name, never the chosen one", () => {
    expect(extraRoles(state()).map((r) => [r.index, r.key, r.status])).toEqual([
      [1, "escrivao de policia", "pending"],
      [2, "papiloscopista", "pending"],
    ]);
    expect(extraRoles(state({ extra: { "escrivao de policia": content([]) }, unread: ["papiloscopista"] })).map((r) => r.status)).toEqual(["read", "unread"]);
    expect(extraRoles(state({ wanted: undefined }))).toEqual([]);
  });

  it("makes one reading per cargo read, by name; dates only with the person's cargo", () => {
    const read = readingsFromEdital(state({ extra: { "escrivao de policia": content(["Crase", "Regência"]) }, unread: ["papiloscopista"] }), current, "a");
    expect(read?.readings.map((r) => r.roleId)).toEqual(["a", "e"]);
    expect(read?.readings[1].reading).toMatchObject({ registrationEnd: null, examDate: null, vacancies: "90" });
    expect(read?.unread).toEqual([{ name: "Papiloscopista", quota: true }]);
    expect(read?.missing).toEqual(["Delegado"]);
    expect(readingsFromEdital(state({ phase: "role" }), current, "a")).toBeNull();
    // Only the person's cargo was asked for: the others are listed as not read, not as quota.
    expect(readingsFromEdital(state({ wanted: undefined }), current, "a")?.unread).toEqual([
      { name: "ESCRIVÃO DE POLÍCIA", quota: false },
      { name: "Papiloscopista", quota: false },
    ]);
  });

  it("proposes per cargo, and applies only the lines ticked for that cargo", () => {
    const read = readingsFromEdital(state({ extra: { "escrivao de policia": content(["Crase", "Regência"]) } }), current, "a")!;
    const proposals = proposeAll(current, read.readings);
    expect(proposals.map((p) => [p.roleName, p.proposal.changes.map((c) => describeChange(c.change).text)])).toEqual([
      ["Agente de Polícia", ["Inscrições: até 10/02/2027 → até 20/02/2027", "Vagas: 100 → 150"]],
      ["ESCRIVÃO DE POLÍCIA", ["Vagas: 100 → 90", "Tópico novo em Português: Regência"]],
    ]);
    const escrivao = proposals[1];
    const topic = escrivao.proposal.changes.find((c) => c.change.kind === "topic_added")!;
    const values = [proposalValue("a", "date:registrationEnd"), proposalValue("e", topic.id)];
    expect(tickedFor("e", values)).toEqual(new Set([topic.id]));
    const applied = applyProposal(current.roles[1], escrivao.proposal, tickedFor("e", values));
    expect(applied.role).toEqual({});
    expect(applied.topics?.map((t) => t.text)).toEqual(["Crase", "Regência"]);
  });
});

describe("planUndo", () => {
  it("brings dates, cargo fields, rules and topics back to the baseline", () => {
    const baseline = snapshot();
    const role = baseline.roles[0];
    const current: EditalSnapshot = {
      registrationEnd: "2027-02-20",
      examDate: baseline.examDate,
      roles: [
        {
          ...role,
          vacancies: "150",
          rules: { ...role.rules, blocks: [block("Conhecimentos Básicos", 50), block("Conhecimentos Específicos", 80)] },
          // t2 left (retired or deleted), t3 was renamed, n1 was added during the draft.
          topics: [role.topics[0], { ...role.topics[2], text: "Redes" }, role.topics[3], { id: "n1", discipline: "Informática", text: "LGPD" }],
        },
      ],
    };
    const plan = planUndo(baseline, current);
    expect(plan.exam).toEqual({ registration_end: "2027-02-10" });
    expect(plan.rolesChanged).toBe(false);
    expect(plan.roles).toHaveLength(1);
    expect(plan.roles[0].update).toEqual({ vacancies: "120", rules: role.rules });
    expect(plan.roles[0].topics?.insert).toEqual([{ id: "t2", discipline: "Direito Administrativo", text: "Lei 8.112/1990", position: 1 }]);
    expect(plan.roles[0].topics?.update).toEqual([
      { id: "t3", discipline: "Informática", text: "Redes de computadores", position: 2 },
      { id: "t4", discipline: "Informática", text: "Segurança da informação", position: 3 },
    ]);
    expect(plan.roles[0].topics?.remove).toEqual(["n1"]);
  });

  it("is empty when nothing changed, and leaves a null date restored as null", () => {
    expect(planUndo(snapshot(), snapshot())).toEqual({ exam: {}, roles: [], rolesChanged: false });
    const plan = planUndo(snapshot({ examDate: null }), snapshot());
    expect(plan.exam).toEqual({ exam_date: null });
  });

  it("flags cargos added or removed meanwhile, which it does not undo", () => {
    const baseline = snapshot();
    const added = { ...baseline, roles: [...baseline.roles, { ...baseline.roles[0], id: "r2", name: "Escrivão" }] };
    expect(planUndo(baseline, added)).toMatchObject({ roles: [], rolesChanged: true });
    expect(planUndo(added, baseline).rolesChanged).toBe(true);
  });
});
