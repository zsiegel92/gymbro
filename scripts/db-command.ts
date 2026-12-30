import { spawnSync } from "node:child_process";
import { z } from "zod";

const [command, ...args] = process.argv.slice(2);
const commands = {
  push: ["pnpm", "exec", "drizzle-kit", "push", "--strict"],
  seed: [process.execPath, "--import", "tsx", "scripts/seed.ts"],
  "seed-fixtures": [process.execPath, "--import", "tsx", "scripts/seed-gym.ts"],
  "verify-user": [
    process.execPath,
    "--import",
    "tsx",
    "scripts/verify-user.ts",
  ],
};
const selected = z
  .enum(["push", "seed", "seed-fixtures", "verify-user"])
  .parse(command);
const remote = z
  .stringbool()
  .default(false)
  .parse(process.env["REMOTE"] || undefined);
const database = remote
  ? process.env["REMOTE_DATABASE_URL"]
  : process.env["DATABASE_URL"];
if (!database)
  throw new Error(
    `Set ${remote ? "REMOTE_DATABASE_URL" : "DATABASE_URL"} in .env`,
  );
const target = new URL(
  remote && selected === "push"
    ? process.env["REMOTE_DATABASE_URL_UNPOOLED"] || database
    : database,
);
if (remote) {
  if (selected === "push" && target.hostname.endsWith(".neon.tech")) {
    target.hostname = target.hostname.replace("-pooler.", ".");
  }
  target.searchParams.set("sslmode", "verify-full");
}
const [executable, ...flags] = commands[selected];
if (!executable) throw new Error("Missing database command");
const result = spawnSync(executable, [...flags, ...args], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: target.href },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
