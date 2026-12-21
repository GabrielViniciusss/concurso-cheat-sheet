import type { Heading as MdHeading, Root } from "mdast";
import { toString } from "mdast-util-to-string";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";

// A material's sections are its top-level headings, numbered 1, 2, 3… Sub-headings
// get 1.1, 1.2… The schedule points at these numbers ("seções 1, 3-5"), so the
// reader, the editor and the schedule must all number them the same way: always
// go through this module.

export type Section = {
  id: string;
  number: string | null; // null for the document title
  top: number | null; // top-level section this heading belongs to
  depth: number;
  title: string;
};

function baseDepth(depths: number[]): number {
  const min = Math.min(...depths);
  const atMin = depths.filter((d) => d === min).length;
  // A single leading "# Title" followed by deeper headings is the title, not section 1.
  if (atMin === 1 && depths[0] === min && depths.some((d) => d > min)) {
    return Math.min(...depths.filter((d) => d > min));
  }
  return min;
}

export function sectionsFromTree(tree: Root): Section[] {
  const headings: MdHeading[] = [];
  visit(tree, "heading", (node) => {
    headings.push(node);
  });
  if (headings.length === 0) return [];

  const base = baseDepth(headings.map((h) => h.depth));
  const counters: number[] = [];
  let top: number | null = null;

  return headings.map((heading) => {
    const title = toString(heading).trim();
    if (heading.depth < base) {
      return { id: "titulo", number: null, top: null, depth: heading.depth, title };
    }
    const level = heading.depth - base;
    counters.length = level + 1;
    for (let i = 0; i < level; i++) counters[i] ??= 0;
    counters[level] = (counters[level] ?? 0) + 1;
    if (level === 0) top = counters[0];
    const number = counters.map((n) => n ?? 0).join(".");
    return { id: `s-${number.replaceAll(".", "-")}`, number, top, depth: heading.depth, title };
  });
}

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);

export function parseSections(markdown: string): Section[] {
  return sectionsFromTree(parser.parse(markdown) as Root);
}

// remark plugin: gives every heading the id computed above, so links like #s-3 work.
export function remarkSectionIds() {
  return (tree: Root) => {
    const sections = sectionsFromTree(tree);
    let index = 0;
    visit(tree, "heading", (node) => {
      const section = sections[index++];
      if (!section) return;
      const data = (node.data ?? {}) as { hProperties?: Record<string, unknown> };
      node.data = { ...data, hProperties: { ...data.hProperties, id: section.id } } as typeof node.data;
    });
  };
}

// "1, 3-5" → [1, 3, 4, 5]. Returns null when the text is not a valid list.
export function parseSectionList(text: string, max = 999): number[] | null {
  const trimmed = text.trim();
  if (trimmed === "") return [];
  const result = new Set<number>();
  for (const part of trimmed.split(/\s*[,;]\s*/)) {
    const match = /^(\d+)(?:\s*(?:-|–|a)\s*(\d+))?$/.exec(part.trim());
    if (!match) return null;
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end < start || end > max) return null;
    for (let n = start; n <= end; n++) result.add(n);
  }
  return [...result].sort((a, b) => a - b);
}

// [1, 3, 4, 5] → "1, 3 a 5"
export function formatSectionList(numbers: number[]): string {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    let end = start;
    while (sorted[i + 1] === end + 1) end = sorted[++i];
    parts.push(end === start ? `${start}` : end === start + 1 ? `${start}, ${end}` : `${start} a ${end}`);
  }
  return parts.join(", ");
}
