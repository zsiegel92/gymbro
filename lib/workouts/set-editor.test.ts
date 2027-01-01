import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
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
      sets,
      baseline,
      target: 4,
      matchingTarget: 2,
    };
    const nextId = randomUUID();
    const upcoming = {
      ...active,
      card: { ...active.card, id: nextId, name: "Press" },
      sets: [
        {
          id: randomUUID(),
          exerciseId: nextId,
          sessionId: randomUUID(),
          createdAt: new Date().toISOString(),
          performance: baseline,
        },
      ],
    };
    const html = renderToStaticMarkup(
      createElement(
        NuqsTestingAdapter,
        null,
        createElement(WorkoutControls, {
          active,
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
    for (const card of [current, next]) {
      assert.match(card, /Completed sets/);
      assert.match(card, /Matching sets · 30 days/);
    }
    assert.ok(current.includes(`${count}/4 sets`));
    assert.ok(current.includes(`${Math.min(count, 2)}/2`));
    assert.match(next, /No sets logged yet/);
    assert.match(next, /1\/2/);
    assert.doesNotMatch(editor, /Completed sets|Matching sets/);
    assert.equal(html.match(/<fieldset/g)?.length, 1);
    assert.match(editor, /More weight/);
    assert.match(editor, /Less weight/);
  }
});
