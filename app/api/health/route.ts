import { jsonOk } from "@/lib/api-helpers";
import { isAdminConfigured } from "@/lib/supabase/admin";
import { getSupabasePublicConfig } from "@/lib/supabase/env";

export async function GET() {
  const { configured } = getSupabasePublicConfig();
  return jsonOk({
    ok: true,
    supabasePublicConfigured: configured,
    supabaseAdminConfigured: isAdminConfigured(),
  });
}
