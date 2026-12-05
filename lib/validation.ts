import { z } from "zod";

export const APPLIANCE_TYPES = ["AC", "Fan", "Fridge", "Motor", "Iron", "Lights"] as const;
export const AC_SIZES = ["1 ton", "1.5 ton", "2 ton"] as const;
export const INVERTER_CHOICES = ["Yes", "No", "I don't know"] as const;
export const APP_TIMEZONE = "Asia/Karachi";

export const CANONICAL_KW: Record<(typeof APPLIANCE_TYPES)[number], number> = {
  AC: 0.4,
  Fan: 0.04,
  Fridge: 0.055,
  Motor: 0.746,
  Iron: 1.0,
  Lights: 0.008,
};

export const AC_SIZE_KW: Record<(typeof AC_SIZES)[number], number> = {
  "1 ton": 0.3,
  "1.5 ton": 0.4,
  "2 ton": 0.55,
};

export function resolveCanonicalAppliance(input: {
  type: (typeof APPLIANCE_TYPES)[number];
  size?: (typeof AC_SIZES)[number];
  inverter?: (typeof INVERTER_CHOICES)[number];
}) {
  if (input.type === "AC") {
    const size = input.size ?? "1.5 ton";
    const inv = input.inverter ?? "No";
    const kw = Number((AC_SIZE_KW[size] * (inv === "Yes" ? 0.7 : 1)).toFixed(3));
    const detail = inv === "Yes" ? "Inverter" : inv === "No" ? "Non-inverter" : "Typical";
    return { label: `AC ${size}`, detail, kw };
  }
  const label = input.type === "Motor" ? "Water motor" : input.type;
  return { label, detail: "1 unit", kw: CANONICAL_KW[input.type] };
}

export function getTodayDateInTimezone(now = new Date(), timeZone = APP_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isValidCalendarDateString(ymd: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Validates calendar dates (YYYY-MM-DD) and ISO-8601 timestamps against Asia/Karachi (PKT, UTC+5).
 * Rejects impossible calendar dates (e.g. 2026-02-30) and actual future dates/timestamps.
 */
export function isValidReadingDate(
  isoOrDate: string,
  now = new Date()
): { ok: true; iso: string } | { ok: false } {
  const trimmed = isoOrDate.trim();
  const todayPkt = getTodayDateInTimezone(now, APP_TIMEZONE);

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    if (!isValidCalendarDateString(trimmed)) return { ok: false };
    if (trimmed < "2000-01-01" || trimmed > todayPkt) return { ok: false };
    if (trimmed === todayPkt) {
      return { ok: true, iso: now.toISOString() };
    }
    return { ok: true, iso: new Date(`${trimmed}T12:00:00+05:00`).toISOString() };
  }

  // Require explicit timezone offset or Z on full timestamps so ambiguous dates are never shifted silently
  const isoMatch = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.exec(trimmed);
  if (!isoMatch || !isValidCalendarDateString(isoMatch[1])) return { ok: false };

  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return { ok: false };
  const minTs = Date.UTC(2000, 0, 1);
  // Allow only 60s clock skew — never +1 day into the future
  if (parsed < minTs || parsed > now.getTime() + 60_000) return { ok: false };

  const pktDate = getTodayDateInTimezone(new Date(parsed), APP_TIMEZONE);
  if (pktDate > todayPkt) return { ok: false };

  return { ok: true, iso: new Date(parsed).toISOString() };
}

export const signupSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
    password: z.string().min(8, "Password must be at least 8 characters.").max(128),
    fullName: z.string().trim().min(1, "Enter your name.").max(80).optional(),
    phone: z
      .union([z.string().trim().regex(/^03\d{9}$/, "Enter an 11-digit mobile number, e.g. 03001234567."), z.literal("")])
      .optional(),
    lang: z.enum(["en", "ur"]).optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
    password: z.string().min(1, "Enter your password.").max(128),
  })
  .strict();

export const readingCreateSchema = z
  .object({
    value: z.number().int("Reading must be a whole number.").min(0).max(99999),
    source: z.enum(["photo", "typed", "bill"]),
    readingDate: z.string().min(8).max(40).optional(),
  })
  .strict();

export const chargeSchema = z
  .object({
    key: z.string().trim().min(1).max(32),
    name: z.string().trim().min(1).max(80),
    full: z.string().trim().min(1).max(160),
    amount: z.number().finite().min(0).max(10000000),
    meaning: z.string().trim().max(500).default(""),
    change: z.string().trim().max(120).default(""),
  })
  .strict();

export const billCreateSchema = z
  .object({
    billingMonth: z.string().trim().min(3, "Enter the billing month.").max(40),
    meterNumber: z.string().trim().regex(/^\d{8}$/, "Meter number has 8 digits."),
    previousReading: z.number().int().min(0).max(99999).nullable().optional(),
    presentReading: z.number().int().min(0).max(99999),
    readingDate: z.string().trim().min(8).max(40),
    periodDays: z.number().int().min(1).max(90).default(30),
    charges: z.array(chargeSchema).max(20).optional(),
  })
  .strict()
  .refine((b) => b.previousReading == null || b.presentReading >= b.previousReading, {
    message: "Present reading cannot be lower than previous reading.",
    path: ["presentReading"],
  });

export const billCheckPatchSchema = z
  .object({
    billId: z.string().uuid(),
  })
  .strict();

export const applianceCreateSchema = z
  .object({
    type: z.enum(APPLIANCE_TYPES),
    size: z.enum(AC_SIZES).optional(),
    inverter: z.enum(INVERTER_CHOICES).optional(),
    count: z.number().int().min(1).max(50).default(1),
    hours: z.number().finite().min(0).max(24),
  })
  .strict();

export const appliancePlanPatchSchema = z
  .object({
    updates: z
      .array(
        z
          .object({
            id: z.string().uuid(),
            hours: z.number().finite().min(0).max(24),
          })
          .strict()
      )
      .min(1)
      .max(100),
  })
  .strict();

export const profilePatchSchema = z
  .object({
    fullName: z.string().trim().min(1).max(80).optional(),
    phone: z
      .union([
        z.string().trim().regex(/^03\d{9}$/, "Enter an 11-digit mobile number, e.g. 03001234567."),
        z.literal(""),
        z.null(),
      ])
      .optional(),
    meterNumber: z
      .union([
        z.string().trim().regex(/^\d{8}$/, "Meter number has 8 digits."),
        z.literal(""),
        z.null(),
      ])
      .optional(),
    resetHouseholdOnMeterChange: z.boolean().optional(),
    lang: z.enum(["en", "ur"]).optional(),
    onboarded: z.boolean().optional(),
    photoReminder: z.boolean().optional(),
    warning200: z.boolean().optional(),
    dismissAlertId: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

export const accountDeleteSchema = z
  .object({
    confirm: z.literal("DELETE"),
    password: z.string().min(1, "Enter your password to confirm.").max(128),
  })
  .strict();
