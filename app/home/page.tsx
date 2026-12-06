"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Camera, FilePlus2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { billPerDay, expectedBill, status, totalUnits, usage } from "@/lib/calc";
import { timeLabel } from "@/lib/data";
import { Banner, BellButton, BottomNav, Button, EmptyState, StatusBadge } from "@/components/ui";
import { SlabGauge } from "@/components/gauge";
import { alertsFor } from "@/lib/alerts";
import { useT } from "@/lib/i18n";

// S4 Home Dashboard
export default function Home() {
  const { s, ready } = useStore();
  const router = useRouter();
  const { t, rs, dir } = useT();
  const [hideBanner, setHideBanner] = useState(false);
  const [hidePlanBanner, setHidePlanBanner] = useState(false);
  // The saved appliance plan also warns on Home when it goes past 200 units
  // (one warning at a time: old photo, then the reading forecast, then the plan).
  const planUnits = totalUnits(s.appliances);
  const planStatus = status(0, planUnits);
  const planBanner =
    s.appliances.length > 0 && planUnits >= 200 && s.settings.warning200 && !hidePlanBanner ? (
      <Banner
        type={planStatus === "Danger" ? "error" : "warning"}
        title={t("Your appliance plan uses about {n} units", { n: planUnits })}
        onClose={() => setHidePlanBanner(true)}
        onClick={() => router.push("/planner")}
      >
        {t("That is over 200. Cut AC hours in the planner to stay under.")}
      </Banner>
    ) : null;
  const u = usage(s.readings, billPerDay(s.bill));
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
        <Link href="/profile" aria-label={t("Profile")} style={{ width: 36, height: 36, borderRadius: 18, background: "var(--primary-50)", color: "var(--primary-700)", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13 }}>{initials}</Link>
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
        {planBanner && <div style={{ padding: "16px 16px 0" }}>{planBanner}</div>}
        <EmptyState icon={<Camera size={32} />} title={t("No readings yet")} text={t("Take your first meter photo to see your units.")}
          action={
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <Button onClick={() => router.push("/camera?mode=meter&from=home")}><Camera size={20} />{t("Take meter photo")}</Button>
              <Button kind="secondary" onClick={() => router.push("/camera?mode=bill&from=home")}><FilePlus2 size={20} />{t("Add new bill")}</Button>
            </div>
          } />
        <BottomNav />
      </main>
    );
  }

  const bill = expectedBill(u.hasForecast ? u.forecast : null);
  return (
    <main className="screen" dir={dir}>
      {header}
      <div className="content">
        {daysOld > 7 ? (
          <Banner type="warning" title={t("Last updated {n} days ago", { n: daysOld })} onClick={() => router.push("/camera?mode=meter&from=home")}>
            {t("Take a new photo to keep your units correct.")}
          </Banner>
        ) : u.hasForecast && u.forecast >= 200 && !hideBanner && s.settings.warning200 ? (
          <Banner type={u.status === "Danger" ? "error" : "warning"} title={t("You may reach {n} units", { n: u.forecast })} onClose={() => setHideBanner(true)} onClick={() => router.push("/planner")}>
            {t("Plan your AC hours to stay under 200")}
          </Banner>
        ) : planBanner}

        <section className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
          <SlabGauge used={u.used} status={u.status} label={t("units used")} />
          <StatusBadge status={u.status} />
          <p className="t-small" style={{ fontWeight: 600 }}>{t("{n} units left before 200", { n: u.left })}</p>
        </section>

        <section className="card">
          {u.hasForecast ? (
            <>
              <p className="t-h1">{t("About {n} units expected", { n: u.forecast })}</p>
              <p className="t-caption muted">{t("could be {a}-{b}", { a: u.low, b: u.high })}</p>
            </>
          ) : (
            <>
              <p className="t-h2">{t("Forecast needs one more photo")}</p>
              <p className="t-caption muted">{t("Take a meter photo in a day or two to see your forecast.")}</p>
            </>
          )}
          <Link href="/usage" className="t-small" style={{ color: "var(--primary-600)", fontWeight: 600, display: "inline-block", marginTop: 6, minHeight: 24 }}>{t("See usage ›")}</Link>
        </section>

        <div className="grid2">
          <div className="card" style={{ padding: 12 }}>
            <p className="t-caption muted">{t("Days to reading")}</p>
            <p className="t-h2">{u.daysLeft}</p>
          </div>
          <div className="card" style={{ padding: 12 }}>
            <p className="t-caption muted">{t("Expected bill")}</p>
            <p className="t-h2">{bill ? rs(bill) : "-"}</p>
          </div>
        </div>

        <Button onClick={() => router.push("/camera?mode=meter&from=home")}><Camera size={20} />{t("Take meter photo")}</Button>
        <Button kind="secondary" onClick={() => router.push("/camera?mode=bill&from=home")}><FilePlus2 size={20} />{t("Add new bill")}</Button>
        {latest && (
          <p className="t-caption muted" style={{ textAlign: "center" }}>
            {latest.source === "bill" ? t("last bill reading: {time}", { time: timeLabel(latest.date) }) : t("last photo: {time}", { time: timeLabel(latest.date) })}
          </p>
        )}
      </div>
      <BottomNav />
    </main>
  );
}
