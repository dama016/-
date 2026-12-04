import Fastify from "fastify";
import websocket from "@fastify/websocket";
import fastifyStatic from "@fastify/static";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { ZodError } from "zod";
import { HttpError } from "./lib/core.js";
import { authRoutes } from "./routes/auth.js";
import { groupRoutes } from "./routes/groups.js";
import { chatRoutes } from "./routes/chat.js";

export async function buildApp(opts: { logger?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger ?? !!process.env.DEBUG_LOG, bodyLimit: 1024 * 1024, trustProxy: true });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) {
      return reply.status(err.status).send({ error: err.message, ...err.extra });
    }
    if (err instanceof ZodError) {
      return reply.status(400).send({ error: err.issues[0]?.message ?? "Неверные данные" });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.status(status).send({ error: (err as Error).message });
    app.log.error(err);
    return reply.status(500).send({ error: "Что-то пошло не так. Попробуйте ещё раз." });
  });

  await app.register(websocket);
  app.get("/api/health", async () => ({ ok: true }));
  await app.register(authRoutes);
  await app.register(groupRoutes);
  await app.register(chatRoutes);

  // В продакшене сервер отдаёт собранный фронтенд (одна ссылка на всё приложение)
  const webDist = join(dirname(fileURLToPath(import.meta.url)), "../../web/dist");
  if (existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api/")) return reply.status(404).send({ error: "Не найдено" });
      return reply.sendFile("index.html");
    });
  }
  return app;
}
