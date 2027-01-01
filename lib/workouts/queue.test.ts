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

test("starts from the last set and counts qualifying sets within 30 days", () => {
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
  assert.equal(suggestion(sets)?.progress, 3);
  assert.equal(
    suggestion([...sets, logged(30, { weight: 35, reps: 9 })])?.progress,
    4,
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

test("a visit prioritizes unstarted ready exercises and marks overlapping movements", () => {
  const first = logged(0);
  const active = buildQueue(setup, [first], now, first.sessionId);
  assert.equal(active[0]?.exercise.id, press.id);
  assert.equal(active[1]?.exercise.id, row.id);
  assert.equal(active[1]?.completed, 1);
  assert.equal(active[1]?.readyAt, null);
  assert.equal(
    active.find((q) => q.exercise.id === pull.id)?.readyAt,
    "2026-12-31T05:00:00.000Z",
  );
  const other = buildQueue(setup, [first], now, randomUUID()).find(
    (q) => q.exercise.id === row.id,
  );
  assert.equal(other?.completed, 0);
  assert.ok(other?.readyAt);
});

test("a workout plan keeps its order, targets and exercises before any sets are logged", () => {
  const sessionId = randomUUID();
  const plan = [
    {
      exerciseId: carry.id,
      targetSets: 2,
      targetWeight: 35,
      notes: "Per hand",
    },
    { exerciseId: press.id, targetWeight: null },
    { exerciseId: row.id, targetWeight: 30 },
  ];
  const history = [{ ...logged(1), exerciseId: carry.id }];
  const queue = buildQueue(setup, history, now, sessionId, plan);
  assert.deepEqual(
    queue.map((item) => item.planned),
    plan,
  );
  assert.deepEqual(
    queue.map((item) => item.completed),
    [0, 0, 0],
  );
  assert.deepEqual(
    queue.map((item) => item.readyAt),
    [null, null, null],
  );
  assert.deepEqual(
    queue.map((item) => item.baseline),
    [
      { kind: "strength", weight: 35, reps: 8 },
      { kind: "strength", weight: 10, reps: 7 },
      { kind: "strength", weight: 10, reps: 7 },
    ],
  );
  const loggedSet = { ...logged(0, { sessionId }), exerciseId: carry.id };
  const updated = buildQueue(
    setup,
    [...history, loggedSet],
    now,
    sessionId,
    plan,
  );
  assert.deepEqual(
    updated.map((item) => item.exercise.id),
    [press.id, row.id, carry.id],
  );
  assert.equal(updated[2]?.completed, 1);
});

test("fewest sets first, then most intervening sets, in planned and automatic workouts", () => {
  const sessionId = randomUUID();
  const plan = [row, press, pull].map(({ id }) => ({ exerciseId: id }));
  const history = [press, row, press, row, pull].map((exercise, index) => ({
    ...logged(0, { sessionId }),
    exerciseId: exercise.id,
    createdAt: new Date(now - (5 - index) * 1000).toISOString(),
  }));
  history.push({ ...logged(0), exerciseId: press.id });
  for (const entries of [plan, []]) {
    const queue = buildQueue(
      setup,
      history.toReversed(),
      now,
      sessionId,
      entries,
    );
    assert.deepEqual(
      queue.map((item) => [item.exercise.id, item.completed]),
      [
        [pull.id, 1],
        [press.id, 2],
        [row.id, 2],
      ],
    );
  }
  const finished = buildQueue(setup, history, now, sessionId, [
    ...plan.slice(0, 2),
    { exerciseId: pull.id, targetSets: 1 },
  ]);
  assert.equal(finished[0]?.exercise.id, press.id);
});

test("repeat hours and starting reps are exercise-specific", () => {
  const custom = {
    ...setup,
    exercises: [{ ...row, minIntervalForRepeat: 12, numberPerSet: 9 }],
  };
  assert.deepEqual(buildQueue(custom, [], now)[0]?.baseline, {
    kind: "strength",
    weight: 10,
    reps: 9,
  });
  assert.equal(buildQueue(custom, [logged(0.5)], now).length, 1);
  assert.equal(buildQueue(custom, [logged(0.49)], now).length, 0);
  assert.deepEqual(buildQueue(setup, [], now)[0]?.baseline, {
    kind: "strength",
    weight: 10,
    reps: 7,
  });
});

test("default recovery leaves one local day off across daylight saving", () => {
  const first = { ...logged(0), createdAt: "2026-03-08T04:30:00.000Z" };
  const exercises = [{ ...row, minIntervalForRepeat: 48 }, pull];
  const midnight = Date.parse("2026-03-09T04:00:00.000Z");
  assert.equal(
    buildQueue({ ...setup, exercises }, [first], midnight - 1).length,
    0,
  );
  assert.equal(
    buildQueue({ ...setup, exercises }, [first], midnight).length,
    2,
  );
});
