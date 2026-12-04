import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { HttpError, prisma, publicUser, requireUser } from "../lib/core.js";
import {
  broadcastGroup,
  newInviteCode,
  requireMember,
  requireOpen,
  requireOrganizer,
  runDraw,
} from "../lib/groups.js";
import { notify } from "../lib/realtime.js";

const groupInput = z.object({
  name: z.string().trim().min(1, "Укажите название").max(60),
  budget: z.coerce.number().int().min(0, "Бюджет не может быть отрицательным").max(100_000_000),
  currency: z.enum(["₸", "₽", "$", "€"]).default("₸"),
  drawDate: z.coerce.date(),
  deliveryDate: z.coerce.date(),
  mode: z.enum(["SURPRISE", "HINTS", "EXACT"]).default("EXACT"),
});

const wishInput = z.object({
  title: z.string().trim().min(1, "Укажите, что хотите").max(200),
  comment: z.string().trim().max(1000).default(""),
  url: z
    .string()
    .trim()
    .max(2000)
    .refine((v) => v === "" || /^https?:\/\//i.test(v), "Ссылка должна начинаться с http:// или https://")
    .default(""),
});

type Params = { id: string };

export async function groupRoutes(app: FastifyInstance) {
  // Мои группы
  app.get("/api/groups", async (req) => {
    const user = await requireUser(req);
    const ms = await prisma.membership.findMany({
      where: { userId: user.id },
      include: { group: { include: { _count: { select: { members: true } } } } },
      orderBy: { joinedAt: "desc" },
    });
    return ms.map(({ group: g }) => ({
      id: g.id,
      name: g.name,
      budget: g.budget,
      currency: g.currency,
      drawDate: g.drawDate,
      deliveryDate: g.deliveryDate,
      status: g.status,
      isOrganizer: g.organizerId === user.id,
      memberCount: g._count.members,
    }));
  });

  app.post("/api/groups", async (req) => {
    const user = await requireUser(req);
    const body = groupInput.parse(req.body);
    if (body.deliveryDate < body.drawDate) throw new HttpError(400, "Дата вручения должна быть не раньше жеребьёвки");
    const group = await prisma.group.create({
      data: {
        ...body,
        inviteCode: await newInviteCode(),
        organizerId: user.id,
        members: { create: { userId: user.id } }, // организатор тоже участвует
      },
    });
    return { id: group.id };
  });

  // Превью приглашения (до входа в группу)
  app.get<{ Params: { code: string } }>("/api/invite/:code", async (req) => {
    const g = await prisma.group.findUnique({
      where: { inviteCode: req.params.code.toUpperCase() },
      include: { organizer: true, _count: { select: { members: true } } },
    });
    if (!g) throw new HttpError(404, "Приглашение не найдено. Проверьте код.");
    return {
      name: g.name,
      budget: g.budget,
      currency: g.currency,
      drawDate: g.drawDate,
      deliveryDate: g.deliveryDate,
      status: g.status,
      organizer: g.organizer.name,
      memberCount: g._count.members,
    };
  });

  app.post("/api/groups/join", async (req) => {
    const user = await requireUser(req);
    const { code } = z.object({ code: z.string().trim().min(1) }).parse(req.body);
    const g = await prisma.group.findUnique({ where: { inviteCode: code.toUpperCase() } });
    if (!g) throw new HttpError(404, "Приглашение не найдено. Проверьте код.");
    const existing = await prisma.membership.findUnique({
      where: { groupId_userId: { groupId: g.id, userId: user.id } },
    });
    if (existing) return { id: g.id };
    if (g.status !== "OPEN") throw new HttpError(409, "Жеребьёвка в этой группе уже прошла — вступить нельзя");
    await prisma.membership.create({ data: { groupId: g.id, userId: user.id } });
    await notify(g.organizerId, `${user.name} вступил(а) в группу «${g.name}»`, `/groups/${g.id}`, { telegram: false });
    await broadcastGroup(g.id);
    return { id: g.id };
  });

  // Карточка группы. Пары здесь не отдаются никому, включая организатора.
  app.get<{ Params: Params }>("/api/groups/:id", async (req) => {
    const user = await requireUser(req);
    let m = await requireMember(req.params.id, user.id);
    // Дата жеребьёвки наступила, а планировщик ещё не успел — проводим сразу
    if (m.group.status === "OPEN" && m.group.drawDate <= new Date()) {
      try {
        await runDraw(m.groupId);
        m = await requireMember(req.params.id, user.id);
      } catch {
        /* мало людей или исключения — организатору сообщит планировщик */
      }
    }
    const g = m.group;
    const isOrganizer = g.organizerId === user.id;

    const [members, exclusions, assignments] = await Promise.all([
      prisma.membership.findMany({
        where: { groupId: g.id },
        include: { user: true, _count: { select: { wishlist: true } } },
        orderBy: { joinedAt: "asc" },
      }),
      isOrganizer ? prisma.exclusion.findMany({ where: { groupId: g.id } }) : Promise.resolve([]),
      prisma.assignment.findMany({
        where: { groupId: g.id },
        select: { giverId: true, receiverId: true, boughtAt: true, receivedAt: true, id: true },
      }),
    ]);

    const asGiver = assignments.find((a) => a.giverId === user.id);
    const asReceiver = assignments.find((a) => a.receiverId === user.id);
    const unread = async (assignmentId: string | undefined, fromGiver: boolean) =>
      assignmentId
        ? prisma.message.count({ where: { assignmentId, fromGiver, readAt: null } })
        : 0;

    const nameOf = (id: string) => members.find((x) => x.userId === id)?.user;
    return {
      id: g.id,
      name: g.name,
      budget: g.budget,
      currency: g.currency,
      drawDate: g.drawDate,
      deliveryDate: g.deliveryDate,
      mode: g.mode,
      status: g.status,
      inviteCode: g.inviteCode,
      isOrganizer,
      revealOpen: g.status === "DRAWN" && g.deliveryDate <= new Date(),
      members: members.map((x) => ({
        ...publicUser(x.user),
        isOrganizer: x.userId === g.organizerId,
        isMe: x.userId === user.id,
        wishlistCount: x._count.wishlist,
      })),
      exclusions: exclusions.map((e) => ({
        id: e.id,
        a: publicUser(nameOf(e.aUserId) ?? { id: e.aUserId, name: "?", avatar: null }),
        b: publicUser(nameOf(e.bUserId) ?? { id: e.bUserId, name: "?", avatar: null }),
      })),
      me: {
        revealConsent: m.revealConsent,
        giftBought: !!asGiver?.boughtAt,
        giftReceived: !!asReceiver?.receivedAt,
        unreadFromRecipient: await unread(asGiver?.id, false),
        unreadFromSanta: await unread(asReceiver?.id, true),
      },
      // общий прогресс — только числа, без имён пар
      progress:
        g.status === "DRAWN"
          ? {
              total: assignments.length,
              bought: assignments.filter((a) => a.boughtAt).length,
              received: assignments.filter((a) => a.receivedAt).length,
            }
          : null,
    };
  });

  app.patch<{ Params: Params }>("/api/groups/:id", async (req) => {
    const user = await requireUser(req);
    const m = await requireOrganizer(req.params.id, user.id);
    const body = groupInput.partial().parse(req.body);
    if (m.group.status !== "OPEN" && (body.mode || body.drawDate)) {
      throw new HttpError(409, "После жеребьёвки нельзя менять режим и дату жеребьёвки");
    }
    const drawDate = body.drawDate ?? m.group.drawDate;
    const deliveryDate = body.deliveryDate ?? m.group.deliveryDate;
    if (deliveryDate < drawDate) throw new HttpError(400, "Дата вручения должна быть не раньше жеребьёвки");
    await prisma.group.update({ where: { id: m.groupId }, data: body });
    await broadcastGroup(m.groupId);
    return { ok: true };
  });

  app.delete<{ Params: Params }>("/api/groups/:id", async (req) => {
    const user = await requireUser(req);
    const m = await requireOrganizer(req.params.id, user.id);
    await prisma.group.delete({ where: { id: m.groupId } });
    return { ok: true };
  });

  // Выход из группы / удаление участника организатором (только до жеребьёвки)
  app.delete<{ Params: Params & { userId: string } }>("/api/groups/:id/members/:userId", async (req) => {
    const user = await requireUser(req);
    const m = await requireMember(req.params.id, user.id);
    const target = req.params.userId;
    const isOrganizer = m.group.organizerId === user.id;
    if (target !== user.id && !isOrganizer) throw new HttpError(403, "Это может только организатор");
    if (target === m.group.organizerId) throw new HttpError(409, "Организатор не может выйти — удалите группу");
    requireOpen(m.group);
    await prisma.$transaction([
      prisma.membership.delete({ where: { groupId_userId: { groupId: m.groupId, userId: target } } }),
      prisma.exclusion.deleteMany({
        where: { groupId: m.groupId, OR: [{ aUserId: target }, { bUserId: target }] },
      }),
    ]);
    await broadcastGroup(m.groupId);
    return { ok: true };
  });

  app.post<{ Params: Params }>("/api/groups/:id/exclusions", async (req) => {
    const user = await requireUser(req);
    const m = await requireOrganizer(req.params.id, user.id);
    requireOpen(m.group);
    const { aUserId, bUserId } = z.object({ aUserId: z.string(), bUserId: z.string() }).parse(req.body);
    if (aUserId === bUserId) throw new HttpError(400, "Выберите двух разных участников");
    const count = await prisma.membership.count({
      where: { groupId: m.groupId, userId: { in: [aUserId, bUserId] } },
    });
    if (count !== 2) throw new HttpError(400, "Оба должны быть участниками группы");
    const [a, b] = [aUserId, bUserId].sort();
    await prisma.exclusion.upsert({
      where: { groupId_aUserId_bUserId: { groupId: m.groupId, aUserId: a, bUserId: b } },
      create: { groupId: m.groupId, aUserId: a, bUserId: b },
      update: {},
    });
    return { ok: true };
  });

  app.delete<{ Params: Params & { exId: string } }>("/api/groups/:id/exclusions/:exId", async (req) => {
    const user = await requireUser(req);
    const m = await requireOrganizer(req.params.id, user.id);
    requireOpen(m.group);
    await prisma.exclusion.deleteMany({ where: { id: req.params.exId, groupId: m.groupId } });
    return { ok: true };
  });

  app.post<{ Params: Params }>("/api/groups/:id/draw", async (req) => {
    const user = await requireUser(req);
    const m = await requireOrganizer(req.params.id, user.id);
    await runDraw(m.groupId);
    return { ok: true };
  });

  // Мой получатель — единственное место, где отдаётся результат жеребьёвки, и только дарителю
  app.get<{ Params: Params }>("/api/groups/:id/recipient", async (req) => {
    const user = await requireUser(req);
    const m = await requireMember(req.params.id, user.id);
    const a = await prisma.assignment.findUnique({
      where: { groupId_giverId: { groupId: m.groupId, giverId: user.id } },
    });
    if (!a) throw new HttpError(404, "Жеребьёвка ещё не проведена");
    const recv = await prisma.user.findUnique({ where: { id: a.receiverId } });
    const rm = await prisma.membership.findUnique({
      where: { groupId_userId: { groupId: m.groupId, userId: a.receiverId } },
      include: { wishlist: { orderBy: { createdAt: "asc" } } },
    });
    const mode = m.group.mode;
    return {
      user: recv ? publicUser(recv) : { id: "deleted", name: "Удалённый пользователь", avatar: null },
      interests: recv?.interests ?? [],
      vibe: recv?.vibe ?? [],
      dontGift: recv?.dontGift ?? "",
      mode,
      // скрытие по режиму группы делается здесь, на сервере
      wishlist:
        mode === "SURPRISE"
          ? []
          : (rm?.wishlist ?? []).map((w) => ({
              id: w.id,
              title: w.title,
              comment: w.comment,
              url: mode === "EXACT" ? w.url : "",
            })),
      bought: !!a.boughtAt,
      received: !!a.receivedAt,
    };
  });

  // Статусы: «куплен» ставит даритель, «получен» — получатель
  app.post<{ Params: Params }>("/api/groups/:id/status", async (req) => {
    const user = await requireUser(req);
    const m = await requireMember(req.params.id, user.id);
    const body = z.object({ bought: z.boolean().optional(), received: z.boolean().optional() }).parse(req.body);
    const g = m.group;
    if (body.bought !== undefined) {
      const a = await prisma.assignment.findUnique({
        where: { groupId_giverId: { groupId: g.id, giverId: user.id } },
      });
      if (!a) throw new HttpError(404, "Жеребьёвка ещё не проведена");
      await prisma.assignment.update({ where: { id: a.id }, data: { boughtAt: body.bought ? new Date() : null } });
      if (body.bought && !a.boughtAt) {
        await notify(a.receiverId, `Ваш Тайный Санта в группе «${g.name}» уже купил подарок 🎁`, `/groups/${g.id}`);
      }
    }
    if (body.received !== undefined) {
      const a = await prisma.assignment.findUnique({
        where: { groupId_receiverId: { groupId: g.id, receiverId: user.id } },
      });
      if (!a) throw new HttpError(404, "Жеребьёвка ещё не проведена");
      await prisma.assignment.update({ where: { id: a.id }, data: { receivedAt: body.received ? new Date() : null } });
      if (body.received && !a.receivedAt) {
        await notify(a.giverId, `Ваш получатель в группе «${g.name}» получил подарок! 🎉`, `/groups/${g.id}`);
      }
    }
    await broadcastGroup(g.id);
    return { ok: true };
  });

  app.patch<{ Params: Params }>("/api/groups/:id/membership", async (req) => {
    const user = await requireUser(req);
    const m = await requireMember(req.params.id, user.id);
    const { revealConsent } = z.object({ revealConsent: z.boolean() }).parse(req.body);
    await prisma.membership.update({ where: { id: m.id }, data: { revealConsent } });
    return { ok: true };
  });

  // Раскрытие в день вручения: показываем дарителя, только если он согласился
  app.get<{ Params: Params }>("/api/groups/:id/reveal", async (req) => {
    const user = await requireUser(req);
    const m = await requireMember(req.params.id, user.id);
    const g = m.group;
    if (g.status !== "DRAWN" || g.deliveryDate > new Date()) {
      throw new HttpError(403, "Раскрытие откроется в день вручения");
    }
    const [assignments, members] = await Promise.all([
      prisma.assignment.findMany({ where: { groupId: g.id } }),
      prisma.membership.findMany({ where: { groupId: g.id }, include: { user: true } }),
    ]);
    const byId = new Map(members.map((x) => [x.userId, x]));
    const pairs = assignments.map((a) => {
      const giver = byId.get(a.giverId);
      const receiver = byId.get(a.receiverId);
      return {
        receiver: receiver ? publicUser(receiver.user) : { id: a.receiverId, name: "Удалённый пользователь", avatar: null },
        giver: giver?.revealConsent ? publicUser(giver.user) : null,
        received: !!a.receivedAt,
      };
    });
    // порядок перемешиваем, чтобы по нему ничего нельзя было восстановить
    pairs.sort(() => Math.random() - 0.5);
    return { pairs };
  });

  // --- Мой вишлист в группе ---
  app.get<{ Params: Params }>("/api/groups/:id/wishlist", async (req) => {
    const user = await requireUser(req);
    const m = await requireMember(req.params.id, user.id);
    const items = await prisma.wishlistItem.findMany({
      where: { membershipId: m.id },
      orderBy: { createdAt: "asc" },
    });
    return items.map((w) => ({ id: w.id, title: w.title, comment: w.comment, url: w.url }));
  });

  app.post<{ Params: Params }>("/api/groups/:id/wishlist", async (req) => {
    const user = await requireUser(req);
    const m = await requireMember(req.params.id, user.id);
    const body = wishInput.parse(req.body);
    if ((await prisma.wishlistItem.count({ where: { membershipId: m.id } })) >= 30) {
      throw new HttpError(400, "Максимум 30 позиций");
    }
    const item = await prisma.wishlistItem.create({ data: { ...body, membershipId: m.id } });
    await broadcastGroup(m.groupId);
    return { id: item.id };
  });

  app.patch<{ Params: Params & { itemId: string } }>("/api/groups/:id/wishlist/:itemId", async (req) => {
    const user = await requireUser(req);
    const m = await requireMember(req.params.id, user.id);
    const body = wishInput.partial().parse(req.body);
    const r = await prisma.wishlistItem.updateMany({ where: { id: req.params.itemId, membershipId: m.id }, data: body });
    if (r.count === 0) throw new HttpError(404, "Позиция не найдена");
    return { ok: true };
  });

  app.delete<{ Params: Params & { itemId: string } }>("/api/groups/:id/wishlist/:itemId", async (req) => {
    const user = await requireUser(req);
    const m = await requireMember(req.params.id, user.id);
    await prisma.wishlistItem.deleteMany({ where: { id: req.params.itemId, membershipId: m.id } });
    await broadcastGroup(m.groupId);
    return { ok: true };
  });
}
