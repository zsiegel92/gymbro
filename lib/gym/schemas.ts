import { z } from "zod";

export const id = z.uuid();
export const recordId = z.object({ id });
export type RecordId = z.infer<typeof recordId>;
export const name = z.string().trim().min(1).max(100);
export const muscleId = z.string().regex(/^[a-z-]{1,40}$/);
export const weight = z.number().min(0).max(10000).multipleOf(0.01);
export const settings = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("linear"),
      min: weight,
      max: weight,
      increment: weight.positive(),
    })
    .refine(
      (v) =>
        v.max >= v.min &&
        Math.round((v.max - v.min) * 100) % Math.round(v.increment * 100) ===
          0 &&
        Math.round((v.max - v.min) * 100) / Math.round(v.increment * 100) <=
          1000,
      "Use a range of at most 1,000 equal increments",
    ),
  z
    .object({
      kind: z.literal("custom"),
      weights: z.array(weight).min(1).max(1000),
    })
    .refine(
      (v) => v.weights.every((w, i) => w > (v.weights[i - 1] ?? -1)),
      "Weights must be in ascending order",
    ),
  z.object({ kind: z.literal("cardio") }),
  z.object({ kind: z.literal("timed") }),
]);
const namedEntity = recordId.extend({ name });
export const gym = namedEntity;
export const machineType = namedEntity.extend({ settings });
export const machine = namedEntity.extend({ gymId: id, machineTypeId: id });
export const machineLabel = machine.pick({ id: true, name: true });
export type MachineLabel = z.infer<typeof machineLabel>;
export const defaultRepeatHours = 48;
export const exercise = namedEntity.extend({
  machineTypeId: id,
  minIntervalForRepeat: z
    .int()
    .min(0)
    .max(8760)
    .optional()
    .describe(
      "Hours between visits. The default 48 means one full calendar day off (New York time).",
    ),
  numberPerSet: z.int().min(1).max(500).optional(),
  setsPerSession: z.int().min(1).max(100).optional(),
  targetSetsBeforeLevelUp: z.int().min(1).max(10000).nullish(),
  inRotation: z.boolean(),
  muscleIds: z
    .array(muscleId)
    .max(30)
    .refine(
      (ids) => ids.length === new Set(ids).size,
      "Muscle groups must be unique",
    ),
});
export const gymInput = gym.omit({ id: true });
export const machineTypeInput = machineType.omit({ id: true });
export const machineInput = machine.omit({ id: true });
export const exerciseRow = exercise.omit({ muscleIds: true });
export const exerciseInput = exercise.omit({ id: true });
export const exerciseRotation = exercise
  .pick({ inRotation: true })
  .extend({ exerciseId: exercise.shape.id });
export const muscle = z.object({
  id: muscleId,
  name,
  image: z.string().regex(/^\/muscles\/[a-z-]+\.png$/),
});
export const priority = z.object({
  muscleId,
  priority: z.number().int().min(0).max(5),
});
export const priorityKey = priority.pick({ muscleId: true });
export const photoKey = z.object({
  id,
  parentId: id,
  kind: z.enum(["exercise", "machine-type"]),
});
export type PhotoKey = z.infer<typeof photoKey>;
export const setup = z.object({
  photos: photoKey.array().optional(),
  gyms: z.array(gym),
  machineTypes: z.array(machineType),
  machines: z.array(machine),
  exercises: z.array(exercise),
  muscles: z.array(muscle),
  priorities: z.array(priority),
});
export const photoLimit = 12;
export const photoSize = 330_000;
export const photo = z.object({
  id,
  parentId: id,
  source: z
    .string()
    .max(photoSize)
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/),
});
export const photoInput = photo
  .omit({ id: true })
  .extend({ kind: z.enum(["machine-type", "exercise"]) });
export const photoRef = photoInput.pick({ kind: true, parentId: true });
export const photoUpdate = photoKey.extend(
  photoInput.pick({ source: true }).shape,
);
export type PhotoUpdate = z.infer<typeof photoUpdate>;

export type Setup = z.infer<typeof setup>;
export type Gym = z.infer<typeof gym>;
export type MachineType = z.infer<typeof machineType>;
export type Settings = MachineType["settings"];
export type Machine = z.infer<typeof machine>;
export type Exercise = z.infer<typeof exercise>;
export type MuscleGroup = z.infer<typeof muscle>;
export type MusclePriority = z.infer<typeof priority>;
export type Photo = z.infer<typeof photo>;

export type GymInput = Omit<Gym, "id">;
export type MachineTypeInput = Omit<MachineType, "id">;
export type MachineInput = Omit<Machine, "id">;
export type ExerciseInput = Omit<Exercise, "id">;
export type ExerciseRotation = Pick<Exercise, "inRotation"> & {
  exerciseId: Exercise["id"];
};
export type PhotoInput = z.infer<typeof photoInput>;
export type PhotoRef = Pick<PhotoInput, "kind" | "parentId">;

export function weights(value: Settings): number[] {
  if (value.kind === "cardio" || value.kind === "timed") return [];
  if (value.kind === "custom") return value.weights;
  return Array.from(
    { length: Math.round((value.max - value.min) / value.increment) + 1 },
    (_, index) =>
      (Math.round(value.min * 100) +
        index * Math.round(value.increment * 100)) /
      100,
  );
}
