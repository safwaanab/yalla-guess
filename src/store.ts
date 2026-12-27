import { useEffect, useState } from 'preact/hooks';
import { BUILTIN } from './content';
import { PRACTICE } from './content/practice';
import type { Deck, Game, Level } from './engine/types';
import type { Sensitivity } from './engine/tilt';

export interface Settings {
  secs: number; countdown: number; rounds: number; levels: Level[]; controls: 'swipe' | 'tilt' | 'both';
  sound: boolean; vibrate: boolean; learn: boolean; penalty: 0 | 1; repeat: boolean; reduced: boolean; awake: boolean;
  sensitivity: Sensitivity; neutral: number; flip: boolean;
}
export interface State {
  settings: Settings;
  /** Custom decks, plus edited copies of built-in ones (same id as the original). */
  decks: Record<string, Deck>;
  order: string[];
  picked: string[];
  teams: { name: string; look: number }[];
  players: { name: string; look: number }[];
  seen: string[];
  game: Game | null;
  noticeSeen: boolean;
}

const KEY = 'yalla-guess:v1';
const prefersLess = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const defaults = (): State => ({
  settings: { secs: 60, countdown: 3, rounds: 3, levels: ['easy', 'medium'], controls: 'swipe', sound: true, vibrate: true, learn: true, penalty: 0, repeat: false, reduced: prefersLess, awake: true, sensitivity: 'medium', neutral: 0, flip: false },
  decks: {}, order: [], picked: ['family'],
  teams: [{ name: 'Lanterns', look: 0 }, { name: 'Crescents', look: 1 }],
  players: [{ name: 'Player 1', look: 0 }, { name: 'Player 2', look: 1 }],
  seen: [], game: null, noticeSeen: false,
});

function read(): State {
  const base = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return base;
    return { ...base, ...saved, settings: { ...base.settings, ...saved.settings } };
  } catch { return base; }
}

let state = read();
const listeners = new Set<() => void>();
export let saveFailed = false;

export const get = () => state;
export function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  try { localStorage.setItem(KEY, JSON.stringify(state)); saveFailed = false; } catch { saveFailed = true; }
  listeners.forEach(f => f());
}
export const setting = (patch: Partial<Settings>) => set(s => ({ settings: { ...s.settings, ...patch } }));
export const setGame = (game: Game | null) => set({ game });

export function useStore(): State {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump(n => n + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  return state;
}

export function wipe() {
  try { localStorage.removeItem(KEY); } catch { /* nothing saved */ }
  state = defaults();
  listeners.forEach(f => f());
}

export function allDecks(s: State = state): Deck[] {
  const built = BUILTIN.map(d => s.decks[d.id] ?? d);
  return [...built, ...s.order.map(id => s.decks[id]).filter(Boolean)];
}
export const findDeck = (id: string) => allDecks().find(d => d.id === id) ?? PRACTICE.find(d => d.id === id);
export const findCard = (deckId: string, cardId: string) => findDeck(deckId)?.cards.find(c => c.id === cardId);

export function saveDeck(d: Deck) {
  set(s => ({
    decks: { ...s.decks, [d.id]: d.builtin ? { ...d, edited: true } : d },
    order: d.builtin || s.order.includes(d.id) ? s.order : [...s.order, d.id],
  }));
}
export function removeDeck(id: string) {
  set(s => {
    const decks = { ...s.decks }; delete decks[id];
    return { decks, order: s.order.filter(x => x !== id), picked: s.picked.filter(x => x !== id || BUILTIN.some(b => b.id === id)) };
  });
}
export function restoreBuiltins() {
  set(s => ({ decks: Object.fromEntries(s.order.map(id => [id, s.decks[id]])) }));
}
