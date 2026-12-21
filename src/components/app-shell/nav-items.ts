import { House, UserRound, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

// Top-level sections. Each concurso gets its own navigation later.
export const MAIN_NAV: NavItem[] = [
  { href: "/inicio", label: "Início", icon: House },
  { href: "/conta", label: "Conta", icon: UserRound },
];

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
