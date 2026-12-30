import { drizzle } from "drizzle-orm/node-postgres";
import { z } from "zod";

export const db = drizzle(z.url().parse(process.env["DATABASE_URL"]));
