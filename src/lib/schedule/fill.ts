import { formatSectionList, parseSectionList } from "@/lib/materials/sections";
import { MAX_BLOCKS_PER_DAY } from "./model";

// Fills the study days with the edital topics, without AI: matérias take turns, each day gets
// blocks of different matérias, topics keep the edital order, the last days are for revision and
// every material linked to a topic becomes a reading (with the linked sections).

export type FillTopic = {
  id: string;
  discipline: string;
  text: string;
  materials: { id: string; sections: string | null }[];
};

export type FilledReading = { materialId: string; sections: string | null };
export type FilledBlock = { discipline: string; title: string; focus: string | null; topicIds: string[]; readings: FilledReading[] };
export type FilledDay = { date: string; kind: "study" | "review"; title: string; blocks: FilledBlock[] };

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

function mergeReadings(topics: FillTopic[]): FilledReading[] {
  const byMaterial = new Map<string, number[] | null>();
  for (const topic of topics) {
    for (const link of topic.materials) {
      const numbers = link.sections ? parseSectionList(link.sections) : null;
      if (!byMaterial.has(link.id)) byMaterial.set(link.id, numbers);
      else {
        const current = byMaterial.get(link.id);
        byMaterial.set(link.id, current && numbers ? [...current, ...numbers] : null);
      }
    }
  }
  return [...byMaterial].map(([materialId, numbers]) => ({
    materialId,
    sections: numbers && numbers.length ? formatSectionList(numbers) : null,
  }));
}

function toBlock(chunk: FillTopic[]): FilledBlock {
  const [first] = chunk;
  const title = chunk.length === 1 ? clip(first.text, 200) : `${clip(first.text, 160)} e mais ${chunk.length - 1}`;
  return {
    discipline: clip(first.discipline, 120),
    title,
    focus: chunk.length > 1 ? clip(chunk.map((topic) => topic.text).join("; "), 1000) : null,
    topicIds: chunk.map((topic) => topic.id),
    readings: mergeReadings(chunk),
  };
}

export function fillFromTopics(options: { studyDates: string[]; topics: FillTopic[]; blocksPerDay: number; reviewDays: number }): FilledDay[] {
  const { studyDates, topics } = options;
  const blocksPerDay = Math.min(Math.max(1, Math.round(options.blocksPerDay)), MAX_BLOCKS_PER_DAY);
  const reviewDays = Math.min(Math.max(0, Math.round(options.reviewDays)), Math.max(0, studyDates.length - 1));
  const contentDates = studyDates.slice(0, studyDates.length - reviewDays);
  const reviewDates = studyDates.slice(studyDates.length - reviewDays);

  const disciplines: string[] = [];
  const byDiscipline = new Map<string, FillTopic[]>();
  for (const topic of topics) {
    if (!byDiscipline.has(topic.discipline)) {
      disciplines.push(topic.discipline);
      byDiscipline.set(topic.discipline, []);
    }
    byDiscipline.get(topic.discipline)!.push(topic);
  }

  // Too many topics for the days: put consecutive topics of a matéria in the same block.
  const capacity = contentDates.length * blocksPerDay;
  const sizes = disciplines.map((discipline) => byDiscipline.get(discipline)!.length);
  const chunksFor = (size: number) => sizes.reduce((sum, n) => sum + Math.ceil(n / size), 0);
  let perBlock = capacity > 0 ? Math.max(1, Math.ceil(topics.length / capacity)) : 1;
  while (perBlock < Math.max(1, ...sizes) && chunksFor(perBlock) > capacity) perBlock++;
  const queues = disciplines.map((discipline) => {
    const list = byDiscipline.get(discipline)!;
    const chunks: FillTopic[][] = [];
    for (let i = 0; i < list.length; i += perBlock) chunks.push(list.slice(i, i + perBlock));
    return chunks;
  });

  let pointer = 0;
  const days: FilledDay[] = contentDates.map((date) => {
    const used = new Set<number>();
    const blocks: FilledBlock[] = [];
    // First different matérias; if fewer are left than blocks per day, repeat one.
    for (const allowRepeat of [false, true]) {
      for (let tries = 0; blocks.length < blocksPerDay && tries < queues.length; tries++) {
        const index = (pointer + tries) % queues.length;
        if (queues[index].length === 0 || (!allowRepeat && used.has(index))) continue;
        blocks.push(toBlock(queues[index].shift()!));
        used.add(index);
        pointer = (index + 1) % queues.length;
        tries = -1;
      }
    }
    const names = [...new Set(blocks.map((block) => block.discipline))];
    return { date, kind: "study", title: clip(names.join(" · "), 120), blocks };
  });

  for (const date of reviewDates) days.push({ date, kind: "review", title: "Revisão", blocks: [] });
  return days;
}
