import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";
import { SubmitButton } from "@/components/forms";
import { createClient } from "@/lib/supabase/server";
import { setRankingOptOut } from "../questoes/actions";
import { DeleteAccountForm, PasswordForm, ProfileForm } from "./forms";

export const metadata: Metadata = { title: "Conta" };

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-reading">
      <PageHeader title="Conta" description="Seus dados, o ranking, sua senha e a exclusão da conta." />
      <Suspense fallback={<AccountSkeleton />}>
        <AccountContent />
      </Suspense>
    </div>
  );
}

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-xl border bg-card p-5 sm:p-6">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

async function AccountContent() {
  const user = await requireUser();
  return (
    <div className="grid gap-6">
      <Section id="perfil" title="Perfil" description="Seu nome aparece para outras pessoas no fórum e no ranking. O e-mail, nunca.">
        <ProfileForm displayName={user.displayName} timezone={user.timezone} email={user.email} />
      </Section>
      <Section id="ranking" title="Ranking de questões" description="Seu nome de exibição aparece no ranking da temporada. Você pode sair a qualquer momento.">
        <RankingChoice />
      </Section>
      <Section id="senha" title="Senha">
        <PasswordForm />
      </Section>
      <Section
        id="excluir"
        title="Excluir conta"
        description={`Apaga sua conta e todos os seus dados privados do ${siteConfig.name}: concursos, materiais, cronogramas, respostas e arquivos. Não dá para desfazer.`}
      >
        <DeleteAccountForm />
      </Section>
    </div>
  );
}

async function RankingChoice() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("ranking_opt_out").eq("id", user.id).single();
  const out = data?.ranking_opt_out ?? false;
  return (
    <form action={setRankingOptOut.bind(null, !out)} className="flex flex-wrap items-center gap-3">
      <span>{out ? "Você está fora do ranking." : "Você aparece no ranking."}</span>
      <SubmitButton variant="outline" pendingText="Salvando…">
        {out ? "Voltar ao ranking" : "Sair do ranking"}
      </SubmitButton>
    </form>
  );
}

function AccountSkeleton() {
  return (
    <div className="grid gap-6" aria-label="Carregando">
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-56 rounded-xl" />
    </div>
  );
}
