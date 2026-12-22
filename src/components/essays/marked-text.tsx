import { highlightSegments } from "@/lib/essays/model";

// The submitted text as written, with the passages the correction quotes marked and numbered.
export function MarkedText({ text, quotes = [] }: { text: string; quotes?: string[] }) {
  const segments = highlightSegments(text, quotes);
  return (
    <div className="rounded-xl border bg-card px-4 py-3 text-[1.05rem] leading-8 whitespace-pre-wrap" aria-label="Seu texto">
      {segments.map((s, i) =>
        s.mark === null ? (
          <span key={i}>{s.text}</span>
        ) : (
          <a key={i} href={`#melhorar-${s.mark + 1}`} className="rounded-sm bg-highlight/70 text-highlight-foreground no-underline">
            {s.text}
            <sup className="ml-0.5 font-semibold">{s.mark + 1}</sup>
          </a>
        ),
      )}
    </div>
  );
}
