import { wordKey } from './words';
import type { Attempt, Game, Mark, Mode, Player, Rules, Turn } from './types';

const emptyTurn = (player: number, round: number, tiebreak = false): Turn => ({ player, round, tiebreak, log: [] });

export function newGame(mode: Mode, players: Pick<Player, 'name' | 'look'>[], deckIds: string[], rules: Rules): Game {
  return {
    mode, deckIds,
    players: players.map(p => ({ name: p.name, look: p.look, adjust: 0 })),
    rules: mode === 'quick' ? { ...rules, rounds: 1 } : rules,
    phase: 'ready', turns: [], live: emptyTurn(0, 1), card: null, leftMs: rules.secs * 1000, tie: [], tieTurns: 0,
  };
}

export function turnScore(log: Attempt[], penalty: number): number {
  return log.reduce((n, a) => n + (a.mark === 'correct' ? 1 : a.mark === 'pass' ? -penalty : 0), 0);
}
export const count = (log: Attempt[], mark: Mark) => log.filter(a => a.mark === mark).length;
export function accuracy(log: Attempt[]): number | null {
  const right = count(log, 'correct'), all = right + count(log, 'pass');
  return all ? Math.round((right / all) * 100) : null;
}

/** Main-game score. Tie-breaker points are kept separate so totals stay honest. */
export function score(g: Game, player: number): number {
  return g.players[player].adjust + g.turns.filter(t => t.player === player && !t.tiebreak)
    .reduce((n, t) => n + turnScore(t.log, g.rules.penalty), 0);
}

/** Every tie-breaker in the order it was played, as points for each player who has had a turn in it. */
export function tieBreaks(g: Game): Map<number, number>[] {
  const all: { round: number; points: Map<number, number> }[] = [];
  for (const t of g.turns.filter(t => t.tiebreak)) {
    let last = all.at(-1);
    if (!last || last.round !== t.round || last.points.has(t.player)) all.push(last = { round: t.round, points: new Map() });
    last.points.set(t.player, turnScore(t.log, g.rules.penalty) + (t.adjust ?? 0));
  }
  return all.map(b => b.points);
}
/** Splits players who are level, best first. A tie-breaker only counts between them if all of them played it. */
function split(level: number[], breaks: Map<number, number>[]): number[][] {
  const at = level.length > 1 ? breaks.findIndex(b => level.every(p => b.has(p))) : -1;
  if (at < 0) return [level];
  const points = [...new Set(level.map(p => breaks[at].get(p)!))].sort((a, b) => b - a);
  return points.flatMap(n => split(level.filter(p => breaks[at].get(p) === n), breaks.slice(at + 1)));
}

export interface Rank { player: number; score: number; place: number; /** Points in their latest tie-breaker, when it still matters. */ tie: number | null }
export function ranking(g: Game): Rank[] {
  const scores = g.players.map((_, p) => score(g, p)), breaks = tieBreaks(g), rows: Rank[] = [];
  for (const n of [...new Set(scores)].sort((a, b) => b - a)) {
    const level = scores.flatMap((s, p) => (s === n ? [p] : []));
    for (const group of split(level, breaks)) {
      const place = rows.length + 1;
      for (const player of group) rows.push({ player, score: n, place, tie: level.length > 1 ? breaks.filter(b => b.has(player)).at(-1)?.get(player) ?? null : null });
    }
  }
  return rows;
}
/** How a tie-breaker settled first place, or null if the regular rounds did. */
export function decider(g: Game): { score: number; level: number; points: number[] } | null {
  const [top] = ranking(g); let level = g.players.flatMap((_, p) => (score(g, p) === top.score ? [p] : []));
  const teams = level.length; let points: number[] | null = null;
  for (const b of tieBreaks(g)) {
    if (level.length < 2 || !level.every(p => b.has(p))) continue;
    points = level.map(p => b.get(p)!).sort((x, y) => y - x);
    level = level.filter(p => b.get(p) === points![0]);
  }
  return points && level.length === 1 ? { score: top.score, level: teams, points } : null;
}
export const leaders = (g: Game) => ranking(g).filter(r => r.place === 1).map(r => r.player);

/** Points in each regular round so far; null for a round this player has not played yet. */
export const roundScores = (g: Game, player: number): (number | null)[] => Array.from({ length: g.rules.rounds }, (_, i) => {
  const t = g.turns.find(t => !t.tiebreak && t.player === player && t.round === i + 1);
  return t ? turnScore(t.log, g.rules.penalty) : null;
});
/** Turns still to play in this round or tie-breaker, counting the one under way. */
export const turnsLeft = (g: Game) => (g.live.tiebreak ? g.tie.length - g.tieTurns : g.players.length - (mainTurns(g) % g.players.length));
/** Roughly how many words a match gets through: one every eight seconds, and never fewer than four a turn. */
export const wordsNeeded = (turns: number, secs: number) => turns * Math.max(4, Math.ceil(secs / 8));

