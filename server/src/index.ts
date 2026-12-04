import { buildApp } from "./app.js";
import { startScheduler } from "./scheduler.js";
import { startBot } from "./lib/telegram.js";

const app = await buildApp({ logger: true });
const port = Number(process.env.PORT || 3000);
await app.listen({ port, host: "0.0.0.0" });

const log = (m: string) => app.log.info(m);
startScheduler(log);
startBot(log);
