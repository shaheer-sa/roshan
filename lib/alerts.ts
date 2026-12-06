import type { State } from "./store";
import { usage } from "./calc";

export type Alert = { id: string; type: "warning" | "info" | "error"; title: string; text: string; when: string; action?: { label: string; href: string }; vars?: Record<string, string | number> };

/** Alerts are built from the household's own data, so they change as readings are added. */
export function alertsFor(s: State): Alert[] {
  const out: Alert[] = [];
  const u = usage(s.readings);
  if (u && s.settings.warning200 && u.forecast >= 200) {
    out.push({ id: `slab-${u.forecast}`, type: u.status === "Danger" ? "error" : "warning", title: u.status === "Danger" ? "Danger: you may reach {n} units" : "Careful: you may reach {n} units", text: "Cut AC use by 1 hour a day to stay under 200", when: "today", action: { label: "Open planner", href: "/planner" }, vars: { n: u.forecast } });
  }
  if (u && s.settings.photoReminder && u.daysLeft <= 14) {
    out.push({ id: `photo-${u.daysLeft}`, type: "info", title: "Time for a meter photo", text: "Reading day is in {n} days", when: "today", action: { label: "Take photo", href: "/camera?mode=meter&from=alerts" }, vars: { n: u.daysLeft } });
  }
  if (s.scanned && s.scanned.presentReading !== latestPhoto(s)) {
    out.push({ id: `check-${s.scanned.presentReading}`, type: "error", title: "Bill check found 1 problem", text: "{m} bill", when: "recently", action: { label: "See check", href: "/bill/check" }, vars: { m: s.scanned.billingMonth } });
  }
  return out;
}
export function latestPhoto(s: State) {
  const photos = s.readings.filter((r) => r.source !== "bill");
  return photos.length ? photos[photos.length - 1].value : null;
}
