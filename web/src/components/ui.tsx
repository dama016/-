import { createContext, useCallback, useContext, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router-dom";

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "gold" | "danger" | "outline";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}) {
  const v = {
    primary: "bg-berry hover:bg-berry-dark text-white shadow-[0_8px_24px_-8px_rgba(255,90,102,0.8)]",
    gold: "bg-gold hover:brightness-95 text-night shadow-[0_8px_24px_-8px_rgba(255,209,102,0.7)]",
    ghost: "bg-white/8 hover:bg-white/14 text-snow",
    outline: "border border-white/20 hover:bg-white/8 text-snow",
    danger: "bg-transparent border border-berry/50 text-berry hover:bg-berry/10",
  }[variant];
  const s = { sm: "px-3 py-2 text-sm rounded-xl", md: "px-5 py-3 rounded-2xl", lg: "px-6 py-4 text-lg rounded-2xl" }[size];
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-bold transition active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${v} ${s} ${className}`}
    >
      {loading && <span className="size-4 rounded-full border-2 border-current border-t-transparent animate-spin" />}
      {children}
    </button>
  );
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`glass rounded-3xl p-5 ${className}`}>{children}</div>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-mist">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-mist/80">{hint}</span>}
    </label>
  );
}

export function Avatar({ user, size = 40 }: { user: { name: string; avatar: string | null }; size?: number }) {
  const a = user.avatar;
  const style = { width: size, height: size, fontSize: size * 0.55 };
  if (a?.startsWith("data:") || a?.startsWith("http")) {
    return <img src={a} alt="" style={style} className="rounded-full object-cover shrink-0 ring-2 ring-white/15" />;
  }
  return (
    <span
      style={style}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-night-3 to-night-2 ring-2 ring-white/15"
    >
      {a || <span style={{ fontSize: size * 0.4 }} className="font-bold">{user.name.slice(0, 1).toUpperCase()}</span>}
    </span>
  );
}

export function Spinner() {
  return (
    <div className="flex justify-center py-16">
      <span className="size-8 rounded-full border-3 border-gold border-t-transparent animate-spin" />
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div className="rounded-2xl border border-berry/40 bg-berry/10 px-4 py-3 text-sm text-[#ffc2c7]">
      {(error as Error).message}
    </div>
  );
}

export function BackLink({ to, children = "Назад" }: { to: string; children?: ReactNode }) {
  return (
    <Link to={to} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-mist hover:text-snow">
      ← {children}
    </Link>
  );
}

export function Chip({ active, onClick, children }: { active?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${
        active ? "border-gold bg-gold text-night" : "border-white/15 bg-white/5 hover:bg-white/10"
      }`}
    >
      {children}
    </button>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-4 text-left cursor-pointer">
      <span>{label}</span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${checked ? "bg-pine" : "bg-white/15"}`}>
        <span className={`absolute top-1 size-5 rounded-full bg-white transition-all ${checked ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}

export function Progress({ value, total, color = "bg-pine" }: { value: number; total: number; color?: string }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
      <div className={`h-full rounded-full ${color} transition-all duration-700`} style={{ width: `${pct}%` }} />
    </div>
  );
}

// --- Тосты ---
const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const show = useCallback((m: string) => {
    setMsg(m);
    setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 2500);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && (
        <div className="fixed inset-x-0 bottom-6 z-50 flex justify-center px-4 fade-in">
          <div className="rounded-2xl bg-snow px-5 py-3 font-semibold text-night shadow-2xl">{msg}</div>
        </div>
      )}
    </ToastCtx.Provider>
  );
}
