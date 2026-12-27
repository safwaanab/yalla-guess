// The optional practice round. These are everyday words, kept apart from the approved decks and never scored.
import type { Deck } from '../engine/types';

const card = (id: string, word: string) => ({ id, word, level: 'easy' as const });
export const PRACTICE: Deck[] = [
  { id: 'practice', name: 'Practice', colour: '#53B8FF', icon: 'Stars', cards: [card('p1', 'Umbrella'), card('p2', 'Volcano'), card('p4', 'Banana')] },
  { id: 'practice-act', name: 'Practice', colour: '#FFD447', icon: 'act', silent: true, cards: [card('p3', 'Brushing your teeth'), card('p5', 'Riding a bike')] },
];
/** Cards in the order they come up, with what the team should try. */
export const STEPS = [
  { deckId: 'practice', cardId: 'p1', hint: (move: string) => `Give clues. When they guess it, ${move} down.` },
  { deckId: 'practice', cardId: 'p2', hint: (move: string) => `Too hard? ${move[0].toUpperCase() + move.slice(1)} up to pass.` },
  { deckId: 'practice-act', cardId: 'p3', hint: () => 'Gold means act it out in silence.' },
  { deckId: 'practice', cardId: 'p4', hint: () => 'Your turn. Give clues, no rhymes.' },
  { deckId: 'practice-act', cardId: 'p5', hint: () => 'Last one. Act it out.' },
];
