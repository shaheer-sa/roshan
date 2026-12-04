"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { Button, TopBar } from "@/components/ui";
import { useT } from "@/lib/i18n";

const DEMO_CODE = "123456";
const MAX_TRIES = 3;

// S3 Sign-up / Login
export default function Login() {
  const router = useRouter();
  const { set } = useStore();
  const { t, dir } = useT();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [phoneErr, setPhoneErr] = useState("");
  const [sending, setSending] = useState(false);
  const [code, setCode] = useState<string[]>(Array(6).fill(""));
  const [codeErr, setCodeErr] = useState("");
  const [tries, setTries] = useState(MAX_TRIES);
  const [verifying, setVerifying] = useState(false);
  const [wait, setWait] = useState(45);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (step !== "code" || wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [step, wait]);

  const sendCode = () => {
    const digits = phone.replace(/\D/g, "");
    if (!/^03\d{9}$/.test(digits)) { setPhoneErr(t("Enter an 11-digit mobile number, e.g. 03001234567.")); return; }
    setPhoneErr(""); setSending(true);
    setTimeout(() => { setSending(false); setStep("code"); setWait(45); setTries(MAX_TRIES); setCode(Array(6).fill("")); setTimeout(() => boxes.current[0]?.focus(), 50); }, 900);
  };

  const typeDigit = (i: number, v: string) => {
    const d = v.replace(/\D/g, "").slice(-1);
    const next = [...code]; next[i] = d; setCode(next); setCodeErr("");
    if (d && i < 5) boxes.current[i + 1]?.focus();
  };
  const paste = (e: React.ClipboardEvent) => {
    const d = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (d.length) { e.preventDefault(); setCode(d.padEnd(6, " ").split("").map((c) => c.trim())); boxes.current[Math.min(d.length, 5)]?.focus(); }
  };
  const full = code.every((c) => c !== "");
  const verify = () => {
    setVerifying(true);
    setTimeout(() => {
      setVerifying(false);
      if (code.join("") === DEMO_CODE) {
        set({ signedIn: true, guest: false, phone: phone.replace(/\D/g, "") });
        router.push("/home");
      } else {
        const left = tries - 1; setTries(left);
        setCodeErr(left > 0 ? t("That code is wrong. {n} tries left.", { n: left }) : t("Too many wrong codes. Send a new code to try again."));
        setCode(Array(6).fill("")); boxes.current[0]?.focus();
      }
    }, 1000);
  };
  const guest = () => { set({ guest: true, signedIn: false }); router.push("/home"); };
  const masked = phone.replace(/\D/g, "").replace(/^0(\d{3})(\d{7})$/, "+92 $1 $2");

  return (
    <main className="screen" dir={dir} style={{ background: "white" }}>
      <TopBar title="" back={step === "code" ? () => { setStep("phone"); setCodeErr(""); } : "/onboarding"} />
      <div className="content" style={{ gap: 20, padding: "8px 16px" }}>
        {step === "phone" ? (
          <>
            <div>
              <h1 className="t-h1">{t("Enter your mobile number")}</h1>
              <p className="t-body sub">{t("We will send you a 6-digit code")}</p>
            </div>
            <div className="field">
              <label htmlFor="phone">{t("Mobile number")}</label>
              <div className={`input ${phoneErr ? "error" : ""}`}>
                <input id="phone" inputMode="numeric" autoComplete="tel" placeholder="03001234567" value={phone}
                  onChange={(e) => { setPhone(e.target.value.replace(/[^\d ]/g, "").slice(0, 13)); setPhoneErr(""); }}
                  aria-invalid={!!phoneErr} aria-describedby="phone-help" />
              </div>
              {phoneErr ? <p id="phone-help" className="help error" role="alert"><AlertCircle size={14} />{phoneErr}</p>
                : <p id="phone-help" className="help">{t("No password needed.")}</p>}
            </div>
          </>
        ) : (
          <>
            <div>
              <h1 className="t-h1">{t("Enter the 6-digit code")}</h1>
              <p className="t-body sub">{t("Sent to {phone}", { phone: masked })}</p>
            </div>
            <div className="row" style={{ justifyContent: "space-between" }} onPaste={paste}>
              {code.map((c, i) => (
                <input key={i} ref={(el) => { boxes.current[i] = el; }} value={c} inputMode="numeric" maxLength={1} aria-label={`Digit ${i + 1}`}
                  onChange={(e) => typeDigit(i, e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Backspace" && !code[i] && i > 0) boxes.current[i - 1]?.focus(); }}
                  disabled={tries <= 0}
                  style={{ width: 48, height: 56, textAlign: "center", fontSize: 22, fontWeight: 600, borderRadius: 8, outline: "none",
                    border: `1.5px solid ${codeErr ? "var(--danger)" : c ? "var(--n-700)" : "var(--n-300)"}`, background: codeErr ? "var(--danger-bg)" : "white" }} />
              ))}
            </div>
            {codeErr ? <p className="help error" role="alert"><AlertCircle size={14} />{codeErr}</p>
              : <p className="help">{t("For this demo the code is {code}.", { code: DEMO_CODE })}</p>}
            {tries <= 0 || wait <= 0 ? (
              <Button kind="link" onClick={sendCode}>{t("Send a new code")}</Button>
            ) : (
              <p className="t-small muted" style={{ textAlign: "center" }}>{t("Resend code in {time}", { time: "0:" + String(wait).padStart(2, "0") })}</p>
            )}
          </>
        )}
      </div>
      <div className="controls" style={{ background: "white" }}>
        {step === "phone" ? (
          <Button onClick={sendCode} loading={sending} disabled={!phone}>{t("Send code")}</Button>
        ) : (
          <Button onClick={verify} loading={verifying} disabled={!full || tries <= 0}>{verifying ? t("Verifying…") : t("Verify")}</Button>
        )}
        <Button kind="link" onClick={guest}>{t("Continue as guest")}</Button>
      </div>
    </main>
  );
}
