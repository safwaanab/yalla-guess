import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { get } from '../store';
import { isTouch } from '../device';
import type { Turned } from '../engine/swipe';

function measure() {
  const w = innerWidth, h = innerHeight, flip = get().settings.flip;
  const sideways = isTouch && h > w;
  const turned: Turned = sideways ? (flip ? 270 : 90) : flip ? 180 : 0;
  return { w, h, turned };
}
export function useStage() {
  const [m, setM] = useState(measure);
  useEffect(() => {
    const f = () => setM(measure());
    addEventListener('resize', f); addEventListener('orientationchange', f);
    return () => { removeEventListener('resize', f); removeEventListener('orientationchange', f); };
  }, []);
  return { ...m, remeasure: () => setM(measure()) };
}
/** Full-screen landscape area. If the phone stays in portrait, everything inside is drawn sideways. */
export function Stage({ view, cls = '', children }: { view: ReturnType<typeof useStage>; cls?: string; children: ComponentChildren }) {
  const { w, h, turned } = view, side = turned === 90 || turned === 270;
  const W = side ? h : w, H = side ? w : h;
  return <div class={`stage ${cls}`} style={{ width: `${w}px`, height: `${h}px` }}>
    <div class={`stage-in t${turned}`} style={{ width: `${W}px`, height: `${H}px`, transform: `translate(-50%, -50%) rotate(${turned}deg)`, '--u': `${Math.min(W / 844, H / 390)}px` } as any}>{children}</div>
  </div>;
}
