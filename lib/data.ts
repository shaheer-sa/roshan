// Sample household data used until real readings are added.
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

export function sampleBill(): Bill {
  return {
    month: monthLabel(daysAgo(18)),
    meterNumber: METER_NUMBER,
    previousReading: 3904,
    presentReading: 4123,
    readingDate: daysAgo(18),
    periodDays: 30,
    charges: [
      { key: "cost", name: "Cost of electricity", full: "Cost of electricity", amount: 2140, meaning: "The price of the units you used this month, worked out with your slab rate.", change: "same as last month" },
      { key: "fpa", name: "FPA", full: "FPA - Fuel Price Adjustment", amount: 312, meaning: "An extra charge added when the cost of fuel used to make electricity changes. It can go up or down each month.", change: "up Rs 40 from last month" },
      { key: "gst", name: "GST", full: "GST - General Sales Tax", amount: 410, meaning: "A government sales tax added on top of your electricity cost.", change: "same as last month" },
      { key: "ed", name: "Electricity Duty", full: "Electricity Duty", amount: 35, meaning: "A small provincial duty charged on every electricity bill.", change: "same as last month" },
      { key: "tv", name: "TV fee", full: "TV fee", amount: 35, meaning: "A fixed fee for PTV that is collected through the electricity bill.", change: "same as last month" },
    ],
  };
}

// The bill the user photographs in the "check a bill" task (S5 → S6 → S12).
export function scannedBill() {
  return {
    meterNumber: METER_NUMBER,
    presentReading: 4335,
    readingDate: new Date().toISOString(),
    billingMonth: monthLabel(new Date().toISOString()),
    periodDays: 30,
    unsureField: "presentReading" as const,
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
    { id: "fans", type: "Fan", label: "Fans", detail: "4 units", count: 4, kw: 0.04, hours: 7.3 },
    { id: "motor", type: "Motor", label: "Water motor", detail: "1 hp", count: 1, kw: 0.746, hours: 0.9 },
    { id: "lights", type: "Lights", label: "LED lights", detail: "8 units", count: 8, kw: 0.008, hours: 7.8 },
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
