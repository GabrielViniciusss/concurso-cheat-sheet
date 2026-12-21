import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-4 text-center">
      <div className="grid gap-3">
        <p className="font-heading text-6xl font-semibold text-primary">404</p>
        <h1 className="text-2xl font-semibold">Página não encontrada</h1>
        <p className="text-muted-foreground">O endereço pode ter mudado ou não existir mais.</p>
        <Button asChild className="justify-self-center">
          <Link href="/inicio">Ir para o início</Link>
        </Button>
      </div>
    </main>
  );
}
