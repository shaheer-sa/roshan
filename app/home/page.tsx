"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Camera, FilePlus2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { expectedBill, usage } from "@/lib/calc";
import { METER_NUMBER, timeLabel } from "@/lib/data";
import { Banner, BellButton, BottomNav, Button, EmptyState, StatusBadge } from "@/components/ui";
import { SlabGauge } from "@/components/gauge";
import { alertsFor } from "@/lib/alerts";
import { useT } from "@/lib/i18n";

// S4 Home Dashboard
export default function Home() {
  const { s, ready } = useStore();
  const router = useRouter();
  const { t, dir } = useT();
  const [hideBanner, setHideBanner] = useState(false);
  const u = usage(s.readings);
  const latest = s.readings[s.readings.length - 1];
  const daysOld = latest ? Math.floor((Date.now() - Date.parse(latest.date)) / 86400000) : 0;
  const unread = alertsFor(s).filter((a) => !s.dismissed.includes(a.id)).length;
  const initials = (s.fullName || (s.guest ? "Ali Raza" : "User"))
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "U";

  const header = (
    <header className="between" style={{ padding: "12px 16px", background: "white", borderBottom: "1px solid var(--n-300)" }}>
      <h1 className="t-h2">{t("Assalam o Alaikum")}</h1>
      <div className="row">
        <BellButton count={unread} />
        <Link href="/profile" aria-label="Profile" style={{ width: 36, height: 36, borderRadius: 18, background: "var(--primary-50)", color: "var(--primary-700)", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13 }}>{initials}</Link>
      </div>
    </header>
  );

  if (!ready) {
    return (
      <main className="screen" dir={dir} aria-busy="true">
        {header}
        <div className="content">
          <div className="skel" style={{ height: 210 }} />
          <div className="skel" style={{ height: 96 }} />
          <div className="grid2"><div className="skel" style={{ height: 72 }} /><div className="skel" style={{ height: 72 }} /></div>
        </div>
        <BottomNav />
      </main>
    );
  }

  if (!u) {
    return (
      <main className="screen" dir={dir}>
        {header}
        <EmptyState icon={<Camera size={32} />} title={t("No readings yet")} text={t("Take your first meter photo to see your units.")}
          action={<Button onClick={() => router.push("/camera?mode=meter")}><Camera size={20} />{t("Take meter photo")}</Button>} />
        <BottomNav />
      </main>
    );
  }

  const householdMeter = s.meterNumber || (s.guest ? METER_NUMBER : undefined);
  const bill = expectedBill(u.forecast, s.bill, householdMeter);
  return (
    <main className="screen" dir={dir}>
      {header}
      <div className="content">
        {daysOld > 7 ? (
          <Banner type="warning" title={t("Last updated {n} days ago", { n: daysOld })} onClick={() => router.push("/camera?mode=meter")}>
            {t("Take a new photo to keep your units correct.")}
          </Banner>
        ) : u.forecast >= 200 && !hideBanner && s.settings.warning200 ? (
          <Banner type={u.status === "Danger" ? "error" : "warning"} title={t("You may reach {n} units", { n: u.forecast })} onClose={() => setHideBanner(true)} onClick={() => router.push("/planner")}>
            {t("Plan your AC hours to stay under 200")}
          </Banner>
        ) : null}

        <section className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
          <SlabGauge used={u.used} status={u.status} label={t("units used")} />
          <StatusBadge status={u.status} />
          <p className="t-small" style={{ fontWeight: 600 }}>{t("{n} units left before 200", { n: u.left })}</p>
        </section>

        <section className="card">
          <p className="t-h1">{t("About {n} units expected", { n: u.forecast })}</p>
          <p className="t-caption muted">{t("could be {a}-{b}", { a: u.low, b: u.high })}</p>
          <Link href="/usage" className="t-small" style={{ color: "var(--primary-600)", fontWeight: 600, display: "inline-block", marginTop: 6, minHeight: 24 }}>{t("See usage ›")}</Link>
        </section>

        <div className="grid2">
          <div className="card" style={{ padding: 12 }}>
            <p className="t-caption muted">{t("Days to reading")}</p>
            <p className="t-h2">{u.daysLeft}</p>
          </div>
          <div className="card" style={{ padding: 12 }}>
            <p className="t-caption muted">{t("Expected bill")}</p>
            <p className="t-h2">{bill ? `Rs ${bill.toLocaleString("en-PK")}` : "-"}</p>
          </div>
        </div>

        <Button onClick={() => router.push("/camera?mode=meter")}><Camera size={20} />{t("Take meter photo")}</Button>
        <Button kind="secondary" onClick={() => router.push("/camera?mode=bill&from=home")}><FilePlus2 size={20} />{t("Add new bill")}</Button>
        {latest && <p className="t-caption muted" style={{ textAlign: "center" }}>{t("last photo: {time}", { time: timeLabel(latest.date) })}</p>}
      </div>
      <BottomNav />
    </main>
  );
}
