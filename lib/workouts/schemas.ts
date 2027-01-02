import { z } from "zod";
import {
  exercise,
  id,
  machineType,
  type Settings,
  weight,
  weights,
} from "../gym/schemas";

const strength = z.object({
  kind: z.literal("strength"),
  weight,
  reps: z.number().int().min(0).max(500),
});
const duration = z.object({ seconds: z.number().int().min(1).max(86400) });
const timed = duration.extend({ kind: z.literal("timed") });
const cardio = duration.extend({
  kind: z.literal("cardio"),
  meters: z.number().int().min(0).max(1_000_000),
});
export const performance = z.discriminatedUnion("kind", [
  strength,
  cardio,
  timed,
]);
export const visit = z.object({
  id,
  gymId: id,
  day: z.iso.date(),
  finished: z.boolean(),
});
export type Visit = z.infer<typeof visit>;
export const visitSummary = visit.extend({
  queuedExercises: z.int().nonnegative(),
});
export type VisitSummary = z.infer<typeof visitSummary>;
export const sessionInput = z.object({ sessionId: visit.shape.id });
export const visitUpdate = sessionInput
  .extend(visit.pick({ day: true, finished: true }).partial().shape)
  .refine(
    ({ day, finished }) => day !== undefined || finished !== undefined,
    "Provide a date or completion status",
  );
export type VisitUpdate = z.infer<typeof visitUpdate>;
export const plannedExercise = z.object({
  exerciseId: exercise.shape.id,
  targetSets: exercise.shape.setsPerSession.nullish(),
  targetWeight: weight
    .nullish()
    .describe("Planned weight in the gym's units. Omit if undecided."),
  notes: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .nullish()
    .describe("Optional cues, such as weight per hand."),
});
export type PlannedExercise = z.infer<typeof plannedExercise>;
export const workoutPlanLimit = 100;
const plan = plannedExercise
  .array()
  .max(workoutPlanLimit)
  .refine(
    (items) =>
      new Set(items.map((item) => item.exerciseId)).size === items.length,
    "Each exercise can appear only once in the workout plan",
  );
export const workoutPlan = z.object({ exercises: plan });
export type WorkoutPlan = z.infer<typeof workoutPlan>;
export const appendPlanInput = sessionInput.extend({
  exercises: plan.min(1),
});
export type AppendPlanInput = z.infer<typeof appendPlanInput>;
export const plannedVisit = visit.extend(workoutPlan.shape);
export type PlannedVisit = z.infer<typeof plannedVisit>;
export const startInput = visit.pick({ day: true, gymId: true }).extend({
  exercises: plan.optional(),
});
export type StartInput = z.infer<typeof startInput>;
export const duplicateInput = z.object({
  sessionId: visit.shape.id,
  day: visit.shape.day,
});
export type DuplicateInput = z.infer<typeof duplicateInput>;
export const workoutListRow = plannedExercise.extend({
  sessionId: visit.shape.id,
  name: z.string(),
  defaultSets: z.int().positive(),
  position: z.int().nonnegative().nullable(),
  setId: z.uuid().nullable(),
  createdAt: z
    .date()
    .transform((date) => date.toISOString())
    .nullable(),
  loggedSets: z.int().nonnegative().nullable(),
});
export const workoutListExercise = workoutListRow
  .pick({
    sessionId: true,
    exerciseId: true,
    targetSets: true,
    targetWeight: true,
    notes: true,
    name: true,
    defaultSets: true,
  })
  .extend({ loggedSets: z.int().nonnegative() });
export type WorkoutListExercise = z.infer<typeof workoutListExercise>;
export const logInput = z.object({
  id,
  sessionId: visit.shape.id.describe(
    "Required workout ID from workout_start or workout_sessions",
  ),
  machineId: id.nullish(),
  exerciseId: id,
  performance,
});
export const set = logInput.extend({ createdAt: z.iso.datetime() });
export const setKey = logInput.pick({ id: true, sessionId: true });
export type SetKey = z.infer<typeof setKey>;
export const setUpdate = setKey.extend(
  logInput.pick({ performance: true }).shape,
);
export type SetUpdate = z.infer<typeof setUpdate>;
export const queueItem = z.object({
  exercise,
  machineType,
  baseline: performance,
  progress: z.int().nonnegative(),
  completed: z.int().nonnegative(),
  readyAt: z.iso.datetime().nullable(),
  planned: plannedExercise.optional(),
});
export type QueueItem = z.infer<typeof queueItem>;
export type WorkoutSet = z.infer<typeof set>;
export type WorkoutSetInput = z.infer<typeof logInput>;
export type Performance = WorkoutSet["performance"];
export type StrengthPerformance = Extract<Performance, { kind: "strength" }>;

export function suggestedSet(
  settings: Settings,
  previous?: Performance,
  reps = 7,
): Performance {
  if (settings.kind === "cardio") {
    return previous?.kind === "cardio"
      ? previous
      : { kind: "cardio", seconds: 600, meters: 0 };
  }
  if (settings.kind === "timed") {
    return previous?.kind === "timed"
      ? previous
      : { kind: "timed", seconds: 30 };
  }
  const available = weights(settings);
  return {
    kind: "strength",
    reps: previous?.kind === "strength" ? previous.reps : reps,
    weight:
      previous?.kind === "strength" && available.includes(previous.weight)
        ? previous.weight
        : (available[0] ?? 0),
  };
}
