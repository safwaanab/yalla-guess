/** Angle of the screen from upright, in degrees: positive faces the ceiling, negative faces the floor. */
export function screenAngle(beta: number, gamma: number): number {
  const r = Math.PI / 180;
  return Math.asin(Math.max(-1, Math.min(1, Math.cos(beta * r) * Math.cos(gamma * r)))) / r;
}
export type Sensitivity = 'low' | 'medium' | 'high';
export const THRESHOLD: Record<Sensitivity, number> = { low: 50, medium: 38, high: 27 };

/** Fires once per tilt, then waits for the phone to come back upright. */
export class TiltReader {
  private armed = true;
  constructor(public neutral: number, private threshold: number) {}
  read(angle: number): 'down' | 'up' | null {
    const d = angle - this.neutral;
    if (!this.armed) { if (Math.abs(d) < this.threshold * 0.45) this.armed = true; return null; }
    if (Math.abs(d) < this.threshold) return null;
    this.armed = false;
    return d < 0 ? 'down' : 'up';
  }
}
