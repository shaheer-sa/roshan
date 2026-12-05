import { ensureConfigured, jsonError, jsonOk, parseJsonBody, verifySameOrigin } from "@/lib/api-helpers";
import { createClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const cfgErr = ensureConfigured(false);
  if (cfgErr) return cfgErr;

  const bodyRes = await parseJsonBody(req);
  if (bodyRes.errorResponse) return bodyRes.errorResponse;

  const parsed = loginSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid email or password.", 400);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return jsonError("Wrong email or password.", 401);
  }

  const res = jsonOk({
    user: { id: data.user.id, email: data.user.email },
  });
  res.cookies.delete("roshan-guest");
  return res;
}
