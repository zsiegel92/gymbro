import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { handleMcp } from "@/lib/api/mcp";

const mcp = new Hono()
  .use("*", bodyLimit({ maxSize: 1_000_000 }))
  .all("/api/mcp", (c) => handleMcp(c.req.raw));
export const dynamic = "force-dynamic";
export function GET(request: Request) {
  return mcp.fetch(request);
}
export const POST = GET;
export const DELETE = GET;
