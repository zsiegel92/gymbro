export function workoutDetailPath(pathname: string, workoutId?: string) {
  if (!workoutId) return pathname;
  return `${pathname}?${new URLSearchParams({ workoutId })}`;
}
