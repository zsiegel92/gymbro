export function SetProgress({
  completed,
  target,
  lifetimeMax = 0,
}: {
  completed: number;
  lifetimeMax?: number;
  target: number | undefined;
}) {
  const maximum = target ?? lifetimeMax;
  const empty = target === undefined && completed === 0;
  const extraSets = target === undefined ? 0 : Math.max(0, completed - target);
  const targetReached = target !== undefined && completed >= target;
  return (
    <span
      className={`relative isolate flex flex-wrap items-center justify-between gap-x-2 overflow-hidden rounded-md border bg-muted px-2 py-1 text-xs ${empty ? "border-dashed border-muted-foreground" : ""}`}
    >
      {maximum > 0 && completed > 0 && (
        <span
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 -z-10 ${extraSets ? "bg-teal-700/20" : targetReached ? "bg-primary/30" : "bg-primary/20"}`}
          style={{ width: `${Math.min(completed / maximum, 1) * 100}%` }}
        />
      )}
      <span className="font-semibold tabular-nums">
        {target === undefined
          ? `${completed} lifetime ${completed === 1 ? "set" : "sets"}`
          : `${completed}/${target} sets`}
      </span>
      {extraSets > 0 ? (
        <span className="font-medium text-teal-900">
          +{extraSets} extra {extraSets === 1 ? "set" : "sets"}
        </span>
      ) : (
        targetReached && <span className="font-medium">Target reached</span>
      )}
    </span>
  );
}
