import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import * as queries from "../gym/queries";
import {
  exercise,
  exerciseInput,
  exerciseRotation,
  exerciseRow,
  gym,
  gymInput,
  id,
  machine,
  machineInput,
  machineLabel,
  machineType,
  machineTypeInput,
  photo,
  photoInput,
  photoKey,
  photoRef,
  photoUpdate,
  priority,
  priorityKey,
  recordId,
  setup,
} from "../gym/schemas";
import { body, router, success } from "./http";

const tags = ["Gym setup"];
export const gymRoutes = router()
  .openapi(
    createRoute({
      method: "get",
      path: "/setup",
      tags,
      summary: "List your gym configuration",
      responses: success(setup),
    }),
    async (c) => c.json(await queries.getSetup(c.var.userId), 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/gyms",
      tags,
      summary: "Create a gym",
      request: body(gymInput),
      responses: success(gym),
    }),
    async (c) =>
      c.json(await queries.createGym(c.var.userId, c.req.valid("json")), 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/machine-types",
      tags,
      summary: "Create reusable equipment",
      request: body(machineTypeInput),
      responses: success(machineType),
    }),
    async (c) =>
      c.json(
        await queries.createMachineType(c.var.userId, c.req.valid("json")),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/machines",
      tags,
      summary: "Place equipment in a gym",
      request: body(machineInput),
      responses: success(machine),
    }),
    async (c) =>
      c.json(
        await queries.createMachine(c.var.userId, c.req.valid("json")),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/exercises",
      tags,
      summary: "Create an exercise",
      request: body(exerciseInput),
      responses: success(exercise),
    }),
    async (c) =>
      c.json(
        await queries.createExercise(c.var.userId, c.req.valid("json")),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/rotation",
      tags,
      summary: "Change exercise rotation",
      request: body(exerciseRotation),
      responses: success(exerciseRow),
    }),
    async (c) =>
      c.json(await queries.setRotation(c.var.userId, c.req.valid("json")), 200),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/priorities",
      tags,
      summary: "Set a muscle group priority (0–5)",
      request: body(priority),
      responses: success(priority),
    }),
    async (c) =>
      c.json(
        await queries.savePriority(c.var.userId, c.req.valid("json")),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/photos",
      tags,
      summary: "List photos for equipment or an exercise",
      request: { query: photoRef },
      responses: success(z.array(photo)),
    }),
    async (c) =>
      c.json(await queries.listPhotos(c.var.userId, c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/photos",
      tags,
      summary: "Upload a JPEG, PNG or WebP photo",
      request: body(photoInput),
      responses: success(z.object({ id })),
    }),
    async (c) =>
      c.json(await queries.addPhoto(c.var.userId, c.req.valid("json")), 200),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/gyms/{id}",
      tags,
      summary: "Rename a gym",
      request: { ...body(gymInput), params: recordId },
      responses: success(gym),
    }),
    async (c) =>
      c.json(
        await queries.editGym(c.var.userId, {
          ...c.req.valid("json"),
          ...c.req.valid("param"),
        }),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/gyms/{id}",
      tags,
      summary: "Delete a gym and its equipment placements",
      request: { params: recordId },
      responses: success(recordId),
    }),
    async (c) =>
      c.json(
        await queries.deleteGym(c.var.userId, c.req.valid("param").id),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/machines/{id}",
      tags,
      summary: "Rename an equipment placement",
      request: { ...body(machineLabel.omit({ id: true })), params: recordId },
      responses: success(machine),
    }),
    async (c) =>
      c.json(
        await queries.editMachine(c.var.userId, {
          ...c.req.valid("json"),
          ...c.req.valid("param"),
        }),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/machines/{id}",
      tags,
      summary: "Remove an equipment placement",
      request: { params: recordId },
      responses: success(machine),
    }),
    async (c) =>
      c.json(
        await queries.removeMachine(c.var.userId, c.req.valid("param").id),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/machine-types/{id}",
      tags,
      summary: "Delete an unused machine type",
      request: { params: recordId },
      responses: success(recordId),
    }),
    async (c) =>
      c.json(
        await queries.deleteMachineType(c.var.userId, c.req.valid("param").id),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/exercises/{id}",
      tags,
      summary: "Delete an exercise without workout references",
      request: { params: recordId },
      responses: success(recordId),
    }),
    async (c) =>
      c.json(
        await queries.deleteExercise(c.var.userId, c.req.valid("param").id),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/priorities/{muscleId}",
      tags,
      summary: "Reset a muscle priority",
      request: { params: priorityKey },
      responses: success(priority),
    }),
    async (c) =>
      c.json(
        await queries.resetPriority(
          c.var.userId,
          c.req.valid("param").muscleId,
        ),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/photos",
      tags,
      summary: "Replace a photo",
      request: body(photoUpdate),
      responses: success(recordId),
    }),
    async (c) =>
      c.json(
        await queries.replacePhoto(c.var.userId, c.req.valid("json")),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/photos/{kind}/{parentId}/{id}",
      tags,
      summary: "Remove a photo",
      request: { params: photoKey },
      responses: success(recordId),
    }),
    async (c) =>
      c.json(
        await queries.removePhoto(c.var.userId, c.req.valid("param")),
        200,
      ),
  );
