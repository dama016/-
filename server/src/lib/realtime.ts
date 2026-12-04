import type { WebSocket } from "ws";
import { config, prisma } from "./core.js";
import { sendTelegram } from "./telegram.js";

// userId -> открытые сокеты
const sockets = new Map<string, Set<WebSocket>>();

export function addSocket(userId: string, ws: WebSocket) {
  let set = sockets.get(userId);
  if (!set) sockets.set(userId, (set = new Set()));
  set.add(ws);
  ws.on("close", () => {
    set!.delete(ws);
    if (set!.size === 0) sockets.delete(userId);
  });
}

export function push(userId: string, event: Record<string, unknown>) {
  const set = sockets.get(userId);
  if (!set) return;
  const data = JSON.stringify(event);
  for (const ws of set) if (ws.readyState === 1) ws.send(data);
}

export function isOnline(userId: string) {
  return (sockets.get(userId)?.size ?? 0) > 0;
}

/**
 * Уведомление: колокольчик в приложении + событие по WebSocket + Telegram (если подключён).
 * Текст уведомления не должен раскрывать, кто чей даритель.
 */
export async function notify(
  userId: string,
  text: string,
  link = "",
  opts: { telegram?: boolean } = {},
) {
  await prisma.notification.create({ data: { userId, text, link } });
  push(userId, { type: "notification" });
  if (opts.telegram !== false) {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { telegramId: true } });
    if (u?.telegramId) {
      await sendTelegram(u.telegramId, text, link ? `${config.appUrl}${link}` : undefined);
    }
  }
}
