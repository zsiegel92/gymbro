"use client";

import { useState } from "react";
import { type Settings, weights } from "@/lib/gym/schemas";
import { type Performance, performance } from "@/lib/workouts/schemas";
import { StrengthPad } from "./strength-pad";
import { Button } from "./ui/button";

export function SetEditor({
  settings,
  baseline,
  progress,
  pending,
  onDone,
}: {
  settings: Settings;
  baseline: Performance;
  progress: number;
  pending: boolean;
  onDone: (value: Performance) => void;
}) {
  const [value, setValue] = useState(baseline);
  if (value.kind !== "strength")
    return (
      <form
        className="set-editor"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const next = performance.safeParse({
            kind: value.kind,
            seconds: Number(data.get("seconds")),
            meters: Number(data.get("meters")),
          });
          if (next.success) onDone(next.data);
        }}
      >
        <div className="metrics">
          <label>
            Time (seconds)
            <input
              required
              type="number"
              name="seconds"
              min={1}
              max={86400}
              defaultValue={value.seconds}
            />
          </label>
          {value.kind === "cardio" && (
            <label>
              Distance (meters)
              <input
                required
                type="number"
                name="meters"
                min={0}
                max={1_000_000}
                defaultValue={value.meters}
              />
            </label>
          )}
        </div>
        <Button size="touch" type="submit" disabled={pending}>
          Done
        </Button>
      </form>
    );
  const original = baseline.kind === "strength" ? baseline : value;
  const available = weights(settings);
  const bodyweight = available.length === 1 && available[0] === 0;
  return (
    <div className="set-editor">
      <div className="metrics" aria-live="polite">
        <div>
          <strong className={bodyweight ? "bodyweight-value" : undefined}>
            {bodyweight ? "Bodyweight" : value.weight}
          </strong>
          <span>Weight</span>
        </div>
        <div>
          <strong>{value.reps}</strong>
          <span>Reps</span>
        </div>
      </div>
      <div className={`progress ${progress === 3 ? "full" : ""}`}>
        <div>
          <span>Progress toward an increase</span>
          <strong>{progress}/3</strong>
        </div>
        <meter
          min={0}
          max={3}
          value={progress}
          aria-label="Qualifying workouts over the last 30 days"
        />
      </div>
      <div className="pads">
        <StrengthPad
          value={value}
          baseline={original}
          options={available}
          increaseOnly={false}
          onChange={setValue}
        />
        {progress === 3 && (
          <StrengthPad
            value={value}
            baseline={original}
            options={available}
            increaseOnly
            onChange={setValue}
          />
        )}
      </div>
      <Button
        size="touch"
        type="button"
        onClick={() => onDone(value)}
        disabled={pending}
      >
        Done
      </Button>
    </div>
  );
}
