import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { withMcpUser } from "../auth/access";
import * as gym from "../gym/queries";
import { gymTemplateInput } from "../gym/fixtures";
import {
  exerciseInput,
  exerciseRotation,
  gymInput,
  machineInput,
  machineTypeInput,
  photoInput,
  photoRef,
  priority,
} from "../gym/schemas";
import * as workouts from "../workouts/queries";
import { logInput } from "../workouts/schemas";
import { failure } from "./http";

type ToolHandler<Schema extends z.ZodObject> = (
  input: z.output<Schema>,
) => Promise<unknown>;

const serveMcp = withMcpUser(async (request, userId) => {
  if (request.method !== "POST")
    return new Response(null, { status: 405, headers: { Allow: "POST" } });

  const server = new McpServer({ name: "gym-bro", version: "1.0.0" });
  const tool = <Input extends z.ZodObject>(
    name: string,
    title: string,
    description: string,
    inputSchema: Input,
    run: ToolHandler<Input>,
    readOnlyHint = false,
  ) => {
    const schema: z.ZodObject = inputSchema;
    server.registerTool(
      name,
      {
        title,
        description,
        inputSchema: schema,
        annotations: { readOnlyHint },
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
    "photo_add",
    "Upload photo",
    "Save a JPEG, PNG or WebP image for equipment or an exercise",
    photoInput,
    (input) => gym.addPhoto(userId, input),
  );
  tool(
    "photo_list",
    "List photos",
    "Read photos for equipment or an exercise",
    photoRef,
    (input) => gym.listPhotos(userId, input),
    true,
  );
  tool(
    "workout_queue",
    "Workout queue",
    "Find recovered exercises and suggested sets",
    empty,
    () => workouts.getQueue(userId),
    true,
  );
  tool(
    "workout_history",
    "Workout history",
    "List your most recent recorded sets",
    empty,
    () => workouts.getHistory(userId),
    true,
  );
  tool(
    "workout_record_set",
    "Record set",
    "Record a strength or cardio set using a client-generated UUID",
    logInput,
    (input) => workouts.recordSet(userId, input),
  );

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
