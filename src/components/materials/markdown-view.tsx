import "katex/dist/katex.min.css";
import Markdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { remarkFocusSections, remarkSectionIds } from "@/lib/materials/sections";
import { cn } from "@/lib/utils";

// Raw HTML in the text is never rendered (react-markdown escapes it): materials are data.
// `node` is pulled out so it does not reach the DOM.
/* eslint-disable @typescript-eslint/no-unused-vars */
const components: Components = {
  table: ({ node, ...props }) => (
    <div className="md-table" tabIndex={0} role="region" aria-label="Tabela (role para os lados)">
      <table {...props} />
    </div>
  ),
  a: ({ node, href, ...props }) => {
    const external = href?.startsWith("http");
    return <a href={href} {...props} {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})} />;
  },
  img: ({ node, alt, ...props }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt ?? ""} loading="lazy" {...props} />
  ),
};
/* eslint-enable @typescript-eslint/no-unused-vars */

// `focus`: top-level section numbers to highlight (the sections of the day).
export function MarkdownView({ content, className, focus }: { content: string; className?: string; focus?: number[] }) {
  const plugins = focus?.length ? [remarkGfm, remarkMath, remarkSectionIds, remarkFocusSections(focus)] : [remarkGfm, remarkMath, remarkSectionIds];
  return (
    <div className={cn("md", className)}>
      <Markdown
        remarkPlugins={plugins}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: "ignore" }]]}
        components={components}
      >
        {content}
      </Markdown>
    </div>
  );
}
