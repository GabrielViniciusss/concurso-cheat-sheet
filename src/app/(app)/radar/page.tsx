import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, Inbox, Radar, Search, SearchX, X } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { FilterPanel } from "@/components/questions/filter-panel";
import { RadarCard } from "@/components/radar/radar-card";
import { SaveFilterForm } from "@/components/radar/save-filter-form";
import { SavedFilters } from "@/components/radar/saved-filters";
import { WebSearch } from "@/components/radar/web-search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { webSearchAvailable } from "@/lib/ai";
import { requireUser, type CurrentUser } from "@/lib/auth/session";
import { formatDateTime, todayIn } from "@/lib/dates";
import {
  EDUCATION_LABELS,
  RADAR_KEYS,
  RADAR_PAGE_SIZE,
  REGION_LABELS,
  describeRadarFilter,
  parseRadarFilter,
  radarFilterToParams,
  radarHref,
  type RadarFilter,
} from "@/lib/radar/filter";
import {
  listRadar,
  listRadarSources,
  listSavedRadarFilters,
  pendingCatalogRequestCount,
  type RadarSourceState,
  type SavedRadarFilter,
} from "@/lib/radar/queries";
import { enabledSourceIds } from "@/lib/radar/sync";
import { UFS } from "@/lib/radar/text";
import { deleteRadarFilter, saveRadarFilter, searchWeb, setRadarFilterNotify } from "./actions";

export const metadata: Metadata = { title: "Radar de concursos" };
// "Procurar na web" calls the AI (budget 50 s).
export const maxDuration = 60;

