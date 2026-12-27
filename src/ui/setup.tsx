import { useState } from 'preact/hooks';
import { allDecks, get, saveFailed, set, setGame, setting, useStore } from '../store';
import { hasTilt, isTouch, TRIAL } from '../device';
import { go } from '../nav';
import { acceptTurn, mainTurns, newGame, wordsNeeded, worthKeeping } from '../engine/game';
import { supplyOf } from '../deal';
import { wordPool } from '../engine/words';
import { LEVELS, type Deck, type Level, type Mode } from '../engine/types';
import { Art, Ask, Btn, DeckThumb, Icon, IconBtn, Logo, NumberStepper, Page, Seg, Stepper, Switch, TeamBadge, deckArt } from './bits';
import { DECK_ART, PHONE, SHADE, TEAM_LOOKS, TROPHY } from './art';
import { brand } from '../brand';
import { plural } from './after';

let mode: Mode = 'quick';
const wordsIn = (d: Deck) => d.cards.filter(c => !c.off).length;

export function Home() {
  const s = useStore(), g = s.game;
  return <main class="home">
    <div class="home-top"><IconBtn n="gear" label="Settings" onClick={() => go('settings')} /></div>
    <h1 aria-label={brand.name}><Logo big /></h1>
    <div class="home-go">
      {saveFailed && <p role="alert" class="warn centre">This browser is not saving anything. You can still play, but decks and scores will be lost when you close it.</p>}
      {g && <Btn kind={g.phase === 'winner' ? 'quiet' : 'gold'} class="wide carry" icon={g.phase === 'winner' ? undefined : 'play'} onClick={() => go('game')}>{g.phase === 'winner' ? 'See your last match' : 'Carry on your game'}</Btn>}
      <Btn class="wide play-btn" onClick={() => go('modes')}>Play</Btn>
      <div class="two"><Btn kind="quiet" onClick={() => go('how')}>How to play</Btn><Btn kind="quiet" onClick={() => go('mydecks')}>My Decks</Btn></div>
      <p class="muted centre">{TRIAL && <>Trial version. Sending decks, tilt and offline play come with the full site.<br /></>}{brand.credit && <>{brand.credit}<br /></>}<button type="button" class="text" onClick={() => go('about')}>Privacy and terms</button></p>
    </div>
    {!s.noticeSeen && <div class="notice" role="region" aria-label="Privacy notice"><p>Your decks, names and scores are saved on this device only. No cookies, no tracking.</p><div><Btn kind="quiet" class="small" onClick={() => go('about:cookies')}>Read more</Btn><Btn class="small" onClick={() => set({ noticeSeen: true })}>Got it</Btn></div></div>}
  </main>;
}

export function Modes() {
  const pick = (m: Mode) => { mode = m; go('decks'); };
  const Card = ({ m, t, d, cls, children }: { m: Mode; t: string; d: string; cls: string; children: any }) =>
    <button type="button" class={`mode ${cls}`} onClick={() => pick(m)}><span class="mode-art">{children}</span><span><b>{t}</b><small>{d}</small></span></button>;
  return <Page title="How are you playing?" back="home" cls="modes">
    <Card m="quick" t="Quick Play" d="Pick a deck and go. One round, no teams." cls="m1"><Art box="0 0 150 92" html={PHONE} /></Card>
    <Card m="team" t="Team Battle" d="2 to 8 teams with equal turns and a scoreboard." cls="m2"><TeamBadge look={1} s={56} /><TeamBadge look={2} s={56} /><TeamBadge look={3} s={56} /></Card>
    <Card m="solo" t="Individual Challenge" d="Everyone takes a turn. Highest score wins." cls="m3"><Art box="0 0 100 96" html={TROPHY} /></Card>
  </Page>;
}

export function DeckTile({ d, on, open, onClick }: { d: Deck; on: boolean; /** Words that can still come up in the game being played. */ open?: number; onClick: () => void }) {
  const n = wordsIn(d);
  return <button type="button" class="tile" aria-pressed={on} style={{ background: d.colour, '--shade': SHADE[d.colour] ?? d.colour } as any} onClick={onClick}>
    <span class="tile-art"><Art {...deckArt(d.icon)} fit={DECK_ART[d.icon] ? 'slice' : 'meet'} /></span><span class="tile-text"><b>{d.name}</b><small>{d.blurb ?? (d.silent ? 'Silent. No talking!' : 'Your own deck')}</small><small class="n">{open === undefined ? plural(n, 'word') : `${open} of ${plural(n, 'word')} ready`}</small></span>
    {on && <i class="tick"><Icon n="check" s={22} w={4} /></i>}</button>;
}

