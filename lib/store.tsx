"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  METER_NUMBER,
  sampleAppliances,
  sampleBill,
  sampleHistory,
  sampleReadings,
  roundHours,
  type Appliance,
  type Bill,
  type DraftBill,
  type HistoryMonth,
  type Reading,
} from "./data";
import { billDisagreesWithPhoto, estimateCharges, historyEntry, upsertHistory } from "./calc";
import { preferencePatch, visiblePreferences, removePreferenceWrite, type PreferenceQueue } from "./profile-preferences";

export type Lang = "en" | "ur";
export type ScannedBill = {
  id?: string;
  meterNumber: string;
  presentReading: number;
  readingDate: string;
  billingMonth: string;
  periodDays: number;
  checked: boolean;
};

export type State = {
  lang: Lang;
  onboarded: boolean;
  signedIn: boolean;
  guest: boolean;
  email: string;
  fullName: string;
  phone: string;
  meterNumber: string;
  readings: Reading[];
  bill: Bill | null;
  history: HistoryMonth[];
  scanned: ScannedBill | null;
  appliances: Appliance[];
  dismissed: string[];
  settings: { photoReminder: boolean; warning200: boolean };
  pendingPhoto: string | null;
  /** Simulated bill scan waiting for the user to check it. Never shown as a saved bill. */
  draftBill: DraftBill | null;
};

const GUEST_KEY = "roshan-guest-state-v1";
const PREFS_KEY = "roshan-prefs-v1";
const LEGACY_KEY = "roshan-state-v1";

function setGuestCookie(on: boolean) {
  if (typeof document === "undefined") return;
  document.cookie = on
    ? "roshan-guest=1; path=/; Max-Age=2592000; SameSite=Lax"
    : "roshan-guest=; path=/; Max-Age=0; SameSite=Lax";
}

function hasGuestCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((c) => c.trim().startsWith("roshan-guest=1"));
}

export const emptyBootState = (overrides?: Partial<State>): State => ({
  lang: "en",
  onboarded: false,
  signedIn: false,
  guest: false,
  email: "",
  fullName: "",
  phone: "",
  meterNumber: "",
  readings: [],
  bill: null,
  history: [],
  scanned: null,
  appliances: [],
  dismissed: [],
  settings: { photoReminder: true, warning200: true },
  pendingPhoto: null,
  draftBill: null,
  ...overrides,
});

export const guestSampleState = (overrides?: Partial<State>): State => ({
  lang: "en",
  onboarded: true,
  signedIn: false,
  guest: true,
  email: "",
  fullName: "Ali Raza",
  phone: "",
  meterNumber: METER_NUMBER,
  readings: sampleReadings(),
  bill: sampleBill(),
  history: sampleHistory(),
  scanned: null,
  appliances: sampleAppliances(),
  dismissed: [],
  settings: { photoReminder: true, warning200: true },
  pendingPhoto: null,
  draftBill: null,
  ...overrides,
});

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new Error("Network error. Check your connection and try again.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof body?.error === "string" ? body.error : "Request failed.");
  }
  return body as T;
}

type AddApplianceInput = {
  type: Appliance["type"];
  size?: "1 ton" | "1.5 ton" | "2 ton";
  inverter?: "Yes" | "No" | "I don't know";
  count?: number;
  hours: number;
};

type SaveBillInput = {
  billingMonth: string;
  meterNumber: string;
  previousReading?: number | null;
  presentReading: number;
  readingDate: string;
  periodDays: number;
  charges?: Bill["charges"];
};

type ProfilePatchInput = {
  fullName?: string;
  phone?: string | null;
  meterNumber?: string | null;
  resetHouseholdOnMeterChange?: boolean;
  lang?: Lang;
  onboarded?: boolean;
  photoReminder?: boolean;
  warning200?: boolean;
};

