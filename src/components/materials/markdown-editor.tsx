"use client";

import { useDeferredValue, useState } from "react";
import { Eye, PenLine } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { MarkdownView } from "./markdown-view";

// Text on the left, preview on the right (computer); tabs on narrow screens.
export function MarkdownEditor({ name, defaultValue = "", label, errors, minRows = 18 }: { name: string; defaultValue?: string; label: string; errors?: string[]; minRows?: number }) {
  const [value, setValue] = useState(defaultValue);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const preview = useDeferredValue(value);
  const errorId = errors?.length ? `${name}-error` : undefined;

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={`editor-${name}`}>{label}</Label>
        <div className="flex rounded-lg border p-0.5 lg:hidden" role="tablist" aria-label="Modo do editor">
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
              className={cn("flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium", tab === key ? "bg-accent text-accent-foreground" : "text-muted-foreground")}
            >
              <Icon className="size-4" aria-hidden /> {text}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Textarea
          id={`editor-${name}`}
          name={name}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          rows={minRows}
          spellCheck
          aria-invalid={errors?.length ? true : undefined}
          aria-describedby={errorId}
          className={cn("min-h-[50dvh] font-mono text-[0.95rem] leading-relaxed lg:block", tab === "write" ? "block" : "hidden")}
          placeholder={"# Título\n\n## Primeira seção\n\nTexto, **destaques**, tabelas, `código` e fórmulas como $a^2 + b^2$."}
        />
        <div className={cn("min-h-[50dvh] overflow-auto rounded-lg border bg-card p-4 lg:block", tab === "preview" ? "block" : "hidden")} aria-label="Pré-visualização">
          {preview.trim() ? <MarkdownView content={preview} /> : <p className="text-sm text-muted-foreground">A pré-visualização aparece aqui.</p>}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Markdown: <code>##</code> abre uma seção numerada, <code>**negrito**</code>, listas com <code>-</code>, tabelas com{" "}
        <code>|</code>, código entre <code>```</code> e fórmulas entre <code>$</code>.
      </p>
      {errors?.length ? (
        <p id={errorId} className="text-sm text-destructive">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}