/** Used before a game, and between turns to change the decks of a game in progress. */
export function Decks({ change = false }: { change?: boolean }) {
  const s = useStore(), decks = allDecks(s), g = s.game;
  const [picked, setPicked] = useState<string[]>(() => (change && g ? g.deckIds : s.picked).filter(id => decks.some(d => d.id === id)));
  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));
  const built = decks.filter(d => d.builtin), mine = decks.filter(d => !d.builtin), all = built.every(d => picked.includes(d.id));
  const total = decks.filter(d => picked.includes(d.id)).reduce((n, d) => n + wordsIn(d), 0);
  const [levels, setLevels] = useState(g?.rules.levels ?? s.settings.levels);
  // Between turns, count for whoever plays next, so nobody is sent to a turn with nothing to guess.
  const trial = (ids: string[]) => supplyOf({ ...g!, deckIds: ids, rules: { ...g!.rules, levels } });
  const now = change && g ? trial(picked) : null, up = g && g.mode !== 'quick' ? g.players[(g.phase === 'results' ? acceptTurn(g) : g).live.player].name : '';
  const left = (d: Deck) => (change && g ? trial([d.id]).open : undefined);
  const short = now && g && g.mode !== 'quick' && now.open >= 12 && now.total < wordsNeeded(g.rules.rounds * g.players.length - mainTurns(g.phase === 'results' ? acceptTurn(g) : g), g.rules.secs);
  const done = () => { set({ picked }); if (change && g) { setGame({ ...g, deckIds: picked, rules: { ...g.rules, levels } }); go('game'); } else go('setup'); };
  if (now) return <Page title="Decks and difficulty" back="game" cls="change" foot={<><p class={`ready-count ${now.open < 12 ? 'warn' : ''}`} role="status"><b>{now.open}</b> {now.open === 1 ? 'card' : 'cards'} ready{up && ` for ${up}`}{now.state === 'used' ? '. They have guessed all of these.' : now.state === 'none' && picked.length ? '. Try another difficulty.' : short ? '. May run out before the end.' : ''}</p><Btn class="wide" disabled={!now.open} onClick={done}>{!picked.length ? 'Pick a deck' : 'Use these cards'}</Btn></>}>
    <LevelSeg levels={levels} set={setLevels} />
    <div class="tiles">{[...built, ...mine].map(d => <DeckTile key={d.id} d={d} on={picked.includes(d.id)} open={left(d)} onClick={() => toggle(d.id)} />)}</div>
  </Page>;
  return <Page title="Pick your decks" back="modes" foot={<Btn class="wide" disabled={!total} onClick={done}>{!picked.length ? 'Pick a deck' : !total ? 'These decks have no words' : `Next with ${plural(picked.length, 'deck')}`}</Btn>}>
    <Btn kind="gold" class={`shuffle ${all ? 'on' : ''}`} icon={all ? 'check' : 'swap'} aria-pressed={all} onClick={() => setPicked(all ? [] : [...built.map(d => d.id), ...picked.filter(id => mine.some(m => m.id === id))])}>{all ? 'All six shuffled' : 'Mix all six decks'}</Btn>
    <div class="tiles">{built.map(d => <DeckTile key={d.id} d={d} on={picked.includes(d.id)} onClick={() => toggle(d.id)} />)}</div>
    {mine.length > 0 && <><h2>Your decks</h2><div class="tiles">{mine.map(d => <DeckTile key={d.id} d={d} on={picked.includes(d.id)} onClick={() => toggle(d.id)} />)}</div></>}
  </Page>;
}

