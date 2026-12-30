import { z } from "zod";
import type { Setup } from "../gym/schemas";
import { queueItem, suggestedSet, type WorkoutSet } from "./schemas";

const day = 86_400_000;
export const progressWindow = 30 * day;
const recovery = 2 * day;

export function buildQueue(setup: Setup, history: WorkoutSet[], now: number) {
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
    if (!exercise.inRotation || !machineType) return [];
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
    if (lastTrained && now - lastTrained < recovery) return [];

    const baseline = suggestedSet(machineType.settings, last?.performance);
    const matching = new Set(
      sets
        .filter(
          ({ performance, createdAt }) =>
            now - Date.parse(createdAt) <= progressWindow &&
            baseline.kind === "strength" &&
            performance.kind === "strength" &&
            performance.weight >= baseline.weight &&
            performance.reps >= baseline.reps,
        )
        .map((set) => set.sessionId),
    );
    return [
      {
        exercise,
        machineType,
        baseline,
        progress: Math.min(3, matching.size),
        score: Math.max(
          0,
          ...exercise.muscleIds.map((id) => priority.get(id) ?? 0),
        ),
        lastPerformed,
      },
    ];
  });

  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      a.lastPerformed - b.lastPerformed ||
      a.exercise.name.localeCompare(b.exercise.name) ||
      a.exercise.id.localeCompare(b.exercise.id),
  );
  return z.array(queueItem).parse(candidates);
}
