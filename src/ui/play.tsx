import { useEffect, useRef, useState } from 'preact/hooks';
import { findDeck, get, set, setGame, setting, useStore } from '../store';
import { askTilt, buzz, enterStage, isTouch, keepAwake, leaveStage, play, unlockSound } from '../device';
import { guard, go } from '../nav';
import { deal, supplyOf, undo } from '../deal';
import { acceptTurn, mark, rematch, sideRound } from '../engine/game';
import { STEPS } from '../content/practice';
import { inEdge, minTravel, readSwipe } from '../engine/swipe';
import { screenAngle, THRESHOLD, TiltReader } from '../engine/tilt';
import type { Game, Mark } from '../engine/types';
import { Art, Btn, DeckThumb, FitText, Icon, IconBtn, Star, TeamBadge } from './bits';
import { HOLD } from './art';
import { Stage, useStage } from './stage';

/** True only when play was reached through the countdown, so a refreshed page comes back paused. */
let counted = false;
export const FLASH_MS = 420;

export const practise = (g: Game) => setGame(sideRound(g, 'practice', STEPS, 90));
const who = (g: Game) => (g.mode === 'quick' ? '' : g.players[g.live.player].name);
const deckNames = (g: Game) => {
  const names = g.deckIds.map(id => findDeck(id)?.name).filter(Boolean);
  return names.length > 2 ? `${names.length} decks shuffled` : names.join(' and ');
};

/** Says why there is nothing to play, so the host knows which of the two fixes to reach for. */
const dryText = (g: Game, state: 'none' | 'used') => {
  if (state === 'none') return `There are no ${new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(g.rules.levels)} words in ${g.deckIds.length === 1 ? 'this deck' : 'these decks'}. Pick another difficulty or add a deck. Your scores are safe.`;
  return `${who(g) || 'You'} ${!who(g) || (g.mode === 'team' && /s$/i.test(who(g))) ? 'have' : 'has'} already guessed every word in ${g.deckIds.length === 1 ? 'this deck' : 'these decks'}. Add a deck or a difficulty to keep playing. Your scores are safe.`;
};

export function Ready({ g }: { g: Game }) {
  const view = useStage();
  const s = useStore().settings;
  const [tiltNo, setTiltNo] = useState(false);
  const cards = g.only?.length ?? 0, fresh = !g.side && !g.turns.length && !g.live.log.length;
  const silent = g.deckIds.length === 1 && findDeck(g.deckIds[0])?.silent;
  const { state } = supplyOf(g), dry = state !== 'ok';
  const start = async () => {
    if (supplyOf(g).state !== 'ok') return;
    unlockSound(); play('tap');
    if (s.controls !== 'swipe' && !(await askTilt()) && !tiltNo) { setTiltNo(true); return; }
    void enterStage();
    counted = false;
    setGame({ ...g, phase: 'countdown' });
  };
  const portrait = view.h > view.w;
  return <main class={`ready ${portrait ? 'tall' : ''}`}>
    <Art box="40 30 250 270" html={HOLD} cls="hold" />
    <div class="ready-text">
      <div class="ready-who">{g.mode !== 'quick' && <TeamBadge look={g.players[g.live.player].look} s={60} />}
        <div><h1>{g.side ? (g.side === 'practice' ? 'Practice round' : 'Missed words') : g.mode === 'quick' ? 'Get ready' : `${who(g)}, you’re up`}</h1>
          <p class="muted">{g.side ? `${cards} ${cards === 1 ? 'card' : 'cards'}. Nothing here is scored` : deckNames(g)}{g.mode !== 'quick' && (g.live.tiebreak ? '. Tie-breaker' : `. Round ${g.live.round} of ${g.rules.rounds}`)}</p></div></div>
      {!dry && <p class="hold-tip">{portrait && isTouch ? 'Turn the phone sideways, then hold it on your forehead with the screen facing your team.' : 'Hold the phone on your forehead with the screen facing your team.'}</p>}
      {g.mode === 'team' && g.live.round > 1 && !g.live.tiebreak && !dry && <p class="muted new-holder">Let someone new hold the phone this time.</p>}
      {silent && !dry && <p class="silent-note"><Icon n="skip" s={20} />Act it out. No talking!</p>}
      {!dry && <div class="ways"><span><b class="ok"><Icon n="down" s={32} w={4} /></b>{s.controls === 'tilt' ? 'Tilt' : 'Swipe'} down if correct</span><span><b class="no"><Icon n="up" s={32} w={4} /></b>{s.controls === 'tilt' ? 'Tilt' : 'Swipe'} up to pass</span></div>}
      {!isTouch && !dry && <p class="muted">On a keyboard: down arrow for correct, up arrow to pass, space to pause, backspace to undo.</p>}
      {tiltNo && <p role="alert" class="warn">Tilt is not available, so swipe instead. Tap start again.</p>}
      {state !== 'ok' && <p role="alert" class="warn">{g.side ? 'These words are no longer in your decks.' : dryText(g, state)}</p>}
      <div class="ready-go">{dry && g.side ? null : dry ? <><Btn class="xl" onClick={() => go('change')}>Change cards</Btn>{g.mode !== 'quick' && <Btn kind="quiet" onClick={() => setGame(acceptTurn(g))}>Skip turn</Btn>}</> : <Btn class="xl" onClick={start}>Tap to start</Btn>}{isTouch && !dry && <Btn kind="quiet" aria-pressed={s.flip} onClick={() => setting({ flip: !s.flip })}>{s.flip ? 'Flipped' : 'Flip'}</Btn>}</div>
      <div class="ready-links">{fresh && !dry && <Btn kind="link" class="try" onClick={() => practise(g)}>Practice round first</Btn>}{g.back && <Btn kind="link" onClick={() => setGame(g.back!)}>{g.side === 'practice' ? 'Skip practice' : 'Back to the results'}</Btn>}<Btn kind="link" onClick={() => go('home')}>Save and go home</Btn></div>
    </div>
  </main>;
}

