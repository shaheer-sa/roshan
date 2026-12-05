import { ensureConfigured, jsonError, jsonOk, parseJsonBody, requireAuthUser, verifySameOrigin } from "@/lib/api-helpers";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidReadingDate, readingCreateSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const auth = await requireAuthUser();
  if (auth.errorResponse) return auth.errorResponse;
  const { user, supabase } = auth;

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

  // Application-level chronological check before locked DB insert
  const [{ data: prevRow }, { data: nextRow }] = await Promise.all([
    supabase
      .from("meter_readings")
      .select("value")
      .eq("user_id", user.id)
      .lte("reading_date", readingIso)
      .order("reading_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("meter_readings")
      .select("value")
      .eq("user_id", user.id)
      .gt("reading_date", readingIso)
      .order("reading_date", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);

  if (prevRow && parsed.data.value < prevRow.value) {
    return jsonError(
      `This is lower than your previous reading (${String(prevRow.value).padStart(5, "0")}).`,
      422
    );
  }
  if (nextRow && parsed.data.value > nextRow.value) {
    return jsonError(
      `This is higher than a later reading (${String(nextRow.value).padStart(5, "0")}).`,
      422
    );
  }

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
      return jsonError("Reading conflicts with chronological order or date range.", 422);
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
