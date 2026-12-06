import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/env";

const PUBLIC_PATHS = new Set(["/", "/onboarding", "/login", "/signed-out"]);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  // Background prefetches (bottom tabs, links) never need a sign-in check; skipping it keeps taps fast.
  if (request.headers.get("next-router-prefetch") || request.headers.get("purpose") === "prefetch") {
    return NextResponse.next();
  }

  const isGuest = request.cookies.get("roshan-guest")?.value === "1";
  const hasSessionCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-"));

  // Guests and signed-out visitors: decide from cookies alone, no call to Supabase.
  if (!hasSessionCookie) {
    if (!PUBLIC_PATHS.has(pathname) && !isGuest) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/login";
      return NextResponse.redirect(redirectUrl);
    }
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });
  const { url, key, configured } = getSupabasePublicConfig();
  let user: { id: string } | null = null;
  if (configured) {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
          });
          Object.entries(headers).forEach(([k, v]) => {
            supabaseResponse.headers.set(k, v);
          });
        },
      },
    });

    // getClaims() verifies the session locally (and refreshes it when needed), which keeps page
    // navigation fast instead of calling Supabase Auth on every screen change.
    const { data } = await supabase.auth.getClaims();
    user = data?.claims?.sub ? { id: data.claims.sub } : null;
  }

  if (!PUBLIC_PATHS.has(pathname) && !user && !isGuest) {
    const hadSessionCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-"));
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = hadSessionCookie ? "/signed-out" : "/login";
    const redirectRes = NextResponse.redirect(redirectUrl);
    redirectRes.headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate");
    return redirectRes;
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?|ico)$).*)"],
};
