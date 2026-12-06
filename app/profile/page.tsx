"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ChevronRight, Pencil, UserPlus } from "lucide-react";
import { useStore } from "@/lib/store";
import { Button, Dialog, Switch, TopBar, useToast } from "@/components/ui";
import { useT } from "@/lib/i18n";

const members = [
  { init: "SR", name: "Sana Raza", rel: "Spouse" },
  { init: "AR", name: "Ahmed Raza", rel: "Son" },
];

// S15 Profile, Household and Settings
export default function Profile() {
  const router = useRouter();
  const { s, ready, updateProfile, resetAll, startEmpty, logout } = useStore();
  const { t, dir } = useT();
  const toast = useToast();

  const [editingProfile, setEditingProfile] = useState(false);
  const [nameInput, setNameInput] = useState(s.fullName);
  const [phoneInput, setPhoneInput] = useState(s.phone);
  const [meterInput, setMeterInput] = useState(s.meterNumber);
  const [profileErr, setProfileErr] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmMeterChange, setConfirmMeterChange] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteErr, setDeleteErr] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  useEffect(() => {
    setNameInput(s.fullName);
    setPhoneInput(s.phone);
    setMeterInput(s.meterNumber);
  }, [s.fullName, s.phone, s.meterNumber]);

  const displayName = s.fullName || (s.guest ? "Ali Raza" : t("Household User"));
  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "U";
  const subtitle = s.signedIn
    ? s.phone
      ? `${s.email} · +92 ${s.phone.slice(1, 4)} •••• ${s.phone.slice(-3)}`
      : s.email
    : t("Guest");

  const applyProfileSave = async (resetHouseholdOnMeterChange = false) => {
    const trimmedName = nameInput.trim();
    const cleanPhone = phoneInput.replace(/\D/g, "");
    const cleanMeter = meterInput.replace(/\D/g, "");

    setSavingProfile(true);
    setProfileErr("");
    try {
      await updateProfile({
        fullName: trimmedName,
        phone: cleanPhone || null,
        meterNumber: cleanMeter || null,
        ...(resetHouseholdOnMeterChange ? { resetHouseholdOnMeterChange: true } : {}),
      });
      if (!active.current) return;
      setConfirmMeterChange(false);
      setEditingProfile(false);
      toast.show(t("Profile saved."));
    } catch (e) {
      if (!active.current) return;
      setProfileErr(t(e instanceof Error ? e.message : "Could not save profile."));
    } finally {
      if (active.current) setSavingProfile(false);
    }
  };

  const saveProfileForm = async () => {
    const trimmedName = nameInput.trim();
    const cleanPhone = phoneInput.replace(/\D/g, "");
    const cleanMeter = meterInput.replace(/\D/g, "");

    if (!trimmedName || trimmedName.length > 80) {
      setProfileErr(t("Enter your name."));
      return;
    }
    if (cleanPhone && !/^03\d{9}$/.test(cleanPhone)) {
      setProfileErr(t("Enter an 11-digit mobile number, e.g. 03001234567."));
      return;
    }
    if (cleanMeter && !/^\d{8}$/.test(cleanMeter)) {
      setProfileErr(t("Meter number has 8 digits."));
      return;
    }

    const currentMeter = s.meterNumber || "";
    const meterChanged = cleanMeter !== currentMeter;
    const hasMeterData = s.readings.length > 0 || Boolean(s.bill) || Boolean(s.scanned);
    const conflictsWithUnboundBill =
      !currentMeter &&
      ((Boolean(s.bill) && cleanMeter !== s.bill!.meterNumber) ||
        (Boolean(s.scanned) && cleanMeter !== s.scanned!.meterNumber));

    if (meterChanged && hasMeterData && (Boolean(currentMeter) || conflictsWithUnboundBill)) {
      setConfirmMeterChange(true);
      return;
    }

    await applyProfileSave(false);
  };

  const handleToggle = async (patch: { lang?: "en" | "ur"; photoReminder?: boolean; warning200?: boolean }) => {
    try {
      await updateProfile(patch);
    } catch (e) {
      if (!active.current) return;
      toast.show(t(e instanceof Error ? e.message : "Could not save settings."), "error");
    }
  };

  const handleStartEmpty = async () => {
    setBusy(true);
    try {
      await startEmpty();
      if (!active.current) return;
      setConfirmReset(false);
      router.replace("/home");
    } catch (e) {
      if (!active.current) return;
      toast.show(t(e instanceof Error ? e.message : "Could not clear data."), "error");
    } finally {
      if (active.current) setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    await logout();
    if (!active.current) return;
    router.replace("/login");
  };

  const handleDeleteAccount = async () => {
    if (s.signedIn && !deletePassword) {
      setDeleteErr(t("Enter your password to confirm."));
      return;
    }
    setBusy(true);
    setDeleteErr("");
    try {
      await resetAll(deletePassword);
      if (!active.current) return;
      setConfirmDelete(false);
      router.replace("/");
    } catch (e) {
      if (!active.current) return;
      setDeleteErr(t(e instanceof Error ? e.message : "Could not delete account."));
    } finally {
      if (active.current) setBusy(false);
    }
  };

  if (!ready) {
    return (
      <main className="screen" dir={dir} aria-busy="true">
        <TopBar title={t("Profile")} back="/home" />
        <div className="content">
          <div className="skel" style={{ height: 100 }} />
          <div className="skel" style={{ height: 170 }} />
          <div className="skel" style={{ height: 220 }} />
        </div>
      </main>
    );
  }

  return (
    <main className="screen" dir={dir}>
      <TopBar title={t("Profile")} back="/home" />
      <div className="content">
        <section className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="between">
            <div className="row" style={{ gap: 12, minWidth: 0 }}>
              <span style={{ width: 48, height: 48, borderRadius: 24, background: "var(--primary-50)", color: "var(--primary-700)", display: "grid", placeItems: "center", fontWeight: 700, flex: "none" }}>
                {initials}
              </span>
              <div style={{ minWidth: 0 }}>
                <p className="t-body" style={{ fontWeight: 600 }}>{displayName}</p>
                <p className="t-small muted" style={{ overflowWrap: "anywhere" }}>{subtitle}</p>
                {s.meterNumber && (
                  <p className="t-caption muted">{t("Meter number")}: <span className="num">{s.meterNumber}</span></p>
                )}
              </div>
            </div>
            <button className="iconbtn" style={{ width: 40, height: 40 }} aria-label={t("Edit profile")} onClick={() => { setEditingProfile(!editingProfile); setProfileErr(""); }}>
              <Pencil size={18} />
            </button>
          </div>

          {editingProfile && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 8, borderTop: "1px solid var(--n-100)" }}>
              <div className="field">
                <label htmlFor="p-name">{t("Name")}</label>
                <div className="input" style={{ height: 44 }}>
                  <input id="p-name" value={nameInput} onChange={(e) => { setNameInput(e.target.value.slice(0, 80)); setProfileErr(""); }} />
                </div>
              </div>
              <div className="field">
                <label htmlFor="p-phone">{t("Mobile number (optional)")}</label>
                <div className="input" style={{ height: 44 }}>
                  <input id="p-phone" dir="ltr" inputMode="numeric" placeholder="03001234567" value={phoneInput} onChange={(e) => { setPhoneInput(e.target.value.replace(/[^\d]/g, "").slice(0, 11)); setProfileErr(""); }} />
                </div>
              </div>
              <div className="field">
                <label htmlFor="p-meter">{t("Meter number")}</label>
                <div className="input" style={{ height: 44 }}>
                  <input id="p-meter" dir="ltr" inputMode="numeric" placeholder="12345678" value={meterInput} onChange={(e) => { setMeterInput(e.target.value.replace(/[^\d]/g, "").slice(0, 8)); setProfileErr(""); }} />
                </div>
              </div>
              {profileErr && (
                <p className="help error" role="alert">
                  <AlertCircle size={14} style={{ flex: "none" }} />
                  {profileErr}
                </p>
              )}
              <div className="grid2">
                <Button kind="secondary" onClick={() => setEditingProfile(false)} disabled={savingProfile}>{t("Cancel")}</Button>
                <Button onClick={saveProfileForm} loading={savingProfile} disabled={savingProfile}>{t("Save")}</Button>
              </div>
            </div>
          )}
        </section>

        <section className="list">
          <div style={{ padding: "12px 16px 0" }}>
            <p className="t-small" style={{ fontWeight: 600 }}>{t("Household")}</p>
            <p className="t-caption muted">{t("Demo preview: family sharing is simulated.")}</p>
          </div>
          {members.map((m) => (
            <div key={m.name} className="lrow">
              <div className="row">
                <span style={{ width: 36, height: 36, borderRadius: 18, background: "var(--n-100)", display: "grid", placeItems: "center", fontSize: 13, fontWeight: 700 }}>{m.init}</span>
                <span>{t(m.name)} ({t(m.rel)})</span>
              </div>
              <span className="t-caption muted">{t("Can view")}</span>
            </div>
          ))}
          <button
            className="lrow"
            style={{ color: "var(--primary-600)", fontWeight: 600 }}
            onClick={() => toast.show(t("Demo preview: household sharing is not active yet."), "info")}
          >
            <span className="row"><UserPlus size={18} />{t("Invite member")}</span>
          </button>
        </section>

        <section className="list">
          <div className="lrow">
            <span>{t("Language")}</span>
            <div className="seg" style={{ width: 140 }}>
              <button aria-pressed={s.lang === "en"} onClick={() => handleToggle({ lang: "en" })}>EN</button>
              <button aria-pressed={s.lang === "ur"} onClick={() => handleToggle({ lang: "ur" })} className="urdu" style={{ lineHeight: 1 }}>اردو</button>
            </div>
          </div>
          <div className="lrow">
            <span>{t("Meter photo reminder")}</span>
            <Switch label={t("Meter photo reminder")} on={s.settings.photoReminder} onChange={(v) => handleToggle({ photoReminder: v })} />
          </div>
          <div className="lrow">
            <span>{t("200-unit warning")}</span>
            <Switch label={t("200-unit warning")} on={s.settings.warning200} onChange={(v) => handleToggle({ warning200: v })} />
          </div>
          <button
            className="lrow"
            onClick={() => toast.show(t("Help is on the way: open Bill and tap Check this bill if your bill looks wrong."), "info")}
          >
            <span>{t("Help and support")}</span>
            <ChevronRight className="flip-rtl" size={18} color="var(--n-500)" />
          </button>
          <button className="lrow" onClick={() => setConfirmReset(true)} disabled={busy}>
            <span>{t("Start fresh (empty account)")}</span>
            <ChevronRight className="flip-rtl" size={18} color="var(--n-500)" />
          </button>
        </section>

        <Button kind="link" style={{ color: "var(--danger)" }} onClick={() => { setConfirmDelete(true); setDeletePassword(""); setDeleteErr(""); }} disabled={busy}>
          {t("Delete my data")}
        </Button>
        <Button kind="secondary" onClick={handleLogout} disabled={busy}>{t("Log out")}</Button>
      </div>

      {confirmReset && (
        <Dialog
          title={t("Start fresh?")}
          body={t("This clears your saved readings, bills, and appliances while keeping your account.")}
          confirm={t("Start fresh")}
          danger
          onCancel={() => !busy && setConfirmReset(false)}
          onConfirm={handleStartEmpty}
        />
      )}

      {confirmMeterChange && (
        <Dialog
          title={t("Change meter number?")}
          body={t("Changing your meter number will clear your saved readings and bills so readings from different meters are not mixed.")}
          confirm={t("Clear and change meter")}
          danger
          onCancel={() => !savingProfile && setConfirmMeterChange(false)}
          onConfirm={() => applyProfileSave(true)}
        />
      )}

      {confirmDelete && !s.signedIn && (
        <Dialog
          title={t("Delete my data?")}
          body={t("This deletes all your readings and bills. This cannot be undone.")}
          confirm={t("Delete")}
          danger
          onCancel={() => !busy && setConfirmDelete(false)}
          onConfirm={handleDeleteAccount}
        />
      )}

      {confirmDelete && s.signedIn && (
        <div className="scrim" onClick={() => !busy && setConfirmDelete(false)}>
          <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="del-t" onClick={(e) => e.stopPropagation()}>
            <h2 id="del-t" className="t-h2">{t("Delete my account?")}</h2>
            <p className="t-body sub">{t("This permanently deletes your account, readings, bills, and appliances. Enter your password to confirm.")}</p>
            <div className="field">
              <label htmlFor="del-pw">{t("Password")}</label>
              <div className={`input ${deleteErr ? "error" : ""}`} style={{ height: 44 }}>
                <input
                  id="del-pw"
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(e) => { setDeletePassword(e.target.value); setDeleteErr(""); }}
                />
              </div>
              {deleteErr && <p className="help error" role="alert">{deleteErr}</p>}
            </div>
            <div className="grid2" style={{ marginTop: 8 }}>
              <Button kind="secondary" onClick={() => setConfirmDelete(false)} disabled={busy}>{t("Cancel")}</Button>
              <Button kind="danger" onClick={handleDeleteAccount} loading={busy} disabled={busy}>{t("Delete")}</Button>
            </div>
          </div>
        </div>
      )}
      {toast.node}
    </main>
  );
}
