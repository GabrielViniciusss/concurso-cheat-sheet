"use client";

import { useEffect, useRef, useState } from "react";
import { ImageOff, Loader2 } from "lucide-react";
import type { Region } from "@/lib/questions/extract/booklet";

type Doc = { getPage(n: number): Promise<{ getViewport(o: { scale: number }): { width: number; height: number }; render(o: unknown): { promise: Promise<void> } }> };

// One download per booklet per page view, shared by every crop of the same exam.
const documents = new Map<string, Promise<Doc>>();

function load(url: string) {
  let doc = documents.get(url);
  if (!doc) {
    doc = (async () => {
      const { getDocumentProxy } = await import("unpdf");
      const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
      return (await getDocumentProxy(bytes)) as unknown as Doc;
    })();
    documents.set(url, doc);
    doc.catch(() => documents.delete(url));
  }
  return doc;
}

const SCALE = 2;

/**
 * The part of the booklet page where the question (or base text) is printed: figures, tables, underlined words and
 * formulas the text layer does not carry. Drawn in the browser from the PDF, only once it scrolls into view.
 */
export function FigureCrop({ url, region, label }: { url: string; region: Region; label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"waiting" | "loading" | "done" | "error">("waiting");

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let cancelled = false;
    const draw = async () => {
      setState("loading");
      try {
        const doc = await load(url);
        const page = await doc.getPage(region.page);
        const viewport = page.getViewport({ scale: SCALE });
        const full = document.createElement("canvas");
        full.width = Math.ceil(viewport.width);
        full.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: full.getContext("2d"), canvas: full, viewport }).promise;
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        const sx = region.x0 * SCALE;
        const sy = (viewport.height / SCALE - region.top) * SCALE;
        const sw = Math.max(1, (region.x1 - region.x0) * SCALE);
        const sh = Math.max(1, (region.top - region.bottom) * SCALE);
        canvas.width = Math.ceil(sw);
        canvas.height = Math.ceil(sh);
        canvas.getContext("2d")?.drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
        setState("done");
      } catch {
        if (!cancelled) setState("error");
      }
    };
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect();
        void draw();
      }
    }, { rootMargin: "200px" });
    observer.observe(box);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [url, region]);

  return (
    <figure ref={boxRef} className="grid gap-1.5">
      <div className="overflow-hidden rounded-lg border bg-white">
        {state === "error" ? (
          <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
            <ImageOff className="size-4" aria-hidden /> Não foi possível mostrar o recorte da prova.
          </p>
        ) : (
          <>
            {state !== "done" && (
              <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground" role="status">
                <Loader2 className="size-4 animate-spin" aria-hidden /> Carregando o recorte da prova…
              </p>
            )}
            <canvas ref={canvasRef} role="img" aria-label={label} className={state === "done" ? "block h-auto w-full" : "hidden"} />
          </>
        )}
      </div>
      <figcaption className="text-xs text-muted-foreground">Recorte da página {region.page} da prova original.</figcaption>
    </figure>
  );
}
