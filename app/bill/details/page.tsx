"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Pencil } from "lucide-react";
import { useStore, type ScannedBill } from "@/lib/store";
import { pad5 } from "@/lib/calc";
import { dateLabel, monthLabel, scannedBill } from "@/lib/data";
import { Button, TopBar } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { BarChart } from "@/components/gauge";

type Key = "meterNumber" | "presentReading" | "readingDate" | "billingMonth";
const labels: Record<Key, string> = { meterNumber: "Meter number", presentReading: "Present reading", readingDate: "Reading date", billingMonth: "Billing month" };

function validate(k: Key, v: string): string {
  if (k === "meterNumber" && !/^\d{8}$/.test(v)) return "Meter number has 8 digits.";
  if (k === "presentReading" && !/^\d{5}$/.test(v)) return "Reading has 5 digits.";
  if (k === "readingDate" && (isNaN(Date.parse(v)) || Date.parse(v) > Date.now() + 86400000)) return "Enter a date that is not in the future.";
  return "";
}

function Details() {
  const router = useRouter();
  const manual = useSearchParams().get("manual") === "1";
  const { s, set } = useStore();
  const { t, dir } = useT();
  const base = s.scanned ?? { ...scannedBill(), checked: false };
  const [vals, setVals] = useState<Record<Key, string>>({
    meterNumber: manual ? "" : base.meterNumber,
    presentReading: manual ? "" : pad5(base.presentReading),
    readingDate: (manual ? new Date().toISOString() : base.readingDate).slice(0, 10),
    billingMonth: manual ? monthLabel(new Date().toISOString()) : base.billingMonth,
  });
  const [unsure, setUnsure] = useState<Key | null>(manual || base.checked ? null : "presentReading");
  const [editing, setEditing] = useState<Key | "all" | null>(manual ? "all" : null);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (manual) setEditing("all"); }, [manual]);

  const isEditing = (k: Key) => editing === "all" || editing === k;
  const confirm = () => {
    const errs: Partial<Record<Key, string>> = {};
    (Object.keys(vals) as Key[]).forEach((k) => { const e = validate(k, vals[k]); if (e) errs[k] = e; });
    setErrors(errs);
    if (Object.keys(errs).length) { setEditing("all"); return; }
    const scanned: ScannedBill = {
      meterNumber: vals.meterNumber, presentReading: Number(vals.presentReading),
      readingDate: new Date(vals.readingDate).toISOString(), billingMonth: vals.billingMonth, periodDays: base.periodDays, checked: true,
    };
    setBusy(true);
    set({ scanned });
    router.push("/bill/check");
  };

  return (
    <main className="screen" dir={dir}>
      <TopBar title={t("Check bill details")} back="/camera?mode=bill" />
      <div className="content">
        {!manual && (
          <div className="between card" style={{ padding: 12 }}>
            <div className="row">
              {s.pendingPhoto
                ? <img src={s.pendingPhoto} alt="Your bill photo" style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 8 }} />
                : <div style={{ width: 48, height: 48, borderRadius: 8, background: "var(--n-300)" }} />}
              <span className="t-small" style={{ fontWeight: 600 }}>{t("Bill photo")}</span>
            </div>
            <Button kind="link" onClick={() => router.push("/camera?mode=bill")}>{t("Retake")}</Button>
          </div>
        )}
        <section>
          <h2 className="t-h2">{t("Check what we read")}</h2>
          <p className="t-small sub">{t("Make sure these details match your bill before continuing.")}</p>
        </section>
        <section className="list">
          {(Object.keys(labels) as Key[]).map((k) => {
            const isUnsure = unsure === k;
            return (
              <div key={k} className="lrow" style={{ flexDirection: "column", alignItems: "stretch", gap: 6, background: isUnsure ? "var(--careful-bg)" : undefined, boxShadow: isUnsure ? "inset 0 0 0 2px var(--careful)" : undefined }}>
                <div className="between">
                  <span className="t-small muted">{t(labels[k])}</span>
                  {!isEditing(k) && (
                    <button className="iconbtn" style={{ width: 36, height: 36 }} aria-label={t(labels[k])} onClick={() => setEditing(k)}><Pencil size={16} /></button>
                  )}
                </div>
                {isEditing(k) ? (
                  <div className={`input ${errors[k] ? "error" : ""}`} style={{ height: 44 }}>
                    <input aria-label={labels[k]} type={k === "readingDate" ? "date" : "text"} inputMode={k === "billingMonth" || k === "readingDate" ? undefined : "numeric"}
                      value={vals[k]} onChange={(e) => { setVals({ ...vals, [k]: e.target.value }); setErrors({ ...errors, [k]: "" }); }} />
                  </div>
                ) : (
                  <button style={{ textAlign: "left", fontSize: 16, fontWeight: 600 }} onClick={() => isUnsure && setUnsure(null)} aria-describedby={isUnsure ? `u-${k}` : undefined}>
                    {k === "readingDate" ? dateLabel(vals[k]) : vals[k]}
                  </button>
                )}
                {errors[k] && <p className="help error">{errors[k]}</p>}
                {isUnsure && (
                  <div className="between">
                    <p id={`u-${k}`} className="t-caption" style={{ color: "var(--careful)", display: "flex", gap: 4, alignItems: "center" }}><AlertTriangle size={14} />{t("Please check this value")}</p>
                    <button className="chip" onClick={() => setUnsure(null)} style={{ minHeight: 36 }}><CheckCircle2 size={14} style={{ verticalAlign: -2, marginRight: 4 }} />{t("It’s correct")}</button>
                  </div>
                )}
              </div>
            );
          })}
        </section>
        {s.history.length > 0 && (
          <section className="card">
            <p className="t-small" style={{ fontWeight: 600, marginBottom: 8 }}>{t("Last 12 months")}</p>
            <BarChart data={s.history} height={140} />
          </section>
        )}
      </div>
      <div className="controls">
        {unsure && <p className="t-small" style={{ color: "var(--careful)", textAlign: "center" }} role="status">{t("Check the highlighted value to continue.")}</p>}
        <Button onClick={confirm} disabled={!!unsure} loading={busy}>{t("Confirm")}</Button>
        <Button kind="link" onClick={() => setEditing("all")}>{t("Edit details")}</Button>
      </div>
    </main>
  );
}

// S6 Bill Details
export default function Page() {
  return <Suspense><Details /></Suspense>;
}
