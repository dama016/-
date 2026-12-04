import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { HttpError, prisma, requireUser, userIdFromToken } from "../lib/core.js";
import { requireMember } from "../lib/groups.js";
import { addSocket, notify, push } from "../lib/realtime.js";

type Side = "recipient" | "santa";
type Params = { id: string; side: Side };

/**
 * Анонимный чат. side=recipient — я даритель и пишу своему получателю;
 * side=santa — я получатель и пишу своему Санте. Сервер сам находит пару по
 * текущему пользователю: клиент не передаёт и не получает id собеседника.
 */
async function resolve(groupId: string, userId: string, side: string) {
  if (side !== "recipient" && side !== "santa") throw new HttpError(404, "Чат не найден");
  const m = await requireMember(groupId, userId);
  const a = await prisma.assignment.findUnique({
    where:
      side === "recipient"
        ? { groupId_giverId: { groupId, giverId: userId } }
        : { groupId_receiverId: { groupId, receiverId: userId } },
  });
  if (!a) throw new HttpError(404, "Чат откроется после жеребьёвки");
  const iAmGiver = side === "recipient";
  return { m, a, iAmGiver, otherId: iAmGiver ? a.receiverId : a.giverId };
}

export async function chatRoutes(app: FastifyInstance) {
  app.get<{ Params: Params }>("/api/groups/:id/chat/:side", async (req) => {
    const user = await requireUser(req);
    const { a, iAmGiver } = await resolve(req.params.id, user.id, req.params.side);
    const messages = await prisma.message.findMany({
      where: { assignmentId: a.id },
      orderBy: { createdAt: "asc" },
      take: 500,
    });
    // помечаем входящие прочитанными
    await prisma.message.updateMany({
      where: { assignmentId: a.id, fromGiver: !iAmGiver, readAt: null },
      data: { readAt: new Date() },
    });
    return messages.map((msg) => ({
      id: msg.id,
      mine: msg.fromGiver === iAmGiver,
      text: msg.text,
      createdAt: msg.createdAt,
    }));
  });

  app.post<{ Params: Params }>("/api/groups/:id/chat/:side", async (req) => {
    const user = await requireUser(req);
    const { m, a, iAmGiver, otherId } = await resolve(req.params.id, user.id, req.params.side);
    const { text } = z.object({ text: z.string().trim().min(1).max(2000) }).parse(req.body);
    const msg = await prisma.message.create({ data: { assignmentId: a.id, fromGiver: iAmGiver, text } });

    // Собеседник видит этот чат «с другой стороны»
    const otherSide: Side = iAmGiver ? "santa" : "recipient";
    push(otherId, { type: "chat", groupId: m.groupId, side: otherSide });
    push(user.id, { type: "chat", groupId: m.groupId, side: req.params.side });
    await notify(
      otherId,
      iAmGiver
        ? `Новое сообщение от вашего Тайного Санты в группе «${m.group.name}»`
        : `Ваш получатель в группе «${m.group.name}» написал вам`,
      `/groups/${m.groupId}/chat/${otherSide}`,
    );
    return { id: msg.id, mine: true, text: msg.text, createdAt: msg.createdAt };
  });

  // WebSocket для событий в реальном времени (новые сообщения, обновления группы, уведомления)
  app.get("/api/ws", { websocket: true }, (socket, req) => {
    const token = (req.query as { token?: string }).token;
    const userId = userIdFromToken(token);
    if (!userId) {
      socket.close(4001, "unauthorized");
      return;
    }
    addSocket(userId, socket);
    socket.on("message", (d) => {
      if (String(d) === "ping") socket.send("pong");
    });
  });
}
