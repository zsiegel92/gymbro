import { ArrowRightLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { workoutDetailPath } from "@/lib/workouts/links";
import { type Card, Collection } from "./collection";
import { SetProgress } from "./set-progress";
import { Button } from "./ui/button";

export function WorkoutExerciseCard({
  card,
  sessionId,
  completed,
  target,
  onSwitch,
  pending,
}: {
  card: Card;
  sessionId: string;
  completed: number;
  target: number;
  onSwitch?: () => void;
  pending?: boolean;
}) {
  const label = onSwitch ? "Up next" : "Current";
  return (
    <article
      aria-label={label}
      aria-current={onSwitch ? undefined : "step"}
      className="workout-exercise min-w-0 rounded-2xl border bg-surface shadow-sm"
    >
      <div className="exercise-content">
        <div className="flex min-w-0 flex-col gap-1 wrap-anywhere">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold tracking-wide text-primary uppercase">
              {label}
            </span>
            <Link
              href={workoutDetailPath(`/exercises/${card.id}`, sessionId)}
              aria-label={`Details for ${card.name}`}
              className="-mr-2 inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg text-sm hover:bg-muted"
            >
              <span className="exercise-details-label">Details</span>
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
        <div className="exercise-actions">
          <div className="grid flex-1" aria-live={onSwitch ? "off" : "polite"}>
            <SetProgress completed={completed} target={target} />
          </div>
          {onSwitch && (
            <Button
              type="button"
              size="touch"
              variant="outline"
              disabled={pending}
              onClick={onSwitch}
              aria-label={`Switch to ${card.name}`}
            >
              <ArrowRightLeft aria-hidden="true" /> Switch
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
