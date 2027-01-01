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
import { isReady, queueTarget } from "@/lib/workouts/queue";
import {
  appendPlanInput,
  type Performance,
  plannedVisit,
  set,
  suggestedSet,
  workoutPlan,
  workoutPlanLimit,
} from "@/lib/workouts/schemas";
import {
  Collection,
  equipmentCard,
  movement,
  previewSource,
} from "./collection";
import { ManageWorkout } from "./manage-workout";
import { PlanSummary } from "./plan-summary";
import { SetProgress } from "./set-progress";
import { Button } from "./ui/button";
import { ConfirmAction } from "./ui/confirm-action";
import { WorkoutControls } from "./workout-controls";
import { PlanFields } from "./workout-plan-editor";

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
  const [draft, setDraft] = useState<typeof plan | null>(null);
  const editing = draft !== null;
  const displayedPlan = draft ?? plan;
  const clearing = editing && !draft.length && plan.length > 0;
  const attempt = useRef<{ key: string; id: string } | null>(null);
  const picker = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const pending = saving || refreshing;
  const [planError, failPlan] = useState("");
  const [planNotice, announcePlan] = useState("");
  const ready = queue.filter(isReady);
  const next = ready[0];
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
  const byExercise = new Map<string, typeof visibleHistory>();
  for (const row of visibleHistory) {
    const group = byExercise.get(row.exerciseId);
    if (group) group.push(row);
    else byExercise.set(row.exerciseId, [row]);
  }
  const sets = byExercise.get(itemKey) ?? [];
  const completed = sets.filter((s) => s.sessionId === sessionId).length;
  const current = queue.find((q) => q.exercise.id === itemKey);
  function baselineFor(exercise: (typeof setup.exercises)[number]) {
    const settings = catalogTypes.find(
      (t) => t.id === exercise.machineTypeId,
    )?.settings;
    const last = byExercise.get(exercise.id)?.[0];
    if (!last) {
      const entry = queue.find((q) => q.exercise.id === exercise.id);
      if (entry) return entry.baseline;
    }
    return (
      settings &&
      suggestedSet(settings, last?.performance, exercise.numberPerSet)
    );
  }
  const baseline = item && baselineFor(item);
  const editorKey = `${itemKey}:${sets[0]?.id ?? ""}:${JSON.stringify(baseline)}`;
  const [adjustment, adjust] = useState<{
    key: string;
    value: Performance;
  } | null>(null);
  const value = adjustment?.key === editorKey ? adjustment.value : baseline;
  const exerciseIds = new Set(displayedPlan.map((entry) => entry.exerciseId));
  const lifetimeCount = (id: string) => byExercise.get(id)?.length ?? 0;
  const gallery = setup.exercises
    .filter((exercise) => !exerciseIds.has(exercise.id))
    .sort((a, b) => lifetimeCount(b.id) - lifetimeCount(a.id));
  const galleryMax = gallery[0] ? lifetimeCount(gallery[0].id) : 0;
  const upcoming = ready.find((entry) => entry.exercise.id !== itemKey);
  const scrollTarget = useRef<string | null>(null);
  function scrollToPicker() {
    picker.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  useEffect(() => {
    if (scrollTarget.current !== itemKey) return;
    scrollTarget.current = null;
    scrollToPicker();
  }, [itemKey]);
  function select(id: string) {
    if (id === itemKey) {
      scrollToPicker();
      return;
    }
    adjust(null);
    scrollTarget.current = id;
    void choose(id);
    place("");
  }
  async function savePlan() {
    if (!draft || pending || lock.current) return;
    if (draft === plan) {
      setDraft(null);
      return;
    }
    lock.current = true;
    save(true);
    failPlan("");
    try {
      const json = workoutPlan.parse({
        exercises: draft.map((entry) => ({
          ...entry,
          notes: entry.notes?.trim() || null,
        })),
      });
      await read(
        api.v1.workouts.sessions[":sessionId"].plan.$put({
          param: { sessionId },
          json,
        }),
        plannedVisit,
      );
      transition(() => {
        setDraft(null);
        router.refresh();
      });
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Could not save the plan.";
      if (clearing) throw cause;
      failPlan(message);
    } finally {
      lock.current = false;
      save(false);
    }
  }
  async function addToPlan(exerciseId: string, name: string) {
    if (lock.current || pending || exerciseIds.has(exerciseId)) return;
    if (draft) {
      setDraft([...draft, { exerciseId }]);
      return;
    }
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
    {
      canAdd = false,
      planIndex,
      targetSets,
    }: {
      canAdd?: boolean;
      planIndex?: number;
      targetSets?: number | null | undefined;
    },
  ) {
    const goal =
      targetSets && targetSets > 0
        ? targetSets
        : (exercise.setsPerSession ?? 3);
    const lifetime = byExercise.get(exercise.id) ?? [];
    const available = setup.exercises.some((entry) => entry.id === exercise.id);
    const card = movement(visuals, exercise);
    const thumbnails = card.pictures.filter(
      (picture, index, all) =>
        all.findIndex((other) => other.kind === picture.kind) === index,
    );
    return (
      <li
        key={exercise.id}
        className="relative flex flex-col min-w-0 overflow-hidden rounded-xl border bg-surface shadow-sm data-[current=true]:border-primary"
        data-current={item?.id === exercise.id}
      >
        <button
          type="button"
          className="flex flex-1 w-full flex-col text-left enabled:hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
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
            <strong className="text-base leading-tight">{exercise.name}</strong>
            {card.detail && (
              <span className="text-sm text-muted-foreground">
                {card.detail}
              </span>
            )}
            {canAdd ? (
              <SetProgress
                completed={lifetime.length}
                target={undefined}
                lifetimeMax={galleryMax}
              />
            ) : (
              <PlanSummary
                sets={lifetime}
                sessionId={sessionId}
                value={exercise.id === itemKey ? value : baselineFor(exercise)}
                target={goal}
                matchingTarget={
                  exercise.targetSetsBeforeLevelUp ??
                  3 * (exercise.setsPerSession ?? 3)
                }
                notes={
                  !editing && planIndex !== undefined
                    ? displayedPlan[planIndex]?.notes
                    : undefined
                }
              />
            )}
            {!available && (
              <span className="text-sm">Equipment unavailable</span>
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
        {draft && planIndex !== undefined && (
          <PlanFields
            exercise={exercise}
            draft={draft}
            index={planIndex}
            onChange={setDraft}
            busy={pending}
          />
        )}
        {canAdd && (
          <Button
            type="button"
            size="touch"
            className="absolute right-2 bottom-2 min-w-12"
            aria-label={`Add ${exercise.name} to workout plan`}
            title="Add to workout plan"
            disabled={pending || displayedPlan.length >= workoutPlanLimit}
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
  const cards = (
    <form
      id="workout-plan"
      className="w-full"
      onSubmit={(event) => {
        event.preventDefault();
        if (!clearing) void savePlan();
      }}
    >
      {displayedPlan.length === 0 && <p>No exercises planned.</p>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {displayedPlan.map((entry, index) => {
          const exercise = exercises.find(
            (item) => item.id === entry.exerciseId,
          );
          return (
            exercise &&
            exerciseCard(exercise, {
              targetSets: entry.targetSets,
              planIndex: index,
            })
          );
        })}
      </ul>
    </form>
  );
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
        {item && type && value ? (
          <WorkoutControls
            key={editorKey}
            value={value}
            onChange={(value) => adjust({ key: editorKey, value })}
            active={{
              card: movement(visuals, item),
              completed,
              target: current
                ? queueTarget(current)
                : (item.setsPerSession ?? 3),
            }}
            upcoming={
              upcoming && {
                card: movement(visuals, upcoming.exercise),
                completed: upcoming.completed,
                target: queueTarget(upcoming),
              }
            }
            sessionId={sessionId}
            settings={type.settings}
            onSelect={select}
            pending={pending}
            onDone={log}
            picker={picker}
            notice={notice}
            error={error}
          >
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
          </WorkoutControls>
        ) : (
          <section className="panel workout">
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
          </section>
        )}
        <section className="panel col-span-full grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Workout plan</h2>
            {clearing && (
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => setDraft(plan)}
              >
                Restore plan
              </Button>
            )}
            {clearing ? (
              <ConfirmAction
                label="Clear workout plan"
                title="Clear the saved exercise plan?"
                disabled={pending}
                action={savePlan}
              >
                The workout will return to the automatic queue. Logged sets are
                kept.
              </ConfirmAction>
            ) : editing ? (
              <Button type="submit" form="workout-plan" disabled={pending}>
                Done editing
              </Button>
            ) : (
              <Button
                type="button"
                disabled={pending}
                variant="outline"
                onClick={() => {
                  setDraft(plan);
                  failPlan("");
                  announcePlan("");
                }}
              >
                <Edit3 aria-hidden="true" />
                Edit workout
              </Button>
            )}
          </div>
          {editing ? (
            <ManageWorkout
              session={session}
              sets={workoutSets}
              exercises={exercises}
            >
              {cards}
            </ManageWorkout>
          ) : (
            cards
          )}
          {planNotice && <p role="status">{planNotice}</p>}
          {planError && <p role="alert">{planError}</p>}
          <details>
            <summary className="cursor-pointer font-semibold">
              Exercise gallery
            </summary>
            {displayedPlan.length >= workoutPlanLimit && (
              <p>The workout plan is full.</p>
            )}
            {gallery.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                No more exercises available to add at this gym.
              </p>
            ) : (
              <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {gallery.map((exercise) =>
                  exerciseCard(exercise, { canAdd: true }),
                )}
              </ul>
            )}
          </details>
        </section>
      </div>
    </>
  );
}
