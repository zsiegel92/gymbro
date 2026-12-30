"use client";
import { Edit3 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { finish } from "@/lib/actions";
import { api, read } from "@/lib/api/client";
import type { DashboardData } from "@/lib/api/client-schemas";
import { type Performance, set, suggestedSet } from "@/lib/workouts/schemas";
import { Collection, equipmentCard } from "./collection";
import { ManageWorkout } from "./manage-workout";
import { SetEditor } from "./set-editor";
import { Button } from "./ui/button";
import { WorkoutPlanEditor } from "./workout-plan-editor";

function metrics(value: Performance) {
  return value.kind === "strength"
    ? `${value.weight} lb × ${value.reps}`
    : value.kind === "cardio"
      ? `${value.seconds}s · ${value.meters}m`
      : `${value.seconds}s`;
}
export function Dashboard({
  data,
  sessionId,
  exercises,
  equipmentPath,
  plan,
  session,
  workoutSets,
}: {
  data: DashboardData;
  sessionId: string;
  exercises: DashboardData["setup"]["exercises"];
  equipmentPath: string;
  plan: import("@/lib/workouts/schemas").PlannedExercise[];
  session: import("@/lib/workouts/schemas").Visit;
  workoutSets: import("@/lib/workouts/schemas").WorkoutSet[];
}) {
  const { setup, queue, history } = data;
  const router = useRouter();
  const [refreshing, transition] = useTransition();
  const [saving, save] = useState(false);
  const [saved, remember] = useState<
    import("@/lib/workouts/schemas").WorkoutSet | null
  >(null);
  const [notice, announce] = useState("");
  const [error, fail] = useState("");
  const [selected, choose] = useState<string | null>(null);
  const [placement, place] = useState("");
  const [editing, setEditing] = useState(false);
  const attempt = useRef<{ key: string; id: string } | null>(null);
  const joystick = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const pending = saving || refreshing;
  const next = queue.find(
    (q) =>
      !q.readyAt &&
      q.completed < (q.planned?.targetSets ?? q.exercise.setsPerSession ?? 3),
  );
  const selectedExercise = setup.exercises.find((e) => e.id === selected);
  const item = selectedExercise ?? next?.exercise ?? queue[0]?.exercise;
  const itemKey = item?.id ?? "";
  const type = setup.machineTypes.find((t) => t.id === item?.machineTypeId);
  const machines = setup.machines.filter((m) => m.machineTypeId === type?.id);
  const machine = machines.find((m) => m.id === placement) ?? machines[0];
  const visibleHistory =
    pending && saved && !history.some((row) => row.id === saved.id)
      ? [saved, ...history]
      : history;
  const sets = visibleHistory.filter((s) => s.exerciseId === item?.id);
  const completed = sets.filter((s) => s.sessionId === sessionId).length;
  const current = queue.find((q) => q.exercise.id === item?.id);
  const planned = current?.planned;
  const targetSets = planned?.targetSets ?? item?.setsPerSession ?? 3;
  const baseline =
    type &&
    (sets.length
      ? suggestedSet(type.settings, sets[0]?.performance, item?.numberPerSet)
      : (current?.baseline ??
        suggestedSet(type.settings, undefined, item?.numberPerSet)));
  const exerciseIds = new Set(plan.map((entry) => entry.exerciseId));
  const nextExercise = queue
    .filter((q) => q.exercise.id !== item?.id && !q.readyAt)
    .find(
      (q) =>
        visibleHistory.filter(
          (row) =>
            row.sessionId === sessionId && row.exerciseId === q.exercise.id,
        ).length < (q.planned?.targetSets ?? q.exercise.setsPerSession ?? 3),
    )?.exercise;
  function select(id: string) {
    choose(id);
    place("");
    requestAnimationFrame(() =>
      joystick.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }
  function exerciseCard(
    exercise: (typeof setup.exercises)[number],
    goal: number,
    label?: string,
  ) {
    const rows = visibleHistory.filter(
      (row) => row.sessionId === sessionId && row.exerciseId === exercise.id,
    );
    const available = setup.exercises.some((entry) => entry.id === exercise.id);
    return (
      <li
        key={exercise.id}
        className="flex items-center gap-2 rounded-lg border"
      >
        <button
          type="button"
          className="grid flex-1 gap-1 rounded-lg p-3 text-left hover:bg-muted"
          disabled={!available || pending}
          aria-pressed={item?.id === exercise.id}
          onClick={() => select(exercise.id)}
        >
          <strong>
            {label && `${label} · `}
            {exercise.name}
          </strong>
          <span>
            {rows.length}/{goal} sets
            {rows.length >= goal && " · Target reached"}
            {!available && " · Equipment unavailable"}
          </span>
          {rows.length > 0 && (
            <span className="text-sm text-muted-foreground">
              {rows
                .toReversed()
                .map((row) => metrics(row.performance))
                .join(" · ")}
            </span>
          )}
        </button>
        <Link
          className="text-button mr-3 text-sm"
          href={`/exercises/${exercise.id}`}
        >
          Details
        </Link>
      </li>
    );
  }
  async function log(performance: Performance) {
    if (!item || !machine || lock.current) return;
    lock.current = true;
    save(true);
    fail("");
    announce("");
    const input = {
      exerciseId: item.id,

      sessionId,
      machineId: machine.id,
      performance,
    };
    const key = JSON.stringify(input);
    const id =
      attempt.current?.key === key ? attempt.current.id : crypto.randomUUID();
    attempt.current = { key, id };
    try {
      const row = await read(
        api.v1.workouts.sets.$post({ json: { ...input, id } }),
        set,
      );
      remember(row);
      void choose(item.id);
      attempt.current = null;
      announce(
        `${item.name} · ${completed + 1} set${completed ? "s" : ""} saved`,
      );
      transition(() => router.refresh());
    } catch (cause) {
      fail(cause instanceof Error ? cause.message : "Could not record set");
    } finally {
      lock.current = false;
      save(false);
    }
  }
  return (
    <div className="workout-grid">
      <section className="panel workout" key={sessionId}>
        {item && type && baseline ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <h2>{item.name}</h2>
              <Link
                className="text-button text-sm"
                href={`/exercises/${item.id}`}
              >
                Exercise details ↗
              </Link>
            </div>
            {machines.length > 1 && (
              <details>
                <summary>{machine?.name} · Change machine</summary>
                <Collection
                  title="Machines"
                  items={machines.map((m) => ({
                    ...equipmentCard(setup, type),
                    id: m.id,
                    href: `/machines/${m.id}`,
                    name: m.name,
                  }))}
                  action={(m, close) => (
                    <Button
                      onClick={() => {
                        place(m.id);
                        close();
                      }}
                    >
                      Use
                    </Button>
                  )}
                />
              </details>
            )}
            <strong aria-live="polite">
              {completed} / {targetSets} sets this workout
            </strong>
            {completed >= targetSets && (
              <p role="status">
                Set target reached. You can keep logging sets or choose the next
                exercise.
              </p>
            )}
            {sets.filter((row) => row.sessionId === sessionId).length > 0 && (
              <div className="rounded-lg bg-muted p-3">
                <strong>Completed sets</strong>
                <ul className="mt-2 grid gap-1">
                  {sets
                    .filter((row) => row.sessionId === sessionId)
                    .map((row) => (
                      <li key={row.id}>
                        {row.performance.kind === "strength"
                          ? `${row.performance.weight} lb × ${row.performance.reps} reps`
                          : row.performance.kind === "cardio"
                            ? `${row.performance.seconds}s · ${row.performance.meters}m`
                            : `${row.performance.seconds}s`}
                      </li>
                    ))}
                </ul>
              </div>
            )}
            {planned?.targetWeight != null && (
              <p>Target weight · {planned.targetWeight}</p>
            )}
            {planned?.notes && <p>{planned.notes}</p>}
            <SetEditor
              key={`${itemKey}:${sets[0]?.id ?? ""}:${JSON.stringify(baseline)}`}
              ref={joystick}
              settings={type.settings}
              baseline={baseline}
              sets={sets}
              target={
                item.targetSetsBeforeLevelUp ?? 3 * (item.setsPerSession ?? 3)
              }
              pending={pending}
              onDone={log}
            />
          </>
        ) : (
          <>
            <h2>
              {setup.exercises.length
                ? "Queue complete"
                : "No exercises here yet"}
            </h2>
            {setup.exercises.length ? (
              <p>Pick another exercise or finish your workout.</p>
            ) : (
              <p>
                <Link href={equipmentPath} className="text-button">
                  Configure equipment
                </Link>{" "}
                or{" "}
                <Link href="/exercises" className="text-button">
                  add an exercise
                </Link>
                .
              </p>
            )}
          </>
        )}
        <p role="status">{notice}</p>
        {error && <p role="alert">{error}</p>}
        <Button
          variant="outline"
          size="touch"
          disabled={pending}
          onClick={() =>
            transition(async () => {
              try {
                await finish(sessionId);
                router.refresh();
              } catch {
                fail("Could not finish workout");
              }
            })
          }
        >
          Finish workout
        </Button>
      </section>
      {nextExercise && (
        <ul aria-label="Next exercise">
          {exerciseCard(
            nextExercise,
            plan.find((entry) => entry.exerciseId === nextExercise.id)
              ?.targetSets ??
              nextExercise.setsPerSession ??
              3,
            "Next exercise",
          )}
        </ul>
      )}
      <section className="panel col-span-full grid gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2>Workout plan</h2>
          <Button
            type="button"
            aria-expanded={editing}
            variant="outline"
            onClick={() => setEditing(!editing)}
          >
            <Edit3 aria-hidden="true" />{" "}
            {editing ? "Done editing" : "Edit workout"}
          </Button>
        </div>
        {plan.length === 0 && <p>No exercises planned.</p>}
        <ul className="grid gap-2">
          {plan.map((entry) => {
            const exercise = exercises.find(
              (item) => item.id === entry.exerciseId,
            );
            return (
              exercise &&
              exerciseCard(
                exercise,
                entry.targetSets ?? exercise.setsPerSession ?? 3,
              )
            );
          })}
        </ul>
        {editing && (
          <>
            <WorkoutPlanEditor
              sessionId={sessionId}
              plan={plan}
              exercises={exercises}
              available={setup.exercises}
            />
            <ManageWorkout
              session={session}
              sets={workoutSets}
              exercises={exercises}
            />
          </>
        )}
        <details>
          <summary className="cursor-pointer">Exercise gallery</summary>
          <ul className="mt-2 grid max-h-96 gap-2 overflow-y-auto">
            {setup.exercises
              .filter((exercise) => !exerciseIds.has(exercise.id))
              .map((exercise) =>
                exerciseCard(exercise, exercise.setsPerSession ?? 3),
              )}
          </ul>
        </details>
      </section>
    </div>
  );
}
