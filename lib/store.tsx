"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  sampleAppliances, sampleBill, sampleHistory, sampleReadings,
  type Appliance, type Bill, type HistoryMonth, type Reading,
} from "./data";

export type Lang = "en" | "ur";
export type ScannedBill = {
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
  phone: string;
  readings: Reading[];
  bill: Bill | null;
  history: HistoryMonth[];
  scanned: ScannedBill | null;
  appliances: Appliance[];
  dismissed: string[];
  settings: { photoReminder: boolean; warning200: boolean };
  pendingPhoto: string | null;
};

const KEY = "roshan-state-v1";
export const initialState = (): State => ({
  lang: "en",
  onboarded: false,
  signedIn: false,
  guest: false,
  phone: "",
  readings: sampleReadings(),
  bill: sampleBill(),
  history: sampleHistory(),
  scanned: null,
  appliances: sampleAppliances(),
  dismissed: [],
  settings: { photoReminder: true, warning200: true },
  pendingPhoto: null,
});
const emptyState = (): State => ({
  ...initialState(),
  readings: [],
  bill: null,
  history: [],
  appliances: [],
});

type Ctx = {
  s: State;
  ready: boolean;
  set: (patch: Partial<State> | ((s: State) => Partial<State>)) => void;
  resetAll: () => void;
  startEmpty: () => void;
};
const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<State>(initialState);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setS({ ...initialState(), ...JSON.parse(raw) });
    } catch { /* first visit or storage blocked */ }
    setReady(true);
  }, []);

  useEffect(() => {
    document.documentElement.lang = s.lang === "ur" ? "ur" : "en";
    document.documentElement.dir = s.lang === "ur" ? "rtl" : "ltr";
  }, [s.lang]);

  useEffect(() => {
    if (!ready) return;
    try {
      const { pendingPhoto, ...rest } = s; // photos are not kept between visits
      void pendingPhoto;
      localStorage.setItem(KEY, JSON.stringify(rest));
    } catch { /* storage full or blocked */ }
  }, [s, ready]);

  const set = useCallback<Ctx["set"]>((patch) => {
    setS((prev) => ({ ...prev, ...(typeof patch === "function" ? patch(prev) : patch) }));
  }, []);
  const resetAll = useCallback(() => {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    setS(initialState());
  }, []);
  const startEmpty = useCallback(() => setS((p) => ({ ...emptyState(), lang: p.lang, onboarded: true, signedIn: p.signedIn, guest: p.guest })), []);

  const value = useMemo(() => ({ s, ready, set, resetAll, startEmpty }), [s, ready, set, resetAll, startEmpty]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
