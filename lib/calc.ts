import { CYCLE_DAYS, type Appliance, type Bill, type Reading } from "./data";

export type Status = "Safe" | "Careful" | "Danger";
const day = 24 * 60 * 60 * 1000;

export const pad5 = (n: number) => String(Math.max(0, Math.round(n))).padStart(5, "0");

/** Units used since the last bill, units left before 200 and the forecast for the full cycle. */
export function usage(readings: Reading[]) {
  const bill = readings.find((r) => r.source === "bill") ?? readings[0];
  const latest = readings[readings.length - 1];
  if (!bill || !latest || latest === bill) return null;
  const used = latest.value - bill.value;
  const daysSinceBill = Math.max(1, Math.round((Date.parse(latest.date) - Date.parse(bill.date)) / day));
  const daysLeft = Math.max(0, CYCLE_DAYS - daysSinceBill);

  // Average daily use over the last 7 days of readings (falls back to the whole cycle).
  const cutoff = Date.parse(latest.date) - 7 * day - 1000;
  const recent = readings.filter((r) => Date.parse(r.date) >= cutoff);
  const first = recent.length >= 2 ? recent[0] : bill;
  const span = Math.max(1, (Date.parse(latest.date) - Date.parse(first.date)) / day);
  const perDay = (latest.value - first.value) / span;

  const forecast = Math.round(used + perDay * daysLeft);
  const spread = Math.max(3, Math.round(forecast * 0.03));
  return {
    used,
    left: Math.max(0, 200 - used),
    forecast,
    low: forecast - spread * 2,
    high: forecast + spread * 2,
    daysLeft,
    perDay,
    status: status(used, forecast),
  };
}

export function status(used: number, forecast: number): Status {
  if (used >= 200 || forecast > 210) return "Danger";
  if (forecast >= 200) return "Careful";
  return "Safe";
}

/** Expected bill = forecast units × the average rupees per unit on the last bill. */
export function expectedBill(forecast: number, bill: Bill | null) {
  if (!bill) return null;
  const total = bill.charges.reduce((s, c) => s + c.amount, 0);
  const units = bill.presentReading - bill.previousReading;
  return Math.round((forecast * (total / units)) / 10) * 10;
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
