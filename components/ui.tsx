"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertTriangle, ArrowLeft, Bell, CheckCircle2, ChartColumn, FileText, Home, Info, Plug, WifiOff, XCircle,
} from "lucide-react";
import type { Status } from "@/lib/calc";
import { useT } from "@/lib/i18n";

export function TopBar({ title, back, action }: { title: string; back?: string | true | (() => void); action?: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const parent = path === "/complaint" ? "/bill/check" : path === "/bill/check" ? "/bill" : path === "/planner" ? "/appliances" : "/home";
  return (
    <header className="topbar">
      {back && (
        <button className="iconbtn" aria-label="Back" onClick={() => (typeof back === "function" ? back() : router.replace(back === true ? parent : back))}>
          <ArrowLeft size={24} />
        </button>
      )}
      <h1 style={{ paddingLeft: back ? 0 : 8 }}>{title}</h1>
      {action}
    </header>
  );
}

const tabs = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/usage", label: "Usage", icon: ChartColumn },
  { href: "/appliances", label: "Planner", icon: Plug },
  { href: "/bill", label: "Bill", icon: FileText },
];
export function BottomNav() {
  const path = usePathname();
  const { t } = useT();
  return (
    <nav className="bnav" aria-label="Main">
      {tabs.map(({ href, label, icon: Icon }) => {
        const active = path === href || (href === "/appliances" && path.startsWith("/planner"));
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}>
            <Icon size={22} strokeWidth={active ? 2.4 : 2} />
            {t(label)}
          </Link>
        );
      })}
    </nav>
  );
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "primary" | "secondary" | "link" | "danger"; loading?: boolean };
export function Button({ kind = "primary", loading, children, disabled, ...rest }: BtnProps) {
  return (
    <button className={`btn btn-${kind}`} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className="spin" aria-label="Loading" /> : children}
    </button>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  const { t } = useT();
  const Icon = status === "Safe" ? CheckCircle2 : status === "Careful" ? AlertTriangle : XCircle;
  return (
    <span className={`badge ${status}`}>
      <Icon size={14} /> {t(status)}
    </span>
  );
}

export function Banner({ type = "info", title, children, onClose, onClick }: { type?: "info" | "warning" | "error"; title: string; children?: React.ReactNode; onClose?: () => void; onClick?: () => void }) {
  const Icon = type === "error" ? XCircle : type === "warning" ? AlertTriangle : Info;
  return (
    <div className={`banner ${type}`} role={type === "error" ? "alert" : "status"} onClick={onClick} style={{ cursor: onClick ? "pointer" : undefined }}>
      <Icon className="ico" size={20} />
      <div style={{ flex: 1 }}>
        <p className="t-small" style={{ fontWeight: 600 }}>{title}</p>
        {children && <div className="t-small sub">{children}</div>}
      </div>
      {onClose && (
        <button className="iconbtn" style={{ width: 32, height: 32 }} aria-label="Close" onClick={(e) => { e.stopPropagation(); onClose(); }}>
          <XCircle size={18} />
        </button>
      )}
    </div>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2200);
    return () => clearTimeout(t);
  }, [msg]);
  const node = msg ? (
    <div className="toast" role="status" aria-live="polite">
      {msg.type === "success" ? <CheckCircle2 size={20} color="#4ade80" /> : msg.type === "error" ? <XCircle size={20} color="#f87171" /> : <Info size={20} color="#93c5fd" />}
      <span>{msg.text}</span>
    </div>
  ) : null;
  return { show: (text: string, type: "success" | "error" | "info" = "success") => setMsg({ text, type }), node };
}

export function Dialog({ title, body, confirm, danger, onConfirm, onCancel }: { title: string; body: string; confirm: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const { t } = useT();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCancel]);
  return (
    <div className="scrim" onClick={onCancel}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t" onClick={(e) => e.stopPropagation()}>
        <h2 id="dlg-t" className="t-h2">{title}</h2>
        <p className="t-body sub">{body}</p>
        <div className="grid2" style={{ marginTop: 8 }}>
          <Button kind="secondary" onClick={onCancel} autoFocus>{t("Cancel")}</Button>
          <Button kind={danger ? "danger" : "primary"} onClick={onConfirm}>{confirm}</Button>
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="empty">
      <div className="ico">{icon}</div>
      <h2 className="t-h2">{title}</h2>
      <p className="t-body sub" style={{ maxWidth: 280 }}>{text}</p>
      {action && <div style={{ width: "100%", maxWidth: 280, marginTop: 8 }}>{action}</div>}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

export function OfflineBanner() {
  const { t } = useT();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const up = () => setOffline(!navigator.onLine);
    up();
    window.addEventListener("online", up);
    window.addEventListener("offline", up);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", up); };
  }, []);
  if (!offline) return null;
  return (
    <div className="offline" role="status">
      <WifiOff size={16} /> {t("You’re offline")}. {t("Check your connection before saving changes.")}
    </div>
  );
}

export function BellButton({ count }: { count: number }) {
  return (
    <Link href="/alerts" className="iconbtn" aria-label={`Alerts${count ? `, ${count} new` : ""}`} style={{ position: "relative" }}>
      <Bell size={22} />
      {count > 0 && <span style={{ position: "absolute", top: 10, right: 12, width: 8, height: 8, borderRadius: 4, background: "var(--danger)" }} />}
    </Link>
  );
}
