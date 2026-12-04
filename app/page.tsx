"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Sun } from "lucide-react";
import { useStore, type Lang } from "@/lib/store";
import { Button } from "@/components/ui";

// S1 Splash and Language
export default function Splash() {
  const { s, set, ready } = useStore();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [lang, setLang] = useState<Lang>("en");

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 1500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => { if (ready) setLang(s.lang); }, [ready, s.lang]);

  const go = () => {
    set({ lang });
    if (!s.onboarded) router.push("/onboarding");
    else if (!s.signedIn && !s.guest) router.push("/login");
    else router.push("/home");
  };

  return (
    <main className="screen" style={{ background: "var(--primary-600)", color: "white" }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: 24, textAlign: "center" }}>
        <div style={{ width: 88, height: 88, borderRadius: "50%", background: "var(--accent-sun)", display: "grid", placeItems: "center", color: "var(--n-900)" }}>
          <Sun size={44} />
        </div>
        <h1 className="t-display" style={{ marginTop: 12 }}>Roshan</h1>
        <p className="urdu" style={{ fontSize: 28 }}>روشن</p>
        <p className="t-body" style={{ opacity: 0.9 }}>Know your units before the bill comes</p>
        {loading && <span className="spin" style={{ marginTop: 32, width: 28, height: 28 }} aria-label="Loading" />}
      </div>
      {!loading && (
        <section style={{ background: "white", color: "var(--n-900)", borderRadius: "20px 20px 0 0", padding: "24px 16px", display: "flex", flexDirection: "column", gap: 16 }}>
          <h2 className="t-h2">Choose your language</h2>
          <div className="grid2" role="radiogroup" aria-label="Language">
            {(["en", "ur"] as Lang[]).map((l) => (
              <button key={l} role="radio" aria-checked={lang === l} onClick={() => setLang(l)}
                className="card" style={{ minHeight: 72, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, border: `2px solid ${lang === l ? "var(--primary-600)" : "var(--n-300)"}`, background: lang === l ? "var(--primary-50)" : "white" }}>
                {lang === l && <Check size={18} color="var(--primary-600)" />}
                <span className={l === "ur" ? "urdu" : "t-body"} style={{ fontWeight: 600 }}>{l === "en" ? "English" : "اردو"}</span>
              </button>
            ))}
          </div>
          <Button onClick={go}>Continue</Button>
        </section>
      )}
    </main>
  );
}
