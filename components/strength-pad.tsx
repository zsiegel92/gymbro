"use client";

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GripVertical,
  Lock,
  TrendingUp,
} from "lucide-react";
import {
  type CSSProperties,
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
  unavailable,
  onStep,
}: {
  direction: Direction;
  unavailable?: string | undefined;
  onStep: () => void;
}) {
  const { icon: Arrow, label, axis } = directions[direction];
  const className = `pad-step pad-${direction} h-11 w-13 flex-col gap-0 rounded-xl px-0 text-[11px] font-semibold leading-tight`;

  if (unavailable) {
    return (
      <Popover>
        <PopoverTrigger
          type="button"
          openOnHover
          aria-label={`${label} unavailable. ${unavailable}`}
          className={`${className} flex items-center justify-center text-muted-foreground`}
        >
          <span className="flex items-center gap-0.5 opacity-55">
            <Arrow className="size-3.5" aria-hidden="true" />
            <Lock className="size-2.5" aria-hidden="true" />
          </span>
          Weight
        </PopoverTrigger>
        <PopoverContent aria-label={label} initialFocus={false}>
          {unavailable}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <Button
      variant="ghost"
      type="button"
      className={className}
      aria-label={label}
      onClick={onStep}
    >
      <Arrow />
      {axis === "weight" ? "Weight" : "Reps"}
    </Button>
  );
}

function EdgePreview({
  direction,
  current,
  step,
  extra,
}: {
  direction: Direction;
  current: number;
  step: (start: number, direction: number) => number;
  extra: number;
}) {
  const { sign, axis } = directions[direction];
  const next = step(current, sign);
  if (next === current) return null;

  const extension = [];
  let previous = next;
  for (let index = 1; index <= extra; index++) {
    const number = step(previous, sign);
    if (number === previous) break;
    const style: CSSProperties & { "--index": number } = { "--index": index };
    extension.push(
      <span className="pad-beyond" key={number} style={style}>
        {number}
      </span>,
    );
    previous = number;
  }
  return (
    <div aria-hidden="true" className={`pad-edge pad-${direction}`}>
      <strong>{next}</strong>
      <span>{axis === "weight" ? "Weight" : "Reps"}</span>
      {extension}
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
  const [room, setRoom] = useState({ left: 0, right: 0 });
  const [offset, setOffset] = useState<{
    direction: Direction | "center";
    x: number;
    y: number;
  } | null>(null);
  const dragging = offset !== null;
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
  const surface = useRef<HTMLDivElement>(null);
  const count = Number.isFinite(previewCount)
    ? Math.max(0, Math.floor(previewCount))
    : 2;
  const active = offset?.direction ?? "center";

  function extraValues(direction: Direction) {
    const limit = active === direction ? count : Math.max(0, count - 1);
    if (direction === "left" || direction === "right") {
      return clamp(room[direction], 0, limit);
    }
    return limit;
  }

  function edge(direction: Direction) {
    const { axis, sign } = directions[direction];
    if (increaseOnly && sign < 0) return null;
    return (
      <>
        <Step
          direction={direction}
          unavailable={
            axis === "weight" && fixedWeight ? weightHint : undefined
          }
          onStep={() => adjust(direction)}
        />
        {dragging && (
          <EdgePreview
            direction={direction}
            current={value[axis]}
            step={steps[axis]}
            extra={extraValues(direction)}
          />
        )}
      </>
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
    setOffset(null);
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
    const bounds = event.currentTarget.getBoundingClientRect();
    const pad = surface.current?.getBoundingClientRect();
    if (pad) {
      const inset = 8 - clamp(140 - pad.width / 2, 0, 14);
      setRoom({
        left: Math.floor((pad.left + inset) / 40),
        right: Math.floor(
          (document.documentElement.clientWidth - pad.right + inset) / 40,
        ),
      });
    }
    drag.current = {
      x: bounds.left + bounds.width / 2,
      y: bounds.top + bounds.height / 2,
      direction: 0,
      vertical: false,
      progress: 0,
      speed: 0,
    };
    setOffset({ x: 0, y: 0, direction: "center" });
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
    setOffset({
      direction: strokeDirection(vertical, direction),
      x: vertical ? 0 : travel,
      y: vertical ? -travel : 0,
    });
    start.speed = 1.6 + 8 * clamp(Math.abs(travel) / 76, 0, 1) ** 2;
    if (direction !== start.direction || vertical !== start.vertical) {
      start.vertical = vertical;
      start.direction = direction;
      start.progress = 0;
      resetProgress();
    }
  }

  return (
    <div className="@container relative grid w-full max-w-80 min-w-0 justify-items-center">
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
          data-axis={active === "center" ? undefined : directions[active].axis}
          data-increase-only={increaseOnly}
          data-fixed={fixedWeight}
        />
        {edge("up")}
        {edge("left")}
        <Button
          className="pad-center gap-2.5 rounded-xl px-2 font-semibold"
          variant={increaseOnly ? "outline" : "default"}
          type="button"
          aria-label={label}
          aria-describedby={hintId}
          style={
            offset
              ? {
                  translate: `clamp(calc(-1 * var(--grip-limit)), ${offset.x * 0.65}px, var(--grip-limit)) ${clamp(offset.y * 0.65, -26, 26)}px`,
                }
              : undefined
          }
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
          {dragging ? (
            <span className="grid gap-0.5 text-sm leading-tight tabular-nums">
              {!fixedWeight && <span>{value.weight} weight</span>}
              <span>{value.reps} reps</span>
            </span>
          ) : (
            <>
              {increaseOnly ? <TrendingUp /> : <GripVertical />}
              <span className="grid text-left leading-tight">
                {label}
                <span
                  aria-hidden="true"
                  className="text-[0.6875rem] font-normal opacity-80"
                >
                  {fixedWeight ? "Drag for reps" : "Hold & drag"}
                </span>
              </span>
            </>
          )}
        </Button>
        {edge("right")}
        {edge("down")}
      </fieldset>
      <span className="sr-only" id={hintId}>
        {fixedWeight
          ? "Drag vertically or use the up and down arrow keys to adjust reps."
          : "Drag or use the arrow keys to adjust weight and reps."}
      </span>
    </div>
  );
}
