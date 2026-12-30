import assert from "node:assert/strict";
import test from "node:test";
import { padMotion } from "./pad-motion";

const idle = { vertical: false, direction: 0 };

test("a wide turn pauses between reps and weight without crossing the origin", () => {
  const up = padMotion(3, 80, idle);
  assert.equal(up.vertical, true);
  assert.equal(up.direction, 1);
  const turning = padMotion(57, 61, up);
  assert.equal(turning.direction, 0);
  assert.equal(turning.travel, 0);
  assert.equal(padMotion(65, 53, turning).direction, 0);
  const right = padMotion(73, 48, turning);
  assert.equal(right.vertical, false);
  assert.equal(right.direction, 1);
});

test("pulling back pauses early and a wobble cannot restart the stroke", () => {
  const right = padMotion(70, 0, idle);
  assert.equal(padMotion(44, 0, right).direction, 1);
  const paused = padMotion(39, 0, right);
  assert.equal(paused.direction, 0);
  assert.equal(padMotion(49, 0, paused).direction, 0);
  assert.equal(padMotion(-48, 10, paused).direction, 0);
  assert.equal(padMotion(-52, 10, paused).direction, -1);
});
