import { TZDate } from "@date-fns/tz";
import { z } from "zod";
import { defaultRepeatHours, type Setup, weights } from "../gym/schemas";
import {
  type Performance,
  type PlannedExercise,
  queueItem,
  suggestedSet,
  type WorkoutSet,
} from "./schemas";

const day = 86_400_000;
export const progressWindow = 30 * day;
// Existing exercises store 48 for the default. Other values are exact hours.
function recoveredAt(last: number, hours = defaultRepeatHours) {
  if (hours !== defaultRepeatHours) return last + hours * 3600000;
  const local = new TZDate(last, "America/New_York");
  local.setDate(local.getDate() + 2);
  return local.setHours(0, 0, 0, 0);
}

export function buildQueue(
  setup: Setup,
  history: WorkoutSet[],
  now: number,
  sessionId?: string,
  plan: PlannedExercise[] = [],
) {
  const types = new Map(
    setup.machineTypes.map((machine) => [machine.id, machine]),
  );
  const priority = new Map(
    setup.priorities.map((item) => [item.muscleId, item.priority]),
  );
  const exercises = new Map(
    setup.exercises.map((exercise) => [exercise.id, exercise]),
  );
  const recent = new Map<string, number>();
  const byExercise = new Map<string, WorkoutSet[]>();
  for (const set of history) {
    const date = Date.parse(set.createdAt);
    if (date > now) continue;
    const sets = byExercise.get(set.exerciseId) ?? [];
    sets.push(set);
    byExercise.set(set.exerciseId, sets);
    for (const muscle of exercises.get(set.exerciseId)?.muscleIds ?? []) {
      recent.set(muscle, Math.max(recent.get(muscle) ?? 0, date));
    }
  }

  const candidates = setup.exercises.flatMap((exercise) => {
    const machineType = types.get(exercise.machineTypeId);
    const planned = plan.find((item) => item.exerciseId === exercise.id);
    if (!machineType || (plan.length ? !planned : !exercise.inRotation))
      return [];
    const sets = (byExercise.get(exercise.id) ?? []).sort(
      (a, b) =>
        b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
    );
    const last = sets[0];
    const lastPerformed = last ? Date.parse(last.createdAt) : 0;
    const lastTrained = Math.max(
      lastPerformed,
      ...exercise.muscleIds.map((id) => recent.get(id) ?? 0),
    );
    const completed = sessionId
      ? sets.filter((s) => s.sessionId === sessionId).length
      : 0;
    const until = Math.max(
      lastPerformed
        ? recoveredAt(lastPerformed, exercise.minIntervalForRepeat)
        : 0,
      lastTrained > lastPerformed ? recoveredAt(lastTrained) : 0,
    );
    const readyAt =
      until > now && !completed && !planned
        ? new Date(until).toISOString()
        : null;
    if (!sessionId && readyAt) return [];

    const baseline = suggestedSet(
      machineType.settings,
      last?.performance,
      exercise.numberPerSet,
    );
    if (
      baseline.kind === "strength" &&
      planned?.targetWeight != null &&
      weights(machineType.settings).includes(planned.targetWeight)
    ) {
      baseline.weight = planned.targetWeight;
    }
    return [
      {
        exercise,
        machineType,
        baseline,
        progress: matchingSets(sets, baseline, now),
        completed,
        readyAt,
        planned,
        score: Math.max(
          0,
          ...exercise.muscleIds.map((id) => priority.get(id) ?? 0),
        ),
        lastPerformed,
      },
    ];
  });

  if (plan.length) {
    const items = new Map(candidates.map((item) => [item.exercise.id, item]));
    return queueItem
      .array()
      .parse(plan.flatMap(({ exerciseId }) => items.get(exerciseId) ?? []));
  }
  candidates.sort(
    (a, b) =>
      Number(a.completed >= (a.exercise.setsPerSession ?? 3) || !!a.readyAt) -
        Number(
          b.completed >= (b.exercise.setsPerSession ?? 3) || !!b.readyAt,
        ) ||
      Number(b.completed > 0) - Number(a.completed > 0) ||
      b.score - a.score ||
      a.lastPerformed - b.lastPerformed ||
      a.exercise.name.localeCompare(b.exercise.name) ||
      a.exercise.id.localeCompare(b.exercise.id),
  );
  return z.array(queueItem).parse(candidates);
}

export function matchingSets(
  sets: WorkoutSet[],
  level: Performance,
  now: number,
) {
  if (level.kind !== "strength") return 0;
  return sets.filter(({ performance, createdAt }) => {
    const age = now - Date.parse(createdAt);
    return (
      age >= 0 &&
      age <= progressWindow &&
      performance.kind === "strength" &&
      performance.weight >= level.weight &&
      performance.reps >= level.reps
    );
  }).length;
}
