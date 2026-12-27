import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { play, unlockSound } from '../device';
import { go } from '../nav';
import { brand } from '../brand';
import { DECK_ART, ICONS, MARK, SHADE, TEAM_LOOKS } from './art';
import type { Deck } from '../engine/types';

const raw = (h: string) => ({ dangerouslySetInnerHTML: { __html: h } });
export const Icon = ({ n, s = 24, w = 3 }: { n: string; s?: number; w?: number }) =>
  <svg class="ic" aria-hidden="true" width={s} height={s} viewBox="0 0 24 24"><path d={ICONS[n]} fill="none" stroke="currentColor" stroke-width={w} stroke-linecap="round" stroke-linejoin="round" /></svg>;
export const Art = ({ box, html, cls = '', fit = 'meet' }: { box: string; html: string; cls?: string; fit?: 'meet' | 'slice' }) =>
  <svg class={cls} aria-hidden="true" viewBox={box} preserveAspectRatio={`xMidYMid ${fit}`} {...raw(html)} />;

const starPts = (r = 0.765) => Array.from({ length: 16 }, (_, i) => { const k = i % 2 ? 44 * r : 44, a = (Math.PI * i) / 8; return `${(50 + k * Math.sin(a)).toFixed(1)},${(50 - k * Math.cos(a)).toFixed(1)}`; }).join(' ');
export const STAR = starPts();
export const Star = ({ cls = '', fill = 'currentColor' }: { cls?: string; fill?: string }) =>
  <svg class={cls} aria-hidden="true" viewBox="0 0 100 100"><polygon points={STAR} fill={fill} stroke={fill} stroke-width="6" stroke-linejoin="round" /></svg>;

export const Logo = ({ big = false }: { big?: boolean }) =>
  <span class={big ? 'logo big' : 'logo'}><Art box="0 0 112 122" html={MARK} cls="mark" /><span class="words" aria-hidden="true"><span>{brand.logo[0]}</span><span>{brand.logo[1]}</span></span></span>;

export const TeamBadge = ({ look, s = 48 }: { look: number; s?: number }) => {
  const t = TEAM_LOOKS[look % TEAM_LOOKS.length];
  return <span class="badge" style={{ width: `${s}px`, height: `${s}px`, background: t.colour }}><Art box="0 0 48 48" html={t.art} /></span>;
};
export const deckArt = (icon: string) => DECK_ART[icon] ? { box: '0 0 160 130', html: DECK_ART[icon] } : { box: '-28 -14 104 76', html: TEAM_LOOKS.find(t => t.name === icon)?.art ?? TEAM_LOOKS[2].art };
export const DeckThumb = ({ deck, cls = '' }: { deck: Pick<Deck, 'colour' | 'icon'>; cls?: string }) =>
  <span class={`thumb ${cls}`} style={{ background: SHADE[deck.colour] ?? deck.colour }}><Art {...deckArt(deck.icon)} fit="slice" /></span>;

