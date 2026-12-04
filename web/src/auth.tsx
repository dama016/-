import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, getToken, setToken, type Me } from "./api";
import { tg } from "./lib";

type AuthCtx = {
  me: Me | null;
  loading: boolean;
  login: (token: string, me: Me) => void;
  logout: () => void;
  setMe: (me: Me) => void;
};

const Ctx = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const qc = useQueryClient();

  const login = useCallback((token: string, user: Me) => {
    setToken(token);
    setMe(user);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setMe(null);
    qc.clear();
  }, [qc]);

  useEffect(() => {
    (async () => {
      try {
        if (getToken()) {
          setMe(await api<Me>("/me"));
        } else if (tg) {
          // Внутри Telegram Mini App входим автоматически по подписанным данным
          const r = await api<{ token: string; user: Me }>("/auth/telegram", { body: { initData: tg.initData } });
          login(r.token, r.user);
        }
      } catch {
        /* не вошли — покажем экран входа */
      } finally {
        setLoading(false);
      }
    })();
    const onLogout = () => setMe(null);
    window.addEventListener("santa:logout", onLogout);
    return () => window.removeEventListener("santa:logout", onLogout);
  }, [login]);

  useRealtime(me?.id ?? null);

  return <Ctx.Provider value={{ me, loading, login, logout, setMe }}>{children}</Ctx.Provider>;
}

/** WebSocket: при событиях сервера обновляем нужные данные. */
function useRealtime(userId: string | null) {
  const qc = useQueryClient();
  const retry = useRef(0);
  useEffect(() => {
    if (!userId) return;
    let ws: WebSocket | null = null;
    let closed = false;
    let ping: number;
    const connect = () => {
      const proto = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${location.host}/api/ws?token=${encodeURIComponent(getToken() ?? "")}`);
      ws.onopen = () => {
        retry.current = 0;
        ping = window.setInterval(() => ws?.readyState === 1 && ws.send("ping"), 25_000);
      };
      ws.onmessage = (e) => {
        if (e.data === "pong") return;
        const ev = JSON.parse(e.data);
        if (ev.type === "notification") qc.invalidateQueries({ queryKey: ["notifications"] });
        if (ev.type === "group") {
          qc.invalidateQueries({ queryKey: ["group", ev.groupId] });
          qc.invalidateQueries({ queryKey: ["groups"] });
        }
        if (ev.type === "chat") {
          qc.invalidateQueries({ queryKey: ["chat", ev.groupId, ev.side] });
          qc.invalidateQueries({ queryKey: ["group", ev.groupId] });
        }
      };
      ws.onclose = () => {
        clearInterval(ping);
        if (closed) return;
        const delay = Math.min(15_000, 1000 * 2 ** retry.current++);
        setTimeout(connect, delay);
      };
    };
    connect();
    return () => {
      closed = true;
      clearInterval(ping);
      ws?.close();
    };
  }, [userId, qc]);
}
