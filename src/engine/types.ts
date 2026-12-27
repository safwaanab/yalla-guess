export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: Level[] = ['easy', 'medium', 'hard'];

export interface Card {
  id: string;
  word: string;
  level: Level;
  arabic?: string;
  /** Shown small under a Prophet's name. */
  honorific?: string;
  meaning?: string;
  point?: string;
  /** Says whether the learning point is a quotation or our own summary. */
  pointKind?: 'summary' | 'quote';
  question?: string;
  source?: string;
  sourceUrl?: string;
  off?: boolean;
}

export interface Deck {
  id: string;
  name: string;
  blurb?: string;
  colour: string;
  icon: string;
  /** Act It Out decks: the team must not speak. */
  silent?: boolean;
  builtin?: boolean;
  edited?: boolean;
  cards: Card[];
}

export type Mark = 'correct' | 'pass' | 'unfinished';
export interface Attempt { cardId: string; deckId: string; word: string; mark: Mark; /** Why a word was left unfinished. */ why?: 'time' | 'ended' }
export interface Turn {
  player: number;
  /** Tie-breakers carry on the count: with 3 rounds, the first is 4 and the second is 5. */
  round: number;
  tiebreak: boolean;
  log: Attempt[];
  /** Points added or taken away by hand after a tie-breaker. */
  adjust?: number;
}
export interface Player { name: string; look: number; adjust: number }
export type Mode = 'quick' | 'team' | 'solo';
export type Phase = 'ready' | 'countdown' | 'play' | 'results' | 'board' | 'winner';

export interface Rules {
  secs: number;
  rounds: number;
  levels: Level[];
  penalty: 0 | 1;
  repeat: boolean;
}

/** The kind of word that comes at one point in a turn. */
export interface Kind { level: Level; deckId: string }

export interface Game {
  mode: Mode;
  players: Player[];
  deckIds: string[];
  rules: Rules;
  phase: Phase;
  turns: Turn[];
  /** The turn being played; it joins `turns` when its results are accepted. */
  live: Turn;
  card: { deckId: string; cardId: string } | null;
  leftMs: number;
  /** Players in the current tie-breaker, in playing order. */
  tie: number[];
  tieTurns: number;
  /** The kinds of word this round has brought so far, in order. Every team meets the same kinds. */
  plan?: { round: number; kinds: Kind[] };
  /** A round on the side that never touches the match: practice before it, or missed words after it. */
  side?: 'practice' | 'missed';
  /** The only cards a side round may use. */
  only?: { deckId: string; cardId: string }[];
  /** The match to go back to after a side round. */
  back?: Game;
}