type BtnProps = Omit<ButtonHTMLAttributes, 'icon' | 'type'> & { type?: 'button' | 'submit' } & { kind?: 'go' | 'gold' | 'coral' | 'quiet' | 'link'; icon?: string; children?: ComponentChildren };
export function Btn({ kind = 'go', icon, children, class: c, onClick, type = 'button', ...p }: BtnProps) {
  return <button type={type} class={`btn ${kind} ${c ?? ''}`} {...p} onClick={(e: any) => { unlockSound(); play('tap'); (onClick as any)?.(e); }}>{icon && <Icon n={icon} s={22} />}{children !== undefined && <span>{children}</span>}</button>;
}
export function IconBtn({ n, label, onClick, disabled, class: c = '' }: { n: string; label: string; onClick: () => void; disabled?: boolean; class?: string }) {
  return <button type="button" class={`ibtn ${c}`} aria-label={label} disabled={disabled} onClick={() => { unlockSound(); play('tap'); onClick(); }}><Icon n={n} /></button>;
}
export function Page({ title, back, right, foot, children, cls = '' }: { title: string; back?: string | (() => void); right?: ComponentChildren; foot?: ComponentChildren; children: ComponentChildren; cls?: string }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus({ preventScroll: true }); }, [title]);
  return <main class={`page ${cls}`}>
    <header class="bar">{back !== undefined && <IconBtn n="back" label="Back" onClick={() => (typeof back === 'function' ? back() : go(back))} />}<h1 ref={h} tabIndex={-1}>{title}</h1>{right}</header>
    <div class="body">{children}</div>
    {foot && <footer class="foot">{foot}</footer>}
  </main>;
}
export function Seg<T extends string | number>({ label, options, value, onPick, hint }: { label: string; options: [T, string][]; value: T | T[]; onPick: (v: T) => void; hint?: string }) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return <fieldset class="field"><legend>{label}</legend><div class="seg">{options.map(([v, t]) =>
    <button type="button" key={v} aria-pressed={on(v)} onClick={() => { unlockSound(); play('tap'); onPick(v); }}>{t}</button>)}</div>{hint && <small>{hint}</small>}</fieldset>;
}
export function Switch({ label, on, set, hint, disabled }: { label: string; on: boolean; set: (v: boolean) => void; hint?: string; disabled?: boolean }) {
  return <label class={`switch ${disabled ? 'dim' : ''}`}><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={e => { unlockSound(); play('tap'); set(e.currentTarget.checked); }} /><i aria-hidden="true" /></label>;
}
export function Stepper({ label, hint, value, min, max, step = 1, set }: { label: string; hint?: string; value: number; min: number; max: number; step?: number; set: (n: number) => void }) {
  return <div class="stepper" role="group" aria-label={label}><span>{label}{hint && <small>{hint}</small>}</span>
    <IconBtn n="minus" label={`Lower ${label.toLowerCase()}`} disabled={value <= min} onClick={() => set(Math.max(min, value - step))} /><output aria-live="polite">{value}</output>
    <IconBtn n="plus" label={`Raise ${label.toLowerCase()}`} disabled={value >= max} onClick={() => set(Math.min(max, value + step))} /></div>;
}
/** A stepper whose number can also be typed. Whatever is typed settles on the nearest step inside the range. */
export function NumberStepper({ label, hint, value, min, max, step, set }: { label: string; hint?: string; value: number; min: number; max: number; step: number; set: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null), id = useId();
  const snap = (n: number) => Math.min(max, Math.max(min, Math.round(n / step) * step));
  const typed = (t: string) => { t = t.replace(/\D/g, '').slice(0, 3); setText(t); if (+t >= min && +t <= max) set(snap(+t)); };
  const settle = () => { if (text) set(snap(+text)); setText(null); };
  const move = (by: number) => { setText(null); set(Math.min(max, Math.max(min, by > 0 ? (Math.floor(value / step) + 1) * step : (Math.ceil(value / step) - 1) * step))); };
  return <div class="stepper" role="group" aria-label={label}><label for={id}>{label}{hint && <small>{hint}</small>}</label>
    <IconBtn n="minus" label={`Lower ${label.toLowerCase()}`} disabled={value <= min} onClick={() => move(-1)} />
    <input id={id} class="num" type="text" inputMode="numeric" autocomplete="off" enterkeyhint="done" value={text ?? String(value)} onFocus={e => e.currentTarget.select()} onInput={e => typed(e.currentTarget.value)} onBlur={settle} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    <IconBtn n="plus" label={`Raise ${label.toLowerCase()}`} disabled={value >= max} onClick={() => move(1)} /></div>;
}
/** A dialog that keeps focus inside and closes with Escape or a tap outside. */
export function Sheet({ title, onClose, children, cls = '' }: { title: string; onClose: () => void; children: ComponentChildren; cls?: string }) {
  const r = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { const d = r.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={r} class={`sheet ${cls}`} aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === r.current) onClose(); }}>
    <div class="sheet-in"><div class="sheet-top"><h2>{title}</h2><IconBtn n="close" label="Close" onClick={onClose} /></div>{children}</div></dialog>;
}
export function Ask({ title, text, yes, no = 'Cancel', safe, onYes, onNo }: { title: string; text: string; yes: string; no?: string; /** Makes the button that keeps things the bright one. */ safe?: boolean; onYes: () => void; onNo: () => void }) {
  return <Sheet title={title} onClose={onNo}><p>{text}</p><div class="two"><Btn kind={safe ? 'go' : 'quiet'} onClick={onNo}>{no}</Btn><Btn kind={safe ? 'quiet' : 'coral'} onClick={onYes}>{yes}</Btn></div></Sheet>;
}
/** Sets text as large as its box allows, without splitting a word. */
export function FitText({ text, max = 0.5 }: { text: string; max?: number }) {
  const box = useRef<HTMLDivElement>(null), span = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const b = box.current, s = span.current; if (!b || !s) return;
      const W = b.clientWidth, H = b.clientHeight; if (!W || !H) return;
      let lo = 14, hi = Math.max(16, H * max);
      for (let i = 0; i < 11; i++) { const mid = (lo + hi) / 2; s.style.fontSize = mid + 'px'; if (s.scrollWidth <= W && s.offsetHeight <= H) lo = mid; else hi = mid; }
      s.style.fontSize = Math.floor(lo) + 'px';
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(box.current!);
    let live = true; void document.fonts?.ready.then(() => live && fit());
    return () => { live = false; ro.disconnect(); };
  }, [text, max]);
  return <div class="fit" ref={box}><div ref={span}>{text}</div></div>;
}
