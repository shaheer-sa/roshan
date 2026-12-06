"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, XCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { pad5, usage } from "@/lib/calc";
import { dateLabel, FIRST_SCAN_READING, SAMPLE_UNSURE_DIGIT, timeLabel } from "@/lib/data";
import { Button, TopBar, useToast } from "@/components/ui";
import { useT } from "@/lib/i18n";

function ReadingScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const manual = params.get("manual") === "1";
  const from = params.get("from");
  const cameraUrl = from ? `/camera?mode=meter&from=${encodeURIComponent(from)}` : "/camera?mode=meter";
  const { s, ready, addReading } = useStore();
  const { t, dir } = useT();
  const toast = useToast();

  const sortedReadings = useMemo(
    () => [...s.readings].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)),
    [s.readings]
  );
  const bill = [...sortedReadings].reverse().find((r) => r.source === "bill");
  const last = sortedReadings[sortedReadings.length - 1];
  const now = useMemo(() => new Date().toISOString(), []);

  // Simulated OCR: after a photo the digits are ALWAYS filled in (never an empty "type it" form).
  // It extrapolates from the household's recent readings, or shows a sample reading on the very first photo.
  const suggested = useMemo(() => {
    if (!last) return pad5(FIRST_SCAN_READING);
    const u = usage(sortedReadings);
    const days = Math.max(1, (Date.now() - Date.parse(last.date)) / 86400000);
    return pad5(last.value + Math.max(1, Math.round((u?.perDay || 4) * days)));
  }, [last, sortedReadings]);

  const [digits, setDigits] = useState<string[]>(() =>
    !manual && suggested.length === 5 ? suggested.split("") : Array(5).fill("")
  );
  const [unsure, setUnsure] = useState<number | null>(() =>
    !manual && suggested.length === 5 ? SAMPLE_UNSURE_DIGIT : null
  );
  const [syncedInitial, setSyncedInitial] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const active = useRef(false);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (exitTimer.current !== null) clearTimeout(exitTimer.current);
      if (focusTimer.current !== null) clearTimeout(focusTimer.current);
    };
  }, []);
  const backToCamera = () => {
    active.current = false;
    if (exitTimer.current !== null) clearTimeout(exitTimer.current);
    router.replace(cameraUrl);
  };

  useEffect(() => {
    if (!ready || syncedInitial) return;
    if (!manual && suggested.length === 5) {
      setDigits(suggested.split(""));
      setUnsure(SAMPLE_UNSURE_DIGIT);
    }
    setSyncedInitial(true);
  }, [ready, manual, suggested, syncedInitial]);

  const value = digits.join("");
  const num = Number(value);
  const complete = /^\d{5}$/.test(value);
  const used = bill && complete ? num - bill.value : null;

  const edit = (i: number, v: string) => {
    const d = v.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[i] = d;
    setDigits(next);
    setError("");
    if (i === unsure) setUnsure(null);
    if (d && i < 4) boxes.current[i + 1]?.focus();
  };

  const confirm = async () => {
    if (!complete) {
      setError(t("Enter all 5 digits of the reading."));
      return;
    }
    if (last && num < last.value) {
      setError(t("This is lower than your last reading ({r}). Please check the digits.", { r: pad5(last.value) }));
      return;
    }

    setBusy(true);
    setError("");
    try {
      await addReading({
        value: num,
        source: manual ? "typed" : "photo",
        readingDate: now,
      });
      if (!active.current) return;
      const updated = [...sortedReadings, { value: num, date: now, source: manual ? ("typed" as const) : ("photo" as const) }];
      const u = usage(updated);
      setSaved(true);
      toast.show(
        u
          ? t("Reading saved. {u} units used, {l} left before 200.", { u: u.used, l: u.left })
          : t("Reading saved.")
      );
      exitTimer.current = setTimeout(() => { if (active.current) router.replace("/home"); }, 1400);
    } catch (err) {
      if (!active.current) return;
      setError(t(err instanceof Error ? err.message : "Could not save meter reading."));
    } finally {
      if (active.current) setBusy(false);
    }
  };

  if (!ready) {
    return (
      <main className="screen" dir={dir} aria-busy="true">
        <TopBar title={t("Check the reading")} back={backToCamera} />
        <div className="content">
          <div className="skel" style={{ height: 180 }} />
          <div className="skel" style={{ height: 72 }} />
        </div>
      </main>
    );
  }

  return (
    <main className="screen" dir={dir}>
      <TopBar title={t("Check the reading")} back={backToCamera} />
      <div className="content">
        {!manual && (
          <div className="row">
            {s.pendingPhoto
              ? <img src={s.pendingPhoto} alt={t("Your meter photo")} style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8 }} />
              : <div style={{ width: 56, height: 56, borderRadius: 8, background: "var(--n-300)" }} />}
            <p className="t-small sub">{t("Photo taken {time}", { time: timeLabel(now) })}</p>
          </div>
        )}
        <section className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <h2 className="t-h2">{manual ? t("Type your reading") : t("Is this your reading?")}</h2>
            <p className="t-small sub">
              {manual
                ? t("Type the 5 numbers next to kWh on your meter.")
                : t("Simulated OCR estimate from your last reading. Check each digit.")}
            </p>
          </div>
          {/* Meter digits always read left to right, also in Urdu */}
          <div className="row" dir="ltr" style={{ justifyContent: "center", gap: 8 }}>
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  boxes.current[i] = el;
                }}
                value={d}
                inputMode="numeric"
                maxLength={1}
                aria-label={i === unsure ? t("Digit {n}, not sure", { n: i + 1 }) : t("Digit {n}", { n: i + 1 })}
                onChange={(e) => edit(i, e.target.value)}
                onFocus={(e) => e.target.select()}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !digits[i] && i > 0) boxes.current[i - 1]?.focus();
                }}
                style={{
                  width: 52,
                  height: 64,
                  textAlign: "center",
                  fontSize: 32,
                  fontWeight: 700,
                  borderRadius: 10,
                  outline: "none",
                  border: `2px solid ${error ? "var(--danger)" : i === unsure ? "var(--careful)" : "var(--n-300)"}`,
                  background: i === unsure ? "var(--careful-bg)" : "white",
                }}
              />
            ))}
          </div>
          {error ? (
            <p className="help error" role="alert" style={{ justifyContent: "center", textAlign: "center" }}>
              <XCircle size={14} style={{ flex: "none" }} />
              {error}
            </p>
          ) : unsure !== null ? (
            <p className="t-caption" style={{ color: "var(--careful)", display: "flex", gap: 4, alignItems: "center", justifyContent: "center" }}>
              <AlertTriangle size={14} />
              {t("Not sure about the {d} digit. Tap it to fix.", { d: t(["1st", "2nd", "3rd", "4th", "5th"][unsure]) })}
            </p>
          ) : null}
        </section>
        {bill && (
          <section className="card t-small" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <p className="muted">{t("Last bill reading")}</p>
            <p style={{ fontWeight: 600 }}>{t("{r} on {d}", { r: pad5(bill.value), d: dateLabel(bill.date) })}</p>
          </section>
        )}
        {used !== null && used >= 0 && (
          <section className="card t-small" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <p style={{ fontWeight: 600 }}>{t("{n} units used since your last bill", { n: used })}</p>
            <p className="muted">{t("{n} units left before 200", { n: Math.max(0, 200 - used) })}</p>
          </section>
        )}
      </div>
      <div className="controls">
        <Button onClick={confirm} loading={busy} disabled={saved || busy}>
          {t("Confirm")}
        </Button>
        <Button kind="secondary" onClick={backToCamera} disabled={busy}>
          {t("Retake photo")}
        </Button>
        {!manual && (
          <Button
            kind="link"
            disabled={saved || busy}
            onClick={() => {
              setDigits(Array(5).fill(""));
              setUnsure(null);
              setError("");
              router.replace(from ? `/reading?manual=1&from=${encodeURIComponent(from)}` : "/reading?manual=1");
              focusTimer.current = setTimeout(() => boxes.current[0]?.focus(), 50);
            }}
          >
            {t("Type it myself")}
          </Button>
        )}
      </div>
      {toast.node}
    </main>
  );
}

// S7 Reading Confirmation
export default function Page() {
  return (
    <Suspense>
      <ReadingScreen />
    </Suspense>
  );
}
