import { NextResponse, type NextRequest } from "next/server";
import { AiError, aiErrorMessage } from "@/lib/ai";
import { EditalError, advanceEditalJob } from "@/lib/ai/tasks/edital";
import { getCurrentUser } from "@/lib/auth/session";

// Runs one step of an edital reading. The free Gemini tier can take minutes on a long edital.
export const maxDuration = 300;

export async function POST(_request: NextRequest, ctx: RouteContext<"/api/ai/edital/[jobId]">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Entre na sua conta de novo." }, { status: 401 });
  const { jobId } = await ctx.params;
  try {
    const state = await advanceEditalJob(jobId, user.id);
    return NextResponse.json({ state });
  } catch (error) {
    if (error instanceof AiError) return NextResponse.json({ error: aiErrorMessage(error), code: error.code }, { status: 503 });
    if (error instanceof EditalError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("edital step", error);
    return NextResponse.json({ error: "A leitura falhou nesta etapa. Tente de novo." }, { status: 500 });
  }
}
