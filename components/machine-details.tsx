"use client";
import type { Machine, MachineType, Setup } from "@/lib/gym/schemas";
import { Collection, equipmentCard } from "./collection";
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
    <Collection
      title={machine.name}
      record
      items={[
        { ...equipmentCard(data, type), id: machine.id, name: machine.name },
      ]}
    />
  );
}
