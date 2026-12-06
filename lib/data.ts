// Sample household data used until real readings are added.
import { estimateCharges } from "./calc";

// Dates are relative to "today" so the numbers stay consistent whenever the app is opened.

export type Reading = { id?: string; value: number; date: string; source: "photo" | "typed" | "bill" };
export type Charge = { key: string; name: string; full: string; amount: number; meaning: string; change: string };
export type Bill = {
  id?: string;
  month: string;
  meterNumber: string;
  previousReading: number | null;
  presentReading: number;
  readingDate: string;
  periodDays: number;
  charges: Charge[];
  isComplete?: boolean;
  checked?: boolean;
  checkStatus?: "pass" | "fail" | "unknown" | null;
  discrepancyUnits?: number | null;
};
export type Appliance = {
  id: string;
  type: "AC" | "Fan" | "Fridge" | "Motor" | "Iron" | "Lights";
  label: string;
  detail: string;
  count: number;
  kw: number; // effective power per unit, in kW
  hours: number; // hours per day
};
export type HistoryMonth = { label: string; month: string; units: number };

export const METER_NUMBER = "12345678";
export const CYCLE_DAYS = 30;

const day = 24 * 60 * 60 * 1000;
export const daysAgo = (n: number) => new Date(Date.now() - n * day).toISOString();

export function sampleReadings(): Reading[] {
  return [
    { value: 4123, date: daysAgo(18), source: "bill" },
    { value: 4170, date: daysAgo(14), source: "photo" },
    { value: 4225, date: daysAgo(10), source: "photo" },
    { value: 4260, date: daysAgo(7), source: "photo" },
    { value: 4278, date: daysAgo(2), source: "photo" },
  ];
}

export const SAMPLE_PHOTO_READING = 4285;
export const SAMPLE_UNSURE_DIGIT = 3; // 0-based: the 4th digit
/** Shown by the simulated meter scan when the household has no readings yet. */
export const FIRST_SCAN_READING = 4285;

export function sampleBill(): Bill {
  return {
    month: monthLabel(daysAgo(18)),
    meterNumber: METER_NUMBER,
    previousReading: 3904,
    presentReading: 4123,
    readingDate: daysAgo(18),
    periodDays: 30,
    // Same charge rules as every scanned bill, so Home and Bill always agree.
    charges: estimateCharges(4123 - 3904, estimateCharges(196)),
    isComplete: true,
  };
}

// Simulated bill scan (no real OCR). It "reads" the household's own meter number and readings so
// the result is believable for every account. The present reading is read 57 units above the latest
// meter photo on purpose: it is the flagged "please check" value and drives the overbilling demo
// (S12 -> S13). The user confirms or corrects it before anything is saved.
export const SIMULATED_OVERBILL = 57;
export type DraftBill = {
  meterNumber: string;
  previousReading: number | null;
  presentReading: number;
  readingDate: string;
  billingMonth: string;
  periodDays: number;
};
export function scannedBill(input?: { readings?: Reading[]; meterNumber?: string; lastBill?: Bill | null }): DraftBill {
  const readings = [...(input?.readings ?? [])].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const latest = readings[readings.length - 1];
  const lastBillReading = [...readings].reverse().find((r) => r.source === "bill");
  const presentReading = latest ? Math.min(99999, latest.value + SIMULATED_OVERBILL) : 4335;
  const previousReading =
    input?.lastBill && input.lastBill.presentReading <= presentReading
      ? input.lastBill.presentReading
      : lastBillReading && lastBillReading.value <= presentReading
      ? lastBillReading.value
      : Math.max(0, presentReading - 185);
  const now = new Date().toISOString();
  return {
    meterNumber: input?.meterNumber || METER_NUMBER,
    previousReading,
    presentReading,
    readingDate: now,
    billingMonth: monthLabel(now),
    periodDays: 30,
  };
}

export function sampleHistory(): HistoryMonth[] {
  // Units by calendar month (Jan … Dec): summer months cross 200 because of AC use.
  const byMonth = [152, 140, 138, 176, 226, 248, 256, 238, 194, 170, 158, 150];
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (12 - i), 1);
    return { label: d.toLocaleString("en-GB", { month: "narrow" }), month: d.toLocaleString("en-GB", { month: "long", year: "numeric" }), units: byMonth[d.getMonth()] };
  });
}

export function sampleAppliances(): Appliance[] {
  return [
    { id: "ac", type: "AC", label: "AC 1.5 ton", detail: "Non-inverter", count: 1, kw: 0.4, hours: 8 },
    { id: "fridge", type: "Fridge", label: "Fridge", detail: "1 unit", count: 1, kw: 0.055, hours: 24 },
    { id: "fans", type: "Fan", label: "Fans", detail: "4 units", count: 4, kw: 0.04, hours: 7.5 },
    { id: "motor", type: "Motor", label: "Water motor", detail: "1 hp", count: 1, kw: 0.746, hours: 1 },
    { id: "lights", type: "Lights", label: "LED lights", detail: "8 units", count: 8, kw: 0.008, hours: 8 },
  ];
}

export function localDateInput(iso?: string) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return localDateInput(undefined);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dayNum = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dayNum}`;
}

export function monthLabel(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { month: "short", year: "numeric" });
}
export function dateLabel(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
export function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
export function timeLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const t = d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase();
  return d.toDateString() === today.toDateString() ? `today, ${t}` : `${shortDate(iso)}, ${t}`;
}

/** Appliance hours are kept in half-hour steps everywhere (form, planner, database). */
export const roundHours = (h: number) => Math.max(0, Math.min(24, Math.round(h * 2) / 2));
