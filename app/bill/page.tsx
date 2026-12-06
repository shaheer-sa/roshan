"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, FileText } from "lucide-react";
import { useStore } from "@/lib/store";
import { pad5 } from "@/lib/calc";
import { BottomNav, Button, EmptyState, TopBar } from "@/components/ui";
import { useT } from "@/lib/i18n";

// S11 Bill Explorer
export default function BillExplorer() {
  const router = useRouter();
  const { s, ready } = useStore();
  const { t, rs, change, urdu, dir } = useT();
  const [sel, setSel] = useState(0);

  if (!ready) {
    return (
      <main className="screen" dir={dir} aria-busy="true">
        <TopBar title={t("Your bill")} />
        <div className="content">
          <div className="skel" style={{ height: 160 }} />
          <div className="skel" style={{ height: 120 }} />
        </div>
        <BottomNav />
      </main>
    );
  }

  if (!s.bill) {
    return (
      <main className="screen" dir={dir}>
        <TopBar title={t("Your bill")} />
        <EmptyState
          icon={<FileText size={32} />}
          title={t("No bill added yet")}
          text={t("Add your bill to see each charge explained in simple words.")}
          action={<Button onClick={() => router.push("/camera?mode=bill&from=bill")}>{t("Add bill")}</Button>}
        />
        <BottomNav />
      </main>
    );
  }

  const b = s.bill;
  const charges = b.charges ?? [];
  const total = charges.reduce((x, c) => x + c.amount, 0);
  const safeSel = sel < charges.length ? sel : 0;
  const c = charges[safeSel];

  return (
    <main className="screen" dir={dir}>
      <TopBar title={t("Your bill")} />
      <div className={`content ${urdu ? "urdu" : ""}`}>
        {charges.length === 0 ? (
          <section className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p className="t-caption muted" style={{ letterSpacing: urdu ? 0 : 1 }}>
              {urdu ? b.month : b.month.toUpperCase()}
            </p>
            <h2 className="t-h2">{t("Scanned bill saved")}</h2>
            <p className="t-small sub">
              {t("Meter number")}: <span className="num">{b.meterNumber}</span> · {t("Present reading")}:{" "}
              <span className="num">{pad5(b.presentReading)}</span>
            </p>
            <p className="t-small muted">{t("This scanned bill has no itemized charge breakdown yet.")}</p>
          </section>
        ) : (
          <>
            <p className="t-small sub">{t("Tap any line to see what it means")}</p>
            <section className="list" style={{ padding: 8 }}>
              <p className="t-caption muted" style={{ padding: "4px 8px", letterSpacing: urdu ? 0 : 1 }}>
                {urdu ? b.month : b.month.toUpperCase()}
              </p>
              <p className="t-h2" style={{ padding: "0 8px 8px" }}>{t("Bill charges")}</p>
              {charges.map((ch, i) => (
                <button
                  key={ch.key}
                  className={`lrow ${i === safeSel ? "selected" : ""}`}
                  aria-pressed={i === safeSel}
                  onClick={() => setSel(i)}
                >
                  <span>{t(ch.name)}</span>
                  <span style={{ fontWeight: 600 }}>{rs(ch.amount)}</span>
                </button>
              ))}
              <div className="lrow total">
                <span>{t("Total")}</span>
                <span>{rs(total)}</span>
              </div>
            </section>
            {c && (
              <section className="card" aria-live="polite">
                <p className="t-caption muted" style={{ letterSpacing: urdu ? 0 : 1 }}>{t("WHAT THIS CHARGE MEANS")}</p>
                <h2 className="t-h2" style={{ margin: "4px 0" }}>{t(c.full)}</h2>
                <p className="t-body sub">{t(c.meaning)}</p>
                <p className="t-small" style={{ marginTop: 8, fontWeight: 600 }}>
                  {t("This month: Rs {amount} ({change})", { amount: c.amount.toLocaleString("en-PK"), change: change(c.change) })}
                </p>
                <Button kind="link" onClick={() => setSel((safeSel + 1) % charges.length)}>
                  {t("Next charge")}
                </Button>
              </section>
            )}
          </>
        )}
      </div>
      <div className="controls">
        <Button onClick={() => router.push("/bill/check")}>{t("Check this bill")}</Button>
        <Button kind="secondary" onClick={() => router.push("/camera?mode=bill&from=bill")}>
          <FilePlus2 size={20} />
          {t("Add new bill")}
        </Button>
      </div>
      <BottomNav />
    </main>
  );
}
