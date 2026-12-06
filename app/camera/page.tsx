"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Camera, ImageUp, Keyboard, XCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { BLUR_THRESHOLD, sharpness } from "@/lib/calc";
import { scannedBill } from "@/lib/data";
import { BackButton, Button } from "@/components/ui";
import { useT } from "@/lib/i18n";

type Phase = "starting" | "live" | "denied" | "reading" | "blurry";

function CameraScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const { s, set } = useStore();
  const { t, dir } = useT();
  const [mode, setMode] = useState<"meter" | "bill">(params.get("mode") === "bill" ? "bill" : "meter");
  const [phase, setPhase] = useState<Phase>("starting");
  const [help, setHelp] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const transitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = useRef(false);
  const from = params.get("from");
  // Back always returns to where the user started; without a "from", it goes to the tab that owns
  // the current mode (Meter -> Home, Bill -> Bill), even after switching modes on this screen.
  const backTarget =
    from === "home" ? "/home" : from === "usage" ? "/usage" : from === "alerts" ? "/alerts" : from === "bill" ? "/bill" : mode === "bill" ? "/bill" : "/home";
  const nextRoute = (target: "reading" | "details", manual = false) => {
    const query = new URLSearchParams();
    if (manual) query.set("manual", "1");
    if (from) query.set("from", from);
    const qs = query.toString();
    const base = target === "reading" ? "/reading" : "/bill/details";
    return qs ? `${base}?${qs}` : base;
  };

  const start = useCallback(async () => {
    setPhase("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
      if (!active.current) { s.getTracks().forEach((track) => track.stop()); return; }
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = s;
      // Some phone browsers never settle play(); don't wait on it for more than 1.5 s.
      if (video.current) {
        video.current.srcObject = s;
        await Promise.race([video.current.play().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
      }
      if (!active.current) { s.getTracks().forEach((track) => track.stop()); return; }
      setPhase("live");
    } catch {
      if (!active.current) return;
      setPhase("denied");
    }
  }, []);

  useEffect(() => {
    active.current = true;
    start();
    return () => {
      active.current = false;
      if (transitionTimer.current !== null) clearTimeout(transitionTimer.current);
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, [start]);

  const analyse = (draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number) => {
    if (!active.current || transitionTimer.current !== null) return;
    const scale = Math.min(1, 640 / w);
    const cw = Math.round(w * scale), ch = Math.round(h * scale);
    const c = document.createElement("canvas"); c.width = cw; c.height = ch;
    const ctx = c.getContext("2d")!;
    draw(ctx, cw, ch);
    const score = sharpness(ctx.getImageData(0, 0, cw, ch).data, cw, ch);
    if (score < BLUR_THRESHOLD) { setPhase("blurry"); return; }
    const photo = c.toDataURL("image/jpeg", 0.7);
    setPhase("reading");
    stream.current?.getTracks().forEach((t) => t.stop());
    transitionTimer.current = setTimeout(() => {
      transitionTimer.current = null;
      if (!active.current) return;
      // The photo always leads to the "check what we read" step with numbers filled in.
      // The draft bill is kept apart from the saved bill until the user confirms it.
      if (mode === "meter") { set({ pendingPhoto: photo }); router.replace(nextRoute("reading")); }
      else {
        set({
          pendingPhoto: photo,
          draftBill: scannedBill({ readings: s.readings, meterNumber: s.meterNumber, lastBill: s.bill }),
        });
        router.replace(nextRoute("details"));
      }
    }, 800);
  };

  const stopCamera = () => {
    active.current = false;
    if (transitionTimer.current !== null) clearTimeout(transitionTimer.current);
    stream.current?.getTracks().forEach((track) => track.stop());
  };
  const typeInstead = () => {
    stopCamera();
    set({ pendingPhoto: null, draftBill: null });
    router.replace(mode === "meter" ? nextRoute("reading", true) : nextRoute("details", true));
  };

  const shoot = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    analyse((ctx, w, h) => ctx.drawImage(v, 0, 0, w, h), v.videoWidth, v.videoHeight);
  };
  const fromFile = (f: File | undefined) => {
    if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      analyse((ctx, w, h) => ctx.drawImage(img, 0, 0, w, h), img.naturalWidth, img.naturalHeight);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const hint = mode === "meter" ? t("Wait for the number marked kWh, then take the photo.") : t("Fit the whole bill inside the frame");

  return (
    <main className="screen" dir={dir} style={{ background: "#0b0f19", color: "white", position: "relative" }}>
      <header className="row" style={{ padding: "8px 8px 0", gap: 8 }}>
        <BackButton color="white" onClick={() => { stopCamera(); router.replace(backTarget); }} />
        <div className="seg dark" style={{ flex: 1, marginInlineEnd: 56 }} role="group" aria-label={t("What are you photographing?")}>
          <button aria-pressed={mode === "bill"} disabled={phase === "reading"} onClick={() => { setMode("bill"); if (phase === "blurry") setPhase("live"); }}>{t("Bill")}</button>
          <button aria-pressed={mode === "meter"} disabled={phase === "reading"} onClick={() => { setMode("meter"); if (phase === "blurry") setPhase("live"); }}>{t("Meter")}</button>
        </div>
      </header>

      <div style={{ flex: 1, position: "relative", margin: 16, borderRadius: 16, overflow: "hidden", background: "#111827", minHeight: 360 }}>
        <video ref={video} playsInline muted style={{ width: "100%", height: "100%", objectFit: "cover", position: "absolute", inset: 0, display: phase === "denied" ? "none" : "block" }} />
        {phase !== "denied" && (
          <div aria-hidden style={{ position: "absolute", left: "10%", right: "10%", top: mode === "meter" ? "36%" : "10%", bottom: mode === "meter" ? "36%" : "10%", border: "3px solid white", borderRadius: 12, boxShadow: "0 0 0 2000px rgba(0,0,0,.35)" }} />
        )}
        {phase === "denied" && (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 24, textAlign: "center" }}>
            <Camera size={40} />
            <h2 className="t-h2">{t("Roshan needs your camera to read the meter")}</h2>
            <p className="t-body" style={{ opacity: 0.85 }}>{t("Allow camera access in Settings, or type the reading yourself.")}</p>
            <div style={{ width: 280, display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
              <Button onClick={start}>{t("Open Settings")}</Button>
              <Button kind="link" style={{ color: "white" }} onClick={typeInstead}>{t("Type it myself")}</Button>
            </div>
            <p className="t-caption" style={{ opacity: 0.7, maxWidth: 280 }}>{t("Tip: tap the lock icon in the address bar, set Camera to Allow, then tap Open Settings again.")}</p>
          </div>
        )}
        {phase === "reading" && (
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.55)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 16, textAlign: "center" }} role="status">
            <span className="spin" style={{ width: 36, height: 36 }} />
            <p className="t-body" style={{ fontWeight: 600 }}>{mode === "meter" ? t("Reading your meter…") : t("Reading your bill…")}</p>
            <p className="t-caption" style={{ opacity: 0.8 }}>{t("Simulated scan — check the numbers on the next step.")}</p>
          </div>
        )}
      </div>

      {phase === "blurry" && (
        <div role="alert" className="row" style={{ margin: "0 16px", padding: 12, borderRadius: 12, background: "var(--danger)", gap: 10 }}>
          <XCircle size={20} /> <span className="t-small" style={{ fontWeight: 600 }}>{t("Photo too blurry. Hold steady and try again.")}</span>
        </div>
      )}

      {phase !== "denied" && (
        <div style={{ padding: "12px 16px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
          <p className="t-small" style={{ textAlign: "center", opacity: 0.9 }}>{hint}</p>
          <div className="row" style={{ width: "100%", justifyContent: "space-between", alignItems: "flex-start" }}>
            <button className="cam-side" style={{ color: "white" }} aria-label={t("Choose a photo from the gallery")} onClick={() => file.current?.click()} disabled={phase === "reading"}>
              <ImageUp size={24} />
              <span className="t-caption">{t("Gallery")}</span>
            </button>
            <button aria-label={t("Take photo")} onClick={shoot} disabled={phase !== "live" && phase !== "blurry"}
              style={{ width: 72, height: 72, borderRadius: 36, background: "white", border: "5px solid rgba(255,255,255,.35)", backgroundClip: "padding-box" }} />
            <button className="cam-side" style={{ color: "white" }} aria-label={mode === "meter" ? t("Type the reading myself") : t("Type the bill details myself")} onClick={typeInstead} disabled={phase === "reading"}>
              <Keyboard size={24} />
              <span className="t-caption">{t("Type it")}</span>
            </button>
          </div>
          <button className="t-small" style={{ color: "#93c5fd", fontWeight: 600, minHeight: 40 }} onClick={() => setHelp(true)}>{t("Which number should I photograph?")}</button>
          <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      )}

      {help && (
        <div className="sheet-scrim" onClick={() => setHelp(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="help-t" onClick={(e) => e.stopPropagation()} style={{ color: "var(--n-900)" }}>
            <span className="handle" />
            <h2 id="help-t" className="t-h2">{t("Which number should I photograph?")}</h2>
            <div className="row" dir="ltr" style={{ justifyContent: "center", gap: 6, padding: 16, background: "var(--n-900)", borderRadius: 12 }}>
              {"04285".split("").map((d, i) => <span key={i} style={{ width: 34, height: 44, display: "grid", placeItems: "center", background: "#1f2937", color: "#a3e635", fontSize: 24, fontFamily: "monospace", borderRadius: 4 }}>{d}</span>)}
              <span style={{ color: "#a3e635", fontWeight: 700, marginInlineStart: 6 }}>kWh</span>
            </div>
            <ul className="t-body" style={{ paddingInlineStart: 20, display: "flex", flexDirection: "column", gap: 6 }}>
              <li>{t("Photograph the number with kWh next to it.")}</li>
              <li>{t("Some meters show several numbers in turn. Wait until kWh appears.")}</li>
              <li>{t("Hold the phone steady and use the flash in dark places.")}</li>
            </ul>
            <Button onClick={() => setHelp(false)}>{t("Got it")}</Button>
          </div>
        </div>
      )}
    </main>
  );
}

// S5 Camera Capture
export default function Page() {
  return <Suspense><CameraScreen /></Suspense>;
}
