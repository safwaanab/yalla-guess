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
export function tieScore(g: Game, player: number): number {
  return g.turns.filter(t => t.player === player && t.tiebreak).reduce((n, t) => n + turnScore(t.log, g.rules.penalty), 0);
}
export const correctTotal = (g: Game, player: number) =>
  g.turns.filter(t => t.player === player).reduce((n, t) => n + count(t.log, 'correct'), 0);

export interface Rank { player: number; score: number; tie: number; place: number }
export function ranking(g: Game): Rank[] {
  const rows = g.players.map((_, player) => ({ player, score: score(g, player), tie: tieScore(g, player), place: 1 }));
  rows.sort((a, b) => b.score - a.score || b.tie - a.tie || a.player - b.player);
  rows.forEach((r, i) => {
    const up = rows[i - 1];
    r.place = up && up.score === r.score && up.tie === r.tie ? up.place : i + 1;
  });
  return rows;
}
export const leaders = (g: Game) => ranking(g).filter(r => r.place === 1).map(r => r.player);

const mainTurns = (g: Game) => g.turns.filter(t => !t.tiebreak).length;
export const roundsDone = (g: Game) => Math.floor(mainTurns(g) / g.players.length);
export const mainDone = (g: Game) => mainTurns(g) >= g.rules.rounds * g.players.length;

/** Who plays next, or null when the game (or the current tie-breaker) is over. */
export function nextTurn(g: Game): Turn | null {
  const n = mainTurns(g);
  if (!mainDone(g)) return emptyTurn(n % g.players.length, Math.floor(n / g.players.length) + 1);
  if (g.tieTurns < g.tie.length) return emptyTurn(g.tie[g.tieTurns], g.rules.rounds + 1, true);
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

export function rematch(g: Game): Game {
  return newGame(g.mode, g.players, g.deckIds, g.rules);
}
