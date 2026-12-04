"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, UserPlus } from "lucide-react";
import { useStore } from "@/lib/store";
import { Button, Dialog, Switch, TopBar, useToast } from "@/components/ui";
import { useT } from "@/lib/i18n";

const members = [{ init: "SR", name: "Sana Raza", rel: "Spouse" }, { init: "AR", name: "Ahmed Raza", rel: "Son" }];

// S15 Profile, Household and Settings
export default function Profile() {
  const router = useRouter();
  const { s, set, resetAll, startEmpty } = useStore();
  const { t, dir } = useT();
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const phone = s.phone ? `+92 ${s.phone.slice(1, 4)} •••• ${s.phone.slice(-3)}` : t("Guest");
  return (
    <main className="screen" dir={dir}>
      <TopBar title={t("Profile")} back="/home" />
      <div className="content">
        <section className="card row" style={{ gap: 12 }}>
          <span style={{ width: 48, height: 48, borderRadius: 24, background: "var(--primary-50)", color: "var(--primary-700)", display: "grid", placeItems: "center", fontWeight: 700 }}>AR</span>
          <div><p className="t-body" style={{ fontWeight: 600 }}>{t("Ali Raza")}</p><p className="t-small muted">{phone}</p></div>
        </section>
        <section className="list">
          <div style={{ padding: "12px 16px 0" }}><p className="t-small" style={{ fontWeight: 600 }}>{t("Household")}</p>
            <p className="t-caption muted">{t("Family can see your usage, never your photos.")}</p></div>
          {members.map((m) => (
            <div key={m.name} className="lrow">
              <div className="row"><span style={{ width: 36, height: 36, borderRadius: 18, background: "var(--n-100)", display: "grid", placeItems: "center", fontSize: 13, fontWeight: 700 }}>{m.init}</span>
                <span>{t(m.name)} ({t(m.rel)})</span></div>
              <span className="t-caption muted">{t("Can view")}</span>
            </div>
          ))}
          <button className="lrow" style={{ color: "var(--primary-600)", fontWeight: 600 }} onClick={() => toast.show(t("Invite link copied. Send it on WhatsApp."), "info")}><span className="row"><UserPlus size={18} />{t("Invite member")}</span></button>
        </section>
        <section className="list">
          <div className="lrow"><span>{t("Language")}</span>
            <div className="seg" style={{ width: 140 }}>
              <button aria-pressed={s.lang === "en"} onClick={() => set({ lang: "en" })}>EN</button>
              <button aria-pressed={s.lang === "ur"} onClick={() => set({ lang: "ur" })} className="urdu" style={{ lineHeight: 1 }}>اردو</button>
            </div></div>
          <div className="lrow"><span>{t("Meter photo reminder")}</span><Switch label={t("Meter photo reminder")} on={s.settings.photoReminder} onChange={(v) => set({ settings: { ...s.settings, photoReminder: v } })} /></div>
          <div className="lrow"><span>{t("200-unit warning")}</span><Switch label={t("200-unit warning")} on={s.settings.warning200} onChange={(v) => set({ settings: { ...s.settings, warning200: v } })} /></div>
          <button className="lrow" onClick={() => toast.show(t("Help is on the way: open Bill and tap Check this bill if your bill looks wrong."), "info")}><span>{t("Help and support")}</span><ChevronRight size={18} color="var(--n-500)" /></button>
          <button className="lrow" onClick={() => { startEmpty(); router.push("/home"); }}><span>{t("Start fresh (empty account)")}</span><ChevronRight size={18} color="var(--n-500)" /></button>
        </section>
        <Button kind="link" style={{ color: "var(--danger)" }} onClick={() => setConfirmDelete(true)}>{t("Delete my data")}</Button>
        <Button kind="secondary" onClick={() => { set({ signedIn: false, guest: false }); router.push("/login"); }}>{t("Log out")}</Button>
      </div>
      {confirmDelete && (
        <Dialog title={t("Delete my data?")} body={t("This deletes all your readings and bills. This cannot be undone.")} confirm={t("Delete")} danger
          onCancel={() => setConfirmDelete(false)} onConfirm={() => { resetAll(); router.push("/"); }} />
      )}
      {toast.node}
    </main>
  );
}
