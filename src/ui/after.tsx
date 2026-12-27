import { useEffect, useState } from 'preact/hooks';
import { findCard, findDeck, setGame, useStore } from '../store';
import { play } from '../device';
import { go } from '../nav';
import { acceptTurn, accuracy, adjust, adjustTie, count, decider, leaders, mainTurns, missedWords, nextTurn, ranking, regrade, roundScores, sideRound, startTiebreak, turnScore } from '../engine/game';
import type { Attempt, Game, Mark } from '../engine/types';
import { Art, Ask, Btn, DeckThumb, Icon, IconBtn, Page, Seg, Sheet, Star, TeamBadge } from './bits';
import { practise, replay } from './play';
import { TROPHY } from './art';

const LOOK: Record<Mark, [string, string, string]> = { correct: ['ok', 'check', 'Correct'], pass: ['no', 'skip', 'Passed'], unfinished: ['un', 'dots', 'Not counted'] };
const MARKS: Mark[] = ['correct', 'pass', 'unfinished'];
const said = (a: Attempt) => (a.mark !== 'unfinished' ? LOOK[a.mark][2] : a.why === 'time' ? 'Time ran out' : a.why === 'ended' ? 'Turn ended' : 'Not counted');
const praise = (n: number) => (n === 0 ? 'Good try' : n < 4 ? 'Nice one' : n < 8 ? 'Great round' : 'MashaAllah, brilliant');
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** Asks before a match is wiped. Cancelling leaves everything as it was. */
const AskRestart = ({ g, done, onNo }: { g: Game; done?: boolean; onNo: () => void }) =>
  <Ask title={done ? 'Play again from the start?' : 'Restart the match?'} text={`${done ? 'This starts a new match and clears these results.' : 'Every score and round so far will be cleared.'} It cannot be undone.`} yes={done ? 'New match' : 'Restart'} no="Keep scores" safe onNo={onNo} onYes={() => replay(g)} />;

