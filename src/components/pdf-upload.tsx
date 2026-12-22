"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FileUp, Loader2, Paperclip, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const MAX_BYTES = 50 * 1024 * 1024;

export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

type Props = {
  bucket: "materials" | "editais" | "provas" | "simulados";
  userId: string;
  name: string; // hidden input with the storage path
  sizeName?: string; // hidden input with the size in bytes
  label: string;
  hint?: string;
  required?: boolean;
  current?: string | null; // label of a file already attached
  onUploaded?: (file: File) => void;
  errors?: string[];
};

// Sends the PDF from the browser straight to Supabase Storage (never through the
// Vercel server), then hands the path to the surrounding form. A file uploaded here
// and then removed, replaced or left behind (leaving the page without saving) is
// deleted right away; the daily cleanup (api/cron/limpar-uploads) catches the rest.
export function PdfUpload({ bucket, userId, name, sizeName, label, hint, required, current, onUploaded, errors }: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [path, setPath] = useState<string>("");
  const [size, setSize] = useState<number | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "uploading" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const pending = useRef<string | null>(null); // uploaded here and not saved yet
  const submitted = useRef(false);
  const discarded = useRef(false);

  const discard = (target: string | null) => {
    if (target) void createClient().storage.from(bucket).remove([target]);
  };

  useEffect(() => {
    // Next keeps a page we navigated away from hidden (React Activity): effects clean up
    // on hide and run again if the person comes back. The file is gone by then, so reset.
    if (discarded.current) {
      discarded.current = false;
      pending.current = null;
      setPath("");
      setSize(null);
      setFileName(null);
    }
    const form = inputRef.current?.form;
    const onSubmit = () => {
      submitted.current = true;
    };
    form?.addEventListener("submit", onSubmit);
    return () => {
      form?.removeEventListener("submit", onSubmit);
      // Left without the form being sent: nobody will ever point at this file.
      if (!submitted.current && pending.current) {
        discard(pending.current);
        discarded.current = true;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function upload(file: File) {
    setMessage(null);
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setStatus("error");
      setMessage("Escolha um arquivo PDF.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setStatus("error");
      setMessage(`O arquivo tem ${formatBytes(file.size)}. O limite é 50 MB.`);
      return;
    }
    setStatus("uploading");
    const target = `${userId}/${crypto.randomUUID()}.pdf`;
    const { error } = await createClient()
      .storage.from(bucket)
      .upload(target, file, { contentType: "application/pdf", upsert: false });
    if (error) {
      setStatus("error");
      setMessage("Não foi possível enviar o arquivo. Confira a conexão e tente de novo.");
      return;
    }
    discard(pending.current);
    pending.current = target;
    submitted.current = false;
    setPath(target);
    setSize(file.size);
    setFileName(file.name);
    setStatus("idle");
    onUploaded?.(file);
  }

  const shownError = message ?? errors?.[0];

  return (
    <div className="grid gap-1.5">
      <label htmlFor={inputId} className="text-sm leading-none font-medium select-none">
        {label}
      </label>
      <input type="hidden" name={name} value={path} />
      {sizeName && <input type="hidden" name={sizeName} value={size ?? ""} />}
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        required={required && !path}
        aria-describedby={shownError ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
          event.target.value = "";
        }}
      />
      <div
        className={cn(
          "flex min-h-14 flex-wrap items-center gap-3 rounded-lg border border-dashed bg-card px-3 py-2",
          shownError && "border-destructive",
        )}
      >
        {status === "uploading" ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Enviando…
          </p>
        ) : fileName ? (
          <p className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">{fileName}</span>
            <span className="shrink-0 text-muted-foreground">{size ? formatBytes(size) : ""}</span>
          </p>
        ) : (
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">{current ?? "Nenhum arquivo escolhido."}</p>
        )}
        <div className="flex gap-2">
          {fileName && status !== "uploading" && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Tirar arquivo"
              onClick={() => {
                discard(pending.current);
                pending.current = null;
                setPath("");
                setSize(null);
                setFileName(null);
              }}
            >
              <X aria-hidden />
            </Button>
          )}
          <Button type="button" variant="outline" disabled={status === "uploading"} onClick={() => inputRef.current?.click()}>
            <FileUp aria-hidden />
            {fileName || current ? "Trocar PDF" : "Escolher PDF"}
          </Button>
        </div>
      </div>
      {hint && !shownError && (
        <p id={`${inputId}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {shownError && (
        <p id={`${inputId}-error`} className="text-sm text-destructive" role="alert">
          {shownError}
        </p>
      )}
    </div>
  );
}
