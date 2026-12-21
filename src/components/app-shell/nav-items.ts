import { ArrowLeft, BookOpen, CalendarDays, CalendarRange, Ellipsis, FileText, Info, House, Library, UserRound, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean };

// Top-level sections.
export const MAIN_NAV: NavItem[] = [
  { href: "/inicio", label: "Início", icon: House },
  { href: "/materiais", label: "Materiais", icon: Library },
  { href: "/conta", label: "Conta", icon: UserRound },
];

// Sections inside one concurso (spec §7). Stage 4 adds Questões and stage 5 Chat, which then take
// the place of Cronograma and Início in the bottom bar (Cronograma moves into "Mais").
export function examNav(userExamId: string): NavItem[] {
  const base = `/concursos/${userExamId}`;
  return [
    { href: base, label: "Hoje", icon: CalendarDays, exact: true },
    { href: `${base}/cronograma`, label: "Cronograma", icon: CalendarRange },
    { href: `${base}/materiais`, label: "Materiais", icon: BookOpen },
    { href: `${base}/edital`, label: "Edital", icon: FileText },
    { href: `${base}/sobre`, label: "Sobre o concurso", icon: Info },
  ];
}

// The phone's bottom bar holds at most 5; the rest of examNav lives in "Mais".
export function examBottomNav(userExamId: string): NavItem[] {
  const [today, schedule, materials] = examNav(userExamId);
  return [today, schedule, materials, examMore(userExamId)];
}

export function examMore(userExamId: string): NavItem {
  return { href: `/concursos/${userExamId}/mais`, label: "Mais", icon: Ellipsis };
}

// Pages reached from "Mais" keep it highlighted in the bottom bar.
export function isInMore(pathname: string, userExamId: string): boolean {
  const base = `/concursos/${userExamId}`;
  return ["/mais", "/edital", "/sobre", "/editar"].some((path) => pathname === base + path || pathname.startsWith(`${base}${path}/`));
}

export const BACK_TO_HOME: NavItem = { href: "/inicio", label: "Início", icon: ArrowLeft, exact: true };

const EXAM_PATH = /^\/concursos\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i;

export function examIdFromPath(pathname: string): string | null {
  return EXAM_PATH.exec(pathname)?.[1] ?? null;
}

export function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
