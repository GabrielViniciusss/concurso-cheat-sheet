import { Suspense } from "react";
import { Notice } from "@/components/notice";
import { ExamHeader, ExamHeaderSkeleton } from "./exam-header";

export default function ExamLayout({ children, params }: LayoutProps<"/concursos/[id]">) {
  return (
    <div className="mx-auto max-w-page">
      <Suspense fallback={null}>
        <Notice />
      </Suspense>
      <Suspense fallback={<ExamHeaderSkeleton />}>
        <ExamHeader params={params} />
      </Suspense>
      {children}
    </div>
  );
}
