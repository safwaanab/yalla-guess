import { allDecks, findCard, findDeck, get, set } from './store';
import { acceptTurn, blockedWords, turnsLeft, undoLast } from './engine/game';
import { drawFair, drawWord, supply, wordKey, wordPool } from './engine/words';
import type { Game } from './engine/types';

export const poolOf = (g: Game) => (g.only ? g.only.flatMap(c => { const deck = findDeck(c.deckId), card = findCard(c.deckId, c.cardId); return deck && card ? [{ deck, card }] : []; }) : wordPool(allDecks().filter(d => g.deckIds.includes(d.id)), g.rules.levels));
/** The words the player about to go could still be given. */
export const supplyOf = (g: Game) => {
  const at = g.phase === 'results' ? acceptTurn(g) : g;
  return supply(poolOf(at), blockedWords(at));
};

export function deal(g: Game): Game {
  if (g.mode !== 'quick') {
    const kinds = g.plan?.round === g.live.round ? g.plan.kinds : [];
    const used = new Set([...g.turns, g.live].flatMap(t => t.log.map(a => `${a.deckId}/${a.cardId}`)));
    const d = drawFair(poolOf(g), get().seen, { blocked: blockedWords(g), used, kinds, at: g.live.log.length, turns: turnsLeft(g) });
    if (!d) return { ...g, card: null };
    set({ seen: d.seen });
    return { ...g, card: { deckId: d.pick.deck.id, cardId: d.pick.card.id }, plan: { round: g.live.round, kinds: d.kinds } };
  }
  if (g.side) {
    // Practice goes in order. Missed words are shuffled. Neither one uses up words from the pack.
    const blocked = blockedWords(g), pool = poolOf(g).filter(p => !blocked.has(wordKey(p.card.word)));
    const p = pool[g.side === 'practice' ? 0 : Math.floor(Math.random() * pool.length)];
    return { ...g, card: p ? { deckId: p.deck.id, cardId: p.card.id } : null };
  }
  const last = g.live.log.at(-1);
  const d = drawWord(poolOf(g), get().seen, g.rules.repeat, last ? `${last.deckId}/${last.cardId}` : null, Math.random, blockedWords(g));
  if (!d) return { ...g, card: null };
  set({ seen: d.seen });
  return { ...g, card: { deckId: d.pick.deck.id, cardId: d.pick.card.id } };
}

/** Undoes the last answer, and returns the unread word on screen to the pack. */
export function undo(g: Game): Game {
  if (g.card && !g.side) { const k = `${g.card.deckId}/${g.card.cardId}`; set(s => ({ seen: s.seen.filter(x => x !== k) })); }
  return undoLast(g);
}
