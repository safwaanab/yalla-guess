import { useEffect, useState } from 'preact/hooks';
// Small in-memory router that also drives the phone's Back button.
let route = 'home';
const subs = new Set<() => void>();
/** Lets a screen take over the Back button. Return true if it was handled. */
export const guard: { back: null | (() => boolean) } = { back: null };
const push = (r: string, replace = false) => { try { history[replace ? 'replaceState' : 'pushState']({ r }, ''); } catch { /* sandboxed */ } };
export function go(r: string, replace = false) {
  if (r === route) return;
  route = r; push(r, replace); subs.forEach(f => f()); scrollTo(0, 0);
}
export function startNav() {
  push(route, true);
  addEventListener('popstate', e => {
    if (guard.back?.()) { push(route); return; }
    const to = (e.state as any)?.r ?? 'home';
    // Back out of a game always lands on the home screen, where the saved game is waiting.
    if (route === 'game' && to !== 'home') push(route = 'home', true); else route = to;
    subs.forEach(f => f()); scrollTo(0, 0);
  });
}
export function useRoute() {
  const [r, setR] = useState(route);
  useEffect(() => { const f = () => setR(route); subs.add(f); f(); return () => { subs.delete(f); }; }, []);
  return r;
}
