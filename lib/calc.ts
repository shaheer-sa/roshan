import { CYCLE_DAYS, type Appliance, type Bill, type Charge, type HistoryMonth, type Reading } from "./data";

export type Status = "Safe" | "Careful" | "Danger";
const day = 24 * 60 * 60 * 1000;

export const pad5 = (n: number) => String(Math.max(0, Math.round(n))).padStart(5, "0");

/**
 * Units used since the last bill, units left before 200 and the forecast for the full cycle.
 * Works with a single bill baseline too (right after a bill is added), so Home never goes blank.
 * `fallbackPerDay` (e.g. from the last bill) is used when there are not enough readings yet.
 */
export function usage(readings: Reading[], fallbackPerDay?: number | null, now = Date.now()) {
  if (readings.length < 1) return null;
  const sorted = [...readings].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const bill = [...sorted].reverse().find((r) => r.source === "bill") ?? (sorted.length >= 2 ? sorted[0] : null);
  const latest = sorted[sorted.length - 1];
  if (!bill || !latest) return null;
  const billTs = Date.parse(bill.date);
  const latestTs = Date.parse(latest.date);
  const used = Math.max(0, latest.value - bill.value);

  // Days to the next reading day are counted from today, not from the last photo.
  const daysSinceBill = Math.max(0, Math.floor((now - billTs) / day));
  const daysLeft = Math.max(0, CYCLE_DAYS - daysSinceBill);
  const daysAfterLatest = Math.max(0, CYCLE_DAYS - (latestTs - billTs) / day);

  // Average daily use over the last 7 days of readings in this cycle (falls back to the whole cycle,
  // then to readings before the bill, then to the caller's fallback).
  let perDay: number | null = null;
  if (latest !== bill) {
    const cutoff = latestTs - 7 * day - 1000;
    const recent = sorted.filter((r) => Date.parse(r.date) >= cutoff && Date.parse(r.date) >= billTs);
    const first = recent.length >= 2 ? recent[0] : bill;
    const span = Math.max(1, (latestTs - Date.parse(first.date)) / day);
    perDay = Math.max(0, (latest.value - first.value) / span);
  } else {
    const before = sorted.filter((r) => Date.parse(r.date) < billTs && r.value <= bill.value);
    const first = before.length ? before[0] : null;
    if (first) {
      const span = (billTs - Date.parse(first.date)) / day;
      if (span >= 1) perDay = Math.max(0, (bill.value - first.value) / span);
    }
  }
  if (perDay === null && fallbackPerDay != null && Number.isFinite(fallbackPerDay)) perDay = Math.max(0, fallbackPerDay);

  const hasForecast = perDay !== null;
  const forecast = Math.round(used + (perDay ?? 0) * daysAfterLatest);
  const spread = Math.max(3, Math.round(forecast * 0.03));
  return {
    used,
    left: Math.max(0, 200 - used),
    forecast,
    hasForecast,
    low: Math.max(used, forecast - spread * 2),
    high: forecast + spread * 2,
    daysLeft,
    perDay: perDay ?? 0,
    status: status(used, hasForecast ? forecast : used),
  };
}

/** Readings that belong to the current cycle (from the latest bill baseline onward). */
export function cycleReadings(readings: Reading[]) {
  const sorted = [...readings].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const billIdx = sorted.map((r) => r.source).lastIndexOf("bill");
  return billIdx >= 0 ? sorted.slice(billIdx) : sorted;
}

/** Units per day printed on a bill (present - previous over the period). */
export function billPerDay(bill: Bill | null) {
  if (!bill || bill.previousReading == null || bill.periodDays <= 0) return null;
  const units = bill.presentReading - bill.previousReading;
  return units > 0 ? units / bill.periodDays : null;
}

export function status(used: number, forecast: number): Status {
  if (used >= 200 || forecast > 210) return "Danger";
  if (forecast >= 200) return "Careful";
  return "Safe";
}

/**
 * Expected bill for the forecast units, worked out with the same charge rules as a saved bill
 * (so it shows the jump past 200 units). Returns null when there is no forecast yet.
 */
export function expectedBill(forecast: number | null) {
  if (forecast == null || !Number.isFinite(forecast) || forecast <= 0) return null;
  const total = estimateCharges(forecast).reduce((sum, c) => sum + c.amount, 0);
  return Math.round(total / 10) * 10;
}

