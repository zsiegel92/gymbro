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
  gymId: id.nullable(),
  day: z.iso.date(),
  finished: z.boolean(),
});
export type Visit = z.infer<typeof visit>;
export const startInput = visit.pick({ day: true }).extend({ gymId: id });
export type StartInput = z.infer<typeof startInput>;
export const logInput = z.object({
  id,
  sessionId: id.optional(),
  machineId: id.nullish(),
  exerciseId: id,
  performance,
  day: z.iso.date(),
});
export const set = logInput
  .omit({ day: true })
  .extend({ sessionId: id, createdAt: z.iso.datetime() });
export const queueItem = z.object({
  exercise,
  machineType,
  baseline: performance,
  progress: z.int().nonnegative(),
  completed: z.int().nonnegative(),
  readyAt: z.iso.datetime().nullable(),
});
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
