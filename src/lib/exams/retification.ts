import { z } from "zod";
import { roleKey, type EditalJobState } from "@/lib/ai/tasks/edital-schemas";
import { ANSWER_FORMATS, discursiveSchema, formatDuration, readRules, ruleBlockSchema, type ExamRules, type RuleBlock } from "./rules";

// Retificação do edital (spec §4.3). Pure: what a concurso looked like (snapshot), what changed between two
// snapshots (stored with each version and shown in "O que mudou"), and what an AI reading of the new PDF proposes
// against the current data. Writing is in retification-server.ts.

export type SnapshotTopic = { id: string; discipline: string; text: string };
export type SnapshotRole = {
  id: string;
  name: string;
  vacancies: string | null;
  salary: string | null;
  rules: ExamRules;
  topics: SnapshotTopic[]; // active topics, in edital order
};
export type EditalSnapshot = { registrationEnd: string | null; examDate: string | null; roles: SnapshotRole[] };

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();

export const snapshotSchema = z.object({
  registrationEnd: isoDate,
  examDate: isoDate,
  roles: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      vacancies: z.string().nullable(),
      salary: z.string().nullable(),
      rules: z.unknown().transform(readRules),
      topics: z.array(z.object({ id: z.string(), discipline: z.string(), text: z.string() })),
    }),
  ),
});

/** The baseline stored with a draft; null if it is missing or broken (the diff then cannot be computed). */
export function readSnapshot(value: unknown): EditalSnapshot | null {
  const parsed = snapshotSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

// What changed ---------------------------------------------------------------------------------------------------

const role = z.string();
const blockField = z.enum(["questions", "weight", "format", "penalty", "minScore"]);
const discursiveValue = discursiveSchema.nullable();

export const editalChangeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("date"), field: z.enum(["registrationEnd", "examDate"]), before: isoDate, after: isoDate }),
  z.object({
    kind: z.literal("role_field"),
    role,
    field: z.enum(["name", "vacancies", "salary"]),
    before: z.string().nullable(),
    after: z.string().nullable(),
  }),
  z.object({ kind: z.literal("role_added"), role }),
  z.object({ kind: z.literal("role_removed"), role }),
  z.object({ kind: z.literal("block_added"), role, block: ruleBlockSchema }),
  z.object({ kind: z.literal("block_removed"), role, block: ruleBlockSchema }),
  z.object({
    kind: z.literal("block_changed"),
    role,
    name: z.string(),
    fields: z.array(
      z.object({ field: blockField, before: z.union([z.number(), z.string()]).nullable(), after: z.union([z.number(), z.string()]).nullable() }),
    ),
  }),
  z.object({
    kind: z.literal("rule_changed"),
    role,
    field: z.enum(["minTotal", "durationMinutes"]),
    before: z.number().nullable(),
    after: z.number().nullable(),
  }),
  z.object({ kind: z.literal("discursive_changed"), role, before: discursiveValue, after: discursiveValue }),
  z.object({ kind: z.literal("notes_changed"), role, before: z.string(), after: z.string() }),
  z.object({ kind: z.literal("topic_added"), role, discipline: z.string(), text: z.string() }),
  z.object({ kind: z.literal("topic_removed"), role, discipline: z.string(), text: z.string() }),
  z.object({ kind: z.literal("topic_renamed"), role, discipline: z.string(), before: z.string(), after: z.string() }),
  z.object({ kind: z.literal("topic_moved"), role, text: z.string(), from: z.string(), to: z.string() }),
  z.object({ kind: z.literal("discipline_renamed"), role, before: z.string(), after: z.string() }),
]);

export type EditalChange = z.infer<typeof editalChangeSchema>;

