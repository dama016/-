import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Notification } from "../api";
import { useAuth } from "../auth";
import { Avatar } from "./ui";

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
      <img src="/favicon.svg" alt="" className="size-8" />
      <span>
        тайный<span className="text-gold">·</span>санта
      </span>
    </Link>
  );
}

function Bell() {
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const qc = useQueryClient();
  const ref = useRef<HTMLDivElement>(null);
  const { data = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api<Notification[]>("/notifications"),
    refetchInterval: 60_000,
  });
  const markRead = useMutation({
    mutationFn: () => api("/notifications/read", { body: {} }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const unread = data.filter((n) => !n.read).length;

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        aria-label="Уведомления"
        className="relative grid size-10 place-items-center rounded-full bg-white/8 hover:bg-white/14 cursor-pointer"
        onClick={() => {
          setOpen(!open);
          if (!open && unread) markRead.mutate();
        }}
      >
        <span className="text-lg">🔔</span>
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-berry px-1 text-xs font-bold">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="glass absolute right-0 top-12 z-40 max-h-[70vh] w-[min(92vw,360px)] overflow-auto rounded-2xl !bg-night-2/95 p-2 shadow-2xl fade-in">
          {data.length === 0 && <p className="p-4 text-center text-sm text-mist">Пока тишина ❄️</p>}
          {data.map((n) => (
            <button
              key={n.id}
              onClick={() => {
                setOpen(false);
                if (n.link) nav(n.link);
              }}
              className={`block w-full rounded-xl px-3 py-2.5 text-left text-sm hover:bg-white/8 cursor-pointer ${n.read ? "text-mist" : ""}`}
            >
              {!n.read && <span className="mr-1.5 inline-block size-2 rounded-full bg-berry" />}
              {n.text}
              <span className="mt-0.5 block text-xs text-mist/70">
                {new Date(n.createdAt).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Layout({ children, wide }: { children: ReactNode; wide?: boolean }) {
  const { me } = useAuth();
  return (
    <div className="relative min-h-screen">
      <div className="snow" />
      <header className="relative z-20 mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
        <Logo />
        {me ? (
          <div className="flex items-center gap-2">
            <Bell />
            <Link to="/profile" aria-label="Профиль">
              <Avatar user={me} size={40} />
            </Link>
          </div>
        ) : (
          <Link to="/login" className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/15">
            Войти
          </Link>
        )}
      </header>
      <main className={`relative z-10 mx-auto px-4 pb-16 ${wide ? "max-w-5xl" : "max-w-xl"}`}>{children}</main>
    </div>
  );
}
