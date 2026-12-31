import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import {
  appendWorkoutExercises,
  deleteSet,
  deleteVisit,
  editSet,
  editVisit,
  finishVisit,
  getHistory,
  getQueue,
  getWorkoutPlan,
  recordSet,
  saveWorkoutPlan,
  startVisit,
  visits,
} from "../workouts/queries";
import {
  appendPlanInput,
  logInput,
  plannedVisit,
  queueItem,
  sessionInput,
  set,
  setKey,
  setUpdate,
  startInput,
  visit,
  visitUpdate,
  workoutPlan,
} from "../workouts/schemas";
import { body, router, success } from "./http";

const tags = ["Workouts"];
export const workoutRoutes = router()
  .openapi(
    createRoute({
      method: "get",
      path: "/sessions",
      tags,
      summary: "List workouts with gym IDs and completion status",
      responses: success(visit.array()),
    }),
    async (c) => c.json(await visits(c.var.userId), 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/sessions",
      tags,
      summary: "Create a workout at a gym with an optional exercise plan",
      request: body(startInput),
      responses: success(plannedVisit),
    }),
    async (c) =>
      c.json(await startVisit(c.var.userId, c.req.valid("json")), 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/sessions/{sessionId}/plan",
      tags,
      summary: "Read a workout's exercise plan",
      request: { params: sessionInput },
      responses: success(plannedVisit),
    }),
    async (c) =>
      c.json(
        await getWorkoutPlan(c.var.userId, c.req.valid("param").sessionId),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/sessions/{sessionId}/plan",
      tags,
      summary: "Append exercises to an active workout plan",
      request: {
        ...body(appendPlanInput.pick({ exercises: true })),
        params: sessionInput,
      },
      responses: success(plannedVisit),
    }),
    async (c) =>
      c.json(
        await appendWorkoutExercises(c.var.userId, {
          ...c.req.valid("param"),
          ...c.req.valid("json"),
        }),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/sessions/{sessionId}/plan",
      tags,
      summary: "Replace an active workout's ordered exercise plan",
      request: { ...body(workoutPlan), params: sessionInput },
      responses: success(plannedVisit),
    }),
    async (c) =>
      c.json(
        await saveWorkoutPlan(
          c.var.userId,
          c.req.valid("param").sessionId,
          c.req.valid("json"),
        ),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/sessions/finish",
      tags,
      summary: "Finish a workout",
      request: body(sessionInput),
      responses: success(visit),
    }),
    async (c) =>
      c.json(
        await finishVisit(c.var.userId, c.req.valid("json").sessionId),
        200,
      ),
  )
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
      summary:
        "Record a set in an active workout using a client-generated idempotency ID",
      request: body(logInput),
      responses: success(set),
    }),
    async (c) =>
      c.json(await recordSet(c.var.userId, c.req.valid("json")), 200),
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/sessions",
      tags,
      summary: "Change the date or completion status of a workout",
      request: body(visitUpdate),
      responses: success(visit),
    }),
    async (c) =>
      c.json(await editVisit(c.var.userId, c.req.valid("json")), 200),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/sessions/{sessionId}",
      tags,
      summary: "Delete a workout, its plan and its sets",
      request: { params: sessionInput },
      responses: success(visit),
    }),
    async (c) =>
      c.json(
        await deleteVisit(c.var.userId, c.req.valid("param").sessionId),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/sets",
      tags,
      summary: "Correct a recorded set",
      request: body(setUpdate),
      responses: success(set),
    }),
    async (c) => c.json(await editSet(c.var.userId, c.req.valid("json")), 200),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/sessions/{sessionId}/sets/{id}",
      tags,
      summary: "Delete a recorded set",
      request: { params: setKey },
      responses: success(setKey),
    }),
    async (c) =>
      c.json(await deleteSet(c.var.userId, c.req.valid("param")), 200),
  );
