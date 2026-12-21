"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-[60dvh] place-items-center px-4 text-center">
      <div className="grid gap-3">
        <h1 className="text-2xl font-semibold">Algo deu errado</h1>
        <p className="max-w-md text-muted-foreground">
          Não conseguimos carregar esta página. Tente de novo; se continuar, volte mais tarde.
        </p>
        <Button onClick={reset} className="justify-self-center">
          Tentar de novo
        </Button>
      </div>
    </main>
  );
}
