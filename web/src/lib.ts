import type { Mode } from "./api";

export const INTERESTS = [
  "📚 Книги", "🎮 Игры", "🎵 Музыка", "🎬 Кино и сериалы", "🍳 Кулинария", "☕ Кофе и чай",
  "🏃 Спорт", "🧘 Йога", "✈️ Путешествия", "📷 Фото", "🎨 Рисование", "🧶 Рукоделие",
  "🌱 Растения", "🐾 Животные", "💻 Техника", "🧩 Настолки", "💄 Уход и косметика", "👗 Мода",
  "🏕️ Природа", "🍷 Гастрономия", "🚗 Авто", "🎭 Театр", "🧠 Саморазвитие", "🏠 Уют дома",
];

export const VIBES: { id: string; label: string; emoji: string; hint: string }[] = [
  { id: "practical", label: "Практичное", emoji: "🧰", hint: "то, чем буду пользоваться" },
  { id: "funny", label: "Смешное", emoji: "😂", hint: "чтобы посмеяться вместе" },
  { id: "soulful", label: "Душевное", emoji: "💌", hint: "со смыслом и теплом" },
  { id: "tasty", label: "Вкусное", emoji: "🍫", hint: "сладости, чай, деликатесы" },
];

export const MODES: { id: Mode; title: string; emoji: string; text: string }[] = [
  {
    id: "EXACT",
    title: "Точно в цель",
    emoji: "🎯",
    text: "Санта видит анкету, вишлист и ссылки на примеры. Подарок точно понравится.",
  },
  {
    id: "HINTS",
    title: "Подсказки",
    emoji: "💡",
    text: "Санта видит анкету и вишлист, но без ссылок — придётся немного угадать.",
  },
  {
    id: "SURPRISE",
    title: "Сюрприз",
    emoji: "🎁",
    text: "Санта видит только интересы и «что не дарить». Настоящий сюрприз!",
  },
];

export const AVATARS = ["🎅", "🤶", "🦌", "⛄", "🐧", "🦊", "🐻", "🐼", "🐰", "🦉", "🎄", "⭐", "🍪", "🧸", "🎁", "❄️"];

export function formatDate(d: string | Date) {
  return new Date(d).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
}

export function formatMoney(n: number, cur: string) {
  return `${n.toLocaleString("ru-RU")} ${cur}`;
}

export function daysUntil(d: string | Date) {
  const ms = new Date(d).getTime() - Date.now();
  return Math.ceil(ms / 86400_000);
}

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/** Уменьшает картинку до квадрата 256px и возвращает data URL (аватар). */
export async function resizeImage(file: File, size = 256): Promise<string> {
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const s = Math.min(img.width, img.height);
  ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
  return canvas.toDataURL("image/jpeg", 0.85);
}

// --- Telegram Mini App ---
type TgWebApp = {
  initData: string;
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  openLink?: (url: string) => void;
  openTelegramLink?: (url: string) => void;
  HapticFeedback?: { notificationOccurred: (t: "success" | "error" | "warning") => void };
};
export const tg: TgWebApp | null = (window as any).Telegram?.WebApp?.initData
  ? (window as any).Telegram.WebApp
  : null;

export function haptic(t: "success" | "error" | "warning" = "success") {
  tg?.HapticFeedback?.notificationOccurred(t);
}
