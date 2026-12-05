import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicConfig } from "./env";

let cachedClient: ReturnType<typeof createBrowserClient> | null = null;

export function createClient() {
  const { url, key, configured } = getSupabasePublicConfig();
  if (!configured) {
    throw new Error("Supabase public environment variables are not configured.");
  }
  if (!cachedClient) {
    cachedClient = createBrowserClient(url, key);
  }
  return cachedClient;
}
