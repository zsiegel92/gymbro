"use client";
import { Edit3 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useRef, useState, useTransition } from "react";
import { finish } from "@/lib/actions";
import { api, read } from "@/lib/api/client";
import type { DashboardData } from "@/lib/api/client-schemas";
import { type Performance, set, suggestedSet } from "@/lib/workouts/schemas";
import { Collection, equipmentCard, movement } from "./collection";

import { SetEditor } from "./set-editor";
import { Button } from "./ui/button";
import { WorkoutPlanEditor } from "./workout-plan-editor";
export function Dashboard({
  data,
  sessionId,
  hasPlan,
  equipmentPath,
}: {
  data: DashboardData;
  sessionId: string;
  hasPlan: boolean;
  equipmentPath: string;
}) {
  const { setup, queue, history } = data;
  const [zone, setZone] = useState("UTC");
  useEffect(
    () => setZone(Intl.DateTimeFormat().resolvedOptions().timeZone),
    [],
  );
  const router = useRouter();
  const [refreshing, transition] = useTransition();
  const [saving, save] = useState(false);
  const [saved, remember] = useState<{ id: string; exerciseId: string } | null>(
    null,
  );
  const [notice, announce] = useState("");
  const [error, fail] = useState("");
  const [selected, choose] = useQueryState(
    "exercise",
    parseAsString.withDefault(""),
  );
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
  const item = selectedExercise ?? next?.exercise;
  const itemKey = item?.id ?? "";
  const type = setup.machineTypes.find((t) => t.id === item?.machineTypeId);
  const machines = setup.machines.filter((m) => m.machineTypeId === type?.id);
  const machine = machines.find((m) => m.id === placement) ?? machines[0];
  const sets = history.filter((s) => s.exerciseId === item?.id);
  const completed = sets.filter((s) => s.sessionId === sessionId).length;
  const current = queue.find((q) => q.exercise.id === item?.id);
  const planned = current?.planned;
  const targetSets = planned?.targetSets ?? item?.setsPerSession ?? 3;
  const baseline =
    type &&
    suggestedSet(type.settings, sets[0]?.performance, item?.numberPerSet);
  useEffect(() => {
    if (selected && selectedExercise) {
      joystick.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [selected, selectedExercise]);
  const queued = new Map(queue.map((q) => [q.exercise.id, q]));
  const cards = [
    ...queue.map((q) => q.exercise),
    ...setup.exercises.filter((e) => !queued.has(e.id)),
  ].map((e) => {
    const q = queued.get(e.id);
    const exerciseSets = history.filter(
      (row) => row.exerciseId === e.id && row.sessionId === sessionId,
    );
    const goal = q?.planned?.targetSets ?? e.setsPerSession ?? 3;
    const card = movement(setup, e);
    const status = !q
      ? hasPlan
        ? "Outside plan"
        : "Outside rotation"
      : q.completed >= goal
        ? "Complete"
        : q.readyAt
          ? "Ready " +
            new Date(q.readyAt).toLocaleString("en-US", {
              timeZone: zone,
              timeZoneName: "short",
              weekday: "short",
              hour: "numeric",
              minute: "2-digit",
            })
          : q.completed
            ? `${q.completed}/${goal} sets`
            : q.planned
              ? `${goal} planned sets`
              : "Ready";
    return {
      ...card,
      status: `${q?.completed ?? 0}/${goal} sets · ${
        exerciseSets
          .slice(0, 3)
          .map((row) =>
            row.performance.kind === "strength"
              ? `${row.performance.weight}×${row.performance.reps}`
              : `${row.performance.seconds}s`,
          )
          .join(" · ") || status
      }`,
      muted: !!q?.readyAt || !q,
    };
  });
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
        <div className="flex items-center justify-between gap-2">
          <strong>{selected ? "Your pick" : "Up next"}</strong>
          {selected && (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => void choose(null)}
            >
              Follow queue
            </Button>
          )}
          {selected && queue.some((q) => q.exercise.id === selected) && (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                const index = queue.findIndex(
                  (q) => q.exercise.id === selected,
                );
                const nextItem =
                  queue.slice(index + 1).find((q) => !q.readyAt) ??
                  queue.find((q) => q.exercise.id !== selected && !q.readyAt);
                void choose(nextItem?.exercise.id ?? "");
              }}
            >
              Next exercise
            </Button>
          )}
        </div>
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
              {completed +
                Number(
                  saving ||
                    (saved?.exerciseId === item.id &&
                      !history.some((s) => s.id === saved.id)),
                )}{" "}
              / {targetSets} sets this workout
            </strong>
            {completed >= targetSets && (
              <p role="status">
                Set target reached. You can keep logging sets or choose the next
                exercise.
              </p>
            )}
            {planned?.targetWeight != null && (
              <p>Target weight · {planned.targetWeight}</p>
            )}
            {planned?.notes && <p>{planned.notes}</p>}
            <SetEditor
              key={itemKey}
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
            <h2>{cards.length ? "Queue complete" : "No exercises here yet"}</h2>
            {cards.length ? (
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
      <aside className="panel min-w-0">
        <div className="flex justify-end">
          <Button
            variant={editing ? "default" : "outline"}
            size="touch"
            onClick={() => setEditing(!editing)}
          >
            <Edit3 aria-hidden="true" />
            {editing ? "Done editing" : "Edit workout"}
          </Button>
        </div>
        {editing && (
          <div className="mt-3 grid gap-3">
            <WorkoutPlanEditor
              sessionId={sessionId}
              plan={queue.flatMap((q) => (q.planned ? [q.planned] : []))}
              exercises={setup.exercises}
              available={setup.exercises.filter((exercise) =>
                setup.machines.some(
                  (machine) => machine.machineTypeId === exercise.machineTypeId,
                ),
              )}
            />
            <Link className="text-button" href="/muscle-groups">
              Muscle priorities →
            </Link>
            <Link className="text-button" href={equipmentPath}>
              Manage gym equipment →
            </Link>
          </div>
        )}
        <div className="my-3 flex flex-wrap gap-2">
          {setup.priorities
            .filter((p) => p.priority > 0)
            .sort((a, b) => b.priority - a.priority)
            .map((p) => (
              <span
                className="rounded-full bg-muted px-3 py-1 text-sm"
                key={p.muscleId}
              >
                {setup.muscles.find((m) => m.id === p.muscleId)?.name} ·{" "}
                {p.priority}
              </span>
            ))}
        </div>
        <details className="mt-4">
          <summary className="cursor-pointer font-semibold">
            Exercise gallery · {cards.length}
          </summary>
          <Collection
            title={hasPlan ? "Workout plan" : "Rotation"}
            items={
              hasPlan ? cards.filter((card) => queued.has(card.id)) : cards
            }
            action={(card, close) => (
              <Button
                disabled={pending}
                size="touch"
                variant={item?.id === card.id ? "default" : "outline"}
                onClick={() => {
                  void choose(card.id);
                  close();
                }}
              >
                {item?.id === card.id ? "Current" : "Choose"}
              </Button>
            )}
            onSelect={(card) => {
              void choose(card.id);
            }}
          />
        </details>
      </aside>
    </div>
  );
}
