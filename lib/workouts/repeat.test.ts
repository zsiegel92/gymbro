import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { exercisesByWorkout, repeatedExercises } from "./repeat";
import type { WorkoutSet } from "./schemas";

const [a, b, c, d] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const first = randomUUID();
const second = randomUUID();

function logged(
  sessionId: string,
  exerciseId: string,
  minute: number,
): WorkoutSet {
  return {
    id: randomUUID(),
    sessionId,
    exerciseId,
    machineId: null,
    performance: { kind: "strength", weight: 50, reps: 8 },
    createdAt: new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString(),
  };
}

test("keeps the plan order and appends unplanned logged exercises", () => {
  const repeated = repeatedExercises(
    [
      { sessionId: first, exerciseId: b, position: 1 },
      {
        sessionId: first,
        exerciseId: a,
        position: 0,
        targetSets: 4,
        notes: "Slow lowering",
      },
    ],
    [logged(first, c, 5), logged(first, a, 1), logged(first, d, 3)],
  );
  assert.deepEqual(
    repeated.map((entry) => entry.exerciseId),
    [a, b, d, c],
  );
  assert.equal(repeated[0]?.targetSets, 4);
  assert.equal(repeated[0]?.notes, "Slow lowering");
});

test("uses logged exercises in first-logged order when nothing was planned", () => {
  const repeated = repeatedExercises(
    [],
    [
      logged(first, c, 9),
      logged(first, b, 2),
      logged(first, c, 1),
      logged(first, a, 4),
    ],
  );
  assert.deepEqual(
    repeated.map((entry) => entry.exerciseId),
    [c, b, a],
  );
});

test("keeps workouts separate", () => {
  const groups = exercisesByWorkout(
    repeatedExercises(
      [{ sessionId: second, exerciseId: d, position: 0 }],
      [logged(first, a, 1), logged(second, b, 2), logged(first, c, 3)],
    ),
  );
  assert.deepEqual(
    groups.get(first)?.map((entry) => entry.exerciseId),
    [a, c],
  );
  assert.deepEqual(
    groups.get(second)?.map((entry) => entry.exerciseId),
    [d, b],
  );
});
