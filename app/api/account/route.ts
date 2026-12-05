import { ensureConfigured, jsonError, jsonOk, parseJsonBody, requireAuthUser, verifySameOrigin } from "@/lib/api-helpers";
import { createAdminClient } from "@/lib/supabase/admin";
import { accountDeleteSchema } from "@/lib/validation";

export async function DELETE(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const auth = await requireAuthUser();
  if (auth.errorResponse) return auth.errorResponse;
  const { user, supabase } = auth;

  const cfgErr = ensureConfigured(true);
  if (cfgErr) return cfgErr;

  const bodyRes = await parseJsonBody(req);
  if (bodyRes.errorResponse) return bodyRes.errorResponse;

  const parsed = accountDeleteSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Confirmation and password are required.", 400);
  }

  if (!user.email) {
    return jsonError("Cannot verify account email.", 400);
  }

  // Require recent credential verification before destructive deletion
  const { error: reauthErr } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.password,
  });
  if (reauthErr) {
    return jsonError("Incorrect password. Account was not deleted.", 403);
  }

  const admin = createAdminClient();
  const { error: delErr } = await admin.auth.admin.deleteUser(user.id, false);
  if (delErr) {
    return jsonError("Could not delete account.", 500);
  }

  await supabase.auth.signOut().catch(() => {});

  const res = jsonOk({ ok: true });
  res.cookies.delete("roshan-guest");
  return res;
}
