import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  checkPassword,
  config,
  hashPassword,
  HttpError,
  meView,
  prisma,
  requireUser,
  signToken,
} from "../lib/core.js";
import { createLinkCode, verifyInitData } from "../lib/telegram.js";
import { notify } from "../lib/realtime.js";

const email = z.string().trim().toLowerCase().email("Некорректная почта").max(200);
const password = z.string().min(6, "Пароль — минимум 6 символов").max(200);
const name = z.string().trim().min(1, "Укажите имя").max(60);

export async function authRoutes(app: FastifyInstance) {
  app.post("/api/auth/register", async (req) => {
    const body = z.object({ email, password, name }).parse(req.body);
    const exists = await prisma.user.findUnique({ where: { email: body.email } });
    if (exists) throw new HttpError(409, "Аккаунт с такой почтой уже есть — войдите");
    const user = await prisma.user.create({
      data: { email: body.email, name: body.name, passwordHash: await hashPassword(body.password) },
    });
    return { token: signToken(user.id), user: meView(user) };
  });

  app.post("/api/auth/login", async (req) => {
    const body = z.object({ email, password: z.string() }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (!user?.passwordHash || !(await checkPassword(user.passwordHash, body.password))) {
      throw new HttpError(401, "Неверная почта или пароль");
    }
    return { token: signToken(user.id), user: meView(user) };
  });

  // Вход из Telegram Mini App: подпись initData проверяется на сервере
  app.post("/api/auth/telegram", async (req) => {
    const { initData } = z.object({ initData: z.string() }).parse(req.body);
    const tg = verifyInitData(initData);
    if (!tg) throw new HttpError(401, "Не удалось проверить данные Telegram");
    const telegramId = String(tg.id);
    let user = await prisma.user.findUnique({ where: { telegramId } });
    if (!user) {
      const fullName = [tg.first_name, tg.last_name].filter(Boolean).join(" ") || tg.username || "Санта";
      user = await prisma.user.create({ data: { telegramId, name: fullName.slice(0, 60) } });
    }
    return { token: signToken(user.id), user: meView(user) };
  });

  app.get("/api/config", async () => ({
    telegramBot: config.botUsername || null,
  }));

  app.get("/api/me", async (req) => meView(await requireUser(req)));

  app.patch("/api/me", async (req) => {
    const user = await requireUser(req);
    const body = z
      .object({
        name: name.optional(),
        avatar: z
          .string()
          .max(300_000, "Картинка слишком большая")
          .refine((v) => !v.startsWith("data:") || /^data:image\/(png|jpeg|webp);base64,/.test(v), "Неверный формат картинки")
          .nullable()
          .optional(),
        interests: z.array(z.string().max(40)).max(30).optional(),
        vibe: z.array(z.enum(["practical", "funny", "soulful", "tasty"])).max(4).optional(),
        dontGift: z.string().max(1000).optional(),
        onboarded: z.boolean().optional(),
      })
      .parse(req.body);
    const updated = await prisma.user.update({ where: { id: user.id }, data: body });
    return meView(updated);
  });

  // Привязка Telegram к уже существующему аккаунту
  app.post("/api/me/telegram", async (req) => {
    const user = await requireUser(req);
    const { initData } = z.object({ initData: z.string().optional() }).parse(req.body ?? {});
    if (initData) {
      // Из Mini App: сразу привязываем
      const tg = verifyInitData(initData);
      if (!tg) throw new HttpError(401, "Не удалось проверить данные Telegram");
      const taken = await prisma.user.findUnique({ where: { telegramId: String(tg.id) } });
      if (taken && taken.id !== user.id) throw new HttpError(409, "Этот Telegram уже привязан к другому аккаунту");
      await prisma.user.update({ where: { id: user.id }, data: { telegramId: String(tg.id) } });
      return { linked: true };
    }
    if (!config.botUsername) throw new HttpError(503, "Telegram-бот пока не настроен");
    return { url: `https://t.me/${config.botUsername}?start=link_${createLinkCode(user.id)}` };
  });

  app.delete("/api/me/telegram", async (req) => {
    const user = await requireUser(req);
    await prisma.user.update({ where: { id: user.id }, data: { telegramId: null } });
    return { ok: true };
  });

  // Удаление аккаунта. Нельзя, пока идёт обмен (после жеребьёвки и до вручения), —
  // иначе у кого-то пропадёт даритель.
  app.delete("/api/me", async (req) => {
    const user = await requireUser(req);
    const active = await prisma.group.findFirst({
      where: {
        status: "DRAWN",
        deliveryDate: { gt: new Date() },
        members: { some: { userId: user.id } },
      },
      select: { name: true },
    });
    if (active) {
      throw new HttpError(
        409,
        `Сейчас идёт обмен в группе «${active.name}». Удалить аккаунт можно после даты вручения.`,
      );
    }
    // Группы, где есть другие участники, передаём следующему участнику, а не удаляем
    const organized = await prisma.group.findMany({
      where: { organizerId: user.id },
      include: { members: { where: { userId: { not: user.id } }, orderBy: { joinedAt: "asc" }, take: 1 } },
    });
    for (const g of organized) {
      if (g.members[0]) {
        await prisma.group.update({ where: { id: g.id }, data: { organizerId: g.members[0].userId } });
        await notify(g.members[0].userId, `Вы стали организатором группы «${g.name}»`, `/groups/${g.id}`);
      }
    }
    await prisma.user.delete({ where: { id: user.id } });
    return { ok: true };
  });

  app.get("/api/notifications", async (req) => {
    const user = await requireUser(req);
    const items = await prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return items.map((n) => ({ id: n.id, text: n.text, link: n.link, read: !!n.readAt, createdAt: n.createdAt }));
  });

  app.post("/api/notifications/read", async (req) => {
    const user = await requireUser(req);
    await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  });
}
