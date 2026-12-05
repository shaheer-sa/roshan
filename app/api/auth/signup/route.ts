import { ensureConfigured, jsonError, jsonOk, parseJsonBody, verifySameOrigin } from "@/lib/api-helpers";
import { createClient } from "@/lib/supabase/server";
import { signupSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  if (process.env.ALLOW_PUBLIC_SIGNUP === "false") {
    return jsonError("Public registration is restricted for this demo. Use Guest mode or a verified evaluator account.", 403);
  }

  const cfgErr = ensureConfigured(false);
  if (cfgErr) return cfgErr;

  const bodyRes = await parseJsonBody(req);
  if (bodyRes.errorResponse) return bodyRes.errorResponse;

  const parsed = signupSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid signup details.", 400);
  }

  const { email, password, fullName, phone, lang } = parsed.data;
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName || "Household User",
        phone: phone || "",
        lang: lang ?? "en",
      },
    },
  });

  if (error) {
    const isSignupDisabled =
      error.code === "signup_disabled" ||
      /signups not allowed/i.test(error.message ?? "");
    if (isSignupDisabled) {
      return jsonError(
        "Public registration is restricted for this demo. Use Guest mode or a verified evaluator account.",
        403
      );
    }
    const alreadyExists =
      error.code === "user_already_exists" ||
      error.code === "email_exists" ||
      /already registered|already exists/i.test(error.message ?? "");
    const status = alreadyExists ? 409 : 400;
    const msg =
      status === 409
        ? "An account with this email already exists."
        : "Could not create account. Check your email and password.";
    return jsonError(msg, status);
  }

  const res = jsonOk(
    {
      user: data.user ? { id: data.user.id, email: data.user.email } : null,
      needsEmailConfirmation: !data.session,
    },
    201
  );
  res.cookies.delete("roshan-guest");
  return res;
}
