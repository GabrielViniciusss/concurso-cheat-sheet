import "katex/dist/katex.min.css";
import type { Link as MdLink, Parent, Root, Text } from "mdast";
import Markdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { visit, SKIP } from "unist-util-visit";
import { citationSegments } from "@/lib/forum/model";
import { cn } from "@/lib/utils";

// Forum posts are other people's text: raw HTML is never rendered (react-markdown escapes it, and its URL filter
// drops javascript: links), and images become plain links so a post cannot load anything from elsewhere.

/** Bare paths to a question or material (`/questoes/<id>`, `/materiais/<id>`) become links. */
function remarkCitations() {
  return (tree: Root) => {
    visit(tree, "text", (node: Text, index, parent: Parent | undefined) => {
      if (!parent || index === undefined || parent.type === "link") return;
      const segments = citationSegments(node.value);
      if (segments.length === 1 && segments[0].type === "text") return;
      const nodes = segments.map((segment): Text | MdLink =>
        segment.type === "text"
          ? { type: "text", value: segment.value }
          : { type: "link", url: segment.href, children: [{ type: "text", value: segment.label }] },
      );
      parent.children.splice(index, 1, ...(nodes as typeof parent.children));
      return [SKIP, index + nodes.length];
    });
  };
}

/* eslint-disable @typescript-eslint/no-unused-vars */
const components: Components = {
  table: ({ node, ...props }) => (
    <div className="md-table" tabIndex={0} role="region" aria-label="Tabela (role para os lados)">
      <table {...props} />
    </div>
  ),
  a: ({ node, href, ...props }) => {
    const external = !!href && (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//"));
    return <a href={href} {...props} {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow ugc" } : {})} />;
  },
  img: ({ node, alt, src }) =>
    typeof src === "string" && src ? (
      <a href={src} target="_blank" rel="noopener noreferrer nofollow ugc">
        {alt?.trim() || "imagem"}
      </a>
    ) : null,
};
/* eslint-enable @typescript-eslint/no-unused-vars */

export function ForumMarkdown({ content, className }: { content: string; className?: string }) {
  return (
    <div className={cn("md text-[0.95rem]", className)}>
      <Markdown
        remarkPlugins={[remarkGfm, remarkMath, remarkCitations]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: "ignore" }]]}
        components={components}
      >
        {content}
      </Markdown>
    </div>
  );
}
