"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { useStore } from "@/lib/store";
import { BottomNav, Button, EmptyState, TopBar } from "@/components/ui";

const ur: Record<string, string> = {
  "Your bill": "آپ کا بل", "Tap any line to see what it means": "کسی بھی لائن پر ٹیپ کریں اور اس کا مطلب دیکھیں", "Bill charges": "بل کے چارجز",
  "Cost of electricity": "بجلی کی قیمت", FPA: "ایف پی اے", GST: "جی ایس ٹی", "Electricity Duty": "بجلی ڈیوٹی", "TV fee": "ٹی وی فیس", Total: "کل",
  "WHAT THIS CHARGE MEANS": "اس چارج کا مطلب", "Next charge": "اگلا چارج", "Check this bill": "یہ بل چیک کریں",
};

// S11 Bill Explorer
export default function BillExplorer() {
  const router = useRouter();
  const { s } = useStore();
  const [sel, setSel] = useState(1);
  const urdu = s.lang === "ur";
  const t = (x: string) => (urdu && ur[x]) || x;

  if (!s.bill) {
    return (
      <main className="screen">
        <TopBar title="Your bill" />
        <EmptyState icon={<FileText size={32} />} title="No bill added yet" text="Add your bill to see each charge explained in simple words."
          action={<Button onClick={() => router.push("/camera?mode=bill")}>Add bill</Button>} />
        <BottomNav />
      </main>
    );
  }
  const b = s.bill;
  const total = b.charges.reduce((x, c) => x + c.amount, 0);
  const c = b.charges[sel];
  const rs = (n: number) => (urdu ? `${n.toLocaleString("en-PK")} روپے` : `Rs ${n.toLocaleString("en-PK")}`);

  return (
    <main className="screen" dir={urdu ? "rtl" : "ltr"}>
      <TopBar title={t("Your bill")} />
      <div className={`content ${urdu ? "urdu" : ""}`}>
        <p className="t-small sub">{t("Tap any line to see what it means")}</p>
        <section className="list" style={{ padding: 8 }}>
          <p className="t-caption muted" style={{ padding: "4px 8px", letterSpacing: urdu ? 0 : 1 }}>{urdu ? b.month : b.month.toUpperCase()}</p>
          <p className="t-h2" style={{ padding: "0 8px 8px" }}>{t("Bill charges")}</p>
          {b.charges.map((ch, i) => (
            <button key={ch.key} className={`lrow ${i === sel ? "selected" : ""}`} aria-pressed={i === sel} onClick={() => setSel(i)}>
              <span>{t(ch.name)}</span><span style={{ fontWeight: 600 }}>{rs(ch.amount)}</span>
            </button>
          ))}
          <div className="lrow total"><span>{t("Total")}</span><span>{rs(total)}</span></div>
        </section>
        <section className="card" aria-live="polite">
          <p className="t-caption muted" style={{ letterSpacing: urdu ? 0 : 1 }}>{t("WHAT THIS CHARGE MEANS")}</p>
          <h2 className="t-h2" style={{ margin: "4px 0" }}>{c.full}</h2>
          <p className="t-body sub">{c.meaning}</p>
          <p className="t-small" style={{ marginTop: 8, fontWeight: 600 }}>This month: Rs {c.amount} ({c.change})</p>
          <Button kind="link" onClick={() => setSel((sel + 1) % b.charges.length)}>{t("Next charge")}</Button>
        </section>
      </div>
      <div className="controls">
        <Button onClick={() => router.push("/bill/check")}>{t("Check this bill")}</Button>
      </div>
      <BottomNav />
    </main>
  );
}
