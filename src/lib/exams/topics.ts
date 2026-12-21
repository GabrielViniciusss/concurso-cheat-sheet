import { z } from "zod";

export type TopicInput = { discipline: string; texts: string[] };
export type ExistingTopic = { id: string; discipline: string; text: string; position: number };
export type TopicRow = { discipline: string; text: string; position: number };

export const topicsInputSchema = z
  .array(
    z.object({
      discipline: z.string().trim().min(1, "Toda matéria precisa de um nome.").max(160, "Nome de matéria até 160 caracteres."),
      texts: z.array(z.string()).max(400, "Até 400 tópicos por matéria."),
    }),
  )
  .max(60, "Até 60 matérias.");

// "Tópico 1\n- Tópico 2\n\n3. Tópico 3" → one topic per non-empty line, list markers dropped.
export function splitTopicLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0)
    .map((line) => line.slice(0, 2000));
}

// Saving the whole conteúdo programático keeps the ids of topics whose text did not change,
// so links to materials survive. A renamed topic is a new topic.
export function diffTopics(existing: ExistingTopic[], input: TopicInput[]) {
  const wanted: TopicRow[] = [];
  let position = 0;
  for (const group of input) {
    const discipline = group.discipline.trim();
    const seen = new Set<string>();
    for (const raw of group.texts) {
      const text = raw.trim();
      if (!text || seen.has(text.toLowerCase())) continue;
      seen.add(text.toLowerCase());
      wanted.push({ discipline, text, position: position++ });
    }
  }

  const key = (t: { discipline: string; text: string }) => `${t.discipline.toLowerCase()}\u0000${t.text.toLowerCase()}`;
  const pool = new Map<string, ExistingTopic[]>();
  for (const topic of existing) {
    const list = pool.get(key(topic)) ?? [];
    list.push(topic);
    pool.set(key(topic), list);
  }

  const keep: (TopicRow & { id: string })[] = [];
  const insert: TopicRow[] = [];
  for (const row of wanted) {
    const match = pool.get(key(row))?.shift();
    if (match) keep.push({ ...row, id: match.id });
    else insert.push(row);
  }
  const remove = [...pool.values()].flat().map((topic) => topic.id);
  const update = keep.filter((row) => {
    const before = existing.find((topic) => topic.id === row.id)!;
    return before.position !== row.position || before.discipline !== row.discipline || before.text !== row.text;
  });
  return { insert, update, remove, total: wanted.length };
}

export function groupTopics<T extends { discipline: string }>(topics: T[]): { discipline: string; topics: T[] }[] {
  const groups: { discipline: string; topics: T[] }[] = [];
  for (const topic of topics) {
    const last = groups.at(-1);
    if (last && last.discipline === topic.discipline) last.topics.push(topic);
    else {
      const earlier = groups.find((group) => group.discipline === topic.discipline);
      if (earlier) earlier.topics.push(topic);
      else groups.push({ discipline: topic.discipline, topics: [topic] });
    }
  }
  return groups;
}
