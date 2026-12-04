import { describe, expect, it } from "vitest";
import { draw } from "../src/lib/draw.js";

function check(ids: string[], ex: Array<[string, string]>, pairs: Map<string, string>) {
  expect(pairs.size).toBe(ids.length);
  // каждый дарит ровно одному и получает ровно от одного
  expect(new Set(pairs.values()).size).toBe(ids.length);
  for (const id of ids) expect(pairs.has(id)).toBe(true);
  for (const [g, r] of pairs) {
    expect(g).not.toBe(r);
    for (const [a, b] of ex) {
      expect([g, r].sort()).not.toEqual([a, b].sort());
    }
  }
}

const people = (n: number) => Array.from({ length: n }, (_, i) => `u${i}`);

describe("draw", () => {
  it("работает без исключений на разных размерах", () => {
    for (const n of [3, 4, 5, 6, 10, 50, 200]) {
      const ids = people(n);
      for (let t = 0; t < 20; t++) {
        const res = draw(ids, []);
        expect(res.ok).toBe(true);
        if (res.ok) check(ids, [], res.pairs);
      }
    }
  });

  it("соблюдает исключения", () => {
    const ids = people(6);
    const ex: Array<[string, string]> = [["u0", "u1"], ["u2", "u3"], ["u4", "u5"]];
    for (let t = 0; t < 200; t++) {
      const res = draw(ids, ex);
      expect(res.ok).toBe(true);
      if (res.ok) check(ids, ex, res.pairs);
    }
  });

  it("требует минимум 3 участника", () => {
    expect(draw(["a", "b"], []).ok).toBe(false);
    expect(draw([], []).ok).toBe(false);
  });

  it("сообщает, если участник исключён со всеми", () => {
    const res = draw(["a", "b", "c", "d"], [["a", "b"], ["a", "c"], ["a", "d"]]);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.problemIds).toEqual(["a"]);
      expect(res.reason).toMatch(/исключены/);
    }
  });

  it("сообщает, если решения нет по теореме Холла", () => {
    // 4 человека: a, b, c не могут дарить друг другу → все трое могут дарить только d
    const res = draw(["a", "b", "c", "d"], [["a", "b"], ["a", "c"], ["b", "c"]]);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.problemIds.length).toBeGreaterThan(0);
  });

  it("находит решение при плотных исключениях, если оно есть", () => {
    const ids = ["a", "b", "c", "d"];
    // две семьи: a,b и c,d — дарить можно только в другую семью
    const ex: Array<[string, string]> = [["a", "b"], ["c", "d"]];
    for (let t = 0; t < 50; t++) {
      const res = draw(ids, ex);
      expect(res.ok).toBe(true);
      if (res.ok) check(ids, ex, res.pairs);
    }
  });

  it("распределение случайное", () => {
    const ids = people(5);
    const seen = new Set<string>();
    for (let t = 0; t < 300; t++) {
      const res = draw(ids, []);
      if (res.ok) seen.add(res.pairs.get("u0")!);
    }
    expect(seen.size).toBe(4); // u0 выпадали все остальные
  });

  it("отклоняет дубликаты id", () => {
    expect(() => draw(["a", "a", "b"], [])).toThrow();
  });
});
