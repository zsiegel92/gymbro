import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { type Setup, settings, weights } from "../gym/schemas";
import { buildQueue } from "./queue";
import type { WorkoutSet } from "./schemas";

const typeId = randomUUID();
const row = {
  id: randomUUID(),
  name: "Row",
  inRotation: true,
  machineTypeId: typeId,
  muscleIds: ["back"],
};
const pull = { ...row, id: randomUUID(), name: "Pulldown" };
const press = { ...row, id: randomUUID(), name: "Press", muscleIds: ["chest"] };
const carry = {
  ...row,
  id: randomUUID(),
  inRotation: false,
  name: "Carry",
  muscleIds: ["chest"],
};
const setup: Setup = {
  gyms: [],
  machines: [],
  muscles: [],
  machineTypes: [
    {
      id: typeId,
      name: "Stack",
      settings: { kind: "custom", weights: [10, 20, 35] },
    },
  ],
  exercises: [row, pull, press, carry],
  priorities: [{ muscleId: "back", priority: 5 }],
};
const now = Date.parse("2026-12-29T12:00:00Z");
const day = 86_400_000;
function logged(
  days: number,
  { weight = 20, reps = 8, sessionId = randomUUID() } = {},
): WorkoutSet {
  return {
    id: randomUUID(),
    sessionId,
    exerciseId: row.id,
    createdAt: new Date(now - days * day).toISOString(),
    performance: { kind: "strength", weight, reps },
  };
}

test("recovery applies across overlapping muscles and to exercises with no muscle tags", () => {
  assert.deepEqual(
    buildQueue(setup, [logged(1)], now).map((item) => item.exercise.name),
    ["Press"],
  );
  const untagged = { ...setup, exercises: [{ ...row, muscleIds: [] }] };
  assert.deepEqual(buildQueue(untagged, [logged(1)], now), []);
  assert.deepEqual(
    buildQueue(setup, [logged(2)], now).map((item) => item.exercise.name),
    ["Pulldown", "Row", "Press"],
  );
});

test("starts from the last set and counts qualifying sessions within 30 days", () => {
  const sameWorkout = logged(3, { weight: 35 });
  const sets = [
    logged(2),
    sameWorkout,
    { ...sameWorkout, id: randomUUID() },
    logged(5, { reps: 7 }),
    logged(31),
  ];
  const suggestion = (history: WorkoutSet[]) =>
    buildQueue(setup, history, now).find((item) => item.exercise.id === row.id);
  assert.deepEqual(suggestion(sets)?.baseline, {
    kind: "strength",
    weight: 20,
    reps: 8,
  });
  assert.equal(suggestion(sets)?.progress, 2);
  assert.equal(
    suggestion([...sets, logged(30, { weight: 35, reps: 9 })])?.progress,
    3,
  );
});

test("validates weight grids and enumerates fractional options without drift", () => {
  assert.deepEqual(
    weights(
      settings.parse({ kind: "linear", min: 0.1, max: 0.4, increment: 0.1 }),
    ),
    [0.1, 0.2, 0.3, 0.4],
  );
  assert.equal(
    settings.safeParse({ kind: "linear", min: 0, max: 1, increment: 0.3 })
      .success,
    false,
  );
  assert.equal(
    settings.safeParse({ kind: "custom", weights: [10, 20, 10] }).success,
    false,
  );
});
