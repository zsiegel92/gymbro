import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { workoutDetailPath } from "@/lib/workouts/links";
import { type Card, Collection } from "./collection";
import { SetProgress } from "./set-progress";

export function WorkoutExerciseCard({
  card,
  sessionId,
  completed,
  target,
  current,
  onSelect,
  pending,
}: {
  card: Card;
  sessionId: string;
  completed: number;
  target: number;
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
        <div className="grid self-end" aria-live={current ? "polite" : "off"}>
          <SetProgress completed={completed} target={target} />
        </div>
      </div>
    </article>
  );
}
