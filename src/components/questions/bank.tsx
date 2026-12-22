import Link from "next/link";
import { ChevronLeft, ChevronRight, FileUp, ListChecks, Search, SearchX, X } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { BankActions } from "./bank-actions";
import { FilterPanel } from "./filter-panel";
import { QuestionCard } from "./question-card";
import {
  DIFFICULTY_LABELS,
  FILTER_KEYS,
  FORMAT_LABELS,
  ORIGIN_LABELS,
  SITUATION_LABELS,
  filterName,
  filterToParams,
  hasFilters,
  parseFilter,
  type BankFilter,
} from "@/lib/questions/model";
import { bookletUrls, listBancas, listSavedFilters, listSubjects, listTopics, searchBank, PAGE_SIZE } from "@/lib/questions/queries";

type Params = Record<string, string | string[] | undefined>;

export type BankScope = {
  /** Base path of the page (the filter form submits to it). */
  path: string;
  userExamId?: string;
  subjects?: string[];
  banca?: { id: string; name: string } | null;
};

function SelectFilter({ name, label, value, children }: { name: string; label: string; value?: string | number; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={`f-${name}`}>{label}</Label>
      <NativeSelect id={`f-${name}`} name={name} defaultValue={value === undefined ? "" : String(value)}>
        {children}
      </NativeSelect>
    </div>
  );
}

