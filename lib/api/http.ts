import { OpenAPIHono } from "@hono/zod-openapi";
import { DatabaseError } from "pg";
import { z } from "zod";
import { ApiError } from "./error";

export type ApiEnv = { Variables: { userId: string } };
export const router = () =>
  new OpenAPIHono<ApiEnv>({
    defaultHook(result, c) {
      if (!result.success)
        return c.json(
          {
            error: "Invalid input",
            issues: result.error.issues.map((issue) => issue.message),
          },
          400,
        );
      return undefined;
    },
  });
export const problem = z.object({ error: z.string() });
export const json = <T extends z.ZodType>(schema: T) => ({
  "application/json": { schema },
});
export const success = <T extends z.ZodType>(schema: T) => ({
  200: { description: "Success", content: json(schema) },
});
export const body = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: json(schema) },
});
export const ok = z.object({ ok: z.literal(true) });

export function failure(error: unknown): {
  status: 400 | 401 | 403 | 404 | 409 | 500;
  message: string;
} {
  if (error instanceof ApiError)
    return { status: error.status, message: error.message };
  const cause = error instanceof Error ? error.cause : undefined;
  if (cause instanceof DatabaseError && cause.code === "23503") {
    return { status: 404, message: "Referenced item not found" };
  }
  if (error instanceof SyntaxError)
    return { status: 400, message: "Invalid JSON" };
  console.error(
    error instanceof Error ? error.name : "Unexpected server error",
  );
  return { status: 500, message: "Unexpected server error" };
}
