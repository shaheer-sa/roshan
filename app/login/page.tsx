"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { Banner, Button, TopBar } from "@/components/ui";
import { useT } from "@/lib/i18n";

// S3 Sign-up / Login (Real Supabase Email & Password Auth + Guest Mode)
export default function Login() {
  const router = useRouter();
  const { s, refreshAuth, enterGuest } = useStore();
  const { t, dir } = useT();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError(t("Enter a valid email address."));
      return;
    }
    if (mode === "signup" && password.length < 8) {
      setError(t("Password must be at least 8 characters."));
      return;
    }
    if (mode === "login" && !password) {
      setError(t("Enter your password."));
      return;
    }

    const cleanPhone = phone.replace(/\D/g, "");
    if (mode === "signup" && cleanPhone && !/^03\d{9}$/.test(cleanPhone)) {
      setError(t("Enter an 11-digit mobile number, e.g. 03001234567."));
      return;
    }

    setBusy(true);
    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const payload =
        mode === "signup"
          ? {
              email: trimmedEmail,
              password,
              ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
              ...(cleanPhone ? { phone: cleanPhone } : {}),
              lang: s.lang,
            }
          : { email: trimmedEmail, password };

      const res = await fetch(endpoint, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!active.current) return;
      if (!res.ok) {
        setError(t(typeof body?.error === "string" ? body.error : "Authentication failed."));
        return;
      }

      if (mode === "signup" && body?.needsEmailConfirmation) {
        setInfo(t("Account created. Check your email to confirm, then log in."));
        setMode("login");
        setPassword("");
        return;
      }

      const authed = await refreshAuth();
      if (!active.current) return;
      if (!authed) {
        setError(t("Could not restore your session. Please try logging in again."));
        return;
      }
      router.replace("/home");
    } catch {
      if (!active.current) return;
      setError(t("Network error. Check your connection and try again."));
    } finally {
      if (active.current) setBusy(false);
    }
  };

  const guest = () => {
    active.current = false;
    enterGuest();
    router.replace("/home");
  };

  return (
    <main className="screen" dir={dir} style={{ background: "white" }}>
      {/* Back goes to the language screen once onboarding is done (never back into the intro slides). */}
      <TopBar title="" back={s.onboarded ? "/" : "/onboarding"} />
      <form onSubmit={submit} style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <div className="content" style={{ gap: 16, padding: "8px 16px" }}>
          <div>
            <h1 className="t-h1">{mode === "login" ? t("Log in to Roshan") : t("Create your account")}</h1>
            <p className="t-body sub">
              {mode === "login"
                ? t("Sign in to sync your meter readings and bills.")
                : t("Start fresh with your own saved readings.")}
            </p>
          </div>

          <div className="seg" role="tablist" aria-label={t("Authentication mode")}>
            <button
              type="button"
              role="tab"
              aria-pressed={mode === "login"}
              aria-selected={mode === "login"}
              onClick={() => {
                setMode("login");
                setError("");
                setInfo("");
              }}
            >
              {t("Log in")}
            </button>
            <button
              type="button"
              role="tab"
              aria-pressed={mode === "signup"}
              aria-selected={mode === "signup"}
              onClick={() => {
                setMode("signup");
                setError("");
                setInfo("");
              }}
            >
              {t("Sign up")}
            </button>
          </div>

          {info && <Banner type="info" title={info} />}

          {mode === "signup" && (
            <>
              <div className="field">
                <label htmlFor="fullName">{t("Name (optional)")}</label>
                <div className="input">
                  <input
                    id="fullName"
                    autoComplete="name"
                    placeholder={t("e.g. Ali Raza")}
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value.slice(0, 80));
                      setError("");
                    }}
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="phone">{t("Mobile number (optional)")}</label>
                <div className="input">
                  <input
                    id="phone"
                    inputMode="numeric"
                    autoComplete="tel"
                    placeholder="03001234567"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value.replace(/[^\d]/g, "").slice(0, 11));
                      setError("");
                    }}
                  />
                </div>
              </div>
            </>
          )}

          <div className="field">
            <label htmlFor="email">{t("Email address")}</label>
            <div className={`input ${error ? "error" : ""}`}>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="password">{t("Password")}</label>
            <div className={`input ${error ? "error" : ""}`}>
              <input
                id="password"
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder={mode === "signup" ? t("At least 8 characters") : t("Enter your password")}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
              />
            </div>
            {error && (
              <p className="help error" role="alert">
                <AlertCircle size={14} style={{ flex: "none" }} />
                {error}
              </p>
            )}
          </div>
        </div>

        <div className="controls" style={{ background: "white" }}>
          <Button type="submit" loading={busy} disabled={!email.trim() || !password}>
            {mode === "login" ? t("Log in") : t("Create account")}
          </Button>
          <Button type="button" kind="link" onClick={guest} disabled={busy}>
            {t("Continue as guest")}
          </Button>
        </div>
      </form>
    </main>
  );
}
