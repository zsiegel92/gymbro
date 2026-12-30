import { hc } from "hono/client";
import { z } from "zod";
import type { App } from "./app";

export const api = hc<App>("/").api;
const error = z.object({
  error: z.string().optional(),
  message: z.string().optional(),
});
export async function read<T extends z.ZodType>(
  response: Promise<Response>,
  schema: T,
): Promise<z.output<T>> {
  const result = await response;
  const payload: unknown = await result.json().catch(() => null);
  if (!result.ok) {
    const failure = error.safeParse(payload);
    throw new Error(
      failure.data?.error ??
        failure.data?.message ??
        `Request failed (${result.status})`,
    );
  }
  return schema.parse(payload);
}