type Ctx = {
  s: State;
  ready: boolean;
  set: (patch: Partial<State> | ((s: State) => Partial<State>)) => void;
  refreshAuth: () => Promise<boolean>;
  enterGuest: () => void;
  logout: () => Promise<void>;
  updateProfile: (patch: ProfilePatchInput) => Promise<void>;
  addReading: (input: { value: number; source: "photo" | "typed" | "bill"; readingDate?: string }) => Promise<void>;
  saveBillDetails: (input: SaveBillInput) => Promise<ScannedBill>;
  verifyBillCheck: (billId: string) => Promise<void>;
  addAppliance: (input: AddApplianceInput) => Promise<Appliance>;
  removeAppliance: (id: string) => Promise<void>;
  savePlannerHours: (plan: Appliance[]) => Promise<void>;
  dismissAlert: (alertId: string) => Promise<void>;
  resetAll: (password?: string) => Promise<void>;
  startEmpty: () => Promise<void>;
};

const StoreContext = createContext<Ctx | null>(null);

function readPrefs(): { lang?: Lang; onboarded?: boolean } {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return {
      lang: parsed?.lang === "ur" ? "ur" : parsed?.lang === "en" ? "en" : undefined,
      onboarded: typeof parsed?.onboarded === "boolean" ? parsed.onboarded : undefined,
    };
  } catch {
    return {};
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<State>(() => emptyBootState());
  const [ready, setReady] = useState(false);

  // Guard against delayed async responses overwriting state after logout/account switch
  const sessionEpochRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const profileQueueRef = useRef<PreferenceQueue | null>(null);
  const dismissQueueRef = useRef<{ epoch: number; tail: Promise<void>; pending: string[] } | null>(null);

  const loadAuthenticatedState = useCallback(async (epoch: number): Promise<boolean> => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/state", { cache: "no-store", signal: controller.signal });
      if (epoch !== sessionEpochRef.current) return false;
      if (!res.ok) return false;
      const d = await res.json();
      if (epoch !== sessionEpochRef.current) return false;

      profileQueueRef.current = null;
      dismissQueueRef.current = null;
      setGuestCookie(false);
      try {
        localStorage.removeItem(LEGACY_KEY);
      } catch {
        // ignore
      }
      setS(
        emptyBootState({
          lang: d.lang === "ur" ? "ur" : "en",
          onboarded: Boolean(d.onboarded),
          signedIn: true,
          guest: false,
          email: d.user?.email ?? "",
          fullName: d.profile?.fullName ?? "Household User",
          phone: d.profile?.phone ?? "",
          meterNumber: d.profile?.meterNumber ?? "",
          readings: Array.isArray(d.readings) ? d.readings : [],
          bill: d.bill ?? null,
          history: Array.isArray(d.history) ? d.history : [],
          scanned: d.scanned ?? null,
          appliances: Array.isArray(d.appliances) ? d.appliances : [],
          dismissed: Array.isArray(d.dismissed) ? d.dismissed : [],
          settings: {
            photoReminder: d.settings?.photoReminder ?? true,
            warning200: d.settings?.warning200 ?? true,
          },
          pendingPhoto: null,
          draftBill: null,
        })
      );
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    const epoch = ++sessionEpochRef.current;
    (async () => {
      // Guest mode never needs the server: skip the /api/state round trip so screens load instantly.
      let guestSaved = false;
      try {
        guestSaved = hasGuestCookie() && Boolean(localStorage.getItem(GUEST_KEY));
      } catch {
        guestSaved = false;
      }
      const authed = guestSaved ? false : await loadAuthenticatedState(epoch);
      if (epoch !== sessionEpochRef.current) return;
      if (!authed) {
        const prefs = readPrefs();
        let loadedGuest: State | null = null;
        try {
          const rawGuest = localStorage.getItem(GUEST_KEY);
          if (rawGuest && hasGuestCookie()) {
            const parsed = JSON.parse(rawGuest);
            if (parsed?.guest === true) {
              loadedGuest = guestSampleState({
                ...parsed,
                signedIn: false,
                guest: true,
                pendingPhoto: null,
                draftBill: null,
              });
            }
          }
        } catch {
          loadedGuest = null;
        }
        if (loadedGuest) {
          setS(loadedGuest);
        } else {
          setS(
            emptyBootState({
              lang: prefs.lang ?? "en",
              onboarded: prefs.onboarded ?? false,
            })
          );
        }
      }
      if (epoch === sessionEpochRef.current) setReady(true);
    })();
    return () => {
      sessionEpochRef.current += 1;
      abortRef.current?.abort();
    };
  }, [loadAuthenticatedState]);

  useEffect(() => {
    document.documentElement.lang = s.lang === "ur" ? "ur" : "en";
    document.documentElement.dir = s.lang === "ur" ? "rtl" : "ltr";
  }, [s.lang]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ lang: s.lang, onboarded: s.onboarded }));
      if (s.guest && !s.signedIn) {
        const { pendingPhoto, draftBill, ...rest } = s;
        void pendingPhoto;
        void draftBill;
        localStorage.setItem(GUEST_KEY, JSON.stringify(rest));
      }
    } catch {
      /* storage full or blocked */
    }
  }, [s, ready]);

  const set = useCallback<Ctx["set"]>((patch) => {
    setS((prev) => ({ ...prev, ...(typeof patch === "function" ? patch(prev) : patch) }));
  }, []);

  const refreshAuth = useCallback(async () => {
    const epoch = ++sessionEpochRef.current;
    profileQueueRef.current = null;
    dismissQueueRef.current = null;
    setReady(false);
    setS((prev) => emptyBootState({ lang: prev.lang, onboarded: prev.onboarded }));
    const ok = await loadAuthenticatedState(epoch);
    if (epoch === sessionEpochRef.current) setReady(true);
    return ok;
  }, [loadAuthenticatedState]);

  const enterGuest = useCallback(() => {
    sessionEpochRef.current += 1;
    abortRef.current?.abort();
    profileQueueRef.current = null;
    dismissQueueRef.current = null;
    setGuestCookie(true);
    const prefs = readPrefs();
    let next: State | null = null;
    try {
      const raw = localStorage.getItem(GUEST_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          next = guestSampleState({
            ...parsed,
            lang: s.lang || prefs.lang || "en",
            onboarded: true,
            signedIn: false,
            guest: true,
            pendingPhoto: null,
            draftBill: null,
          });
        }
      }
    } catch {
      next = null;
    }
    const finalGuest = next ?? guestSampleState({ lang: s.lang || prefs.lang || "en", onboarded: true });
    setS(finalGuest);
    // The tap may come before the first load finished (slow phones); that load is cancelled above,
    // so mark the app ready here or every screen would stay on its loading skeleton.
    setReady(true);
  }, [s.lang]);

  const logout = useCallback(async () => {
    sessionEpochRef.current += 1;
    abortRef.current?.abort();
    profileQueueRef.current = null;
    dismissQueueRef.current = null;
    setGuestCookie(false);
    try {
      localStorage.removeItem(GUEST_KEY);
      localStorage.removeItem(LEGACY_KEY);
    } catch {
      // ignore
    }
    setS((prev) => emptyBootState({ lang: prev.lang, onboarded: prev.onboarded }));
    setReady(true);
    await fetch("/api/auth/logout", { method: "POST", cache: "no-store" }).catch(() => {});
  }, []);

  const updateProfile = useCallback<Ctx["updateProfile"]>(
    async (patch) => {
      const epoch = sessionEpochRef.current;
      if (!s.signedIn) {
        setS((prev) => ({
          ...prev,
          ...(patch.fullName !== undefined ? { fullName: patch.fullName } : {}),
          ...(patch.phone !== undefined ? { phone: patch.phone ?? "" } : {}),
          ...(patch.meterNumber !== undefined ? { meterNumber: patch.meterNumber ?? "" } : {}),
          ...(patch.resetHouseholdOnMeterChange
            ? { readings: [], bill: null, scanned: null, history: [], draftBill: null }
            : {}),
          ...(patch.lang !== undefined ? { lang: patch.lang } : {}),
          ...(patch.onboarded !== undefined ? { onboarded: patch.onboarded } : {}),
          settings: {
            photoReminder: patch.photoReminder ?? prev.settings.photoReminder,
            warning200: patch.warning200 ?? prev.settings.warning200,
          },
        }));
        return;
      }
      // Update the UI immediately, then serialize profile writes so rapid toggles
      // cannot arrive out of order. Keep confirmed values for failure rollback.
      let queue = profileQueueRef.current;
      if (!queue || queue.epoch !== epoch) {
        queue = {
          epoch,
          tail: Promise.resolve(),
          confirmed: { lang: s.lang, ...s.settings },
          pending: [],
        };
        profileQueueRef.current = queue;
      }
      const write = { patch: preferencePatch(patch) };
      queue.pending.push(write);
      const optimistic = write.patch;
      setS((prev) => ({
        ...prev,
        lang: optimistic.lang ?? prev.lang,
        settings: {
          photoReminder: optimistic.photoReminder ?? prev.settings.photoReminder,
          warning200: optimistic.warning200 ?? prev.settings.warning200,
        },
      }));
      const currentQueue = queue;
      const run = currentQueue.tail.then(async () => {
        if (epoch !== sessionEpochRef.current) return;
        try {
          const d = await apiJson<{
            profile: { fullName: string; phone: string; meterNumber: string };
            lang: Lang;
            onboarded: boolean;
            settings: { photoReminder: boolean; warning200: boolean };
            meterReset?: boolean;
          }>("/api/profile", {
            method: "PATCH",
            body: JSON.stringify(patch),
          });
          if (epoch !== sessionEpochRef.current) return;
          currentQueue.confirmed = { lang: d.lang, ...d.settings };
          removePreferenceWrite(currentQueue, write);
          const visible = visiblePreferences(currentQueue);
          setS((prev) => ({
            ...prev,
            fullName: d.profile.fullName,
            phone: d.profile.phone,
            meterNumber: d.profile.meterNumber,
            onboarded: d.onboarded,
            lang: visible.lang,
            settings: { photoReminder: visible.photoReminder, warning200: visible.warning200 },
            ...(d.meterReset ? { readings: [], bill: null, scanned: null, history: [] } : {}),
          }));
        } catch (error) {
          if (epoch !== sessionEpochRef.current) return;
          removePreferenceWrite(currentQueue, write);
          const visible = visiblePreferences(currentQueue);
          setS((prev) => ({
            ...prev,
            lang: optimistic.lang !== undefined ? visible.lang : prev.lang,
            settings: {
              photoReminder: optimistic.photoReminder !== undefined ? visible.photoReminder : prev.settings.photoReminder,
              warning200: optimistic.warning200 !== undefined ? visible.warning200 : prev.settings.warning200,
            },
          }));
          throw error; // Existing Profile/Alerts handlers show the translated error.
        }
      });
      currentQueue.tail = run.catch(() => {});
      await run;
    },
    [s.signedIn, s.lang, s.settings]
  );

  const addReading = useCallback<Ctx["addReading"]>(
    async (input) => {
      const epoch = sessionEpochRef.current;
      const date = input.readingDate ?? new Date().toISOString();
      if (!s.signedIn) {
        // Same rule as the database trigger: readings never go down over time.
        const ts = Date.parse(date);
        const before = s.readings.filter((r) => Date.parse(r.date) <= ts).sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
        const after = s.readings.filter((r) => Date.parse(r.date) > ts).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0];
        if (before && input.value < before.value) {
          throw new Error(`This is lower than your previous reading (${String(before.value).padStart(5, "0")}).`);
        }
        if (after && input.value > after.value) {
          throw new Error(`This is higher than a later reading (${String(after.value).padStart(5, "0")}).`);
        }
        setS((prev) => ({
          ...prev,
          readings: [...prev.readings, { value: input.value, date, source: input.source }].sort(
            (a, b) => Date.parse(a.date) - Date.parse(b.date)
          ),
          pendingPhoto: null,
        }));
        return;
      }
      const d = await apiJson<{ reading: Reading }>("/api/readings", {
        method: "POST",
        body: JSON.stringify({ value: input.value, source: input.source, readingDate: date }),
      });
      if (epoch !== sessionEpochRef.current) return;
      setS((prev) => ({
        ...prev,
        readings: [...prev.readings, d.reading].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)),
        pendingPhoto: null,
      }));
    },
    [s.signedIn]
  );

  const saveBillDetails = useCallback<Ctx["saveBillDetails"]>(
    async (input) => {
      const epoch = sessionEpochRef.current;
      const householdMeter = s.meterNumber || (!s.signedIn && s.guest ? METER_NUMBER : "");
      const meterMatches = !householdMeter || input.meterNumber === householdMeter;
      const previousReading = input.previousReading ?? null;
      const units = previousReading != null ? input.presentReading - previousReading : null;
      const priorCharges = s.bill && s.bill.meterNumber === input.meterNumber ? s.bill.charges : null;
      // Simulated OCR also "reads" the charge lines; they follow the same rules as Home's expected bill.
      const charges = input.charges ?? (units != null ? estimateCharges(units, priorCharges) : []);

      if (!s.signedIn) {
        const scanned: ScannedBill = {
          meterNumber: input.meterNumber,
          presentReading: input.presentReading,
          readingDate: input.readingDate,
          billingMonth: input.billingMonth,
          periodDays: input.periodDays,
          checked: true,
        };
        const bill: Bill = {
          month: input.billingMonth,
          meterNumber: input.meterNumber,
          previousReading,
          presentReading: input.presentReading,
          readingDate: input.readingDate,
          periodDays: input.periodDays,
          charges,
          isComplete: previousReading != null && charges.length > 0,
          checked: true,
        };
        setS((prev) => {
          if (!meterMatches) {
            // A bill for another meter is kept only for Bill Check; it never changes this household's numbers.
            return { ...prev, scanned, pendingPhoto: null, draftBill: null };
          }
          const ts = Date.parse(input.readingDate);
          const exists = prev.readings.some(
            (r) => r.source === "bill" && r.value === input.presentReading && Date.parse(r.date) === ts
          );
          const before = prev.readings.filter((r) => Date.parse(r.date) <= ts).sort((x, y) => Date.parse(y.date) - Date.parse(x.date))[0];
          const after = prev.readings.filter((r) => Date.parse(r.date) > ts).sort((x, y) => Date.parse(x.date) - Date.parse(y.date))[0];
          const inOrder = (!before || input.presentReading >= before.value) && (!after || input.presentReading <= after.value);
          const addBaseline = !exists && inOrder && !billDisagreesWithPhoto(prev.readings, input.presentReading, input.readingDate);
          const nextReadings = addBaseline
            ? [...prev.readings, { value: input.presentReading, date: input.readingDate, source: "bill" as const }].sort(
                (x, y) => Date.parse(x.date) - Date.parse(y.date)
              )
            : prev.readings;
          const nextHistory =
            units != null ? upsertHistory(prev.history, historyEntry(input.billingMonth, input.readingDate, units)) : prev.history;
          return { ...prev, bill, scanned, readings: nextReadings, history: nextHistory, pendingPhoto: null, draftBill: null };
        });
        return scanned;
      }
      const d = await apiJson<{
        bill: Bill;
        scanned: ScannedBill;
        reading?: Reading | null;
        readingInserted?: boolean;
        meterMatches?: boolean;
        history?: HistoryMonth[];
      }>("/api/bills", {
        method: "POST",
        body: JSON.stringify({ ...input, previousReading, charges }),
      });
      if (epoch !== sessionEpochRef.current) return d.scanned;
      setS((prev) => {
        const meterOk = d.meterMatches !== false;
        const nextReadings =
          meterOk && d.reading && !prev.readings.some((r) => r.id === d.reading!.id)
            ? [...prev.readings, d.reading].sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
            : prev.readings;
        return {
          ...prev,
          bill: meterOk ? d.bill : prev.bill,
          scanned: d.scanned,
          readings: nextReadings,
          history: meterOk && Array.isArray(d.history) ? d.history : prev.history,
          pendingPhoto: null,
          draftBill: null,
        };
      });
      return d.scanned;
    },
    [s.signedIn, s.meterNumber, s.guest, s.bill]
  );

  const verifyBillCheck = useCallback<Ctx["verifyBillCheck"]>(
    async (billId) => {
      if (!s.signedIn) return;
      await apiJson("/api/bills", {
        method: "PATCH",
        body: JSON.stringify({ billId }),
      });
    },
    [s.signedIn]
  );

  const addAppliance = useCallback<Ctx["addAppliance"]>(
    async (input) => {
      const epoch = sessionEpochRef.current;
      if (!s.signedIn) {
        const SIZE_KW: Record<string, number> = { "1 ton": 0.3, "1.5 ton": 0.4, "2 ton": 0.55 };
        const KW: Record<Appliance["type"], number> = {
          AC: 0.4,
          Fan: 0.04,
          Fridge: 0.055,
          Motor: 0.746,
          Iron: 1.0,
          Lights: 0.008,
        };
        let kw = KW[input.type];
        let detail = "1 unit";
        if (input.type === "AC") {
          const size = input.size ?? "1.5 ton";
          const inv = input.inverter ?? "No";
          kw = Number((SIZE_KW[size] * (inv === "Yes" ? 0.7 : 1)).toFixed(3));
          detail = inv === "Yes" ? "Inverter" : inv === "No" ? "Non-inverter" : "Typical";
        }
        const a: Appliance = {
          id: `${input.type}-${Date.now()}`,
          type: input.type,
          label: input.type === "AC" ? `AC ${input.size ?? "1.5 ton"}` : input.type === "Motor" ? "Water motor" : input.type,
          detail,
          count: input.count ?? 1,
          kw,
          hours: roundHours(input.hours),
        };
        setS((prev) => ({ ...prev, appliances: [...prev.appliances, a] }));
        return a;
      }
      const d = await apiJson<{ appliance: Appliance }>("/api/appliances", {
        method: "POST",
        body: JSON.stringify({ ...input, hours: roundHours(input.hours) }),
      });
      if (epoch !== sessionEpochRef.current) return d.appliance;
      setS((prev) => ({ ...prev, appliances: [...prev.appliances, d.appliance] }));
      return d.appliance;
    },
    [s.signedIn]
  );

  const removeAppliance = useCallback<Ctx["removeAppliance"]>(
    async (id) => {
      const epoch = sessionEpochRef.current;
      if (!s.signedIn) {
        setS((prev) => ({ ...prev, appliances: prev.appliances.filter((a) => a.id !== id) }));
        return;
      }
      await apiJson(`/api/appliances?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (epoch !== sessionEpochRef.current) return;
      setS((prev) => ({ ...prev, appliances: prev.appliances.filter((a) => a.id !== id) }));
    },
    [s.signedIn]
  );

  const savePlannerHours = useCallback<Ctx["savePlannerHours"]>(
    async (rawPlan) => {
      const epoch = sessionEpochRef.current;
      const plan = rawPlan.map((a) => ({ ...a, hours: roundHours(a.hours) }));
      if (!s.signedIn) {
        setS((prev) => ({ ...prev, appliances: plan }));
        return;
      }
      await apiJson("/api/appliances", {
        method: "PATCH",
        body: JSON.stringify({ updates: plan.map((a) => ({ id: a.id, hours: a.hours })) }),
      });
      if (epoch !== sessionEpochRef.current) return;
      setS((prev) => ({ ...prev, appliances: plan }));
    },
    [s.signedIn]
  );

  const dismissAlert = useCallback<Ctx["dismissAlert"]>(
    async (alertId) => {
      const epoch = sessionEpochRef.current;
      if (!s.signedIn) {
        setS((prev) => ({
          ...prev,
          dismissed: prev.dismissed.includes(alertId) ? prev.dismissed : [...prev.dismissed, alertId],
        }));
        return;
      }
      let queue = dismissQueueRef.current;
      if (!queue || queue.epoch !== epoch) {
        queue = { epoch, tail: Promise.resolve(), pending: [] };
        dismissQueueRef.current = queue;
      }
      if (!queue.pending.includes(alertId)) queue.pending.push(alertId);
      setS((prev) => ({
        ...prev,
        dismissed: prev.dismissed.includes(alertId) ? prev.dismissed : [...prev.dismissed, alertId],
      }));
      const currentQueue = queue;
      const run = currentQueue.tail.then(async () => {
        if (epoch !== sessionEpochRef.current) return;
        try {
          const d = await apiJson<{ dismissed: string[] }>("/api/profile", {
            method: "PATCH",
            body: JSON.stringify({ dismissAlertId: alertId }),
          });
          if (epoch !== sessionEpochRef.current) return;
          currentQueue.pending = currentQueue.pending.filter((id) => id !== alertId);
          setS((prev) => ({
            ...prev,
            dismissed: Array.from(new Set([...d.dismissed, ...currentQueue.pending])),
          }));
        } catch (error) {
          if (epoch !== sessionEpochRef.current) return;
          currentQueue.pending = currentQueue.pending.filter((id) => id !== alertId);
          setS((prev) => ({
            ...prev,
            dismissed: prev.dismissed.filter((id) => id !== alertId || currentQueue.pending.includes(id)),
          }));
          throw error;
        }
      });
      currentQueue.tail = run.catch(() => {});
      await run;
    },
    [s.signedIn]
  );

  const resetAll = useCallback<Ctx["resetAll"]>(
    async (password) => {
      if (s.signedIn) {
        await apiJson("/api/account", {
          method: "DELETE",
          body: JSON.stringify({ confirm: "DELETE", password: password ?? "" }),
        });
      }
      sessionEpochRef.current += 1;
      abortRef.current?.abort();
      profileQueueRef.current = null;
      dismissQueueRef.current = null;
      setGuestCookie(false);
      try {
        localStorage.removeItem(GUEST_KEY);
        localStorage.removeItem(LEGACY_KEY);
      } catch {
        /* ignore */
      }
      setS((prev) => emptyBootState({ lang: prev.lang }));
      setReady(true);
    },
    [s.signedIn]
  );

  const startEmpty = useCallback<Ctx["startEmpty"]>(async () => {
    const epoch = sessionEpochRef.current;
    if (s.signedIn) {
      await apiJson("/api/state", {
        method: "POST",
        body: JSON.stringify({ action: "reset" }),
      });
      if (epoch !== sessionEpochRef.current) return;
    }
    setS((prev) => ({
      ...prev,
      onboarded: true,
      readings: [],
      bill: null,
      history: [],
      scanned: null,
      appliances: [],
      dismissed: [],
      pendingPhoto: null,
      draftBill: null,
    }));
  }, [s.signedIn]);

  const value = useMemo(
    () => ({
      s,
      ready,
      set,
      refreshAuth,
      enterGuest,
      logout,
      updateProfile,
      addReading,
      saveBillDetails,
      verifyBillCheck,
      addAppliance,
      removeAppliance,
      savePlannerHours,
      dismissAlert,
      resetAll,
      startEmpty,
    }),
    [
      s,
      ready,
      set,
      refreshAuth,
      enterGuest,
      logout,
      updateProfile,
      addReading,
      saveBillDetails,
      verifyBillCheck,
      addAppliance,
      removeAppliance,
      savePlannerHours,
      dismissAlert,
      resetAll,
      startEmpty,
    ]
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
