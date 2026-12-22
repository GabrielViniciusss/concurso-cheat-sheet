"use client";

import { useDeferredValue, useId, useState } from "react";
import { Eye, PenLine } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_BODY } from "@/lib/forum/model";
import { cn } from "@/lib/utils";
import { ForumMarkdown } from "./forum-markdown";

/**
 * Markdown text with a "Ver" tab that shows the post as it will appear. The textarea stays uncontrolled so the
 * automatic form reset after an action falls back to `defaultValue` (the text echoed back on an error).
 */
export function ForumEditor({
  name = "body",
  label,
  defaultValue = "",
  errors,
  rows = 6,
  placeholder = "Escreva em Markdown: **negrito**, listas com -, `código`. Para citar, cole o endereço de uma questão (/questoes/…) ou material (/materiais/…).",
  autoFocus,
}: {
  name?: string;
  label: string;
  defaultValue?: string;
  errors?: string[];
  rows?: number;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  const [value, setValue] = useState(defaultValue);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const preview = useDeferredValue(value);
  const errorId = errors?.length ? `${id}-error` : undefined;

  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={`${id}-text`}>{label}</Label>
        <div className="flex rounded-lg border p-0.5" role="tablist" aria-label="Modo do editor">
          {(
            [
              ["write", "Escrever", PenLine],
              ["preview", "Ver", Eye],
            ] as const
          ).map(([key, text, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                "flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium",
                tab === key ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden /> {text}
            </button>
          ))}
        </div>
      </div>
      <Textarea
        id={`${id}-text`}
        name={name}
        defaultValue={defaultValue}
        onChange={(event) => setValue(event.target.value)}
        rows={rows}
        maxLength={MAX_BODY}
        spellCheck
        autoFocus={autoFocus}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={errorId}
        placeholder={placeholder}
        className={cn("leading-relaxed", tab === "write" ? "block" : "hidden")}
      />
      {tab === "preview" && (
        <div className="min-h-32 rounded-lg border bg-background p-3" aria-label="Pré-visualização">
          {preview.trim() ? <ForumMarkdown content={preview} /> : <p className="text-sm text-muted-foreground">Nada para mostrar ainda.</p>}
        </div>
      )}
      {errors?.length ? (
        <p id={errorId} className="text-sm text-destructive">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}
