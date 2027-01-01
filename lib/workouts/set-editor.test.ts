import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SetEditor } from "../../components/set-editor";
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
    const html = renderToStaticMarkup(
      createElement(SetEditor, {
        baseline,
        sets,
        target: 2,
        pending: false,
        settings: { kind: "custom", weights: [10, 20, 30] },
        onDone: () => {},
      }),
    );
    assert.equal(html.match(/<fieldset/g)?.length, 1);
    assert.match(html, /More weight/);
    assert.match(html, /Less weight/);
    assert.ok(html.includes(`${Math.min(count, 2)}/2`));
  }
});
