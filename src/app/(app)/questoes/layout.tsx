import { Suspense } from "react";
import { Notice } from "@/components/notice";
import { QuestionsTabs, QuestionsTabsFallback } from "@/components/questions/questions-tabs";

export default function QuestionsLayout({ children }: LayoutProps<"/questoes">) {
  return (
    <div className="mx-auto max-w-page">
      <Suspense fallback={null}>
        <Notice />
      </Suspense>
      <Suspense fallback={<QuestionsTabsFallback />}>
        <QuestionsTabs />
      </Suspense>
      {children}
    </div>
  );
}