export function applianceUnits(a: Appliance) {
  return Math.round(a.kw * a.count * a.hours * CYCLE_DAYS);
}
export function totalUnits(list: Appliance[]) {
  return list.reduce((s, a) => s + applianceUnits(a), 0);
}

/** Variance of the Laplacian on a greyscale image: low values mean a blurry photo. */
export function sharpness(data: Uint8ClampedArray, w: number, h: number) {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  let sum = 0, sum2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = g[i - w] + g[i + w] + g[i - 1] + g[i + 1] - 4 * g[i];
      sum += lap; sum2 += lap * lap; n++;
    }
  }
  const mean = sum / n;
  return sum2 / n - mean * mean;
}
export const BLUR_THRESHOLD = 40;

// ---------------------------------------------------------------------------
// Bill check: ONE function used by the Bill Check screen, Complaint, Alerts and
// the server (PATCH /api/bills) so every screen shows the same result.
// ---------------------------------------------------------------------------
export type BillLike = {
  meterNumber: string;
  presentReading: number;
  readingDate: string;
  billingMonth: string;
  periodDays: number;
};

export type BillCheckItem = {
  title: string;
  detail: string;
  result: "pass" | "fail" | "unknown";
  bill?: string;
  photo?: string;
  photoDate?: string;
  note?: string;
  vars?: Record<string, string | number>;
};

export type BillProblem = "Wrong reading" | "Wrong meter" | "Too many days";

const NEAR_MS = 3 * day;

/** The household's own meter photo (or typed reading) closest to the bill's reading date, within 3 days. */
export function nearestPhoto(readings: Reading[], readingDate: string) {
  const ts = Date.parse(readingDate);
  return readings
    .filter((r) => r.source !== "bill")
    .map((r) => ({ r, gap: Math.abs(Date.parse(r.date) - ts) }))
    .filter((x) => x.gap <= NEAR_MS)
    .sort((a, b) => a.gap - b.gap)[0]?.r ?? null;
}

export function checkBill(bill: BillLike | null, readings: Reading[], expectedMeter: string) {
  if (!bill) {
    return { checks: [] as BillCheckItem[], extra: 0, failed: [] as BillCheckItem[], allPass: false, meterMismatch: false, near: null as Reading | null, problems: [] as BillProblem[], status: "unknown" as const };
  }
  const meterMismatch = Boolean(expectedMeter && bill.meterNumber !== expectedMeter);
  const near = nearestPhoto(readings, bill.readingDate);
  const list: BillCheckItem[] = [];
  const problems: BillProblem[] = [];

  if (!expectedMeter) {
    list.push({ title: "No meter number saved yet", detail: "Add your 8-digit meter number in Profile to check it.", result: "unknown" });
  } else if (!meterMismatch) {
    list.push({ title: "Meter number matches", detail: "{m} on both images", result: "pass", vars: { m: bill.meterNumber } });
  } else {
    list.push({ title: "Meter number does not match", detail: "Bill {a} vs your meter {b}", result: "fail", vars: { a: bill.meterNumber, b: expectedMeter } });
    problems.push("Wrong meter");
  }

  let extra = 0;
  if (meterMismatch) {
    list.push({ title: "Reading not compared", detail: "Readings from different meters cannot be compared.", result: "unknown" });
  } else if (!near) {
    list.push({ title: "No meter photo from the reading date", detail: "Take a meter photo on reading day so we can compare.", result: "unknown" });
  } else if (bill.presentReading > near.value) {
    extra = bill.presentReading - near.value;
    list.push({
      title: "Present reading does not match",
      detail: "",
      result: "fail",
      bill: pad5(bill.presentReading),
      photo: pad5(near.value),
      photoDate: near.date,
      note: "The bill is {n} units higher than your meter photo.",
      vars: { n: extra },
    });
    problems.push("Wrong reading");
  } else {
    list.push({ title: "Reading matches your photo", detail: "{a} on the bill and {b} in your photo", result: "pass", vars: { a: pad5(bill.presentReading), b: pad5(near.value) } });
  }

  if (bill.periodDays <= 30) {
    list.push({ title: "Billing period is {n} days", detail: "Within the usual billing period", result: "pass", vars: { n: bill.periodDays } });
  } else {
    list.push({ title: "Billing period is {n} days", detail: "Longer than 30 days can push you over 200 units", result: "fail", vars: { n: bill.periodDays } });
    problems.push("Too many days");
  }

  const failed = list.filter((c) => c.result === "fail");
  const allPass = list.length > 0 && list.every((c) => c.result === "pass");
  const status: "pass" | "fail" | "unknown" = failed.length ? "fail" : allPass ? "pass" : "unknown";
  return { checks: list, extra, failed, allPass, meterMismatch, near, problems, status };
}

