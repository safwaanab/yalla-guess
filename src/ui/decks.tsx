import { useMemo, useRef, useState } from 'preact/hooks';
import { allDecks, findDeck, removeDeck, restoreBuiltins, saveDeck, useStore } from '../store';
import { download, isApple, isInstalled, protectStorage, shareFile, TRIAL } from '../device';
import { go } from '../nav';
import { newId, pasteWords, readDeckFile, toCsv, toJson } from '../engine/deckfile';
import { LEVELS, type Card, type Deck, type Level } from '../engine/types';
import { Ask, Btn, DeckThumb, Icon, Page, Seg, Sheet, Switch } from './bits';
import { COLOURS, DECK_ART, TEAM_LOOKS } from './art';
import { plural } from './after';
import { brand } from '../brand';

const PICS = [...TEAM_LOOKS.map(t => t.name), ...Object.keys(DECK_ART).filter(k => k !== 'mixed')];
const LEVEL_OPTS: [Level, string][] = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];
const CNAMES = ['Sky blue', 'Gold', 'Emerald', 'Coral', 'Purple', 'Orange', 'Pink', 'Cream'];
const fileName = (d: Deck) => d.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'deck';

export function MyDecks() {
  const s = useStore(), decks = allDecks(s), mine = decks.filter(d => !d.builtin), built = decks.filter(d => d.builtin);
  const [menu, setMenu] = useState<Deck | null>(null), [ask, setAsk] = useState<'restore' | 'bin' | null>(null), [imp, setImp] = useState(false), [say, setSay] = useState('');
  const create = () => { protectStorage(); const d: Deck = { id: newId('deck'), name: 'New deck', colour: COLOURS[mine.length % COLOURS.length], icon: PICS[mine.length % 8], cards: [] }; saveDeck(d); go('deck:' + d.id); };
  const copy = (d: Deck) => { const c: Deck = { ...d, id: newId('deck'), name: `${d.name} copy`.slice(0, 40), builtin: false, edited: false, blurb: undefined, cards: d.cards.map(x => ({ ...x, id: newId() })) }; saveDeck(c); setMenu(null); setSay(`${c.name} added to your decks.`); };
  const send = async (d: Deck) => { if (!(await shareFile(fileName(d) + '.csv', toCsv(d), 'text/csv', d.name))) { download(fileName(d) + '.csv', toCsv(d), 'text/csv'); setSay('Sharing is not available here, so the deck was saved to your downloads. Send that file on.'); } setMenu(null); };
  const Row = ({ d }: { d: Deck }) => { const off = d.cards.filter(c => c.off).length; return <li><button type="button" class="deck-row" onClick={() => go('deck:' + d.id)}><DeckThumb deck={d} /><span><b>{d.name}</b><small>{plural(d.cards.length, 'word')}{off ? `, ${off} turned off` : ''}{d.edited ? ', edited by you' : ''}</small></span></button><button type="button" class="ibtn" aria-label={`Options for ${d.name}`} onClick={() => setMenu(d)}><Icon n="dots" /></button></li>; };
  return <Page title="My Decks" back="home">
    {!TRIAL && isApple && !isInstalled() && <div class="panel small-text"><b>Add the game to your home screen first</b><p>In Safari, tap Share, then Add to Home Screen, and open it from there. iPhones can clear a website’s saved decks if it isn’t used for a while.</p></div>}
    <div class="two"><Btn icon="plus" onClick={create}>New deck</Btn><Btn kind="quiet" onClick={() => setImp(true)}>Import</Btn></div>
    {say && <p class="say" role="status">{say}</p>}
    <h2>Made by you</h2>{mine.length ? <ul class="rows">{mine.map(d => <Row key={d.id} d={d} />)}</ul> : <p class="muted">Nothing here yet. Tap New deck to make one for your next lesson.</p>}
    <h2>Built in</h2><ul class="rows">{built.map(d => <Row key={d.id} d={d} />)}</ul>
    <Btn kind="link" onClick={() => setAsk('restore')}>Restore the original decks</Btn>
    {menu && !ask && <Sheet title={menu.name} onClose={() => setMenu(null)}><div class="menu">
      {!TRIAL && <><Btn icon="share" onClick={() => send(menu)}>Send to another phone</Btn><p class="muted">They open {brand.name}, tap My Decks, then Import, and choose the file.</p></>}
      <Btn kind="quiet" icon="edit" onClick={() => go('deck:' + menu.id)}>Edit words</Btn><Btn kind="quiet" icon="plus" onClick={() => copy(menu)}>Duplicate</Btn>
      {!TRIAL && <div class="two"><Btn kind="quiet" onClick={() => { download(fileName(menu) + '.csv', toCsv(menu), 'text/csv'); setMenu(null); }}>Save as CSV</Btn><Btn kind="quiet" onClick={() => { download(fileName(menu) + '.json', toJson(menu), 'application/json'); setMenu(null); }}>Save as JSON</Btn></div>}
      {!menu.builtin ? <Btn kind="coral" icon="bin" onClick={() => setAsk('bin')}>Delete deck</Btn> : menu.edited && <Btn kind="coral" onClick={() => { removeDeck(menu.id); setMenu(null); setSay(`${menu.name} is back to the original.`); }}>Undo my edits to this deck</Btn>}</div></Sheet>}
    {ask === 'bin' && menu && <Ask title={`Delete ${menu.name}?`} text="This cannot be undone. Send or save a copy first if you might need it." yes="Delete" onNo={() => { setAsk(null); setMenu(null); }} onYes={() => { removeDeck(menu.id); setAsk(null); setMenu(null); setSay(`${menu.name} deleted.`); }} />}
    {ask === 'restore' && <Ask title="Restore the original decks?" text="Your edits to the six built-in decks will be removed. Decks you made yourself are not touched." yes="Restore" onNo={() => setAsk(null)} onYes={() => { restoreBuiltins(); setAsk(null); setSay('The six built-in decks are back to the originals.'); }} />}
    {imp && <Import onClose={() => setImp(false)} onDone={d => { setImp(false); setSay(`${d.name} added with ${plural(d.cards.length, 'word')}.`); }} />}
  </Page>;
}

