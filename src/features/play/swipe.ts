export const SWIPE_THRESHOLD = 60;

export interface Point {
  x: number;
  y: number;
}

/**
 * Horizontal swipe → 'next' (finger moves left) or 'prev' (moves right).
 * Ignored when shorter than the threshold or mostly vertical (scrolling).
 */
export function detectSwipe(start: Point, end: Point, threshold = SWIPE_THRESHOLD): 'next' | 'prev' | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.abs(dx) < threshold) return null;
  if (Math.abs(dy) > Math.abs(dx) * 0.6) return null;
  return dx < 0 ? 'next' : 'prev';
}
