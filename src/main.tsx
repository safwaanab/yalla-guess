import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import '@fontsource-variable/baloo-bhaijaan-2/wght.css';
import './style.css';
import { useStore } from './store';
import { TRIAL } from './device';
import { go, startNav, useRoute } from './nav';
import { Countdown, Play, Ready } from './ui/play';
import { Board, Missed, Results, Winner } from './ui/after';
import { Decks, Home, How, Modes, Setup } from './ui/setup';
import { DeckEdit, MyDecks } from './ui/decks';
import { About, Settings } from './ui/settings';

function App() {
  const s = useStore(), [r, arg = ''] = useRoute().split(':');
  useEffect(() => { document.documentElement.classList.toggle('calm', s.settings.reduced); }, [s.settings.reduced]);
  const g = s.game;
  useEffect(() => { if ((r === 'game' || r === 'change' || r === 'missed') && !g) go('home', true); }, [r, g]);
  if (r === 'game') {
    if (!g) return null;
    const key = `${g.turns.length}-${g.phase}`;
    switch (g.phase) {
      case 'ready': return <Ready key={key} g={g} />;
      case 'countdown': return <Countdown key={key} g={g} />;
      case 'play': return <Play key={key} g={g} />;
      case 'results': return <Results key={key} g={g} />;
      case 'board': return <Board key={key} g={g} />;
      case 'winner': return <Winner key={key} g={g} />;
    }
  }
  switch (r) {
    case 'modes': return <Modes />;
    case 'decks': return <Decks />;
    case 'change': return <Decks change />;
    case 'missed': return g && <Missed g={g} />;
    case 'setup': return <Setup />;
    case 'how': return <How />;
    case 'mydecks': return <MyDecks />;
    case 'deck': return <DeckEdit key={arg} id={arg} />;
    case 'settings': return <Settings />;
    case 'about': return <About page={arg || 'privacy'} />;
    default: return <Home />;
  }
}
startNav();
render(<App />, document.getElementById('app')!);

if (import.meta.env.PROD && 'serviceWorker' in navigator && !TRIAL) {
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* still plays online */ }); });
}
