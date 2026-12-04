import { randomInt } from "node:crypto";
import { draw } from "./draw.js";
import { HttpError, prisma } from "./core.js";
import { notify, push } from "./realtime.js";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // без похожих символов 0/O, 1/I

export async function newInviteCode() {
  for (;;) {
    const code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
    if (!(await prisma.group.findUnique({ where: { inviteCode: code } }))) return code;
  }
}

/** Участник группы или 404 (не раскрываем существование чужих групп). */
export async function requireMember(groupId: string, userId: string) {
  const m = await prisma.membership.findUnique({
    where: { groupId_userId: { groupId, userId } },
    include: { group: true },
  });
  if (!m) throw new HttpError(404, "Группа не найдена");
  return m;
}

export async function requireOrganizer(groupId: string, userId: string) {
  const m = await requireMember(groupId, userId);
  if (m.group.organizerId !== userId) throw new HttpError(403, "Это может только организатор");
  return m;
}

export function requireOpen(group: { status: string }) {
  if (group.status !== "OPEN") throw new HttpError(409, "После жеребьёвки это изменить нельзя");
}

export async function broadcastGroup(groupId: string) {
  const members = await prisma.membership.findMany({ where: { groupId }, select: { userId: true } });
  for (const m of members) push(m.userId, { type: "group", groupId });
}

/**
 * Проводит жеребьёвку на сервере. Защищено от двойного запуска
 * (кнопка организатора и автоматический запуск по дате).
 */
export async function runDraw(groupId: string) {
  const result = await prisma.$transaction(async (tx) => {
    const group = await tx.group.findUnique({
      where: { id: groupId },
      include: { members: { include: { user: { select: { id: true, name: true } } } }, exclusions: true },
    });
    if (!group) throw new HttpError(404, "Группа не найдена");
    if (group.status !== "OPEN") throw new HttpError(409, "Жеребьёвка уже проведена");

    const ids = group.members.map((m) => m.userId);
    const res = draw(
      ids,
      group.exclusions.map((e) => [e.aUserId, e.bUserId] as [string, string]),
    );
    if (!res.ok) {
      const names = res.problemIds.map((id) => group.members.find((m) => m.userId === id)?.user.name).filter(Boolean);
      throw new HttpError(422, res.reason, { problemNames: names });
    }

    // «захват» группы: если параллельно уже провели жеребьёвку, ничего не создаём
    const claimed = await tx.group.updateMany({
      where: { id: groupId, status: "OPEN" },
      data: { status: "DRAWN", drawnAt: new Date() },
    });
    if (claimed.count === 0) throw new HttpError(409, "Жеребьёвка уже проведена");

    await tx.assignment.createMany({
      data: [...res.pairs].map(([giverId, receiverId]) => ({ groupId, giverId, receiverId })),
    });
    return { group, ids };
  });

  for (const id of result.ids) {
    await notify(
      id,
      `Жеребьёвка в группе «${result.group.name}» проведена! Узнайте, кому вы готовите подарок.`,
      `/groups/${groupId}`,
    );
  }
  await broadcastGroup(groupId);
}
