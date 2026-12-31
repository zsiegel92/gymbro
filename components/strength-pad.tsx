"use client";

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Lock,
} from "lucide-react";
import {
  type PointerEvent,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from "react";
import { padMotion } from "@/lib/workouts/pad-motion";
import type { StrengthPerformance } from "@/lib/workouts/schemas";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const directions = {
  up: { icon: ChevronUp, label: "More reps", axis: "reps", sign: 1 },
  down: { icon: ChevronDown, label: "Fewer reps", axis: "reps", sign: -1 },
  left: { icon: ChevronLeft, label: "Less weight", axis: "weight", sign: -1 },
  right: { icon: ChevronRight, label: "More weight", axis: "weight", sign: 1 },
} satisfies Record<
  string,
  {
    icon: typeof ChevronUp;
    label: string;
    axis: "weight" | "reps";
    sign: 1 | -1;
  }
>;
type Direction = keyof typeof directions;

const arrowKeys = new Map<string, Direction>([
  ["ArrowUp", "up"],
  ["ArrowDown", "down"],
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
]);

function strokeDirection(
  vertical: boolean,
  sign: number,
): Direction | "center" {
  if (!sign) return "center";
  if (vertical) return sign > 0 ? "up" : "down";
  return sign > 0 ? "right" : "left";
}

function Step({
  direction,
  active,
  current,
  step,
  extra,
  unavailable,
  onStep,
}: {
  direction: Direction;
  active: Direction | "center";
  current: number;
  step: (start: number, sign: number) => number;
  extra: number;
  unavailable?: string | undefined;
  onStep: () => void;
}) {
  const { icon: Arrow, label, axis, sign } = directions[direction];
  const next = step(current, sign);
  const emphasis =
    active === direction
      ? "toward"
      : active === "center" || directions[active].axis !== axis
        ? "neutral"
        : "away";
  const content = (
    <>
      <Arrow className="pad-arrow size-4" aria-hidden="true" />
      <span className="pad-reading">
        <strong
          style={{
            fontSize:
              String(next).length > 5 ? 11 : String(next).length > 4 ? 13 : 15,
          }}
        >
          {next}
        </strong>
        <span>
          {unavailable && (
            <Lock className="inline size-2.5" aria-hidden="true" />
          )}
          {axis === "weight" ? "Weight" : "Reps"}
        </span>
      </span>
    </>
  );
  const extension = [];
  let previous = next;
  for (let index = 1; index <= extra; index++) {
    const number = step(previous, sign);
    if (number === previous) break;
    extension.push(
      <span className="pad-beyond" key={direction + index}>
        {number}
      </span>,
    );
    previous = number;
  }
  return (
    <div className={`pad-edge pad-${direction}`} data-emphasis={emphasis}>
      {unavailable ? (
        <Popover>
          <PopoverTrigger
            type="button"
            openOnHover
            aria-label={`${label} unavailable. ${unavailable}`}
            className="pad-step"
          >
            {content}
          </PopoverTrigger>
          <PopoverContent aria-label={label} initialFocus={false}>
            {unavailable}
          </PopoverContent>
        </Popover>
      ) : (
        <Button
          variant="ghost"
          type="button"
          className="pad-step"
          aria-label={`${label}, ${next}`}
          disabled={next === current}
          onClick={onStep}
        >
          {content}
        </Button>
      )}
      {extension.length > 0 && (
        <span className="pad-preview" aria-hidden="true">
          {extension}
        </span>
      )}
    </div>
  );
}

export function StrengthPad({
  value,
  baseline,
  options,
  increaseOnly,
  previewCount = 2,
  onChange,
}: {
  value: StrengthPerformance;
  baseline: StrengthPerformance;
  options: number[];
  increaseOnly: boolean;
  previewCount?: number;
  onChange: (set: StrengthPerformance) => void;
}) {
  const hintId = useId();
  const frameRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ left: 0, right: 0 });
  const [stroke, setStroke] = useState<Direction | "center" | null>(null);
  const grip = useRef<HTMLButtonElement>(null);
  const dragging = stroke !== null;
  const drag = useRef<{
    x: number;
    y: number;
    direction: number;
    vertical: boolean;
    progress: number;
    speed: number;
  } | null>(null);

  const fixedWeight = options.length <= 1;
  const bodyweight = options.length === 1 && options[0] === 0;
  const weightHint = bodyweight
    ? "Bodyweight exercise. Only reps can change."
    : "This exercise has no adjustable weight.";
  const minReps = increaseOnly ? baseline.reps : 0;

  function adjustedWeight(start: number, sign: number) {
    if (fixedWeight) return start;
    if (sign < 0) {
      if (increaseOnly) return start;
      return options.findLast((weight) => weight < start) ?? start;
    }
    return (
      options.find(
        (weight) =>
          weight > start && (!increaseOnly || weight >= baseline.weight),
      ) ?? start
    );
  }

  function adjustedReps(start: number, sign: number) {
    if (increaseOnly && sign < 0) return start;
    return clamp(start + sign, minReps, 500);
  }

  const steps = { weight: adjustedWeight, reps: adjustedReps };

  function adjust(direction: Direction) {
    const { axis, sign } = directions[direction];
    const next = steps[axis](value[axis], sign);
    if (next !== value[axis]) onChange({ ...value, [axis]: next });
  }

  const label = increaseOnly ? "Increment up" : "Modify";
  const weightReading = bodyweight ? "Bodyweight" : `${value.weight} weight`;
  const repsReading = `${value.reps} reps`;
  const readings = (
    <>
      <span>{weightReading}</span>
      <span>{repsReading}</span>
    </>
  );
  const surface = useRef<HTMLDivElement>(null);
  const count = Number.isFinite(previewCount)
    ? Math.max(0, Math.floor(previewCount))
    : 2;
  const active = stroke ?? "center";
  // Size each slot for the widest possible weight, so digits never collide
  // or change the number of visible slots as the value advances.
  const digits = options.reduce(
    (width, n) => Math.max(width, String(n).length),
    3,
  );
  const slot = digits * 9 + 18;

  function extraValues(direction: Direction) {
    const limit = active === direction ? count : Math.max(0, count - 1);
    if (direction === "left" || direction === "right") {
      return clamp(room[direction], 0, limit);
    }
    return limit;
  }

  function edge(direction: Direction) {
    const { axis, sign } = directions[direction];
    const unavailable =
      axis === "weight" && fixedWeight
        ? weightHint
        : increaseOnly && sign < 0
          ? "Use Modify to decrease the set."
          : undefined;
    return (
      <Step
        direction={direction}
        active={active}
        current={value[axis]}
        step={steps[axis]}
        extra={dragging ? extraValues(direction) : 0}
        unavailable={unavailable}
        onStep={() => adjust(direction)}
      />
    );
  }

  const resetProgress = useCallback(() => {
    surface.current?.style.removeProperty("background-position");
    surface.current?.parentElement?.style.removeProperty("--step-progress");
  }, []);

  const advance = useEffectEvent((seconds: number) => {
    const motion = drag.current;
    if (!motion) return;
    const { vertical, direction } = motion;
    const stroke = strokeDirection(vertical, direction);
    if (stroke === "center") return;
    const { axis, sign } = directions[stroke];
    if (steps[axis](value[axis], sign) === value[axis]) {
      resetProgress();
      return;
    }
    motion.progress += seconds * motion.speed;
    if (motion.progress >= 1) {
      motion.progress -= 1;
      adjust(stroke);
    }
    surface.current?.parentElement?.style.setProperty(
      "--step-progress",
      String(motion.progress),
    );
    const travel = motion.progress * direction * 32;
    surface.current?.style.setProperty(
      "background-position",
      vertical
        ? `center calc(50% + ${travel}px)`
        : `calc(50% - ${travel}px) center`,
    );
  });

  const stopDrag = useCallback(() => {
    drag.current = null;
    resetProgress();
    grip.current?.style.removeProperty("translate");
    setStroke(null);
  }, [resetProgress]);

  useEffect(() => {
    if (!dragging) return;
    let last = performance.now();
    let frame = requestAnimationFrame(tick);
    function tick(now: number) {
      advance(clamp(now - last, 0, 60) / 1000);
      last = now;
      frame = requestAnimationFrame(tick);
    }
    window.addEventListener("blur", stopDrag);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("blur", stopDrag);
    };
  }, [dragging, stopDrag]);

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);

    const frame = frameRef.current;
    if (frame) {
      const bounds = frame.getBoundingClientRect();
      const left = frame.querySelector(".pad-left")?.getBoundingClientRect();
      const right = frame.querySelector(".pad-right")?.getBoundingClientRect();
      setRoom({
        left: left ? Math.floor((left.left - bounds.left) / slot) : 0,
        right: right ? Math.floor((bounds.right - right.right) / slot) : 0,
      });
    }
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      direction: 0,
      vertical: false,
      progress: 0,
      speed: 0,
    };
    setStroke("center");
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const start = drag.current;
    if (!start || !event.currentTarget.hasPointerCapture(event.pointerId))
      return;
    const dx = fixedWeight ? 0 : event.clientX - start.x;
    const dy = start.y - event.clientY;
    const x = increaseOnly ? Math.max(0, dx) : dx;
    const y = increaseOnly ? Math.max(0, dy) : dy;
    const { vertical, direction, travel } = padMotion(x, y, start);
    // Follow the pointer within the grip area without rendering the preview tree on every move.
    event.currentTarget.style.translate = `clamp(calc(-1 * var(--grip-limit)), ${x * 0.65}px, var(--grip-limit)) ${clamp(-y * 0.65, -26, 26)}px`;
    start.speed = 1.6 + 8 * clamp(Math.abs(travel) / 76, 0, 1) ** 2;
    if (direction !== start.direction || vertical !== start.vertical) {
      setStroke(strokeDirection(vertical, direction));
      start.vertical = vertical;
      start.direction = direction;
      start.progress = 0;
      resetProgress();
    }
  }

  return (
    <div
      ref={frameRef}
      className="pad-frame relative grid min-w-0 justify-items-center"
      style={{ paddingBlock: count * 30 }}
    >
      <div className="@container w-full max-w-80 min-w-0">
        <fieldset
          className="pad"
          aria-label={label}
          data-dragging={dragging}
          data-active={active}
        >
          <div
            ref={surface}
            aria-hidden="true"
            className="pad-surface"
            data-axis={
              active === "center" ? undefined : directions[active].axis
            }
            data-increase-only={increaseOnly}
            data-fixed={fixedWeight}
          />
          {edge("up")}
          {edge("left")}
          <Button
            className="pad-center rounded-xl px-1 font-semibold"
            variant={increaseOnly ? "outline" : "default"}
            type="button"
            aria-label={`${label}, ${weightReading}, ${repsReading}`}
            aria-describedby={hintId}
            ref={grip}
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onLostPointerCapture={stopDrag}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            onContextMenu={(event) => event.preventDefault()}
            onKeyDown={(event) => {
              const direction = arrowKeys.get(event.key);
              if (!direction) return;
              event.preventDefault();
              adjust(direction);
            }}
          >
            <span className="grid text-[0.8125rem] leading-tight tabular-nums">
              <span className="text-[0.6875rem] font-normal opacity-80">
                {label}
              </span>
              {readings}
            </span>
            {dragging && (
              <span
                aria-hidden="true"
                className="pad-drag-reading"
                data-side={
                  fixedWeight ||
                  (active !== "center" && directions[active].axis === "reps")
                    ? "right"
                    : "top"
                }
              >
                {readings}
              </span>
            )}
          </Button>
          {edge("right")}
          {edge("down")}
        </fieldset>
      </div>
      <span className="sr-only" id={hintId}>
        {fixedWeight
          ? "Drag vertically or use the up and down arrow keys to adjust reps."
          : "Drag or use the arrow keys to adjust weight and reps."}
      </span>
    </div>
  );
}
