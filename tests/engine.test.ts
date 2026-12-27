import { describe, expect, it } from 'vitest';
import { acceptTurn, accuracy, adjust, adjustTie, blockedWords, decider, leaders, mark, missedWords, newGame, nextTurn, ranking, regrade, roundScores, score, sideRound, startTiebreak, turnsLeft, undoLast, worthKeeping } from '../src/engine/game';
import { drawFair, drawWord, seenKey, supply, wordPool } from '../src/engine/words';
import { readSwipe, unturn, inEdge } from '../src/engine/swipe';
import { screenAngle, TiltReader } from '../src/engine/tilt';
import { parseCsv, pasteWords, readDeckFile, toCsv, toJson } from '../src/engine/deckfile';
import { BUILTIN } from '../src/content';
import type { Deck, Game, Kind, Mark, Rules } from '../src/engine/types';

const rules: Rules = { secs: 60, rounds: 3, levels: ['easy', 'medium', 'hard'], penalty: 0, repeat: false };
const play = (g: Game, marks: Mark[]) => marks.reduce((s, m, i) => mark({ ...s, card: { deckId: 'd', cardId: 'c' + i } }, m, 'w'), g);
const team = (n: number, r = rules) => newGame('team', Array.from({ length: n }, (_, i) => ({ name: 'T' + i, look: i })), ['d'], r);
const deck = (id: string, n: number): Deck => ({ id, name: id, colour: '#fff', icon: 'star', cards: Array.from({ length: n }, (_, i) => ({ id: 'c' + i, word: id + i, level: (['easy', 'medium', 'hard'] as const)[i % 3] })) });

