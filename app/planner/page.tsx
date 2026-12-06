"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plug, Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { applianceUnits, status, totalUnits } from "@/lib/calc";
import type { Appliance } from "@/lib/data";
import { BottomNav, Button, Dialog, EmptyState, StatusBadge, TopBar, useToast } from "@/components/ui";
import { useT } from "@/lib/i18n";

const HOURS = ["6 PM", "7 PM", "8 PM", "9 PM", "10 PM", "11 PM", "12 AM", "1 AM", "2 AM", "3 AM", "4 AM", "5 AM"];

// S10 Appliance Planner
export default function Planner() {
  const router = useRouter();
  const { s, ready, savePlannerHours } = useStore();
  const { t, dir, urdu } = useT();
  const toast = useToast();
  const [plan, setPlan] = useState<Appliance[]>(s.appliances);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmOver, setConfirmOver] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; startX: number; startH: number } | null>(null);
  const active = useRef(false);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (exitTimer.current !== null) clearTimeout(exitTimer.current);
    };
  }, []);
  const backToAppliances = () => {
    active.current = false;
    if (exitTimer.current !== null) clearTimeout(exitTimer.current);
    router.replace("/appliances");
  };

  useEffect(() => {
    if (ready) setPlan(s.appliances);
  }, [ready, s.appliances]);

  const total = totalUnits(plan);
  const st = status(0, total);
  const setHours = (id: string, h: number) =>
    setPlan((p) => p.map((a) => (a.id === id ? { ...a, hours: Math.max(0, Math.min(24, Math.round(h * 2) / 2)) } : a)));

  const onDown = (e: React.PointerEvent, a: Appliance) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: a.id, startX: e.clientX, startH: a.hours };
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !track.current) return;
    const perHour = track.current.clientWidth / 12;
    // In Urdu the blocks grow from the right, so dragging left adds time.
    const dx = (e.clientX - drag.current.startX) * (urdu ? -1 : 1);
    setHours(drag.current.id, drag.current.startH + dx / perHour);
  };
  // Saving a plan that goes past 200 units asks first (prevent errors), when the 200-unit warning is on.
  const requestSave = () => {
    if (s.settings.warning200 && totalUnits(plan) >= 200) setConfirmOver(true);
    else void save();
  };
  const save = async () => {
    setConfirmOver(false);
    setBusy(true);
    try {
      await savePlannerHours(plan);
      if (!active.current) return;
      setSaved(true);
      toast.show(totalUnits(plan) >= 200 ? t("Plan saved. It goes over 200 units.") : t("Plan saved"), totalUnits(plan) >= 200 ? "info" : "success");
      // Return to the screen the planner belongs to (same place the back arrow goes).
      exitTimer.current = setTimeout(() => { if (active.current) router.replace("/appliances"); }, 900);
    } catch (err) {
      if (!active.current) return;
      toast.show(t(err instanceof Error ? err.message : "Could not save plan."), "error");
    } finally {
      if (active.current) setBusy(false);
    }
  };

  if (!ready) {
    return (
      <main className="screen" dir={dir} aria-busy="true">
        <TopBar title={t("Plan your day")} back={backToAppliances} />
        <div className="content">
          <div className="skel" style={{ height: 96 }} />
          <div className="skel" style={{ height: 180 }} />
        </div>
        <BottomNav />
      </main>
    );
  }

  if (!plan.length) {
    return (
      <main className="screen" dir={dir}>
        <TopBar title={t("Plan your day")} back={backToAppliances} />
        <EmptyState
          icon={<Plug size={32} />}
          title={t("No appliances yet")}
          text={t("Add appliances first to plan their hours.")}
          action={<Button onClick={() => router.replace("/appliances")}>{t("Add appliance")}</Button>}
        />
        <BottomNav />
      </main>
    );
  }

  return (
    <main className="screen" dir={dir}>
      <TopBar title={t("Plan your day")} back={backToAppliances} />
      <div className="content">
        <section className="card between" aria-live="polite">
          <div>
            <p className="t-caption muted">{t("Expected usage")}</p>
            <p className="t-h1">{t("About {n} units", { n: total })}</p>
          </div>
          <StatusBadge status={st} />
        </section>
        <section className="card" style={{ padding: 12 }}>
          <div className="row" style={{ marginInlineStart: 92, justifyContent: "space-between" }} aria-hidden>
            {HOURS.filter((_, i) => i % 2 === 0).map((h) => (
              <span key={h} className="t-caption muted" style={{ fontSize: 10 }}>{t(h)}</span>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }} onPointerMove={onMove} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
            {plan.map((a) => {
              const shown = Math.min(12, a.hours);
              return (
                <div key={a.id} className="row" style={{ gap: 8 }}>
                  <span className="t-caption" style={{ width: 84, fontWeight: 600 }}>{t(a.label)}</span>
                  <div ref={a.id === plan[0].id ? track : undefined} style={{ flex: 1, height: 36, background: "var(--n-100)", borderRadius: 8, position: "relative" }}>
                    <div style={{ position: "absolute", insetInlineStart: 0, top: 0, bottom: 0, width: `${(shown / 12) * 100}%`, minWidth: 40, background: a.type === "AC" ? "var(--primary-600)" : "var(--primary-50)", color: a.type === "AC" ? "white" : "var(--primary-700)", borderRadius: 8, display: "flex", alignItems: "center", paddingInlineStart: 8, fontSize: 12, fontWeight: 600 }}>
                      {a.hours} h
                      <span
                        role="slider"
                        tabIndex={0}
                        aria-label={t("{x} hours", { x: t(a.label) })}
                        aria-valuemin={0}
                        aria-valuemax={24}
                        aria-valuenow={a.hours}
                        onPointerDown={(e) => onDown(e, a)}
                        onKeyDown={(e) => {
                          const more = urdu ? "ArrowLeft" : "ArrowRight";
                          const less = urdu ? "ArrowRight" : "ArrowLeft";
                          if (e.key === more || e.key === "ArrowUp") { e.preventDefault(); setHours(a.id, a.hours + 0.5); }
                          if (e.key === less || e.key === "ArrowDown") { e.preventDefault(); setHours(a.id, a.hours - 0.5); }
                        }}
                        style={{ position: "absolute", insetInlineEnd: -6, top: 4, bottom: 4, width: 14, borderRadius: 6, background: "white", border: "2px solid var(--primary-600)", cursor: "ew-resize", touchAction: "none" }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="t-caption muted" style={{ marginTop: 12 }}>{t("Drag the ends of a block to change hours")}</p>
        </section>
        <section className="list">
          {plan.map((a) => (
            <div key={a.id} className="lrow">
              <div>
                <p className="t-small" style={{ fontWeight: 600 }}>{t(a.label)}</p>
                <p className="t-caption muted">{t("{n} units a month", { n: applianceUnits(a) })}</p>
              </div>
              <div className="row">
                <button className="iconbtn" style={{ width: 40, height: 40, border: "1px solid var(--n-300)" }} aria-label={t("Less time for {x}", { x: t(a.label) })} onClick={() => setHours(a.id, a.hours - 0.5)}>
                  <Minus size={18} />
                </button>
                <span style={{ width: 48, textAlign: "center", fontWeight: 600 }}>{a.hours} h</span>
                <button className="iconbtn" style={{ width: 40, height: 40, border: "1px solid var(--n-300)" }} aria-label={t("More time for {x}", { x: t(a.label) })} onClick={() => setHours(a.id, a.hours + 0.5)}>
                  <Plus size={18} />
                </button>
              </div>
            </div>
          ))}
        </section>
      </div>
      <div className="controls">
        <Button onClick={requestSave} loading={busy} disabled={busy || saved}>{t("Save plan")}</Button>
      </div>
      <BottomNav />
      {confirmOver && (
        <Dialog
          title={t("This plan goes over 200 units")}
          body={t("About {n} units a month puts you past the protected 200-unit slab, so the whole bill costs more. Save it anyway?", { n: totalUnits(plan) })}
          confirm={t("Save anyway")}
          danger
          onCancel={() => setConfirmOver(false)}
          onConfirm={() => void save()}
        />
      )}
      {toast.node}
    </main>
  );
}
