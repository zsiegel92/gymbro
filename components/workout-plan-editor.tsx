"use client";

import { ArrowDown, ArrowUp, Minus, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, read } from "@/lib/api/client";
import type { Exercise } from "@/lib/gym/schemas";
import {
  type PlannedExercise,
  plannedVisit,
  workoutPlan,
  workoutPlanLimit,
} from "@/lib/workouts/schemas";
import { Button } from "./ui/button";
import { ConfirmAction } from "./ui/confirm-action";

export function WorkoutPlanEditor({
  sessionId,
  plan,
  exercises,
  available,
}: {
  sessionId: string;
  plan: PlannedExercise[];
  exercises: Exercise[];
  available: Exercise[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<PlannedExercise[] | null>(null);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!draft) {
    return (
      <Button
        type="button"
        variant="outline"
        size="touch"
        onClick={() => setDraft(plan)}
      >
        <Pencil aria-hidden="true" />{" "}
        {plan.length ? "Edit workout plan" : "Plan exercises"}
      </Button>
    );
  }

  const remaining = available.filter(
    (exercise) => !draft.some((item) => item.exerciseId === exercise.id),
  );
  function update(
    exerciseId: string,
    changes: Omit<PlannedExercise, "exerciseId">,
  ) {
    setDraft(
      (items) =>
        items?.map((item) =>
          item.exerciseId === exerciseId ? { ...item, ...changes } : item,
        ) ?? null,
    );
  }
  function move(from: number, to: number) {
    if (!draft) return;
    const next = [...draft];
    const [item] = next.splice(from, 1);
    if (!item) return;
    next.splice(to, 0, item);
    setDraft(next);
  }
  async function save(exercises: PlannedExercise[]) {
    const json = workoutPlan.parse({ exercises });
    await read(
      api.v1.workouts.sessions[":sessionId"].plan.$put({
        param: { sessionId },
        json,
      }),
      plannedVisit,
    );
    setDraft(null);
    setChoice("");
    router.refresh();
  }
  const clearing = draft.length === 0 && plan.length > 0;
  return (
    <section className="panel w-full">
      <h2>Workout plan</h2>
      <form
        className="mt-3 grid gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          if (clearing) return;
          setBusy(true);
          setError("");
          try {
            await save(draft);
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : "Could not save the plan.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {draft.length === 0 && (
          <p>The automatic queue is used when the plan is empty.</p>
        )}
        <ol className="grid gap-2">
          {draft.map((item, index) => {
            const exercise = exercises.find(
              (entry) => entry.id === item.exerciseId,
            );
            const name = exercise?.name ?? "Exercise";
            return (
              <li key={item.exerciseId} className="rounded-lg border p-3">
                <fieldset disabled={busy} className="grid gap-2">
                  <legend className="px-1 font-semibold">{name}</legend>
                  {!available.some((entry) => entry.id === item.exerciseId) && (
                    <p className="text-sm text-muted-foreground">
                      Equipment unavailable at this gym
                    </p>
                  )}
                  <div className="flex flex-wrap gap-3">
                    <label>
                      Target sets
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={item.targetSets ?? ""}
                        placeholder={String(exercise?.setsPerSession ?? 3)}
                        onChange={(event) =>
                          update(item.exerciseId, {
                            targetSets:
                              event.target.value === ""
                                ? null
                                : event.target.valueAsNumber,
                          })
                        }
                      />
                    </label>
                    <label>
                      Target weight
                      <input
                        type="number"
                        min={0}
                        max={10000}
                        step="0.01"
                        value={item.targetWeight ?? ""}
                        onChange={(event) =>
                          update(item.exerciseId, {
                            targetWeight:
                              event.target.value === ""
                                ? null
                                : event.target.valueAsNumber,
                          })
                        }
                      />
                    </label>
                    <label>
                      Notes
                      <input
                        maxLength={500}
                        value={item.notes ?? ""}
                        onChange={(event) =>
                          update(item.exerciseId, {
                            notes: event.target.value || null,
                          })
                        }
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={index === 0}
                      aria-label={`Move ${name} up`}
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowUp aria-hidden="true" /> Move up
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={index === draft.length - 1}
                      aria-label={`Move ${name} down`}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowDown aria-hidden="true" /> Move down
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      aria-label={`Remove ${name} from plan`}
                      onClick={() =>
                        setDraft(
                          draft.filter(
                            (entry) => entry.exerciseId !== item.exerciseId,
                          ),
                        )
                      }
                    >
                      <Minus aria-hidden="true" /> Remove
                    </Button>
                  </div>
                </fieldset>
              </li>
            );
          })}
        </ol>
        {remaining.length > 0 && draft.length < workoutPlanLimit && (
          <div className="flex flex-wrap items-end gap-2">
            <label>
              Exercise
              <select
                value={choice}
                disabled={busy}
                onChange={(event) => setChoice(event.target.value)}
              >
                <option value="">Choose an exercise</option>
                {remaining.map((exercise) => (
                  <option key={exercise.id} value={exercise.id}>
                    {exercise.name}
                  </option>
                ))}
              </select>
            </label>
            <Button
              type="button"
              variant="outline"
              size="touch"
              disabled={!choice || busy}
              onClick={() => {
                setDraft([...draft, { exerciseId: choice }]);
                setChoice("");
              }}
            >
              <Plus aria-hidden="true" /> Add to plan
            </Button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap gap-2">
          {clearing ? (
            <ConfirmAction
              label="Clear workout plan"
              title="Clear the saved exercise plan?"
              action={() => save([])}
            >
              The workout will return to the automatic queue. Logged sets are
              kept.
            </ConfirmAction>
          ) : (
            <Button
              type="submit"
              size="touch"
              disabled={busy || draft.length === 0}
            >
              Save plan
            </Button>
          )}
          <Button
            type="button"
            size="touch"
            variant="outline"
            disabled={busy}
            onClick={() => {
              setDraft(null);
              setChoice("");
              setError("");
            }}
          >
            Cancel
          </Button>
        </div>
      </form>
    </section>
  );
}
