import { z } from "zod";

// What the AI returns when reading an edital. Every value says the page it came from; what is not in the
// edital stays null (spec §4.3: nothing invented). Pure: used by the server task and the review screen.

const page = z.number().int().min(1).nullable().describe("Página do edital de onde saiu o dado; null se não achou.");
const text = (max: number, description: string) =>
  z.object({ value: z.string().max(max).nullable().describe(description), page });
const date = (description: string) =>
  z.object({
    value: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().describe(`${description} (AAAA-MM-DD)`),
    page,
  });

export const editalGeneralSchema = z.object({
  title: text(120, "Nome curto do concurso, como as pessoas falam: órgão + ano (ex.: \"PF 2025\")."),
  organization: text(160, "Órgão que abre o concurso."),
  banca: text(80, "Banca organizadora (ex.: Cebraspe, FGV)."),
  registrationEnd: date("Último dia de inscrição"),
  examDate: date("Data da prova objetiva"),
  locations: text(400, "Cidades ou locais de prova, resumidos."),
  phases: z
    .array(z.object({ name: z.string().max(160), page }))
    .max(20)
    .describe("Fases e etapas do concurso, na ordem."),
  roles: z
    .array(
      z.object({
        name: z.string().max(160).describe("Cargo; quando o cargo tem áreas ou especialidades, um item por área (\"Perito Criminal Federal – Área 1\")."),
        vacancies: z.string().max(120).nullable().describe("Vagas como o edital escreve (ex.: \"120 + cadastro reserva\")."),
        salary: z.string().max(120).nullable().describe("Remuneração inicial como o edital escreve."),
        page,
        contentPages: z
          .array(z.number().int().min(1))
          .max(60)
          .describe("Páginas com o conteúdo programático deste cargo, inclusive os conhecimentos comuns a vários cargos."),
        rulesPages: z
          .array(z.number().int().min(1))
          .max(20)
          .describe("Páginas que descrevem as provas deste cargo: quadro de provas, número de questões, pesos, mínimos, discursiva."),
      }),
    )
    .max(80),
});

export type EditalGeneral = z.infer<typeof editalGeneralSchema>;

const nullableNumber = (description: string) => z.number().nullable().describe(description);

export const editalRoleSchema = z.object({
  rules: z.object({
    blocks: z
      .array(
        z.object({
          name: z.string().max(80).describe("Bloco ou prova (ex.: \"Conhecimentos básicos\")."),
          questions: z.number().int().min(1).max(500),
          weight: z.number().min(0).max(100).describe("Pontos por questão."),
          format: z
            .enum(["multiple_choice", "true_false"])
            .describe("true_false quando os itens são julgados certo ou errado (o padrão do Cebraspe); multiple_choice quando há alternativas A a E."),
          penalty: z.number().min(0).max(10).describe("Quanto do peso de uma questão um erro desconta: 1 quando um errado anula um certo, 0 sem desconto."),
          minScore: nullableNumber("Mínimo de pontos no bloco, se houver."),
        }),
      )
      .max(30),
    minTotal: nullableNumber("Mínimo de pontos no total das objetivas, se houver."),
    durationMinutes: z.number().int().min(1).max(1440).nullable().describe("Duração da prova objetiva (com a discursiva, se for no mesmo turno), em minutos."),
    discursive: z
      .object({
        lines: z.number().int().min(1).max(200).nullable(),
        maxScore: z.number().min(0).max(1000).nullable(),
        minScore: z.number().min(0).max(1000).nullable(),
      })
      .nullable()
      .describe("Prova discursiva deste cargo; null se não houver."),
    notes: z.string().max(2000).describe("O que importa sobre a prova e não coube acima, em poucas linhas."),
    page,
  }),
  disciplines: z
    .array(
      z.object({
        name: z.string().max(160).describe("Matéria, como o edital escreve."),
        page,
        topics: z.array(z.string().max(2000)).max(400).describe("Um item por tópico do edital, na ordem, sem a numeração."),
      }),
    )
    .max(60),
});

export type EditalRole = z.infer<typeof editalRoleSchema>;

export type EditalJobState = {
  path: string;
  sha: string;
  pages: number;
  phase: "general" | "choose_role" | "role" | "done";
  general?: EditalGeneral;
  roleIndex?: number;
  role?: EditalRole;
  // Set when this file already became a concurso the person can join.
  existingExamId?: string;
  // When the step now running started (ms); a second request waits instead of spending the AI twice.
  startedAt?: number;
  // Retificação: the concurso's other cargos (roleKey), read one step each after the chosen cargo when the new PDF
  // lists them under the same name.
  wanted?: string[];
  // Their content, by roleKey.
  extra?: Record<string, EditalRole>;
  // Wanted cargos left unread because the AI quota ran out (by roleKey).
  unread?: string[];
};

export function roleKey(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export type ExtraRole = { index: number; key: string; name: string; status: "read" | "unread" | "pending" };

/**
 * The other cargos a retificação reads after the chosen one: those of the new PDF whose name matches a wanted
 * cargo of the concurso (first match per name, never the chosen cargo itself).
 */
export function extraRoles(state: EditalJobState): ExtraRole[] {
  const roles = state.general?.roles ?? [];
  if (!state.wanted?.length || roles.length === 0) return [];
  const wanted = new Set(state.wanted);
  const chosen = roles[state.roleIndex ?? -1];
  const seen = new Set(chosen ? [roleKey(chosen.name)] : []);
  const unread = new Set(state.unread ?? []);
  const result: ExtraRole[] = [];
  roles.forEach((role, index) => {
    const key = roleKey(role.name);
    if (!wanted.has(key) || seen.has(key)) return;
    seen.add(key);
    const status = state.extra?.[key] ? "read" : unread.has(key) ? "unread" : "pending";
    result.push({ index, key, name: role.name, status });
  });
  return result;
}
