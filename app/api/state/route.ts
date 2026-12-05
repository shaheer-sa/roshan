import { z } from "zod";
import { ensureConfigured, jsonError, jsonOk, parseJsonBody, requireAuthUser, verifySameOrigin } from "@/lib/api-helpers";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Appliance, Bill, Charge, HistoryMonth, Reading } from "@/lib/data";

type ProfileRow = {
  id: string;
  full_name: string;
  phone: string | null;
  meter_number: string | null;
  lang: "en" | "ur";
  onboarded: boolean;
  photo_reminder: boolean;
  warning_200: boolean;
  dismissed_alerts: string[];
  history: HistoryMonth[];
};

type ReadingRow = {
  id: string;
  value: number;
  reading_date: string;
  source: "photo" | "typed" | "bill";
};

type BillRow = {
  id: string;
  billing_month: string;
  meter_number: string;
  previous_reading: number | null;
  present_reading: number;
  reading_date: string;
  period_days: number;
  charges: Charge[];
  is_complete: boolean;
  checked: boolean;
  check_status: "pass" | "fail" | "unknown" | null;
  discrepancy_units: number | null;
};

type ApplianceRow = {
  id: string;
  type: Appliance["type"];
  label: string;
  detail: string;
  count: number;
  kw: number;
  hours: number;
};

export async function GET() {
  const auth = await requireAuthUser();
  if (auth.errorResponse) return auth.errorResponse;
  const { user, supabase } = auth;

  // User-scoped authenticated reads enforced by PostgreSQL RLS
  const [profRes, readRes, billsRes, appRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("meter_readings")
      .select("id, value, reading_date, source")
      .eq("user_id", user.id)
      .order("reading_date", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("bills")
      .select("id, billing_month, meter_number, previous_reading, present_reading, reading_date, period_days, charges, is_complete, checked, check_status, discrepancy_units")
      .eq("user_id", user.id)
      .order("reading_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("appliances")
      .select("id, type, label, detail, count, kw, hours")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
  ]);

  if (profRes.error || readRes.error || billsRes.error || appRes.error) {
    return jsonError("Failed to load household data.", 500);
  }

  let profile = profRes.data as ProfileRow | null;
  if (!profile) {
    const cfgErr = ensureConfigured(true);
    if (cfgErr) return cfgErr;
    const admin = createAdminClient();
    const metaName =
      typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim()
        ? user.user_metadata.full_name.trim().slice(0, 80)
        : "Household User";
    const metaPhone =
      typeof user.user_metadata?.phone === "string" && /^03\d{9}$/.test(user.user_metadata.phone)
        ? user.user_metadata.phone
        : null;
    const metaLang = user.user_metadata?.lang === "ur" ? "ur" : "en";

    const { data: inserted, error: insErr } = await admin
      .from("profiles")
      .upsert(
        { id: user.id, full_name: metaName, phone: metaPhone, lang: metaLang },
        { onConflict: "id" }
      )
      .select("*")
      .single();

    if (insErr || !inserted) {
      return jsonError("Could not initialize user profile.", 500);
    }
    profile = inserted as ProfileRow;
  }

  const readings: Reading[] = ((readRes.data ?? []) as ReadingRow[]).map((r) => ({
    id: r.id,
    value: r.value,
    date: r.reading_date,
    source: r.source,
  }));

  const billRows = (billsRes.data ?? []) as BillRow[];
  const baselineBillMeter =
    profile.meter_number ||
    billRows.find((b) =>
      readings.some((r) => r.source === "bill" && r.value === b.present_reading && Date.parse(r.date) === Date.parse(b.reading_date))
    )?.meter_number ||
    null;
  const matchingBillRows = baselineBillMeter
    ? billRows.filter((b) => b.meter_number === baselineBillMeter)
    : billRows;
  const completeBillRow = matchingBillRows.find((b) => b.is_complete) ?? null;
  const latestMatchingBillRow = matchingBillRows[0] ?? null;
  const latestBillRow = billRows[0] ?? null;

  const toBill = (b: BillRow): Bill => ({
    id: b.id,
    month: b.billing_month,
    meterNumber: b.meter_number,
    previousReading: b.previous_reading,
    presentReading: b.present_reading,
    readingDate: b.reading_date,
    periodDays: b.period_days,
    charges: Array.isArray(b.charges) ? b.charges : [],
    isComplete: b.is_complete,
    checked: b.checked,
    checkStatus: b.check_status,
    discrepancyUnits: b.discrepancy_units,
  });

  const bill: Bill | null = completeBillRow
    ? toBill(completeBillRow)
    : latestMatchingBillRow
    ? toBill(latestMatchingBillRow)
    : null;
  const scanned = latestBillRow
    ? {
        id: latestBillRow.id,
        meterNumber: latestBillRow.meter_number,
        presentReading: latestBillRow.present_reading,
        readingDate: latestBillRow.reading_date,
        billingMonth: latestBillRow.billing_month,
        periodDays: latestBillRow.period_days,
        checked: latestBillRow.checked,
      }
    : null;

  const appliances: Appliance[] = ((appRes.data ?? []) as ApplianceRow[]).map((a) => ({
    id: a.id,
    type: a.type,
    label: a.label,
    detail: a.detail,
    count: a.count,
    kw: Number(a.kw),
    hours: Number(a.hours),
  }));

  return jsonOk({
    user: { id: user.id, email: user.email ?? "" },
    profile: {
      fullName: profile.full_name,
      phone: profile.phone ?? "",
      meterNumber: profile.meter_number ?? "",
    },
    lang: profile.lang,
    onboarded: profile.onboarded,
    settings: {
      photoReminder: profile.photo_reminder,
      warning200: profile.warning_200,
    },
    dismissed: profile.dismissed_alerts ?? [],
    history: Array.isArray(profile.history) ? profile.history : [],
    readings,
    bill,
    scanned,
    appliances,
  });
}

const resetSchema = z.object({ action: z.literal("reset") }).strict();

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

  const parsed = resetSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError("Invalid state action.", 400);
  }

  // Single atomic PostgreSQL transaction via restricted RPC
  const admin = createAdminClient();
  const { error } = await admin.rpc("reset_user_household", {
    p_user_id: user.id,
  });

  if (error) {
    return jsonError("Could not reset household data.", 500);
  }

  return jsonOk({ ok: true });
}
