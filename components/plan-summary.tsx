import { metrics } from "@/lib/workouts/metrics";
import { matchingSets } from "@/lib/workouts/queue";
import type { Performance, WorkoutSet } from "@/lib/workouts/schemas";
import { SetProgress } from "./set-progress";

export function PlanSummary({
  sets,
  sessionId,
  value,
  target,
  matchingTarget,
  notes,
}: {
  sets: WorkoutSet[];
  target: number;
  matchingTarget: number;
  notes: string | null | undefined;
  sessionId: string;
  value: Performance | undefined;
}) {
  const tallies = new Map<string, number>();
  let completed = 0;
  for (const row of sets) {
    if (row.sessionId !== sessionId) continue;
    completed++;
    const label = metrics(row.performance);
    tallies.set(label, (tallies.get(label) ?? 0) + 1);
  }
  const progress = Math.min(
    matchingTarget,
    value ? matchingSets(sets, value, Date.now()) : 0,
  );
  return (
    <span className="grid min-w-0 gap-1 self-end text-xs tabular-nums wrap-anywhere">
      {notes && (
        <span className="my-1 border-l-2 border-primary/35 pl-3 text-sm italic whitespace-pre-wrap text-muted-foreground">
          <span className="sr-only">Note: </span>
          {notes}
        </span>
      )}
      <strong>Completed sets</strong>
      <SetProgress completed={completed} target={target} />
      {completed === 0 ? (
        <span className="text-muted-foreground">No sets logged yet.</span>
      ) : (
        <span className="grid gap-0.5">
          {Array.from(tallies, ([label, count]) => (
            <span
              key={label}
              className="flex flex-wrap justify-between gap-x-1"
            >
              <span>{label}</span>
              <span className="text-muted-foreground">
                {count} {count === 1 ? "set" : "sets"}
              </span>
            </span>
          ))}
        </span>
      )}
      {value?.kind === "strength" && (
        <span
          className={`progress mt-1 border-t pt-2 ${progress === matchingTarget ? "full" : ""}`}
        >
          <span className="flex flex-wrap justify-between gap-x-2">
            <span>Matching sets · 30 days</span>
            <strong>
              {progress}/{matchingTarget}
            </strong>
          </span>
          <span>{metrics(value)} reps</span>
          <meter
            min={0}
            max={matchingTarget}
            value={progress}
            aria-label="Qualifying sets over the last 30 days"
          />
        </span>
      )}
    </span>
  );
}
