import { ensureConfigured, jsonError, jsonOk, parseJsonBody, requireAuthUser, verifySameOrigin } from "@/lib/api-helpers";
import { createAdminClient } from "@/lib/supabase/admin";
import { billCheckPatchSchema, billCreateSchema, isValidReadingDate } from "@/lib/validation";
import { checkBill, estimateCharges, historyEntry } from "@/lib/calc";
import type { HistoryMonth, Reading } from "@/lib/data";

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
  const units = d.previousReading != null ? d.presentReading - d.previousReading : null;
  const charges = d.charges?.length ? d.charges : units != null ? estimateCharges(units) : [];
  const isComplete = d.previousReading != null && charges.length > 0;
  // The bill's units go into the 12-month usage chart (same rule as guest mode).
  const history = units != null ? historyEntry(d.billingMonth, dt.iso, units) : null;

  // Single atomic PostgreSQL transaction: saves bill + usage baseline + 12-month history (migration 003)
  const admin = createAdminClient();
  const args = {
    p_user_id: user.id,
    p_billing_month: d.billingMonth,
    p_meter_number: d.meterNumber,
    p_previous_reading: d.previousReading ?? null,
    p_present_reading: d.presentReading,
    p_reading_date: dt.iso,
    p_period_days: d.periodDays,
    p_charges: charges,
    p_is_complete: isComplete,
  };
  let { data, error } = await admin.rpc("save_bill_with_baseline", { ...args, p_history_entry: history });
  if (error && (error.code === "PGRST202" || error.code === "42883")) {
    // Migration 003 not applied yet: fall back to the older function so saving still works.
    ({ data, error } = await admin.rpc("save_bill_with_baseline", args));
  }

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
    history?: HistoryMonth[];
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
      ...(Array.isArray(result.history) ? { history: result.history } : {}),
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
      .select("id, billing_month, meter_number, present_reading, reading_date, period_days")
      .eq("id", parsed.data.billId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("profiles").select("meter_number").eq("id", user.id).maybeSingle(),
    supabase
      .from("meter_readings")
      .select("value, reading_date, source")
      .eq("user_id", user.id)
      .neq("source", "bill"),
  ]);

  if (!bill) {
    return jsonError("Bill not found.", 404);
  }

  // Exactly the same rules as the Bill Check screen (lib/calc.ts checkBill).
  const readings: Reading[] = (photos ?? []).map((p) => ({ value: p.value as number, date: p.reading_date as string, source: p.source as Reading["source"] }));
  const result = checkBill(
    {
      meterNumber: bill.meter_number,
      presentReading: bill.present_reading,
      readingDate: bill.reading_date,
      billingMonth: bill.billing_month,
      periodDays: bill.period_days,
    },
    readings,
    profile?.meter_number ?? ""
  );
  const checkStatus = result.status;
  const extra = result.extra;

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
