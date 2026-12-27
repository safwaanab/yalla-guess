// Plays the built game in a real browser. Run: npm run build && npm run e2e
// Set CHROME to a browser path if Playwright's own copy is not installed.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const URL_ = 'http://localhost:4173/', SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { stdio: 'ignore', detached: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined }).catch(e => { process.kill(-server.pid); throw e; });
let failed = 0; const problems = [];
const only = process.argv[2] && new RegExp(process.argv[2]);

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, acceptDownloads: true };
async function open(opts = PHONE) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(); page.setDefaultTimeout(9000);
  page.on('pageerror', e => problems.push('page error: ' + e.message));
  page.on('console', m => m.type() === 'error' && problems.push('console: ' + m.text()));
  page.on('requestfailed', r => /icon-(192|512|maskable)/.test(r.url()) || problems.push('request failed: ' + r.url()));
  await page.goto(URL_);
  const cdp = await ctx.newCDPSession(page);
  const has = t => page.getByText(t, { exact: false }).first().waitFor({ timeout: 8000 });
  const tap = (name, exact = false) => page.getByRole('button', { name, exact }).first().click();
  const shot = async n => { if (SHOTS) { await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('yalla-guess:v1')));
  const patch = s => page.evaluate(v => { const k = 'yalla-guess:v1', o = JSON.parse(localStorage.getItem(k)); Object.assign(o.settings, v); localStorage.setItem(k, JSON.stringify(o)); }, s).then(() => page.reload());
  const drag = async (x, y, dx, dy, steps = 6) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= steps; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / steps, y: y + dy * i / steps }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const fits = async n => { const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(o <= 0, `${n} is ${o}px too wide`); };
  return { ctx, page, has, tap, shot, saved, patch, drag, fits, cdp };
}
const queue = [];
const test = (name, fn) => { if (!only || only.test(name)) queue.push([name, fn]); };
async function run([name, fn]) {
  try { await fn(); console.log('ok    ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 4).join('\n      ')); }
}
const toPlay = async (p, start = 'Tap to start') => { await p.tap(start); await p.page.locator('.play .word .fit').waitFor({ timeout: 9000 }); };
const log = async p => (await p.saved()).game.live.log;
for (let i = 0; i < 60; i++) { try { await fetch(URL_); break; } catch { await new Promise(r => setTimeout(r, 100)); } }

test('quick play on a portrait phone', async () => {
  const p = await open(); await p.shot('01-home'); await p.fits('home');
  await p.tap('Got it'); await p.shot('02-home-clean');
  await p.tap('Play', true); await p.has('Quick Play'); await p.shot('03-modes'); await p.fits('modes');
  await p.page.locator('.m1').click(); await p.has('Pick your decks'); await p.shot('04-decks'); await p.fits('decks');
  await p.tap('Next with 1 deck'); await p.shot('05-setup-quick'); await p.fits('setup');
  await p.tap('Start game'); await p.has('Get ready'); await p.shot('06-ready'); await p.fits('ready');
  await p.tap('Tap to start'); await p.page.waitForTimeout(400); await p.shot('07-countdown');
  await p.page.locator('.play .word .fit').waitFor(); await p.shot('08-play-sideways');
  // The game is drawn turned a quarter clockwise, so the players' "down" is the glass's left.
  await p.drag(200, 400, -120, 0); await p.page.waitForTimeout(80); await p.shot('09-correct');
  assert.deepEqual((await log(p)).map(a => a.mark), ['correct']);
  await p.page.waitForTimeout(500);
  await p.drag(200, 400, 120, 0); await p.page.waitForTimeout(60); await p.shot('10-pass');
  assert.deepEqual((await log(p)).map(a => a.mark), ['correct', 'pass']);
  await p.page.waitForTimeout(500);
  await p.drag(200, 400, -15, 0); assert.equal((await log(p)).length, 2, 'a tiny swipe counted');
  await p.drag(200, 400, 0, 200); assert.equal((await log(p)).length, 2, 'a sideways swipe counted');
  await p.drag(200, 400, -120, 0); await p.drag(200, 400, -120, 0); assert.equal((await log(p)).length, 3, 'a double swipe counted twice');
  await p.page.waitForTimeout(500);
  await p.drag(385, 400, -150, 0); assert.equal((await log(p)).length, 3, 'a swipe from the edge counted');
  await p.tap('Pause'); await p.has('Carry on'); await p.shot('11-paused');
  const left = (await p.saved()).game.leftMs; await p.page.waitForTimeout(1300); assert.equal((await p.saved()).game.leftMs, left, 'the clock ran while paused');
  await p.page.reload(); await p.tap('Carry on your game'); await p.has('Paused');
  assert.equal((await log(p)).length, 3, 'answers were lost on refresh');
  await p.tap('End this turn'); await p.has('accuracy'); await p.shot('12-results'); await p.fits('results');
  const row = p.page.locator('.words li').first(), firstMark = async () => (await log(p))[0].mark;
  for (const [name, m, n] of [['Passed', 'pass', 0], ['Don’t count', 'unfinished', 0], ['Correct', 'correct', 1], ['Passed', 'pass', 0]]) { await row.getByRole('button', { name }).click(); assert.equal(await firstMark(), m); assert.equal(await p.page.locator('.burst b').innerText(), String((await log(p)).filter(a => a.mark === 'correct').length)); assert.equal(await row.getByRole('button', { name, pressed: true }).count(), 1); }
  await row.locator('.info').click(); await p.has('Meaning'); await p.shot('13-word'); await p.tap('Close'); assert.equal(await firstMark(), 'pass');
  await p.tap('Play again'); await p.has('Get ready'); await p.ctx.close();
});

test('time runs out, with a ten second warning', async () => {
  const p = await open({ ...PHONE, viewport: { width: 844, height: 390 } });
  await p.tap('Got it'); await p.patch({ secs: 10, countdown: 3 });
  await p.tap('Play', true); await p.page.locator('.m1').click(); await p.tap('Next with'); await p.shot('20-setup-landscape'); await p.tap('Start game'); await p.shot('21-ready-landscape');
  await toPlay(p); assert.ok(await p.page.locator('.play.hurry').count()); await p.shot('22-play-landscape');
  await p.drag(400, 150, 0, 120); assert.equal((await log(p))[0].mark, 'correct');
  await p.page.getByText('Time’s up!').waitFor({ timeout: 13000 }); await p.shot('23-time'); await p.has('accuracy'); await p.shot('24-results-landscape');
  const l = await log(p); assert.deepEqual(l.map(a => a.mark), ['correct', 'unfinished']);
  assert.equal(new Set(l.map(a => a.word)).size, 2); await p.ctx.close();
});

test('team battle: equal turns, scoreboard, corrections, tie-break, winner', async () => {
  const p = await open(); await p.tap('Got it'); await p.patch({ rounds: 1 });
  await p.tap('Play', true); await p.page.locator('.m2').click(); await p.tap('Mix all six decks'); await p.shot('30-decks-all'); await p.tap('Next with 6 decks');
  await p.tap('Add a team'); await p.page.locator('#teams-2').fill('The Falcons'); await p.shot('31-setup-team'); await p.fits('team setup');
  await p.tap('Start game'); await p.shot('32-ready-team'); const words = [];
  for (let t = 0; t < 3; t++) {
    await toPlay(p); for (let k = 0; k < 2; k++) { await p.drag(200, 400, -120, 0); await p.page.waitForTimeout(500); }
    if (t === 0) await p.shot('33-play-mixed');
    await p.tap('Pause'); await p.tap('End this turn'); await p.has('accuracy'); words.push(...(await log(p)).map(a => a.deckId + a.cardId));
    if (t === 0) { await p.tap('Scores'); await p.has('Up next'); await p.has('Round 1 of 1'); await p.has('1 of 3 turns played. Next: Crescents'); await p.page.waitForTimeout(600); await p.shot('34-board'); await p.fits('board'); await p.tap('Fix scores'); await p.tap('Give The Falcons a point'); await p.tap('Take a point from The Falcons'); await p.shot('35-board-fix'); await p.tap('get ready'); }
    else if (t === 1) await p.tap('Next: The Falcons');
  }
  assert.equal(new Set(words).size, words.length, 'a word repeated');
  await p.tap('See who won'); await p.has('a tie!'); await p.shot('36-tie'); await p.tap('Play a tie-breaker'); await p.has('Tie-breaker');
  for (let t = 0; t < 3; t++) { await toPlay(p); if (t === 2) { await p.drag(200, 400, -120, 0); await p.page.waitForTimeout(500); } await p.tap('Pause'); await p.tap('End this turn'); await p.has(t === 2 ? 'See who won' : 'Next:'); await p.tap(t === 2 ? 'See who won' : 'Next:'); }
  await p.has('The Falcons win!'); await p.page.waitForTimeout(700); await p.shot('37-winner'); await p.fits('winner');
  assert.equal((await p.page.locator('.win-top').innerText()).replace(/\n+/g, '\n'), 'The Falcons win!\n2–2 after regular rounds\nWon the tie-breaker 1–0'.replace('2–2 after', '3 teams level on 2 after').replace('1–0', '1–0–0'));
  await p.tap('Play again'); await p.has('Play again from the start?'); await p.tap('Keep scores'); await p.has('The Falcons win!'); await p.tap('Play again'); await p.tap('New match'); await p.has('Round 1 of 1'); await p.ctx.close();
});

test('individual challenge with a changed deck', async () => {
  const p = await open(); await p.tap('Got it'); await p.tap('Play', true); await p.page.locator('.m3').click(); await p.tap('Next with'); await p.page.locator('#players-0').fill('Sam'); await p.page.locator('#players-1').fill('');
  await p.tap('Start game'); await p.has('Sam, you’re up'); await toPlay(p); await p.tap('Pause'); await p.tap('End this turn'); await p.tap('Change deck');
  await p.page.locator('.tile', { hasText: 'Act It Out' }).click(); await p.page.locator('.tile', { hasText: 'Family' }).click(); await p.has('24 of 25 words ready').catch(() => p.has('25 of 25 words ready')); await p.tap('Use these cards');
  await p.tap('Next: Player 2'); await p.has('No talking'); await p.shot('40-ready-silent'); await toPlay(p); assert.ok(await p.page.locator('.play.silent').count()); await p.shot('41-play-silent'); await p.ctx.close();
});

test('custom decks: make, paste, edit, turn off, export, import, delete', async () => {
  const p = await open(); await p.tap('Got it'); await p.tap('My Decks'); await p.shot('50-mydecks'); await p.fits('my decks');
  await p.tap('New deck'); await p.page.locator('#paste').fill('Sharing your sweets\n• Helping dad cook, easy\n\nsharing your sweets\nSaying sorry'); await p.shot('51-editor');
  await p.tap('Add 3 words'); await p.has('3 words added'); await p.shot('52-editor-words'); await p.fits('editor');
  await p.page.locator('.deck-row.head').click(); await p.page.locator('#deck-name').fill('Lesson 1'); await p.tap('Coral'); await p.tap('Stars'); await p.shot('53-look'); await p.tap('Save', true); await p.has('Lesson 1');
  await p.page.locator('.cards li button').first().click(); await p.page.locator('#card-meaning').fill('Being generous, "even" with, commas'); await p.shot('54-card'); await p.tap('Save', true);
  await p.page.locator('.cards input[role=switch]').nth(1).click(); await p.page.locator('#search').fill('sorry'); assert.equal(await p.page.locator('.cards li').count(), 1);
  await p.tap('Back'); await p.has('1 turned off'); await p.tap('Options for Lesson 1'); await p.shot('55-menu');
  const [f] = await Promise.all([p.page.waitForEvent('download'), p.tap('Save as CSV')]); const path = await f.path(); assert.equal(f.suggestedFilename(), 'lesson-1.csv');
  await p.tap('Options for Lesson 1'); const [j] = await Promise.all([p.page.waitForEvent('download'), p.tap('Save as JSON')]); const jpath = await j.path();
  await p.tap('Options for Lesson 1'); await p.tap('Delete deck'); await p.tap('Delete', true); await p.has('Nothing here yet');
  for (const [file, name] of [[path, 'a.csv'], [jpath, 'a.json']]) {
    await p.tap('Import'); await p.page.locator('input[type=file]').setInputFiles({ name, mimeType: 'text/plain', buffer: (await import('node:fs')).readFileSync(file) }); await p.has('Lesson 1 added with 3 words');
  }
  const s = await p.saved(), d = s.decks[s.order[0]]; assert.equal(d.cards.find(c => c.word === 'Sharing your sweets').meaning, 'Being generous, "even" with, commas'); assert.equal(d.cards.filter(c => c.off).length, 1); assert.equal(d.colour, '#FF6B6B'); assert.equal(d.icon, 'Stars');
  await p.tap('Import'); await p.page.locator('#import-text').fill('{"broken":'); await p.tap('Import pasted text'); await p.page.getByRole('alert').waitFor(); await p.tap('Close');
  await p.page.reload(); await p.tap('My Decks'); await p.has('Lesson 1');
  await p.page.locator('.rows .deck-row', { hasText: 'Family' }).click(); await p.page.locator('#paste').fill('Extra word'); await p.tap('Add 1 word'); await p.tap('Back'); await p.has('edited by you'); await p.tap('Restore the original decks'); await p.tap('Restore', true); assert.equal(await p.page.getByText('edited by you').count(), 0); await p.ctx.close();
});

test('settings, policies and deleting data', async () => {
  const p = await open(); await p.tap('Got it'); await p.tap('Settings'); await p.shot('60-settings'); await p.fits('settings');
  await p.tap('Other'); for (let i = 0; i < 4; i++) await p.tap('Raise seconds'); await p.tap('Mixed'); await p.tap('1 point'); await p.page.reload(); let s = (await p.saved()).settings; assert.deepEqual([s.secs, s.levels.length, s.penalty], [80, 3, 1]);
  await p.tap('Settings'); for (const t of ['Privacy', 'Terms', 'Refunds', 'Cookies', 'Sources']) { await p.page.locator('.links button', { hasText: t }).click(); await p.has('Last updated'); await p.fits(t); }
  await p.shot('61-policy'); assert.equal(await p.page.getByRole('button', { name: 'Contact' }).count(), 0);
  await p.tap('Back'); await p.tap('How to play'); await p.shot('62-how'); await p.tap('Back'); await p.tap('Settings'); await p.tap('Delete everything here'); await p.tap('Delete', true); await p.has('has been deleted'); assert.equal(await p.saved(), null); await p.ctx.close();
});

test('desktop with the keyboard only', async () => {
  const p = await open({ viewport: { width: 1280, height: 720 } }); await p.shot('70-desktop-home');
  const k = p.page.keyboard; await p.tap('Got it'); await p.page.getByRole('button', { name: 'Play', exact: true }).focus(); await k.press('Enter'); await p.shot('71-desktop-modes'); await p.page.locator('h1:focus').waitFor(); await p.page.locator('.m1').press('Enter'); await p.has('Pick your decks'); await p.shot('72-desktop-decks');
  await p.page.getByRole('button', { name: 'Next with' }).press('Enter'); await p.has('Difficulty'); await p.page.waitForTimeout(200); await p.page.getByRole('button', { name: 'Start game' }).press('Enter'); await p.shot('73-desktop-ready'); await p.page.getByRole('button', { name: 'Tap to start' }).focus(); await k.press('Enter');
  await p.page.locator('.play .word .fit').waitFor({ timeout: 9000 }); await p.shot('74-desktop-play'); await k.press('ArrowDown'); await p.page.waitForTimeout(500); await k.press('ArrowUp'); await p.page.waitForTimeout(500);
  assert.deepEqual((await log(p)).map(a => a.mark), ['correct', 'pass']); await k.press(' '); await p.has('Paused'); await p.page.locator('body').press(' '); await p.page.locator('.count').waitFor(); await p.page.locator('.play .word .fit').waitFor({ timeout: 9000 }); await k.press('Escape'); await p.has('Save and go home'); assert.equal((await log(p)).length, 2); await p.ctx.close();
});

test('works offline after one visit and can be installed', async () => {
  const p = await open(); await p.page.evaluate(() => navigator.serviceWorker.ready); await p.page.waitForFunction(() => navigator.serviceWorker.controller);
  const m = await p.page.evaluate(async () => (await fetch('./manifest.webmanifest')).json()); assert.equal(m.name, 'Yalla Guess!'); for (const i of m.icons) assert.ok((await p.page.evaluate(async u => (await fetch(u)).ok, i.src)), i.src);
  const inst = await p.cdp.send('Page.getInstallabilityErrors'); assert.deepEqual(inst.installabilityErrors.filter(e => e.errorId !== 'in-incognito'), []);
  await p.page.reload(); await p.ctx.setOffline(true); await p.page.reload(); await p.tap('Got it'); await p.tap('Play', true); await p.page.locator('.m1').click(); await p.tap('Next with'); await p.tap('Start game'); await toPlay(p);
  const fonts = await p.page.evaluate(async () => (await document.fonts.load('700 40px "Baloo Bhaijaan 2 Variable"', 'Salah')).map(f => f.status)); assert.deepEqual(fonts, ['loaded']); await p.ctx.close();
});

const SEED = (page, names, mode, phase, log = 9) => page.evaluate(([names, mode, phase, log]) => {
  const k = 'yalla-guess:v1', o = JSON.parse(localStorage.getItem(k));
  const words = ['family-mother', 'family-father', 'family-maintaining-ties-of-kinship', 'family-cousin', 'family-maternal-uncle', 'family-paternal-aunt', 'family-grandmother', 'family-relatives', 'family-family-tree'];
  const L = words.slice(0, log).map((id, i) => ({ deckId: 'family', cardId: id, word: id.slice(7).replace(/-/g, ' '), mark: ['correct', 'correct', 'pass'][i % 3] }));
  const T = names.map((_, p) => ({ player: p, round: 1, tiebreak: false, log: L.slice(0, phase === 'winner' ? 4 : p) }));
  o.game = { mode, players: names.map((name, i) => ({ name, look: i % 8, adjust: 0 })), deckIds: ['family'], rules: { secs: 60, rounds: phase === 'board' ? 3 : 1, levels: ['easy', 'medium', 'hard'], penalty: 0, repeat: false }, phase, turns: phase === 'results' ? [] : T, live: { player: 0, round: phase === 'board' ? 2 : 1, tiebreak: false, log: phase === 'results' ? L : [] }, card: null, leftMs: 60000, tie: [], tieTurns: 0 };
  localStorage.setItem(k, JSON.stringify(o));
}, [names, mode, phase, log]);
const NAMES = ['The Falcons', 'Lanterns', 'Crescents', 'Mountain Climbers', 'Palms', 'Compasses', 'Stars', 'Suns'];
for (const [w, h] of [[844, 390], [667, 375], [740, 340], [667, 320], [932, 430]]) test(`landscape ${w}x${h}: results, scoreboard and winner fit one screen`, async () => {
  const p = await open({ ...PHONE, viewport: { width: w, height: h } }); await p.tap('Got it');
  for (const n of [2, 4, 8]) for (const phase of ['results', 'board', 'winner']) {
    await SEED(p.page, NAMES.slice(0, n), 'team', phase); await p.page.reload();
    await p.tap(phase === 'winner' ? 'See your last match' : 'Carry on your game');
    await p.page.locator('.onescreen, .winner').waitFor(); await p.page.waitForTimeout(500);
    const bad = await p.page.evaluate(phase => {
      const out = [], H = innerHeight, W = innerWidth, d = document.documentElement;
      if (d.scrollHeight > H + 1 || d.scrollWidth > W + 1) out.push(`page scrolls ${d.scrollWidth}x${d.scrollHeight}`);
      const q = phase === 'results' ? 'h1, .burst, .score-side, .foot .btn' : phase === 'board' ? 'h1, .ranks li, .foot .btn' : 'h1, .trophy, .ranks li, .btn';
      for (const e of document.querySelectorAll(q)) { const r = e.getBoundingClientRect(); if (r.top < -1 || r.left < -1 || r.bottom > H + 1 || r.right > W + 1) out.push(`${e.textContent.slice(0, 20)} is off screen (${Math.round(r.top)} to ${Math.round(r.bottom)})`); }
      const list = document.querySelector('.ranks'); if (list && list.scrollHeight > list.clientHeight + 1) out.push(`scoreboard scrolls ${list.scrollHeight} in ${list.clientHeight}`);
      return out;
    }, phase);
    await p.shot(`90-${w}-${phase}-${n}`); assert.equal(bad.join('; '), '', `${phase} with ${n} teams`);
  }
  await p.ctx.close();
});

test('a two-word deck cannot be farmed', async () => {
  const p = await open(); await p.tap('Got it');
  await p.page.evaluate(() => { const k = 'yalla-guess:v1', o = JSON.parse(localStorage.getItem(k)); o.settings.repeat = true; o.decks = { deck_x: { id: 'deck_x', name: 'Two words', colour: '#FFD447', icon: 'Stars', cards: [{ id: 'a', word: 'One', level: 'easy' }, { id: 'b', word: 'Two', level: 'easy' }] } }; o.order = ['deck_x']; o.picked = ['deck_x']; localStorage.setItem(k, JSON.stringify(o)); }); await p.page.reload();
  await p.tap('Play', true); await p.page.locator('.m2').click(); await p.tap('Next with'); await p.has('Too few cards for this match'); await p.has('Nobody can score the same word twice'); await p.shot('c2-few'); await p.tap('Start game');
  for (const t of [1, 2]) { await toPlay(p); for (let k = 0; k < 2; k++) { await p.drag(200, 400, -120, 0); await p.page.waitForTimeout(440); } await p.has('every word!'); await p.has('accuracy'); assert.deepEqual((await log(p)).map(a => a.mark), ['correct', 'correct']); await p.tap('Next:'); }
  await p.has('already guessed every word'); await p.shot('95-dry'); await p.tap('Skip turn'); await p.has('Scoreboard'); await p.ctx.close();
});

test('undo takes back the last answer, but not by accident', async () => {
  const p = await open({ ...PHONE, viewport: { width: 667, height: 320 } }); await p.tap('Got it'); await p.tap('Play', true); await p.page.locator('.m2').click(); await p.tap('Mix all six decks'); await p.tap('Next with'); await p.tap('Start game'); await toPlay(p);
  const word = () => p.page.locator('.play .word .fit').innerText(), undo = p.page.locator('button.undo'); assert.equal(await undo.count(), 0);
  const first = await word(); await p.drag(333, 100, 0, 110); await p.page.waitForTimeout(500); await p.drag(333, 210, 0, -110); await p.page.waitForTimeout(500); assert.deepEqual((await log(p)).map(a => a.mark), ['correct', 'pass']); const second = (await log(p))[1].word; await p.shot('c1-undo');
  const b = await undo.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; assert.ok(b.height >= 20 && b.y + b.height <= 320);
  const hold = async ms => { await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.page.waitForTimeout(ms); await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  await hold(150); await p.page.waitForTimeout(700); assert.equal((await log(p)).length, 2, 'a quick tap undid an answer');
  await p.drag(x, y, 0, -120); await p.page.waitForTimeout(700); assert.equal((await log(p)).length, 3, 'a swipe that began on Undo was lost');
  await hold(800); await p.page.waitForTimeout(500); assert.equal((await log(p)).length, 2); await hold(800); await p.page.waitForTimeout(500);
  assert.deepEqual((await log(p)).map(a => a.word), [first.replace(/\n/g, ' ')]); assert.equal((await word()).replace(/\n/g, ' '), second); assert.equal((await p.saved()).game.live.log.length, 1);
  await p.drag(333, 100, 0, 110); await p.page.waitForTimeout(500); assert.deepEqual((await log(p)).map(a => a.mark), ['correct', 'correct']); await p.ctx.close();
});

test('practice round teaches the moves and never touches the match', async () => {
  const p = await open({ ...PHONE, viewport: { width: 667, height: 320 } }); await p.tap('Got it'); await p.tap('Play', true); await p.page.locator('.m2').click(); await p.tap('Next with'); await p.tap('Start game'); await p.has('Lanterns, you’re up'); await p.shot('d0-first-ready');
  const before = await p.saved(); await p.tap('Practice round first'); await p.has('Nothing here is scored'); await p.shot('d1-practice-ready'); await p.tap('Skip practice'); assert.deepEqual((await p.saved()).game, before.game);
  await p.tap('Practice round first'); await toPlay(p); await p.has('swipe down'); await p.shot('d2-practice'); const down = async () => { await p.drag(333, 100, 0, 110); await p.page.waitForTimeout(500); };
  await down(); await p.has('Swipe up to pass'); await p.drag(333, 210, 0, -110); await p.page.waitForTimeout(500); assert.ok(await p.page.locator('.play.silent').count()); await p.has('No talking'); await p.shot('d3-practice-act');
  // Leaving halfway keeps the practice, and the match behind it.
  await p.tap('Pause'); await p.tap('Save and go home'); await p.tap('Carry on your game'); await p.tap('Carry on'); await p.page.locator('.play .word .fit').waitFor(); await down(); await down(); await down(); await p.has('ready!'); await p.has('does not count'); await p.shot('d4-practice-done');
  await p.tap('Start the match'); const after = await p.saved(); assert.deepEqual(after.game, before.game); assert.deepEqual(after.seen, before.seen); await toPlay(p); await p.ctx.close();
});

test('missed words can be reviewed and replayed without changing the result', async () => {
  const p = await open(); await p.tap('Got it'); await p.patch({ rounds: 1 }); await p.tap('Play', true); await p.page.locator('.m3').click(); await p.tap('Mix all six decks'); await p.tap('Next with'); await p.tap('Start game'); const missed = [];
  for (const t of [0, 1]) { await toPlay(p); await p.drag(200, 400, -120, 0); await p.page.waitForTimeout(500); if (!t) { await p.drag(200, 400, -120, 0); await p.page.waitForTimeout(500); } await p.drag(200, 400, 120, 0); await p.page.waitForTimeout(500); await p.tap('Pause'); await p.tap('End this turn'); await p.page.locator('.results').waitFor(); missed.push(...(await log(p)).filter(a => a.mark !== 'correct').map(a => a.word)); await p.tap(t ? 'See who won' : 'Next:'); }
  await p.has('Player 1 wins!'); await p.shot('d5-winner'); await p.fits('winner'); const won = (await p.saved()).game; await p.tap('Missed words (4)'); assert.deepEqual((await p.page.locator('.words .w').allInnerTexts()).map(t => t.split('\n')[0]), missed); await p.shot('d6-missed'); await p.fits('missed');
  await p.page.locator('.words .open').first().click(); await p.has('Meaning'); await p.tap('Close'); await p.tap('Play these words'); await p.has('4 cards'); await p.shot('d7-missed-ready'); await toPlay(p); const got = [];
  for (let i = 0; i < 4; i++) { got.push((await p.page.locator('.play .word .fit').innerText()).replace(/\n/g, ' ')); await p.drag(200, 400, -120, 0); await p.page.waitForTimeout(500); } assert.deepEqual(got.sort(), [...missed].sort());
  await p.page.locator('.results').waitFor(); await p.shot('d8-missed-results'); await p.tap('Back to the results'); await p.has('Player 1 wins!'); assert.deepEqual((await p.saved()).game, won); await p.ctx.close();
});

test('a whole four team match with every deck and level adds up', async () => {
  const p = await open({ viewport: { width: 1280, height: 720 } }); await p.tap('Got it'); await p.patch({ rounds: 3, countdown: 0, levels: ['easy', 'medium', 'hard'], penalty: 1 }); await p.tap('Play', true); await p.page.locator('.m2').click(); await p.tap('Mix all six decks'); await p.tap('Next with'); await p.tap('Add a team'); await p.tap('Add a team'); await p.tap('Start game');
  const want = [0, 0, 0, 0], kinds = {}, words = new Set();
  for (let t = 0; t < 12; t++) {
    await toPlay(p); for (let i = 0; i < 5; i++) { const ok = (t * 7 + i * 3) % 4 !== 0; await p.page.keyboard.press(ok ? 'ArrowDown' : 'ArrowUp'); want[t % 4] += ok ? 1 : -1; await p.page.waitForTimeout(450); }
    if (t === 5) { await p.page.reload(); await p.tap('Carry on your game'); await p.has('Paused'); } else await p.page.keyboard.press('Escape');
    await p.tap('End this turn'); await p.page.locator('.results').waitFor(); const g = (await p.saved()).game; for (const a of g.live.log) { assert.ok(!words.has(a.word), a.word + ' came up twice'); words.add(a.word); }
    (kinds[g.live.round] ??= []).push(g.live.log.slice(0, 5).map(a => a.deckId === 'act').join());
    if (t === 2) { const row = p.page.locator('.words li').first(), was = g.live.log[0].mark; await row.getByRole('button', { name: was === 'correct' ? 'Passed' : 'Correct' }).click(); want[2] += was === 'correct' ? -2 : 2; }
    if (t < 11) { await p.tap('Scores'); await p.has(`Round ${Math.floor((t + 1) / 4) + 1} of 3`); if (t === 5) await p.shot('e1-board'); await p.tap('get ready'); } else await p.tap('See who won');
  }
  for (const r of Object.values(kinds)) assert.equal(new Set(r).size, 1, 'one team had more acting cards');
  await p.page.waitForTimeout(2500); const rows = await p.page.locator('.ranks li').evaluateAll(l => l.map(e => [e.querySelector('.rank-name').firstChild.textContent, +e.querySelector('.pts-n').textContent, [...e.querySelectorAll('.rs>span>[aria-hidden]')].reduce((n, x) => n + +x.lastChild.textContent, 0)]));
  const names = (await p.saved()).game.players.map(x => x.name); for (const [n, total, sum] of rows) { assert.equal(total, want[names.indexOf(n)], n); assert.equal(sum, total, n + ' rounds do not add up'); } await p.shot('e2-winner'); await p.ctx.close();
});

const custom = (p, cards, extra = {}) => p.page.evaluate(([cards, extra]) => { const k = 'yalla-guess:v1', o = JSON.parse(localStorage.getItem(k)); o.decks = { deck_x: { id: 'deck_x', name: 'Mine', colour: '#FFD447', icon: 'Stars', cards } }; o.order = ['deck_x']; o.picked = ['deck_x']; Object.assign(o.settings, extra); localStorage.setItem(k, JSON.stringify(o)); }, [cards, extra]).then(() => p.page.reload());
const turn = async (p, n) => { await toPlay(p); for (let k = 0; k < n; k++) { await p.drag(200, 400, -120, 0); await p.page.waitForTimeout(460); } await p.tap('Pause'); await p.tap('End this turn'); await p.page.locator('.results').waitFor(); };

test('nothing wipes a match without asking', async () => {
  const p = await open(); await p.tap('Got it'); await p.patch({ rounds: 1 }); await p.tap('Play', true); await p.page.locator('.m2').click(); await p.tap('Next with'); await p.tap('Start game');
  await turn(p, 2); await p.tap('Next:'); await turn(p, 1); await p.shot('a1-last-results');
  const before = JSON.stringify((await p.saved()).game);
  await p.tap('Restart match'); await p.has('Restart the match?'); await p.shot('a2-restart'); await p.tap('Keep scores'); assert.equal(JSON.stringify((await p.saved()).game), before, 'cancelling changed the match');
  await p.tap('Restart match'); await p.page.keyboard.press('Escape'); assert.equal(JSON.stringify((await p.saved()).game), before, 'Escape changed the match');
  await p.tap('Home', true); await p.tap('Carry on your game'); await p.tap('See who won'); await p.has('Lanterns win!'); await p.has('2 points');
  // Going home keeps the finished match, and starting another one asks first.
  await p.tap('Home', true); await p.tap('See your last match'); await p.has('Lanterns win!'); await p.tap('Home', true);
  await p.tap('Play', true); await p.page.locator('.m1').click(); await p.tap('Next with'); await p.tap('Start game'); await p.has('results of your last match'); await p.tap('Keep it'); assert.equal((await p.saved()).game.phase, 'winner');
  await p.tap('Start game'); await p.tap('Start new'); await p.has('Get ready'); await turn(p, 1);
  // The phone's Back button leaves the game saved.
  await p.page.goBack(); await p.tap('Carry on your game'); await p.page.locator('.results').waitFor(); await p.ctx.close();
});

test('custom seconds go from 15 to 300 by button or by typing', async () => {
  const p = await open(); await p.tap('Got it'); await p.tap('Settings'); await p.tap('Other'); const box = p.page.locator('.num'), secs = async () => (await p.saved()).settings.secs;
  await p.tap('Raise seconds'); assert.equal(await secs(), 65); for (let i = 0; i < 6; i++) await p.tap('Raise seconds'); assert.equal(await secs(), 95, 'stopped at a preset');
  for (let i = 0; i < 20; i++) if (!(await p.page.getByRole('button', { name: 'Lower seconds' }).isDisabled())) await p.tap('Lower seconds'); assert.equal(await secs(), 15);
  await box.fill('300'); assert.equal(await secs(), 300); assert.ok(await p.page.getByRole('button', { name: 'Raise seconds' }).isDisabled());
  for (const [t, n] of [['142', 140], ['5', 15], ['999', 300], ['', 300], ['120', 120]]) { await box.fill(t); await box.press('Enter'); assert.equal(await secs(), n, `typed ${t}`); assert.equal(await box.inputValue(), String(n)); }
  await p.shot('a3-seconds'); await p.fits('custom seconds'); await p.tap('45'); assert.equal(await secs(), 45); assert.equal(await box.count(), 0); await p.ctx.close();
});

test('tie-breaker results and corrections never clash', async () => {
  const p = await open(); await p.tap('Got it');
  await p.page.evaluate(() => { const k = 'yalla-guess:v1', o = JSON.parse(localStorage.getItem(k)); const log = n => Array.from({ length: n }, (_, i) => ({ deckId: 'family', cardId: 'x' + i, word: 'w' + i, mark: 'correct' }));
    o.game = { mode: 'team', players: [{ name: 'Lanterns', look: 0, adjust: 0 }, { name: 'Crescents', look: 1, adjust: 0 }], deckIds: ['family'], rules: { secs: 60, rounds: 1, levels: ['easy'], penalty: 0, repeat: false }, phase: 'winner', turns: [{ player: 0, round: 1, tiebreak: false, log: log(5) }, { player: 1, round: 1, tiebreak: false, log: log(5) }, { player: 0, round: 2, tiebreak: true, log: log(1) }, { player: 1, round: 2, tiebreak: true, log: log(2) }], live: { player: 1, round: 2, tiebreak: true, log: [] }, card: null, leftMs: 0, tie: [0, 1], tieTurns: 2 }; localStorage.setItem(k, JSON.stringify(o)); });
  await p.page.reload(); await p.tap('See your last match'); const top = async () => (await p.page.locator('.win-top').innerText()).replace(/\n+/g, '\n');
  assert.equal(await top(), 'Crescents win!\n5–5 after regular rounds\nWon the tie-breaker 2–1'); await p.page.waitForTimeout(1200); await p.shot('a4-tie-winner'); await p.fits('tie winner');
  await p.tap('Fix scores'); await p.tap('Tie-breaker', true); await p.shot('a5-tie-fix'); await p.tap('Give Lanterns a point'); assert.match(await top(), /a tie!/); await p.tap('Give Lanterns a point'); assert.equal(await top(), 'Lanterns win!\n5–5 after regular rounds\nWon the tie-breaker 3–2');
  await p.tap('Regular rounds'); await p.tap('Give Crescents a point'); assert.equal(await top(), 'Crescents win!\n6 points'); assert.equal(await p.page.getByText('Tie-breaker').count(), 0); await p.ctx.close();
});

test('no words at a level and a used-up deck each say so, and keep the match', async () => {
  const p = await open(); await p.tap('Got it'); await custom(p, [{ id: 'a', word: 'One', level: 'easy' }, { id: 'b', word: 'Two', level: 'easy' }, { id: 'c', word: 'Three', level: 'hard' }], { levels: ['medium'] });
  await p.tap('Play', true); await p.page.locator('.m2').click(); await p.tap('Next with'); await p.has('No words at this difficulty'); assert.ok(await p.page.getByRole('button', { name: 'Start game' }).isDisabled());
  await p.tap('Easy'); await p.tap('Medium'); await p.tap('Start game'); await toPlay(p); await p.drag(200, 400, -120, 0); await p.page.waitForTimeout(460); await p.drag(200, 400, -120, 0); await p.page.locator('.results').waitFor();
  await p.tap('Change deck'); await p.has('2 cards ready for Crescents'); await p.tap('Hard'); await p.tap('Easy'); await p.has('1 card ready for Crescents'); await p.shot('a6-change'); await p.fits('change'); await p.tap('Medium'); await p.tap('Hard'); await p.has('0 cards ready'); assert.ok(await p.page.getByRole('button', { name: 'Use these cards' }).isDisabled()); await p.tap('Back');
  await p.tap('Next: Crescents'); await turn(p, 0); await p.tap('Next: Lanterns'); await p.has('already guessed every word'); assert.equal(await p.page.getByRole('button', { name: 'Tap to start' }).count(), 0); await p.shot('a7-used');
  await p.tap('Change cards'); await p.tap('Hard'); await p.has('1 card ready for Lanterns'); await p.tap('Use these cards'); await p.has('Lanterns, you’re up'); const g = (await p.saved()).game; assert.equal(g.turns.length, 2); assert.equal(g.turns[0].log.length, 2); await toPlay(p); await p.has('Three');
  // The other message: the words for this level have been switched off since the match began.
  await p.tap('Pause'); await p.tap('End this turn'); await p.tap('Next:'); await p.page.evaluate(() => { const k = 'yalla-guess:v1', o = JSON.parse(localStorage.getItem(k)); o.game.rules.levels = ['medium']; localStorage.setItem(k, JSON.stringify(o)); }); await p.page.reload(); await p.tap('Carry on your game'); await p.has('There are no medium words in this deck'); await p.ctx.close();
});

for (const [w, h] of [[667, 320], [667, 375], [844, 390], [932, 430]]) test(`landscape ${w}x${h}: home and Get Ready fit with nothing overlapping`, async () => {
  const p = await open({ ...PHONE, viewport: { width: w, height: h } }); await p.tap('Got it');
  const check = async (what, q) => { const bad = await p.page.evaluate(q => { const out = [], B = [...document.querySelectorAll(q)].map(e => [e.textContent || e.className.baseVal || e.className, e.getBoundingClientRect()]); if (document.documentElement.scrollHeight > innerHeight + 1) out.push('page scrolls'); for (const [n, r] of B) if (r.bottom > innerHeight + 1 || r.top < -1 || r.right > innerWidth + 1 || r.left < -1) out.push(n + ' is off screen'); B.forEach(([n, a], i) => B.slice(i + 1).forEach(([m, b]) => { if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`${n} overlaps ${m}`); })); return out.join('; '); }, q); assert.equal(bad, '', what); };
  for (const deckIds of [['act'], ['family', 'places', 'act'], ['nothing'], ['act', 'first turn']]) {
    await SEED(p.page, ['Mountain Climbers', 'B'], 'team', 'board'); await p.page.evaluate(d => { const k = 'yalla-guess:v1', o = JSON.parse(localStorage.getItem(k)); o.game.phase = 'ready'; o.game.deckIds = d; if (d[1] === 'first turn') { o.game.deckIds = ['act']; o.game.turns = []; o.game.live.round = 1; } localStorage.setItem(k, JSON.stringify(o)); }, deckIds); await p.page.reload();
    await p.has('Carry on'); await check('home', '.home .ibtn, .home .btn, .home .mark, .home .text'); await p.shot(`b1-home-${w}`); await p.tap('Carry on your game'); await p.page.locator('.ready').waitFor(); await check('ready ' + deckIds, '.ready .btn, .ready h1, .ready p, .ready .ways, .ready .hold'); await p.shot(`b2-ready-${w}-${deckIds.length}`);
    assert.equal(await p.page.getByText('keyboard').count(), 0, 'keyboard help on a phone');
  }
  await p.ctx.close();
});

test('approved cards show their learning card, and an ended turn says so', async () => {
  const p = await open(); await p.tap('Got it'); await SEED(p.page, ['A', 'B'], 'team', 'results'); await p.page.reload(); await p.tap('Carry on your game');
  await p.page.locator('.words .info').nth(2).click(); await p.has('Sahih al-Bukhari 5986'); await p.has('Talk about it'); await p.shot('96-learn'); await p.tap('Close'); await p.tap('Next: B'); await toPlay(p); await p.tap('Pause'); await p.tap('End this turn'); await p.has('Turn ended'); assert.equal(await p.page.getByText('Time ran out').count(), 0); await p.ctx.close();
});

test('small and large phones: nothing cut off, long words stay whole', async () => {
  for (const [w, h] of [[320, 568], [360, 640], [430, 932], [820, 1180]]) {
    const p = await open({ ...PHONE, viewport: { width: w, height: h } }); await p.fits(`home ${w}`); if (w === 320) await p.shot('80-small-home'); await p.tap('Got it');
    await p.page.evaluate(() => { const k = 'yalla-guess:v1', o = JSON.parse(localStorage.getItem(k)); o.decks = { deck_x: { id: 'deck_x', name: 'Long words', colour: '#FFD447', icon: 'Stars', cards: [{ id: 'a', word: 'Extraordinary responsibilities towards grandparents and neighbours', level: 'easy' }] } }; o.order = ['deck_x']; o.picked = ['deck_x']; localStorage.setItem(k, JSON.stringify(o)); }); await p.page.reload();
    await p.tap('Play', true); await p.fits(`modes ${w}`); await p.page.locator('.m2').click(); await p.fits(`decks ${w}`); await p.tap('Next with'); await p.fits(`setup ${w}`); if (w === 320) await p.shot('81-small-setup'); await p.tap('Start game'); await p.fits(`ready ${w}`); if (w === 320) await p.shot('82-small-ready'); await toPlay(p); if (w === 320) await p.shot('83-small-play'); if (w === 820) await p.shot('84-tablet-play');
    const over = await p.page.evaluate(() => { const b = document.querySelector('.fit'), s = b.firstElementChild; return [s.scrollWidth - b.clientWidth, s.offsetHeight - b.clientHeight]; }); assert.ok(over[0] <= 1 && over[1] <= 1, `word overflows at ${w}: ${over}`);
    await p.ctx.close();
  }
});

// A few at a time: quick, without starving the timers. AT=6 runs six.
await Promise.all(Array.from({ length: +process.env.AT || 3 }, (_, i) => i).map(async () => { while (queue.length) await run(queue.shift()); }));
await browser.close(); try { process.kill(-server.pid); } catch { /* already stopped */ }
if (problems.length) console.log('Browser problems:\n' + [...new Set(problems)].join('\n'));
console.log(failed || problems.length ? `${failed} failed` : 'All passed'); process.exit(failed || problems.length ? 1 : 0);
