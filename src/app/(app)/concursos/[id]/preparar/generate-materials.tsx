"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Loader2, Sparkles, Square } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { generateTopicMaterial } from "./actions";

export type TopicGroup = { discipline: string; topics: { id: string; text: string }[] };

// Generates one topic per request, so leaving the page loses at most the topic in progress; each result
// shows up as a proposal card on the page.
export function GenerateMaterials({ userExamId, groups }: { userExamId: string; groups: TopicGroup[] }) {
  const router = useRouter();
  const [running, setRunning] = useState<string | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0, current: "" });
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState<Set<string>>(new Set());
  const stop = useRef(false);

  async function run(group: TopicGroup) {
    const todo = group.topics.filter((t) => !finished.has(t.id));
    stop.current = false;
    setError(null);
    setRunning(group.discipline);
    setProgress({ done: 0, total: todo.length, current: todo[0]?.text ?? "" });
    for (const [i, topic] of todo.entries()) {
      if (stop.current) break;
      setProgress({ done: i, total: todo.length, current: topic.text });
      const result = await generateTopicMaterial(userExamId, topic.id);
      if (result.ok || result.skip) {
        setFinished((prev) => new Set(prev).add(topic.id));
        router.refresh();
      } else {
        setError(result.error);
        break;
      }
    }
    setRunning(null);
  }

  if (groups.length === 0) {
    return <p className="rounded-xl border border-dashed p-5 text-muted-foreground">Todos os tópicos do edital já têm material ou uma proposta esperando você.</p>;
  }

  return (
    <div className="grid gap-3">
      {error && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden />
          <AlertDescription>{error} O que já ficou pronto está salvo; tente de novo para continuar.</AlertDescription>
        </Alert>
      )}
      {running && (
        <div role="status" className="grid gap-2 rounded-xl border bg-card p-4">
          <p className="flex items-center gap-2 font-medium">
            <Loader2 className="size-4 animate-spin" aria-hidden /> {running}: {progress.done} de {progress.total}
          </p>
          <p className="text-sm text-muted-foreground">
            Escrevendo “{progress.current.slice(0, 120)}”. Cada material leva de 30 segundos a 2 minutos; o que já existe na biblioteca comum vem na hora.
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div className="h-full bg-primary transition-all" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
          </div>
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => {
              stop.current = true;
            }}>
            <Square aria-hidden /> Parar depois deste
          </Button>
        </div>
      )}
      <ul className="divide-y rounded-xl border bg-card">
        {groups.map((group) => {
          const left = group.topics.filter((t) => !finished.has(t.id));
          return (
            <li key={group.discipline} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{group.discipline}</p>
                <p className="text-sm text-muted-foreground">
                  {left.length === 0 ? "Pronto: confira as propostas abaixo." : `${left.length} ${left.length === 1 ? "tópico sem material" : "tópicos sem material"}`}
                </p>
              </div>
              {left.length > 0 && (
                <Button type="button" variant="outline" disabled={running !== null} onClick={() => run(group)}>
                  <Sparkles aria-hidden /> Gerar {left.length === 1 ? "1 material" : `${left.length} materiais`}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