export function Results({ g }: { g: Game }) {
  const s = useStore().settings;
  const [open, setOpen] = useState<number | null>(null), [ask, setAsk] = useState(false);
  const log = g.live.log, right = count(log, 'correct'), passes = count(log, 'pass'), acc = accuracy(log);
  const me = g.players[g.live.player], after = acceptTurn(g), next = after.phase === 'winner' ? null : after.live;
  const name = g.mode === 'quick' ? '' : `, ${me.name}`;
  if (g.side === 'practice') return <Page title="You’re ready!" cls="results onescreen" foot={<><Btn class="wide" onClick={() => setGame(g.back!)}>{g.back!.mode === 'quick' ? 'Start the game' : 'Start the match'}</Btn><Btn kind="link" onClick={() => practise(g)}>Practise again</Btn></>}>
    <div class="score-top"><div class="burst"><Star fill="#FFD447" /><p><b>{right}</b>correct</p></div><div class="score-side"><p><b>{passes}</b> {passes === 1 ? 'pass' : 'passes'}</p></div></div>
    <p>That was only practice, so it does not count. Pass the phone to whoever goes first.</p></Page>;
  return <Page title={`${praise(right)}${name}!`} cls="results onescreen"
    foot={g.side ? <><Btn class="wide" onClick={() => setGame(g.back!)}>Back to the results</Btn><Btn kind="link" onClick={() => playMissed(g, g.only!)}>Play them again</Btn></> : <>{g.mode === 'quick'
      ? <Btn class="wide" onClick={() => replay(g)}>Play again</Btn>
      : <Btn class="wide" onClick={() => setGame(next ? { ...after, phase: 'ready' } : after)}>{next ? `Next: ${g.players[next.player].name}` : 'See who won'}</Btn>}
      {g.mode !== 'quick' && !next ? <div class="two last"><Btn kind="link" onClick={() => setAsk(true)}>Restart match</Btn><Btn kind="quiet" onClick={() => go('home')}>Home</Btn></div>
        : <div class={`three ${!next && missedWords(g).length ? 'four' : ''}`}>{!next && missedWords(g).length > 0 && <Btn kind="quiet" onClick={() => go('missed')}>Missed words</Btn>}{next ? <Btn kind="quiet" onClick={() => setGame(after)}>Scores</Btn> : <Btn kind="quiet" onClick={() => go('setup')}>Options</Btn>}
          <Btn kind="quiet" onClick={() => go(g.mode === 'quick' ? 'decks' : 'change')}>Change deck</Btn><Btn kind="quiet" onClick={() => go('home')}>Home</Btn></div>}</>}>
    <div class="score-top"><div class="burst"><Star fill="#FFD447" /><p><b>{right}</b>correct</p></div>
      <div class="score-side"><p><b>{passes}</b> {passes === 1 ? 'pass' : 'passes'}</p>{acc !== null && <p><b>{acc}%</b> accuracy</p>}{g.rules.penalty > 0 && <p><b>{turnScore(log, 1)}</b> {Math.abs(turnScore(log, 1)) === 1 ? 'point' : 'points'}</p>}</div></div>
    {log.length ? <div class="words-side"><p class="muted tip"><Icon n="book" s={20} />{s.learn ? 'Learn about a word, or tap its mark to fix it' : 'Tap a mark to fix a mistake'}</p>
      <ul class="words">{log.map((a, i) => <li key={i}>{s.learn && <button type="button" class="info" aria-label={`Learn about ${a.word}`} onClick={() => setOpen(i)}><Icon n="book" s={22} /></button>}
        <span class="w">{a.word}<small>{said(a)}</small></span>
        <span class="fix" role="group" aria-label={`Answer for ${a.word}`}>{MARKS.map(m => <button type="button" key={m} class={LOOK[m][0]} aria-label={m === 'unfinished' ? 'Don’t count' : LOOK[m][2]} title={m === 'unfinished' ? 'Don’t count' : LOOK[m][2]} aria-pressed={a.mark === m} onClick={() => { play('tap'); setGame(regrade(g, i, m)); }}><Icon n={LOOK[m][1]} s={20} w={4} /></button>)}</span></li>)}</ul></div>
      : <p class="muted">No words were played this turn.</p>}
    {open !== null && <WordSheet a={log[open]} onClose={() => setOpen(null)} />}
    {ask && <AskRestart g={g} onNo={() => setAsk(false)} />}
  </Page>;
}

