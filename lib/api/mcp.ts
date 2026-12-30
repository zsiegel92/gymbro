import { readFile } from "node:fs/promises";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { withMcpUser } from "../auth/access";
import { mcpScope } from "../auth/auth";
import { gymTemplateInput } from "../gym/fixtures";
import { downloadPhoto } from "../gym/import-image";
import * as gym from "../gym/queries";
import {
  exercise,
  exerciseInput,
  exerciseRotation,
  gymInput,
  gym as gymSchema,
  id,
  machineInput,
  machineLabel,
  machineType,
  machineTypeInput,
  muscleId,
  photoInput,
  photoKey,
  photoRef,
  priority,
  priorityKey,
  recordId,
} from "../gym/schemas";
import * as workouts from "../workouts/queries";
import {
  appendPlanInput,
  logInput,
  sessionInput,
  setKey,
  setUpdate,
  startInput,
  visitUpdate,
  workoutPlan,
} from "../workouts/schemas";
import { failure } from "./http";

type ToolHandler<Schema extends z.ZodObject> = (
  input: z.output<Schema>,
) => Promise<unknown>;

const toolAuthMetadata = {
  securitySchemes: [{ type: "oauth2", scopes: [mcpScope] }],
};

const serveMcp = withMcpUser(async (request, userId) => {
  if (request.method !== "POST")
    return new Response(null, { status: 405, headers: { Allow: "POST" } });

  const server = trainingTools(userId);
  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
});
export function trainingTools(userId: string) {
  const server = new McpServer({ name: "gym-bro", version: "1.0.0" });
  const tool = <Input extends z.ZodObject>(
    name: string,
    title: string,
    description: string,
    inputSchema: Input,
    run: ToolHandler<Input>,
    readOnlyHint = false,
    destructiveHint = false,
  ) => {
    const schema: z.ZodObject = inputSchema;
    server.registerTool(
      name,
      {
        title,
        description,
        inputSchema: schema,
        annotations: { readOnlyHint, destructiveHint },
        _meta: toolAuthMetadata,
      },
      async (input) => {
        try {
          const result = await run(inputSchema.parse(input));
          return {
            content: [{ type: "text", text: JSON.stringify(result) }],
          };
        } catch (error) {
          return {
            isError: true,
            content: [{ type: "text", text: failure(error).message }],
          };
        }
      },
    );
  };
  const empty = z.object({});
  tool(
    "gym_setup",
    "Gym setup",
    "List gyms, equipment, exercises, muscle groups and priorities",
    empty,
    () => gym.getSetup(userId),
    true,
  );
  tool("gym_create", "Create gym", "Create a gym", gymInput, (input) =>
    gym.createGym(userId, input),
  );
  tool(
    "gym_edit",
    "Rename gym",
    "Change the name of one gym.",
    gymSchema,
    (input) => gym.editGym(userId, input),
  );
  tool(
    "gym_delete",
    "Delete gym",
    "Permanently delete a gym and its equipment placements. Gyms with workouts cannot be deleted.",
    recordId,
    ({ id }) => gym.deleteGym(userId, id),
    false,
    true,
  );
  tool(
    "gym_import_template",
    "Import gym template",
    "Add the reviewed community gym equipment, exercises, muscle links and fixture photos. Optionally suffix every name for a distinct copy.",
    gymTemplateInput,
    (input) => gym.importGymTemplate(userId, input),
  );
  tool(
    "equipment_define",
    "Define equipment",
    "Create a reusable strength or cardio equipment type",
    machineTypeInput,
    (input) => gym.createMachineType(userId, input),
  );
  tool(
    "equipment_place",
    "Place equipment",
    "Place a machine in a gym",
    machineInput,
    (input) => gym.createMachine(userId, input),
  );
  tool(
    "exercise_create",
    "Create exercise",
    "Configure an exercise and its muscle groups",
    exerciseInput,
    (input) => gym.createExercise(userId, input),
  );
  tool(
    "exercise_rotation",
    "Set rotation",
    "Enable or pause an exercise in the workout queue",
    exerciseRotation,
    (input) => gym.setRotation(userId, input),
  );
  tool(
    "muscle_priority",
    "Set priority",
    "Set the priority of a muscle group from zero to five",
    priority,
    (input) => gym.savePriority(userId, input),
  );
  tool(
    "muscle_priority_reset",
    "Reset muscle priority",
    "Reset your priority for a muscle group to zero.",
    priorityKey,
    ({ muscleId }) => gym.resetPriority(userId, muscleId),
    false,
    true,
  );
  tool(
    "photo_import",
    "Import photo from web",
    "Use a direct HTTPS JPEG, PNG or WebP URL from your search. Returns a key for photo_view. Only import images you can use.",
    photoRef.extend({ url: z.url().max(4096) }),
    async ({ kind, parentId, url }) => {
      const source = await downloadPhoto(url);
      const { id } = await gym.addPhoto(userId, { kind, parentId, source });
      return { kind, parentId, id };
    },
  );
  tool(
    "photo_add",
    "Upload photo",
    "Save a JPEG, PNG or WebP image for equipment or an exercise",
    photoInput,
    (input) => gym.addPhoto(userId, input),
  );
  tool(
    "photo_list",
    "List photos",
    "List image keys for photo_view. Request includeData only for raw data URLs.",
    photoRef.extend({ includeData: z.boolean().optional() }),
    async (input) =>
      (await gym.listPhotos(userId, input)).map((p) =>
        input.includeData
          ? p
          : { id: p.id, parentId: p.parentId, kind: input.kind },
      ),
    true,
  );
  tool(
    "workout_queue",
    "Workout queue",
    "Find recovered exercises and suggested sets. To queue exercises in a workout, use workout_start or workout_add_exercises.",
    empty,
    () => workouts.getQueue(userId),
    true,
  );
  tool(
    "workout_history",
    "Workout history",
    "List your most recent recorded sets",
    z.object({
      limit: z.int().positive().max(1000).optional(),
      offset: z.int().nonnegative().optional(),
    }),
    (i) => workouts.getHistory(userId, i.limit, i.offset),
    true,
  );
  tool(
    "workout_record_set",
    "Record set",
    "Requires an active sessionId. Resume one from workout_sessions or call workout_start with a gym first. Pass exerciseId, performance and a new UUID per set. Reuse that UUID for retries.",
    logInput,
    (input) => workouts.recordSet(userId, input),
  );

  tool(
    "equipment_edit",
    "Edit machine type",
    "Save a machine type from gym_setup with revised settings",
    machineType,
    (i) => gym.editType(userId, i),
  );
  tool(
    "equipment_delete_type",
    "Delete unused machine type",
    "Delete a shared type and its photos. Fails if any machine or exercise uses it. Use equipment_remove for one gym placement.",
    z.object({ id }),
    (i) => gym.deleteMachineType(userId, i.id),
    false,
    true,
  );
  tool(
    "equipment_edit_placement",
    "Rename machine placement",
    "Rename one machine at a gym by its machine ID.",
    machineLabel,
    (input) => gym.editMachine(userId, input),
  );
  tool(
    "equipment_remove",
    "Remove placement",
    "Remove a machine from a gym by machine ID",
    z.object({ id }),
    (i) => gym.removeMachine(userId, i.id),
    false,
    true,
  );
  tool(
    "exercise_edit",
    "Edit exercise",
    "Save an exercise from gym_setup with revised groups, targets or rotation. Null level target uses three times sets per session.",
    exercise,
    (i) => gym.editExercise(userId, i),
  );
  tool(
    "photo_remove",
    "Remove image",
    "Delete one owned photo using the key from gym_setup",
    photoKey,
    (i) => gym.removePhoto(userId, i),
    false,
    true,
  );
  tool(
    "exercise_delete",
    "Delete exercise",
    "Permanently delete an exercise and its photos and muscle links. Exercises in plans or logged sets cannot be deleted. Use exercise_rotation to pause them.",
    recordId,
    ({ id }) => gym.deleteExercise(userId, id),
    false,
    true,
  );
  tool(
    "photo_replace",
    "Replace photo",
    "Replace one owned photo. Supply its photo key and either image data or a direct HTTPS JPEG, PNG or WebP URL.",
    photoKey
      .extend({
        source: photoInput.shape.source.optional(),
        url: z.url().max(4096).optional(),
      })
      .refine(
        ({ source, url }) => (source === undefined) !== (url === undefined),
        "Provide either photo data or a direct HTTPS URL",
      ),
    async ({ url, source, ...key }) =>
      gym.replacePhoto(userId, {
        ...key,
        source: url
          ? await downloadPhoto(url)
          : photoInput.shape.source.parse(source),
      }),
    false,
    true,
  );
  server.registerTool(
    "muscle_view",
    {
      description:
        "Show the muscle illustration for a muscle ID from gym_setup",
      inputSchema: z.object({ muscleId }),
      annotations: { readOnlyHint: true },
      _meta: toolAuthMetadata,
    },
    async (input) => {
      const muscle = (await gym.listMuscles()).find(
        (m) => m.id === input.muscleId,
      );
      if (!muscle)
        return {
          isError: true,
          content: [{ type: "text", text: "Unknown muscle" }],
        };
      const bytes = await readFile(`${process.cwd()}/public${muscle.image}`);
      return {
        content: [
          {
            type: "image",
            mimeType: "image/png",
            data: bytes.toString("base64"),
          },
        ],
      };
    },
  );
  server.registerTool(
    "photo_view",
    {
      description: "Show an image using a photo key from gym_setup",
      inputSchema: photoKey,
      annotations: { readOnlyHint: true },
      _meta: toolAuthMetadata,
    },
    async (input) => {
      try {
        return {
          content: [{ type: "image", ...(await gym.imageData(userId, input)) }],
        };
      } catch (error) {
        return {
          isError: true,
          content: [{ type: "text", text: failure(error).message }],
        };
      }
    },
  );
  tool(
    "workout_start",
    "Create workout session",
    "Create a new workout for the given gym and local date. Use the returned id as sessionId. Omit exercises to create an empty session, or include them in workout order to queue them immediately. You can add exercises later with workout_add_exercises. Get gym and exercise IDs from gym_setup.",
    startInput,
    (i) => workouts.startVisit(userId, i),
  );
  tool(
    "workout_sessions",
    "List workouts",
    "List workout IDs, gyms and completion state",
    empty,
    () => workouts.visits(userId),
    true,
  );
  tool(
    "workout_plan",
    "Read workout plan",
    "Read the exercises and targets saved for a workout, even if no sets have been logged.",
    sessionInput,
    (i) => workouts.getWorkoutPlan(userId, i.sessionId),
    true,
  );
  tool(
    "workout_add_exercises",
    "Queue exercises in a workout",
    "Append exercises in order to an unfinished workout. Use a sessionId from workout_start or workout_sessions. Existing entries stay in place with their original targets, so retrying the same request is safe. Leave unknown targets blank. Returns the full saved plan.",
    appendPlanInput,
    (i) => workouts.appendWorkoutExercises(userId, i),
  );
  tool(
    "workout_set_plan",
    "Replace workout plan",
    "Replace the full ordered exercise plan of an active workout. Use workout_add_exercises to append without replacing existing entries. An empty list restores the automatic queue.",
    sessionInput.extend(workoutPlan.shape),
    ({ sessionId, exercises }) =>
      workouts.saveWorkoutPlan(userId, sessionId, { exercises }),
    false,
    true,
  );
  tool(
    "workout_rotation",
    "Workout rotation",
    "List the saved plan or automatic rotation for a workout, with completed set counts and suggested sets.",
    sessionInput,
    (i) => workouts.rotation(userId, i.sessionId),
    true,
  );
  tool(
    "workout_finish",
    "Finish workout",
    "Close a workout to further sets and plan edits",
    sessionInput,
    (i) => workouts.finishVisit(userId, i.sessionId),
  );
  tool(
    "workout_edit",
    "Edit workout",
    "Change a workout's date, mark it finished, or reopen it with finished=false.",
    visitUpdate,
    (input) => workouts.editVisit(userId, input),
  );
  tool(
    "workout_delete",
    "Delete workout",
    "Permanently delete one workout, including its plan and all logged sets.",
    sessionInput,
    ({ sessionId }) => workouts.deleteVisit(userId, sessionId),
    false,
    true,
  );
  tool(
    "workout_edit_set",
    "Correct logged set",
    "Correct a recorded set using its id and sessionId from workout_history. Keep the original performance kind.",
    setUpdate,
    (input) => workouts.editSet(userId, input),
  );
  tool(
    "workout_delete_set",
    "Delete logged set",
    "Permanently delete one recorded set using its id and sessionId from workout_history.",
    setKey,
    (input) => workouts.deleteSet(userId, input),
    false,
    true,
  );
  return server;
}
export async function handleMcp(request: Request) {
  try {
    return await serveMcp(request);
  } catch (error) {
    const { message, status } = failure(error);
    const headers =
      status === 401
        ? { "WWW-Authenticate": 'Bearer realm="Gym Bro"' }
        : undefined;
    return Response.json(
      { error: message },
      { status, ...(headers ? { headers } : {}) },
    );
  }
}
