import { useEffect, useState } from 'preact/hooks';
import { setting, useStore, wipe } from '../store';
import { askTilt, canInstall, canVibrate, hasTilt, install, isApple, isInstalled, onInstallable, TRIAL } from '../device';
import { go } from '../nav';
import { screenAngle, THRESHOLD } from '../engine/tilt';
import { Ask, Btn, Page, Seg, Stepper, Switch } from './bits';
import { LevelField, SecondsField } from './setup';
import { brand } from '../brand';

export function Settings() {
  const s = useStore().settings, [ask, setAsk] = useState(false), [said, setSaid] = useState(''), [, bump] = useState(0);
  useEffect(() => { const f = () => bump(n => n + 1); onInstallable.add(f); return () => { onInstallable.delete(f); }; }, []);
  return <Page title="Settings" back="home">
    {said && <p class="say" role="status">{said}</p>}
    <SecondsField />
    <Seg label="Countdown" options={[[3, '3 seconds'], [5, '5 seconds'], [10, '10 seconds']]} value={s.countdown} onPick={v => setting({ countdown: v })} />
    <LevelField />
    <Stepper label="Rounds" value={s.rounds} min={1} max={10} set={v => setting({ rounds: v })} />
    <Seg label="Answer by" options={hasTilt ? [['swipe', 'Swipe'], ['tilt', 'Tilt'], ['both', 'Both']] : [['swipe', 'Swipe']]} value={s.controls} onPick={v => setting({ controls: v as typeof s.controls })} hint={hasTilt ? undefined : 'Tilting needs a phone or tablet with a motion sensor.'} />
    {hasTilt && s.controls !== 'swipe' && <TiltTest />}
    <Seg label="Passing costs" options={[[0, 'Nothing'], [1, '1 point']]} value={s.penalty} onPick={v => setting({ penalty: v as 0 | 1 })} />
    <div class="switches"><Switch label="Sound effects" on={s.sound} set={v => setting({ sound: v })} />
      <Switch label="Vibration" hint={canVibrate ? undefined : isApple ? 'iPhones do not allow this in web apps' : 'Not available on this device'} disabled={!canVibrate} on={s.vibrate && canVibrate} set={v => setting({ vibrate: v })} />
      <Switch label="Learning points after rounds" on={s.learn} set={v => setting({ learn: v })} />
      <Switch label="Repeat words" hint="Quick Play only. Teams and players never score the same word twice." on={s.repeat} set={v => setting({ repeat: v })} />
      <Switch label="Less movement" on={s.reduced} set={v => setting({ reduced: v })} />
      <Switch label="Keep screen awake" on={s.awake} set={v => setting({ awake: v })} /></div>
    {!TRIAL && !isInstalled() && <section class="panel"><h2>Put it on your home screen</h2><p>It opens full screen, works offline and keeps your decks safer.</p>{canInstall() ? <Btn icon="install" onClick={() => void install()}>Install</Btn> : <p>{isApple ? 'In Safari, tap Share, then Add to Home Screen.' : 'Open your browser’s menu and choose Install or Add to home screen.'}</p>}</section>}
    <section class="panel"><h2>Your data stays on this device</h2><p>No account, tracking or cookies. Decks, names and scores are saved here only.</p><Btn kind="coral" icon="bin" onClick={() => setAsk(true)}>Delete everything here</Btn></section>
    <nav class="links" aria-label="Policies">{PAGES.map(([id, t]) => <button type="button" class="text" key={id} onClick={() => go('about:' + id)}>{t}</button>)}</nav>
    {ask && <Ask title="Delete everything?" text="Your own decks, edits, names, scores and settings will be removed from this device. This cannot be undone." yes="Delete" onNo={() => setAsk(false)} onYes={() => { wipe(); setAsk(false); setSaid('Everything saved on this device has been deleted.'); scrollTo(0, 0); }} />}
  </Page>;
}

function TiltTest() {
  const s = useStore().settings, [a, setA] = useState<number | null>(null), [on, setOn] = useState(false), [no, setNo] = useState(false);
  useEffect(() => { if (!on) return; const f = (e: DeviceOrientationEvent) => { if (e.beta !== null && e.gamma !== null) setA(screenAngle(e.beta, e.gamma)); }; addEventListener('deviceorientation', f); return () => removeEventListener('deviceorientation', f); }, [on]);
  const d = a === null ? 0 : a - s.neutral, t = THRESHOLD[s.sensitivity];
  return <section class="panel"><h2>Tilt</h2><Seg label="Sensitivity" options={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} value={s.sensitivity} onPick={v => setting({ sensitivity: v })} />
    {!on ? <Btn kind="quiet" onClick={async () => { if (await askTilt()) setOn(true); else setNo(true); }}>Test and calibrate</Btn>
      : <><p class="tilt-read" role="status">{a === null ? 'Waiting for the sensor…' : d < -t ? 'Down: correct' : d > t ? 'Up: pass' : 'Upright: ready'}</p><Btn kind="quiet" disabled={a === null} onClick={() => setting({ neutral: Math.round(Math.max(-45, Math.min(45, a!))) || 1 })}>This is upright</Btn>{s.neutral !== 0 && <Btn kind="link" onClick={() => setting({ neutral: 0 })}>Work it out each round instead</Btn>}</>}
    {no && <p role="alert" class="warn">Motion access was not allowed. You can still swipe.</p>}</section>;
}

