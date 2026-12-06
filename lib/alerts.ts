import type { State } from "./store";
import { billPerDay, checkBill, status, totalUnits, usage } from "./calc";
import { METER_NUMBER } from "./data";

export type Alert = { id: string; type: "warning" | "info" | "error"; title: string; text: string; when: string; action?: { label: string; href: string }; vars?: Record<string, string | number> };

/** Alerts are built from the household's own data, so they change as readings are added. */
export function alertsFor(s: State): Alert[] {
  const out: Alert[] = [];
  const u = usage(s.readings, billPerDay(s.bill));
  if (u && u.hasForecast && s.settings.warning200 && u.forecast >= 200) {
    out.push({ id: `slab-${u.forecast}`, type: u.status === "Danger" ? "error" : "warning", title: u.status === "Danger" ? "Danger: you may reach {n} units" : "Careful: you may reach {n} units", text: "Cut AC use by 1 hour a day to stay under 200", when: "today", action: { label: "Open planner", href: "/planner" }, vars: { n: u.forecast } });
  }
  const planUnits = totalUnits(s.appliances);
  if (s.appliances.length > 0 && s.settings.warning200 && planUnits >= 200) {
    out.push({ id: `plan-${planUnits}`, type: status(0, planUnits) === "Danger" ? "error" : "warning", title: "Your appliance plan uses about {n} units", text: "That is over 200. Cut AC hours in the planner to stay under.", when: "today", action: { label: "Open planner", href: "/planner" }, vars: { n: planUnits } });
  }
  if (u && s.settings.photoReminder && u.daysLeft <= 14) {
    out.push({ id: `photo-${u.daysLeft}`, type: "info", title: "Time for a meter photo", text: "Reading day is in {n} days", when: "today", action: { label: "Take photo", href: "/camera?mode=meter&from=alerts" }, vars: { n: u.daysLeft } });
  }
  // Only warn when the Bill Check itself finds a problem (same rules as the Bill Check screen).
  const check = checkBill(s.scanned, s.readings, s.meterNumber || (s.guest ? METER_NUMBER : ""));
  if (s.scanned && check.failed.length > 0) {
    out.push({
      id: `check-${s.scanned.billingMonth}-${s.scanned.presentReading}`,
      type: "error",
      title: check.failed.length === 1 ? "Bill check found 1 problem" : "Bill check found {n} problems",
      text: "{m} bill",
      when: "recently",
      action: { label: "See check", href: "/bill/check" },
      vars: { m: s.scanned.billingMonth, n: check.failed.length },
    });
  }
  return out;
}
