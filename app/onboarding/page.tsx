"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, FileText, Gauge } from "lucide-react";
import { useStore } from "@/lib/store";
import { Button, TopBar } from "@/components/ui";
import { useT } from "@/lib/i18n";

const slides = [
  { icon: Gauge, title: "See your units every day", text: "Watch your meter read live before the bill arrives" },
  { icon: FileText, title: "Understand every charge", text: "FPA, GST, Electricity Duty - we explain each line" },
  { icon: Bell, title: "Get a warning before 200", text: "Stay in the protected slab and keep your bill low" },
];

// S2 Onboarding
export default function Onboarding() {
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const router = useRouter();
  const { s, set, updateProfile } = useStore();
  const { t, dir } = useT();
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const finish = async () => {
    if (busy) return;
    setBusy(true);
    set({ onboarded: true });
    if (s.signedIn) {
      await updateProfile({ onboarded: true }).catch(() => {});
    }
    if (!active.current) return;
    // Already signed in or in guest mode: go straight to Home instead of the login form.
    router.replace(s.signedIn || s.guest ? "/home" : "/login");
  };
  const S = slides[i];
  return (
    <main className="screen" dir={dir} style={{ background: "white" }}>
      {/* Back is always in the same place: previous slide, or the language screen from the first slide. */}
      <TopBar title="" back={i > 0 ? () => setI((previous) => Math.max(0, previous - 1)) : () => router.replace("/")} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 24, textAlign: "center" }}>
        <div style={{ width: 160, height: 160, borderRadius: 32, background: "var(--primary-50)", display: "grid", placeItems: "center", color: "var(--primary-600)" }}>
          <S.icon size={72} />
        </div>
        <h1 className="t-h1" style={{ marginTop: 16 }}>{t(S.title)}</h1>
        <p className="t-body sub" style={{ maxWidth: 280 }}>{t(S.text)}</p>
        <div className="row" aria-label={t("Slide {n} of {m}", { n: i + 1, m: slides.length })} style={{ marginTop: 8 }}>
          {slides.map((_, k) => (
            <span key={k} style={{ width: k === i ? 24 : 8, height: 8, borderRadius: 4, background: k === i ? "var(--primary-600)" : "var(--n-300)", transition: "width .2s" }} />
          ))}
        </div>
      </div>
      <div className="controls" style={{ background: "white" }}>
        {i < 2 ? (
          <>
            <Button onClick={() => setI(i + 1)} disabled={busy}>{t("Next")}</Button>
            <Button kind="link" onClick={finish} disabled={busy}>{t("Skip")}</Button>
          </>
        ) : (
          <>
            <Button onClick={finish} loading={busy} disabled={busy}>{t("Get started")}</Button>
            <Button kind="link" onClick={finish} disabled={busy}>{t("Add my bill later")}</Button>
          </>
        )}
      </div>
    </main>
  );
}
