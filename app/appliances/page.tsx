"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Plug, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { applianceUnits, totalUnits } from "@/lib/calc";
import type { Appliance } from "@/lib/data";
import { BottomNav, Button, Dialog, EmptyState, TopBar, useToast } from "@/components/ui";

const TYPES: Appliance["type"][] = ["AC", "Fan", "Fridge", "Motor", "Iron", "Lights"];
const KW: Record<Appliance["type"], number> = { AC: 0.4, Fan: 0.04, Fridge: 0.055, Motor: 0.746, Iron: 1.0, Lights: 0.008 };
const SIZE_KW: Record<string, number> = { "1 ton": 0.3, "1.5 ton": 0.4, "2 ton": 0.55 };

// S9 My Appliances
export default function Appliances() {
  const router = useRouter();
  const { s, set } = useStore();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<Appliance["type"]>("AC");
  const [size, setSize] = useState("1.5 ton");
  const [inverter, setInverter] = useState<"Yes" | "No" | "I don't know">("No");
  const [hours, setHours] = useState("");
  const [err, setErr] = useState("");
  const [remove, setRemove] = useState<Appliance | null>(null);

  const add = () => {
    const h = Number(hours);
    if (hours.trim() === "" || isNaN(h)) { setErr("Enter how many hours it runs each day."); return; }
    if (h < 0 || h > 24) { setErr("Hours per day can’t be more than 24. Enter a number from 0 to 24."); return; }
    let kw = KW[type];
    let detail = "1 unit";
    if (type === "AC") { kw = SIZE_KW[size] * (inverter === "Yes" ? 0.7 : 1); detail = `${inverter === "Yes" ? "Inverter" : inverter === "No" ? "Non-inverter" : "Typical"}`; }
    const a: Appliance = { id: `${type}-${Date.now()}`, type, label: type === "AC" ? `AC ${size}` : type === "Motor" ? "Water motor" : type, detail, count: 1, kw, hours: h };
    set({ appliances: [...s.appliances, a] });
    setOpen(false); setHours(""); setErr("");
    toast.show(`${a.label} added.`);
  };

  const list = s.appliances;
  return (
    <main className="screen">
      <TopBar title="My appliances" action={<button className="iconbtn" aria-label="Add appliance" onClick={() => setOpen(true)}><Plus size={24} /></button>} />
      {list.length === 0 ? (
        <EmptyState icon={<Plug size={32} />} title="No appliances yet" text="Add your appliances to see where your units go."
          action={<Button onClick={() => setOpen(true)}>Add appliance</Button>} />
      ) : (
        <>
          <div className="content">
            <section className="list">
              {list.map((a) => (
                <div key={a.id} className="lrow">
                  <div><p style={{ fontWeight: 600 }}>{a.label}</p><p className="t-caption muted">{a.detail} - {a.hours} h a day</p></div>
                  <div className="row"><span style={{ fontWeight: 600 }}>{applianceUnits(a)} units</span>
                    <button className="iconbtn" style={{ width: 40, height: 40 }} aria-label={`Remove ${a.label}`} onClick={() => setRemove(a)}><Trash2 size={18} color="var(--n-500)" /></button></div>
                </div>
              ))}
            </section>
            <section className="card between">
              <span className="t-small muted">Total this month</span>
              <span className="t-h2">About {totalUnits(list)} units</span>
            </section>
          </div>
          <div className="controls"><Button onClick={() => router.push("/planner")}>Open planner</Button></div>
        </>
      )}
      <BottomNav />

      {open && (
        <div className="sheet-scrim" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="add-t" onClick={(e) => e.stopPropagation()}>
            <span className="handle" />
            <h2 id="add-t" className="t-h2">Add appliance</h2>
            <div className="field"><label>Type</label>
              <div className="row" style={{ flexWrap: "wrap" }}>{TYPES.map((t) => <button key={t} className="chip" aria-pressed={type === t} onClick={() => setType(t)}>{t}</button>)}</div></div>
            {type === "AC" && (<>
              <div className="field"><label>Size</label>
                <div className="row">{Object.keys(SIZE_KW).map((z) => <button key={z} className="chip" aria-pressed={size === z} onClick={() => setSize(z)}>{z}</button>)}</div></div>
              <div className="field"><label>Inverter?</label>
                <div className="seg">{(["Yes", "No", "I don't know"] as const).map((o) => <button key={o} aria-pressed={inverter === o} onClick={() => setInverter(o)}>{o}</button>)}</div></div>
            </>)}
            <div className="field"><label htmlFor="hours">Hours per day</label>
              <div className={`input ${err ? "error" : ""}`}><input id="hours" inputMode="decimal" placeholder="e.g. 8" value={hours} aria-invalid={!!err}
                onChange={(e) => { setHours(e.target.value.replace(/[^\d.]/g, "")); setErr(""); }} /></div>
              {err ? <p className="help error" role="alert"><AlertCircle size={14} style={{ flex: "none" }} />{err}</p> : <p className="help">How long it runs each day, from 0 to 24 hours.</p>}
            </div>
            <Button onClick={add}>Add</Button>
          </div>
        </div>
      )}
      {remove && (
        <Dialog title={`Remove ${remove.label}?`} body="It will be taken out of your list and your planner." confirm="Remove" danger
          onCancel={() => setRemove(null)} onConfirm={() => { set({ appliances: list.filter((a) => a.id !== remove.id) }); setRemove(null); toast.show("Appliance removed."); }} />
      )}
      {toast.node}
    </main>
  );
}
