"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, read } from "@/lib/api/client";
import { gym, gymInput, machine, recordId } from "@/lib/gym/schemas";
import { Button } from "./ui/button";
import { ConfirmAction } from "./ui/confirm-action";
import { EditDisclosure } from "./ui/edit-disclosure";

export function ManageInventoryItem({
  item,
  kind,
  returnPath,
}: {
  item: { id: string; name: string };
  kind: "gym" | "machine";
  returnPath: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const rest = api.v1.gym;
  const param = { id: item.id };
  const isGym = kind === "gym";
  const label = isGym ? "Delete gym" : "Remove machine";

  return (
    <EditDisclosure label={`Manage ${kind}`}>
      <form
        key={item.name}
        className="my-3 grid gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError("");
          try {
            const json = gymInput.parse({
              name: new FormData(event.currentTarget).get("name"),
            });
            if (isGym) await read(rest.gyms[":id"].$put({ param, json }), gym);
            else
              await read(rest.machines[":id"].$put({ param, json }), machine);
            router.refresh();
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : "Could not save the name.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Name
          <input
            name="name"
            defaultValue={item.name}
            maxLength={100}
            required
          />
        </label>
        <div>
          <Button type="submit" size="touch" disabled={busy}>
            Save name
          </Button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
      <ConfirmAction
        label={label}
        title={`${label} · ${item.name}`}
        disabled={busy}
        action={async () => {
          if (isGym) await read(rest.gyms[":id"].$delete({ param }), recordId);
          else await read(rest.machines[":id"].$delete({ param }), machine);
          router.replace(returnPath);
          router.refresh();
        }}
      >
        {isGym
          ? "This removes the gym and its machine placements. Delete any workouts at this gym first."
          : "This removes the placement from the gym. Logged sets and the shared machine type are kept."}
      </ConfirmAction>
    </EditDisclosure>
  );
}