describe('turns', () => {
  for (const n of [2, 3, 5, 8]) it(`gives ${n} teams equal turns in order`, () => {
    let g = team(n); const order: number[] = [];
    while (g.phase !== 'winner') { order.push(g.live.player); g = acceptTurn(play(g, ['correct'])); }
    expect(order).toHaveLength(n * 3);
    expect(order).toEqual(Array.from({ length: n * 3 }, (_, i) => i % n));
    expect(leaders(g)).toHaveLength(n);
  });
  it('quick play is one turn', () => { const g = newGame('quick', [{ name: '', look: 0 }], ['d'], rules); expect(acceptTurn(g).phase).toBe('winner'); });
});
describe('scores', () => {
  it('counts, penalises, regrades and adjusts', () => {
    let g = play(team(2, { ...rules, penalty: 1 }), ['correct', 'correct', 'pass', 'unfinished']);
    g = regrade(g, 1, 'pass'); g = acceptTurn(g);
    expect(score(g, 0)).toBe(-1);
    expect(score(adjust(g, 0, 3), 0)).toBe(2);
  });
  it('accuracy ignores the unfinished word', () => {
    expect(accuracy(play(team(2), ['correct', 'correct', 'correct', 'pass', 'unfinished']).live.log)).toBe(75);
    expect(accuracy([])).toBeNull();
  });
  it('settles a tie without changing totals', () => {
    let g = team(3, { ...rules, rounds: 1 });
    g = acceptTurn(play(g, ['correct'])); g = acceptTurn(play(g, [])); g = acceptTurn(play(g, ['correct']));
    expect(leaders(g)).toEqual([0, 2]);
    g = startTiebreak(g); expect(g.live.player).toBe(0);
    g = acceptTurn(play(g, ['correct'])); expect(g.phase).toBe('board'); expect(nextTurn(g)!.player).toBe(2);
    g = acceptTurn(play(g, ['correct', 'correct']));
    expect(g.phase).toBe('winner'); expect(leaders(g)).toEqual([2]); expect(ranking(g).map(r => r.score)).toEqual([1, 1, 0]);
    let t = team(2, { ...rules, rounds: 1 }); t = acceptTurn(acceptTurn(t));
    t = startTiebreak(t); t = acceptTurn(acceptTurn(t)); expect(leaders(t)).toHaveLength(2);
    t = startTiebreak(t); t = acceptTurn(play(t, ['correct'])); t = acceptTurn(t); expect(leaders(t)).toEqual([0]);
  });
});
describe('tie-breakers', () => {
  const one = { ...rules, rounds: 1 };
  const run = (g: Game, ...turns: number[]) => turns.reduce((s, n) => acceptTurn(play(s, Array(n).fill('correct'))), g);
  it('keeps the regular score apart from the tie-breaker score', () => {
    const g = run(startTiebreak(run(team(2, one), 5, 5)), 1, 2);
    expect(leaders(g)).toEqual([1]); expect(decider(g)).toEqual({ score: 5, level: 2, points: [2, 1] });
    expect(ranking(g).map(r => [r.score, r.tie])).toEqual([[5, 2], [5, 1]]);
  });
  it('drops the tie-breaker when a correction means the regular rounds were never level', () => {
    const g = adjust(run(startTiebreak(run(team(2, one), 5, 5)), 1, 2), 0, 1);
    expect(leaders(g)).toEqual([0]); expect(decider(g)).toBeNull(); expect(ranking(g).every(r => r.tie === null)).toBe(true);
  });
  it('asks for a new tie-breaker when a correction brings in a team that did not play the last one', () => {
    let g = adjust(run(startTiebreak(run(team(3, one), 5, 5, 4)), 1, 2), 2, 1);
    expect(leaders(g)).toEqual([0, 1, 2]); expect(decider(g)).toBeNull();
    g = run(startTiebreak(g), 0, 1, 3); expect(leaders(g)).toEqual([2]); expect(decider(g)).toEqual({ score: 5, level: 3, points: [3, 1, 0] });
  });
  it('recalculates when the tie-breaker itself is corrected', () => {
    const g = run(startTiebreak(run(team(2, one), 5, 5)), 1, 2);
    expect(leaders(adjustTie(g, 0, 1))).toEqual([0, 1]); expect(leaders(adjustTie(g, 0, 2))).toEqual([0]); expect(score(adjustTie(g, 0, 2), 0)).toBe(5);
  });
  it('shows only the last of several tie-breakers, and reads games saved before they were numbered', () => {
    let g = run(startTiebreak(run(startTiebreak(run(team(2, one), 3, 3)), 2, 2)), 0, 1);
    expect(decider(g)!.points).toEqual([1, 0]);
    g = { ...g, turns: g.turns.map(t => (t.tiebreak ? { ...t, round: 2 } : t)) };
    expect(decider(g)!.points).toEqual([1, 0]); expect(leaders(g)).toEqual([1]);
  });
});
describe('keeping progress', () => {
  it('knows which games would be a loss', () => {
    expect(worthKeeping(null)).toBe(false); expect(worthKeeping(team(2))).toBe(false);
    expect(worthKeeping(play(team(2), ['pass']))).toBe(true);
    let g = team(2, { ...rules, rounds: 1 }); g = acceptTurn(acceptTurn(g)); expect(g.phase).toBe('winner'); expect(worthKeeping(g)).toBe(true);
  });
  it('tells an empty level from a used-up deck', () => {
    const d = deck('d', 2), all = wordPool([d], ['easy', 'medium']);
    expect(supply(wordPool([d], ['hard']), new Set()).state).toBe('none');
    expect(supply(all, new Set(['d0', 'd1']))).toEqual({ open: 0, total: 2, state: 'used' });
    expect(supply(all, new Set(['d0']))).toEqual({ open: 1, total: 2, state: 'ok' });
  });
});
describe('words', () => {
  it('shows every word once before any repeat, across turns', () => {
    const pool = wordPool([deck('a', 20), deck('b', 13)], ['easy', 'medium', 'hard']); let seen: string[] = [], last: string | null = null; const got: string[] = [];
    for (let i = 0; i < 66; i++) { const d = drawWord(pool, seen, false, last)!; seen = d.seen; last = seenKey(d.pick); got.push(last); }
    expect(new Set(got.slice(0, 33)).size).toBe(33); expect(new Set(got.slice(33)).size).toBe(33);
    for (let i = 1; i < got.length; i++) expect(got[i]).not.toBe(got[i - 1]);
  });
  it('respects levels and switched-off words', () => {
    const d = deck('a', 9); d.cards[0].off = true;
    expect(wordPool([d], ['easy']).map(p => p.card.id)).toEqual(['c3', 'c6']);
    expect(drawWord([], [], false, null)).toBeNull();
  });
});
describe('approved decks', () => {
  it('hold the number of cards the teacher approved', () => {
    expect(Object.fromEntries(BUILTIN.map(d => [d.id, d.cards.length]))).toEqual({ prophets: 51, places: 41, worship: 50, family: 39, act: 25, objects: 35 });
  });
  it('have a meaning on every card, and a source link beside every learning point', () => {
    for (const c of BUILTIN.flatMap(d => d.cards)) expect([c.word, !!c.meaning, !!c.point]).toEqual([c.word, true, /^https:/.test(c.sourceUrl ?? '') && !!c.source]);
  });
  it('never repeat a word across decks', () => {
    const w = BUILTIN.flatMap(d => d.cards.map(c => c.word.toLowerCase())); expect(new Set(w).size).toBe(w.length);
  });
});
describe('no farming', () => {
  const pool = wordPool([deck('d', 2)], ['easy', 'medium', 'hard']);
  const draw = (g: Game) => drawWord(pool, [], false, null, Math.random, blockedWords(g));
  const answer = (g: Game, m: Mark = 'correct') => { const p = draw(g)!.pick; return mark({ ...g, card: { deckId: p.deck.id, cardId: p.card.id } }, m, p.card.word); };
  it('runs out after each word has come up once in a turn, even after a pass', () => {
    const g = answer(answer(team(2, { ...rules, repeat: true })), 'pass');
    expect(draw(g)).toBeNull();
  });
  it('never lets a team score a word twice in a game, but gives every team the same chance', () => {
    let g = acceptTurn(answer(answer(team(2))));
    expect(draw(g)).not.toBeNull();
    g = acceptTurn(answer(answer(g), 'pass'));
    expect(g.live.player).toBe(0); expect(draw(g)).toBeNull();
    g = acceptTurn(g); expect(draw(g)).not.toBeNull();
    g = answer(g); expect(draw(g)).toBeNull();
  });
  it('counts the same word in two decks as one', () => {
    const twice = wordPool([deck('d', 1), { ...deck('d', 1), id: 'e' }], ['easy']); const g = mark({ ...team(2), card: { deckId: 'd', cardId: twice[0].card.id } }, 'correct', twice[0].card.word);
    expect(drawWord(twice, [], false, null, Math.random, blockedWords(g))).toBeNull();
  });
  it('allows repeats in Quick Play when they are switched on', () => {
    const g = newGame('quick', [{ name: '', look: 0 }], ['d'], { ...rules, repeat: true });
    expect(draw(answer(answer(g)))).not.toBeNull();
  });
  it('records why a word was left', () => {
    const g = { ...team(2), card: { deckId: 'd', cardId: 'c0' } }; expect(mark(g, 'unfinished', 'w', 'ended').live.log[0].why).toBe('ended');
  });
});
describe('fair dealing', () => {
  // Plays whole matches the way the app does, with teams of different speeds.
  const match = (decks: Deck[], levels: Rules['levels'], teams: number, rounds: number, speed: (t: number) => number, seen: string[] = []) => {
    let g = team(teams, { ...rules, rounds, levels }), kinds: Kind[] = []; const pool = wordPool(decks, levels), got = Array.from({ length: teams }, () => [] as string[]), at: string[][][] = [];
    while (g.phase !== 'winner') {
      if (!g.turns.length || g.live.round !== g.turns.at(-1)!.round) kinds = [];
      const row: string[] = [];
      for (let i = 0; i < speed(g.live.player); i++) {
        const used = new Set([...g.turns, g.live].flatMap(t => t.log.map(a => `${a.deckId}/${a.cardId}`)));
        const d = drawFair(pool, seen, { blocked: blockedWords(g), used, kinds, at: g.live.log.length, turns: turnsLeft(g) }); if (!d) break;
        seen = d.seen; kinds = d.kinds; const { deck: dk, card } = d.pick; row.push(`${card.level}${dk.silent ? ' act' : ''}`); got[g.live.player].push(seenKey(d.pick));
        g = mark({ ...g, card: { deckId: dk.id, cardId: card.id } }, 'correct', card.word);
      }
      (at[g.live.round - 1] ??= []).push(row); g = acceptTurn(g);
    }
    return { got, at };
  };
  it('gives every team the same difficulty and the same acting cards at each point of a round', () => {
    for (let n = 0; n < 20; n++) {
      const { at, got } = match(BUILTIN, ['easy', 'medium', 'hard'], 4, 3, t => 5 + t);
      for (const round of at) for (const row of round) expect(row.slice(0, 5)).toEqual(round[0].slice(0, 5));
      expect(new Set(got.flat()).size).toBe(got.flat().length);
    }
  });
  it('mixes the chosen levels evenly', () => {
    const { at } = match(BUILTIN, ['easy', 'medium'], 2, 3, () => 8);
    for (const row of at.flat()) expect(row.filter(k => k.startsWith('easy'))).toHaveLength(4);
  });
  it('still gives everyone a word when cards run short, and no team scores one twice', () => {
    const { got } = match([deck('d', 7)], ['easy', 'medium', 'hard'], 3, 2, () => 3);
    for (const t of got) { expect(t).toHaveLength(6); expect(new Set(t).size).toBe(6); }
  });
  it('uses up the pack before anything comes round again', () => {
    const { got } = match([deck('d', 30)], ['easy', 'medium', 'hard'], 3, 2, () => 5);
    expect(new Set(got.flat()).size).toBe(30);
  });
});
describe('undo and rounds', () => {
  it('puts the last word back on screen and drops its mark', () => {
    const g = undoLast(play(team(2), ['correct', 'pass'])); expect(g.card).toEqual({ deckId: 'd', cardId: 'c1' }); expect(g.live.log.map(a => a.mark)).toEqual(['correct']);
    expect(undoLast(team(2))).toEqual(team(2));
  });
  it('lists each round, and the rounds add up to the total', () => {
    let g = team(2); g = acceptTurn(play(g, ['correct', 'correct'])); g = acceptTurn(play(g, ['pass'])); g = acceptTurn(play(g, ['correct']));
    expect(roundScores(g, 0)).toEqual([2, 1, null]); expect(roundScores(g, 1)).toEqual([0, null, null]); expect(score(g, 0)).toBe(3);
  });
});
describe('missed words and practice', () => {
  const one = (g: Game, word: string, m: Mark) => mark({ ...g, card: { deckId: 'd', cardId: word } }, m, word);
  it('collects passed and unfinished words from every round once', () => {
    let g = team(2, { ...rules, rounds: 1 }); g = acceptTurn(one(one(one(g, 'A', 'pass'), 'B', 'correct'), 'C', 'unfinished')); g = acceptTurn(one(one(g, 'a', 'unfinished'), 'D', 'pass'));
    expect(missedWords(g).map(a => a.word)).toEqual(['A', 'C', 'D']);
  });
  it('keeps the match untouched while a side round is played', () => {
    const g = acceptTurn(play(team(2), ['correct'])); let s = sideRound(g, 'practice', [{ deckId: 'x', cardId: '1' }], 90); s = one(s, '1', 'correct');
    expect(s.back).toBe(g); expect(worthKeeping(s)).toBe(true); expect(sideRound(s, 'practice', [], 90).back).toBe(g); expect(worthKeeping(sideRound(team(2), 'practice', [], 90))).toBe(false);
  });
});
describe('swipes', () => {
  it('reads direction however the game is turned', () => {
    expect(readSwipe(5, 90, 0, 390)).toBe('down'); expect(readSwipe(5, -90, 0, 390)).toBe('up');
    expect(readSwipe(-90, 5, 90, 390)).toBe('down'); expect(readSwipe(90, 5, 270, 390)).toBe('down'); expect(readSwipe(0, -90, 180, 390)).toBe('down');
    expect(unturn(1, 2, 0)).toEqual([1, 2]);
  });
  it('ignores small, sideways and edge movement', () => {
    expect(readSwipe(0, 25, 0, 390)).toBeNull(); expect(readSwipe(100, 80, 0, 390)).toBeNull(); expect(inEdge(200, 5, { width: 800, height: 390 })).toBe(true);
  });
});
describe('tilt', () => {
  it('knows up from down and needs a return to neutral', () => {
    expect(screenAngle(0, 0)).toBeCloseTo(90); expect(screenAngle(90, 0)).toBeCloseTo(0); expect(screenAngle(0, -90)).toBeCloseTo(0); expect(screenAngle(180, 0)).toBeCloseTo(-90);
    const t = new TiltReader(0, 38);
    expect([0, -20, -50, -60, -30, -5, 45].map(a => t.read(a))).toEqual([null, null, 'down', null, null, null, 'up']);
  });
});
describe('deck files', () => {
  const d: Deck = { id: 'x', name: 'Week, "1"', colour: '#111111', icon: 'star', silent: true, cards: [{ id: '1', word: 'Say "salam", then sit', level: 'hard', arabic: 'سلام', meaning: 'Two\nlines'.replace('\n', ' '), off: true }, { id: '2', word: 'Cousin', level: 'easy', sourceUrl: 'https://quran.com/4/1' }] };
  const strip = (x: Deck) => ({ ...x, id: '', cards: x.cards.map(c => ({ ...c, id: '' })) });
  it('survives a round trip in both formats', () => {
    for (const t of [toCsv(d), toJson(d)]) expect(strip(readDeckFile(t, 'f', ['#111111'], ['star']))).toEqual(strip(d));
  });
  it('takes a plain list and refuses rubbish', () => {
    expect(readDeckFile('Nani\nDada\n', 'my-words.txt', ['#1'], ['s']).cards).toHaveLength(2);
    expect(() => readDeckFile('{bad', 'x', ['#1'], ['s'])).toThrow(); expect(() => readDeckFile('', 'x', ['#1'], ['s'])).toThrow();
    expect(readDeckFile('[{"word":"a","sourceUrl":"javascript:alert(1)"}]', 'x', ['#1'], ['s']).cards[0].sourceUrl).toBeUndefined();
  });
  it('pastes without duplicates', () => { expect(pasteWords('A\n\n a \nB', 'easy', [{ id: '', word: 'b', level: 'easy' }]).map(c => c.word)).toEqual(['A']); expect(parseCsv('a,"b\n""c"""\n')).toEqual([['a', 'b\n"c"']]); });
});
