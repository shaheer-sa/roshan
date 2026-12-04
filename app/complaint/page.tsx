"use client";
import { useState } from "react";
import { FileText, Gauge } from "lucide-react";
import { useStore } from "@/lib/store";
import { pad5 } from "@/lib/calc";
import { latestPhoto } from "@/lib/alerts";
import { Button, TopBar, useToast } from "@/components/ui";

const problems = ["Wrong reading", "Wrong meter", "Too many days"];

// S13 Complaint Guide
export default function Complaint() {
  const { s } = useStore();
  const toast = useToast();
  const [problem, setProblem] = useState<string | null>(null);
  const bill = s.scanned;
  const photo = latestPhoto(s);
  const extra = bill && photo !== null ? bill.presentReading - photo : 0;

  const text = () =>
    `Complaint: ${problem}. Meter number ${bill?.meterNumber ?? ""}. The ${bill?.billingMonth ?? ""} bill shows a present reading of ${bill ? pad5(bill.presentReading) : ""}, ` +
    `but my dated meter photo shows ${photo !== null ? pad5(photo) : ""}${extra > 0 ? ` (${extra} units more on the bill)` : ""}. Please correct the bill.`;

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "Electricity bill complaint", text: text() });
      else { await navigator.clipboard.writeText(text()); toast.show("Complaint text copied. Paste it in WhatsApp or email.", "info"); }
    } catch { /* user closed the share sheet */ }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text()); toast.show("Complaint text copied."); } catch { toast.show("Could not copy. Long-press to select the text.", "error"); }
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
    <main className="screen">
      <TopBar title="Make a complaint" back="/bill/check" />
      <div className="content">
        {bill && extra > 0 && (
          <section className="card" style={{ background: "var(--danger-bg)" }}>
            <p className="t-small" style={{ fontWeight: 700 }}>Reading mismatch found</p>
            <p className="t-small sub">Bill reading {pad5(bill.presentReading)} vs your photo {pad5(photo!)}</p>
            <p className="t-small" style={{ color: "var(--danger)", fontWeight: 600 }}>{extra} units more</p>
          </section>
        )}
        {step(1, "Choose the problem", (
          <div className="row" style={{ flexWrap: "wrap" }}>
            {problems.map((p) => <button key={p} className="chip" aria-pressed={problem === p} onClick={() => setProblem(p)}>{p}</button>)}
          </div>
        ))}
        {step(2, "Your evidence", (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <p className="t-small row"><Gauge size={16} />Meter photo{photo !== null ? `, reading ${pad5(photo)}` : ""}</p>
            <p className="t-small row"><FileText size={16} />Bill, {bill?.billingMonth ?? s.bill?.month}</p>
          </div>
        ))}
        {step(3, "Contact your DISCO", <p className="t-small sub">Call the helpline or visit your local office with this evidence.</p>)}
        {step(4, "Save your complaint number", <p className="t-small sub">Keep it for your records.</p>)}
        <p className="t-caption muted">Roshan does not send complaints for you; it prepares your evidence.</p>
      </div>
      <div className="controls">
        {!problem && <p className="t-small muted" style={{ textAlign: "center" }} role="status">Choose a problem above to continue.</p>}
        <Button onClick={share} disabled={!problem}>Share evidence</Button>
        <Button kind="secondary" onClick={copy} disabled={!problem}>Copy complaint text</Button>
      </div>
      {toast.node}
    </main>
  );
}
