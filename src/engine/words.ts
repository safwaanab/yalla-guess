import type { Card, Deck, Kind, Level } from './types';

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

export interface FairDraw {
  /** Words this team cannot have now. */
  blocked: Set<string>;
  /** Cards that have already come up in this match, for anyone. */
  used: Set<string>;
  /** The round's kinds so far, and the place in that list this word is for. */
  kinds: Kind[]; at: number;
  /** Turns still to come this round, counting this one. */
  turns: number;
}
/**
 * Draws a word for a match. The first team to reach the nth word of a round settles its level and deck,
 * and every other team gets the same kind for their nth word, so nobody is dealt a harder or more active turn.
 * A kind is only settled when there are enough cards left for the teams still to play, if any kind has that many.
 */
export function drawFair(pool: Pick[], seen: string[], f: FairDraw, rand: () => number = Math.random): { pick: Pick; seen: string[]; kinds: Kind[] } | null {
  const free = pool.filter(p => !f.blocked.has(wordKey(p.card.word)));
  if (!free.length) return null;
  const seenSet = new Set(seen);
  let fresh = free.filter(p => !seenSet.has(seenKey(p)));
  if (!fresh.length) {
    // Everything has been seen, so start again, keeping back words from this match while others are left.
    const mine = new Set(pool.map(seenKey)), unused = free.filter(p => !f.used.has(seenKey(p)));
    fresh = unused.length ? unused : free;
    seen = seen.filter(k => !mine.has(k) || (unused.length > 0 && f.used.has(k)));
  }
  let kind = f.kinds[f.at], kinds = f.kinds;
  if (!kind) {
    const stock = new Map<string, Kind & { n: number }>();
    for (const p of fresh) { const k = `${p.card.level}/${p.deck.id}`, s = stock.get(k); if (s) s.n++; else stock.set(k, { level: p.card.level, deckId: p.deck.id, n: 1 }); }
    const all = [...stock.values()], most = Math.max(...all.map(k => k.n)), enough = all.filter(k => k.n >= Math.min(f.turns, most));
    const times = (l: Level) => kinds.filter(k => k.level === l).length, least = Math.min(...enough.map(k => times(k.level)));
    const levels = [...new Set(enough.map(k => k.level))].filter(l => times(l) === least), level = levels[Math.floor(rand() * levels.length)];
    const list = enough.filter(k => k.level === level); let n = rand() * list.reduce((t, k) => t + k.n, 0);
    const got = list.find(k => (n -= k.n) < 0) ?? list[list.length - 1];
    kind = { level, deckId: got.deckId }; kinds = [...kinds, kind];
  }
  const silent = !!pool.find(p => p.deck.id === kind.deckId)?.deck.silent, same = (p: Pick) => !!p.deck.silent === silent, level = (p: Pick) => p.card.level === kind.level;
  // If the exact kind has run out, stay as close as possible: talking or acting first, then difficulty.
  const list = [(p: Pick) => level(p) && p.deck.id === kind.deckId, (p: Pick) => level(p) && same(p), same, level, () => true].map(t => fresh.filter(t)).find(l => l.length)!;
  const pick = list[Math.floor(rand() * list.length)], key = seenKey(pick);
  return { pick, seen: seen.includes(key) ? seen : [...seen, key], kinds };
}
