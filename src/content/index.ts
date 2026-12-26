// Built-in decks. To add a category: put a JSON file in ./decks and list it here in the order it should appear.
// Cards whose `approval` is not "approved" never reach the game.
import type { Card, Deck } from '../engine/types';
import prophets from './decks/prophets.json';
import places from './decks/places.json';
import worship from './decks/worship.json';
import family from './decks/family.json';
import act from './decks/act.json';
import objects from './decks/objects.json';

type RawCard = Card & { approval?: string };
const load = (raw: unknown): Deck => {
  const d = raw as Omit<Deck, 'cards'> & { cards: RawCard[] };
  return { ...d, builtin: true, cards: d.cards.filter(c => c.approval === 'approved') };
};
export const BUILTIN: Deck[] = [prophets, places, worship, family, act, objects].map(load);