const SECS = [30, 45, 60, 90, 120];
export function SecondsField() {
  // "Other" stays open once chosen, even while the number passes through a preset such as 60 or 90.
  const { secs } = useStore().settings, [other, setOther] = useState(!SECS.includes(secs));
  return <><Seg label="Seconds each turn" options={[...SECS.map(n => [n, String(n)] as [number, string]), [0, 'Other']]} value={other ? 0 : secs} onPick={v => { setOther(!v); if (v) setting({ secs: v }); }} />
    {other && <NumberStepper label="Seconds" hint="15 to 300, in fives" value={secs} min={15} max={300} step={5} set={v => setting({ secs: v })} />}</>;
}
export function LevelField() {
  return <LevelSeg levels={useStore().settings.levels} set={levels => setting({ levels })} />;
}
export function LevelSeg({ levels, set }: { levels: Level[]; set: (l: Level[]) => void }) {
  return <Seg label="Difficulty (pick any)" options={[['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard'], ['mixed', 'Mixed']] as [string, string][]} value={levels.length === 3 ? [...levels, 'mixed'] : levels}
    onPick={v => {
      if (v === 'mixed') return set(levels.length === 3 ? ['easy', 'medium'] : [...LEVELS]);
      const next = LEVELS.filter(l => (l === v ? !levels.includes(l) : levels.includes(l)));
      if (next.length) set(next);
    }} />;
}

export function Setup() {
  const s = useStore(), key = mode === 'solo' ? 'players' : 'teams', list = s[key];
  const [ask, setAsk] = useState(false);
  const picked = allDecks(s).filter(d => s.picked.includes(d.id)), words = wordPool(picked, s.settings.levels).length;
  const max = mode === 'solo' ? 12 : 8;
  const update = (i: number, p: Partial<{ name: string; look: number }>) => set({ [key]: list.map((t, j) => (i === j ? { ...t, ...p } : t)) });
  const freeLook = () => TEAM_LOOKS.findIndex((_, i) => !list.some(t => t.look === i));
  const add = () => { const f = freeLook(), look = f < 0 ? list.length % TEAM_LOOKS.length : f; set({ [key]: [...list, { look, name: mode === 'solo' ? `Player ${list.length + 1}` : TEAM_LOOKS[look].name }] }); };
  const nextLook = (i: number) => { for (let k = 1; k <= TEAM_LOOKS.length; k++) { const l = (list[i].look + k) % TEAM_LOOKS.length; if (!list.some((t, j) => j !== i && t.look === l)) return update(i, { look: l, ...(list[i].name === TEAM_LOOKS[list[i].look].name ? { name: TEAM_LOOKS[l].name } : {}) }); } };
  const turns = list.length * s.settings.rounds, need = wordsNeeded(turns, s.settings.secs), few = mode !== 'quick' && words > 0 && words < need;
  const start = () => {
    const people = mode === 'quick' ? [{ name: 'You', look: 0 }] : list.map((t, i) => ({ look: t.look, name: t.name.trim() || (mode === 'solo' ? `Player ${i + 1}` : TEAM_LOOKS[t.look].name) }));
    const { secs, rounds, levels, penalty, repeat } = get().settings;
    setGame(newGame(mode, people, picked.map(d => d.id), { secs, rounds, levels, penalty, repeat }));
    go('game', true);
  };
  const old = worthKeeping(s.game), over = (s.game?.back ?? s.game)?.phase === 'winner';
  return <Page title={mode === 'quick' ? 'Quick Play' : mode === 'team' ? 'Set up the battle' : 'Set up the challenge'} back="decks"
    foot={<><Btn class="wide" disabled={!words} onClick={() => (old ? setAsk(true) : start())}>Start game</Btn></>}>
    <div class="chosen"><span class="chosen-art">{picked.slice(0, 3).map(d => <DeckThumb key={d.id} deck={d} />)}</span><b>{picked.length > 2 ? `${picked.length} decks shuffled` : picked.map(d => d.name).join(', ')}<small class={words < 12 ? 'warn' : ''}>{words ? `${plural(words, 'word')} at this difficulty` : 'No words at this difficulty'}</small></b><button type="button" class="text" onClick={() => go('decks')}>Change</button></div>
    {mode !== 'quick' && <fieldset class="field"><legend>{mode === 'team' ? 'Teams' : 'Players'}</legend>
      <ul class="names">{list.map((t, i) => <li key={i}><button type="button" class="look" aria-label={`Change the colour and picture for ${t.name || 'this row'}`} onClick={() => nextLook(i)}><TeamBadge look={t.look} s={46} /></button>
        <input id={`${key}-${i}`} aria-label={`${mode === 'team' ? 'Team' : 'Player'} ${i + 1} name`} value={t.name} maxLength={18} autocomplete="off" onFocus={e => e.currentTarget.select()} onInput={e => update(i, { name: e.currentTarget.value })} />
        {list.length > 2 && <button type="button" class="mini" aria-label={`Remove ${t.name || 'this row'}`} onClick={() => set({ [key]: list.filter((_, j) => j !== i) })}><Icon n="close" s={18} /></button>}</li>)}</ul>
      {list.length < max && <button type="button" class="add" onClick={add}><Icon n="plus" s={20} />{mode === 'team' ? 'Add a team' : 'Add a player'}</button>}
      {mode === 'solo' && <small>First names or nicknames are plenty. They stay on this device.</small>}</fieldset>}
    <LevelField /><SecondsField />
    {few && <p class="few" role="status"><b>Too few cards for this match.</b> You have {words}. {plural(turns, 'turn')} could need about {need}, so some may come round again. Nobody can score the same word twice. Add decks or a difficulty, or play fewer rounds.</p>}
    {mode !== 'quick' && <Stepper label="Rounds" hint={`Every ${mode === 'team' ? 'team' : 'player'} plays once a round`} value={s.settings.rounds} min={1} max={10} set={v => setting({ rounds: v })} />}
    <Switch label="Sound" on={s.settings.sound} set={v => setting({ sound: v })} />
    <Switch label="Tilt to answer" hint={hasTilt ? 'Swiping works too' : 'Not available on this device'} disabled={!hasTilt} on={s.settings.controls !== 'swipe'} set={v => setting({ controls: v ? 'both' : 'swipe' })} />
    {ask && <Ask title="Start a new game?" text={over ? 'The results of your last match are still saved. Starting a new game will clear them.' : 'You have a game in progress. Starting a new one will clear its scores.'} yes="Start new" no="Keep it" safe onNo={() => setAsk(false)} onYes={start} />}
  </Page>;
}

