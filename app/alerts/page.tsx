"use client";
import Link from "next/link";
import { Bell, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { alertsFor } from "@/lib/alerts";
import { Banner, EmptyState, Switch, TopBar } from "@/components/ui";
import { useT } from "@/lib/i18n";

// S14 Alerts
export default function Alerts() {
  const { s, set } = useStore();
  const { t, dir } = useT();
  const list = alertsFor(s).filter((a) => !s.dismissed.includes(a.id));
  return (
    <main className="screen" dir={dir}>
      <TopBar title={t("Alerts")} back="/home" />
      <div className="content">
        {list.length === 0 ? (
          <EmptyState icon={<Bell size={32} />} title={t("No alerts yet")} text={t("We'll warn you before you reach 200 units.")} />
        ) : list.map((a) => (
          <div key={a.id} style={{ position: "relative" }}>
            <Banner type={a.type} title={t(a.title, a.vars)}>
              <p>{t(a.text, a.vars)}</p>
              <div className="between" style={{ marginTop: 6 }}>
                <span className="t-caption muted">{t(a.when)}</span>
                {a.action && <Link href={a.action.href} className="t-small" style={{ color: "var(--primary-600)", fontWeight: 600 }}>{t(a.action.label)}</Link>}
              </div>
            </Banner>
            <button className="iconbtn" aria-label={t("Dismiss alert")} style={{ position: "absolute", top: 0, right: 0, width: 40, height: 40 }}
              onClick={() => set({ dismissed: [...s.dismissed, a.id] })}><X size={18} /></button>
          </div>
        ))}
        <section className="list" style={{ marginTop: 8 }}>
          <p className="t-small muted" style={{ padding: "12px 16px 0", fontWeight: 600 }}>{t("Alert settings")}</p>
          <div className="lrow"><span>{t("Meter photo reminder")}</span><Switch label={t("Meter photo reminder")} on={s.settings.photoReminder} onChange={(v) => set({ settings: { ...s.settings, photoReminder: v } })} /></div>
          <div className="lrow"><span>{t("200-unit warning")}</span><Switch label={t("200-unit warning")} on={s.settings.warning200} onChange={(v) => set({ settings: { ...s.settings, warning200: v } })} /></div>
        </section>
      </div>
    </main>
  );
}
