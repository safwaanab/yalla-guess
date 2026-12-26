import type { Card, Deck, Level } from './types';

const LIMIT = 2000;
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
export const toLevel = (v: unknown): Level => {
  const s = String(v ?? '').trim().toLowerCase();
  return s === 'hard' || s === 'medium' ? s : 'easy';
};
let n = 0;
export const newId = (p = 'c') => `${p}-${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const safeUrl = (v: unknown) => { const s = clean(v, 400); return /^https?:\/\//i.test(s) ? s : ''; };

/** Reads one card from outside the app. Unknown fields are dropped. */
export function readCard(raw: Record<string, unknown>): Card | null {
  const word = clean(raw.word, 80);
  if (!word) return null;
  const card: Card = { id: newId(), word, level: toLevel(raw.level) };
  const put = (k: 'arabic' | 'honorific' | 'meaning' | 'point' | 'question' | 'source', max: number) => { const v = clean(raw[k], max); if (v) card[k] = v; };
  put('arabic', 80); put('honorific', 40); put('meaning', 400); put('point', 600); put('question', 300); put('source', 200);
  const url = safeUrl(raw.sourceUrl); if (url) card.sourceUrl = url;
  if (raw.pointKind === 'quote' || raw.pointKind === 'summary') card.pointKind = raw.pointKind;
  if (raw.off === true || /^(yes|true|1)$/i.test(String(raw.off ?? ''))) card.off = true;
  return card;
}

export function pasteWords(text: string, level: Level, have: Card[]): Card[] {
  const taken = new Set(have.map(c => c.word.toLowerCase()));
  const out: Card[] = [];
  for (const line of text.split(/\r?\n/)) {
    const word = clean(line, 80);
    if (!word || taken.has(word.toLowerCase())) continue;
    taken.add(word.toLowerCase());
    out.push({ id: newId(), word, level });
  }
  return out.slice(0, LIMIT);
}

const COLS = ['word', 'level', 'arabic', 'honorific', 'meaning', 'point', 'pointKind', 'question', 'source', 'sourceUrl', 'off', 'deck', 'colour', 'icon', 'silent'] as const;
const q = (v: unknown) => { const s = v === undefined || v === false ? '' : v === true ? 'yes' : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export function toCsv(d: Deck): string {
  const rows = d.cards.map(c => COLS.map(k => q(k === 'deck' ? d.name : k === 'colour' ? d.colour : k === 'icon' ? d.icon : k === 'silent' ? d.silent : c[k as keyof Card])).join(','));
  return '\ufeff' + [COLS.join(','), ...rows].join('\r\n') + '\r\n';
}
export const toJson = (d: Deck) => JSON.stringify({ app: 'yalla-guess', version: 1, deck: { name: d.name, colour: d.colour, icon: d.icon, silent: d.silent, cards: d.cards.map(({ id: _id, ...c }) => c) } }, null, 2);

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  const s = text.replace(/^\ufeff/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}

/** Turns a shared file (JSON, CSV or a plain list) into a new custom deck. Throws a message fit for the screen. */
export function readDeckFile(text: string, fileName: string, colours: string[], icons: string[]): Deck {
  const fallback = clean(fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '), 40) || 'Imported deck';
  let meta: Record<string, unknown> = {}, raw: Record<string, unknown>[] = [];
  if (/^\s*[[{]/.test(text)) {
    let j: any;
    try { j = JSON.parse(text); } catch { throw new Error('That file is damaged. Ask for it to be sent again.'); }
    const d = j?.deck ?? j;
    raw = Array.isArray(d) ? d : Array.isArray(d?.cards) ? d.cards : [];
    raw = raw.map(x => (typeof x === 'string' ? { word: x } : x)).filter(x => x && typeof x === 'object');
    if (!Array.isArray(d) && d) meta = d;
  } else {
    const rows = parseCsv(text);
    const head = (rows[0] ?? []).map(h => h.trim());
    const lower = head.map(h => h.toLowerCase());
    if (lower.includes('word')) {
      const keys = lower.map(h => COLS.find(c => c.toLowerCase() === h) ?? h);
      raw = rows.slice(1).map(r => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ''])));
      const f = raw[0] ?? {};
      meta = { name: f.deck, colour: f.colour, icon: f.icon, silent: f.silent === 'yes' };
    } else raw = rows.map(r => ({ word: r[0], level: r[1] }));
  }
  const cards = raw.slice(0, LIMIT).map(readCard).filter((c): c is Card => !!c);
  if (!cards.length) throw new Error('No words found in that file. It needs one word per line, or a “word” column.');
  return {
    id: newId('deck'), name: clean(meta.name, 40) || fallback,
    colour: colours.includes(String(meta.colour)) ? String(meta.colour) : colours[0],
    icon: icons.includes(String(meta.icon)) ? String(meta.icon) : icons[0],
    silent: meta.silent === true, cards,
  };
}
