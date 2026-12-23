import { readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const template = await readFile(
  new URL("./sw.template.js", import.meta.url),
  "utf8",
);
await writeFile(
  new URL("../public/sw.js", import.meta.url),
  template.replace("__BUILD__", randomUUID()),
);
if (process.env.LEAFLOG_LIVE_TEST === "1") {
  const { execFileSync } = await import("node:child_process");
  execFileSync(process.execPath, ["--import", "tsx", "scripts/live-check.ts"], {
    stdio: "inherit",
  });
}
