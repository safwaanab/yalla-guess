export type Turned = 0 | 90 | 180 | 270;
export type Swipe = 'down' | 'up';

/** Converts movement on the glass into movement as the players see it, when the game is drawn turned. */
export function unturn(dx: number, dy: number, turned: Turned): [number, number] {
  switch (turned) {
    case 90: return [dy, -dx];
    case 180: return [-dx, -dy];
    case 270: return [-dy, dx];
    default: return [dx, dy];
  }
}

export interface SwipeArea { width: number; height: number }

/** A swipe that begins this close to the edge may belong to the phone's own menus. */
export const EDGE = 16;
export const inEdge = (x: number, y: number, a: SwipeArea) => x < EDGE || y < EDGE || x > a.width - EDGE || y > a.height - EDGE;

/** Distance a finger must travel: a clear movement on any phone, without needing a long one. */
export const minTravel = (shortSide: number) => Math.max(40, Math.min(80, shortSide * 0.13));

export function readSwipe(dx: number, dy: number, turned: Turned, shortSide: number): Swipe | null {
  const [x, y] = unturn(dx, dy, turned);
  if (Math.abs(y) < minTravel(shortSide) || Math.abs(y) < Math.abs(x) * 1.3) return null;
  return y > 0 ? 'down' : 'up';
}
