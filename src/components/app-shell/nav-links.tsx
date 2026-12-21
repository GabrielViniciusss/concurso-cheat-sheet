"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { BACK_TO_HOME, MAIN_NAV, examBottomNav, examIdFromPath, examMore, examNav, isActive, isInMore, type NavItem } from "./nav-items";

function SidebarLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(pathname, item);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-10 items-center gap-3 rounded-lg px-3 text-[0.95rem] font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        active && "bg-sidebar-accent text-sidebar-accent-foreground",
      )}
    >
      <Icon className="size-4.5" aria-hidden />
      {item.label}
    </Link>
  );
}

export function SidebarNav() {
  return <SidebarNavFor pathname={usePathname()} />;
}

export function BottomNav() {
  return <BottomNavFor pathname={usePathname()} />;
}

function SidebarNavFor({ pathname }: { pathname: string }) {
  const examId = examIdFromPath(pathname);
  return (
    <nav aria-label="Principal" className="grid gap-5">
      {examId && (
        <div className="grid gap-1">
          <p className="px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Este concurso</p>
          {examNav(examId).map((item) => (
            <SidebarLink key={item.href} item={item} pathname={pathname} />
          ))}
        </div>
      )}
      <div className="grid gap-1">
        {examId && <p className="px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Geral</p>}
        {MAIN_NAV.map((item) => (
          <SidebarLink key={item.href} item={item} pathname={pathname} />
        ))}
      </div>
    </nav>
  );
}

function BottomNavFor({ pathname }: { pathname: string }) {
  const examId = examIdFromPath(pathname);
  const items = examId ? [...examBottomNav(examId), BACK_TO_HOME] : MAIN_NAV;
  const more = examId ? examMore(examId) : null;
  return (
    <nav
      aria-label={examId ? "Concurso" : "Principal"}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="mx-auto flex h-(--bottom-nav-height) max-w-md items-stretch justify-around">
        {items.map((item) => {
          const active = item === more ? isInMore(pathname, examId!) : item !== BACK_TO_HOME && isActive(pathname, item);
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground transition-colors",
                  active && "text-primary",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
