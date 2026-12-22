import { topSectionRanges } from "./sections";

// Finds the sections of the person's materials that talk about a question, so the chat sends only those
// excerpts to the AI (spec §6) and can cite material and section.

export type SearchableMaterial = { id: string; title: string; content: string };
export type SectionHit = { materialId: string; title: string; section: number | null; heading: string; excerpt: string; score: number };

const STOP = new Set(["a", "o", "e", "de", "da", "do", "das", "dos", "em", "no", "na", "nos", "nas", "um", "uma", "para", "por", "com", "que", "se", "os", "as", "ao", "aos", "como", "qual", "quais", "sobre", "me", "explica", "explique"]);

export function terms(text: string) {
  return [
    ...new Set(
      text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 1 && !STOP.has(w)),
    ),
  ];
}

function fold(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function chunks(material: SearchableMaterial) {
  const ranges = topSectionRanges(material.content);
  if (ranges.length === 0) return [{ section: null, heading: material.title, text: material.content }];
  const intro = material.content.slice(0, ranges[0].start).trim();
  return [
    ...(intro ? [{ section: null, heading: material.title, text: intro }] : []),
    ...ranges.map((r) => ({ section: r.top, heading: r.title, text: material.content.slice(r.start, r.end) })),
  ];
}

export function searchSections(materials: SearchableMaterial[], query: string, limit = 4, excerptChars = 2_000): SectionHit[] {
  const wanted = terms(query);
  if (wanted.length === 0) return [];
  const hits: SectionHit[] = [];
  for (const material of materials) {
    const titleText = fold(material.title);
    for (const chunk of chunks(material)) {
      const body = fold(chunk.text);
      const heading = fold(chunk.heading);
      let score = 0;
      for (const term of wanted) {
        const count = body.split(term).length - 1;
        if (count) score += 1 + Math.min(count, 5) * 0.2;
        if (heading.includes(term)) score += 2;
        if (titleText.includes(term)) score += 0.5;
      }
      if (score > 0) {
        hits.push({
          materialId: material.id,
          title: material.title,
          section: chunk.section,
          heading: chunk.heading,
          excerpt: chunk.text.trim().slice(0, excerptChars),
          score,
        });
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
