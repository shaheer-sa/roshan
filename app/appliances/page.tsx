"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Plug, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { applianceUnits, totalUnits } from "@/lib/calc";
import type { Appliance } from "@/lib/data";
import { BottomNav, Button, Dialog, EmptyState, TopBar, useToast } from "@/components/ui";
import { useT } from "@/lib/i18n";

const TYPES: Appliance["type"][] = ["AC", "Fan", "Fridge", "Motor", "Iron", "Lights"];
const SIZES = ["1 ton", "1.5 ton", "2 ton"] as const;

// S9 My Appliances
export default function Appliances() {
  const router = useRouter();
  const { s, ready, addAppliance, removeAppliance } = useStore();
  const { t, dir } = useT();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<Appliance["type"]>("AC");
  const [size, setSize] = useState<"1 ton" | "1.5 ton" | "2 ton">("1.5 ton");
  const [inverter, setInverter] = useState<"Yes" | "No" | "I don't know">("No");
  const [hours, setHours] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState<Appliance | null>(null);

  const add = async () => {
    const trimmed = hours.trim();
    if (!trimmed || !/^\d+(\.\d+)?$/.test(trimmed)) {
      setErr(t("Enter how many hours it runs each day."));
      return;
    }
    const h = Number(trimmed);
    if (!Number.isFinite(h) || h < 0 || h > 24) {
      setErr(t("Hours per day can’t be more than 24. Enter a number from 0 to 24."));
      return;
    }
    // The planner moves in half-hour steps, so the form uses the same steps (no silent rounding later).
    if (Math.round(h * 2) !== h * 2) {
      setErr(t("Use whole or half hours, e.g. 7 or 7.5."));
      return;
    }

    setBusy(true);
    setErr("");
    try {
      const added = await addAppliance({
        type,
        ...(type === "AC" ? { size, inverter } : {}),
        count: 1,
        hours: h,
      });
      setOpen(false);
      setHours("");
      setErr("");
      toast.show(t("{x} added.", { x: t(added.label) }));
    } catch (e) {
      setErr(t(e instanceof Error ? e.message : "Could not save appliance."));
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = async () => {
    if (!remove) return;
    setBusy(true);
    try {
      await removeAppliance(remove.id);
      setRemove(null);
      toast.show(t("Appliance removed."));
    } catch (e) {
      toast.show(t(e instanceof Error ? e.message : "Could not remove appliance."), "error");
    } finally {
      setBusy(false);
    }
  };

  const list = s.appliances;
  if (!ready) {
    return (
      <main className="screen" dir={dir} aria-busy="true">
        <TopBar title={t("My appliances")} />
        <div className="content">
          <div className="skel" style={{ height: 120 }} />
          <div className="skel" style={{ height: 72 }} />
        </div>
        <BottomNav />
      </main>
    );
  }
  return (
    <main className="screen" dir={dir}>
      <TopBar
        title={t("My appliances")}
        action={
          <button className="iconbtn" aria-label={t("Add appliance")} onClick={() => setOpen(true)}>
            <Plus size={24} />
          </button>
        }
      />
      {list.length === 0 ? (
        <EmptyState
          icon={<Plug size={32} />}
          title={t("No appliances yet")}
          text={t("Add your appliances to see where your units go.")}
          action={<Button onClick={() => setOpen(true)}>{t("Add appliance")}</Button>}
        />
      ) : (
        <>
          <div className="content">
            <section className="list">
              {list.map((a) => (
                <div key={a.id} className="lrow">
                  <div>
                    <p style={{ fontWeight: 600 }}>{t(a.label)}</p>
                    <p className="t-caption muted">
                      {t(a.detail)} - {t("{h} h a day", { h: a.hours })}
                    </p>
                  </div>
                  <div className="row">
                    <span style={{ fontWeight: 600 }}>{t("{n} units", { n: applianceUnits(a) })}</span>
                    <button
                      className="iconbtn"
                      style={{ width: 40, height: 40 }}
                      aria-label={t("Remove {x}?", { x: t(a.label) })}
                      onClick={() => setRemove(a)}
                    >
                      <Trash2 size={18} color="var(--n-500)" />
                    </button>
                  </div>
                </div>
              ))}
            </section>
            <section className="card between">
              <span className="t-small muted">{t("Total this month")}</span>
              <span className="t-h2">{t("About {n} units", { n: totalUnits(list) })}</span>
            </section>
          </div>
          <div className="controls">
            <Button onClick={() => router.push("/planner")}>{t("Open planner")}</Button>
          </div>
        </>
      )}
      <BottomNav />

      {open && (
        <div className="sheet-scrim" onClick={() => !busy && setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="add-t" onClick={(e) => e.stopPropagation()}>
            <span className="handle" />
            <h2 id="add-t" className="t-h2">{t("Add appliance")}</h2>
            <div className="field">
              <label>{t("Type")}</label>
              <div className="row" style={{ flexWrap: "wrap" }}>
                {TYPES.map((ty) => (
                  <button key={ty} className="chip" aria-pressed={type === ty} onClick={() => setType(ty)}>
                    {t(ty)}
                  </button>
                ))}
              </div>
            </div>
            {type === "AC" && (
              <>
                <div className="field">
                  <label>{t("Size")}</label>
                  <div className="row">
                    {SIZES.map((z) => (
                      <button key={z} className="chip" aria-pressed={size === z} onClick={() => setSize(z)}>
                        {t(z)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label>{t("Inverter?")}</label>
                  <div className="seg">
                    {(["Yes", "No", "I don't know"] as const).map((o) => (
                      <button key={o} aria-pressed={inverter === o} onClick={() => setInverter(o)}>
                        {t(o)}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
            <div className="field">
              <label htmlFor="hours">{t("Hours per day")}</label>
              <div className={`input ${err ? "error" : ""}`}>
                <input
                  id="hours"
                  inputMode="decimal"
                  placeholder={t("e.g. 8")}
                  value={hours}
                  aria-invalid={!!err}
                  onChange={(e) => {
                    const sanitized = e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
                    setHours(sanitized);
                    setErr("");
                  }}
                />
              </div>
              {err ? (
                <p className="help error" role="alert">
                  <AlertCircle size={14} style={{ flex: "none" }} />
                  {err}
                </p>
              ) : (
                <p className="help">{t("How long it runs each day, from 0 to 24 hours.")}</p>
              )}
            </div>
            <Button onClick={add} loading={busy} disabled={busy}>{t("Add")}</Button>
          </div>
        </div>
      )}
      {remove && (
        <Dialog
          title={t("Remove {x}?", { x: t(remove.label) })}
          body={t("It will be taken out of your list and your planner.")}
          confirm={t("Remove")}
          danger
          onCancel={() => !busy && setRemove(null)}
          onConfirm={confirmRemove}
        />
      )}
      {toast.node}
    </main>
  );
}
