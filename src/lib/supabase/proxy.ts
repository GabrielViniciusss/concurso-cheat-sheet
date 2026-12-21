import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabasePublicEnv } from "@/lib/env";
import { HOME_PATH, SIGN_IN_PATH, isGuestOnlyPath, isPublicPath } from "@/lib/auth/routes";

// Refreshes the auth cookies on every request and does the optimistic
// redirects. Pages still check the session themselves before reading data.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  let cacheHeaders: Record<string, string> = {};
  const { url, publishableKey } = supabasePublicEnv();

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        cacheHeaders = { ...cacheHeaders, ...headers };
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  const redirectTo = (path: string) => {
    const target = request.nextUrl.clone();
    const [pathOnly, query] = path.split("?");
    target.pathname = pathOnly;
    target.search = query ? `?${query}` : "";
    const redirect = NextResponse.redirect(target);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    Object.entries(cacheHeaders).forEach(([key, value]) => redirect.headers.set(key, value));
    return redirect;
  };

  if (!signedIn && !isPublicPath(pathname)) {
    return redirectTo(`${SIGN_IN_PATH}?next=${encodeURIComponent(pathname + search)}`);
  }
  if (signedIn && isGuestOnlyPath(pathname)) {
    return redirectTo(HOME_PATH);
  }
  return response;
}
