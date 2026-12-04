"use client";
import ur from "./ur.json";
import { useStore } from "./store";

const dict = ur as Record<string, string>;

/** Returns t() for the current language. English strings are the keys. */
export function useT() {
  const { s } = useStore();
  const urdu = s.lang === "ur";
  const t = (en: string, vars?: Record<string, string | number>) => {
    let out = urdu ? dict[en] ?? en : en;
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
    return out;
  };
  return { t, urdu, dir: urdu ? ("rtl" as const) : ("ltr" as const) };
}
