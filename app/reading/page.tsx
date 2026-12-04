"use client";
import { Suspense, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, XCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { pad5, usage } from "@/lib/calc";
import { dateLabel, SAMPLE_UNSURE_DIGIT, timeLabel } from "@/lib/data";
import { Button, TopBar, useToast } from "@/components/ui";
import { useT } from "@/lib/i18n";

function ReadingScreen() {
  const router = useRouter();
  const manual = useSearchParams().get("manual") === "1";
  const { s, set } = useStore();
  const { t, dir } = useT();
  const toast = useToast();
  const bill = s.readings.find((r) => r.source === "bill");
  const last = s.readings[s.readings.length - 1];
  const now = useMemo(() => new Date().toISOString(), []);

  // The value read from the photo: the latest reading moved forward by the household's daily rate.
  const suggested = useMemo(() => {
    if (!last) return "";
    const u = usage(s.readings);
    const days = Math.max(1, (Date.now() - Date.parse(last.date)) / 86400000);
    return pad5(last.value + Math.max(1, Math.round((u?.perDay ?? 4) * days)));
  }, [last, s.readings]);

  const [digits, setDigits] = useState<string[]>(manual ? Array(5).fill("") : suggested.split(""));
  const [unsure, setUnsure] = useState<number | null>(manual ? null : SAMPLE_UNSURE_DIGIT);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  const value = digits.join("");
  const num = Number(value);
  const complete = /^\d{5}$/.test(value);
  const used = bill && complete ? num - bill.value : null;

  const edit = (i: number, v: string) => {
    const d = v.replace(/\D/g, "").slice(-1);
    const next = [...digits]; next[i] = d; setDigits(next); setError("");
    if (i === unsure) setUnsure(null);
    if (d && i < 4) boxes.current[i + 1]?.focus();
  };

  const confirm = () => {
    if (!complete) { setError(t("Enter all 5 digits of the reading.")); return; }
    if (last && num < last.value) { setError(t("This is lower than your last reading ({r}). Please check the digits.", { r: pad5(last.value) })); return; }
    const readings = [...s.readings, { value: num, date: now, source: manual ? ("typed" as const) : ("photo" as const) }];
    set({ readings, pendingPhoto: null });
    const u = usage(readings);
    setSaved(true);
    toast.show(t("Reading saved. {u} units used, {l} left before 200.", { u: u?.used ?? 0, l: u?.left ?? 0 }));
    setTimeout(() => router.push("/home"), 2000);
  };

  return (
    <main className="screen" dir={dir}>
      <TopBar title={t("Check the reading")} back="/camera?mode=meter" />
      <div className="content">
        {!manual && (
          <div className="row">
            {s.pendingPhoto
              ? <img src={s.pendingPhoto} alt="Your meter photo" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8 }} />
              : <div style={{ width: 56, height: 56, borderRadius: 8, background: "var(--n-300)" }} />}
            <p className="t-small sub">{t("Photo taken {time}", { time: timeLabel(now) })}</p>
          </div>
        )}
        <section className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <h2 className="t-h2">{manual ? t("Type your reading") : t("Is this your reading?")}</h2>
            <p className="t-small sub">{manual ? t("Type the 5 numbers next to kWh on your meter.") : t("We read this number from your photo. Check each digit.")}</p>
          </div>
          <div className="row" style={{ justifyContent: "center", gap: 8 }}>
            {digits.map((d, i) => (
              <input key={i} ref={(el) => { boxes.current[i] = el; }} value={d} inputMode="numeric" maxLength={1}
                aria-label={`Digit ${i + 1}${i === unsure ? ", not sure" : ""}`} onChange={(e) => edit(i, e.target.value)} onFocus={(e) => e.target.select()}
                onKeyDown={(e) => { if (e.key === "Backspace" && !digits[i] && i > 0) boxes.current[i - 1]?.focus(); }}
                style={{ width: 52, height: 64, textAlign: "center", fontSize: 32, fontWeight: 700, borderRadius: 10, outline: "none",
                  border: `2px solid ${error ? "var(--danger)" : i === unsure ? "var(--careful)" : "var(--n-300)"}`,
                  background: i === unsure ? "var(--careful-bg)" : "white" }} />
            ))}
          </div>
          {error ? (
            <p className="help error" role="alert" style={{ justifyContent: "center", textAlign: "center" }}><XCircle size={14} style={{ flex: "none" }} />{error}</p>
          ) : unsure !== null ? (
            <p className="t-caption" style={{ color: "var(--careful)", display: "flex", gap: 4, alignItems: "center", justifyContent: "center" }}>
              <AlertTriangle size={14} />{t("Not sure about the {d} digit. Tap it to fix.", { d: t(["1st", "2nd", "3rd", "4th", "5th"][unsure]) })}
            </p>
          ) : null}
        </section>
        {bill && (
          <section className="card t-small" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <p className="muted">{t("Last bill reading")}</p>
            <p style={{ fontWeight: 600 }}>{t("{r} on {d}", { r: pad5(bill.value), d: dateLabel(bill.date) })}</p>
          </section>
        )}
        {used !== null && used >= 0 && (
          <section className="card t-small" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <p style={{ fontWeight: 600 }}>{t("{n} units used since your last bill", { n: used })}</p>
            <p className="muted">{t("{n} units left before 200", { n: Math.max(0, 200 - used) })}</p>
          </section>
        )}
      </div>
      <div className="controls">
        <Button onClick={confirm} disabled={saved}>{t("Confirm")}</Button>
        <Button kind="secondary" onClick={() => router.push("/camera?mode=meter")}>{t("Retake photo")}</Button>
        {!manual && <Button kind="link" onClick={() => { setDigits(Array(5).fill("")); setUnsure(null); setError(""); router.replace("/reading?manual=1"); setTimeout(() => boxes.current[0]?.focus(), 50); }}>{t("Type it myself")}</Button>}
      </div>
      {toast.node}
    </main>
  );
}

// S7 Reading Confirmation
export default function Page() {
  return <Suspense><ReadingScreen /></Suspense>;
}
