"use client";

import { useEffect, useRef, useState } from "react";
import { ImageOff, Loader2 } from "lucide-react";

type Page = { getViewport(o: { scale: number }): { width: number; height: number }; render(o: unknown): { promise: Promise<void> } };
type Doc = { numPages: number; getPage(n: number): Promise<Page> };

async function open(url: string) {
  const { getDocumentProxy } = await import("unpdf");
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  return (await getDocumentProxy(bytes)) as unknown as Doc;
}

/**
 * The PDF drawn page by page in the browser, for phones (their browsers do not show a PDF inside the page). Loads
 * only once visible (the "Prova" tab), and draws each page when it scrolls near.
 */
export function PdfPages({ url, title }: { url: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [state, setState] = useState<"waiting" | "loading" | "ready" | "error">("waiting");

  useEffect(() => {
    const element = box.current;
    if (!element || state !== "waiting") return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      setState("loading");
      open(url)
        .then((d) => {
          setDoc(d);
          setState("ready");
        })
        .catch(() => setState("error"));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [url, state]);

  return (
    <div ref={box} className="grid gap-3" aria-label={title} role="region">
      {state === "error" && (
        <p className="flex items-center gap-2 rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          <ImageOff className="size-4" aria-hidden /> Não foi possível mostrar o PDF aqui. Use “Abrir PDF”.
        </p>
      )}
      {(state === "waiting" || state === "loading") && (
        <p className="flex items-center gap-2 rounded-lg border bg-card p-4 text-sm text-muted-foreground" role="status">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Carregando a prova…
        </p>
      )}
      {doc && Array.from({ length: doc.numPages }, (_, i) => <PdfPage key={i} doc={doc} number={i + 1} />)}
    </div>
  );
}

function PdfPage({ doc, number }: { doc: Doc; number: number }) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const element = holder.current;
    if (!element || drawn) return;
    let cancelled = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        void (async () => {
          const page = await doc.getPage(number);
          const width = element.clientWidth || 360;
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (width / base.width) * Math.min(2, window.devicePixelRatio || 1) });
          const target = canvas.current;
          if (cancelled || !target) return;
          target.width = Math.ceil(viewport.width);
          target.height = Math.ceil(viewport.height);
          await page.render({ canvasContext: target.getContext("2d"), canvas: target, viewport }).promise;
          if (!cancelled) setDrawn(true);
        })().catch(() => undefined);
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(element);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [doc, number, drawn]);

  return (
    <div ref={holder} className="overflow-hidden rounded-lg border bg-white">
      {!drawn && <div className="aspect-[1/1.414] w-full animate-pulse bg-muted" aria-hidden />}
      <canvas ref={canvas} role="img" aria-label={`Página ${number}`} className={drawn ? "block h-auto w-full" : "hidden"} />
    </div>
  );
}
