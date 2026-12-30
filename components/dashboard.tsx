"use client";

import { Dumbbell, ListOrdered } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import { useRef, useState, useTransition } from "react";
import { api, read } from "@/lib/api/client";
import type { DashboardData } from "@/lib/api/client-schemas";
import { type Performance, set, suggestedSet } from "@/lib/workouts/schemas";
import { SetEditor } from "./set-editor";

function localDay() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function Dashboard({data, equipmentPath}: {data: DashboardData; equipmentPath: string}) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setPending] = useState(false);
  const pending = saving || refreshing;
  const [requested, select] = useQueryState("exercise", parseAsString.withDefault("").withOptions({history:"push"}));
  const selected = data.setup.exercises.some(item=>item.id === requested) ? requested : "";
  const attempt = useRef<{ key: string; id: string } | null>(null);
  const queued = data.queue[0];
  const exercise = selected
    ? data.setup.exercises.find((item) => item.id === selected)
    : queued?.exercise;
  const machine = data.setup.machineTypes.find(
    (item) => item.id === exercise?.machineTypeId,
  );
  const previous = data.history.find(
    (item) => item.exerciseId === exercise?.id,
  )?.performance;
  const baseline =
    selected && machine
      ? data.queue.find(item=>item.exercise.id===selected)?.baseline ?? suggestedSet(machine.settings, previous)
      : queued?.baseline;

  async function log(exerciseId: string, performance: Performance) {
    setPending(true);
    setError("");
    setNotice("");
    try {
      const day = localDay();
      const key = JSON.stringify({ exerciseId, performance, day });
      const id =
        attempt.current?.key === key ? attempt.current.id : crypto.randomUUID();
      attempt.current = { key, id };
      await read(
        api.v1.workouts.sets.$post({
          json: { id, exerciseId, performance, day },
        }),
        set,
      );
      setNotice("Set recorded");
      startTransition(() => router.refresh());
      attempt.current = null;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not record set");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
          <div className="workout-grid">
            <section className="panel workout">
              <div className="section-kicker">
                <Dumbbell size={18} /> {selected ? "Manual set" : "Up next"}
              </div>
              {exercise && machine && baseline ? (
                <>
                  <h2>{exercise.name}</h2>
                  <p>{machine.name}</p>
                  <SetEditor
                    key={`${exercise.id}:${JSON.stringify(baseline)}:${data.history[0]?.id ?? ""}`}
                    settings={machine.settings}
                    baseline={baseline}
                    progress={
                      data.queue.find(
                        (item) => item.exercise.id === exercise.id,
                      )?.progress ?? 0
                    }
                    pending={pending}
                    onDone={(performance) => {
                      void log(exercise.id, performance);
                    }}
                  />
                </>
              ) : (
                <>
                  <h2>
                    {data.setup.exercises.length
                      ? "Queue complete"
                      : "Add your first exercise"}
                  </h2>
                  <p>
                    {data.setup.exercises.length
                      ? "You can still choose an exercise to record another set."
                      : "Set up equipment and add exercises to fill your queue."}
                  </p>
                  {!data.setup.exercises.length && <Link className="text-button" href={equipmentPath}>Set up equipment</Link>}
                </>
              )}
              <p role="status">{notice}</p>
              {data.setup.exercises.length > 0 && (
                <label className="mt-3">
                  Choose an exercise
                  <select
                    value={selected}
                    disabled={pending}
                    onChange={(event) => void select(event.target.value)}
                  >
                    <option value="">Follow the queue</option>
                    {data.setup.exercises.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </section>
            <aside className="grid gap-3.5">
              <section className="panel">
                <h2 className="icon-heading">
                  <ListOrdered size={19} /> Queue
                </h2>
                {data.queue.length ? (
                  <ol className="queue-list">
                    {data.queue.slice(0, 8).map((item, index) => (
                      <li key={item.exercise.id}>
                        <span>{String(index + 1).padStart(2, "0")}</span>
                        <button
                          type="button"
                          className="text-button"
                          disabled={pending} onClick={() => void select(item.exercise.id)}
                        >
                          {item.exercise.name}
                        </button>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>No recovered exercises in rotation.</p>
                )}
              </section>
            </aside>
          </div>
    </>
  );
}
