import { ArrowLeft, BookOpen, FileText, Gauge, House, Library, UserRound, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean };

// Top-level sections.
export const MAIN_NAV: NavItem[] = [
  { href: "/inicio", label: "Início", icon: House },
  { href: "/materiais", label: "Materiais", icon: Library },
  { href: "/conta", label: "Conta", icon: UserRound },
];

// Sections inside one concurso (spec §7). Stages 3+ add Hoje, Questões, Chat and the "Mais" items.
export function examNav(userExamId: string): NavItem[] {
  const base = `/concursos/${userExamId}`;
  return [
    { href: base, label: "Resumo", icon: Gauge, exact: true },
    { href: `${base}/materiais`, label: "Materiais", icon: BookOpen },
    { href: `${base}/edital`, label: "Edital", icon: FileText },
  ];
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
