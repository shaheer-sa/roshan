import "server-only";
import { NextResponse } from "next/server";
import { createClient as createServerSupabase } from "./supabase/server";
import { isAdminConfigured } from "./supabase/admin";
import { getSupabasePublicConfig } from "./supabase/env";

const NO_CACHE_HEADERS = {
  "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status, headers: NO_CACHE_HEADERS });
}

export function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status, headers: NO_CACHE_HEADERS });
}

/**
 * Rejects cross-origin browser state-changing requests (CSRF safeguard).
 * Allows same-host browser requests and non-browser API clients without Origin.
 */
export function verifySameOrigin(req: Request): NextResponse | null {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const origin = req.headers.get("origin");
  const fetchSite = req.headers.get("sec-fetch-site");

  if (fetchSite && fetchSite === "cross-site") {
    return jsonError("Cross-origin request rejected.", 403);
  }

  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        return jsonError("Cross-origin request rejected.", 403);
      }
    } catch {
      return jsonError("Invalid Origin header.", 403);
    }
  } else {
    const referer = req.headers.get("referer");
    if (referer && host) {
      try {
        const refHost = new URL(referer).host;
        if (refHost !== host) {
          return jsonError("Cross-origin request rejected.", 403);
        }
      } catch {
        return jsonError("Invalid Referer header.", 403);
      }
    }
  }

  return null;
}

export function ensureConfigured(requireAdmin = false): NextResponse | null {
  const { configured } = getSupabasePublicConfig();
  if (!configured || (requireAdmin && !isAdminConfigured())) {
    return jsonError("Backend database credentials are not configured.", 503);
  }
  return null;
}

/** The few user fields the API routes need. */
export type AuthUser = { id: string; email?: string; user_metadata: Record<string, unknown> };

/**
 * Verifies the signed-in user. getClaims() checks the session JWT locally when the project uses
 * asymmetric signing keys (no round trip to Supabase Auth on every request) and falls back to the
 * Auth server otherwise, so every API call answers faster.
 */
export async function requireAuthUser(): Promise<
  { user: AuthUser; supabase: Awaited<ReturnType<typeof createServerSupabase>>; errorResponse: null } |
  { user: null; supabase: null; errorResponse: NextResponse }
> {
  const cfgErr = ensureConfigured(false);
  if (cfgErr) return { user: null, supabase: null, errorResponse: cfgErr };

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (error || !claims?.sub) {
    return {
      user: null,
      supabase: null,
      errorResponse: jsonError("Authentication required. Please log in.", 401),
    };
  }

  return {
    user: { id: claims.sub, email: claims.email, user_metadata: (claims.user_metadata ?? {}) as Record<string, unknown> },
    supabase,
    errorResponse: null,
  };
}

export async function parseJsonBody(req: Request): Promise<{ data: unknown; errorResponse: null } | { data: null; errorResponse: NextResponse }> {
  try {
    const data = await req.json();
    return { data, errorResponse: null };
  } catch {
    return { data: null, errorResponse: jsonError("Invalid JSON request body.", 400) };
  }
}
