import { BookOpen, CalendarDays, ChartNoAxesColumn, MessagesSquare, CalendarRange, Ellipsis, FileText, Info, House, Library, ListChecks, MessageCircle, PenLine, Radar, Sparkles, Timer, UserRound, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean };

// Top-level sections.
export const MAIN_NAV: NavItem[] = [
  { href: "/inicio", label: "Início", icon: House },
  { href: "/radar", label: "Radar", icon: Radar },
  { href: "/materiais", label: "Materiais", icon: Library },
  { href: "/questoes", label: "Questões", icon: ListChecks },
  { href: "/conta", label: "Conta", icon: UserRound },
];

// Sections inside one concurso (spec §7). The first four go in the phone's bottom bar, with "Mais".
export function examNav(userExamId: string): NavItem[] {
  const base = `/concursos/${userExamId}`;
  return [
    { href: base, label: "Hoje", icon: CalendarDays, exact: true },
    { href: `${base}/materiais`, label: "Materiais", icon: BookOpen },
    { href: `${base}/questoes`, label: "Questões", icon: ListChecks },
    { href: `${base}/chat`, label: "Chat", icon: MessageCircle },
    { href: `${base}/preparar`, label: "Preparar com IA", icon: Sparkles },
    { href: `${base}/cronograma`, label: "Cronograma", icon: CalendarRange },
    { href: `${base}/simulados`, label: "Simulados", icon: Timer },
    { href: `${base}/desempenho`, label: "Desempenho", icon: ChartNoAxesColumn },
    { href: `${base}/discursiva`, label: "Discursiva", icon: PenLine },
    { href: `${base}/forum`, label: "Fórum", icon: MessagesSquare },
    { href: `${base}/edital`, label: "Edital", icon: FileText },
    { href: `${base}/sobre`, label: "Sobre o concurso", icon: Info },
  ];
}

// The phone's bottom bar holds at most 5; the rest of examNav lives in "Mais".
export function examBottomNav(userExamId: string): NavItem[] {
  const [today, materials, questions, chat] = examNav(userExamId);
  return [today, materials, questions, chat, examMore(userExamId)];
}

export function examMore(userExamId: string): NavItem {
  return { href: `/concursos/${userExamId}/mais`, label: "Mais", icon: Ellipsis };
}

// Pages reached from "Mais" keep it highlighted in the bottom bar.
export function isInMore(pathname: string, userExamId: string): boolean {
  const base = `/concursos/${userExamId}`;
  return ["/mais", "/preparar", "/cronograma", "/simulados", "/desempenho", "/discursiva", "/forum", "/edital", "/sobre", "/editar"].some((path) => pathname === base + path || pathname.startsWith(`${base}${path}/`));
}


const EXAM_PATH = /^\/concursos\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i;

export function examIdFromPath(pathname: string): string | null {
  return EXAM_PATH.exec(pathname)?.[1] ?? null;
}

export function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
