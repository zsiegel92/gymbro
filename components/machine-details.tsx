"use client";
import type { Machine, MachineType, Setup } from "@/lib/gym/schemas";
import { Collection, equipmentCard } from "./collection";
import { ManageInventoryItem } from "./manage-inventory-item";
export function MachineDetails({
  data,
  machine,
  type,
}: {
  data: Setup;
  machine: Machine;
  type: MachineType;
}) {
  return (
    <div className="grid gap-3">
      <Collection
        title={machine.name}
        record
        items={[
          { ...equipmentCard(data, type), id: machine.id, name: machine.name },
        ]}
      />
      <ManageInventoryItem
        item={machine}
        kind="machine"
        returnPath={`/gym/${machine.gymId}`}
      />
    </div>
  );
}