export function WordSheet({ a, onClose }: { a: Pick<Attempt, 'cardId' | 'deckId' | 'word'>; onClose: () => void }) {
  const c = findCard(a.deckId, a.cardId), d = findDeck(a.deckId);
  const has = c && (c.meaning || c.point || c.question);
  return <Sheet title={a.word} onClose={onClose} cls="paper">
    <div class="learn">
      {(c?.arabic || c?.honorific) && <p class="ar" lang="ar" dir="rtl">{c.arabic ?? c.honorific}</p>}
      {has && <>
        {c.meaning && <section><h3>Meaning</h3><p>{c.meaning}</p></section>}
        {c.point && <section><h3>Learning point</h3><p>{c.point}</p>{c.source && <p class="src">{c.pointKind === 'quote' ? 'From' : 'Summary of'} {c.sourceUrl ? <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer">{c.source}</a> : c.source}</p>}</section>}
        {c.question && <section class="talk"><h3>Talk about it</h3><p>{c.question}</p></section>}</>}
      {!has && <p class="soft">There is no learning card for this word yet.{d && !d.builtin ? ' You can add one in My Decks.' : ''}</p>}
    </div></Sheet>;
}

const playMissed = (g: Game, only: { deckId: string; cardId: string }[]) => setGame(sideRound(g, 'missed', only, g.rules.secs));
/** Everything passed or unfinished in the match, to talk through or play once more. */
export function Missed({ g }: { g: Game }) {
  const list = missedWords(g.back ?? g), [open, setOpen] = useState<number | null>(null), left = list.filter(a => findCard(a.deckId, a.cardId));
  return <Page title="Missed words" back="game" cls="missed" foot={left.length > 0 && <Btn class="wide" onClick={() => { playMissed(g, left); go('game'); }}>Play these words</Btn>}>
    <p class="muted">{list.length ? `${plural(list.length, 'word')} passed or not finished. Tap one to open its learning card. Playing them again does not change the scores.` : 'No words were missed. MashaAllah!'}</p>
    <ul class="words">{list.map((a, i) => { const d = findDeck(a.deckId); return <li key={a.word}><button type="button" class="open" onClick={() => setOpen(i)}>{d && <DeckThumb deck={d} />}<span class="w">{a.word}{d && <small>{d.name}</small>}</span><Icon n="book" s={22} /></button></li>; })}</ul>
    {open !== null && <WordSheet a={list[open]} onClose={() => setOpen(null)} />}
  </Page>;
}

function Rows({ g, next, fix, tie }: { g: Game; next?: number; fix?: boolean; /** Shows and corrects tie-breaker points instead of the regular score. */ tie?: boolean }) {
  const rows = ranking(g).filter(r => !tie || r.tie !== null), change = tie ? adjustTie : adjust;
  return <ol class={`ranks ${fix ? 'fixing' : ''} ${rows.length > 3 ? 'many' : ''}`}>{rows.map(r => <li key={r.player} class={r.player === next ? 'next' : ''}><b class="place">{r.place}</b><TeamBadge look={g.players[r.player].look} s={48} />
    <span class="rank-name">{g.players[r.player].name}{r.player === next && <small>Up next</small>}{!tie && r.tie !== null && <small>Tie-breaker: {r.tie}</small>}{!fix && <RoundScores g={g} player={r.player} />}</span>
    {fix && <IconBtn n="minus" label={`Take a point from ${g.players[r.player].name}`} onClick={() => setGame(change(g, r.player, -1))} />}
    <Rolling n={tie ? r.tie! : r.score} />{fix && <IconBtn n="plus" label={`Give ${g.players[r.player].name} a point`} onClick={() => setGame(change(g, r.player, 1))} />}</li>)}</ol>;
}
/** Each round's points, so the total can be checked at a glance. */
function RoundScores({ g, player }: { g: Game; player: number }) {
  const all = roundScores(g, player), by = g.players[player].adjust, short = all.length > 5;
  if (all.length < 2 && !by) return null;
  return <span class="rs">{all.map((n, i) => <span key={i} class={n === null ? 'todo' : ''}><span class="sr">{`Round ${i + 1}: ${n ?? 'not played'}. `}</span><span aria-hidden="true">{!short && <i>R{i + 1}</i>}{n ?? '–'}</span></span>)}{by !== 0 && <span class="by">Fixed {by > 0 ? '+' : ''}{by}</span>}</span>;
}
/** Counts up to the new score. */
function Rolling({ n }: { n: number }) {
  const less = useStore().settings.reduced;
  const [v, setV] = useState(less ? n : 0);
  useEffect(() => {
    if (less || v === n) { setV(n); return; }
    const t = setTimeout(() => setV(v + Math.sign(n - v)), Math.max(25, 260 / Math.abs(n - v)));
    return () => clearTimeout(t);
  }, [v, n, less]);
  return <b class="pts-n" aria-label={plural(n, 'point')}>{v}</b>;
}

export function Board({ g }: { g: Game }) {
  const [fix, setFix] = useState(false);
  const next = nextTurn(g)!, n = g.players.length, played = mainTurns(g), here = played % n, name = g.players[next.player].name;
  return <Page title="Scoreboard" cls="board onescreen" right={<Btn kind="quiet" class="small" icon={fix ? 'check' : 'edit'} aria-pressed={fix} onClick={() => setFix(!fix)}>{fix ? 'Done' : 'Fix scores'}</Btn>}
    foot={<><Btn class="wide" onClick={() => setGame({ ...g, phase: 'ready' })}>{name}, get ready</Btn><Btn kind="link" onClick={() => go('home')}>Save and go home</Btn></>}>
    <div class="rounds" aria-hidden="true">{Array.from({ length: g.rules.rounds }, (_, i) => <i key={i} style={{ '--f': `${Math.max(0, Math.min(1, played / n - i)) * 100}%` } as any} />)}</div>
    <p class="now"><b>{next.tiebreak ? 'Tie-breaker' : `Round ${next.round} of ${g.rules.rounds}`}.</b> {next.tiebreak ? `${g.tieTurns} of ${g.tie.length} turns played.` : here ? `${here} of ${n} turns played.` : 'A new round.'} <span>Next: {name}</span></p>
    <Rows g={g} next={next.player} fix={fix} />
  </Page>;
}

/** 5–5, or 2 to -1 when a dash would read as a minus. */
const versus = (n: number[]) => n.join(n.some(x => x < 0) ? ' to ' : '–');

const CONFETTI = Array.from({ length: 46 }, (_, i) => ({ x: (i * 37) % 100, d: (i % 9) * 0.22, t: 2.6 + (i % 5) * 0.45, c: ['#FF6B6B', '#53B8FF', '#9B72F2', '#FFF9EF', '#16C79A'][i % 5], s: 10 + (i % 4) * 5, star: i % 2 === 0, y: (i * 53) % 92 }));
export function Winner({ g }: { g: Game }) {
  const [fix, setFix] = useState(false), [part, setPart] = useState<'main' | 'tie'>('main'), [ask, setAsk] = useState(false);
  const top = leaders(g), tied = top.length > 1, by = decider(g), hasTie = ranking(g).some(r => r.tie !== null), missed = missedWords(g).length;
  useEffect(() => { play('win'); }, []);
  const title = tied ? 'It’s a tie!' : `${g.players[top[0]].name} ${g.mode === 'team' && /s$/i.test(g.players[top[0]].name) ? 'win' : 'wins'}!`;
  return <main class="winner"><div class="confetti" aria-hidden="true">{CONFETTI.map((c, i) => <i key={i} style={{ left: c.x + '%', '--y': c.y + '%', animationDelay: c.d + 's', animationDuration: c.t + 's', width: `${c.s}px`, color: c.c } as any}>{c.star ? <Star /> : <b />}</i>)}</div>
    <div class="win-top"><Art box="0 0 100 96" html={TROPHY} cls="trophy" /><h1>{title}</h1>
      {tied ? <p>{new Intl.ListFormat('en-GB').format(top.map(p => g.players[p].name))}</p>
        : by ? <><p>{by.level === 2 ? `${versus([by.score, by.score])} after regular rounds` : `${by.level} ${g.mode === 'team' ? 'teams' : 'players'} level on ${by.score} after regular rounds`}</p><p>Won the tie-breaker {versus(by.points)}</p></>
          : <p>{plural(ranking(g)[0].score, 'point')}</p>}</div>
    <div class="win-card">{fix && hasTie && <Seg label="Which scores?" options={[['main', 'Regular rounds'], ['tie', 'Tie-breaker']]} value={part} onPick={setPart} />}<Rows g={g} fix={fix} tie={fix && hasTie && part === 'tie'} key={part} /><Btn kind="link" onClick={() => setFix(!fix)}>{fix ? 'Done' : 'Fix scores'}</Btn></div>
    {tied && <Btn kind="coral" class="wide tie-btn" onClick={() => setGame(startTiebreak(g))}>Play a tie-breaker</Btn>}
    <div class={`${missed ? 'three' : 'two'} win-btns`}>{missed > 0 && <Btn onClick={() => go('missed')}>Missed words ({missed})</Btn>}<Btn kind="quiet" onClick={() => setAsk(true)}>Play again</Btn><Btn kind="quiet" onClick={() => go('home')}>Home</Btn></div>
    {ask && <AskRestart g={g} done onNo={() => setAsk(false)} />}
  </main>;
}
