export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public data: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const TOKEN_KEY = "santa_token";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) =>
  t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`/api${path}`, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers: {
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) {
      setToken(null);
      window.dispatchEvent(new Event("santa:logout"));
    }
    throw new ApiError(res.status, data.error || "Ошибка сети", data);
  }
  return data as T;
}

export type Me = {
  id: string;
  email: string | null;
  telegramLinked: boolean;
  name: string;
  avatar: string | null;
  interests: string[];
  vibe: string[];
  dontGift: string;
  onboarded: boolean;
};

export type PublicUser = { id: string; name: string; avatar: string | null };
export type Mode = "SURPRISE" | "HINTS" | "EXACT";

export type GroupSummary = {
  id: string;
  name: string;
  budget: number;
  currency: string;
  drawDate: string;
  deliveryDate: string;
  status: "OPEN" | "DRAWN";
  isOrganizer: boolean;
  memberCount: number;
};

export type GroupDetail = Omit<GroupSummary, "memberCount"> & {
  mode: Mode;
  inviteCode: string;
  revealOpen: boolean;
  members: (PublicUser & { isOrganizer: boolean; isMe: boolean; wishlistCount: number })[];
  exclusions: { id: string; a: PublicUser; b: PublicUser }[];
  me: {
    revealConsent: boolean;
    giftBought: boolean;
    giftReceived: boolean;
    unreadFromRecipient: number;
    unreadFromSanta: number;
  };
  progress: { total: number; bought: number; received: number } | null;
};

export type WishItem = { id: string; title: string; comment: string; url: string };

export type Recipient = {
  user: PublicUser;
  interests: string[];
  vibe: string[];
  dontGift: string;
  mode: Mode;
  wishlist: WishItem[];
  bought: boolean;
  received: boolean;
};

export type ChatMessage = { id: string; mine: boolean; text: string; createdAt: string };
export type Notification = { id: string; text: string; link: string; read: boolean; createdAt: string };