const hasContact = !!(brand.owner && brand.contactEmail);
export const PAGES: [string, string][] = [['privacy', 'Privacy'], ['terms', 'Terms'], ['refunds', 'Refunds'], ['cookies', 'Cookies'], ['sources', 'Sources'], ...(hasContact ? [['contact', 'Contact'] as [string, string]] : [])];

export function About({ page }: { page: string }) {
  const id = PAGES.some(p => p[0] === page) ? page : 'privacy';
  return <Page title={PAGES.find(p => p[0] === id)![1]} back="home"><nav class="links tabs" aria-label="Policies">{PAGES.map(([p, t]) => <button type="button" class="text" key={p} aria-current={p === id ? 'page' : undefined} onClick={() => go('about:' + p, true)}>{t}</button>)}</nav>
    <article class="prose">{TEXT[id]()}<p class="muted">Last updated 26 December 2026.</p></article></Page>;
}
const TEXT: Record<string, () => any> = {
  privacy: () => <><p>{brand.name} does not collect personal information. There is no account, no advertising and no tracking.</p>
    <h2>What is saved, and where</h2><p>Your decks, team and player names, scores and settings are saved on the device you are using. They are not sent to us or anyone else.</p>
    <h2>Children</h2><p>The game is made for children to play with a parent, teacher or other adult. It never asks a child for personal details. Player names are optional, made-up names are filled in for you, and any name typed in stays on the device. If a future version ever needed to collect information about a child, it would ask a parent or guardian for consent first.</p>
    <h2>Sharing a deck</h2><p>When you send a deck, your phone’s own share menu opens and you choose where it goes. The file holds the deck’s words and notes only.</p>
    <h2>The website host</h2><p>Like any website, the service that hosts the game may briefly record technical details such as an IP address when the game is first loaded. We do not use those records.</p>
    <h2>Motion sensor</h2><p>If you turn on tilt controls, the game reads the phone’s angle to spot an answer. The readings are not saved.</p>
    <h2>Deleting your data</h2><p>Open Settings and tap Delete everything here. It is removed from the device straight away. We hold no copy, so there is nothing else to request.</p></>,
  terms: () => <><p>{brand.name} is free to use at home, in class and at clubs.</p>
    <h2>Fair use</h2><p>Please keep custom decks kind and suitable for the people playing. You are responsible for the words and notes you add.</p>
    <h2>Playing safely</h2><p>Play with enough space around you, especially for Act It Out. Children should play with an adult nearby.</p>
    <h2>Learning content</h2><p>Learning cards are short summaries to start a conversation. They are not religious rulings. For questions of belief or practice, ask a qualified teacher.</p>
    <h2>No guarantee</h2><p>The game is provided as it is. Saved decks can be lost if a device is reset or its browser data is cleared, so keep a copy of anything important. Nothing here limits rights that the law gives you.</p></>,
  refunds: () => <p>{brand.name} is free. It has no purchases, subscriptions, adverts or hidden fees, so there is never anything to refund.</p>,
  cookies: () => <><p>{brand.name} does not use cookies.</p><h2>What it uses instead</h2><p>It uses your browser’s local storage for one purpose: remembering your decks, names, scores and settings. It also keeps a copy of the game itself so that it works offline. Both are needed for the game to do its job, and neither tracks you.</p><h2>Your choice</h2><p>You can clear everything at any time in Settings.</p></>,
  sources: () => <><p>Religious learning points in the built-in decks are added only after a source has been checked and a teacher has approved the card. Each one names its source.</p>
    <h2>Pictures and sounds</h2><p>All pictures and sounds are original to this game.</p><h2>Lettering</h2><p>Baloo Bhaijaan 2 by the Baloo project authors, used under the <a href="https://openfontlicense.org" target="_blank" rel="noopener noreferrer">SIL Open Font License 1.1</a>.</p></>,
  contact: () => <p>{brand.name} is run by {brand.owner}. Email <a href={`mailto:${brand.contactEmail}`}>{brand.contactEmail}</a>.</p>,
};
