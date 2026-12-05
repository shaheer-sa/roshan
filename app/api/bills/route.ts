import { ensureConfigured, jsonError, jsonOk, parseJsonBody, requireAuthUser, verifySameOrigin } from "@/lib/api-helpers";
import { createAdminClient } from "@/lib/supabase/admin";
import { billCheckPatchSchema, billCreateSchema, isValidReadingDate } from "@/lib/validation";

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

  const parsed = billCreateSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid bill details.", 400);
  }

  const dt = isValidReadingDate(parsed.data.readingDate);
  if (!dt.ok) {
    return jsonError("Enter a valid date that is not in the future.", 400);
  }

  const d = parsed.data;
  const charges = d.charges ?? [];
  const isComplete = d.previousReading != null && charges.length > 0;

  // Single atomic PostgreSQL transaction: saves bill + establishes "bill" consumption baseline
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("save_bill_with_baseline", {
    p_user_id: user.id,
    p_billing_month: d.billingMonth,
    p_meter_number: d.meterNumber,
    p_previous_reading: d.previousReading ?? null,
    p_present_reading: d.presentReading,
    p_reading_date: dt.iso,
    p_period_days: d.periodDays,
    p_charges: charges,
    p_is_complete: isComplete,
  });

  if (error || !data) {
    if (error?.code === "22023") {
      return jsonError("Bill reading conflicts with chronological meter reading order or date range.", 422);
    }
    return jsonError("Could not save bill details.", 500);
  }

  const result = data as {
    bill: {
      id: string;
      month: string;
      meterNumber: string;
      previousReading: number | null;
      presentReading: number;
      readingDate: string;
      periodDays: number;
      charges: unknown[];
      isComplete: boolean;
      checked: boolean;
      checkStatus: "pass" | "fail" | "unknown" | null;
      discrepancyUnits: number | null;
    };
    reading: {
      id: string;
      value: number;
      date: string;
      source: "bill";
    } | null;
    readingInserted: boolean;
    meterMatches?: boolean;
  };

  return jsonOk(
    {
      bill: result.bill,
      scanned: {
        id: result.bill.id,
        meterNumber: result.bill.meterNumber,
        presentReading: result.bill.presentReading,
        readingDate: result.bill.readingDate,
        billingMonth: result.bill.month,
        periodDays: result.bill.periodDays,
        checked: result.bill.checked,
      },
      reading: result.reading ?? null,
      readingInserted: result.readingInserted,
      meterMatches: result.meterMatches ?? true,
    },
    201
  );
}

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

  const parsed = billCheckPatchSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError("Invalid bill check request.", 400);
  }

  const [{ data: bill }, { data: profile }, { data: photos }] = await Promise.all([
    supabase
      .from("bills")
      .select("id, meter_number, present_reading, reading_date, period_days")
      .eq("id", parsed.data.billId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("profiles").select("meter_number").eq("id", user.id).maybeSingle(),
    supabase
      .from("meter_readings")
      .select("value, reading_date")
      .eq("user_id", user.id)
      .neq("source", "bill"),
  ]);

  if (!bill) {
    return jsonError("Bill not found.", 404);
  }

  const billTs = Date.parse(bill.reading_date);
  const near = (photos ?? [])
    .map((p) => ({ value: p.value as number, gap: Math.abs(Date.parse(p.reading_date as string) - billTs) }))
    .filter((x) => x.gap <= 3 * 86400000)
    .sort((a, b) => a.gap - b.gap)[0];

  const meterMismatch = Boolean(profile?.meter_number && bill.meter_number !== profile.meter_number);
  const extra = !meterMismatch && near && bill.present_reading > near.value ? bill.present_reading - near.value : 0;
  const periodFail = bill.period_days > 30;
  const checkStatus: "pass" | "fail" | "unknown" =
    meterMismatch || extra > 0 || periodFail
      ? "fail"
      : !near || !profile?.meter_number
      ? "unknown"
      : "pass";

  const admin = createAdminClient();
  const { error } = await admin
    .from("bills")
    .update({
      checked: true,
      check_status: checkStatus,
      discrepancy_units: extra > 0 ? extra : null,
    })
    .eq("id", bill.id)
    .eq("user_id", user.id);

  if (error) {
    return jsonError("Could not save bill verification result.", 500);
  }

  return jsonOk({ checkStatus, discrepancyUnits: extra > 0 ? extra : null });
}
