"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Pencil } from "lucide-react";
import { useStore } from "@/lib/store";
import { pad5 } from "@/lib/calc";
import { dateLabel, localDateInput, monthLabel, scannedBill } from "@/lib/data";
import { isValidReadingDate } from "@/lib/validation";
import { Banner, Button, TopBar } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { BarChart } from "@/components/gauge";

type Key = "meterNumber" | "presentReading" | "readingDate" | "billingMonth";
const labels: Record<Key, string> = {
  meterNumber: "Meter number",
  presentReading: "Present reading",
  readingDate: "Reading date",
  billingMonth: "Billing month",
};

function validate(k: Key, v: string): string {
  if (k === "meterNumber" && !/^\d{8}$/.test(v.trim())) return "Meter number has 8 digits.";
  if (k === "presentReading" && !/^\d{5}$/.test(v.trim())) return "Reading has 5 digits.";
  if (k === "billingMonth" && (v.trim().length < 3 || v.trim().length > 40)) return "Enter the billing month.";
  if (k === "readingDate") {
    const dt = isValidReadingDate(v);
    if (!dt.ok) return "Enter a valid date that is not in the future.";
  }
  return "";
}

function DetailsBody() {
  const router = useRouter();
  const params = useSearchParams();
  const manual = params.get("manual") === "1";
  const from = params.get("from");
  const backCamera = from ? `/camera?mode=bill&from=${encodeURIComponent(from)}` : "/camera?mode=bill";
  const { s, saveBillDetails } = useStore();
  const { t, dir } = useT();
  const base = s.scanned ?? { ...scannedBill(), checked: false };
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const [vals, setVals] = useState<Record<Key, string>>({
    meterNumber: manual ? (s.meterNumber || "") : base.meterNumber,
    presentReading: manual ? "" : pad5(base.presentReading),
    readingDate: manual ? localDateInput() : localDateInput(base.readingDate),
    billingMonth: manual ? monthLabel(new Date().toISOString()) : base.billingMonth,
  });
  const [unsure, setUnsure] = useState<Key | null>(manual || base.checked ? null : "presentReading");
  const [editing, setEditing] = useState<Key | "all" | null>(manual ? "all" : null);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [submitErr, setSubmitErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (manual) setEditing("all");
  }, [manual]);

  const isEditing = (k: Key) => editing === "all" || editing === k;

  const confirm = async () => {
    const errs: Partial<Record<Key, string>> = {};
    (Object.keys(vals) as Key[]).forEach((k) => {
      const e = validate(k, vals[k]);
      if (e) errs[k] = e;
    });
    setErrors(errs);
    if (Object.keys(errs).length) {
      setEditing("all");
      return;
    }

    setBusy(true);
    setSubmitErr("");
    try {
      const dt = isValidReadingDate(vals.readingDate);
      if (!dt.ok) {
        setErrors({ readingDate: "Enter a valid date that is not in the future." });
        setEditing("all");
        setBusy(false);
        return;
      }

      await saveBillDetails({
        meterNumber: vals.meterNumber.trim(),
        presentReading: Number(vals.presentReading.trim()),
        readingDate: dt.iso,
        billingMonth: vals.billingMonth.trim(),
        periodDays: base.periodDays,
      });
      if (!active.current) return;
      router.push("/bill/check");
    } catch (err) {
      if (!active.current) return;
      setSubmitErr(t(err instanceof Error ? err.message : "Could not save bill details."));
    } finally {
      if (active.current) setBusy(false);
    }
  };

  const backToCamera = () => {
    active.current = false;
    router.replace(backCamera);
  };

  return (
    <main className="screen" dir={dir}>
      <TopBar title={t("Check bill details")} back={backToCamera} />
      <div className="content">
        {!manual && (
          <div className="between card" style={{ padding: 12 }}>
            <div className="row">
              {s.pendingPhoto
                ? <img src={s.pendingPhoto} alt="Your bill photo" style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 8 }} />
                : <div style={{ width: 48, height: 48, borderRadius: 8, background: "var(--n-300)" }} />}
              <span className="t-small" style={{ fontWeight: 600 }}>{t("Bill photo")}</span>
            </div>
            <Button kind="link" onClick={backToCamera} disabled={busy}>{t("Retake")}</Button>
          </div>
        )}
        <section>
          <h2 className="t-h2">{manual ? t("Enter bill details") : t("Check what we read")}</h2>
          <p className="t-small sub">
            {manual
              ? t("Make sure these details match your bill before continuing.")
              : t("Simulated bill scan — check every field against your paper bill.")}
          </p>
        </section>
        {submitErr && <Banner type="error" title={submitErr} />}
        <section className="list">
          {(Object.keys(labels) as Key[]).map((k) => {
            const isUnsure = unsure === k;
            return (
              <div
                key={k}
                className="lrow"
                style={{
                  flexDirection: "column",
                  alignItems: "stretch",
                  gap: 6,
                  background: isUnsure ? "var(--careful-bg)" : undefined,
                  boxShadow: isUnsure ? "inset 0 0 0 2px var(--careful)" : undefined,
                }}
              >
                <div className="between">
                  <span className="t-small muted">{t(labels[k])}</span>
                  {!isEditing(k) && (
                    <button className="iconbtn" style={{ width: 36, height: 36 }} aria-label={t(labels[k])} onClick={() => setEditing(k)}>
                      <Pencil size={16} />
                    </button>
                  )}
                </div>
                {isEditing(k) ? (
                  <div className={`input ${errors[k] ? "error" : ""}`} style={{ height: 44 }}>
                    <input
                      aria-label={labels[k]}
                      type={k === "readingDate" ? "date" : "text"}
                      inputMode={k === "billingMonth" || k === "readingDate" ? undefined : "numeric"}
                      value={vals[k]}
                      onChange={(e) => {
                        setVals({ ...vals, [k]: e.target.value });
                        setErrors({ ...errors, [k]: "" });
                      }}
                    />
                  </div>
                ) : (
                  <button
                    style={{ textAlign: "left", fontSize: 16, fontWeight: 600 }}
                    onClick={() => isUnsure && setUnsure(null)}
                    aria-describedby={isUnsure ? `u-${k}` : undefined}
                  >
                    {k === "readingDate" ? dateLabel(`${vals[k]}T12:00:00Z`) : vals[k]}
                  </button>
                )}
                {errors[k] && <p className="help error">{t(errors[k]!)}</p>}
                {isUnsure && (
                  <div className="between">
                    <p id={`u-${k}`} className="t-caption" style={{ color: "var(--careful)", display: "flex", gap: 4, alignItems: "center" }}>
                      <AlertTriangle size={14} />
                      {t("Please check this value")}
                    </p>
                    <button className="chip" onClick={() => setUnsure(null)} style={{ minHeight: 36 }}>
                      <CheckCircle2 size={14} style={{ verticalAlign: -2, marginRight: 4 }} />
                      {t("It’s correct")}
                    </button>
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
        {unsure && (
          <p className="t-small" style={{ color: "var(--careful)", textAlign: "center" }} role="status">
            {t("Check the highlighted value to continue.")}
          </p>
        )}
        <Button onClick={confirm} disabled={!!unsure || busy} loading={busy}>
          {t("Confirm")}
        </Button>
        <Button kind="link" onClick={() => setEditing("all")} disabled={busy}>
          {t("Edit details")}
        </Button>
      </div>
    </main>
  );
}

// S6 Bill Details
function Details() {
  const { ready } = useStore();
  const { t, dir } = useT();
  const from = useSearchParams().get("from");
  const backCamera = from ? `/camera?mode=bill&from=${encodeURIComponent(from)}` : "/camera?mode=bill";
  if (!ready) {
    return (
      <main className="screen" dir={dir} aria-busy="true">
        <TopBar title={t("Check bill details")} back={backCamera} />
        <div className="content">
          <div className="skel" style={{ height: 72 }} />
          <div className="skel" style={{ height: 240 }} />
        </div>
      </main>
    );
  }
  return <DetailsBody />;
}

export default function Page() {
  return (
    <Suspense>
      <Details />
    </Suspense>
  );
}
