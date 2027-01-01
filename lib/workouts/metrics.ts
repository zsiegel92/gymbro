import type { Performance } from "./schemas";

export function metrics(value: Performance) {
  return value.kind === "strength"
    ? `${value.weight} × ${value.reps}`
    : value.kind === "cardio"
      ? `${value.seconds}s · ${value.meters}m`
      : `${value.seconds}s`;
}
