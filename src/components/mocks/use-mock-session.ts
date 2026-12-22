"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { finishMock, saveMockChoice, saveMockMark } from "@/app/(app)/concursos/[id]/simulados/actions";

export type SessionItem = { id: string; position: number; block: number; choice: string | null; marked: boolean };
export type SaveStatus = "saving" | "saved" | "error";

type Options = {
  userExamId: string;
  mockId: string;
  items: SessionItem[];
  /** ISO deadline; null = no timer. */
  deadlineAt: string | null;
  /** Server clock (ms) when the page was rendered: the timer follows the server, not the device. */
  serverNow: number;
};

/**
 * State of an open simulado: answers and marks saved one by one (optimistic, with retry), the remaining time from
 * the deadline in the database (right even after closing the page), and the automatic finish at the deadline.
 */
export function useMockSession({ userExamId, mockId, items: initial, deadlineAt, serverNow }: Options) {
  const [items, setItems] = useState(initial);
  const [status, setStatus] = useState<Record<string, SaveStatus>>({});
  const [finishing, startFinishing] = useTransition();
  const deadline = deadlineAt ? new Date(deadlineAt).getTime() : null;
  const [remaining, setRemaining] = useState<number | null>(deadline === null ? null : deadline - serverNow);
  const offset = useRef<number | null>(null);
  // Latest request per item and field: an older answer that comes back late does not overwrite the status.
  const versions = useRef(new Map<string, number>());
  const finished = useRef(false);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    startFinishing(async () => {
      await finishMock(userExamId, mockId);
    });
  }, [userExamId, mockId]);

  useEffect(() => {
    if (deadline === null) return;
    // Measured once, when the page arrives: how far the device clock is from the server's.
    if (offset.current === null) offset.current = serverNow - Date.now();
    const tick = () => {
      const left = deadline - (Date.now() + (offset.current ?? 0));
      setRemaining(left);
      if (left <= 0) finish();
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [deadline, serverNow, finish]);

  const send = useCallback(
    async (itemId: string, field: "choice" | "marked", run: () => Promise<{ ok: boolean; closed?: boolean }>) => {
      const key = `${itemId}:${field}`;
      const version = (versions.current.get(key) ?? 0) + 1;
      versions.current.set(key, version);
      setStatus((s) => ({ ...s, [itemId]: "saving" }));
      let result: { ok: boolean; closed?: boolean };
      try {
        result = await run();
      } catch {
        result = { ok: false };
      }
      if (versions.current.get(key) !== version) return;
      if (!result.ok && result.closed) {
        finish();
        return;
      }
      setStatus((s) => ({ ...s, [itemId]: result.ok ? "saved" : "error" }));
    },
    [finish],
  );

  const choose = useCallback(
    (itemId: string, choice: string | null) => {
      setItems((list) => list.map((item) => (item.id === itemId ? { ...item, choice } : item)));
      void send(itemId, "choice", () => saveMockChoice(itemId, choice));
    },
    [send],
  );

  const mark = useCallback(
    (itemId: string, marked: boolean) => {
      setItems((list) => list.map((item) => (item.id === itemId ? { ...item, marked } : item)));
      void send(itemId, "marked", () => saveMockMark(itemId, marked));
    },
    [send],
  );

  /** Sends the item's current answer and mark again (after a failure). */
  const retry = useCallback(
    (itemId: string) => {
      const item = items.find((i) => i.id === itemId);
      if (!item) return;
      void send(itemId, "choice", () => saveMockChoice(itemId, item.choice));
      void send(itemId, "marked", () => saveMockMark(itemId, item.marked));
    },
    [items, send],
  );

  return { items, status, remaining, choose, mark, retry, finish, finishing };
}