export function Countdown({ g }: { g: Game }) {
  const view = useStage();
  const [n, setN] = useState(get().settings.countdown);
  useEffect(() => { keepAwake(true); return () => keepAwake(false); }, []);
  useEffect(() => {
    if (n > 0) play('count'); else play('go');
    const t = setTimeout(() => {
      if (n > 0) setN(n - 1);
      else { counted = true; setGame({ ...g, phase: 'play' }); }
    }, n > 0 ? 1000 : 600);
    return () => clearTimeout(t);
  }, [n]);
  useEffect(() => {
    const stop = () => { void leaveStage(); setGame({ ...g, phase: g.card ? 'play' : 'ready' }); };
    const hide = () => { if (document.hidden) stop(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') stop(); };
    guard.back = () => { stop(); return true; };
    document.addEventListener('visibilitychange', hide); addEventListener('keydown', key);
    return () => { guard.back = null; document.removeEventListener('visibilitychange', hide); removeEventListener('keydown', key); };
  }, []);
  return <Stage view={view} cls="count"><div class="count-in" key={n} aria-live="assertive"><Star fill="#C79A12" cls="count-star low" /><Star fill="#FFD447" cls="count-star" /><b class={n ? '' : 'go'}>{n || 'GO!'}</b></div>
    <span class="count-l">{who(g)}</span><span class="count-r">Phone up!</span></Stage>;
}

export function Play({ g }: { g: Game }) {
  const view = useStage();
  const settings = useStore().settings;
  const [left, setLeft] = useState(g.leftMs);
  const [paused, setPaused] = useState(!counted);
  const [flash, setFlash] = useState<Mark | 'time' | 'dry' | 'undone' | null>(null);
  const [drag, setDrag] = useState(0);
  // Everything the clock and the gestures need sits in refs, so a slow redraw cannot double-count.
  const live = useRef({ end: performance.now() + g.leftMs, busy: false, over: false, paused: !counted, sec: 99 });
  const L = live.current;
  const leftNow = () => (L.paused ? get().game?.leftMs ?? 0 : Math.max(0, L.end - performance.now()));

  const finish = (why: 'time' | 'dry' = 'time') => {
    if (L.over) return; L.over = true;
    const now = get().game!;
    const word = now.card && wordOf(now);
    // During the flash the next word has been dealt but nobody has seen it, so it goes back in the pack.
    let done = { ...now, leftMs: 0 };
    if (now.card && word && !L.busy) done = mark(done, 'unfinished', word, 'time');
    else if (now.card) { const k = `${now.card.deckId}/${now.card.cardId}`; set(s => ({ seen: s.seen.filter(x => x !== k) })); done = { ...done, card: null }; }
    setGame(done);
    play('end'); buzz([120, 80, 200]); setFlash(why);
    setTimeout(() => { keepAwake(false); void leaveStage(); setGame({ ...get().game!, phase: 'results' }); }, 1100);
  };
  const answer = (m: 'correct' | 'pass') => {
    if (L.busy || L.over || L.paused) return;
    const now = get().game!; if (!now.card) return;
    L.busy = true;
    const next = deal({ ...mark(now, m, wordOf(now) ?? ''), leftMs: leftNow() });
    setGame(next);
    play(m); buzz(m === 'correct' ? 40 : [20, 40, 20]); setFlash(m);
    setTimeout(() => { L.busy = false; if (L.over) return; if (next.card) setFlash(null); else finish('dry'); }, FLASH_MS);
  };
  const takeBack = () => {
    const now = get().game!;
    if (L.busy || L.over || L.paused || !now.live.log.length) return;
    L.busy = true; setGame({ ...undo(now), leftMs: leftNow() });
    play('tap'); buzz(30); setFlash('undone');
    setTimeout(() => { L.busy = false; if (!L.over) setFlash(null); }, FLASH_MS);
  };
  const pause = () => {
    if (L.over || L.paused) return;
    const ms = leftNow(); L.paused = true;
    setGame({ ...get().game!, leftMs: ms }); setLeft(ms); setPaused(true); setDrag(0); keepAwake(false);
  };
  const resume = () => { unlockSound(); void enterStage(); setGame({ ...get().game!, phase: 'countdown' }); };

  useEffect(() => {
    counted = false;
    // A page refreshed just as time ran out goes straight to the results.
    if (g.leftMs <= 0) { L.over = true; setGame({ ...g, phase: 'results' }); return; }
    if (!wordOf(get().game!)) setGame(deal({ ...get().game!, card: null }));
    if (!get().game!.card) { if (g.live.log.length) finish('dry'); else { L.over = true; void leaveStage(); setGame({ ...get().game!, phase: 'ready' }); } return; }
    if (!L.paused) { L.end = performance.now() + g.leftMs; keepAwake(true); }
    const tick = setInterval(() => {
      if (L.paused || L.over) return;
      const ms = Math.max(0, L.end - performance.now()), sec = Math.ceil(ms / 1000);
      if (sec !== L.sec) { L.sec = sec; setLeft(ms); if (sec <= 5 && sec > 0) play('tick'); }
      if (ms <= 0) finish();
    }, 50);
    const hide = () => { if (document.hidden) pause(); };
    const key = (e: KeyboardEvent) => {
      if (e.repeat || !['ArrowDown', 'ArrowUp', ' ', 'Escape', 'Backspace'].includes(e.key)) return;
      if (e.key === ' ' && L.paused && (e.target as Element)?.closest?.('button')) return;
      e.preventDefault(); unlockSound();
      if (e.key === 'ArrowDown') answer('correct'); else if (e.key === 'ArrowUp') answer('pass');
      else if (e.key === 'Backspace') takeBack(); else if (e.key === 'Escape') pause(); else L.paused ? resume() : pause();
    };
    const stop = (e: Event) => { if (!(e.target as Element)?.closest?.('.pause')) e.preventDefault(); };
    guard.back = () => { pause(); return true; };
    document.addEventListener('visibilitychange', hide); addEventListener('pagehide', pause); addEventListener('keydown', key);
    document.addEventListener('touchmove', stop, { passive: false }); document.addEventListener('gesturestart', stop); document.addEventListener('contextmenu', stop);
    document.documentElement.classList.add('playing');
    return () => {
      clearInterval(tick); guard.back = null; keepAwake(false);
      document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', pause); removeEventListener('keydown', key);
      document.removeEventListener('touchmove', stop); document.removeEventListener('gesturestart', stop); document.removeEventListener('contextmenu', stop);
      document.documentElement.classList.remove('playing');
    };
  }, []);

  const tiltLive = useRef(false);
  useEffect(() => {
    if (settings.controls === 'swipe') return;
    let reader: TiltReader | null = null;
    const f = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      tiltLive.current = true;
      const a = screenAngle(e.beta, e.gamma);
      reader ??= new TiltReader(settings.neutral || Math.max(-20, Math.min(20, a)), THRESHOLD[settings.sensitivity]);
      if (L.busy || L.paused || L.over) return;
      const t = reader.read(a); if (t) answer(t === 'down' ? 'correct' : 'pass');
    };
    addEventListener('deviceorientation', f);
    return () => removeEventListener('deviceorientation', f);
  }, [settings.controls]);

  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  const down = (e: PointerEvent) => {
    if ((e.target as Element).closest('button:not(.undo)')) return;
    if (!e.isPrimary || touch.current) { touch.current = null; setDrag(0); return; }
    if (isTouch && inEdge(e.clientX, e.clientY, { width: view.w, height: view.h })) return;
    touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const move = (e: PointerEvent) => {
    const t = touch.current; if (!t || t.id !== e.pointerId || L.busy || L.paused || L.over) return;
    if (settings.controls === 'tilt' && tiltLive.current) return;
    const short = Math.min(view.w, view.h), s = readSwipe(e.clientX - t.x, e.clientY - t.y, view.turned, short);
    if (!s) { const lean = readSwipe((e.clientX - t.x) * 3, (e.clientY - t.y) * 3, view.turned, short); setDrag(lean === 'down' ? 1 : lean === 'up' ? -1 : 0); return; }
    touch.current = null; setDrag(0); answer(s === 'down' ? 'correct' : 'pass');
  };
  const up = () => { touch.current = null; setDrag(0); };

  const deck = g.card ? findDeck(g.card.deckId) : undefined, card = deck?.cards.find(c => c.id === g.card!.cardId);
  const step = g.side === 'practice' && g.card ? STEPS.find(s => s.cardId === g.card!.cardId) : undefined;
  const secs = Math.ceil(left / 1000), points = g.live.log.filter(a => a.mark === 'correct').length;
  const cls = `play ${deck?.silent ? 'silent' : ''} ${secs <= 10 ? 'hurry' : ''}`;
  return <Stage view={view} cls={cls}>
    <div class="play-in" data-min={minTravel(Math.min(view.w, view.h))} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {deck?.silent && <div class="banner"><DeckThumb deck={deck} />Act it out. No talking!</div>}
      <div class="side"><span class="clock" role="timer" aria-label={`${secs} seconds left`}>{secs}</span><IconBtn n="pause" label="Pause" onClick={pause} /></div>
      <div class="mid"><span class={`cue ${drag < 0 ? 'on' : ''}`}><Icon n="up" s={22} />Pass</span>
        {card ? <div class="word" key={`${g.live.log.length}`}><FitText text={card.word} />{card.honorific && <span class="hon" lang="ar" dir="rtl">{card.honorific}</span>}{step && <span class="coach">{step.hint(settings.controls === 'tilt' ? 'tilt' : 'swipe')}</span>}</div>
          : <div class="word"><FitText text="No words match these decks and levels" max={0.2} /></div>}
        <span class={`cue low ${drag > 0 ? 'on' : ''}`}><Icon n="down" s={22} />Correct</span>{g.live.log.length > 0 && <Undo onUndo={takeBack} />}</div>
      <div class="side right"><span class="pts" aria-label={`${points} correct`}><Star />{points}</span>{deck && <DeckThumb deck={deck} />}</div>
      <i class="timebar" style={{ transform: `scaleX(${left / (g.rules.secs * 1000)})` }} />
    </div>
    {flash && <div class={`flash ${flash}`} role="status">{flash === 'correct' ? <><svg viewBox="0 0 100 100" aria-hidden="true"><Star fill="#16213E" /><path d="M31 51l13 13 25-27" fill="none" stroke="#16C79A" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" /></svg><b>Correct!<small>{g.side ? 'Next word' : '+1 point'}</small></b></>
      : flash === 'pass' ? <><Icon n="skip" s={200} w={3.4} /><b>Pass<small>{g.rules.penalty ? '1 point off' : 'Next word'}</small></b></> : flash === 'undone' ? <><Icon n="undo" s={200} w={3.4} /><b>Undone<small>Guess it again</small></b></> : <b class="end">{flash === 'dry' ? (g.side === 'practice' ? 'Practice done!' : 'That’s every word!') : 'Time’s up!'}</b>}</div>}
    {paused && <div class="pause" role="dialog" aria-label="Paused"><h1>Paused</h1><p>{secs} seconds left. The word is hidden until you carry on.</p>
      <div class="pause-btns"><Btn autofocus icon="play" onClick={resume}>Carry on</Btn>
        <Btn kind="gold" onClick={() => { const n = get().game!; const w = wordOf(n); void leaveStage(); setGame({ ...(n.card && w ? mark(n, 'unfinished', w, 'ended') : n), phase: 'results' }); }}>{g.side === 'practice' ? 'End practice' : 'End this turn'}</Btn>
        <Btn kind="quiet" onClick={() => { void leaveStage(); go('home'); }}>Save and go home</Btn></div></div>}
  </Stage>;
}
/** Undo needs a steady press, so a swipe that starts here still counts as a swipe and a brush does nothing. */
const HOLD_MS = 600;
function Undo({ onUndo }: { onUndo: () => void }) {
  const [on, setOn] = useState(false), t = useRef<{ x: number; y: number; timer: number } | null>(null);
  const stop = () => { if (t.current) clearTimeout(t.current.timer); t.current = null; setOn(false); };
  useEffect(() => stop, []);
  return <button type="button" class={`undo ${on ? 'on' : ''}`} aria-label="Undo last answer" style={{ '--hold': HOLD_MS + 'ms' } as any}
    onPointerDown={e => { stop(); if (!e.isPrimary) return; setOn(true); t.current = { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => { stop(); onUndo(); }, HOLD_MS) }; }}
    onPointerMove={e => { if (t.current && Math.hypot(e.clientX - t.current.x, e.clientY - t.current.y) > 8) stop(); }}
    onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop} onClick={e => { if (e.detail === 0) onUndo(); }}><Icon n="undo" s={18} />Hold to undo</button>;
}
const wordOf = (g: Game) => (g.card ? findDeck(g.card.deckId)?.cards.find(c => c.id === g.card!.cardId)?.word : undefined);
export const replay = (g: Game) => setGame(rematch(g));
