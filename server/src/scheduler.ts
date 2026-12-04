import cron from "node-cron";
import { prisma, HttpError } from "./lib/core.js";
import { runDraw } from "./lib/groups.js";
import { notify } from "./lib/realtime.js";

/** Автоматическая жеребьёвка в назначенную дату. */
export async function autoDraws(log: (m: string) => void) {
  const due = await prisma.group.findMany({
    where: { status: "OPEN", drawDate: { lte: new Date() } },
    select: { id: true, name: true, organizerId: true, drawDate: true },
  });
  for (const g of due) {
    try {
      await runDraw(g.id);
      log(`auto draw done: ${g.id}`);
    } catch (e) {
      // Не получилось (мало людей или исключения) — сообщаем организатору один раз
      // и сдвигаем дату на сутки, чтобы не спамить каждую минуту.
      const reason = e instanceof HttpError ? e.message : "неизвестная ошибка";
      await prisma.group.update({
        where: { id: g.id },
        data: { drawDate: new Date(Date.now() + 24 * 3600_000) },
      });
      await notify(
        g.organizerId,
        `Автоматическая жеребьёвка в группе «${g.name}» не прошла: ${reason} Попробуем снова через сутки — или проведите её вручную.`,
        `/groups/${g.id}`,
      );
    }
  }
}

/** Напоминание за сутки до вручения. */
export async function deliveryReminders() {
  const soon = new Date(Date.now() + 24 * 3600_000);
  const groups = await prisma.group.findMany({
    where: { status: "DRAWN", reminderSentAt: null, deliveryDate: { lte: soon, gt: new Date() } },
    include: { assignments: true },
  });
  for (const g of groups) {
    await prisma.group.update({ where: { id: g.id }, data: { reminderSentAt: new Date() } });
    for (const a of g.assignments) {
      await notify(
        a.giverId,
        a.boughtAt
          ? `Завтра вручение подарков в группе «${g.name}»! Не забудьте подарок 🎁`
          : `Завтра вручение в группе «${g.name}», а подарок ещё не отмечен как купленный. Успеваете? 🎄`,
        `/groups/${g.id}`,
      );
    }
  }
}

/**
 * Раз в 10 минут, а не каждую минуту: бесплатная база Neon засыпает после 5 минут
 * без запросов, и частые проверки съели бы месячный лимит вычислений.
 * Плюс жеребьёвка по дате проверяется сразу при открытии группы (см. routes/groups.ts).
 */
export function startScheduler(log: (m: string) => void) {
  cron.schedule("*/10 * * * *", async () => {
    try {
      await autoDraws(log);
      await deliveryReminders();
    } catch (e) {
      log(`scheduler error: ${String(e)}`);
    }
  });
}
