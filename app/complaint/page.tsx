"use client";
import { useMemo, useState } from "react";
import { FileText, Gauge } from "lucide-react";
import { useStore } from "@/lib/store";
import { checkBill, pad5 } from "@/lib/calc";
import { METER_NUMBER, dateLabel } from "@/lib/data";
import { Button, TopBar, useToast } from "@/components/ui";
import { useT } from "@/lib/i18n";

const problems = ["Wrong reading", "Wrong meter", "Too many days"];

// S13 Complaint Guide
export default function Complaint() {
  const { s } = useStore();
  const { t, dir } = useT();
  const toast = useToast();
  const bill = s.scanned;
  const expectedMeter = s.meterNumber || (s.guest ? METER_NUMBER : "");
  // Same result as the Bill Check screen: the photo nearest the bill's reading date, not just the latest one.
  const result = useMemo(() => checkBill(bill, s.readings, expectedMeter), [bill, s.readings, expectedMeter]);
  const photoReading = result.near;
  const photo = photoReading ? photoReading.value : null;
  const extra = result.extra;
  // The problem the check found is chosen for the user; they can still change it.
  const [problem, setProblem] = useState<string | null>(result.problems[0] ?? null);

  const text = () =>
    `Complaint: ${problem}. Meter number ${bill?.meterNumber ?? ""}. The ${bill?.billingMonth ?? ""} bill shows a present reading of ${bill ? pad5(bill.presentReading) : ""}, ` +
    `but my dated meter photo${photoReading ? ` from ${dateLabel(photoReading.date)}` : ""} shows ${photo !== null ? pad5(photo) : ""}${extra > 0 ? ` (${extra} units more on the bill)` : ""}. Please correct the bill.`;

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "Electricity bill complaint", text: text() });
      else { await navigator.clipboard.writeText(text()); toast.show(t("Complaint text copied. Paste it in WhatsApp or email."), "info"); }
    } catch { /* user closed the share sheet */ }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text()); toast.show(t("Complaint text copied.")); } catch { toast.show(t("Could not copy. Long-press to select the text."), "error"); }
  };

  const step = (n: number, title: string, children: React.ReactNode) => (
    <section className="card" style={{ display: "flex", gap: 12 }}>
      <span style={{ width: 28, height: 28, borderRadius: 14, background: "var(--primary-600)", color: "white", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 14, flex: "none" }}>{n}</span>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
        <h2 className="t-body" style={{ fontWeight: 600 }}>{title}</h2>{children}
      </div>
    </section>
  );

  return (
    <main className="screen" dir={dir}>
      <TopBar title={t("Make a complaint")} back="/bill/check" />
      <div className="content">
        {bill && extra > 0 && (
          <section className="card" style={{ background: "var(--danger-bg)" }}>
            <p className="t-small" style={{ fontWeight: 700 }}>{t("Reading mismatch found")}</p>
            <p className="t-small sub">{t("Bill reading {a} vs your photo {b}", { a: pad5(bill.presentReading), b: pad5(photo!) })}</p>
            <p className="t-small" style={{ color: "var(--danger)", fontWeight: 600 }}>{t("{n} units more", { n: extra })}</p>
          </section>
        )}
        {step(1, t("Choose the problem"), (
          <div className="row" style={{ flexWrap: "wrap" }}>
            {problems.map((p) => <button key={p} className="chip" aria-pressed={problem === p} onClick={() => setProblem(p)}>{t(p)}</button>)}
          </div>
        ))}
        {step(2, t("Your evidence"), (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <p className="t-small row"><Gauge size={16} />{t("Meter photo")}{photo !== null ? ` - ${pad5(photo)}` : ""}</p>
            <p className="t-small row"><FileText size={16} />{t("Bill")}, {bill?.billingMonth ?? s.bill?.month}</p>
          </div>
        ))}
        {step(3, t("Contact your DISCO"), <p className="t-small sub">{t("Call the helpline or visit your local office with this evidence")}</p>)}
        {step(4, t("Save your complaint number"), <p className="t-small sub">{t("Keep it for your records")}</p>)}
        <p className="t-caption muted">{t("Roshan does not send complaints for you; it prepares your evidence.")}</p>
      </div>
      <div className="controls">
        {!problem && <p className="t-small muted" style={{ textAlign: "center" }} role="status">{t("Choose a problem above to continue.")}</p>}
        <Button onClick={share} disabled={!problem}>{t("Share evidence")}</Button>
        <Button kind="secondary" onClick={copy} disabled={!problem}>{t("Copy complaint text")}</Button>
      </div>
      {toast.node}
    </main>
  );
}
