import { createRoute } from "@hono/zod-openapi";
import { revokeToken, rotateToken } from "../auth/queries";
import { getSetup } from "../gym/queries";
import { getHistory, getQueue } from "../workouts/queries";
import { dashboard, tokenResult } from "./client-schemas";
import { ok, router, success } from "./http";

const tags = ["Frontend"];
const security = [{ browser: [] }];
export const frontendRoutes = router()
  .openapi(
    createRoute({
      method: "get",
      path: "/dashboard",
      tags,
      security,
      summary: "Load the workout screen",
      responses: success(dashboard),
    }),
    async (c) => {
      const setupRequest = getSetup(c.var.userId);
      const [setup, queue, history] = await Promise.all([
        setupRequest,
        getQueue(c.var.userId, setupRequest),
        getHistory(c.var.userId),
      ]);
      return c.json({ setup, queue, history }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/token",
      tags,
      security,
      summary: "Replace your REST and MCP access token",
      responses: success(tokenResult),
    }),
    async (c) => c.json({ token: await rotateToken(c.var.userId) }, 200),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/token",
      tags,
      security,
      summary: "Revoke your access token",
      responses: success(ok),
    }),
    async (c) => {
      await revokeToken(c.var.userId);
      return c.json(ok.parse({ ok: true }), 200);
    },
  );
