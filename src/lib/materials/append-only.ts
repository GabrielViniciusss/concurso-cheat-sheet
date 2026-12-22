import { topSectionRanges } from "./sections";

// "Apenas adicione" (spec §4.4): the AI may add to a material, never take anything out. Checked here, in code,
// on the text before and after, not only asked of the model.

function lines(text: string) {
  return text.replace(/\r\n/g, "\n").split("\n");
}

/** True when every line of `before` is still in `after`, in the same order (new lines may come anywhere). */
export function onlyAdds(before: string, after: string) {
  const old = lines(before);
  const next = lines(after);
  let i = 0;
  for (const line of next) {
    if (i < old.length && line === old[i]) i++;
  }
  return i === old.length;
}

/**
 * Puts `text` after top-level section `after` (at its end, before the next section), or at the end of the
 * material when `after` is null or does not exist.
 */
export function insertAfterSection(markdown: string, after: number | null, text: string) {
  const addition = text.trim();
  if (!addition) return markdown;
  const range = after === null ? undefined : topSectionRanges(markdown).find((r) => r.top === after);
  const at = range ? range.end : markdown.length;
  const head = markdown.slice(0, at).replace(/\s*$/, "");
  const tail = markdown.slice(at);
  const joined = `${head}${head ? "\n\n" : ""}${addition}\n`;
  return tail ? `${joined}\n${tail}` : joined;
}