function Import({ onClose, onDone }: { onClose: () => void; onDone: (d: Deck) => void }) {
  const [text, setText] = useState(''), [err, setErr] = useState('');
  const take = (t: string, name: string) => { try { const d = readDeckFile(t, name, COLOURS, PICS); protectStorage(); saveDeck(d); onDone(d); } catch (e) { setErr((e as Error).message); } };
  return <Sheet title="Import a deck" onClose={onClose}>
    <label class="btn go filepick"><Icon n="install" s={22} /><span>Choose a file</span><input type="file" accept=".csv,.json,.txt,text/csv,application/json,text/plain" onChange={async e => { const f = e.currentTarget.files?.[0]; if (!f) return; if (f.size > 3e6) { setErr('That file is too big to be a deck.'); return; } take(await f.text(), f.name); }} /></label>
    <label class="field" for="import-text"><b>Or paste a deck or list</b><textarea id="import-text" rows={5} value={text} onInput={e => setText(e.currentTarget.value)} /></label>
    {err && <p role="alert" class="warn">{err}</p>}
    <Btn kind="quiet" class="wide" disabled={!text.trim()} onClick={() => take(text, 'Pasted deck')}>Import pasted text</Btn>
  </Sheet>;
}

export function DeckEdit({ id }: { id: string }) {
  useStore();
  const d = findDeck(id);
  const [q, setQ] = useState(''), [lvl, setLvl] = useState<Level | 'all'>('all'), [paste, setPaste] = useState(''), [pl, setPl] = useState<Level>('easy');
  const [edit, setEdit] = useState<Card | null>(null), [look, setLook] = useState(false), [say, setSay] = useState('');
  const count = useRef(0);
  const shown = useMemo(() => { const n = q.trim().toLowerCase(); return (d?.cards ?? []).filter(c => (lvl === 'all' || c.level === lvl) && (!n || c.word.toLowerCase().includes(n) || c.arabic?.includes(n))); }, [d, q, lvl]);
  if (!d) return <Page title="Deck not found" back="mydecks"><p>This deck is no longer on this device.</p></Page>;
  const put = (cards: Card[]) => saveDeck({ ...d, cards });
  const fresh = pasteWords(paste, pl, d.cards);
  return <Page title={d.name} back="mydecks" cls="edit">
    <button type="button" class="deck-row head" onClick={() => setLook(true)}><DeckThumb deck={d} /><span><b>{plural(d.cards.length, 'word')}</b><small>Change name, colour and picture</small></span><Icon n="edit" s={22} /></button>
    <section class="panel light"><label for="paste"><b>Add words, one per line</b></label>
      <textarea id="paste" rows={4} value={paste} placeholder={'Sharing your sweets\nHelping dad cook'} onInput={e => setPaste(e.currentTarget.value)} />
      <Seg label="Difficulty for these" options={LEVEL_OPTS} value={pl} onPick={setPl} />
      <Btn class="wide" disabled={!fresh.length} onClick={() => { protectStorage(); put([...fresh, ...d.cards]); setPaste(''); count.current = fresh.length; setSay(`${plural(count.current, 'word')} added.`); }}>{fresh.length ? `Add ${plural(fresh.length, 'word')}` : 'Add words'}</Btn></section>
    {say && <p class="say" role="status">{say}</p>}
    {d.cards.length > 0 && <><label class="search"><Icon n="search" s={20} /><input id="search" type="search" aria-label="Search words" placeholder="Search words" value={q} onInput={e => setQ(e.currentTarget.value)} /></label>
      <Seg label="Show" options={[['all', 'All'], ...LEVEL_OPTS] as [Level | 'all', string][]} value={lvl} onPick={setLvl} />
      <ul class="cards">{shown.map(c => <li key={c.id} class={c.off ? 'off' : ''}><button type="button" onClick={() => setEdit(c)}><span><b>{c.word}</b><small>{c.level[0].toUpperCase() + c.level.slice(1)}{c.off ? ', turned off' : ''}</small></span><Icon n="edit" s={20} /></button>
        <Switch label="" on={!c.off} set={v => put(d.cards.map(x => (x.id === c.id ? { ...x, off: !v } : x)))} /></li>)}</ul>
      {!shown.length && <p class="muted">No words match.</p>}</>}
    {edit && <CardForm c={edit} onClose={() => setEdit(null)} onBin={() => { put(d.cards.filter(x => x.id !== edit.id)); setEdit(null); setSay(`${edit.word} removed.`); }} onSave={c => { put(d.cards.map(x => (x.id === c.id ? c : x))); setEdit(null); setSay(`${c.word} saved.`); }} />}
    {look && <LookForm d={d} onClose={() => setLook(false)} />}
  </Page>;
}

