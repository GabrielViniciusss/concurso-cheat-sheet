import Link from "next/link";
import { Bell } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { unreadNoticeCount } from "@/lib/notifications/queries";

type Variant = "sidebar" | "compact";

const CLASSES: Record<Variant, string> = {
  // Same look as the side menu's links (nav-links.tsx), with the count at the end.
  sidebar:
    "flex h-10 items-center gap-3 rounded-lg px-3 text-[0.95rem] font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
  compact:
    "relative inline-grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground",
};

function label(unread: number): string {
  return unread > 0 ? `Avisos: ${unread} não lido${unread === 1 ? "" : "s"}` : "Avisos";
}

// "Avisos" with the unread count: a row under the logo in the side menu (computer), a bell in the top bar (phone).
// The count is one `head` query (cached per request), streamed inside a <Suspense> of the layout.
export async function NotificationBell({ variant }: { variant: Variant }) {
  const user = await getCurrentUser();
  if (!user) return <NotificationBellFallback variant={variant} />;
  const unread = await unreadNoticeCount();
  const count = unread > 99 ? "99+" : String(unread);
  if (variant === "sidebar") {
    return (
      <Link href="/avisos" className={CLASSES.sidebar} aria-label={label(unread)}>
        <Bell className="size-4.5" aria-hidden />
        Avisos
        {unread > 0 && (
          <span aria-hidden className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs leading-none font-semibold text-primary-foreground">
            {count}
          </span>
        )}
      </Link>
    );
  }
  return (
    <Link href="/avisos" className={CLASSES.compact} aria-label={label(unread)}>
      <Bell className="size-5" aria-hidden />
      {unread > 0 && (
        <span
          aria-hidden
          className="absolute top-0.5 right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-primary px-1 text-[0.65rem] leading-none font-semibold text-primary-foreground"
        >
          {count}
        </span>
      )}
    </Link>
  );
}

/** Server component on purpose: a client fallback in the layout breaks the "instant" navigation check. */
export function NotificationBellFallback({ variant }: { variant: Variant }) {
  return (
    <Link href="/avisos" className={CLASSES[variant]} aria-label="Avisos">
      <Bell className={variant === "sidebar" ? "size-4.5" : "size-5"} aria-hidden />
      {variant === "sidebar" && "Avisos"}
    </Link>
  );
}
