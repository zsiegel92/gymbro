import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import { listMuscles } from "../gym/queries";
import { muscle } from "../gym/schemas";
import { ok, router, success } from "./http";

const tags = ["Public"];
export const publicRoutes = router()
  .openapi(
    createRoute({
      method: "get",
      path: "/health",
      tags,
      security: [],
      responses: success(ok),
    }),
    (c) => c.json(ok.parse({ ok: true }), 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/muscle-groups",
      tags,
      security: [],
      summary: "List reference muscle groups",
      responses: success(z.array(muscle)),
    }),
    async (c) => c.json(await listMuscles(), 200),
  );
