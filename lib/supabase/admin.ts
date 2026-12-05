import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "./env";

function getServerSecretKey(): string {
  return (
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    ""
  );
}

/**
 * Privileged server-only Supabase client (bypasses RLS).
 * Supports both modern sb_secret_... (SUPABASE_SECRET_KEY) and legacy service_role JWTs (SUPABASE_SERVICE_ROLE_KEY).
 * MUST ONLY be used after authenticating the caller via createClient().auth.getUser()
 * and MUST always scope operations explicitly by the verified user.id.
 */
export function createAdminClient() {
  const { url } = getSupabasePublicConfig();
  const secretKey = getServerSecretKey();

  if (!url || !secretKey) {
    throw new Error("Supabase server credentials are not configured.");
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function isAdminConfigured(): boolean {
  const { url } = getSupabasePublicConfig();
  return Boolean(url && getServerSecretKey());
}
