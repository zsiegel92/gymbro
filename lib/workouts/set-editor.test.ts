import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PlanSummary } from "../../components/plan-summary";
import { WorkoutControls } from "../../components/workout-controls";
import type { StrengthPerformance } from "./schemas";

test("strength editor keeps one picker before and after reaching the matching-set target", () => {
  const baseline: StrengthPerformance = {
    kind: "strength",
    weight: 20,
    reps: 8,
  };
  const exerciseId = randomUUID();
  const sessionId = randomUUID();
  for (const count of [0, 2, 3]) {
    const sets = Array.from({ length: count }, () => ({
      id: randomUUID(),
      exerciseId,
      sessionId,
      createdAt: new Date().toISOString(),
      performance: baseline,
    }));
    const active = {
      card: { id: exerciseId, name: "Row", detail: "Back", pictures: [] },
      completed: count,
      target: 4,
    };
    const nextId = randomUUID();
    const upcoming = {
      ...active,
      card: { ...active.card, id: nextId, name: "Press" },
      completed: 0,
    };
    const html = renderToStaticMarkup(
      createElement(
        NuqsTestingAdapter,
        null,
        createElement(WorkoutControls, {
          active,
          value: baseline,
          onChange: () => {},
          upcoming,
          sessionId,
          children: null,
          picker: null,
          pending: false,
          notice: "",
          error: "",
          settings: { kind: "custom", weights: [10, 20, 30] },
          onSelect: () => {},
          onDone: () => {},
        }),
      ),
    );
    const [current, next, editor] = html.split("</article>");
    assert.ok(current && next && editor);
    assert.doesNotMatch(html, /Completed sets|Matching sets|Target weight/);
    assert.ok(current.includes(`${count}/4 sets`));
    assert.match(next, /0\/4 sets/);
    const summary = renderToStaticMarkup(
      createElement(PlanSummary, {
        sets,
        sessionId,
        target: 4,
        matchingTarget: 2,
        value: baseline,
        notes: "Keep elbows still",
      }),
    );
    assert.match(summary, /Completed sets/);
    assert.match(summary, /Matching sets · 30 days/);
    assert.match(summary, /Keep elbows still/);
    assert.doesNotMatch(summary, /\blb\b/);
    assert.ok(summary.includes(`${Math.min(count, 2)}/2`));
    assert.equal(html.match(/<fieldset/g)?.length, 1);
    assert.match(editor, /More weight/);
    assert.match(editor, /Less weight/);
  }
});

test("plan summary separates this workout from 30-day matching sets", () => {
  const sessionId = randomUUID();
  const exerciseId = randomUUID();
  const performance: StrengthPerformance = {
    kind: "strength",
    weight: 20,
    reps: 8,
  };
  const sets = [sessionId, sessionId, randomUUID(), randomUUID()].map(
    (sessionId, index) => ({
      id: randomUUID(),
      sessionId,
      exerciseId,
      performance,
      createdAt: new Date(
        Date.now() - (index === 3 ? 31 : 1) * 86400000,
      ).toISOString(),
    }),
  );
  function render(weight: number) {
    return renderToStaticMarkup(
      createElement(PlanSummary, {
        sets,
        sessionId,
        target: 4,
        matchingTarget: 5,
        value: { ...performance, weight },
        notes: undefined,
      }),
    );
  }
  const summary = render(20);
  assert.match(summary, /2\/4 sets/);
  assert.match(summary, /3\/5/);
  assert.match(summary, /20 × 8/);
  assert.match(render(30), /0\/5/);
});
