export function captureMediaDismiss(dx: number, dy: number, touches: number) {
  return touches === 1 && dy > 18 && dy > Math.abs(dx) * 1.5;
}
export function commitMediaDismiss(dy: number, vy: number) {
  return dy > 100 || (dy > 35 && vy > 0.8);
}
