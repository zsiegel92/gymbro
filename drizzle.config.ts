import { loadEnvFile } from "node:process";
import { defineConfig } from "drizzle-kit";
import { z } from "zod";

if (!process.env["DATABASE_URL"]) loadEnvFile();
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  dbCredentials: { url: z.url().parse(process.env["DATABASE_URL"]) },
});
