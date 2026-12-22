import type { Metadata } from "next";
import { Suspense } from "react";
import { aiAvailable } from "@/lib/ai";
import { usagePercent } from "@/lib/ai/format";
import { usageOf } from "@/lib/ai/usage";
import { requireUser } from "@/lib/auth/session";
import { getChat } from "@/lib/chat/send";
import { getProposals } from "@/lib/proposals/apply";
import { Skeleton } from "@/components/ui/skeleton";
import { MarkdownView } from "@/components/materials/markdown-view";
import { loadExam } from "../exam-header";
import { ChatView, type ChatItem } from "./chat-view";
import { ProposalPreview } from "@/components/proposals/proposal-preview";

export const metadata: Metadata = { title: "Chat" };

// One answer may call the AI several times (tools): give it the time the route allows.
export const maxDuration = 300;

export default function ChatPage({ params }: PageProps<"/concursos/[id]/chat">) {
  return (
    <Suspense fallback={<ChatSkeleton />}>
      <Chat params={params} />
    </Suspense>
  );
}

function ChatSkeleton() {
  return (
    <div className="grid max-w-3xl gap-4">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-24 rounded-xl" />
      <Skeleton className="ml-auto h-12 w-2/3 rounded-xl" />
      <Skeleton className="h-28 rounded-xl" />
    </div>
  );
}

async function Chat({ params }: { params: Promise<{ id: string }> }) {
  const [user, myExam] = await Promise.all([requireUser(), loadExam(params)]);
  const messages = await getChat(myExam.id);
  const proposals = await getProposals(messages.flatMap((m) => m.proposalIds));
  const byId = new Map(proposals.map((p) => [p.id, p]));
  const available = aiAvailable();
  const usage = available ? await usageOf(user.id).catch(() => null) : null;

  const items: ChatItem[] = messages.map((m) => ({
    id: m.id,
    role: m.role,
    text: m.content,
    body: m.role === "assistant" ? <MarkdownView content={m.content} className="chat-markdown" /> : null,
    sources: m.sources,
    proposals: m.proposalIds.flatMap((id) => {
      const p = byId.get(id);
      return p
        ? [{ id: p.id, kind: p.kind, title: p.title, summary: p.summary, status: p.status, result: p.result, preview: <ProposalPreview proposal={p} /> }]
        : [];
    }),
  }));

  return (
    <ChatView
      userExamId={myExam.id}
      examTitle={myExam.exam.title}
      items={items}
      available={available}
      usage={usage ? { percent: usagePercent(usage.used, usage.limit), blocked: usage.globalReached || usage.used >= usage.limit } : null}
    />
  );
}
