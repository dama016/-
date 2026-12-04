import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { env: loadEnv(), testTimeout: 30000, fileParallelism: false },
});
function loadEnv() {
  try {
    const fs = require("node:fs");
    return Object.fromEntries(
      fs.readFileSync(".env", "utf8").split(/\r?\n/).filter((l: string) => l && !l.startsWith("#") && l.includes("="))
        .map((l: string) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
    );
  } catch { return {}; }
}
