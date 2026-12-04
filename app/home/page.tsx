"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Camera, FilePlus2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { expectedBill, usage } from "@/lib/calc";
import { timeLabel } from "@/lib/data";
import { Banner, BellButton, BottomNav, Button, EmptyState, StatusBadge } from "@/components/ui";
import { SlabGauge } from "@/components/gauge";
import { alertsFor } from "@/lib/alerts";

// S4 Home Dashboard
export default function Home() {
  const { s, ready } = useStore();
  const router = useRouter();
  const [hideBanner, setHideBanner] = useState(false);
  const u = usage(s.readings);
  const latest = s.readings[s.readings.length - 1];
  const daysOld = latest ? Math.floor((Date.now() - Date.parse(latest.date)) / 86400000) : 0;
  const unread = alertsFor(s).filter((a) => !s.dismissed.includes(a.id)).length;

  const header = (
    <header className="between" style={{ padding: "12px 16px", background: "white", borderBottom: "1px solid var(--n-300)" }}>
      <h1 className="t-h2">Assalam o Alaikum</h1>
      <div className="row">
        <BellButton count={unread} />
        <Link href="/profile" aria-label="Profile" style={{ width: 36, height: 36, borderRadius: 18, background: "var(--primary-50)", color: "var(--primary-700)", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13 }}>AR</Link>
      </div>
    </header>
  );

  if (!ready) {
    return (
      <main className="screen" aria-busy="true">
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
      <main className="screen">
        {header}
        <EmptyState icon={<Camera size={32} />} title="No readings yet" text="Take your first meter photo to see your units."
          action={<Button onClick={() => router.push("/camera?mode=meter")}><Camera size={20} />Take meter photo</Button>} />
        <BottomNav />
      </main>
    );
  }

  const bill = expectedBill(u.forecast, s.bill);
  return (
    <main className="screen">
      {header}
      <div className="content">
        {daysOld > 7 ? (
          <Banner type="warning" title={`Last updated ${daysOld} days ago`} onClick={() => router.push("/camera?mode=meter")}>
            Take a new photo to keep your units correct.
          </Banner>
        ) : u.forecast >= 200 && !hideBanner && s.settings.warning200 ? (
          <Banner type={u.status === "Danger" ? "error" : "warning"} title={`You may reach ${u.forecast} units`} onClose={() => setHideBanner(true)} onClick={() => router.push("/planner")}>
            Plan your AC hours to stay under 200
          </Banner>
        ) : null}

        <section className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
          <SlabGauge used={u.used} status={u.status} />
          <StatusBadge status={u.status} />
          <p className="t-small" style={{ fontWeight: 600 }}>{u.left} units left before 200</p>
        </section>

        <section className="card">
          <p className="t-h1">About {u.forecast} units expected</p>
          <p className="t-caption muted">could be {u.low}-{u.high}</p>
          <Link href="/usage" className="t-small" style={{ color: "var(--primary-600)", fontWeight: 600, display: "inline-block", marginTop: 6, minHeight: 24 }}>See usage ›</Link>
        </section>

        <div className="grid2">
          <div className="card" style={{ padding: 12 }}>
            <p className="t-caption muted">Days to reading</p>
            <p className="t-h2">{u.daysLeft}</p>
          </div>
          <div className="card" style={{ padding: 12 }}>
            <p className="t-caption muted">Expected bill</p>
            <p className="t-h2">{bill ? `Rs ${bill.toLocaleString("en-PK")}` : "-"}</p>
          </div>
        </div>

        <Button onClick={() => router.push("/camera?mode=meter")}><Camera size={20} />Take meter photo</Button>
        <Button kind="secondary" onClick={() => router.push("/camera?mode=bill")}><FilePlus2 size={20} />Add new bill</Button>
        {latest && <p className="t-caption muted" style={{ textAlign: "center" }}>last photo: {timeLabel(latest.date)}</p>}
      </div>
      <BottomNav />
    </main>
  );
}
