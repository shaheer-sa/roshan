"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Gauge, HelpCircle, XCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { pad5 } from "@/lib/calc";
import { METER_NUMBER, shortDate } from "@/lib/data";
import { Button, TopBar } from "@/components/ui";

type Check = { title: string; detail: string; result: "pass" | "fail" | "unknown"; bill?: string; photo?: string; photoDate?: string; note?: string };

// S12 Bill Check
export default function BillCheck() {
  const router = useRouter();
  const { s, ready } = useStore();
  const [loading, setLoading] = useState(true);
  useEffect(() => { const t = setTimeout(() => setLoading(false), 1500); return () => clearTimeout(t); }, []);

  const bill = useMemo(() => s.scanned ?? (s.bill ? { meterNumber: s.bill.meterNumber, presentReading: s.bill.presentReading, readingDate: s.bill.readingDate, billingMonth: s.bill.month, periodDays: s.bill.periodDays, checked: true } : null), [s.scanned, s.bill]);

  const { checks, extra } = useMemo(() => {
    if (!bill) return { checks: [] as Check[], extra: 0 };
    const photos = s.readings.filter((r) => r.source !== "bill");
    const near = photos
      .map((p) => ({ p, gap: Math.abs(Date.parse(p.date) - Date.parse(bill.readingDate)) }))
      .filter((x) => x.gap <= 3 * 86400000)
      .sort((a, b) => a.gap - b.gap)[0]?.p;
    const list: Check[] = [];
    list.push(bill.meterNumber === METER_NUMBER
      ? { title: "Meter number matches", detail: `${bill.meterNumber} on both images`, result: "pass" }
      : { title: "Meter number does not match", detail: `Bill ${bill.meterNumber} vs your meter ${METER_NUMBER}`, result: "fail" });
    let extra = 0;
    if (!near) {
      list.push({ title: "No meter photo from the reading date", detail: "Take a meter photo on reading day so we can compare.", result: "unknown" });
    } else if (bill.presentReading > near.value) {
      extra = bill.presentReading - near.value;
      list.push({ title: "Present reading does not match", detail: "", result: "fail", bill: pad5(bill.presentReading), photo: pad5(near.value), photoDate: shortDate(near.date), note: `The bill is ${extra} units higher than your meter photo.` });
    } else {
      list.push({ title: "Reading matches your photo", detail: `${pad5(bill.presentReading)} on the bill and ${pad5(near.value)} in your photo`, result: "pass" });
    }
    list.push(bill.periodDays <= 30
      ? { title: `Billing period is ${bill.periodDays} days`, detail: "Within the usual billing period", result: "pass" }
      : { title: `Billing period is ${bill.periodDays} days`, detail: "Longer than 30 days can push you over 200 units", result: "fail" });
    return { checks: list, extra };
  }, [bill, s.readings]);

  const failed = checks.filter((c) => c.result === "fail");
  const allPass = checks.length > 0 && checks.every((c) => c.result === "pass");

  return (
    <main className="screen">
      <TopBar title="Bill Check" back="/bill" />
      {loading || !ready ? (
        <div className="empty" role="status" aria-busy="true">
          <span className="spin" style={{ width: 40, height: 40, color: "var(--primary-600)" }} />
          <h2 className="t-h2">Checking your bill…</h2>
          <p className="t-body sub">Comparing the bill with your meter photo.</p>
        </div>
      ) : !bill ? (
        <div className="empty"><h2 className="t-h2">No bill to check</h2><p className="t-body sub">Add your bill first.</p>
          <div style={{ width: 280 }}><Button onClick={() => router.push("/camera?mode=bill")}>Add bill</Button></div></div>
      ) : (
        <>
          <div className="content">
            {allPass ? (
              <section className="card" style={{ background: "var(--safe-bg)", boxShadow: "inset 0 0 0 1.5px var(--safe)" }} role="status">
                <p className="t-h2" style={{ color: "var(--safe)", display: "flex", gap: 8, alignItems: "center" }}><CheckCircle2 />All checks passed</p>
                <p className="t-small sub">Your bill matches your meter photo. No complaint needed.</p>
              </section>
            ) : failed.length ? (
              <section className="card" style={{ background: "var(--danger)", color: "white" }} role="alert">
                <p className="t-h2">{extra > 0 ? `Your bill is ${extra} units too high` : `${failed.length} check${failed.length > 1 ? "s need" : " needs"} attention`}</p>
                {extra > 0 && <p className="t-small" style={{ opacity: 0.9 }}>Bill {pad5(bill.presentReading)} vs your photo {checks.find((c) => c.photo)?.photo}</p>}
              </section>
            ) : (
              <section className="card" style={{ background: "var(--primary-50)" }} role="status">
                <p className="t-h2">We could not check the reading</p>
                <p className="t-small sub">Take a meter photo on reading day next month.</p>
              </section>
            )}
            <section>
              <h2 className="t-h2">We checked {checks.length} details</h2>
              <p className="t-small sub">Your meter photo and bill were compared automatically.</p>
            </section>
            <section className="list">
              {checks.map((c, i) => (
                <div key={i} className="lrow" style={{ flexDirection: "column", alignItems: "stretch", gap: 8, background: c.result === "fail" ? "var(--danger-bg)" : undefined }}>
                  <div className="row" style={{ alignItems: "flex-start" }}>
                    {c.result === "pass" ? <CheckCircle2 size={20} color="var(--safe)" /> : c.result === "fail" ? <XCircle size={20} color="var(--danger)" /> : <HelpCircle size={20} color="var(--n-500)" />}
                    <div style={{ flex: 1 }}>
                      <p className="t-small" style={{ fontWeight: 600 }}>{c.title}</p>
                      {c.detail && <p className="t-caption muted">{c.detail}</p>}
                    </div>
                  </div>
                  {c.bill && (
                    <div className="row" style={{ background: "white", borderRadius: 8, padding: 10, justifyContent: "space-between" }}>
                      <div><p className="t-caption muted">Bill</p><p style={{ fontWeight: 700 }}>{c.bill}</p></div>
                      <div><p className="t-caption muted">Your photo</p><p style={{ fontWeight: 700 }}>{c.photo}</p></div>
                      <div style={{ textAlign: "center" }}><Gauge size={28} color="var(--n-700)" /><p className="t-caption muted">Photo, {c.photoDate}</p></div>
                    </div>
                  )}
                  {c.note && <p className="t-small" style={{ background: "white", borderRadius: 8, padding: 10 }}>{c.note}</p>}
                </div>
              ))}
            </section>
            {failed.length > 0 && <p className="t-caption muted">Your dated meter photo will be attached to the complaint as proof.</p>}
          </div>
          <div className="controls">
            {failed.length > 0 ? <Button onClick={() => router.push("/complaint")}>Start complaint</Button> : allPass ? <Button onClick={() => router.push("/home")}>Done</Button> : null}
            <Button kind="link" onClick={() => router.push("/bill")}>Back to bill</Button>
          </div>
        </>
      )}
    </main>
  );
}
