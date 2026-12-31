"use client";
import { ArrowUpRight, Edit3, Images, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryState } from "nuqs";
import { useEffect, useRef, useState, useTransition } from "react";
import { finish } from "@/lib/actions";
import { api, read } from "@/lib/api/client";
import type { DashboardData } from "@/lib/api/client-schemas";
import { exercise } from "@/lib/gym/schemas";
import { workoutDetailPath } from "@/lib/workouts/links";
import {
  appendPlanInput,
  type Performance,
  plannedVisit,
  set,
  suggestedSet,
  workoutPlanLimit,
} from "@/lib/workouts/schemas";
import {
  Collection,
  equipmentCard,
  movement,
  previewSource,
} from "./collection";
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
  title,
  data,
  sessionId,
  exercises,
  catalogTypes,
  equipmentPath,
  plan,
  session,
  workoutSets,
}: {
  title: string;
  data: DashboardData;
  sessionId: string;
  exercises: DashboardData["setup"]["exercises"];
  catalogTypes: DashboardData["setup"]["machineTypes"];
  equipmentPath: string;
  plan: import("@/lib/workouts/schemas").PlannedExercise[];
  session: import("@/lib/workouts/schemas").Visit;
  workoutSets: import("@/lib/workouts/schemas").WorkoutSet[];
}) {
  const { setup, queue, history } = data;
  const visuals = { ...setup, machineTypes: catalogTypes };
  const router = useRouter();
  const [refreshing, transition] = useTransition();
  const [saving, save] = useState(false);
  const [saved, remember] = useState<
    import("@/lib/workouts/schemas").WorkoutSet | null
  >(null);
  const [notice, announce] = useState("");
  const [error, fail] = useState("");
  const [finishError, failFinish] = useState("");
  const [selected, choose] = useQueryState("exercise");
  const [placement, place] = useState("");
  const [editing, setEditing] = useState(false);
  const attempt = useRef<{ key: string; id: string } | null>(null);
  const currentExercise = useRef<HTMLHeadingElement>(null);
  const lock = useRef(false);
  const pending = saving || refreshing;
  const [planError, failPlan] = useState("");
  const [planNotice, announcePlan] = useState("");
  const next = queue.find(
    (q) =>
      !q.readyAt &&
      q.completed < (q.planned?.targetSets ?? q.exercise.setsPerSession ?? 3),
  );
  const selectedId = exercise.shape.id.safeParse(selected).data;
  const selectedExercise = setup.exercises.find((e) => e.id === selectedId);
  const item = selectedExercise ?? next?.exercise ?? queue[0]?.exercise;
  const itemKey = item?.id ?? "";
  useEffect(() => {
    const currentId = itemKey || null;
    if (selected !== currentId) void choose(currentId);
  }, [choose, itemKey, selected]);
  const type = setup.machineTypes.find((t) => t.id === item?.machineTypeId);
  const machines = setup.machines.filter((m) => m.machineTypeId === type?.id);
  const machine = machines.find((m) => m.id === placement) ?? machines[0];
  const visibleHistory =
    pending && saved && !history.some((row) => row.id === saved.id)
      ? [saved, ...history]
      : history;
  const sets = visibleHistory.filter((s) => s.exerciseId === item?.id);
  const workoutHistory = sets.filter((s) => s.sessionId === sessionId);
  const completed = workoutHistory.length;
  const tallies = new Map<string, number>();
  for (const { performance } of workoutHistory) {
    const label =
      performance.kind === "strength"
        ? `${metrics(performance)} reps`
        : metrics(performance);
    tallies.set(label, (tallies.get(label) ?? 0) + 1);
  }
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
    void choose(id);
    place("");
    requestAnimationFrame(() =>
      currentExercise.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      }),
    );
  }
  async function addToPlan(exerciseId: string, name: string) {
    if (lock.current || pending || editing || exerciseIds.has(exerciseId))
      return;
    lock.current = true;
    save(true);
    failPlan("");
    announcePlan("");
    try {
      const json = appendPlanInput.parse({
        sessionId,
        exercises: [{ exerciseId }],
      });
      await read(
        api.v1.workouts.sessions[":sessionId"].plan.$post({
          param: { sessionId },
          json: { exercises: json.exercises },
        }),
        plannedVisit,
      );
      announcePlan(`${name} added to the workout plan`);
      transition(() => router.refresh());
    } catch (cause) {
      failPlan(
        cause instanceof Error ? cause.message : "Could not add exercise",
      );
    } finally {
      lock.current = false;
      save(false);
    }
  }
  function exerciseCard(
    exercise: (typeof setup.exercises)[number],
    goal: number,
    label?: string,
    canAdd = false,
  ) {
    const rows = visibleHistory.filter(
      (row) => row.sessionId === sessionId && row.exerciseId === exercise.id,
    );
    const completedSets = rows.length;
    const extraSets = Math.max(0, completedSets - goal);
    const targetReached = completedSets >= goal;
    const available = setup.exercises.some((entry) => entry.id === exercise.id);
    const card = movement(visuals, exercise);
    const thumbnails = card.pictures.filter(
      (picture, index, all) =>
        all.findIndex((other) => other.kind === picture.kind) === index,
    );
    return (
      <li
        key={exercise.id}
        className="relative min-w-0 overflow-hidden rounded-xl border bg-surface shadow-sm data-[current=true]:border-primary"
        data-current={item?.id === exercise.id}
      >
        <button
          type="button"
          className="flex h-full w-full flex-col text-left enabled:hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
          disabled={!available || pending}
          aria-pressed={item?.id === exercise.id}
          onClick={() => select(exercise.id)}
        >
          <span className="flex h-28 w-full shrink-0 gap-px overflow-hidden bg-muted sm:h-36">
            {thumbnails.length ? (
              thumbnails.map((picture, index) => (
                <Image
                  key={picture.src}
                  src={previewSource(picture)}
                  alt={picture.label}
                  width={320}
                  height={200}
                  unoptimized
                  className={`h-full w-0 min-w-0 ${picture.kind === "muscle" ? "object-contain" : "object-cover"} ${index === 0 ? "flex-[2]" : "flex-1"}`}
                />
              ))
            ) : (
              <Images
                className="m-auto text-muted-foreground"
                aria-hidden="true"
              />
            )}
          </span>
          <span
            className={`grid w-full min-w-0 gap-1 p-3 ${canAdd ? "pr-16" : ""}`}
          >
            {label && (
              <span className="text-xs font-semibold text-primary">
                {label}
              </span>
            )}
            <strong className="text-base leading-tight">{exercise.name}</strong>
            {card.detail && (
              <span className="text-sm text-muted-foreground">
                {card.detail}
              </span>
            )}
            <span className="relative isolate flex flex-wrap items-center justify-between gap-x-2 overflow-hidden rounded-md border bg-muted px-2 py-1 text-xs">
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 left-0 -z-10 ${extraSets ? "bg-teal-700/20" : targetReached ? "bg-primary/30" : "bg-primary/20"}`}
                style={{ width: `${Math.min(completedSets / goal, 1) * 100}%` }}
              />
              <span className="font-semibold tabular-nums">
                {completedSets}/{goal} sets
              </span>
              {extraSets > 0 ? (
                <span className="font-medium text-teal-900">
                  +{extraSets} extra {extraSets === 1 ? "set" : "sets"}
                </span>
              ) : (
                targetReached && (
                  <span className="font-medium">Target reached</span>
                )
              )}
            </span>
            {!available && (
              <span className="text-sm">Equipment unavailable</span>
            )}
            {rows.length > 0 && (
              <span className="text-sm text-muted-foreground">
                {rows
                  .toReversed()
                  .map((row) => metrics(row.performance))
                  .join(" · ")}
              </span>
            )}
          </span>
        </button>
        <Link
          className="absolute top-2 right-2 inline-flex min-h-11 items-center gap-1 rounded-full border bg-background px-3 text-xs font-semibold shadow-sm hover:text-primary"
          href={workoutDetailPath(`/exercises/${exercise.id}`, sessionId)}
          aria-label={`Details for ${exercise.name}`}
        >
          Details <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
        {canAdd && (
          <Button
            type="button"
            size="touch"
            className="absolute right-2 bottom-2 min-w-12"
            aria-label={`Add ${exercise.name} to workout plan`}
            title="Add to workout plan"
            disabled={pending || plan.length >= workoutPlanLimit}
            onClick={() => void addToPlan(exercise.id, exercise.name)}
          >
            <Plus className="size-6" aria-hidden="true" />
          </Button>
        )}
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
    <>
      <header className="dashboard-heading" data-session="true">
        <h1 className="min-w-0 wrap-anywhere">{title}</h1>
        <Button
          type="button"
          variant="outline"
          size="touch"
          disabled={pending}
          onClick={() => {
            failFinish("");
            transition(async () => {
              try {
                await finish(sessionId);
                router.refresh();
              } catch {
                failFinish("Could not finish workout");
              }
            });
          }}
        >
          Finish workout
        </Button>
      </header>
      {finishError && <p role="alert">{finishError}</p>}
      <div className="workout-grid">
        <section className="panel workout" key={sessionId}>
          {item && type && baseline ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 ref={currentExercise} className="scroll-mt-4">
                  {item.name}
                </h2>
                <Link
                  className="text-button text-sm"
                  href={workoutDetailPath(`/exercises/${item.id}`, sessionId)}
                >
                  Details{" "}
                  <ArrowUpRight className="inline size-4" aria-hidden="true" />
                </Link>
              </div>
              <Collection
                key={item.id}
                title={`${item.name} photos`}
                items={[movement(visuals, item)]}
                record
              />
              {machines.length > 1 && (
                <details>
                  <summary>{machine?.name} · Change machine</summary>
                  <Collection
                    title="Machines"
                    items={machines.map((m) => ({
                      ...equipmentCard(setup, type),
                      id: m.id,
                      href: workoutDetailPath(`/machines/${m.id}`, sessionId),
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
              <section
                aria-label="Completed sets"
                className="flex h-32 flex-col gap-2 rounded-lg bg-muted p-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <strong>Completed sets</strong>
                  {completed >= targetSets && (
                    <span role="status" className="text-sm text-primary">
                      Target reached
                    </span>
                  )}
                </div>
                {completed === 0 ? (
                  <p className="text-sm">No sets logged yet.</p>
                ) : (
                  <ul className="min-h-0 space-y-1 overflow-y-auto text-sm tabular-nums">
                    {Array.from(tallies, ([label, count]) => (
                      <li
                        key={label}
                        className="flex items-baseline justify-between gap-2"
                      >
                        <span>{label}</span>
                        <span className="shrink-0 text-muted-foreground">
                          {count} {count === 1 ? "set" : "sets"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {planned?.targetWeight != null && (
                <p>Target weight · {planned.targetWeight}</p>
              )}
              {planned?.notes && <p>{planned.notes}</p>}
              <SetEditor
                key={`${itemKey}:${sets[0]?.id ?? ""}:${JSON.stringify(baseline)}`}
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
              disabled={pending}
              variant="outline"
              onClick={() => setEditing(!editing)}
            >
              <Edit3 aria-hidden="true" />{" "}
              {editing ? "Done editing" : "Edit workout"}
            </Button>
          </div>
          {plan.length === 0 && <p>No exercises planned.</p>}
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
          {planNotice && <p role="status">{planNotice}</p>}
          {planError && <p role="alert">{planError}</p>}
          <details hidden={editing}>
            <summary className="cursor-pointer font-semibold">
              Exercise gallery
            </summary>
            {plan.length >= workoutPlanLimit && (
              <p>The workout plan is full.</p>
            )}
            {setup.exercises.every((exercise) =>
              exerciseIds.has(exercise.id),
            ) ? (
              <p className="mt-2 text-sm text-muted-foreground">
                No more exercises available to add at this gym.
              </p>
            ) : (
              <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {setup.exercises
                  .filter((exercise) => !exerciseIds.has(exercise.id))
                  .map((exercise) =>
                    exerciseCard(
                      exercise,
                      exercise.setsPerSession ?? 3,
                      undefined,
                      true,
                    ),
                  )}
              </ul>
            )}
          </details>
        </section>
      </div>
    </>
  );
}
