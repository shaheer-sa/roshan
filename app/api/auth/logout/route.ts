import { jsonOk, verifySameOrigin } from "@/lib/api-helpers";
import { getSupabasePublicConfig } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  if (getSupabasePublicConfig().configured) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // Clear local guest/auth cookies regardless
    }
  }

  const res = jsonOk({ ok: true });
  res.cookies.delete("roshan-guest");
  return res;
}
