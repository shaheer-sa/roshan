import { ensureConfigured, jsonError, jsonOk, parseJsonBody, requireAuthUser, verifySameOrigin } from "@/lib/api-helpers";
import { createAdminClient } from "@/lib/supabase/admin";
import { profilePatchSchema } from "@/lib/validation";

export async function PATCH(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const auth = await requireAuthUser();
  if (auth.errorResponse) return auth.errorResponse;
  const { user, supabase } = auth;

  const cfgErr = ensureConfigured(true);
  if (cfgErr) return cfgErr;

  const bodyRes = await parseJsonBody(req);
  if (bodyRes.errorResponse) return bodyRes.errorResponse;

  const parsed = profilePatchSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid profile update.", 400);
  }

  const d = parsed.data;
  const admin = createAdminClient();
  let meterReset = false;

  if (d.meterNumber !== undefined) {
    const nextMeter = d.meterNumber === "" || d.meterNumber === null ? null : d.meterNumber;
    const [{ data: existingProf, error: pErr }, { data: existingReading }, { data: existingBills }] = await Promise.all([
      supabase.from("profiles").select("meter_number").eq("id", user.id).single(),
      supabase.from("meter_readings").select("id").eq("user_id", user.id).limit(1).maybeSingle(),
      supabase.from("bills").select("id, meter_number").eq("user_id", user.id).limit(20),
    ]);

    if (pErr || !existingProf) {
      return jsonError("Could not verify current meter profile.", 500);
    }

    const prevMeter = existingProf.meter_number ? String(existingProf.meter_number) : null;
    const hasHistoryData = Boolean(existingReading) || (existingBills?.length ?? 0) > 0;
    const hasDifferentBill = (existingBills ?? []).some((b) => nextMeter !== null && b.meter_number !== nextMeter);

    if (nextMeter !== prevMeter && hasHistoryData && (prevMeter !== null || hasDifferentBill)) {
      if (d.resetHouseholdOnMeterChange !== true) {
        return jsonError(
          "Changing your meter number will clear existing readings and bills. Confirm to continue.",
          409,
          { requiresMeterReset: true }
        );
      }

      const { error: rpcErr } = await admin.rpc("change_household_meter_with_reset", {
        p_user_id: user.id,
        p_new_meter: nextMeter,
        p_has_full_name: d.fullName !== undefined,
        p_full_name: d.fullName ?? null,
        p_has_phone: d.phone !== undefined,
        p_phone: d.phone === "" ? null : d.phone ?? null,
      });

      if (rpcErr) {
        return jsonError("Could not update meter number and reset household readings.", 500);
      }
      meterReset = true;
    }
  }

  const update: Record<string, unknown> = {};
  if (!meterReset) {
    if (d.fullName !== undefined) update.full_name = d.fullName;
    if (d.phone !== undefined) update.phone = d.phone === "" ? null : d.phone;
    if (d.meterNumber !== undefined) update.meter_number = d.meterNumber === "" ? null : d.meterNumber;
  }
  if (d.lang !== undefined) update.lang = d.lang;
  if (d.onboarded !== undefined) update.onboarded = d.onboarded;
  if (d.photoReminder !== undefined) update.photo_reminder = d.photoReminder;
  if (d.warning200 !== undefined) update.warning_200 = d.warning200;

  if (d.dismissAlertId !== undefined) {
    const { data: existing, error: readErr } = await supabase
      .from("profiles")
      .select("dismissed_alerts")
      .eq("id", user.id)
      .single();

    if (readErr) {
      return jsonError("Could not read current alert preferences.", 500);
    }
    const prev = Array.isArray(existing?.dismissed_alerts) ? existing.dismissed_alerts : [];
    if (!prev.includes(d.dismissAlertId)) {
      update.dismissed_alerts = [...prev.slice(-99), d.dismissAlertId];
    }
  }

  if (Object.keys(update).length === 0 && !meterReset) {
    return jsonOk({ ok: true });
  }

  const profileQuery =
    Object.keys(update).length > 0
      ? admin
          .from("profiles")
          .update(update)
          .eq("id", user.id)
          .select("full_name, phone, meter_number, lang, onboarded, photo_reminder, warning_200, dismissed_alerts")
          .single()
      : admin
          .from("profiles")
          .select("full_name, phone, meter_number, lang, onboarded, photo_reminder, warning_200, dismissed_alerts")
          .eq("id", user.id)
          .single();

  const { data, error } = await profileQuery;

  if (error || !data) {
    return jsonError("Could not save profile settings.", 500);
  }

  return jsonOk({
    profile: {
      fullName: data.full_name,
      phone: data.phone ?? "",
      meterNumber: data.meter_number ?? "",
    },
    lang: data.lang,
    onboarded: data.onboarded,
    settings: {
      photoReminder: data.photo_reminder,
      warning200: data.warning_200,
    },
    dismissed: data.dismissed_alerts ?? [],
    meterReset,
  });
}
