"use client";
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
  const attempt = useRef<{ key: string; id: string } | null>(null);
  const lock = useRef(false);
  const pending = saving || refreshing;
  const next = queue.find(
    (q) =>
      !q.readyAt &&
      q.completed < (q.planned?.targetSets ?? q.exercise.setsPerSession ?? 3),
  );
  const item = setup.exercises.find((e) => e.id === selected) ?? next?.exercise;
  const type = setup.machineTypes.find((t) => t.id === item?.machineTypeId);
  const machines = setup.machines.filter((m) => m.machineTypeId === type?.id);
  const machine = machines.find((m) => m.id === placement) ?? machines[0];
  const sets = history.filter((s) => s.exerciseId === item?.id);
  const completed = sets.filter((s) => s.sessionId === sessionId).length;
  const current = queue.find((q) => q.exercise.id === item?.id);
  const planned = current?.planned;
  const targetSets = planned?.targetSets ?? item?.setsPerSession ?? 3;
  const baseline =
    current?.baseline ??
    (type &&
      suggestedSet(type.settings, sets[0]?.performance, item?.numberPerSet));
  const queued = new Map(queue.map((q) => [q.exercise.id, q]));
  const cards = [
    ...queue.map((q) => q.exercise),
    ...setup.exercises.filter((e) => !queued.has(e.id)),
  ].map((e) => {
    const q = queued.get(e.id);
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
      status,
      muted: !!q?.readyAt || !q || q.completed >= goal,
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
        `${item.name} · ${completed + 1} ${completed ? "sets" : "set"} saved`,
      );
      if (completed + 1 >= targetSets) void choose(null);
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
      <section className="panel workout">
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
        </div>
        {item && type && baseline ? (
          <>
            <Collection
              title={item.name}
              items={[movement(setup, item)]}
              hero
            />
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
            {planned?.targetWeight != null && (
              <p>Target weight · {planned.targetWeight}</p>
            )}
            {planned?.notes && <p>{planned.notes}</p>}
            <SetEditor
              key={`${item.id}:${completed}:${planned?.targetWeight ?? ""}`}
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
        <Link className="text-button" href="/muscle-groups">
          Muscle priorities →
        </Link>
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
        <Collection
          title={hasPlan ? "Workout plan" : "Rotation"}
          items={cards}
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
        />
      </aside>
    </div>
  );
}
