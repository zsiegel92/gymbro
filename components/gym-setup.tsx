"use client";

import { KeyRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { z } from "zod";
import { api, read } from "@/lib/api/client";
import { tokenResult } from "@/lib/api/client-schemas";
import {
  exercise,
  exerciseInput,
  exerciseRow,
  gym,
  gymInput,
  id,
  machine,
  machineInput,
  machineType,
  machineTypeInput,
  type Photo,
  type PhotoRef,
  photo,
  photoInput,
  photoSize,
  priority,
  type Setup,
} from "@/lib/gym/schemas";
import { Button } from "./ui/button";

const ok = z.object({ ok: z.literal(true) });
const rest = api.v1.gym;
const field = (data: FormData, name: string) => String(data.get(name) ?? "");

async function imageSource(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 15_000_000
  ) {
    throw new Error("Choose a JPEG, PNG or WebP under 15 MB");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not open the photo");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.78, 0.6, 0.4, 0.25]) {
      const source = canvas.toDataURL("image/webp", quality);
      if (source.length <= photoSize) return source;
    }
    throw new Error("Try a smaller photo");
  } finally {
    bitmap.close();
  }
}

function Photos({ target }: { target: PhotoRef }) {
  const [photos, setPhotos] = useState<Photo[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { kind, parentId } = target;
  useEffect(() => {
    let active = true;
    void read(
      rest.photos.$get({ query: { kind, parentId } }),
      z.array(photo),
    ).then(
      (items) => {
        if (active) setPhotos(items);
      },
      (cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Photo request failed",
          );
      },
    );
    return () => {
      active = false;
    };
  }, [kind, parentId]);

  async function run(upload: File) {
    setBusy(true);
    setError("");
    try {
      const source = await imageSource(upload);
      await read(
        rest.photos.$post({ json: photoInput.parse({ ...target, source }) }),
        z.object({ id }),
      );
      setPhotos(
        await read(rest.photos.$get({ query: target }), z.array(photo)),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Photo request failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="photos">
      <label className="photo-upload">
        Add photo
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy || (!photos && !error)}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void run(file);
            event.target.value = "";
          }}
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {photos && (
        <div className="photo-grid">
          {photos.length ? (
            photos.map((item) => (
              <Image
                key={item.id}
                src={item.source}
                alt="Equipment or exercise photo"
                width={100}
                height={100}
                unoptimized
              />
            ))
          ) : (
            <span>No photos yet.</span>
          )}
        </div>
      )}
    </div>
  );
}

export function GymSetup({
  data,
  page,
  gymId,
  catalog,
}: {
  data: Setup;
  page: "gyms" | "equipment" | "exercises" | "settings";
  gymId: string | undefined;
  catalog: Setup["machineTypes"];
}) {
  const router = useRouter();
  const [kind, setKind] = useState("linear");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [notice, setNotice] = useState("");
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
    void run(async () => {
      await action(input);
      form.reset();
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
                  <Link className="text-button" href={`/gyms/${item.id}`}>
                    {item.name}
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
          <>
            <section>
              <h3>Machines</h3>
              <ul>
                {data.machines.map((item) => (
                  <li key={item.id}>
                    {item.name} ·{" "}
                    {data.gyms.find((gym) => gym.id === item.gymId)?.name}
                  </li>
                ))}
              </ul>
              <form
                onSubmit={(event) =>
                  submit(event, (input) =>
                    read(
                      rest.machines.$post({
                        json: machineInput.parse({
                          name: field(input, "name"),
                          gymId: field(input, "gymId"),
                          machineTypeId: field(input, "machineTypeId"),
                        }),
                      }),
                      machine,
                    ),
                  )
                }
              >
                <label>
                  Machine name
                  <input name="name" required maxLength={100} />
                </label>
                <label>
                  Gym
                  <select name="gymId" required defaultValue={gymId}>
                    <option value="">Choose gym</option>
                    {data.gyms.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Equipment type
                  <select name="machineTypeId" required>
                    <option value="">Choose equipment</option>
                    {catalog.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  type="submit"
                  size="touch"
                  variant="outline"
                  disabled={busy || !data.gyms.length || !catalog.length}
                >
                  Add machine
                </Button>
              </form>
            </section>
            <section>
              <h3>Equipment types</h3>
              {gymId && (
                <p>
                  New equipment types are shared. Add a machine here to use one
                  at this gym.
                </p>
              )}
              <ul>
                {data.machineTypes.map((item) => (
                  <li key={item.id}>
                    {item.name}{" "}
                    <Photos
                      target={{ kind: "machine-type", parentId: item.id }}
                    />
                  </li>
                ))}
              </ul>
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
                                  increment: Number(field(input, "increment")),
                                }
                              : kind === "custom"
                                ? {
                                    kind,
                                    weights: field(input, "weights")
                                      .split(",")
                                      .map((part) =>
                                        part.trim() ? Number(part) : Number.NaN,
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
                  Add equipment
                </Button>
              </form>
            </section>
          </>
        )}{" "}
        {page === "exercises" && (
          <section className="col-span-full">
            <h3>Exercises</h3>
            <ul>
              {data.exercises.map((item) => (
                <li key={item.id}>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={item.inRotation}
                      disabled={busy}
                      onChange={(event) => {
                        const inRotation = event.target.checked;
                        void run(() =>
                          read(
                            rest.rotation.$patch({
                              json: { exerciseId: item.id, inRotation },
                            }),
                            exerciseRow,
                          ),
                        );
                      }}
                    />{" "}
                    {item.name} <small>In rotation</small>
                  </label>
                  <Photos target={{ kind: "exercise", parentId: item.id }} />
                </li>
              ))}
            </ul>
            <form
              onSubmit={(event) =>
                submit(event, (input) =>
                  read(
                    rest.exercises.$post({
                      json: exerciseInput.parse({
                        name: field(input, "name"),
                        machineTypeId: field(input, "machineTypeId"),
                        inRotation: input.has("rotation"),
                        muscleIds: input.getAll("muscle"),
                      }),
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
              <label>
                Equipment type
                <select name="machineTypeId" required>
                  <option value="">Choose equipment</option>
                  {data.machineTypes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset>
                <legend>Muscle groups</legend>
                <div className="checks">
                  {data.muscles.map((item) => (
                    <label className="checkbox" key={item.id}>
                      <input type="checkbox" name="muscle" value={item.id} />
                      {item.name}
                    </label>
                  ))}
                </div>
              </fieldset>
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
          </section>
        )}{" "}
        {page === "settings" && (
          <section>
            <h3>Muscle priorities</h3>
            <div className="priority-list">
              {data.muscles.map((item) => (
                <label key={item.id}>
                  {item.name}
                  <select
                    aria-label={`${item.name} priority`}
                    disabled={busy}
                    value={
                      data.priorities.find((row) => row.muscleId === item.id)
                        ?.priority ?? 0
                    }
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      void run(() =>
                        read(
                          rest.priorities.$put({
                            json: { muscleId: item.id, priority: value },
                          }),
                          priority,
                        ),
                      );
                    }}
                  >
                    {[0, 1, 2, 3, 4, 5].map((number) => (
                      <option key={number}>{number}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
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
              <button
                className="text-button"
                disabled={busy}
                type="button"
                onClick={() => {
                  void run(async () => {
                    await read(api.frontend.token.$delete(), ok);
                    setToken("");
                    setNotice("Access token revoked");
                  }, false);
                }}
              >
                Revoke token
              </button>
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
