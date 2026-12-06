"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertTriangle, ArrowLeft, ArrowRight, Bell, CheckCircle2, ChartColumn, FileText, Home, Info, Plug, WifiOff, XCircle,
} from "lucide-react";
import type { Status } from "@/lib/calc";
import { useT } from "@/lib/i18n";

/** Back arrow that always points "backwards" for the reading direction (left in English, right in Urdu). */
export function BackIcon({ size = 24 }: { size?: number }) {
  const { urdu } = useT();
  return urdu ? <ArrowRight size={size} aria-hidden /> : <ArrowLeft size={size} aria-hidden />;
}

/** Logical parent of each sub-screen: the top-bar back arrow always goes "up" one level. */
export function parentOf(path: string) {
  if (path.startsWith("/complaint")) return "/bill/check";
  if (path.startsWith("/bill/check") || path.startsWith("/bill/details")) return "/bill";
  if (path.startsWith("/planner")) return "/appliances";
  return "/home";
}

export function BackButton({ onClick, color }: { onClick: () => void; color?: string }) {
  const { t } = useT();
  return (
    <button className="iconbtn" aria-label={t("Back")} onClick={onClick} style={color ? { color } : undefined}>
      <BackIcon />
    </button>
  );
}

export function TopBar({ title, back, action }: { title: string; back?: string | true | (() => void); action?: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  return (
    <header className="topbar">
      {back && (
        <BackButton onClick={() => (typeof back === "function" ? back() : router.replace(back === true ? parentOf(path) : back))} />
      )}
      <h1 style={{ paddingInlineStart: back ? 0 : 8 }}>{title}</h1>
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
  const { t } = useT();
  return (
    <button className={`btn btn-${kind}`} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className="spin" role="status" aria-label={t("Loading")} /> : children}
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
  const { t } = useT();
  const Icon = type === "error" ? XCircle : type === "warning" ? AlertTriangle : Info;
  return (
    <div
      className={`banner ${type}`}
      role={type === "error" ? "alert" : "status"}
      onClick={onClick}
      onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined}
      tabIndex={onClick ? 0 : undefined}
      style={{ cursor: onClick ? "pointer" : undefined }}
    >
      <Icon className="ico" size={20} />
      <div style={{ flex: 1 }}>
        <p className="t-small" style={{ fontWeight: 600 }}>{title}</p>
        {children && <div className="t-small sub">{children}</div>}
      </div>
      {onClose && (
        <button className="iconbtn" style={{ width: 32, height: 32 }} aria-label={t("Close")} onClick={(e) => { e.stopPropagation(); onClose(); }}>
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
  const { t } = useT();
  return (
    <Link href="/alerts" className="iconbtn" aria-label={count ? t("Alerts, {n} new", { n: count }) : t("Alerts")} style={{ position: "relative" }}>
      <Bell size={22} />
      {count > 0 && <span style={{ position: "absolute", top: 10, insetInlineEnd: 12, width: 8, height: 8, borderRadius: 4, background: "var(--danger)" }} />}
    </Link>
  );
}
