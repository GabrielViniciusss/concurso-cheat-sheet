import Link from "next/link";
import { MAIN_NAV } from "./nav-items";

// Server-rendered stand-ins shown while the client navigation resolves the current path
// (dynamic routes stream it). Same links, none marked active.
export function SidebarNavFallback() {
  return (
    <nav aria-label="Principal" className="grid gap-1">
      {MAIN_NAV.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className="flex h-10 items-center gap-3 rounded-lg px-3 text-[0.95rem] font-medium text-sidebar-foreground/80">
          <Icon className="size-4.5" aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function BottomNavFallback() {
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="mx-auto flex h-(--bottom-nav-height) max-w-md items-stretch justify-around">
        {MAIN_NAV.map(({ href, label, icon: Icon }) => (
          <li key={href} className="flex-1">
            <Link href={href} className="flex h-full flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground">
              <Icon className="size-5" aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
