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
  machineType,
  machineTypeInput,
  photo,
  photoInput,
  photoRef,
  priority,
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
  );