async function FilterForm({ filter, scope, keep }: { filter: BankFilter; scope: BankScope; keep: Record<string, string> }) {
  const [bancas, allSubjects, topics] = await Promise.all([
    listBancas(),
    listSubjects(),
    filter.subject ? listTopics(filter.subject) : Promise.resolve([]),
  ]);
  const subjects = scope.subjects ? allSubjects.filter((s) => scope.subjects!.includes(s.id)) : allSubjects;
  const count = Object.keys(filter).length;

  return (
    <form role="search" action={scope.path} className="grid gap-4">
      {Object.entries(keep).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="grid gap-1.5">
        <Label htmlFor="f-busca">Buscar no enunciado</Label>
        <Input id="f-busca" name={FILTER_KEYS.q} type="search" defaultValue={filter.q} placeholder="Ex.: licitação dispensa" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <SelectFilter name={FILTER_KEYS.subject} label="Matéria" value={filter.subject}>
          <option value="">{scope.subjects ? "Todas do edital" : "Todas"}</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </SelectFilter>
        {filter.subject && topics.length > 0 && (
          <SelectFilter name={FILTER_KEYS.topic} label="Assunto" value={filter.topic}>
            <option value="">Todos</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </SelectFilter>
        )}
        <SelectFilter name={FILTER_KEYS.situation} label="Situação" value={filter.situation}>
          <option value="">Todas</option>
          {Object.entries(SITUATION_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectFilter>
        <SelectFilter name={FILTER_KEYS.banca} label="Banca" value={filter.banca}>
          <option value="">{scope.banca ? `${scope.banca.name} (do concurso)` : "Todas"}</option>
          {bancas.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </SelectFilter>
        <div className="grid gap-1.5">
          <Label htmlFor="f-ano">Ano</Label>
          <Input id="f-ano" name={FILTER_KEYS.year} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} defaultValue={filter.year} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="f-orgao">Órgão</Label>
          <Input id="f-orgao" name={FILTER_KEYS.organization} defaultValue={filter.organization} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="f-cargo">Cargo</Label>
          <Input id="f-cargo" name={FILTER_KEYS.role} defaultValue={filter.role} />
        </div>
        <SelectFilter name={FILTER_KEYS.format} label="Formato" value={filter.format}>
          <option value="">Todos</option>
          {Object.entries(FORMAT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectFilter>
        <SelectFilter name={FILTER_KEYS.difficulty} label="Dificuldade" value={filter.difficulty}>
          <option value="">Todas</option>
          {Object.entries(DIFFICULTY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectFilter>
        <SelectFilter name={FILTER_KEYS.origin} label="Origem" value={filter.origin}>
          <option value="">Todas</option>
          {Object.entries(ORIGIN_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectFilter>
      </div>
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" name={FILTER_KEYS.all} value="1" defaultChecked={filter.all} className="size-4 accent-primary" />
        Mostrar anuladas e desatualizadas
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">
          <Search aria-hidden /> Filtrar
        </Button>
        {count > 0 && (
          <Button variant="ghost" asChild>
            <Link href={scope.path}>
              <X aria-hidden /> Limpar
            </Link>
          </Button>
        )}
      </div>
    </form>
  );
}

function pageHref(path: string, filter: BankFilter, page: number, keep: Record<string, string>) {
  const params = filterToParams(filter);
  for (const [k, v] of Object.entries(keep)) params.set(k, v);
  if (page > 1) params.set("pagina", String(page));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export async function Bank({ params, scope }: { params: Params; scope: BankScope }) {
  const filter = parseFilter(params);
  const page = Math.max(1, Math.min(500, Number(Array.isArray(params.pagina) ? params.pagina[0] : params.pagina) || 1));
  const anyBanca = params["todas-bancas"] === "1";
  const keep: Record<string, string> = anyBanca ? { "todas-bancas": "1" } : {};
  const searchScope = { subjects: scope.subjects, banca: anyBanca ? undefined : scope.banca?.id };

  const [{ total, questions }, saved, subjects, bancas] = await Promise.all([
    searchBank(filter, searchScope, page),
    listSavedFilters(scope.userExamId ?? null),
    listSubjects(),
    listBancas(),
  ]);
  const urls = await bookletUrls(questions);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = hasFilters(filter);
  const suggestedName = filterName(filter, {
    subject: subjects.find((s) => s.id === filter.subject)?.name,
    banca: bancas.find((b) => b.id === filter.banca)?.name ?? (anyBanca ? undefined : scope.banca?.name),
  });
  const query = filterToParams(filter).toString();

  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
      <aside className="lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto lg:overscroll-contain lg:pb-1">
        <FilterPanel label={`Filtros${filtered ? ` (${Object.keys(filter).length})` : ""}`}>
          <FilterForm filter={filter} scope={scope} keep={keep} />
        </FilterPanel>
      </aside>

      <section aria-labelledby="bank-results" className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="bank-results" className="text-lg font-semibold" aria-live="polite">
            {total === 1 ? "1 questão" : `${total.toLocaleString("pt-BR")} questões`}
          </h2>
          {scope.banca && (
            <Link
              className="inline-flex min-h-10 items-center text-sm text-primary hover:underline"
              href={pageHref(scope.path, filter, 1, anyBanca ? {} : { "todas-bancas": "1" })}
            >
              {anyBanca ? `Só da ${scope.banca.name}` : "Ver de todas as bancas"}
            </Link>
          )}
          {filter.banca && (
            <Link className="inline-flex min-h-10 items-center text-sm text-primary hover:underline" href={`/questoes/bancas/${filter.banca}`}>
              Perfil da banca {bancas.find((b) => b.id === filter.banca)?.name ?? ""}
            </Link>
          )}
        </div>

        {(total > 0 || saved.length > 0) && (
          <BankActions
            filter={query}
            suggestedName={suggestedName}
            total={total}
            userExamId={scope.userExamId}
            scopeSubjects={scope.subjects}
            scopeBanca={anyBanca ? undefined : scope.banca?.id}
            saved={saved.map((s) => ({
              id: s.id,
              name: s.name,
              href: pageHref(scope.path, parseFilter(Object.fromEntries(filterToParams(s.filter as BankFilter))), 1, {}),
            }))}
            canSave={filtered}
          />
        )}

        {questions.length === 0 ? (
          filtered || page > 1 ? (
            <EmptyState
              icon={SearchX}
              title="Nenhuma questão com esses filtros"
              action={
                <Button variant="outline" asChild>
                  <Link href={scope.path}>Limpar filtros</Link>
                </Button>
              }
            >
              Tente tirar um filtro ou buscar por outra palavra.
            </EmptyState>
          ) : (
            <EmptyState
              icon={ListChecks}
              title={scope.userExamId ? "Ainda não há questões das matérias deste edital" : "O banco ainda está vazio"}
              action={
                <Button asChild>
                  <Link href="/questoes/provas/nova">
                    <FileUp aria-hidden /> Enviar uma prova
                  </Link>
                </Button>
              }
            >
              As questões vêm de provas anteriores. Envie o caderno e o gabarito de uma prova: o texto é extraído do PDF
              e, depois da conferência, as questões entram no banco para todo mundo.
            </EmptyState>
          )
        ) : (
          <ol className="grid gap-4">
            {questions.map((question) => (
              <li key={question.id}>
                <QuestionCard question={question} bookletUrl={question.exam ? urls[question.exam.bookletPath] : null} />
              </li>
            ))}
          </ol>
        )}

        {pages > 1 && (
          <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
            {page > 1 ? (
              <Button variant="outline" asChild>
                <Link href={pageHref(scope.path, filter, page - 1, keep)}>
                  <ChevronLeft aria-hidden /> Anterior
                </Link>
              </Button>
            ) : (
              <span />
            )}
            <span className="text-sm text-muted-foreground">
              Página {page} de {pages}
            </span>
            {page < pages ? (
              <Button variant="outline" asChild>
                <Link href={pageHref(scope.path, filter, page + 1, keep)}>
                  Próxima <ChevronRight aria-hidden />
                </Link>
              </Button>
            ) : (
              <span />
            )}
          </nav>
        )}
      </section>
    </div>
  );
}
