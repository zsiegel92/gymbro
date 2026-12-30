import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import { getHistory, getQueue, recordSet } from "../workouts/queries";
import { logInput, queueItem, set } from "../workouts/schemas";
import { body, router, success } from "./http";

const tags = ["Workouts"];
export const workoutRoutes = router()
  .openapi(
    createRoute({
      method: "get",
      path: "/queue",
      tags,
      summary: "List recovered exercises in priority order",
      responses: success(z.array(queueItem)),
    }),
    async (c) => c.json(await getQueue(c.var.userId), 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/history",
      tags,
      summary: "List the latest 100 sets",
      responses: success(z.array(set)),
    }),
    async (c) => c.json(await getHistory(c.var.userId), 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/sets",
      tags,
      summary: "Record a set with a client-generated idempotency ID",
      request: body(logInput),
      responses: success(set),
    }),
    async (c) =>
      c.json(await recordSet(c.var.userId, c.req.valid("json")), 200),
  );
