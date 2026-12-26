import { get } from './store';

/* ---- sound: every effect is generated here, so there are no audio files ---- */
let ctx: AudioContext | null = null;
export function unlockSound() {
  try {
    ctx ??= new (window.AudioContext ?? (window as any).webkitAudioContext)();
    if (ctx.state !== 'running') void ctx.resume();
  } catch { ctx = null; }
}
function note(freq: number, at: number, len: number, type: OscillatorType = 'triangle', vol = 0.25, slideTo?: number) {
  if (!ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.03);
}
const FX = {
  tap: () => note(420, 0, 0.07, 'triangle', 0.14, 300),
  count: () => { note(392, 0, 0.18); note(784, 0, 0.12, 'sine', 0.1); },
  go: () => { note(523, 0, 0.12); note(784, 0.09, 0.32); note(1046, 0.09, 0.3, 'sine', 0.12); },
  correct: () => { note(659, 0, 0.11); note(988, 0.08, 0.26); note(1318, 0.08, 0.2, 'sine', 0.1); },
  pass: () => note(330, 0, 0.24, 'sawtooth', 0.1, 150),
  tick: () => note(1175, 0, 0.06, 'square', 0.08),
  end: () => { note(294, 0, 0.2, 'square', 0.13); note(220, 0.2, 0.55, 'square', 0.13); },
  win: () => [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => note(f, i * 0.11, i === 6 ? 0.7 : 0.16)),
};
export function play(name: keyof typeof FX) {
  if (!get().settings.sound || !ctx) return;
  try { FX[name](); } catch { /* sound is a bonus, never a blocker */ }
}

export const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;
export function buzz(pattern: number | number[]) {
  if (canVibrate && get().settings.vibrate) navigator.vibrate(pattern);
}

/* ---- screen: keep awake, full screen, landscape ---- */
let lock: any = null, wantLock = false;
async function takeLock() {
  if (!wantLock || lock || document.visibilityState !== 'visible') return;
  try { lock = await (navigator as any).wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } catch { lock = null; }
}
document.addEventListener('visibilitychange', takeLock);
export function keepAwake(on: boolean) {
  wantLock = on && get().settings.awake;
  if (wantLock) void takeLock(); else { void lock?.release?.(); lock = null; }
}
export const isTouch = matchMedia('(pointer: coarse)').matches;
export const isInstalled = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as any).standalone === true;
export const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export async function enterStage() {
  if (!isTouch) return;
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); } catch { /* not offered on this device */ }
  try { await (screen.orientation as any)?.lock?.('landscape'); } catch { /* the game turns itself instead */ }
}
export async function leaveStage() {
  try { screen.orientation?.unlock?.(); } catch { /* nothing locked */ }
  try { if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* already out */ }
}

/* ---- tilt ---- */
/** Built with VITE_TRIAL=1 for preview pages, where files, sensors and installing are blocked. */
export const TRIAL = !!import.meta.env.VITE_TRIAL;
export const hasTilt = !TRIAL && 'DeviceOrientationEvent' in window && isTouch;
export async function askTilt(): Promise<boolean> {
  if (!hasTilt) return false;
  const ask = (DeviceOrientationEvent as any).requestPermission;
  if (typeof ask !== 'function') return true;
  try { return (await ask()) === 'granted'; } catch { return false; }
}

/* ---- files ---- */
export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
/** Opens the phone's share menu with the file. Returns false if sharing files is not possible here. */
export async function shareFile(name: string, text: string, type: string, title: string): Promise<boolean> {
  const file = new File([text], name, { type });
  if (!navigator.canShare?.({ files: [file] })) return false;
  try { await navigator.share({ files: [file], title }); return true; }
  catch (e) { return (e as Error).name === 'AbortError'; }
}

/* ---- install ---- */
let prompt: any = null;
export const onInstallable = new Set<() => void>();
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; onInstallable.forEach(f => f()); });
export const canInstall = () => !!prompt;
export async function install() { const p = prompt; prompt = null; await p?.prompt(); onInstallable.forEach(f => f()); }
export const protectStorage = () => { void navigator.storage?.persist?.().catch(() => false); };
