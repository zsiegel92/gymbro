export const neutralRadius = 40;
const engage = neutralRadius + 10;

export function padMotion(
  x: number,
  y: number,
  previous: { vertical: boolean; direction: number },
) {
  const vertical = Math.abs(y) > Math.abs(x);
  const distance = vertical ? y : x;
  const cross = Math.abs(vertical ? x : y);
  const direction = Math.sign(distance);
  const continuing =
    vertical === previous.vertical && direction === previous.direction;

  // Leave a neutral corridor through diagonal turns, even beyond the center.
  const threshold = continuing ? neutralRadius : engage;
  const alignment = continuing ? 0.85 : 0.7;
  if (
    Math.abs(distance) <= threshold ||
    cross > Math.abs(distance) * alignment
  ) {
    return { vertical: previous.vertical, direction: 0, travel: 0 };
  }
  return { vertical, direction, travel: distance - direction * neutralRadius };
}
