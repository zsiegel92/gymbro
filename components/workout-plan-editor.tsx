import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import type { Exercise } from "@/lib/gym/schemas";
import type { PlannedExercise } from "@/lib/workouts/schemas";
import { Button } from "./ui/button";

export function PlanFields({
  exercise,
  draft,
  index,
  onChange,
  busy,
}: {
  exercise: Exercise;
  draft: PlannedExercise[];
  index: number;
  onChange: (items: PlannedExercise[]) => void;
  busy: boolean;
}) {
  const item = draft[index];
  if (!item) return null;
  const { name } = exercise;
  function update(changes: Omit<PlannedExercise, "exerciseId">) {
    onChange(
      draft.map((entry, i) => (i === index ? { ...entry, ...changes } : entry)),
    );
  }
  function move(to: number) {
    const next = [...draft];
    const [entry] = next.splice(index, 1);
    if (!entry) return;
    next.splice(to, 0, entry);
    onChange(next);
  }
  return (
    <fieldset
      disabled={busy}
      className="grid min-w-0 grid-cols-2 gap-2 rounded-none border-0 border-t bg-muted/50 p-3"
    >
      <legend className="sr-only">Edit {name}</legend>
      <label>
        Target sets
        <input
          type="number"
          min={1}
          max={100}
          value={item.targetSets ?? ""}
          placeholder={String(exercise.setsPerSession ?? 3)}
          onChange={(event) =>
            update({
              targetSets:
                event.target.value === "" ? null : event.target.valueAsNumber,
            })
          }
        />
      </label>
      <label>
        Target weight
        <input
          type="number"
          min={0}
          max={10000}
          step="0.01"
          value={item.targetWeight ?? ""}
          onChange={(event) =>
            update({
              targetWeight:
                event.target.value === "" ? null : event.target.valueAsNumber,
            })
          }
        />
      </label>
      <label className="col-span-2">
        Notes
        <input
          maxLength={500}
          value={item.notes ?? ""}
          onChange={(event) =>
            update({
              notes: event.target.value || null,
            })
          }
        />
      </label>

      <div className="col-span-2 flex flex-wrap items-center gap-1 text-muted-foreground">
        <Button
          type="button"
          variant="destructive"
          size="touch"
          className="mr-auto"
          aria-label={`Remove ${name} from plan`}
          onClick={() => onChange(draft.filter((_, i) => i !== index))}
        >
          <Minus aria-hidden="true" /> Remove
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          disabled={index === 0}
          aria-label={`Move ${name} up`}
          onClick={() => move(index - 1)}
        >
          <ArrowUp aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          disabled={index === draft.length - 1}
          aria-label={`Move ${name} down`}
          onClick={() => move(index + 1)}
        >
          <ArrowDown aria-hidden="true" />
        </Button>
      </div>
    </fieldset>
  );
}