function LookForm({ d, onClose }: { d: Deck; onClose: () => void }) {
  const [v, setV] = useState({ name: d.name, colour: d.colour, icon: d.icon, silent: !!d.silent });
  return <Sheet title="Deck details" onClose={onClose}><form class="form" onSubmit={e => { e.preventDefault(); saveDeck({ ...d, ...v, name: v.name.trim() || d.name }); onClose(); }}>
    <label class="field"><b>Name</b><input id="deck-name" value={v.name} maxLength={40} onInput={e => setV({ ...v, name: e.currentTarget.value })} /></label>
    <fieldset class="field"><legend>Colour</legend><div class="swatches">{COLOURS.map((c, i) => <button type="button" key={c} aria-label={CNAMES[i]} aria-pressed={v.colour === c} style={{ background: c }} onClick={() => setV({ ...v, colour: c })}>{v.colour === c && <Icon n="check" s={22} w={4} />}</button>)}</div></fieldset>
    <fieldset class="field"><legend>Picture</legend><div class="pics">{PICS.map(p => <button type="button" key={p} aria-label={DECK_ART[p] ? `${p} picture` : p} aria-pressed={v.icon === p} onClick={() => setV({ ...v, icon: p })}><DeckThumb deck={{ colour: v.colour, icon: p }} /></button>)}</div></fieldset>
    <Switch label="Silent deck" hint="The team acts the words out without talking" on={v.silent} set={silent => setV({ ...v, silent })} />
    <Btn type="submit" class="wide">Save</Btn></form></Sheet>;
}

function CardForm({ c, onClose, onSave, onBin }: { c: Card; onClose: () => void; onSave: (c: Card) => void; onBin: () => void }) {
  const [v, setV] = useState({ word: c.word, level: c.level, arabic: c.arabic ?? '', meaning: c.meaning ?? '', point: c.point ?? '', question: c.question ?? '', source: c.source ?? '', sourceUrl: c.sourceUrl ?? '' });
  const [err, setErr] = useState('');
  const f = (k: Exclude<keyof typeof v, 'level'>, label: string, max: number, big = false, extra: Record<string, unknown> = {}) => <label class="field"><b>{label}</b>{big
    ? <textarea id={`card-${k}`} rows={3} maxLength={max} value={v[k]} onInput={e => setV({ ...v, [k]: e.currentTarget.value })} />
    : <input id={`card-${k}`} maxLength={max} value={v[k]} onInput={e => setV({ ...v, [k]: e.currentTarget.value })} {...extra} />}</label>;
  const save = (e: Event) => {
    e.preventDefault();
    if (!v.word.trim()) { setErr('Type a word first.'); return; }
    if (v.sourceUrl.trim() && !/^https?:\/\//i.test(v.sourceUrl.trim())) { setErr('The link should start with https://'); return; }
    const out: Card = { ...c, word: v.word.trim(), level: v.level };
    for (const k of ['arabic', 'meaning', 'point', 'question', 'source', 'sourceUrl'] as const) { const t = v[k].trim(); if (t) out[k] = t; else delete out[k]; }
    onSave(out);
  };
  return <Sheet title="Edit word" onClose={onClose}><form class="form" onSubmit={save}>
    {f('word', 'Word or phrase', 80)}<Seg label="Difficulty" options={LEVELS.map(l => [l, l[0].toUpperCase() + l.slice(1)] as [Level, string])} value={v.level} onPick={level => setV({ ...v, level })} />
    <p class="muted">The rest is optional and shows after a round.</p>
    {f('arabic', 'Arabic', 80, false, { dir: 'rtl', lang: 'ar' })}{f('meaning', 'Meaning', 400, true)}{f('point', 'Learning point', 600, true)}{f('question', 'Discussion question', 300, true)}{f('source', 'Source', 200)}{f('sourceUrl', 'Source link', 400, false, { type: 'url', inputMode: 'url' })}
    {err && <p role="alert" class="warn">{err}</p>}
    <Btn type="submit" class="wide">Save</Btn><Btn kind="coral" icon="bin" onClick={onBin}>Remove from deck</Btn></form></Sheet>;
}
