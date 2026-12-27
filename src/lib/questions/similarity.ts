// Code check of inéditas against the bank (spec §4.5): a new question must have its own wording. Word shingles
// (3 words in a row) compared by Jaccard, plus containment, so a copied sentence inside a longer text is caught.

import { fold } from "./profile";

export const SHINGLE_WORDS = 3;
/** Jaccard of the shingle sets at or above this: too similar. */
export const MAX_JACCARD = 0.4;
/** Share of the smaller text's shingles found in the other at or above this: too similar (copied passage). */
export const MAX_CONTAINMENT = 0.6;
/** Containment only counts with enough shingles; very short items share common phrases by chance. */
const MIN_SHINGLES_FOR_CONTAINMENT = 12;

export function words(text: string) {
  return fold(text)
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean);
}

export function shingles(text: string, size = SHINGLE_WORDS) {
  const list = words(text);
  const set = new Set<string>();
  if (list.length === 0) return set;
  if (list.length < size) {
    set.add(list.join(" "));
    return set;
  }
  for (let i = 0; i + size <= list.length; i++) set.add(list.slice(i, i + size).join(" "));
  return set;
}

export function similarity(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return { jaccard: 0, containment: 0 };
  let shared = 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  for (const s of small) if (large.has(s)) shared += 1;
  return { jaccard: shared / (a.size + b.size - shared), containment: shared / small.size };
}

export function isTooSimilar(a: Set<string>, b: Set<string>) {
  const { jaccard, containment } = similarity(a, b);
  return jaccard >= MAX_JACCARD || (Math.min(a.size, b.size) >= MIN_SHINGLES_FOR_CONTAINMENT && containment >= MAX_CONTAINMENT);
}

export type SimilarityVerdict = { index: number; tooSimilar: null | "original" | "generated" };

/**
 * For each candidate (statement + options as one text), whether it is too close to an original or to an earlier
 * candidate that was kept. Candidates are checked in order: of two near-duplicates, the first stays.
 */
export function checkSimilarity(candidates: string[], originals: string[]): SimilarityVerdict[] {
  const originalSets = originals.map((t) => shingles(t));
  const kept: Set<string>[] = [];
  return candidates.map((text, index) => {
    const set = shingles(text);
    if (originalSets.some((o) => isTooSimilar(set, o))) return { index, tooSimilar: "original" };
    if (kept.some((k) => isTooSimilar(set, k))) return { index, tooSimilar: "generated" };
    kept.push(set);
    return { index, tooSimilar: null };
  });
}

export type Comparable = { id: string; group: string | null; text: string };

/**
 * For each queued item, the first other item of the same group (matéria) that is too similar to it: another queued
 * one first, then the reference set. Both items of a queued pair point at each other, so the admin sees either.
 * Items without a group are compared with nothing.
 */
export function findLookalikes(queue: Comparable[], reference: Comparable[]): Map<string, string> {
  const byGroup = new Map<string, { id: string; set: Set<string> }[]>();
  const refByGroup = new Map<string, { id: string; set: Set<string> }[]>();
  const add = (map: typeof byGroup, item: Comparable) => {
    if (!item.group) return;
    const list = map.get(item.group) ?? [];
    list.push({ id: item.id, set: shingles(item.text) });
    map.set(item.group, list);
  };
  for (const item of queue) add(byGroup, item);
  const queued = new Set(queue.map((q) => q.id));
  for (const item of reference) if (!queued.has(item.id)) add(refByGroup, item);

  const found = new Map<string, string>();
  for (const [group, items] of byGroup) {
    const refs = refByGroup.get(group) ?? [];
    for (const item of items) {
      const twin =
        items.find((other) => other.id !== item.id && isTooSimilar(item.set, other.set)) ??
        refs.find((other) => isTooSimilar(item.set, other.set));
      if (twin) found.set(item.id, twin.id);
    }
  }
  return found;
}