export function How() {
  const steps: [string, string][] = [['Hold it up', 'One player holds the phone sideways on their forehead, with the screen facing the team.'], ['Give clues', 'The team describes the word on the screen. For a gold Act It Out card, they act it instead.'], ['Swipe down', 'The player guessed it. One point, and the next word appears.'], ['Swipe up', 'Too hard? Pass and move on.'], ['Beat the clock', 'When time runs out, check the words, fix any mistakes and pass the phone on. Swiped by accident? Hold the undo button.']];
  return <Page title="How to play" back="home" foot={<Btn class="wide" onClick={() => go('modes')}>Play</Btn>}>
    <ol class="steps">{steps.map(([t, d], i) => <li key={t}><i class={i === 2 ? 'ok' : i === 3 ? 'no' : ''}><Icon n={['swap', 'book', 'down', 'up', 'check'][i]} s={28} w={3.6} /></i><div><b>{t}</b><p>{d}</p></div></li>)}</ol>
    <section class="panel"><h2>What counts as right?</h2><p>A close answer counts if it means the same thing. It does not have to match the card word for word.</p>
      <p class="eg"><b>The card says “Visiting someone who is ill”.</b> “Going to see a sick friend” is right. “Being ill” is not close enough.</p>
      <p>If you can’t agree, your teacher or the person chosen as referee decides, and their answer is final.</p></section>
    <section class="panel"><h2>Fair clues</h2><ul><li>Don’t say the answer, or a big part of it.</li><li>Don’t spell it out or give its first letter.</li><li>No rhyming clues, such as “it sounds like…”.</li></ul>
      <p class="eg"><b>The card says “Family tree”.</b> “A drawing that shows all your relatives” is a fair clue. “It’s a something tree” gives away half the answer.</p></section>
    <section class="panel"><h2>Act It Out</h2><p>Stay completely silent. No words, no sounds and no mouthing. Pointing and miming are fine.</p><p>Never act out a Prophet. When a Prophet’s name comes up, describe him in words, with respect.</p></section>
    <section class="panel"><h2>Good manners</h2><p>Speak about the Prophets, peace be upon them, with respect. Keep clues kind when you talk about family.</p></section>
    <section class="panel"><h2>Tips</h2><ul><li>New to the game? Choose “Practice round first” before the first turn. It is never scored.</li><li>Swipe anywhere on the screen, but start away from the very edge.</li><li>No sound on an iPhone? Switch off silent mode.</li>{!isTouch && <li>On a laptop or projector use the arrow keys: down for correct, up to pass, space to pause.</li>}</ul></section>
  </Page>;
}
