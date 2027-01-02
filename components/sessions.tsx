"use client";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { duplicate, start } from "@/lib/actions";
import type { Setup } from "@/lib/gym/schemas";
import { workoutDetailPath } from "@/lib/workouts/links";
import { metrics as formatMetrics } from "@/lib/workouts/metrics";
import type {
  PlannedExercise,
  VisitSummary,
  WorkoutListExercise,
  WorkoutSet,
} from "@/lib/workouts/schemas";
import { type Card, Collection, equipmentCard, movement } from "./collection";
import {
  ExerciseChipGallery,
  PlannedChipLegend,
  WorkoutCardLink,
} from "./exercise-chip-gallery";
import { SetProgress } from "./set-progress";
import { Button, buttonVariants } from "./ui/button";
import { WorkoutListCard } from "./workout-list-card";

function groupSets(
  sets: WorkoutSet[],
  key: (row: WorkoutSet) => string | null | undefined,
) {
  const groups = new Map<string, WorkoutSet[]>();
  for (const row of sets) {
    const id = key(row);
    if (!id) continue;
    const rows = groups.get(id) ?? [];
    rows.push(row);
    groups.set(id, rows);
  }
  return groups;
}
function localDay() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
function metrics({ performance: p }: WorkoutSet) {
  return formatMetrics(p);
}
export function Sessions({
  data,
  sessions,
  history,
  home,
  startGym,
  selected,
  plan,
  repeated,
}: {
  data: Setup;
  sessions: VisitSummary[];
  history: WorkoutSet[];
  home: boolean;
  startGym?: string | undefined;
  selected?: string | undefined;
  plan: PlannedExercise[];
  repeated: WorkoutListExercise[];
}) {
  const [point, showPoint] = useState<WorkoutSet | null>(null);
  const router = useRouter();
  const [starting, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [byMachine, toggle] = useState(false);
  const visits = groupSets(history, (s) => s.sessionId);
  const gyms = startGym
    ? data.gyms.filter((gym) => gym.id === startGym)
    : data.gyms;
  const active = sessions.filter(
    (s) => !s.finished && (!startGym || s.gymId === startGym),
  );
  const shown = selected
    ? sessions.filter((s) => s.id === selected)
    : home
      ? sessions.filter((s) => s.finished)
      : sessions;
  const sets = selected
    ? history.filter((s) => s.sessionId === selected)
    : history;
  const plannedExerciseSets = plan.length
    ? groupSets(sets, (row) => row.exerciseId)
    : undefined;
  const cards: Card[] = byMachine
    ? data.machines.flatMap((m) => {
        const type = data.machineTypes.find((t) => t.id === m.machineTypeId);
        return type
          ? [
              {
                ...equipmentCard(data, type),
                id: m.id,
                href: workoutDetailPath(`/machines/${m.id}`, selected),
                name: m.name,
                detail: data.gyms.find((g) => g.id === m.gymId)?.name ?? "",
              },
            ]
          : [];
      })
    : data.exercises.map((e) => ({
        ...movement(data, e),
        href: workoutDetailPath(`/exercises/${e.id}`, selected),
      }));
  const groups = groupSets(sets, (s) =>
    byMachine ? s.machineId : s.exerciseId,
  );
  if (byMachine) {
    const known = new Set(cards.map((c) => c.id));
    for (const [id, rows] of groups) {
      if (known.has(id)) continue;
      const exercise = data.exercises.find((e) => e.id === rows[0]?.exerciseId);
      cards.push({
        id,
        name: "Removed machine",
        detail: exercise?.name ?? "",
        pictures: exercise ? movement(data, exercise).pictures : [],
      });
    }
  }
  const days = new Map(sessions.map((s) => [s.id, s.day]));
  const workoutExercises = new Map<string, WorkoutListExercise[]>();
  for (const entry of repeated) {
    const entries = workoutExercises.get(entry.sessionId) ?? [];
    entries.push(entry);
    workoutExercises.set(entry.sessionId, entries);
  }
  return (
    <div className="grid gap-5">
      {home && (
        <section className="panel grid gap-3">
          <h2>Start a new workout</h2>
          {gyms.length === 0 ? (
            <div>
              <Link className={buttonVariants({ size: "touch" })} href="/gyms">
                <Plus aria-hidden="true" /> Add a gym to start a workout
              </Link>
            </div>
          ) : (
            <ul className="divide-y">
              {gyms.map((gym) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                  key={gym.id}
                >
                  <Link className="font-semibold" href={`/gym/${gym.id}`}>
                    {gym.name}
                  </Link>
                  <Button
                    type="button"
                    size="touch"
                    aria-label={`New workout at ${gym.name}`}
                    disabled={starting}
                    onClick={() => {
                      setError("");
                      startTransition(async () => {
                        try {
                          const visit = await start({
                            day: localDay(),
                            gymId: gym.id,
                          });
                          startTransition(() =>
                            router.push(`/workout/${visit.id}`),
                          );
                        } catch {
                          setError("Could not start workout. Try again.");
                        }
                      });
                    }}
                  >
                    <Plus aria-hidden="true" /> New workout
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {error && <p role="alert">{error}</p>}
        </section>
      )}
      {home && active.length > 0 && (
        <section className="panel grid gap-3">
          <h2>In progress</h2>
          {active.map((s) => {
            const rows = visits.get(s.id) ?? [];
            const last = data.exercises.find(
              (e) => e.id === rows[0]?.exerciseId,
            );
            return (
              <WorkoutCardLink
                href={`/workout/${s.id}`}
                key={s.id}
                className="grid min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 rounded-xl border p-3 transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
              >
                <div className="col-span-2 min-w-0 wrap-anywhere sm:col-span-1">
                  <strong>
                    {data.gyms.find((g) => g.id === s.gymId)?.name}
                  </strong>
                  <p className="text-sm text-muted-foreground">
                    {s.day} · {rows.length} sets · {s.queuedExercises} queued
                    exercises
                    {last && ` · Last: ${last.name}`}
                  </p>
                </div>
                <div className="col-span-2 min-w-0 sm:row-start-2">
                  <ExerciseChipGallery
                    exercises={workoutExercises.get(s.id) ?? []}
                  />
                  <PlannedChipLegend
                    exercises={workoutExercises.get(s.id) ?? []}
                    className="block text-xs text-muted-foreground"
                  />
                </div>
                <span className="col-span-2 rounded-lg bg-primary px-4 py-3 text-center font-semibold whitespace-nowrap text-primary-foreground sm:col-span-1 sm:col-start-2 sm:row-start-1">
                  Resume workout →
                </span>
              </WorkoutCardLink>
            );
          })}
        </section>
      )}
      <section className="panel">
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h2>
            {selected
              ? "Session summary"
              : home
                ? "Completed workouts"
                : "All workouts"}
          </h2>
          {(home || selected) && (
            <Link href="/workouts" className="text-button">
              All workouts
            </Link>
          )}
        </div>
        {!shown.length && <p>No completed workouts yet.</p>}
        <div
          className={
            home
              ? "mt-3 grid min-w-0 gap-3"
              : "mt-3 grid max-h-[36rem] min-w-0 gap-3 overflow-x-hidden overflow-y-auto p-1"
          }
        >
          {shown.slice(0, home ? 3 : undefined).map((s) => {
            const gymName =
              data.gyms.find((g) => g.id === s.gymId)?.name ?? "Workout";
            const entries = workoutExercises.get(s.id) ?? [];
            const canDuplicate =
              home &&
              s.finished &&
              entries.length > 0 &&
              data.gyms.some((g) => g.id === s.gymId);
            return (
              <WorkoutListCard
                key={s.id}
                id={s.id}
                day={s.day}
                gymName={gymName}
                finished={s.finished}
                totalSets={visits.get(s.id)?.length ?? 0}
                exercises={entries}
                canDuplicate={canDuplicate}
                starting={starting}
                onDuplicate={() => {
                  setError("");
                  startTransition(async () => {
                    try {
                      const visit = await duplicate({
                        sessionId: s.id,
                        day: localDay(),
                      });
                      startTransition(() =>
                        router.push(`/workout/${visit.id}`),
                      );
                    } catch {
                      setError("Could not duplicate workout. Try again.");
                    }
                  });
                }}
              />
            );
          })}
        </div>
      </section>
      {plan.length > 0 && (
        <section className="panel">
          <h2>Workout plan</h2>
          <ol className="list-decimal space-y-2 pl-5">
            {plan.map(({ exerciseId, targetSets, targetWeight, notes }) => {
              const exercise = data.exercises.find((e) => e.id === exerciseId);
              const goal = targetSets ?? exercise?.setsPerSession ?? 3;
              return (
                <li key={exerciseId}>
                  <div className="grid gap-1">
                    <span>
                      {exercise?.name}
                      {targetWeight != null &&
                        ` · Target weight ${targetWeight}`}
                      {notes && ` · ${notes}`}
                    </span>
                    <SetProgress
                      completed={
                        plannedExerciseSets?.get(exerciseId)?.length ?? 0
                      }
                      target={goal}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      {!home && (
        <section className="panel">
          <div className="mb-3 flex gap-2">
            {["Exercise", "Machine"].map((name, i) => (
              <Button
                key={name}
                variant={Boolean(i) === byMachine ? "default" : "outline"}
                onClick={() => toggle(Boolean(i))}
              >
                {name}
              </Button>
            ))}
          </div>
          {byMachine && <p>Only sets with a recorded machine appear here.</p>}
          <Collection
            title={`${byMachine ? sets.filter((s) => s.machineId).length : sets.length} sets · ${byMachine ? "Machines" : "Exercises"}`}
            items={cards.filter((c) => groups.has(c.id))}
          >
            {(card) => {
              const entries = groups.get(card.id) ?? [];
              const max = Math.max(
                1,
                ...entries.map((s) =>
                  s.performance.kind === "strength"
                    ? s.performance.weight
                    : s.performance.seconds,
                ),
              );
              return (
                <div className="w-full min-w-0">
                  <div className="flex items-end gap-2 overflow-auto rounded-xl bg-muted p-3">
                    {Array.from(groupSets(entries, (s) => s.sessionId))
                      .reverse()
                      .map(([id, rows]) => (
                        <div key={id} className="min-w-24 shrink-0">
                          <div className="flex h-20 items-end justify-center gap-1">
                            {rows.toReversed().map((row) => {
                              const p = row.performance;
                              const size =
                                p.kind === "strength"
                                  ? Math.min(19, 6 + p.reps)
                                  : 10;
                              return (
                                <button
                                  type="button"
                                  aria-label={metrics(row)}
                                  onClick={() => showPoint(row)}
                                  onFocus={() => showPoint(row)}
                                  key={row.id}
                                  title={metrics(row)}
                                  className="shrink-0 rounded-full bg-primary"
                                  style={{
                                    width: size,
                                    height: size,
                                    marginBottom:
                                      (55 *
                                        (p.kind === "strength"
                                          ? p.weight
                                          : p.seconds)) /
                                      max,
                                  }}
                                />
                              );
                            })}
                          </div>
                          <small>
                            {days.get(id)?.slice(5)} · {rows.length} sets
                          </small>
                        </div>
                      ))}
                  </div>
                  <p
                    className="mt-2 text-xs text-muted-foreground"
                    aria-live="polite"
                  >
                    {point && entries.includes(point)
                      ? `${days.get(point.sessionId)} · ${metrics(point)}`
                      : entries[0]?.performance.kind === "strength"
                        ? "Height shows weight · Larger dots mean more reps"
                        : "Height shows duration"}{" "}
                  </p>
                  <details>
                    <summary className="cursor-pointer py-2 text-sm">
                      Latest · {entries[0] && metrics(entries[0])} · Set details
                    </summary>
                    {Array.from(groupSets(entries, (s) => s.sessionId)).map(
                      ([id, rows]) => (
                        <p key={id} className="py-1 text-sm">
                          {days.get(id)} · {rows.length} sets ·{" "}
                          {rows.toReversed().map(metrics).join(", ")}
                        </p>
                      ),
                    )}
                  </details>
                </div>
              );
            }}
          </Collection>
        </section>
      )}
    </div>
  );
}