export const mainTurns = (g: Game) => g.turns.filter(t => !t.tiebreak).length;
export const mainDone = (g: Game) => mainTurns(g) >= g.rules.rounds * g.players.length;

/** Who plays next, or null when the game (or the current tie-breaker) is over. */
export function nextTurn(g: Game): Turn | null {
  const n = mainTurns(g);
  if (!mainDone(g)) return emptyTurn(n % g.players.length, Math.floor(n / g.players.length) + 1);
  if (g.tieTurns < g.tie.length) {
    const last = Math.max(g.rules.rounds, ...g.turns.filter(t => t.tiebreak).map(t => t.round));
    return emptyTurn(g.tie[g.tieTurns], g.tieTurns ? last : last + 1, true);
  }
  return null;
}

/**
 * Words this player cannot be given now. Nobody meets a word twice in one turn, and a team never
 * scores the same word twice in a game. Quick Play with "Repeat words" switched on is the exception.
 */
export function blockedWords(g: Game): Set<string> {
  if (g.mode === 'quick' && g.rules.repeat) return new Set();
  const scored = g.turns.filter(t => t.player === g.live.player).flatMap(t => t.log.filter(a => a.mark === 'correct'));
  return new Set([...g.live.log, ...scored].map(a => wordKey(a.word)));
}

export function mark(g: Game, m: Mark, word: string, why?: Attempt['why']): Game {
  if (!g.card) return g;
  return { ...g, card: null, live: { ...g.live, log: [...g.live.log, { ...g.card, word, mark: m, ...(why && { why }) }] } };
}

/** Takes back the last answer and puts its word on screen again. The word that was showing goes back in the pack. */
export function undoLast(g: Game): Game {
  const last = g.live.log.at(-1);
  return last ? { ...g, card: { deckId: last.deckId, cardId: last.cardId }, live: { ...g.live, log: g.live.log.slice(0, -1) } } : g;
}

export function regrade(g: Game, index: number, m: Mark): Game {
  return { ...g, live: { ...g.live, log: g.live.log.map((a, i) => (i === index ? { ...a, mark: m } : a)) } };
}

/** Accepts the results on screen and moves to the scoreboard or the winner. */
export function acceptTurn(g: Game): Game {
  const tieTurns = g.tieTurns + (g.live.tiebreak ? 1 : 0);
  const done: Game = { ...g, turns: [...g.turns, g.live], tieTurns, card: null };
  const next = nextTurn(done);
  return next ? { ...done, live: next, leftMs: g.rules.secs * 1000, phase: 'board' } : { ...done, phase: 'winner' };
}

export function startTiebreak(g: Game): Game {
  const next: Game = { ...g, tie: leaders(g), tieTurns: 0 };
  return { ...next, live: nextTurn(next)!, leftMs: g.rules.secs * 1000, phase: 'ready' };
}

export function adjust(g: Game, player: number, by: number): Game {
  return { ...g, players: g.players.map((p, i) => (i === player ? { ...p, adjust: p.adjust + by } : p)) };
}

/** Corrects a player's latest tie-breaker turn, leaving their score from the regular rounds alone. */
export function adjustTie(g: Game, player: number, by: number): Game {
  const at = g.turns.reduce((n, t, i) => (t.tiebreak && t.player === player ? i : n), -1);
  return { ...g, turns: g.turns.map((t, i) => (i === at ? { ...t, adjust: (t.adjust ?? 0) + by } : t)) };
}

/** True when starting something else would throw away a match, finished or not, or a Quick Play turn under way. */
export const worthKeeping = (g: Game | null): boolean => !!g && (g.back ? worthKeeping(g.back) : g.mode === 'quick' ? g.phase !== 'results' && g.live.log.length > 0 : g.turns.length + g.live.log.length > 0);

/** Every word passed or left unfinished in a match, once each. */
export function missedWords(g: Game): Pick<Attempt, 'cardId' | 'deckId' | 'word'>[] {
  const logs = [...g.turns, ...(g.phase === 'results' ? [g.live] : [])].flatMap(t => t.log), found = new Map<string, Attempt>();
  for (const a of logs) if (a.mark !== 'correct' && !found.has(wordKey(a.word))) found.set(wordKey(a.word), a);
  return [...found.values()];
}
/** Starts a round on the side. The match waits, unchanged, in `back`. */
export function sideRound(g: Game, side: 'practice' | 'missed', only: { deckId: string; cardId: string }[], secs: number): Game {
  const deckIds = [...new Set(only.map(c => c.deckId))];
  return { ...newGame('quick', [{ name: 'You', look: 0 }], deckIds, { secs, rounds: 1, levels: ['easy', 'medium', 'hard'], penalty: 0, repeat: false }), side, only: only.map(c => ({ deckId: c.deckId, cardId: c.cardId })), back: g.back ?? g };
}

export function rematch(g: Game): Game {
  return newGame(g.mode, g.players, g.deckIds, g.rules);
}
