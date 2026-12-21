import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";
import { DeleteAccountForm, PasswordForm, ProfileForm } from "./forms";

export const metadata: Metadata = { title: "Conta" };

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-reading">
      <PageHeader title="Conta" description="Seus dados, sua senha e a exclusão da conta." />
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
      <Section id="perfil" title="Perfil" description="Seu nome aparece para outras pessoas no fórum. O e-mail, nunca.">
        <ProfileForm displayName={user.displayName} timezone={user.timezone} email={user.email} />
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

function AccountSkeleton() {
  return (
    <div className="grid gap-6" aria-label="Carregando">
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-56 rounded-xl" />
    </div>
  );
}