/** True when a bill reading should NOT become the usage baseline because the household's own photo near that date is lower. */
export function billDisagreesWithPhoto(readings: Reading[], presentReading: number, readingDate: string) {
  const near = nearestPhoto(readings, readingDate);
  return Boolean(near && presentReading > near.value);
}

// ---------------------------------------------------------------------------
// Simulated bill charges (no real OCR): same rules everywhere so the Bill screen,
// Home's expected bill and the database always agree.
// ---------------------------------------------------------------------------
export const RATE_PROTECTED = 9.8; // Rs per unit when the bill stays at or under 200 units
export const RATE_UNPROTECTED = 14.2; // Rs per unit for every unit once the bill goes over 200
const CHARGE_TEXT: Record<string, { name: string; full: string; meaning: string }> = {
  cost: { name: "Cost of electricity", full: "Cost of electricity", meaning: "The price of the units you used this month, worked out with your slab rate." },
  fpa: { name: "FPA", full: "FPA - Fuel Price Adjustment", meaning: "An extra charge added when the cost of fuel used to make electricity changes. It can go up or down each month." },
  gst: { name: "GST", full: "GST - General Sales Tax", meaning: "A government sales tax added on top of your electricity cost." },
  ed: { name: "Electricity Duty", full: "Electricity Duty", meaning: "A small provincial duty charged on every electricity bill." },
  tv: { name: "TV fee", full: "TV fee", meaning: "A fixed fee for PTV that is collected through the electricity bill." },
};

export function changeText(amount: number, previous?: number | null) {
  if (previous == null) return "first bill in Roshan";
  const diff = Math.round(amount - previous);
  if (diff === 0) return "same as last month";
  return diff > 0 ? `up Rs ${diff.toLocaleString("en-PK")} from last month` : `down Rs ${Math.abs(diff).toLocaleString("en-PK")} from last month`;
}

export function estimateCharges(units: number, previous?: Charge[] | null): Charge[] {
  const u = Math.max(0, Math.round(units));
  const cost = Math.round(u * (u <= 200 ? RATE_PROTECTED : RATE_UNPROTECTED));
  const fpa = Math.round(u * 1.4);
  const gst = Math.round((cost + fpa) * 0.17);
  const ed = Math.round(cost * 0.015);
  const tv = 35;
  const amounts: Record<string, number> = { cost, fpa, gst, ed, tv };
  return Object.entries(amounts).map(([key, amount]) => ({
    key,
    ...CHARGE_TEXT[key],
    amount,
    change: changeText(amount, previous?.find((c) => c.key === key)?.amount ?? null),
  }));
}

// ---------------------------------------------------------------------------
// 12-month usage history: a saved bill adds (or replaces) its month.
// ---------------------------------------------------------------------------
function monthStart(billingMonth: string, readingDate: string) {
  const parsed = Date.parse(`1 ${billingMonth.trim()}`);
  const d = Number.isFinite(parsed) ? new Date(parsed) : new Date(readingDate);
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function historyEntry(billingMonth: string, readingDate: string, units: number): HistoryMonth {
  const d = monthStart(billingMonth, readingDate);
  return {
    label: d.toLocaleString("en-GB", { month: "narrow" }),
    month: d.toLocaleString("en-GB", { month: "long", year: "numeric" }),
    units: Math.max(0, Math.round(units)),
  };
}

export function upsertHistory(history: HistoryMonth[], entry: HistoryMonth): HistoryMonth[] {
  const key = (m: HistoryMonth) => Date.parse(`1 ${m.month}`);
  const rest = history.filter((m) => m.month !== entry.month);
  return [...rest, entry].sort((a, b) => key(a) - key(b)).slice(-12);
}
