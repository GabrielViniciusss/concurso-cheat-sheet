export const HOME_PATH = "/inicio";
export const SIGN_IN_PATH = "/entrar";

// Pages anyone can open. Everything else requires a session.
const PUBLIC_PATHS = ["/", "/entrar", "/cadastrar", "/recuperar-senha"];
// /api/cron/ checks its own secret (CRON_SECRET) instead of a session.
const PUBLIC_PREFIXES = ["/auth/", "/api/cron/"];

// Signed-in users skip these and land on the home screen.
const GUEST_ONLY_PATHS = ["/", "/entrar", "/cadastrar"];

export function isPublicPath(pathname: string): boolean {
  return (
    PUBLIC_PATHS.includes(pathname) ||
    PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

export function isGuestOnlyPath(pathname: string): boolean {
  return GUEST_ONLY_PATHS.includes(pathname);
}

// Only same-site relative paths, so a crafted link can't send people elsewhere.
export function safeNextPath(next: string | null | undefined, fallback = HOME_PATH): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  try {
    const parsed = new URL(next, "http://local.invalid");
    if (parsed.origin !== "http://local.invalid") return fallback;
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return fallback;
  }
}
