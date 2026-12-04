import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { config, prisma } from "./core.js";

export type TgUser = { id: number; first_name?: string; last_name?: string; username?: string; photo_url?: string };

/** Проверка подписи initData из Telegram Mini App. */
export function verifyInitData(initData: string, botToken = config.botToken, maxAgeSec = 86400): TgUser | null {
  if (!botToken || !initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(dataCheck).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(hash, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const authDate = Number(params.get("auth_date") || 0);
  if (!authDate || Date.now() / 1000 - authDate > maxAgeSec) return null;
  try {
    return JSON.parse(params.get("user") || "null");
  } catch {
    return null;
  }
}

async function api(method: string, body: Record<string, unknown>) {
  if (!config.botToken) return null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${config.botToken}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await res.json()) as { ok: boolean; result?: unknown };
  } catch {
    return null;
  }
}

export async function sendTelegram(chatId: string, text: string, url?: string) {
  const button =
    url && url.startsWith("https://")
      ? { reply_markup: { inline_keyboard: [[{ text: "Открыть", web_app: { url } }]] } }
      : {};
  await api("sendMessage", { chat_id: chatId, text: `🎅 ${text}`, ...button });
}

// Одноразовые коды для привязки Telegram к аккаунту через бота: /start link_<code>
const linkCodes = new Map<string, { userId: string; exp: number }>();

export function createLinkCode(userId: string) {
  const code = randomBytes(12).toString("base64url");
  linkCodes.set(code, { userId, exp: Date.now() + 15 * 60_000 });
  return code;
}

async function handleUpdate(update: any) {
  const msg = update.message;
  if (!msg?.text || !msg.from) return;
  const chatId = String(msg.chat.id);
  const tgId = String(msg.from.id);
  const [cmd, payload] = msg.text.trim().split(/\s+/, 2);
  if (cmd !== "/start") return;

  if (payload?.startsWith("link_")) {
    const entry = linkCodes.get(payload.slice(5));
    linkCodes.delete(payload.slice(5));
    if (!entry || entry.exp < Date.now()) {
      await sendTelegram(chatId, "Ссылка устарела. Нажмите «Подключить Telegram» в профиле ещё раз.");
      return;
    }
    const taken = await prisma.user.findUnique({ where: { telegramId: tgId } });
    if (taken && taken.id !== entry.userId) {
      await sendTelegram(chatId, "Этот Telegram уже привязан к другому аккаунту.");
      return;
    }
    await prisma.user.update({ where: { id: entry.userId }, data: { telegramId: tgId } });
    await sendTelegram(chatId, "Telegram подключён! Сюда будут приходить уведомления о жеребьёвке, сообщениях и дате вручения.", config.appUrl);
    return;
  }
  await sendTelegram(chatId, "Привет! Я помогу провести Тайного Санту: создайте группу, позовите друзей и проведите жеребьёвку.", config.appUrl);
}

/** Long polling бота (не нужен публичный webhook). Работает, только если задан токен. */
export async function startBot(log: (m: string) => void) {
  if (!config.botToken) return;
  await api("deleteWebhook", {});
  if (config.appUrl.startsWith("https://")) {
    await api("setChatMenuButton", {
      menu_button: { type: "web_app", text: "Открыть", web_app: { url: config.appUrl } },
    });
  }
  log("Telegram bot polling started");
  let offset = 0;
  for (;;) {
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${config.botToken}/getUpdates?timeout=30&offset=${offset}`,
      );
      const data = (await res.json()) as { ok: boolean; result: any[] };
      if (!data.ok) {
        await new Promise((r) => setTimeout(r, 5000));
        continue;
      }
      for (const u of data.result) {
        offset = u.update_id + 1;
        handleUpdate(u).catch(() => {});
      }
    } catch {
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}