export default function RadarPage({ searchParams }: PageProps<"/radar">) {
  return (
    <div className="mx-auto max-w-page">
      <PageHeader
        title="Radar de concursos"
        description="Concursos com inscrições abertas, de fontes oficiais e do catálogo do site. Filtre, veja o prazo e diga “vou fazer esse”."
      />
      <Suspense fallback={<RadarSkeleton />}>
        <RadarContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function RadarContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const filter = parseRadarFilter(params);
  const rawPage = Array.isArray(params.pagina) ? params.pagina[0] : params.pagina;
  const page = Math.max(1, Math.min(200, Number(rawPage) || 1));
  const today = todayIn(user.timezone);
  const enabled = enabledSourceIds();
  const [{ items, total, capped }, sources, pending, saved] = await Promise.all([
    listRadar(filter, page, today),
    listRadarSources(),
    user.isAdmin ? pendingCatalogRequestCount() : Promise.resolve(0),
    listSavedRadarFilters(),
  ]);
  const pages = Math.max(1, Math.ceil(total / RADAR_PAGE_SIZE));
  const filtered = Object.keys(filter).length > 0;

  return (
    <div className="grid gap-6">
      {user.isAdmin && (
        <p className="text-sm">
          <Link href="/radar/pedidos" className="inline-flex min-h-10 items-center gap-2 text-primary hover:underline">
            <Inbox className="size-4" aria-hidden />
            Pedidos para o catálogo{pending > 0 ? ` (${pending} aguardando)` : ""}
          </Link>
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
        <aside className="grid gap-4">
          <FilterPanel label={`Filtros${filtered ? ` (${Object.keys(filter).length})` : ""}`}>
            <FilterForm filter={filter} />
          </FilterPanel>
          <SavedFiltersSection filter={filter} saved={saved} />
        </aside>

        <section aria-labelledby="radar-results" className="grid gap-4">
          <h2 id="radar-results" className="text-lg font-semibold" aria-live="polite">
            {total === 1 ? "1 concurso" : `${total.toLocaleString("pt-BR")} concursos`}
            {!filter.all && <span className="font-normal text-muted-foreground"> com inscrições abertas</span>}
          </h2>
          {capped && (
            <p className="text-sm text-muted-foreground">A busca por texto olhou os primeiros 3.000 concursos; use mais filtros para afinar.</p>
          )}

          {items.length === 0 ? (
            filtered || page > 1 ? (
              <EmptyState
                icon={SearchX}
                title="Nenhum concurso com esses filtros"
                action={
                  <Button variant="outline" asChild>
                    <Link href="/radar">Limpar filtros</Link>
                  </Button>
                }
              >
                Tente tirar um filtro, buscar por outra palavra ou incluir os encerrados.
              </EmptyState>
            ) : (
              <EmptyState
                icon={Radar}
                title="O Radar ainda está vazio"
                action={
                  <Button asChild>
                    <Link href="/concursos/novo">Cadastrar um concurso</Link>
                  </Button>
                }
              >
                <p>
                  O Radar junta concursos do catálogo do site, que cresce quando alguém cadastra um concurso e sugere que
                  ele entre no catálogo{enabled.includes("dou") ? ", e os editais do Diário Oficial da União, lidos todo dia" : ""}.
                  {!enabled.includes("dou") && " Os editais do Diário Oficial da União aparecem aqui assim que essa fonte for configurada."}
                </p>
              </EmptyState>
            )
          ) : (
            <ol className="grid gap-4">
              {items.map((item) => (
                <li key={item.id}>
                  <RadarCard item={item} today={today} />
                </li>
              ))}
            </ol>
          )}

          {pages > 1 && (
            <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
              {page > 1 ? (
                <Button variant="outline" asChild>
                  <Link href={radarHref(filter, page - 1)}>
                    <ChevronLeft aria-hidden /> Anterior
                  </Link>
                </Button>
              ) : (
                <span />
              )}
              <span className="text-sm text-muted-foreground">
                Página {Math.min(page, pages)} de {pages}
              </span>
              {page < pages ? (
                <Button variant="outline" asChild>
                  <Link href={radarHref(filter, page + 1)}>
                    Próxima <ChevronRight aria-hidden />
                  </Link>
                </Button>
              ) : (
                <span />
              )}
            </nav>
          )}

          {webSearchAvailable() && <WebSearch action={searchWeb} />}

          <Sources sources={sources.filter((source) => enabled.includes(source.source))} user={user} />
        </section>
      </div>
    </div>
  );
}

function SelectFilter({ name, label, value, children }: { name: string; label: string; value?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={`r-${name}`}>{label}</Label>
      <NativeSelect id={`r-${name}`} name={name} defaultValue={value ?? ""}>
        {children}
      </NativeSelect>
    </div>
  );
}

function FilterForm({ filter }: { filter: RadarFilter }) {
  return (
    <form role="search" action="/radar" className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="r-busca">Buscar</Label>
        <Input id="r-busca" name={RADAR_KEYS.q} type="search" defaultValue={filter.q} placeholder="Órgão, título ou cargo" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <div className="grid gap-1.5">
          <Label htmlFor="r-cargo">Cargo ou área</Label>
          <Input id="r-cargo" name={RADAR_KEYS.role} defaultValue={filter.role} placeholder="Ex.: analista, professor" />
        </div>
        <SelectFilter name={RADAR_KEYS.all} label="Inscrições" value={filter.all ? "todas" : ""}>
          <option value="">Só abertas</option>
          <option value="todas">Abertas e encerradas</option>
        </SelectFilter>
        <SelectFilter name={RADAR_KEYS.uf} label="UF" value={filter.uf}>
          <option value="">Todas</option>
          {UFS.map((uf) => (
            <option key={uf} value={uf}>
              {uf}
            </option>
          ))}
        </SelectFilter>
        <SelectFilter name={RADAR_KEYS.region} label="Região" value={filter.region}>
          <option value="">Todas</option>
          {Object.entries(REGION_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectFilter>
        <SelectFilter name={RADAR_KEYS.education} label="Escolaridade" value={filter.education}>
          <option value="">Todas</option>
          {Object.entries(EDUCATION_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectFilter>
        <div className="grid gap-1.5">
          <Label htmlFor="r-salario">Salário mínimo (R$)</Label>
          <Input
            id="r-salario"
            name={RADAR_KEYS.minSalary}
            inputMode="numeric"
            pattern="[0-9.]*"
            maxLength={9}
            defaultValue={filter.minSalary ? String(filter.minSalary) : ""}
            placeholder="Ex.: 5000"
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Concursos nacionais aparecem em qualquer UF ou região. A escolaridade inclui os que não a informam.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">
          <Search aria-hidden /> Filtrar
        </Button>
        {Object.keys(filter).length > 0 && (
          <Button variant="ghost" asChild>
            <Link href="/radar">
              <X aria-hidden /> Limpar
            </Link>
          </Button>
        )}
      </div>
    </form>
  );
}

function SavedFiltersSection({ filter, saved }: { filter: RadarFilter; saved: SavedRadarFilter[] }) {
  const filtered = Object.keys(filter).length > 0;
  const params = radarFilterToParams(filter).toString();
  const alreadySaved = saved.some((item) => item.href === radarHref(filter));
  if (!filtered && saved.length === 0) {
    return (
      <p className="px-1 text-sm text-muted-foreground">
        Filtre e salve o filtro para voltar a ele num toque e receber um aviso quando aparecer concurso novo.
      </p>
    );
  }
  return (
    <section aria-labelledby="saved-filters" className="grid gap-3 rounded-xl border bg-card p-4">
      <h2 id="saved-filters" className="font-medium">
        Filtros salvos
      </h2>
      <SavedFilters filters={saved} currentHref={radarHref(filter)} setNotify={setRadarFilterNotify} remove={deleteRadarFilter} />
      {saved.length === 0 && <p className="text-sm text-muted-foreground">Nenhum ainda. Salve o filtro atual para voltar a ele depois.</p>}
      {filtered && !alreadySaved && <SaveFilterForm key={params} action={saveRadarFilter} filterParams={params} suggestedName={describeRadarFilter(filter)} />}
      {saved.some((item) => item.notify) && (
        <p className="text-xs text-muted-foreground">
          O sino ligado manda um aviso por dia quando surge concurso novo no filtro. Veja em{" "}
          <Link href="/avisos" className="text-primary underline underline-offset-2">
            Avisos
          </Link>
          .
        </p>
      )}
    </section>
  );
}

function Sources({ sources, user }: { sources: RadarSourceState[]; user: CurrentUser }) {
  if (sources.length === 0) return null;
  return (
    <footer className="grid gap-2 border-t pt-4 text-sm text-muted-foreground" aria-label="Fontes do Radar">
      <p className="font-medium text-foreground">Fontes</p>
      <ul className="grid gap-1">
        {sources.map((source) => (
          <li key={source.source}>
            {source.url ? (
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                {source.label}
              </a>
            ) : (
              <span className="text-foreground">{source.label}</span>
            )}
            {" · "}
            {source.lastOkAt ? `atualizado em ${formatDateTime(source.lastOkAt, user.timezone)}` : "ainda não sincronizado"}
            {user.isAdmin && source.lastError && (
              <span className="block text-xs text-destructive">
                Última tentativa {source.lastRunAt ? `em ${formatDateTime(source.lastRunAt, user.timezone)}` : ""} falhou: {source.lastError}
              </span>
            )}
          </li>
        ))}
      </ul>
    </footer>
  );
}

function RadarSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]" aria-label="Carregando">
      <Skeleton className="h-12 rounded-xl lg:h-[32rem]" />
      <div className="grid gap-4">
        <Skeleton className="h-7 w-48" />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-56 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
