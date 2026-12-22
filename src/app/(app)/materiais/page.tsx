import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Globe, Library, Search, Share2 } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { listMaterials, MATERIAL_KINDS, type MaterialKind } from "@/lib/materials/queries";
import { listSharedWithMe } from "@/lib/materials/sharing";
import { MaterialList, NewMaterialLinks } from "@/components/materials/material-list";
import { EmptyState } from "@/components/empty-state";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Materiais" };

export default function LibraryPage({ searchParams }: PageProps<"/materiais">) {
  return (
    <div className="mx-auto max-w-page">
      <Suspense fallback={null}>
        <Notice />
      </Suspense>
      <PageHeader
        title="Materiais"
        description="Sua biblioteca. Um material pode servir a vários concursos: editar num lugar vale para todos."
        actions={
          <Button variant="outline" asChild>
            <Link href="/materiais/comum">
              <Globe aria-hidden /> Biblioteca comum
            </Link>
          </Button>
        }
      />
      <section aria-label="Novo material" className="mb-6 grid gap-2">
        <p className="text-sm font-medium">Novo material</p>
        <NewMaterialLinks />
      </section>
      <Suspense fallback={<ListSkeleton />}>
        <Library_ searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function Library_({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const query = first(params.q).trim().slice(0, 100);
  const kindParam = first(params.tipo);
  const kind = kindParam in MATERIAL_KINDS ? (kindParam as MaterialKind) : undefined;
  const [items, shared] = await Promise.all([listMaterials({ query, kind }), listSharedWithMe({ query, kind })]);
  const filtered = Boolean(query || kind);

  return (
    <div className="grid gap-5">
      <form role="search" className="grid gap-2 sm:grid-cols-[1fr_12rem_auto]" action="/materiais">
        <label className="sr-only" htmlFor="busca">
          Buscar pelo título
        </label>
        <Input id="busca" name="q" type="search" placeholder="Buscar pelo título" defaultValue={query} />
        <label className="sr-only" htmlFor="tipo">
          Tipo
        </label>
        <NativeSelect id="tipo" name="tipo" defaultValue={kind ?? ""}>
          <option value="">Todos os tipos</option>
          {(Object.keys(MATERIAL_KINDS) as MaterialKind[]).map((value) => (
            <option key={value} value={value}>
              {MATERIAL_KINDS[value].label}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="outline">
          <Search aria-hidden /> Filtrar
        </Button>
      </form>

      {items.length === 0 ? (
        filtered ? (
          <EmptyState icon={Search} title="Nada encontrado" action={<Button variant="outline" asChild><Link href="/materiais">Limpar filtros</Link></Button>}>
            Nenhum material com esse filtro.
          </EmptyState>
        ) : (
          <EmptyState icon={Library} title="Sua biblioteca está vazia">
            Escreva um material em Markdown, envie um PDF, guarde um link ou faça uma anotação. Depois ligue cada um aos
            tópicos do edital.
          </EmptyState>
        )
      ) : (
        <>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {items.length} {items.length === 1 ? "material" : "materiais"}
          </p>
          <MaterialList items={items} timezone={user.timezone} />
        </>
      )}

      {shared.length > 0 && (
        <section aria-labelledby="compartilhados" className="grid gap-3 border-t pt-5">
          <div className="grid gap-1">
            <h2 id="compartilhados" className="flex items-center gap-2 font-sans text-lg font-semibold">
              <Share2 className="size-4.5 text-primary" aria-hidden /> Compartilhados comigo
            </h2>
            <p className="text-sm text-muted-foreground">
              Materiais de amigos: você lê a versão atual e pode fazer a sua cópia. Eles não entram nos seus concursos nem no
              cronograma.
            </p>
          </div>
          <MaterialList items={shared} timezone={user.timezone} />
        </section>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="grid gap-3 md:grid-cols-2" aria-label="Carregando">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}
