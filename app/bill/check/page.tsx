"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, Gauge, HelpCircle, XCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { checkBill, pad5 } from "@/lib/calc";
import { METER_NUMBER, shortDate } from "@/lib/data";
import { Button, EmptyState, TopBar } from "@/components/ui";
import { useT } from "@/lib/i18n";

// S12 Bill Check
export default function BillCheck() {
  const router = useRouter();
  const { s, ready, verifyBillCheck } = useStore();
  const { t, dir } = useT();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 400);
    return () => clearTimeout(timer);
  }, []);

  const bill = useMemo(
    () =>
      s.scanned ??
      (s.bill
        ? {
            id: s.bill.id,
            meterNumber: s.bill.meterNumber,
            presentReading: s.bill.presentReading,
            readingDate: s.bill.readingDate,
            billingMonth: s.bill.month,
            periodDays: s.bill.periodDays,
            checked: true,
          }
        : null),
    [s.scanned, s.bill]
  );

  useEffect(() => {
    if (ready && s.signedIn && bill?.id) {
      verifyBillCheck(bill.id).catch(() => {});
    }
  }, [ready, s.signedIn, bill?.id, verifyBillCheck]);

  const expectedMeter = s.meterNumber || (s.guest ? METER_NUMBER : "");
  // Same check as Complaint, Alerts and the server, so the numbers always agree.
  const { checks, extra, failed, allPass, meterMismatch } = useMemo(
    () => checkBill(bill, s.readings, expectedMeter),
    [bill, s.readings, expectedMeter]
  );

  return (
    <main className="screen" dir={dir}>
      <TopBar title={t("Bill Check")} back="/bill" />
      {loading || !ready ? (
        <div className="empty" role="status" aria-busy="true">
          <span className="spin" style={{ width: 40, height: 40, color: "var(--primary-600)" }} />
          <h2 className="t-h2">{t("Checking your bill…")}</h2>
          <p className="t-body sub">{t("Comparing the bill with your meter photo.")}</p>
        </div>
      ) : !bill ? (
        <EmptyState
          icon={<FileText size={32} />}
          title={t("No bill to check")}
          text={t("Add your bill first.")}
          action={<Button onClick={() => router.push("/camera?mode=bill&from=bill")}>{t("Add bill")}</Button>}
        />
      ) : (
        <>
          <div className="content">
            {meterMismatch ? (
              <section className="card" style={{ background: "var(--careful)", color: "white" }} role="alert">
                <p className="t-h2">{t("This bill belongs to a different meter")}</p>
                <p className="t-small" style={{ opacity: 0.95 }}>
                  {t("We can't check for overcharging with your household meter readings.")}
                </p>
              </section>
            ) : allPass ? (
              <section className="card" style={{ background: "var(--safe-bg)", boxShadow: "inset 0 0 0 1.5px var(--safe)" }} role="status">
                <p className="t-h2" style={{ color: "var(--safe)", display: "flex", gap: 8, alignItems: "center" }}>
                  <CheckCircle2 />
                  {t("All checks passed")}
                </p>
                <p className="t-small sub">{t("Your bill matches your meter photo. No complaint needed.")}</p>
              </section>
            ) : failed.length ? (
              <section className="card" style={{ background: "var(--danger)", color: "white" }} role="alert">
                <p className="t-h2">
                  {extra > 0 ? t("Your bill is {n} units too high", { n: extra }) : t("{n} checks need attention", { n: failed.length })}
                </p>
                {extra > 0 && (
                  <p className="t-small" style={{ opacity: 0.9 }}>
                    {t("Bill {a} vs your photo {b}", { a: pad5(bill.presentReading), b: checks.find((c) => c.photo)?.photo ?? "" })}
                  </p>
                )}
              </section>
            ) : (
              <section className="card" style={{ background: "var(--primary-50)" }} role="status">
                <p className="t-h2">{t("We could not check the reading")}</p>
                <p className="t-small sub">{t("Take a meter photo on reading day next month.")}</p>
              </section>
            )}
            <section>
              <h2 className="t-h2">{t("We checked {n} details", { n: checks.length })}</h2>
              <p className="t-small sub">{t("Your meter photo and bill were compared automatically.")}</p>
            </section>
            <section className="list">
              {checks.map((c, i) => (
                <div
                  key={i}
                  className="lrow"
                  style={{ flexDirection: "column", alignItems: "stretch", gap: 8, background: c.result === "fail" ? "var(--danger-bg)" : undefined }}
                >
                  <div className="row" style={{ alignItems: "flex-start" }}>
                    {c.result === "pass" ? (
                      <CheckCircle2 size={20} color="var(--safe)" />
                    ) : c.result === "fail" ? (
                      <XCircle size={20} color="var(--danger)" />
                    ) : (
                      <HelpCircle size={20} color="var(--n-500)" />
                    )}
                    <div style={{ flex: 1 }}>
                      <p className="t-small" style={{ fontWeight: 600 }}>{t(c.title, c.vars)}</p>
                      {c.detail && <p className="t-caption muted">{t(c.detail, c.vars)}</p>}
                    </div>
                  </div>
                  {c.bill && (
                    <div className="row" style={{ background: "white", borderRadius: 8, padding: 10, justifyContent: "space-between" }}>
                      <div>
                        <p className="t-caption muted">{t("Bill")}</p>
                        <p style={{ fontWeight: 700 }}>{c.bill}</p>
                      </div>
                      <div>
                        <p className="t-caption muted">{t("Your photo")}</p>
                        <p style={{ fontWeight: 700 }}>{c.photo}</p>
                      </div>
                      <div style={{ textAlign: "center" }}>
                        <Gauge size={28} color="var(--n-700)" />
                        <p className="t-caption muted">{t("Photo, {d}", { d: c.photoDate ? shortDate(c.photoDate) : "" })}</p>
                      </div>
                    </div>
                  )}
                  {c.note && <p className="t-small" style={{ background: "white", borderRadius: 8, padding: 10 }}>{t(c.note, c.vars)}</p>}
                </div>
              ))}
            </section>
            {meterMismatch ? (
              <p className="t-caption muted">{t("If the bill is for the wrong meter, contact your DISCO.")}</p>
            ) : failed.length > 0 ? (
              <p className="t-caption muted">{t("Your dated meter photo will be attached to the complaint as proof.")}</p>
            ) : null}
          </div>
          <div className="controls">
            {failed.length > 0 ? (
              <Button onClick={() => router.push("/complaint")}>{t("Start complaint")}</Button>
            ) : allPass ? (
              <Button onClick={() => router.replace("/home")}>{t("Done")}</Button>
            ) : null}
            <Button kind="link" onClick={() => router.replace("/bill")}>{t("Back to bill")}</Button>
          </div>
        </>
      )}
    </main>
  );
}
