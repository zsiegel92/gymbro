"use client";

import { KeyRound, Pencil, RotateCcw } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryState } from "nuqs";
import {
  type FormEvent,
  startTransition,
  useOptimistic,
  useState,
} from "react";
import { z } from "zod";
import { saveExercise, saveType } from "@/lib/actions";
import { api, read } from "@/lib/api/client";
import { tokenResult } from "@/lib/api/client-schemas";
import {
  defaultRepeatHours,
  type Exercise,
  exercise,
  exerciseInput,
  gym,
  gymInput,
  machineType,
  machineTypeInput,
  priority,
  recordId,
  type Setup,
} from "@/lib/gym/schemas";
import {
  type Card,
  Collection,
  equipmentCard,
  movement,
  TypePicker,
} from "./collection";
import { Photos } from "./photos";
import { Button } from "./ui/button";
import { ConfirmAction } from "./ui/confirm-action";

const ok = z.object({ ok: z.literal(true) });
const rest = api.v1.gym;
const field = (data: FormData, name: string) => String(data.get(name) ?? "");

function Targets({ item }: { item?: Exercise }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <label>
        Repeat after (hours){" "}
        <span className="text-xs">48 = one full day off</span>
        <input
          type="number"
          name="hours"
          required
          min={0}
          max={8760}
          defaultValue={item?.minIntervalForRepeat ?? defaultRepeatHours}
        />
      </label>
      <label>
        Starting reps
        <input
          type="number"
          name="reps"
          required
          min={1}
          max={500}
          defaultValue={item?.numberPerSet ?? 7}
        />
      </label>
      <label>
        Sets per visit
        <input
          type="number"
          name="sets"
          required
          min={1}
          max={100}
          defaultValue={item?.setsPerSession ?? 3}
        />
      </label>
      <label>
        Sets to level up
        <input
          type="number"
          name="target"
          min={1}
          max={10000}
          defaultValue={item?.targetSetsBeforeLevelUp ?? ""}
          placeholder="Auto · 3 × sets"
        />
      </label>
    </div>
  );
}
function exerciseValues(input: FormData) {
  return exerciseInput.parse({
    name: field(input, "name"),
    machineTypeId: field(input, "machineTypeId"),
    muscleIds: input.getAll("muscle"),
    inRotation: input.has("rotation"),
    minIntervalForRepeat: Number(input.get("hours")),
    numberPerSet: Number(input.get("reps")),
    setsPerSession: Number(input.get("sets")),
    targetSetsBeforeLevelUp: Number(input.get("target")) || null,
  });
}
function Groups({ data, item }: { data: Setup; item?: Exercise }) {
  return (
    <fieldset>
      <legend>Muscle groups</legend>
      <div className="checks">
        {data.muscles.map((m) => (
          <label className="checkbox" key={m.id}>
            <input
              type="checkbox"
              name="muscle"
              value={m.id}
              defaultChecked={item?.muscleIds.includes(m.id)}
            />
            <Image src={m.image} alt="" width={32} height={32} />
            {m.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
export function GymSetup({
  data,
  page,
  catalog,
  itemId,
}: {
  data: Setup;
  page: "gyms" | "equipment" | "exercises" | "settings" | "muscle-groups";

  itemId?: string;
  catalog: Setup["machineTypes"];
}) {
  const router = useRouter();
  const [priorities, optimisticPriority] = useOptimistic(
    data.priorities,
    (rows, update: Setup["priorities"][number]) => [
      ...rows.filter((r) => r.muscleId !== update.muscleId),
      update,
    ],
  );
  const [editing, edit] = useQueryState("edit");
  function pencil(item: Card, close: () => void) {
    return (
      <Button
        type="button"
        size="touch"
        variant="ghost"
        aria-label={`Edit ${item.name}`}
        onClick={() => {
          close();
          void edit(item.id).then(() =>
            requestAnimationFrame(() =>
              document
                .getElementById(`card-${item.id}`)
                ?.scrollIntoView({ block: "start" }),
            ),
          );
        }}
      >
        <Pencil aria-hidden="true" /> Edit
      </Button>
    );
  }
  const controls = () => (
    <div className="flex gap-2">
      <Button type="submit" size="touch" disabled={busy}>
        Save
      </Button>
      <Button
        type="button"
        size="touch"
        variant="outline"
        onClick={() => void edit(null)}
      >
        Cancel
      </Button>
    </div>
  );
  const [kind, setKind] = useState("linear");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [notice, setNotice] = useState("");
  async function afterDelete(path: string) {
    if (itemId) router.replace(path);
    else await edit(null);
    router.refresh();
  }
  async function run(action: () => Promise<unknown>, reload = true) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      if (reload) router.refresh();
    } catch (cause) {
      setError(
        cause instanceof z.ZodError
          ? (cause.issues[0]?.message ?? "Invalid input")
          : cause instanceof Error
            ? cause.message
            : "Could not save changes",
      );
    } finally {
      setBusy(false);
    }
  }
  function submit(
    event: FormEvent<HTMLFormElement>,
    action: (data: FormData) => Promise<unknown>,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = new FormData(form);
    startTransition(async () => {
      await run(async () => {
        await action(input);
        form.reset();
      });
    });
  }

  return (
    <div className="setup-content">
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="setup-grid">
        {page === "gyms" && (
          <section>
            {" "}
            <ul>
              {data.gyms.map((item) => (
                <li key={item.id}>
                  <Link
                    className="flex w-full items-center gap-3 rounded-xl border p-3"
                    href={`/gym/${item.id}`}
                  >
                    <strong className="mr-auto">{item.name}</strong>
                    <small>
                      {data.machines.filter((m) => m.gymId === item.id).length}{" "}
                      machines →
                    </small>
                  </Link>
                </li>
              ))}
            </ul>
            <form
              onSubmit={(event) =>
                submit(event, (input) =>
                  read(
                    rest.gyms.$post({
                      json: gymInput.parse({
                        name: field(input, "name"),
                      }),
                    }),
                    gym,
                  ),
                )
              }
            >
              <label>
                Gym name
                <input
                  name="name"
                  required
                  maxLength={100}
                  placeholder="Home gym"
                />
              </label>
              <Button
                type="submit"
                size="touch"
                variant="outline"
                disabled={busy}
              >
                Add gym
              </Button>
            </form>
          </section>
        )}
        {page === "equipment" && (
          <section className="col-span-full">
            {!itemId && (
              <p>
                These definitions are shared across your gyms.{" "}
                <Link href="/gyms" className="text-button">
                  Choose a gym to manage its machines →
                </Link>
              </p>
            )}
            {!itemId && (
              <details>
                <summary className="text-button">Define a machine type</summary>
                <form
                  onSubmit={(event) =>
                    submit(event, (input) =>
                      read(
                        rest["machine-types"].$post({
                          json: machineTypeInput.parse({
                            name: field(input, "name"),
                            settings:
                              kind === "linear"
                                ? {
                                    kind,
                                    min: Number(field(input, "min")),
                                    max: Number(field(input, "max")),
                                    increment: Number(
                                      field(input, "increment"),
                                    ),
                                  }
                                : kind === "custom"
                                  ? {
                                      kind,
                                      weights: field(input, "weights")
                                        .split(",")
                                        .map((part) =>
                                          part.trim()
                                            ? Number(part)
                                            : Number.NaN,
                                        ),
                                    }
                                  : { kind },
                          }),
                        }),
                        machineType,
                      ),
                    )
                  }
                >
                  <label>
                    Equipment name
                    <input
                      name="name"
                      required
                      maxLength={100}
                      placeholder="Cable stack"
                    />
                  </label>
                  <label>
                    Measurement
                    <select
                      value={kind}
                      onChange={(event) => setKind(event.target.value)}
                    >
                      <option value="linear">Even weight increments</option>
                      <option value="custom">Custom weights</option>
                      <option value="cardio">Time and distance</option>
                      <option value="timed">Time only</option>
                    </select>
                  </label>
                  {kind === "linear" && (
                    <div className="field-row">
                      <label>
                        Min
                        <input
                          type="number"
                          name="min"
                          required
                          min={0}
                          step="0.01"
                          defaultValue={5}
                        />
                      </label>
                      <label>
                        Max
                        <input
                          type="number"
                          name="max"
                          required
                          min={0}
                          step="0.01"
                          defaultValue={100}
                        />
                      </label>
                      <label>
                        Step
                        <input
                          type="number"
                          name="increment"
                          required
                          min="0.01"
                          step="0.01"
                          defaultValue={5}
                        />
                      </label>
                    </div>
                  )}
                  {kind === "custom" && (
                    <label>
                      Weights, in ascending order
                      <input name="weights" required placeholder="5, 10, 20" />
                    </label>
                  )}
                  <Button
                    type="submit"
                    size="touch"
                    variant="outline"
                    disabled={busy}
                  >
                    Create machine type
                  </Button>
                </form>
              </details>
            )}
            <Collection
              catalog
              record={!!itemId}
              title="Machine types"
              items={data.machineTypes
                .filter((t) => !itemId || t.id === itemId)
                .map((t) => equipmentCard(data, t))}
              action={pencil}
            >
              {(card) => {
                const t = data.machineTypes.find((t) => t.id === card.id);
                if (!t || editing !== t.id) return null;
                const config = t.settings;
                const used =
                  data.machines.some((m) => m.machineTypeId === t.id) ||
                  data.exercises.some((e) => e.machineTypeId === t.id);
                return (
                  <form
                    onSubmit={(event) =>
                      submit(event, async (input) => {
                        const settings =
                          config.kind === "linear"
                            ? {
                                kind: config.kind,
                                min: Number(input.get("min")),
                                max: Number(input.get("max")),
                                increment: Number(input.get("increment")),
                              }
                            : config.kind === "custom"
                              ? {
                                  kind: config.kind,
                                  weights: field(input, "weights")
                                    .split(",")
                                    .map(Number),
                                }
                              : config;
                        await saveType(
                          machineType.parse({
                            ...t,
                            name: field(input, "name"),
                            settings,
                          }),
                        );
                        await edit(null);
                      })
                    }
                  >
                    <label>
                      Name
                      <input name="name" required defaultValue={t.name} />
                    </label>
                    {config.kind === "linear" && (
                      <div className="field-row">
                        {Object.entries(config)
                          .filter(([key]) => key !== "kind")
                          .map(([key, value]) => (
                            <label key={key}>
                              {key}
                              <input
                                type="number"
                                step="0.01"
                                required
                                name={key}
                                defaultValue={value}
                              />
                            </label>
                          ))}
                      </div>
                    )}
                    {config.kind === "custom" && (
                      <label>
                        Weights
                        <input
                          name="weights"
                          defaultValue={config.weights.join(", ")}
                        />
                      </label>
                    )}
                    <Photos
                      data={data}
                      target={{ kind: "machine-type", parentId: t.id }}
                    />
                    {controls()}
                    {used ? (
                      <small>
                        Remove machines and reassign exercises using this type
                        before deleting it.
                      </small>
                    ) : (
                      <ConfirmAction
                        label="Delete machine type"
                        title={`Delete ${t.name}?`}
                        disabled={busy}
                        action={async () => {
                          await read(
                            rest["machine-types"][":id"].$delete({
                              param: { id: t.id },
                            }),
                            recordId,
                          );
                          await afterDelete("/equipment");
                        }}
                      >
                        The machine type and its photos will be permanently
                        deleted.
                      </ConfirmAction>
                    )}
                  </form>
                );
              }}
            </Collection>
          </section>
        )}
        {page === "exercises" && (
          <section className="col-span-full">
            {!itemId && (
              <details>
                <summary className="text-button">Add exercise</summary>
                <form
                  onSubmit={(event) =>
                    submit(event, (input) =>
                      read(
                        rest.exercises.$post({
                          json: exerciseValues(input),
                        }),
                        exercise,
                      ),
                    )
                  }
                >
                  <label>
                    Exercise name
                    <input name="name" required maxLength={100} />
                  </label>
                  <TypePicker data={data} types={data.machineTypes} />
                  <Groups data={data} />
                  <Targets />
                  <label className="checkbox">
                    <input type="checkbox" name="rotation" defaultChecked /> In
                    rotation
                  </label>
                  <Button
                    type="submit"
                    size="touch"
                    variant="outline"
                    disabled={busy || !data.machineTypes.length}
                  >
                    Add exercise
                  </Button>
                </form>
              </details>
            )}
            <Collection
              catalog
              record={!!itemId}
              title="Movements"
              items={data.exercises
                .filter((e) => !itemId || e.id === itemId)
                .map((e) => {
                  const card = movement(data, e);
                  return {
                    ...card,
                    detail:
                      card.detail +
                      " · " +
                      (e.inRotation ? "In rotation" : "Paused"),
                  };
                })}
              action={pencil}
            >
              {(card) => {
                const item = data.exercises.find((e) => e.id === card.id);
                if (!item || editing !== item.id) return null;
                return (
                  <form
                    onSubmit={(event) =>
                      submit(event, async (input) => {
                        await saveExercise({
                          ...exerciseValues(input),
                          id: item.id,
                        });
                        await edit(null);
                      })
                    }
                  >
                    <label>
                      Name
                      <input name="name" required defaultValue={item.name} />
                    </label>
                    <TypePicker
                      data={data}
                      types={catalog}
                      initial={item.machineTypeId}
                    />
                    <Groups data={data} item={item} />
                    <Targets item={item} />
                    <label className="checkbox">
                      <input
                        type="checkbox"
                        name="rotation"
                        defaultChecked={item.inRotation}
                      />
                      In rotation
                    </label>
                    <Photos
                      data={data}
                      target={{ kind: "exercise", parentId: item.id }}
                    />
                    {controls()}
                    <ConfirmAction
                      label="Delete exercise"
                      title={`Delete ${item.name}?`}
                      disabled={busy}
                      action={async () => {
                        await read(
                          rest.exercises[":id"].$delete({
                            param: { id: item.id },
                          }),
                          recordId,
                        );
                        await afterDelete("/exercises");
                      }}
                    >
                      This removes the exercise, its photos and muscle links. If
                      it is in a workout plan or logged set, you can pause its
                      rotation instead.
                    </ConfirmAction>
                  </form>
                );
              }}
            </Collection>
          </section>
        )}
        {page === "muscle-groups" && (
          <section className="col-span-full">
            <Collection
              catalog
              record={!!itemId}
              title="Training priorities"
              items={data.muscles
                .filter((m) => !itemId || m.id === itemId)
                .map((m) => ({
                  id: m.id,
                  href: `/muscle-groups/${m.id}`,
                  name: m.name,
                  pictures: [{ label: m.name, src: m.image }],
                  detail:
                    "Priority " +
                    (priorities.find((p) => p.muscleId === m.id)?.priority ??
                      0) +
                    " / 5",
                }))}
              action={pencil}
            >
              {(m) =>
                editing === m.id && (
                  <form
                    onSubmit={(event) =>
                      submit(event, async (input) => {
                        const json = priority.parse({
                          muscleId: m.id,
                          priority: Number(input.get("priority")),
                        });
                        optimisticPriority(json);
                        await read(rest.priorities.$put({ json }), priority);
                        await edit(null);
                      })
                    }
                  >
                    <label>
                      Priority · 0 low to 5 high
                      <input
                        name="priority"
                        min={0}
                        max={5}
                        type="number"
                        defaultValue={
                          priorities.find((p) => p.muscleId === m.id)
                            ?.priority ?? 0
                        }
                        required
                      />
                    </label>
                    {controls()}
                    {priorities.some((p) => p.muscleId === m.id) && (
                      <ConfirmAction
                        label="Reset priority"
                        title={`Reset ${m.name} priority?`}
                        icon={RotateCcw}
                        disabled={busy}
                        action={async () => {
                          await read(
                            rest.priorities[":muscleId"].$delete({
                              param: { muscleId: m.id },
                            }),
                            priority,
                          );
                          await edit(null);
                          router.refresh();
                        }}
                      >
                        This returns the priority to zero.
                      </ConfirmAction>
                    )}
                  </form>
                )
              }
            </Collection>
          </section>
        )}
        {page === "settings" && (
          <section>
            <h3 className="access-heading">
              <KeyRound size={17} /> API and MCP access
            </h3>
            <p>
              Use your access token as a Bearer credential. Creating a token
              replaces the previous one.
            </p>
            <div className="access-actions">
              <Button
                size="touch"
                variant="outline"
                disabled={busy}
                type="button"
                onClick={() => {
                  void run(async () => {
                    const result = await read(
                      api.frontend.token.$post(),
                      tokenResult,
                    );
                    setToken(result.token);
                  }, false);
                }}
              >
                Create token
              </Button>
              <ConfirmAction
                label="Revoke token"
                title="Revoke your access token?"
                icon={KeyRound}
                disabled={busy}
                action={async () => {
                  await read(api.frontend.token.$delete(), ok);
                  setToken("");
                  setNotice("Access token revoked");
                }}
              >
                Apps using this token will lose access immediately.
              </ConfirmAction>
            </div>
            {token && (
              <label>
                Copy your token
                <input
                  readOnly
                  value={token}
                  onFocus={(event) => event.currentTarget.select()}
                />
              </label>
            )}
            {notice && <p role="status">{notice}</p>}
          </section>
        )}
      </div>
    </div>
  );
}
