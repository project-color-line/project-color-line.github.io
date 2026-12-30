import { html, render, useEffect, useLayoutEffect, useState, useStore, useNav, startNav, Overlays, toast, nav } from './ui/lib.js';
import { Home, How, Premium } from './ui/home.js';
import { Modes, Options, Packs, Players, Setup, party } from './ui/setup.js';
import { Local } from './ui/play.js';
import { Champion, Result } from './ui/result.js';
import { WordsHome, Pack } from './ui/words.js';
import { History } from './ui/history.js';
import { applySettings, Settings } from './ui/settings.js';
import { Online, probe } from './ui/online.js';
import { persistent } from './store.js';
import { startInstall } from './install.js';

const SCREENS = { hjem: Home, regler: How, premium: Premium, spillere: Players, oppsett: Setup, modus: Modes, pakker: Packs, valg: Options, spill: Local, resultat: Result, karing: Champion, ord: WordsHome, pakke: Pack, historikk: History, innstillinger: Settings, nett: Online };

function App() {
  const db = useStore(), route = useNav(), [online, setOnline] = useState(false);
  useLayoutEffect(applySettings, [db.settings]);
  useEffect(() => {
    const code = () => /^#rom-([a-z0-9]{4,6})$/i.exec(location.hash)?.[1].toUpperCase();
    const invited = () => probe().then(ok => { setOnline(ok); const c = code(); if (ok && (c || db.net)) { if (!db.net || nav.top.name !== 'nett') nav.go('nett', { code: c }); } else if (c) toast('Får ikke kontakt med spillserveren. Åpne lenken på nytt om litt.'); });
    invited(); addEventListener('hashchange', () => { if (code()) invited(); }); // Lenken til et rom kan åpnes mens spillet alt er fremme.
    if (!persistent) toast('Lagring er sperret her. Partiet lever til du lukker siden.');
  }, []);
  if (!nav.stack.some(r => r.name === 'nett')) party.online = null;
  const View = SCREENS[route.name] ?? Home;
  return html`<${View} key=${nav.stack.length + route.name + (route.params.id ?? '')} ...${route.params} online=${online} /><${Overlays} />`;
}

// Høyden følger det synlige området, slik at hovedknappen aldri havner bak skjermtastaturet.
const vv = globalThis.visualViewport;
const fit = () => { if (vv && Math.abs(vv.scale - 1) < 0.02) { document.documentElement.style.setProperty('--h', `${Math.round(vv.height)}px`); scrollTo(0, 0); } };
vv?.addEventListener('resize', fit); fit();
addEventListener('focusin', e => { if (e.target.matches('input,textarea')) setTimeout(() => e.target.scrollIntoView({ block: 'nearest' }), 250); });
startNav(); startInstall(); applySettings();
render(html`<${App} />`, document.getElementById('app'));
