import { ensureConfigured, jsonError, jsonOk, parseJsonBody, requireAuthUser, verifySameOrigin } from "@/lib/api-helpers";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidReadingDate, readingCreateSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const auth = await requireAuthUser();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const cfgErr = ensureConfigured(true);
  if (cfgErr) return cfgErr;

  const bodyRes = await parseJsonBody(req);
  if (bodyRes.errorResponse) return bodyRes.errorResponse;

  const parsed = readingCreateSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid meter reading.", 400);
  }

  let readingIso = new Date().toISOString();
  if (parsed.data.readingDate) {
    const dt = isValidReadingDate(parsed.data.readingDate);
    if (!dt.ok) {
      return jsonError("Enter a valid reading date that is not in the future.", 400);
    }
    readingIso = dt.iso;
  }

  // One round trip: the database trigger (validate_meter_reading) already locks the user's rows and
  // checks that readings never go down over time, so no extra "previous/next" queries are needed here.
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("meter_readings")
    .insert({
      user_id: user.id,
      value: parsed.data.value,
      reading_date: readingIso,
      source: parsed.data.source,
    })
    .select("id, value, reading_date, source")
    .single();

  if (error) {
    if (error.code === "22023") {
      const lower = /lower than previous reading \((\d+)\)/.exec(error.message ?? "");
      if (lower) return jsonError(`This is lower than your previous reading (${lower[1].padStart(5, "0")}).`, 422);
      const higher = /exceed later reading \((\d+)\)/.exec(error.message ?? "");
      if (higher) return jsonError(`This is higher than a later reading (${higher[1].padStart(5, "0")}).`, 422);
      return jsonError("Enter a valid reading date that is not in the future.", 422);
    }
    return jsonError("Could not save meter reading.", 500);
  }

  return jsonOk(
    {
      reading: {
        id: data.id,
        value: data.value,
        date: data.reading_date,
        source: data.source,
      },
    },
    201
  );
}
