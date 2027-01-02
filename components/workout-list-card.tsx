"use client";
import { ArrowUpRight, CopyPlus } from "lucide-react";
import type { WorkoutListExercise } from "@/lib/workouts/schemas";
import {
  ExerciseChipGallery,
  PlannedChipLegend,
  WorkoutCardLink,
} from "./exercise-chip-gallery";
import { Button } from "./ui/button";

export function WorkoutListCard({
  id,
  day,
  gymName,
  finished,
  totalSets,
  exercises,
  canDuplicate,
  starting,
  onDuplicate,
}: {
  id: string;
  day: string;
  gymName: string;
  finished: boolean;
  totalSets: number;
  exercises: WorkoutListExercise[];
  canDuplicate: boolean;
  starting: boolean;
  onDuplicate: () => void;
}) {
  return (
    <div className="group/workout relative min-w-0">
      <WorkoutCardLink
        href={`/workout/${id}`}
        className="flex h-full min-w-0 cursor-pointer flex-col gap-2.5 rounded-xl border bg-background p-3 transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary active:bg-muted/60"
      >
        <span className="flex min-w-0 items-start justify-between gap-3">
          <strong className="min-w-0 wrap-anywhere">
            {day} · {gymName}
          </strong>
          <ArrowUpRight
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0 text-primary transition-transform group-hover/workout:translate-x-0.5 group-hover/workout:-translate-y-0.5"
          />
        </span>
        {(exercises.length > 0 || canDuplicate) && (
          <span className="flex min-w-0 items-center">
            {exercises.length > 0 && (
              <ExerciseChipGallery exercises={exercises} />
            )}
          </span>
        )}
        <span
          className={
            canDuplicate
              ? "mt-auto flex min-h-9 flex-wrap items-center gap-x-2 pr-11 text-sm text-muted-foreground"
              : "mt-auto flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground"
          }
        >
          {totalSets} {totalSets === 1 ? "set" : "sets"}
          {!finished && " · Resume"}
          <PlannedChipLegend exercises={exercises} />
        </span>
      </WorkoutCardLink>
      {canDuplicate && (
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="absolute right-3 bottom-3 z-10 size-9"
          aria-label={`Duplicate workout from ${day} at ${gymName}`}
          title="Duplicate workout"
          disabled={starting}
          onClick={(event) => {
            event.stopPropagation();
            onDuplicate();
          }}
        >
          <CopyPlus aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
