"use client";

import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryState } from "nuqs";
import { useState } from "react";
import { api, read } from "@/lib/api/client";
import { type Gym, machine, machineInput, type Setup } from "@/lib/gym/schemas";
import { Collection, equipmentCard } from "./collection";
import { ManageInventoryItem } from "./manage-inventory-item";
import { Button } from "./ui/button";
import { ConfirmAction } from "./ui/confirm-action";

export function GymInventory({ gym, data }: { gym: Gym; data: Setup }) {
  const router = useRouter();
  const [editing, edit] = useQueryState("edit");
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const machines = data.machines.filter((m) => m.gymId === gym.id);
  const [all, showAll] = useState(machines.length === 0);
  const cards = data.machineTypes.flatMap((type) => {
    const copies = machines.filter((m) => m.machineTypeId === type.id);
    if (!all && !copies.length) return [];
    const card = equipmentCard(data, type);
    return [
      {
        ...card,
        status: copies.length
          ? `${copies.length} at ${gym.name}`
          : "Not at this gym",
        muted: !copies.length,
        detail: [
          copies
            .filter((m) => m.name !== type.name)
            .map((m) => m.name)
            .join(", "),
          card.detail,
        ]
          .filter(Boolean)
          .join(" · "),
      },
    ];
  });
  async function update(action: () => Promise<unknown>) {
    setBusy(true);
    fail("");
    try {
      await action();
      await edit(null);
      router.refresh();
    } catch {
      fail("Could not update this gym. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel grid gap-4">
      <ManageInventoryItem item={gym} kind="gym" returnPath="/gyms" />
      <div className="flex flex-wrap gap-2">
        <Button
          size="touch"
          variant={all ? "outline" : "default"}
          aria-pressed={!all}
          onClick={() => {
            showAll(false);
            void edit(null);
          }}
        >
          At this gym ({machines.length})
        </Button>
        <Button
          size="touch"
          variant={all ? "default" : "outline"}
          aria-pressed={all}
          onClick={() => {
            showAll(true);
            void edit(null);
          }}
        >
          All machine types
        </Button>
      </div>
      {!machines.length && (
        <p>No machines at {gym.name} yet. Choose a type to add one.</p>
      )}
      {error && <p role="alert">{error}</p>}
      {cards.length > 0 && (
        <Collection
          catalog
          title={all ? "All types" : "Machine types here"}
          items={cards}
          action={(card, close) => (
            <Button
              type="button"
              size="touch"
              variant="outline"
              aria-label={
                card.muted
                  ? `Add ${card.name} to ${gym.name}`
                  : `Manage ${card.name} at ${gym.name}`
              }
              onClick={() => {
                close();
                void edit(card.id).then(() =>
                  requestAnimationFrame(() =>
                    document
                      .getElementById(`card-${card.id}`)
                      ?.scrollIntoView({ block: "nearest" }),
                  ),
                );
              }}
            >
              {card.muted ? (
                <>
                  <Plus />
                  Add
                </>
              ) : (
                <>
                  <Pencil />
                  Manage
                </>
              )}
            </Button>
          )}
        >
          {(card) =>
            editing === card.id && (
              <div className="editing grid gap-3 border-t pt-3">
                {machines
                  .filter((m) => m.machineTypeId === card.id)
                  .map((m) => (
                    <div
                      className="flex items-center justify-between gap-2"
                      key={m.id}
                    >
                      <Link className="text-button" href={`/machines/${m.id}`}>
                        {m.name}
                      </Link>
                      <ConfirmAction
                        label="Remove machine"
                        title={`Remove ${m.name} from ${gym.name}?`}
                        disabled={busy}
                        action={async () => {
                          await read(
                            api.v1.gym.machines[":id"].$delete({
                              param: { id: m.id },
                            }),
                            machine,
                          );
                          router.refresh();
                        }}
                      >
                        Your logged sets and shared machine type are kept.
                      </ConfirmAction>
                    </div>
                  ))}
                <form
                  className="grid gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const input = new FormData(event.currentTarget);
                    void update(() =>
                      read(
                        api.v1.gym.machines.$post({
                          json: machineInput.parse({
                            machineTypeId: card.id,
                            gymId: gym.id,
                            name:
                              String(input.get("name") ?? "").trim() ||
                              card.name,
                          }),
                        }),
                        machine,
                      ),
                    );
                  }}
                >
                  <label>
                    Machine label (optional)
                    <input
                      name="name"
                      placeholder={card.name}
                      maxLength={100}
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button size="touch" type="submit" disabled={busy}>
                      {card.muted ? "Add to this gym" : "Add another machine"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => void edit(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </div>
            )
          }
        </Collection>
      )}
      <Link className="text-button" href="/equipment">
        Define or edit machine types →
      </Link>
    </section>
  );
}
