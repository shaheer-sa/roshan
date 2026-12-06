"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChartColumn, Sun } from "lucide-react";
import { useStore } from "@/lib/store";
import { usage } from "@/lib/calc";
import { BottomNav, Button, EmptyState, TopBar } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { BarChart } from "@/components/gauge";

// S8 Usage History and Forecast
export default function Usage() {
  const router = useRouter();
  const { s, ready } = useStore();
  const { t, dir } = useT();
  const [view, setView] = useState<"month" | "year">("year");
  if (!ready) {
    return (
      <main className="screen" dir={dir} aria-busy="true">
        <TopBar title={t("Usage")} />
        <div className="content">
          <div className="skel" style={{ height: 200 }} />
          <div className="skel" style={{ height: 120 }} />
        </div>
        <BottomNav />
      </main>
    );
  }
  if (!s.history.length) {
    return (
      <main className="screen" dir={dir}>
        <TopBar title={t("Usage")} />
        <EmptyState icon={<ChartColumn size={32} />} title={t("No usage yet")} text={t("Your usage chart will appear after your first bill.")}
          action={<Button onClick={() => router.push("/camera?mode=bill&from=usage")}>{t("Add my bill")}</Button>} />
        <BottomNav />
      </main>
    );
  }
  const over = s.history.filter((m) => m.units > 200);
  const u = usage(s.readings);
  const days = s.readings.slice(1).map((r, i) => ({ label: new Date(r.date).getDate().toString(), units: r.value - s.readings[i].value }));
  return (
    <main className="screen" dir={dir}>
      <TopBar title={t("Usage")} />
      <div className="content">
        <div className="seg" role="group" aria-label={t("Period")}>
          <button aria-pressed={view === "month"} onClick={() => setView("month")}>{t("This month")}</button>
          <button aria-pressed={view === "year"} onClick={() => setView("year")}>{t("12 months")}</button>
        </div>
        <section className="card">
          {view === "year" ? <BarChart data={s.history} /> : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <p className="t-h2">{u ? t("{n} units so far", { n: u.used }) : t("No readings this month")}</p>
              {u && <p className="t-small sub">{t("About {n} expected by reading day", { n: u.forecast })}</p>}
              {days.length > 0 && <BarChart data={days} height={140} />}
            </div>
          )}
        </section>
        {view === "year" && over.length > 0 && (
          <section className="card row" style={{ alignItems: "flex-start", background: "var(--careful-bg)" }}>
            <Sun size={20} color="var(--careful)" style={{ flex: "none", marginTop: 2 }} />
            <div><p className="t-small" style={{ fontWeight: 600 }}>{t("Summer is your risky time")}</p>
              <p className="t-small sub">{t("{a} to {b} were over 200 units", { a: over[0].month.split(" ")[0], b: over[over.length - 1].month.split(" ")[0] })}</p></div>
          </section>
        )}
        <section className="list">
          {[...s.history].reverse().map((m) => (
            <div key={m.month} className="lrow">
              <span>{m.month}</span>
              <span style={{ fontWeight: 600, color: m.units > 200 ? "var(--careful)" : undefined }}>{t("{n} units", { n: m.units })}</span>
            </div>
          ))}
        </section>
      </div>
      <BottomNav />
    </main>
  );
}
