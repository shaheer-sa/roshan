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
  /** Rupee amounts look the same on every screen: "Rs 2,140" / "2,140 روپے". */
  const rs = (n: number) => (urdu ? `${Math.round(n).toLocaleString("en-PK")} روپے` : `Rs ${Math.round(n).toLocaleString("en-PK")}`);
  /** Words like "up Rs 40 from last month" are stored in English; translate them with their number. */
  const change = (text: string) => {
    const m = /^(up|down) Rs ([\d,]+) from last month$/.exec(text);
    if (m) return t(m[1] === "up" ? "up Rs {n} from last month" : "down Rs {n} from last month", { n: m[2] });
    return t(text);
  };
  return { t, rs, change, urdu, dir: urdu ? ("rtl" as const) : ("ltr" as const) };
}
