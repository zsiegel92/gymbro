"use client";

import { Pencil, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { api, read } from "@/lib/api/client";
import type { Exercise } from "@/lib/gym/schemas";
import {
  set,
  setKey,
  setUpdate,
  type Visit,
  visit,
  visitUpdate,
  type WorkoutSet,
} from "@/lib/workouts/schemas";
import { Button } from "./ui/button";
import { ConfirmAction } from "./ui/confirm-action";
import { EditDisclosure } from "./ui/edit-disclosure";

const rest = api.v1.workouts;

function SetRow({ row, name }: { row: WorkoutSet; name: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = row.performance;
  const param = { id: row.id, sessionId: row.sessionId };
  const metrics =
    current.kind === "strength"
      ? `${current.weight} lb × ${current.reps}`
      : current.kind === "cardio"
        ? `${current.seconds}s · ${current.meters}m`
        : `${current.seconds}s`;

  return (
    <li className="grid gap-2 border-t py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong>{name}</strong> · {metrics}
        </span>
        <Button
          type="button"
          size="touch"
          variant="outline"
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
          disabled={busy}
        >
          {editing ? (
            <>
              <X aria-hidden="true" /> Cancel edit
            </>
          ) : (
            <>
              <Pencil aria-hidden="true" /> Edit set
            </>
          )}
        </Button>
      </div>
      {editing && (
        <form
          className="grid gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const number = (key: string) => Number(data.get(key));
            const performance =
              current.kind === "strength"
                ? {
                    kind: current.kind,
                    weight: number("weight"),
                    reps: number("reps"),
                  }
                : {
                    kind: current.kind,
                    seconds: number("seconds"),
                    meters: number("meters"),
                  };
            setBusy(true);
            setError("");
            try {
              const json = setUpdate.parse({ ...param, performance });
              await read(rest.sets.$patch({ json }), set);
              setEditing(false);
              router.refresh();
            } catch (cause) {
              setError(
                cause instanceof Error
                  ? cause.message
                  : "Could not save the set.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {current.kind === "strength" ? (
            <div className="flex flex-wrap gap-3">
              <label>
                Weight
                <input
                  name="weight"
                  type="number"
                  min={0}
                  max={10000}
                  step="0.01"
                  defaultValue={current.weight}
                  required
                />
              </label>
              <label>
                Reps
                <input
                  name="reps"
                  type="number"
                  min={0}
                  max={500}
                  defaultValue={current.reps}
                  required
                />
              </label>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              <label>
                Seconds
                <input
                  name="seconds"
                  type="number"
                  min={1}
                  max={86400}
                  defaultValue={current.seconds}
                  required
                />
              </label>
              {current.kind === "cardio" && (
                <label>
                  Meters
                  <input
                    name="meters"
                    type="number"
                    min={0}
                    max={1000000}
                    defaultValue={current.meters}
                    required
                  />
                </label>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="touch" disabled={busy}>
              Save set
            </Button>
            <ConfirmAction
              label="Delete set"
              title={`Delete ${name} set?`}
              disabled={busy}
              action={async () => {
                await read(
                  rest.sessions[":sessionId"].sets[":id"].$delete({ param }),
                  setKey,
                );
                router.refresh();
              }}
            >
              The recorded set of {metrics} will be permanently deleted.
            </ConfirmAction>
          </div>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </li>
  );
}

export function ManageWorkout({
  session,
  sets,
  exercises,
  children,
}: {
  session: Visit;
  sets: WorkoutSet[];
  exercises: Exercise[];
  children?: ReactNode;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const param = { sessionId: session.id };
  async function update(changes: {
    day?: FormDataEntryValue | null;
    finished?: boolean;
  }) {
    setBusy(true);
    setError("");
    try {
      const json = visitUpdate.parse({ ...param, ...changes });
      await read(rest.sessions.$patch({ json }), visit);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not update the workout.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      aria-label="Workout controls"
      className="mb-4 flex flex-wrap items-start gap-2"
    >
      {children}
      <EditDisclosure label="Manage workout" className="open:w-full">
        <div className="panel">
          <form
            key={session.day}
            className="my-3 flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void update({
                day: new FormData(event.currentTarget).get("day"),
              });
            }}
          >
            <label>
              Workout date
              <input
                name="day"
                type="date"
                defaultValue={session.day}
                required
              />
            </label>
            <Button type="submit" size="touch" disabled={busy}>
              Save date
            </Button>
          </form>
          <div className="flex flex-wrap gap-2">
            {session.finished && (
              <Button
                type="button"
                size="touch"
                variant="outline"
                disabled={busy}
                onClick={() => void update({ finished: false })}
              >
                Reopen workout
              </Button>
            )}
            <ConfirmAction
              label="Delete workout"
              title={`Delete workout from ${session.day}?`}
              disabled={busy}
              action={async () => {
                await read(
                  rest.sessions[":sessionId"].$delete({ param }),
                  visit,
                );
                router.replace("/workouts");
                router.refresh();
              }}
            >
              The workout, its plan, and all {sets.length} logged sets will be
              permanently deleted.
            </ConfirmAction>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
      </EditDisclosure>
      {sets.length > 0 && (
        <EditDisclosure
          label={`Manage logged sets (${sets.length})`}
          className="open:w-full"
        >
          <ul className="panel">
            {sets.map((row) => (
              <SetRow
                key={row.id}
                row={row}
                name={
                  exercises.find((item) => item.id === row.exerciseId)?.name ??
                  "Exercise"
                }
              />
            ))}
          </ul>
        </EditDisclosure>
      )}
    </section>
  );
}
