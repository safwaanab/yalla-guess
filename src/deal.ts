import { allDecks, get, set } from './store';
import { acceptTurn, blockedWords } from './engine/game';
import { drawWord, supply, wordPool } from './engine/words';
import type { Game } from './engine/types';

export const poolOf = (g: Game) => wordPool(allDecks().filter(d => g.deckIds.includes(d.id)), g.rules.levels);
/** The words the player about to go could still be given. */
export const supplyOf = (g: Game) => {
  const at = g.phase === 'results' ? acceptTurn(g) : g;
  return supply(poolOf(at), blockedWords(at));
};

export function deal(g: Game): Game {
  const last = g.live.log.at(-1);
  const d = drawWord(poolOf(g), get().seen, g.rules.repeat, last ? `${last.deckId}/${last.cardId}` : null, Math.random, blockedWords(g));
  if (!d) return { ...g, card: null };
  set({ seen: d.seen });
  return { ...g, card: { deckId: d.pick.deck.id, cardId: d.pick.card.id } };
}
