import assert from "node:assert/strict";
import test from "node:test";
import { padMotion } from "./pad-motion";

const idle = { vertical: false, direction: 0 };

test("a wide turn pauses between reps and weight without crossing the origin", () => {
  const up = padMotion(3, 80, idle);
  assert.equal(up.vertical, true);
  assert.equal(up.direction, 1);
  const turning = padMotion(60, 61, up);
  assert.equal(turning.direction, 0);
  assert.equal(turning.travel, 0);
  assert.equal(padMotion(65, 64, turning).direction, 0);
  const right = padMotion(73, 48, turning);
  assert.equal(right.vertical, false);
  assert.equal(right.direction, 1);
});

test("pulling back pauses early and a wobble cannot restart the stroke", () => {
  const right = padMotion(70, 0, idle);
  assert.equal(padMotion(16, 0, right).direction, 1);
  const paused = padMotion(13, 0, right);
  assert.equal(paused.direction, 0);
  assert.equal(padMotion(19, 0, paused).direction, 0);
  assert.equal(padMotion(-18, 10, paused).direction, 0);
  assert.equal(padMotion(-52, 10, paused).direction, -1);
});

test("a short curved stroke chooses the dominant axis without returning to center", () => {
  const up = padMotion(18, 23, idle);
  assert.equal(up.vertical, true);
  assert.equal(up.direction, 1);
  const side = padMotion(24, 21, up);
  assert.equal(side.vertical, false);
  assert.equal(side.direction, 1);
  assert.equal(padMotion(12, 13, side).direction, 0);
});
