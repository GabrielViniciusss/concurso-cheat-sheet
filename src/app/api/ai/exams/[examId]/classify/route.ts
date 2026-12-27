import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AiError, aiErrorMessage } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { CLASSIFY_FAILED, ClassifyError, advanceClassification } from "@/lib/questions/ai-classify-job";
import { expireProfileOfExam } from "@/lib/questions/profile-cache";

// Classifies one chunk of an uploaded exam's questions; the conference screen calls it in a loop. The free Gemini
// tier can take a while per chunk.
export const maxDuration = 300;

const bodySchema = z.object({ jobId: z.uuid().optional(), overwrite: z.boolean().optional() });

export async function POST(request: NextRequest, ctx: { params: Promise<{ examId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Entre na sua conta de novo." }, { status: 401 });
  const { examId } = await ctx.params;
  const body = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!isUuid(examId) || !body.success) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  try {
    const summary = await advanceClassification(examId, user.id, body.data);
    // An admin can classify a published exam: its banca's profile changes.
    await expireProfileOfExam(examId);
    return NextResponse.json({ summary });
  } catch (error) {
    if (error instanceof AiError) return NextResponse.json({ error: aiErrorMessage(error), code: error.code }, { status: 503 });
    if (error instanceof ClassifyError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("classification step", error);
    return NextResponse.json({ error: CLASSIFY_FAILED }, { status: 500 });
  }
}
