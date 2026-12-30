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
export const cardio = z.object({
  kind: z.literal("cardio"),
  seconds: z.number().int().min(1).max(86400),
  meters: z.number().int().min(0).max(1_000_000),
});
export const performance = z.discriminatedUnion("kind", [strength, cardio]);
export const logInput = z.object({
  id,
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
  progress: z.number().int().min(0).max(3),
});
export type WorkoutSet = z.infer<typeof set>;
export type WorkoutSetInput = z.infer<typeof logInput>;
export type Performance = WorkoutSet["performance"];
export type StrengthPerformance = Extract<Performance, { kind: "strength" }>;

export function suggestedSet(
  settings: Settings,
  previous?: Performance,
): Performance {
  if (settings.kind === "cardio") {
    return previous?.kind === "cardio"
      ? previous
      : { kind: "cardio", seconds: 600, meters: 0 };
  }
  const available = weights(settings);
  return {
    kind: "strength",
    reps: previous?.kind === "strength" ? previous.reps : 8,
    weight:
      previous?.kind === "strength" && available.includes(previous.weight)
        ? previous.weight
        : (available[0] ?? 0),
  };
}
