import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { logInput, startInput, visit } from "./schemas";

test("workouts require a gym at creation and on read", () => {
  const input = { day: "2026-12-30", gymId: randomUUID() };
  assert.deepEqual(startInput.parse(input), input);
  for (const gymId of [undefined, null, ""]) {
    assert.equal(startInput.safeParse({ ...input, gymId }).success, false);
    assert.equal(
      visit.safeParse({ ...input, gymId, id: randomUUID(), finished: false })
        .success,
      false,
    );
  }
});
test("a day alone cannot log a set or implicitly create a workout", () => {
  const old = {
    id: randomUUID(),
    day: "2026-12-30",
    exerciseId: randomUUID(),
    performance: { kind: "strength", weight: 20, reps: 7 },
  };
  assert.equal(logInput.safeParse(old).success, false);
  assert.equal(logInput.safeParse({ ...old, sessionId: null }).success, false);
  const sessionId = randomUUID();
  const parsed = logInput.parse({ ...old, sessionId });
  assert.equal(parsed.sessionId, sessionId);
  assert.equal("day" in parsed, false);
});
