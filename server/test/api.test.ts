import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/lib/core.js";

// Интеграционный тест: нужна база из DATABASE_URL (см. README)
let app: FastifyInstance;
const run = Date.now().toString(36);

type U = { token: string; id: string; name: string };

async function call(method: string, url: string, token?: string, body?: unknown) {
  const res = await app.inject({
    method: method as "GET",
    url,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    payload: body as object,
  });
  return { status: res.statusCode, body: res.json(), raw: res.body };
}

async function register(name: string): Promise<U> {
  const r = await call("POST", "/api/auth/register", undefined, {
    email: `${name}-${run}@test.local`,
    password: "secret123",
    name,
  });
  expect(r.status).toBe(200);
  return { token: r.body.token, id: r.body.user.id, name };
}

const users: U[] = [];
let groupId = "";

beforeAll(async () => {
  app = await buildApp();
  for (const n of ["org", "anna", "boris", "vika", "gleb"]) users.push(await register(n));
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: `-${run}@test.local` } } });
  await app.close();
  await prisma.$disconnect();
});

describe("полный сценарий", () => {
  it("создание группы, вступление, вишлист", async () => {
    const [org, ...rest] = users;
    const r = await call("POST", "/api/groups", org.token, {
      name: "Тест",
      budget: 5000,
      drawDate: new Date(Date.now() + 86400_000).toISOString(),
      deliveryDate: new Date(Date.now() + 2 * 86400_000).toISOString(),
      mode: "HINTS",
    });
    expect(r.status).toBe(200);
    groupId = r.body.id;
    const g = await call("GET", `/api/groups/${groupId}`, org.token);
    const code = g.body.inviteCode;
    for (const u of rest) {
      expect((await call("POST", "/api/groups/join", u.token, { code })).status).toBe(200);
      await call("POST", `/api/groups/${groupId}/wishlist`, u.token, {
        title: `подарок для ${u.name}`,
        url: "https://example.com/x",
      });
    }
    const after = await call("GET", `/api/groups/${groupId}`, org.token);
    expect(after.body.members).toHaveLength(5);
  });

  it("чужой не видит группу", async () => {
    const stranger = await register("stranger");
    expect((await call("GET", `/api/groups/${groupId}`, stranger.token)).status).toBe(404);
    expect((await call("GET", `/api/groups/${groupId}/recipient`, stranger.token)).status).toBe(404);
  });

  it("участник не может запустить жеребьёвку", async () => {
    expect((await call("POST", `/api/groups/${groupId}/draw`, users[1].token)).status).toBe(403);
  });

  it("невозможные исключения дают понятное сообщение", async () => {
    const [org, anna, boris, vika, gleb] = users;
    // org исключён со всеми
    const ids: string[] = [];
    for (const u of [anna, boris, vika, gleb]) {
      await call("POST", `/api/groups/${groupId}/exclusions`, org.token, { aUserId: org.id, bUserId: u.id });
    }
    const r = await call("POST", `/api/groups/${groupId}/draw`, org.token);
    expect(r.status).toBe(422);
    expect(r.body.problemNames).toContain("org");
    const g = await call("GET", `/api/groups/${groupId}`, org.token);
    for (const e of g.body.exclusions) {
      if (e.b.id === gleb.id || e.a.id === gleb.id) ids.push(e.id);
    }
    for (const id of ids) await call("DELETE", `/api/groups/${groupId}/exclusions/${id}`, org.token);
  });

  it("жеребьёвка и анонимность", async () => {
    const [org, , , , gleb] = users;
    const d = await call("POST", `/api/groups/${groupId}/draw`, org.token);
    expect(d.status).toBe(200);

    const receivers = new Set<string>();
    for (const u of users) {
      const r = await call("GET", `/api/groups/${groupId}/recipient`, u.token);
      expect(r.status).toBe(200);
      expect(r.body.user.id).not.toBe(u.id);
      receivers.add(r.body.user.id);
      // режим HINTS: ссылки скрыты сервером
      for (const w of r.body.wishlist) expect(w.url).toBe("");
      if (u.id === org.id) expect(r.body.user.id).toBe(gleb.id); // единственный разрешённый вариант
    }
    expect(receivers.size).toBe(5);

    // в карточке группы нет пар ни у кого, включая организатора
    const pairs = await prisma.assignment.findMany({ where: { groupId } });
    for (const u of users) {
      const g = await call("GET", `/api/groups/${groupId}`, u.token);
      expect(g.raw).not.toMatch(/giverId|receiverId|assignment/i);
      expect(g.body.progress).toEqual({ total: 5, bought: 0, received: 0 });
    }

    // чат: получатель не видит id дарителя
    const pair = pairs[0];
    const giver = users.find((u) => u.id === pair.giverId)!;
    const receiver = users.find((u) => u.id === pair.receiverId)!;
    expect((await call("POST", `/api/groups/${groupId}/chat/recipient`, giver.token, { text: "Привет!" })).status).toBe(200);
    const inbox = await call("GET", `/api/groups/${groupId}/chat/santa`, receiver.token);
    expect(inbox.body).toHaveLength(1);
    expect(inbox.body[0].mine).toBe(false);
    expect(inbox.raw).not.toContain(giver.id);
    expect(inbox.raw).not.toContain(giver.name);
    const notes = await call("GET", "/api/notifications", receiver.token);
    expect(notes.raw).not.toContain(giver.name);

    // статусы
    await call("POST", `/api/groups/${groupId}/status`, giver.token, { bought: true });
    await call("POST", `/api/groups/${groupId}/status`, receiver.token, { received: true });
    const g = await call("GET", `/api/groups/${groupId}`, users[0].token);
    expect(g.body.progress).toEqual({ total: 5, bought: 1, received: 1 });

    // раскрытие закрыто до даты вручения, после жеребьёвки нельзя вступить
    expect((await call("GET", `/api/groups/${groupId}/reveal`, giver.token)).status).toBe(403);
    const late = await register("late");
    expect((await call("POST", "/api/groups/join", late.token, { code: g.body.inviteCode })).status).toBe(409);
    // удалить аккаунт во время обмена нельзя
    expect((await call("DELETE", "/api/me", giver.token)).status).toBe(409);
    expect((await call("DELETE", "/api/me", late.token)).status).toBe(200);
  });
});
