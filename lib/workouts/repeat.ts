import {
  type PlannedExercise,
  plannedExercise,
  type WorkoutSet,
  workoutPlanLimit,
} from "./schemas";

export type PlannedEntry = PlannedExercise & {
  sessionId: string;
  position: number;
};
export type LoggedExercise = Pick<
  WorkoutSet,
  "id" | "sessionId" | "exerciseId" | "createdAt"
>;
export type RepeatedExercise = PlannedExercise & { sessionId: string };

function groupByWorkout<T extends { sessionId: string }>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.sessionId) ?? [];
    group.push(row);
    groups.set(row.sessionId, group);
  }
  return groups;
}

function repeatWorkout(
  sessionId: string,
  plan: PlannedEntry[],
  sets: LoggedExercise[],
): RepeatedExercise[] {
  const repeated: RepeatedExercise[] = [...plan]
    .sort((a, b) => a.position - b.position)
    .slice(0, workoutPlanLimit)
    .map(({ exerciseId, targetSets, targetWeight, notes }) => ({
      sessionId,
      exerciseId,
      targetSets,
      targetWeight,
      notes,
    }));
  const included = new Set(repeated.map((entry) => entry.exerciseId));
  const logged = [...sets].sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
  for (const { exerciseId } of logged) {
    if (included.has(exerciseId) || repeated.length >= workoutPlanLimit)
      continue;
    included.add(exerciseId);
    repeated.push({ sessionId, exerciseId });
  }
  return repeated.map(({ sessionId: id, ...entry }) => ({
    sessionId: id,
    ...plannedExercise.parse(entry),
  }));
}

/**
 * Exercises that were part of each workout, in the order to repeat them:
 * the saved plan first (keeping its order, targets and notes), then any
 * exercise that was logged but never planned, in the order it was first logged.
 * Accepts the plans and sets of any number of workouts.
 */
export function repeatedExercises(
  plan: PlannedEntry[],
  sets: LoggedExercise[],
): RepeatedExercise[] {
  const plans = groupByWorkout(plan);
  const logged = groupByWorkout(sets);
  return [...new Set([...plans.keys(), ...logged.keys()])].flatMap(
    (sessionId) =>
      repeatWorkout(
        sessionId,
        plans.get(sessionId) ?? [],
        logged.get(sessionId) ?? [],
      ),
  );
}

/** Group repeated exercises by the workout they belong to. */
export function exercisesByWorkout(entries: RepeatedExercise[]) {
  const groups = new Map<string, PlannedExercise[]>();
  for (const { sessionId, ...entry } of entries) {
    const group = groups.get(sessionId) ?? [];
    group.push(entry);
    groups.set(sessionId, group);
  }
  return groups;
}
