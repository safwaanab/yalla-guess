import type { Card, Deck, Level } from './types';

export interface Pick { deck: Deck; card: Card }

/** Every word that can come up with these decks and levels. */
export function wordPool(decks: Deck[], levels: Level[]): Pick[] {
  return decks.flatMap(deck => deck.cards
    .filter(card => !card.off && levels.includes(card.level))
    .map(card => ({ deck, card })));
}

/** Why a player can or cannot be given a word: there are words, nothing matches the decks and levels, or they have had them all. */
export type Supply = { open: number; total: number; state: 'ok' | 'none' | 'used' };
export function supply(pool: Pick[], blocked: Set<string>): Supply {
  const open = pool.filter(p => !blocked.has(wordKey(p.card.word))).length;
  return { open, total: pool.length, state: open ? 'ok' : pool.length ? 'used' : 'none' };
}

export const wordKey = (word: string) => word.trim().toLowerCase();
export const seenKey = (p: Pick) => `${p.deck.id}/${p.card.id}`;

/**
 * Draws the next word. A word is not repeated until every word in the pool has been seen.
 * Words in `blocked` never come up; null means there is nothing left to draw.
 * A level is chosen first, then a word, so a mix of levels stays balanced.
 */
export function drawWord(pool: Pick[], seen: string[], repeat: boolean, last: string | null, rand: () => number = Math.random, blocked: Set<string> = new Set()):
  { pick: Pick; seen: string[] } | null {
  pool = pool.filter(p => !blocked.has(wordKey(p.card.word)));
  if (!pool.length) return null;
  const seenSet = new Set(seen);
  let options = repeat ? pool : pool.filter(p => !seenSet.has(seenKey(p)));
  let nextSeen = seen;
  if (!options.length) {
    const mine = new Set(pool.map(seenKey));
    nextSeen = seen.filter(k => !mine.has(k));
    options = pool;
  }
  if (options.length > 1 && last) options = options.filter(p => seenKey(p) !== last);
  const levels = [...new Set(options.map(p => p.card.level))];
  const level = levels[Math.floor(rand() * levels.length)];
  const list = options.filter(p => p.card.level === level);
  const pick = list[Math.floor(rand() * list.length)];
  const key = seenKey(pick);
  return { pick, seen: nextSeen.includes(key) ? nextSeen : [...nextSeen, key] };
}
