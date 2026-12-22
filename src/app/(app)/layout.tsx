import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { BottomNav, SidebarNav } from "@/components/app-shell/nav-links";
import { BottomNavFallback, SidebarNavFallback } from "@/components/app-shell/nav-static";
import { NotificationBell, NotificationBellFallback } from "@/components/app-shell/notification-bell";
import { UserMenu } from "@/components/app-shell/user-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { HOME_PATH } from "@/lib/auth/routes";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Pular para o conteúdo
      </a>

      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r bg-sidebar px-3 py-4 md:flex">
        <div className="grid gap-4">
          <Logo href={HOME_PATH} className="px-2 text-base" />
          <Suspense fallback={<NotificationBellFallback variant="sidebar" />}>
            <NotificationBell variant="sidebar" />
          </Suspense>
        </div>
        <Suspense fallback={<SidebarNavFallback />}>
          <SidebarNav />
        </Suspense>
        <div className="mt-auto flex items-center gap-1 border-t pt-3">
          <div className="min-w-0 flex-1">
            <Suspense fallback={<Skeleton className="h-12 w-full" />}>
              <UserMenu variant="sidebar" />
            </Suspense>
          </div>
          <ThemeToggle />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/95 px-4 backdrop-blur md:hidden">
          <Logo href={HOME_PATH} className="text-base" />
          <div className="flex items-center gap-1">
            <Suspense fallback={<NotificationBellFallback variant="compact" />}>
              <NotificationBell variant="compact" />
            </Suspense>
            <ThemeToggle />
            <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
              <UserMenu variant="compact" />
            </Suspense>
          </div>
        </header>

        <main
          id="conteudo"
          className="flex-1 px-4 pb-[calc(var(--bottom-nav-height)+2rem)] pt-6 sm:px-6 md:px-10 md:pb-12 md:pt-10"
        >
          {children}
        </main>
      </div>

      <Suspense fallback={<BottomNavFallback />}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