/** Changes stored in a version; an entry in an unknown shape is skipped instead of breaking the page. */
export function readChanges(value: unknown): EditalChange[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = editalChangeSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Lowercase, no accents, punctuation as spaces: "Direito  Administrativo." and "DIREITO ADMINISTRATIVO" match. */
export function foldText(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function keyedBlocks(blocks: RuleBlock[]) {
  const map = new Map<string, RuleBlock>();
  for (const block of blocks) {
    let key = foldText(block.name) || "bloco";
    for (let n = 2; map.has(key); n++) key = `${foldText(block.name)} ${n}`;
    map.set(key, block);
  }
  return map;
}

const BLOCK_FIELDS = ["questions", "weight", "format", "penalty", "minScore"] as const;

function blockFields(before: RuleBlock, after: RuleBlock) {
  return BLOCK_FIELDS.filter((field) => before[field] !== after[field]).map((field) => ({
    field,
    before: before[field],
    after: after[field],
  }));
}

const sameDiscursive = (a: ExamRules["discursive"], b: ExamRules["discursive"]) =>
  (a === null && b === null) || (a !== null && b !== null && a.lines === b.lines && a.maxScore === b.maxScore && a.minScore === b.minScore);

function diffRules(roleName: string, before: ExamRules, after: ExamRules): EditalChange[] {
  const changes: EditalChange[] = [];
  const a = keyedBlocks(before.blocks);
  const b = keyedBlocks(after.blocks);
  for (const [key, block] of a) {
    const next = b.get(key);
    if (!next) changes.push({ kind: "block_removed", role: roleName, block });
    else {
      const fields = blockFields(block, next);
      if (fields.length) changes.push({ kind: "block_changed", role: roleName, name: next.name, fields });
    }
  }
  for (const [key, block] of b) if (!a.has(key)) changes.push({ kind: "block_added", role: roleName, block });
  for (const field of ["minTotal", "durationMinutes"] as const) {
    if (before[field] !== after[field]) changes.push({ kind: "rule_changed", role: roleName, field, before: before[field], after: after[field] });
  }
  if (!sameDiscursive(before.discursive, after.discursive)) {
    changes.push({ kind: "discursive_changed", role: roleName, before: before.discursive, after: after.discursive });
  }
  if (before.notes.trim() !== after.notes.trim()) changes.push({ kind: "notes_changed", role: roleName, before: before.notes, after: after.notes });
  return changes;
}

// Topics keep their id through a rename (the AI proposal renames in place), so ids tell renames from new topics.
function diffTopicLists(roleName: string, before: SnapshotTopic[], after: SnapshotTopic[]): EditalChange[] {
  const old = new Map(before.map((topic) => [topic.id, topic]));
  const afterIds = new Set(after.map((topic) => topic.id));
  const beforeDisciplines = new Set(before.map((topic) => topic.discipline));
  const afterDisciplines = new Set(after.map((topic) => topic.discipline));

  const moves = new Map<string, { from: string; to: string; topics: SnapshotTopic[] }>();
  const changes: EditalChange[] = [];
  for (const topic of after) {
    const was = old.get(topic.id);
    if (!was) {
      changes.push({ kind: "topic_added", role: roleName, discipline: topic.discipline, text: topic.text });
      continue;
    }
    if (was.text !== topic.text) changes.push({ kind: "topic_renamed", role: roleName, discipline: topic.discipline, before: was.text, after: topic.text });
    if (was.discipline !== topic.discipline) {
      const key = `${was.discipline}\u0000${topic.discipline}`;
      const group = moves.get(key) ?? { from: was.discipline, to: topic.discipline, topics: [] };
      group.topics.push(topic);
      moves.set(key, group);
    }
  }

  const renamedDisciplines: EditalChange[] = [];
  for (const { from, to, topics } of moves.values()) {
    if (!afterDisciplines.has(from) && !beforeDisciplines.has(to)) {
      renamedDisciplines.push({ kind: "discipline_renamed", role: roleName, before: from, after: to });
    } else {
      for (const topic of topics) changes.push({ kind: "topic_moved", role: roleName, text: topic.text, from, to });
    }
  }
  for (const topic of before) {
    if (!afterIds.has(topic.id)) changes.push({ kind: "topic_removed", role: roleName, discipline: topic.discipline, text: topic.text });
  }
  return [...renamedDisciplines, ...changes];
}

const sameText = (a: string | null, b: string | null) => (a ?? "").trim() === (b ?? "").trim();

/** Everything that changed from one snapshot to the other, in reading order: dates, cargo, rules, content. */
export function diffSnapshots(before: EditalSnapshot, after: EditalSnapshot): EditalChange[] {
  const changes: EditalChange[] = [];
  for (const field of ["registrationEnd", "examDate"] as const) {
    if (before[field] !== after[field]) changes.push({ kind: "date", field, before: before[field], after: after[field] });
  }
  const oldRoles = new Map(before.roles.map((r) => [r.id, r]));
  const newIds = new Set(after.roles.map((r) => r.id));
  for (const next of after.roles) {
    const was = oldRoles.get(next.id);
    if (!was) {
      changes.push({ kind: "role_added", role: next.name });
      continue;
    }
    for (const field of ["name", "vacancies", "salary"] as const) {
      if (!sameText(was[field], next[field])) changes.push({ kind: "role_field", role: next.name, field, before: was[field], after: next[field] });
    }
    changes.push(...diffRules(next.name, was.rules, next.rules), ...diffTopicLists(next.name, was.topics, next.topics));
  }
  for (const was of before.roles) if (!newIds.has(was.id)) changes.push({ kind: "role_removed", role: was.name });
  return changes;
}

// In plain Portuguese ------------------------------------------------------------------------------------------------

const brDate = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "sem data");
const num = (value: number | string | null) =>
  value === null ? "—" : typeof value === "number" ? value.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : value;
const orNone = (value: string | null) => (value && value.trim() ? value.trim() : "não informado");
const clip = (text: string, max = 160) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function discursiveText(value: ExamRules["discursive"]) {
  if (!value) return "sem discursiva";
  const parts = [
    value.lines ? `${value.lines} linhas` : null,
    value.maxScore !== null ? `nota até ${num(value.maxScore)}` : null,
    value.minScore !== null ? `mínimo ${num(value.minScore)}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "com discursiva";
}

function blockText(block: RuleBlock) {
  return `${block.questions} questões, peso ${num(block.weight)}, ${ANSWER_FORMATS[block.format].toLowerCase()}${
    block.penalty > 0 ? `, um erro desconta ${num(block.penalty)}` : ""
  }${block.minScore !== null ? `, mínimo ${num(block.minScore)}` : ""}`;
}

const FIELD_LABEL = { questions: "questões", weight: "peso", format: "formato", penalty: "desconto por erro", minScore: "mínimo" } as const;

function fieldChange(field: z.infer<typeof blockField>, before: number | string | null, after: number | string | null) {
  if (field === "questions") return `${num(before)} → ${num(after)} questões`;
  if (field === "format") {
    const label = (v: number | string | null) => (v === "true_false" || v === "multiple_choice" ? ANSWER_FORMATS[v].toLowerCase() : num(v));
    return `formato ${label(before)} → ${label(after)}`;
  }
  return `${FIELD_LABEL[field]} ${num(before)} → ${num(after)}`;
}

export type ChangeSection = "Datas" | "Cargo" | "Regras da prova" | "Conteúdo programático";
export const CHANGE_SECTIONS: ChangeSection[] = ["Datas", "Cargo", "Regras da prova", "Conteúdo programático"];

export function describeChange(change: EditalChange): { section: ChangeSection; role: string | null; text: string } {
  switch (change.kind) {
    case "date":
      return change.field === "registrationEnd"
        ? { section: "Datas", role: null, text: `Inscrições: até ${brDate(change.before)} → até ${brDate(change.after)}` }
        : { section: "Datas", role: null, text: `Data da prova: ${brDate(change.before)} → ${brDate(change.after)}` };
    case "role_field": {
      const label = { name: "Nome do cargo", vacancies: "Vagas", salary: "Remuneração" }[change.field];
      return { section: "Cargo", role: change.role, text: `${label}: ${orNone(change.before)} → ${orNone(change.after)}` };
    }
    case "role_added":
      return { section: "Cargo", role: null, text: `Cargo novo: ${change.role}` };
    case "role_removed":
      return { section: "Cargo", role: null, text: `Cargo retirado: ${change.role}` };
    case "block_added":
      return { section: "Regras da prova", role: change.role, text: `Bloco novo: ${change.block.name} (${blockText(change.block)})` };
    case "block_removed":
      return { section: "Regras da prova", role: change.role, text: `Bloco retirado: ${change.block.name}` };
    case "block_changed":
      return {
        section: "Regras da prova",
        role: change.role,
        text: `Bloco ${change.name}: ${change.fields.map((f) => fieldChange(f.field, f.before, f.after)).join("; ")}`,
      };
    case "rule_changed":
      return change.field === "minTotal"
        ? { section: "Regras da prova", role: change.role, text: `Mínimo no total: ${num(change.before)} → ${num(change.after)} pontos` }
        : {
            section: "Regras da prova",
            role: change.role,
            text: `Duração: ${change.before ? formatDuration(change.before) : "—"} → ${change.after ? formatDuration(change.after) : "—"}`,
          };
    case "discursive_changed":
      return {
        section: "Regras da prova",
        role: change.role,
        text: `Discursiva: ${discursiveText(change.before)} → ${discursiveText(change.after)}`,
      };
    case "notes_changed":
      return { section: "Regras da prova", role: change.role, text: `Observações da prova: ${change.after.trim() ? clip(change.after.trim()) : "apagadas"}` };
    case "topic_added":
      return { section: "Conteúdo programático", role: change.role, text: `Tópico novo em ${change.discipline}: ${clip(change.text)}` };
    case "topic_removed":
      return { section: "Conteúdo programático", role: change.role, text: `Tópico retirado de ${change.discipline}: ${clip(change.text)}` };
    case "topic_renamed":
      return {
        section: "Conteúdo programático",
        role: change.role,
        text: `Tópico alterado em ${change.discipline}: “${clip(change.before)}” → “${clip(change.after)}”`,
      };
    case "topic_moved":
      return { section: "Conteúdo programático", role: change.role, text: `Tópico movido de ${change.from} para ${change.to}: ${clip(change.text)}` };
    case "discipline_renamed":
      return { section: "Conteúdo programático", role: change.role, text: `Matéria renomeada: ${change.before} → ${change.after}` };
  }
}

/** Changes grouped by section (and by cargo when the concurso has more than one), in a fixed order. */
export function groupChanges(changes: EditalChange[]) {
  const described = changes.map(describeChange);
  const roles = new Set(described.map((d) => d.role).filter(Boolean));
  const groups: { title: string; items: string[] }[] = [];
  for (const section of CHANGE_SECTIONS) {
    for (const item of described.filter((d) => d.section === section)) {
      const title = roles.size > 1 && item.role ? `${section} · ${item.role}` : section;
      const group = groups.find((g) => g.title === title) ?? groups[groups.push({ title, items: [] }) - 1];
      group.items.push(item.text);
    }
  }
  return groups;
}

// What an AI reading of the new PDF proposes --------------------------------------------------------------------------

/** The new edital as the AI read it, for the person's cargo. null/empty = not found in the PDF (never "remove"). */
export type ReadingInput = {
  registrationEnd: string | null;
  examDate: string | null;
  vacancies: string | null;
  salary: string | null;
  rules: Pick<ExamRules, "blocks" | "minTotal" | "durationMinutes" | "discursive"> | null;
  disciplines: { name: string; topics: string[] }[];
};

/** The cargo chosen in a finished edital reading, as a ReadingInput; null while the reading is not done. */
export function readingFromEdital(state: EditalJobState): ReadingInput | null {
  if (state.phase !== "done" || !state.general) return null;
  const general = state.general;
  const role = general.roles[state.roleIndex ?? -1];
  const content = state.role;
  return {
    registrationEnd: general.registrationEnd.value,
    examDate: general.examDate.value,
    vacancies: role?.vacancies ?? null,
    salary: role?.salary ?? null,
    rules: content
      ? {
          blocks: content.rules.blocks,
          minTotal: content.rules.minTotal,
          durationMinutes: content.rules.durationMinutes,
          discursive: content.rules.discursive,
        }
      : null,
    disciplines: (content?.disciplines ?? []).map((d) => ({ name: d.name, topics: d.topics })),
  };
}

/** One cargo of the concurso and what the new PDF says about it. */
export type CargoReading = { roleId: string; reading: ReadingInput };

/**
 * Every cargo a finished retificação reading covers: the person's (the cargo chosen in the reading), then each other
 * cargo of the concurso that the new PDF lists under the same name (roleKey) and that was read. Dates come only with
 * the person's cargo, so they are proposed once. `unread`: listed in the PDF but not read (the AI quota ran out, or
 * the person read only their cargo); `missing`: not in the PDF under the same name. Both are adjusted by hand.
 */
export function readingsFromEdital(
  state: EditalJobState,
  current: EditalSnapshot,
  mainRoleId: string,
): { readings: CargoReading[]; unread: { name: string; quota: boolean }[]; missing: string[] } | null {
  const main = readingFromEdital(state);
  if (!main || !state.general) return null;
  const readings: CargoReading[] = [{ roleId: mainRoleId, reading: main }];
  const unread: { name: string; quota: boolean }[] = [];
  const missing: string[] = [];
  const chosen = state.general.roles[state.roleIndex ?? -1];
  const chosenKey = chosen ? roleKey(chosen.name) : null;
  const skipped = new Set(state.unread ?? []);
  for (const cargo of current.roles) {
    if (cargo.id === mainRoleId) continue;
    const key = roleKey(cargo.name);
    const listed = key === chosenKey ? undefined : state.general.roles.find((r) => roleKey(r.name) === key);
    const content = state.extra?.[key];
    if (!listed) missing.push(cargo.name);
    else if (!content) unread.push({ name: cargo.name, quota: skipped.has(key) });
    else {
      readings.push({
        roleId: cargo.id,
        reading: {
          registrationEnd: null,
          examDate: null,
          vacancies: listed.vacancies,
          salary: listed.salary,
          rules: {
            blocks: content.rules.blocks,
            minTotal: content.rules.minTotal,
            durationMinutes: content.rules.durationMinutes,
            discursive: content.rules.discursive,
          },
          disciplines: content.disciplines.map((d) => ({ name: d.name, topics: d.topics })),
        },
      });
    }
  }
  return { readings, unread, missing };
}

export type ProposalOp =
  | { op: "exam"; field: "registrationEnd" | "examDate"; value: string }
  | { op: "role"; field: "vacancies" | "salary"; value: string }
  | { op: "block_set"; key: string; block: RuleBlock }
  | { op: "block_remove"; key: string }
  | { op: "rule"; field: "minTotal" | "durationMinutes"; value: number }
  | { op: "discursive"; value: NonNullable<ExamRules["discursive"]> }
  | { op: "topic_add"; discipline: string; text: string }
  | { op: "topic_remove"; id: string }
  | { op: "topic_rename"; id: string; text: string }
  | { op: "discipline_rename"; from: string; to: string };

/** `checked` = ticked when the screen opens; risky ones (a whole matéria gone, a matéria renamed) start unticked. */
export type ProposedChange = { id: string; change: EditalChange; op: ProposalOp; checked: boolean };
/** The new edital's order per matéria: existing topics by id, new ones by the id of their proposed change. */
export type TopicSequence = { discipline: string; items: ({ id: string } | { add: string })[] };
export type Proposal = { changes: ProposedChange[]; sequences: TopicSequence[] };

// Short stable id for a proposal line (FNV-1a), so the form can name it and the server recompute it.
function hash(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function words(text: string) {
  return new Set(foldText(text).split(" ").filter(Boolean));
}

/** Dice coefficient over words: 1 = same words, 0 = nothing in common. */
export function similarity(a: string, b: string) {
  const x = words(a);
  const y = words(b);
  if (x.size === 0 || y.size === 0) return 0;
  let common = 0;
  for (const word of x) if (y.has(word)) common++;
  return (2 * common) / (x.size + y.size);
}

const RENAME_MIN = 0.6;
const PAIR_MIN = 0.5;

function greedyPairs<A, B>(as: A[], bs: B[], score: (a: A, b: B) => number, min: number) {
  const candidates: { i: number; j: number; s: number }[] = [];
  as.forEach((a, i) => bs.forEach((b, j) => {
    const s = score(a, b);
    if (s >= min) candidates.push({ i, j, s });
  }));
  candidates.sort((p, q) => q.s - p.s || p.i - q.i || p.j - q.j);
  const usedA = new Set<number>();
  const usedB = new Set<number>();
  const pairs: [number, number][] = [];
  for (const { i, j } of candidates) {
    if (usedA.has(i) || usedB.has(j)) continue;
    usedA.add(i);
    usedB.add(j);
    pairs.push([i, j]);
  }
  return pairs;
}

function groupCurrent(topics: SnapshotTopic[]) {
  const groups: { name: string; topics: SnapshotTopic[] }[] = [];
  for (const topic of topics) {
    const group = groups.find((g) => g.name === topic.discipline);
    if (group) group.topics.push(topic);
    else groups.push({ name: topic.discipline, topics: [topic] });
  }
  return groups;
}

function cleanReading(disciplines: ReadingInput["disciplines"]) {
  const out: { name: string; topics: string[] }[] = [];
  for (const d of disciplines) {
    const name = d.name.replace(/\s+/g, " ").trim().slice(0, 160);
    if (!name) continue;
    const existing = out.find((o) => foldText(o.name) === foldText(name));
    const target = existing ?? out[out.push({ name, topics: [] }) - 1];
    const seen = new Set(target.topics.map(foldText));
    for (const raw of d.topics) {
      const text = raw.replace(/\s+/g, " ").trim().slice(0, 2000);
      if (!text || seen.has(foldText(text))) continue;
      seen.add(foldText(text));
      target.topics.push(text);
    }
  }
  return out.filter((d) => d.topics.length > 0);
}

function proposeTopics(roleName: string, current: SnapshotTopic[], reading: ReadingInput["disciplines"]): Proposal {
  const changes: ProposedChange[] = [];
  const sequences: TopicSequence[] = [];
  const ai = cleanReading(reading);
  if (ai.length === 0) return { changes, sequences };
  const cur = groupCurrent(current);

  // Pair matérias: same name first, then a similar name or mostly the same topics.
  const pairOf = new Map<number, number>(); // ai index → current index
  ai.forEach((d, i) => {
    const j = cur.findIndex((c, k) => foldText(c.name) === foldText(d.name) && ![...pairOf.values()].includes(k));
    if (j >= 0) pairOf.set(i, j);
  });
  const freeAi = ai.map((_, i) => i).filter((i) => !pairOf.has(i));
  const freeCur = cur.map((_, j) => j).filter((j) => ![...pairOf.values()].includes(j));
  const overlap = (d: (typeof ai)[number], c: (typeof cur)[number]) => {
    const keys = new Set(c.topics.map((t) => foldText(t.text)));
    const common = d.topics.filter((t) => keys.has(foldText(t))).length;
    return common / Math.max(1, Math.min(d.topics.length, c.topics.length));
  };
  for (const [a, b] of greedyPairs(freeAi, freeCur, (i, j) => Math.max(similarity(ai[i].name, cur[j].name), overlap(ai[i], cur[j])), PAIR_MIN)) {
    pairOf.set(freeAi[a], freeCur[b]);
  }

  const addChange = (discipline: string, text: string) => {
    let id = `topic+:${hash(`${foldText(discipline)}\u0000${foldText(text)}`)}`;
    while (changes.some((c) => c.id === id)) id += "x";
    changes.push({
      id,
      change: { kind: "topic_added", role: roleName, discipline, text },
      op: { op: "topic_add", discipline, text },
      checked: true,
    });
    return id;
  };

  ai.forEach((d, i) => {
    const j = pairOf.get(i);
    if (j === undefined) {
      sequences.push({ discipline: d.name, items: d.topics.map((text) => ({ add: addChange(d.name, text) })) });
      return;
    }
    const group = cur[j];
    if (group.name !== d.name && foldText(group.name) !== foldText(d.name)) {
      changes.push({
        id: `disc~:${hash(foldText(group.name))}`,
        change: { kind: "discipline_renamed", role: roleName, before: group.name, after: d.name },
        op: { op: "discipline_rename", from: group.name, to: d.name },
        checked: false,
      });
    }
    const byKey = new Map<string, SnapshotTopic>();
    for (const topic of group.topics) if (!byKey.has(foldText(topic.text))) byKey.set(foldText(topic.text), topic);
    const matched = new Map<number, SnapshotTopic>(); // ai topic index → current topic
    const used = new Set<string>();
    d.topics.forEach((text, k) => {
      const hit = byKey.get(foldText(text));
      if (hit && !used.has(hit.id)) {
        matched.set(k, hit);
        used.add(hit.id);
      }
    });
    const restAi = d.topics.map((_, k) => k).filter((k) => !matched.has(k));
    const restCur = group.topics.filter((t) => !used.has(t.id));
    const renamed = new Set<number>();
    for (const [a, b] of greedyPairs(restAi, restCur, (k, t) => similarity(d.topics[k], t.text), RENAME_MIN)) {
      const k = restAi[a];
      const topic = restCur[b];
      matched.set(k, topic);
      used.add(topic.id);
      renamed.add(k);
      changes.push({
        id: `topic~:${topic.id}`,
        change: { kind: "topic_renamed", role: roleName, discipline: group.name, before: topic.text, after: d.topics[k] },
        op: { op: "topic_rename", id: topic.id, text: d.topics[k] },
        checked: true,
      });
    }
    sequences.push({
      discipline: group.name,
      items: d.topics.map((text, k) => {
        const hit = matched.get(k);
        return hit ? { id: hit.id } : { add: addChange(group.name, text) };
      }),
    });
    for (const topic of group.topics) {
      if (used.has(topic.id)) continue;
      changes.push({
        id: `topic-:${topic.id}`,
        change: { kind: "topic_removed", role: roleName, discipline: topic.discipline, text: topic.text },
        op: { op: "topic_remove", id: topic.id },
        checked: true,
      });
    }
  });

  // A whole matéria the reading did not find: proposed, but unticked (the AI may have missed pages).
  cur.forEach((group, j) => {
    if ([...pairOf.values()].includes(j)) return;
    for (const topic of group.topics) {
      changes.push({
        id: `topic-:${topic.id}`,
        change: { kind: "topic_removed", role: roleName, discipline: topic.discipline, text: topic.text },
        op: { op: "topic_remove", id: topic.id },
        checked: false,
      });
    }
  });
  return { changes, sequences };
}

/** Differences between the concurso's data (one cargo) and the AI reading of the new PDF, as changes to tick. */
export function proposeFromReading(current: EditalSnapshot, roleId: string, reading: ReadingInput): Proposal {
  const changes: ProposedChange[] = [];
  for (const field of ["registrationEnd", "examDate"] as const) {
    const value = reading[field];
    if (value && value !== current[field]) {
      changes.push({
        id: `date:${field}`,
        change: { kind: "date", field, before: current[field], after: value },
        op: { op: "exam", field, value },
        checked: true,
      });
    }
  }
  const mine = current.roles.find((r) => r.id === roleId);
  if (!mine) return { changes, sequences: [] };

  for (const field of ["vacancies", "salary"] as const) {
    const value = reading[field]?.replace(/\s+/g, " ").trim().slice(0, 120);
    if (value && !sameText(value, mine[field])) {
      changes.push({
        id: `role:${field}`,
        change: { kind: "role_field", role: mine.name, field, before: mine[field], after: value },
        op: { op: "role", field, value },
        checked: true,
      });
    }
  }

  const rules = reading.rules;
  if (rules) {
    const now = keyedBlocks(mine.rules.blocks);
    const read = keyedBlocks(
      rules.blocks.flatMap((b) => {
        const parsed = ruleBlockSchema.safeParse(b);
        return parsed.success ? [parsed.data] : [];
      }),
    );
    for (const [key, block] of read) {
      const was = now.get(key);
      if (!was) {
        changes.push({ id: `block:${hash(key)}`, change: { kind: "block_added", role: mine.name, block }, op: { op: "block_set", key, block }, checked: true });
        continue;
      }
      const next = { ...block, name: was.name };
      const fields = blockFields(was, next);
      if (fields.length) {
        changes.push({
          id: `block:${hash(key)}`,
          change: { kind: "block_changed", role: mine.name, name: was.name, fields },
          op: { op: "block_set", key, block: next },
          checked: true,
        });
      }
    }
    if (read.size > 0) {
      for (const [key, block] of now) {
        if (read.has(key)) continue;
        changes.push({ id: `block:${hash(key)}`, change: { kind: "block_removed", role: mine.name, block }, op: { op: "block_remove", key }, checked: true });
      }
    }
    for (const field of ["minTotal", "durationMinutes"] as const) {
      const value = rules[field];
      if (value !== null && value !== mine.rules[field]) {
        changes.push({
          id: `rule:${field}`,
          change: { kind: "rule_changed", role: mine.name, field, before: mine.rules[field], after: value },
          op: { op: "rule", field, value },
          checked: true,
        });
      }
    }
    const discursive = rules.discursive ? discursiveSchema.safeParse(rules.discursive) : null;
    if (discursive?.success && !sameDiscursive(mine.rules.discursive, discursive.data)) {
      changes.push({
        id: "rule:discursive",
        change: { kind: "discursive_changed", role: mine.name, before: mine.rules.discursive, after: discursive.data },
        op: { op: "discursive", value: discursive.data },
        checked: true,
      });
    }
  }

  const topics = proposeTopics(mine.name, mine.topics, reading.disciplines);
  return { changes: [...changes, ...topics.changes], sequences: topics.sequences };
}

/** The proposal for one cargo; the form names each line `<roleId>:<change id>` (change ids repeat across cargos). */
export type CargoProposal = { roleId: string; roleName: string; proposal: Proposal };

export function proposeAll(current: EditalSnapshot, readings: CargoReading[]): CargoProposal[] {
  return readings.flatMap(({ roleId, reading }) => {
    const role = current.roles.find((r) => r.id === roleId);
    return role ? [{ roleId, roleName: role.name, proposal: proposeFromReading(current, roleId, reading) }] : [];
  });
}

export const proposalValue = (roleId: string, changeId: string) => `${roleId}:${changeId}`;

/** The change ids ticked for one cargo, from the form's values. */
export function tickedFor(roleId: string, values: string[]) {
  const prefix = `${roleId}:`;
  return new Set(values.filter((v) => v.startsWith(prefix)).map((v) => v.slice(prefix.length)));
}

export type AppliedProposal = {
  exam: { registrationEnd?: string; examDate?: string };
  role: { vacancies?: string; salary?: string };
  rules: ExamRules | null; // null = unchanged
  topics: { discipline: string; text: string; id?: string }[] | null; // the cargo's whole new list; null = unchanged
};

/** The new data of the cargo after applying the ticked changes. Unticked ones leave the current value. */
export function applyProposal(mine: SnapshotRole, proposal: Proposal, ticked: Set<string>): AppliedProposal {
  const chosen = proposal.changes.filter((c) => ticked.has(c.id));
  const result: AppliedProposal = { exam: {}, role: {}, rules: null, topics: null };

  let rules: ExamRules | null = null;
  const blocks = keyedBlocks(mine.rules.blocks);
  for (const { op } of chosen) {
    if (op.op === "exam") result.exam[op.field] = op.value;
    else if (op.op === "role") result.role[op.field] = op.value;
    else if (op.op === "block_set") {
      blocks.set(op.key, op.block);
      rules ??= { ...mine.rules };
    } else if (op.op === "block_remove") {
      blocks.delete(op.key);
      rules ??= { ...mine.rules };
    } else if (op.op === "rule") {
      rules ??= { ...mine.rules };
      rules[op.field] = op.value;
    } else if (op.op === "discursive") {
      rules ??= { ...mine.rules };
      rules.discursive = op.value;
    }
  }
  if (rules) result.rules = { ...rules, blocks: [...blocks.values()] };

  const topicOps = chosen.filter((c) => c.op.op.startsWith("topic") || c.op.op === "discipline_rename");
  if (topicOps.length === 0) return result;

  const removed = new Set<string>();
  const renamed = new Map<string, string>();
  for (const { op } of topicOps) {
    if (op.op === "topic_remove") removed.add(op.id);
    if (op.op === "topic_rename") renamed.set(op.id, op.text);
  }
  type Item = { id?: string; discipline: string; text: string };
  const list: Item[] = mine.topics
    .filter((t) => !removed.has(t.id))
    .map((t) => ({ id: t.id, discipline: t.discipline, text: renamed.get(t.id) ?? t.text }));

  const addOps = new Map(topicOps.flatMap((c) => (c.op.op === "topic_add" ? [[c.id, c.op] as const] : [])));
  const inserted = new Map<string, Item>();
  for (const sequence of proposal.sequences) {
    sequence.items.forEach((item, i) => {
      if (!("add" in item)) return;
      const op = addOps.get(item.add);
      if (!op) return;
      // After the nearest earlier topic of the new edital that is in the list; else first in its matéria.
      let anchor: Item | undefined;
      for (let j = i - 1; j >= 0 && !anchor; j--) {
        const prev = sequence.items[j];
        anchor = "id" in prev ? list.find((x) => x.id === prev.id) : inserted.get(prev.add);
      }
      const next: Item = { discipline: op.discipline, text: op.text };
      if (anchor) list.splice(list.indexOf(anchor) + 1, 0, next);
      else {
        const first = list.findIndex((x) => x.discipline === op.discipline);
        if (first >= 0) list.splice(first, 0, next);
        else list.push(next);
      }
      inserted.set(item.add, next);
    });
  }
  for (const { op } of topicOps) {
    if (op.op !== "discipline_rename") continue;
    for (const item of list) if (item.discipline === op.from) item.discipline = op.to;
  }
  result.topics = list;
  return result;
}

/** Rows to write so the cargo's active topics become `list` (positions by list order). */
export function planTopicWrites(existing: SnapshotTopic[], list: { id?: string; discipline: string; text: string }[]) {
  const old = new Map(existing.map((t, position) => [t.id, { ...t, position }]));
  const keep = new Set<string>();
  // An insert keeps the id it came with: writeTopics revives a retired topic with that id instead of a new one.
  const insert: { id?: string; discipline: string; text: string; position: number }[] = [];
  const update: { id: string; discipline: string; text: string; position: number }[] = [];
  list.forEach((item, position) => {
    const was = item.id ? old.get(item.id) : undefined;
    if (!was || keep.has(was.id)) {
      insert.push({ ...(item.id && !keep.has(item.id) ? { id: item.id } : {}), discipline: item.discipline, text: item.text, position });
      return;
    }
    keep.add(was.id);
    if (was.position !== position || was.discipline !== item.discipline || was.text !== item.text) {
      update.push({ id: was.id, discipline: item.discipline, text: item.text, position });
    }
  });
  const remove = existing.filter((t) => !keep.has(t.id)).map((t) => t.id);
  return { insert, update, remove, total: list.length };
}

// Undo -----------------------------------------------------------------------------------------------------------

export type TopicWritePlan = ReturnType<typeof planTopicWrites>;

export type UndoPlan = {
  exam: { registration_end?: string | null; exam_date?: string | null };
  roles: {
    id: string;
    update: { name?: string; vacancies?: string | null; salary?: string | null; rules?: ExamRules };
    topics: TopicWritePlan | null;
  }[];
  /** Cargos added or removed meanwhile (no screen does it during a retificação): not undone. */
  rolesChanged: boolean;
};

/**
 * What to write to bring the concurso back to the baseline of a retificação that is being cancelled: dates, cargo
 * fields, rules and topics. Topics gone meanwhile come back (insert rows keep the old id, so a retired one is revived
 * as itself); topics created meanwhile leave through the usual removal (retired if something links to them).
 */
export function planUndo(baseline: EditalSnapshot, current: EditalSnapshot): UndoPlan {
  const exam: UndoPlan["exam"] = {};
  if (baseline.registrationEnd !== current.registrationEnd) exam.registration_end = baseline.registrationEnd;
  if (baseline.examDate !== current.examDate) exam.exam_date = baseline.examDate;

  const now = new Map(current.roles.map((r) => [r.id, r]));
  const roles: UndoPlan["roles"] = [];
  for (const was of baseline.roles) {
    const cur = now.get(was.id);
    if (!cur) continue;
    const update: UndoPlan["roles"][number]["update"] = {};
    if (was.name !== cur.name) update.name = was.name;
    if (was.vacancies !== cur.vacancies) update.vacancies = was.vacancies;
    if (was.salary !== cur.salary) update.salary = was.salary;
    if (JSON.stringify(was.rules) !== JSON.stringify(cur.rules)) update.rules = was.rules;
    const plan = planTopicWrites(cur.topics, was.topics);
    const topics = plan.insert.length + plan.update.length + plan.remove.length > 0 ? plan : null;
    if (Object.keys(update).length > 0 || topics) roles.push({ id: was.id, update, topics });
  }
  const baseIds = new Set(baseline.roles.map((r) => r.id));
  const rolesChanged = current.roles.some((r) => !baseIds.has(r.id)) || baseline.roles.some((r) => !now.has(r.id));
  return { exam, roles, rolesChanged };
}
