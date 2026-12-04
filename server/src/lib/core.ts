import { PrismaClient } from "@prisma/client";
import { hash, verify } from "@node-rs/argon2";
import jwt from "jsonwebtoken";
import type { FastifyRequest } from "fastify";

export const prisma = new PrismaClient();

export const config = {
  jwtSecret: process.env.JWT_SECRET || "dev-secret-change-me",
  appUrl: (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, ""),
  botToken: process.env.TELEGRAM_BOT_TOKEN || "",
  botUsername: process.env.TELEGRAM_BOT_USERNAME || "",
};

if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is required in production");
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export const hashPassword = (p: string) => hash(p);
export const checkPassword = (h: string, p: string) => verify(h, p);

export function signToken(userId: string) {
  return jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: "60d" });
}

export function userIdFromToken(token: string | undefined): string | null {
  if (!token) return null;
  try {
    const p = jwt.verify(token, config.jwtSecret) as { sub: string };
    return p.sub;
  } catch {
    return null;
  }
}

export async function requireUser(req: FastifyRequest) {
  const auth = req.headers.authorization;
  const id = userIdFromToken(auth?.startsWith("Bearer ") ? auth.slice(7) : undefined);
  if (!id) throw new HttpError(401, "Нужно войти");
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new HttpError(401, "Аккаунт не найден");
  return user;
}

export function publicUser(u: { id: string; name: string; avatar: string | null }) {
  return { id: u.id, name: u.name, avatar: u.avatar };
}

export function meView(u: {
  id: string;
  email: string | null;
  telegramId: string | null;
  name: string;
  avatar: string | null;
  interests: string[];
  vibe: string[];
  dontGift: string;
  onboarded: boolean;
}) {
  return {
    id: u.id,
    email: u.email,
    telegramLinked: !!u.telegramId,
    name: u.name,
    avatar: u.avatar,
    interests: u.interests,
    vibe: u.vibe,
    dontGift: u.dontGift,
    onboarded: u.onboarded,
  };
}
