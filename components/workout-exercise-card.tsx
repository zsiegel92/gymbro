import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { workoutDetailPath } from "@/lib/workouts/links";
import { matchingSets } from "@/lib/workouts/queue";
import type { Performance, WorkoutSet } from "@/lib/workouts/schemas";
import { type Card, Collection } from "./collection";
import { SetProgress } from "./set-progress";

export function metrics(value: Performance) {
  return value.kind === "strength"
    ? `${value.weight} lb × ${value.reps}`
    : value.kind === "cardio"
      ? `${value.seconds}s · ${value.meters}m`
      : `${value.seconds}s`;
}

export type ExerciseSummary = {
  card: Card;
  sets: WorkoutSet[];
  baseline: Performance;
  target: number;
  matchingTarget: number;
};

function SetSummary({
  sets,
  sessionId,
  value,
  target,
  matchingTarget,
}: Pick<ExerciseSummary, "sets" | "target" | "matchingTarget"> & {
  sessionId: string;
  value: Performance;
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
    matchingSets(sets, value, Date.now()),
  );
  return (
    <div className="grid min-w-0 gap-1 self-end text-xs tabular-nums wrap-anywhere">
      <strong>Completed sets</strong>
      <SetProgress completed={completed} target={target} />
      {completed === 0 ? (
        <p className="text-muted-foreground">No sets logged yet.</p>
      ) : (
        <ul className="space-y-0.5">
          {Array.from(tallies, ([label, count]) => (
            <li key={label} className="flex flex-wrap justify-between gap-x-1">
              <span>{label}</span>
              <span className="text-muted-foreground">
                {count} {count === 1 ? "set" : "sets"}
              </span>
            </li>
          ))}
        </ul>
      )}
      {value.kind === "strength" && (
        <div
          className={`progress mt-1 border-t pt-2 ${progress === matchingTarget ? "full" : ""}`}
        >
          <div>
            <span>Matching sets · 30 days</span>
            <strong>
              {progress}/{matchingTarget}
            </strong>
          </div>
          <span>{metrics(value)} reps</span>
          <meter
            min={0}
            max={matchingTarget}
            value={progress}
            aria-label="Qualifying sets over the last 30 days"
          />
        </div>
      )}
    </div>
  );
}

export function WorkoutExerciseCard({
  card,
  sessionId,
  sets,
  baseline,
  value = baseline,
  matchingTarget,
  target,
  current,
  onSelect,
  pending,
}: ExerciseSummary & {
  sessionId: string;
  value?: Performance;
  current: boolean;
  onSelect: (id: string) => void;
  pending: boolean;
}) {
  const label = current ? "Current" : "Up next";
  return (
    <article
      aria-label={label}
      aria-current={current ? "step" : undefined}
      className="workout-exercise relative min-w-0 rounded-2xl bg-surface shadow-sm"
    >
      <button
        type="button"
        className="exercise-select absolute inset-0 z-10 size-full rounded-2xl"
        aria-label={`Select ${card.name}`}
        aria-pressed={current}
        disabled={pending}
        onClick={() => onSelect(card.id)}
      />
      <div className="exercise-content">
        <div className="flex min-w-0 flex-col gap-1 wrap-anywhere">
          <div className="flex flex-wrap items-center justify-between">
            <span className="text-xs font-bold tracking-wide text-primary uppercase">
              {label}
            </span>
            <Link
              href={workoutDetailPath(`/exercises/${card.id}`, sessionId)}
              aria-label={`Details for ${card.name}`}
              className="exercise-details inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg text-sm hover:bg-muted"
            >
              <span>Details</span>
              <ArrowUpRight className="size-5" aria-hidden="true" />
            </Link>
          </div>
          <h2>{card.name}</h2>
          <p className="text-sm text-muted-foreground">{card.detail}</p>
        </div>
        <div className="exercise-photos min-w-0">
          <Collection
            key={card.id}
            title={`${card.name} photos`}
            items={[card]}
            record="strip"
          />
        </div>
        <SetSummary
          sets={sets}
          sessionId={sessionId}
          value={value}
          target={target}
          matchingTarget={matchingTarget}
        />
      </div>
    </article>
  );
}
