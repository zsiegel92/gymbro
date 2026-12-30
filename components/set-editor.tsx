"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Move,
  TrendingUp,
} from "lucide-react";
import { useRef, useState } from "react";
import { type Settings, weights } from "@/lib/gym/schemas";
import {
  type Performance,
  performance,
  type StrengthPerformance,
} from "@/lib/workouts/schemas";
import { Button } from "./ui/button";

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
const dragSteps = (delta: number) => Math.trunc(delta / 24);

function StrengthPad({
  value,
  baseline,
  options,
  increaseOnly,
  onChange,
}: {
  value: StrengthPerformance;
  baseline: StrengthPerformance;
  options: number[];
  increaseOnly: boolean;
  onChange: (set: StrengthPerformance) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{
    x: number;
    y: number;
    value: StrengthPerformance;
  } | null>(null);
  const minWeight = increaseOnly
    ? Math.max(0, options.indexOf(baseline.weight))
    : 0;
  const minReps = increaseOnly ? baseline.reps : 0;
  function adjust(
    start: StrengthPerformance,
    horizontal: number,
    vertical: number,
  ) {
    const index = clamp(
      options.indexOf(start.weight) +
        (increaseOnly ? Math.max(0, horizontal) : horizontal),
      minWeight,
      options.length - 1,
    );
    onChange({
      ...start,
      weight: options[index] ?? start.weight,
      reps: clamp(
        start.reps + (increaseOnly ? Math.max(0, vertical) : vertical),
        minReps,
        500,
      ),
    });
  }
  const label = increaseOnly ? "Increment up" : "Modify";
  return (
    <fieldset
      className={`pad ${increaseOnly ? "pad-level" : ""}`}
      aria-label={label}
    >
      <button
        className="pad-up"
        type="button"
        aria-label="More reps"
        onClick={() => adjust(value, 0, 1)}
      >
        <ArrowUp size={19} />
      </button>
      {!increaseOnly && (
        <button
          className="pad-left"
          type="button"
          aria-label="Less weight"
          onClick={() => adjust(value, -1, 0)}
        >
          <ArrowLeft size={19} />
        </button>
      )}
      <button
        className={`pad-center ${dragging ? "dragging" : ""}`}
        type="button"
        title="Hold and drag"
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY, value };
          setDragging(true);
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (start && event.currentTarget.hasPointerCapture(event.pointerId)) {
            adjust(
              start.value,
              dragSteps(event.clientX - start.x),
              dragSteps(start.y - event.clientY),
            );
          }
        }}
        onLostPointerCapture={() => {
          drag.current = null;
          setDragging(false);
        }}
        onKeyDown={(event) => {
          const x =
            event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
          const y =
            event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
          if (!x && !y) return;
          event.preventDefault();
          adjust(value, x, y);
        }}
      >
        {increaseOnly ? <TrendingUp size={19} /> : <Move size={19} />}
        {label}
      </button>
      <button
        className="pad-right"
        type="button"
        aria-label="More weight"
        onClick={() => adjust(value, 1, 0)}
      >
        <ArrowRight size={19} />
      </button>
      {!increaseOnly && (
        <button
          className="pad-down"
          type="button"
          aria-label="Fewer reps"
          onClick={() => adjust(value, 0, -1)}
        >
          <ArrowDown size={19} />
        </button>
      )}
    </fieldset>
  );
}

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
  return (
    <div className="set-editor">
      <div className="metrics" aria-live="polite">
        <div>
          <strong>{value.weight}</strong>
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
