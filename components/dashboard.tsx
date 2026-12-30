"use client";

import {
  Activity,
  ChevronDown,
  Clock3,
  Dumbbell,
  ListOrdered,
  Settings2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, read } from "@/lib/api/client";
import { type DashboardData, dashboard } from "@/lib/api/client-schemas";
import { type Performance, set, suggestedSet } from "@/lib/workouts/schemas";
import { GymSetup } from "./gym-setup";
import { SetEditor } from "./set-editor";
import { buttonVariants } from "./ui/button";

const load = () => read(api.frontend.dashboard.$get(), dashboard);
function localDay() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function Dashboard() {
  const [data, setData] = useState<DashboardData>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [selected, select] = useState("");
  const attempt = useRef<{ key: string; id: string } | null>(null);
  useEffect(() => {
    let active = true;
    void load().then(
      (result) => {
        if (active) setData(result);
      },
      (cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load your workout",
          );
      },
    );
    return () => {
      active = false;
    };
  }, []);
  async function refresh() {
    setData(await load());
  }

  const queued = data?.queue[0];
  const exercise = selected
    ? data?.setup.exercises.find((item) => item.id === selected)
    : queued?.exercise;
  const machine = data?.setup.machineTypes.find(
    (item) => item.id === exercise?.machineTypeId,
  );
  const previous = data?.history.find(
    (item) => item.exerciseId === exercise?.id,
  )?.performance;
  const baseline =
    selected && machine
      ? suggestedSet(machine.settings, previous)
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
      await refresh();
      attempt.current = null;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not record set");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="shell dashboard">
      <div className="dashboard-heading">
        <div>
          <span className="eyebrow">
            <Activity size={16} /> Training log
          </span>
          <h1>Your workout</h1>
        </div>
        <a
          className={buttonVariants({ variant: "outline", size: "touch" })}
          href="#setup"
        >
          <Settings2 size={16} /> Gym setup
        </a>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p role="status">Loading workout…</p>}
      {data && (
        <>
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
                </>
              )}
              <p role="status">{notice}</p>
              {data.setup.exercises.length > 0 && (
                <label className="mt-3">
                  Choose an exercise
                  <select
                    value={selected}
                    disabled={pending}
                    onChange={(event) => select(event.target.value)}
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
                          onClick={() => select(item.exercise.id)}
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
              <section className="panel">
                <h2 className="icon-heading">
                  <Clock3 size={19} /> Recent sets
                </h2>
                {data.history.length ? (
                  <ul className="history-list">
                    {data.history.slice(0, 10).map((item) => (
                      <li key={item.id}>
                        <span>
                          {data.setup.exercises.find(
                            (exercise) => exercise.id === item.exerciseId,
                          )?.name ?? "Exercise"}
                        </span>
                        <small>
                          {item.performance.kind === "strength"
                            ? `${item.performance.weight} × ${item.performance.reps}`
                            : item.performance.kind === "cardio"
                              ? `${item.performance.seconds}s · ${item.performance.meters}m`
                              : `${item.performance.seconds}s`}
                        </small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Your completed sets will appear here.</p>
                )}
              </section>
            </aside>
          </div>
          <details id="setup" className="panel setup" open>
            <summary>
              <Settings2 size={20} /> Gym setup <ChevronDown size={18} />
            </summary>
            <GymSetup data={data.setup} refresh={refresh} />
          </details>
        </>
      )}
    </main>
  );
}
