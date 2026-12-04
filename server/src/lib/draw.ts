import { randomInt } from "node:crypto";

export type DrawResult =
  | { ok: true; pairs: Map<string, string> } // giver -> receiver
  | { ok: false; reason: string; problemIds: string[] };

function shuffle<T>(arr: T[], rand: (n: number) => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const cryptoRand = (n: number) => randomInt(n);

/**
 * Жеребьёвка как поиск совершенного паросочетания в двудольном графе
 * «даритель → возможный получатель» (алгоритм Куна на перемешанном графе).
 * Никто не дарит себе, исключённые пары не дарят друг другу (в обе стороны).
 * Если решения нет, возвращает понятную причину и участников, из-за которых она возникла.
 */
export function draw(
  ids: string[],
  exclusions: Array<[string, string]>,
  rand: (n: number) => number = cryptoRand,
): DrawResult {
  if (new Set(ids).size !== ids.length) throw new Error("duplicate ids");
  if (ids.length < 3) {
    return { ok: false, reason: "Для жеребьёвки нужно минимум 3 участника.", problemIds: [] };
  }

  const banned = new Set<string>();
  for (const [a, b] of exclusions) {
    banned.add(`${a}|${b}`);
    banned.add(`${b}|${a}`);
  }
  const allowed = (g: string, r: string) => g !== r && !banned.has(`${g}|${r}`);

  // Быстрая диагностика: у кого нет ни одного варианта
  const noOptions = ids.filter((g) => !ids.some((r) => allowed(g, r)));
  if (noOptions.length > 0) {
    return {
      ok: false,
      reason: "Некоторым участникам некому дарить: они исключены со всеми остальными.",
      problemIds: noOptions,
    };
  }

  const adj = new Map<string, string[]>();
  for (const g of ids) adj.set(g, shuffle(ids.filter((r) => allowed(g, r)), rand));

  const receiverOf = new Map<string, string>(); // receiver -> giver
  const tryKuhn = (g: string, seen: Set<string>): boolean => {
    for (const r of adj.get(g)!) {
      if (seen.has(r)) continue;
      seen.add(r);
      const cur = receiverOf.get(r);
      if (cur === undefined || tryKuhn(cur, seen)) {
        receiverOf.set(r, g);
        return true;
      }
    }
    return false;
  };

  const unmatched: string[] = [];
  for (const g of shuffle(ids, rand)) {
    if (!tryKuhn(g, new Set())) unmatched.push(g);
  }

  if (unmatched.length > 0) {
    // По теореме Холла: группа дарителей, которым на всех доступно меньше получателей, чем их самих
    return {
      ok: false,
      reason:
        "С такими исключениями жеребьёвка невозможна: этим участникам на всех не хватает получателей. Уберите часть исключений.",
      problemIds: unmatched,
    };
  }

  const pairs = new Map<string, string>();
  for (const [r, g] of receiverOf) pairs.set(g, r);
  return { ok: true, pairs };
}
