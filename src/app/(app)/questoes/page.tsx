import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FileUp, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Bank } from "@/components/questions/bank";
import { BankSkeleton } from "@/components/questions/skeletons";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Questões" };
// Server actions here include "Perguntar à IA" on each question (AI call budget 50 s).
export const maxDuration = 60;

export default function BankPage({ searchParams }: PageProps<"/questoes">) {
  return (
    <>
      <PageHeader
        title="Questões"
        description="Questões de provas anteriores e as que você cadastrar. Filtre, resolva, marque e monte listas."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/questoes/nova">
                <Plus aria-hidden /> Nova questão
              </Link>
            </Button>
            <Button asChild>
              <Link href="/questoes/provas/nova">
                <FileUp aria-hidden /> Enviar prova
              </Link>
            </Button>
          </>
        }
      />
      <Suspense fallback={<BankSkeleton />}>
        <BankContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function BankContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [, params] = await Promise.all([requireUser(), searchParams]);
  return <Bank params={params} scope={{ path: "/questoes" }} />;
}
