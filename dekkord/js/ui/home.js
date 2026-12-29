import { html, useState, useRef, Button, Screen, Icon, cx, nav, sound, buzz, Sheet, genitive } from './lib.js';
import { CardBack, Mark, Star, Avatar } from './art.js';
import { db, set } from '../store.js';
import { modeById } from '../core/rules.js';
import { activeSeries, startLocal, startProblem } from '../local.js';

function Deck() {
  const [held, hold] = useState(false);
  const off = () => hold(false);
  return html`<div class=${cx('deck', held && 'held')} onPointerDown=${() => { hold(true); buzz(8); }} onPointerUp=${off} onPointerLeave=${off} onPointerCancel=${off} onContextMenu=${e => e.preventDefault()}>
    <${CardBack} tone="c" cls="c" /><${CardBack} tone="b" cls="b" /><${CardBack} tone="a" cls="a" />
    <${Star} x="9%" y="6%" s=".95" /><${Star} x="83%" y="12%" s=".45" color="var(--head)" /><${Star} x="91%" y="70%" s=".62" color="var(--r-sivil)" />
  </div>`;
}

export function Home({ online }) {
  const { live, draft, history } = db;
  const ready = draft.players.length >= 3;
  const series = activeSeries();
  const played = history.some(h => h.groupId === draft.groupId);
  const quick = () => { const p = startLocal(); if (p) nav.go('oppsett', { start: p.empty }); };
  const local = () => { if (!db.seenHow) nav.go('regler', { first: true }); else nav.go(ready ? 'oppsett' : 'spillere', {}); };
  return html`<div class="screen home">
    <header class="top"><${Mark} size="50" />
      <i /><div class="right"><button type="button" class="pill" onClick=${() => nav.go('premium')}><span><${Icon} n="gem" size="19" />Premium</span></button></div></header>
    <main class="scroll">
      <${Deck} />
      <div class="title"><h1>DEKKORD</h1><p>Hvem bløffer best?</p></div>
    </main>
    <footer class="foot">
      ${live ? html`<${Button} arrow onClick=${() => nav.go('spill')}><span class="two">Fortsett partiet<small>Runde ${live.game.round}, ${live.game.active.length} spillere igjen</small></span><//>
        <${Button} kind="line" arrow onClick=${local}>Spill på én mobil<//>`
      : html`<${Button} arrow onClick=${local}>Spill på én mobil<//>
        ${ready && played && html`<${Button} kind="line" arrow onClick=${quick}><span class="two">${series ? 'Neste parti i serien' : 'Spill igjen'}<small>${draft.name}, ${modeById(draft.rules.mode).name}${series ? `, parti ${series.games.length + 1} av ${series.length}` : ''}</small></span><//>`}`}
      ${online && html`<${Button} kind="line" arrow onClick=${() => nav.go('nett')}>Spill på nett<//>`}
      <nav aria-label="Mer"><button type="button" onClick=${() => nav.go('ord')}>Ord</button><button type="button" onClick=${() => nav.go('historikk')}>Historikk</button><button type="button" onClick=${() => nav.go('innstillinger')}>Innstillinger</button></nav>
    </footer>
  </div>`;
}

export function Premium() {
  const items = [
    ['Ordpakker', `30 kategorier med 240 par, og egne par med interne vitser.`, 'edit', () => nav.go('ord')],
    ['Spesialmoduser', 'Kaos, Dobbeltagent, Muldvarpen, Narren, Livvakten, Dusørjakt og Duellen.', 'bolt', () => nav.go('modus', { tab: 'spesial' })],
    ['Temaer', 'Midnatt, Nordlys og Papir.', 'eye', () => nav.go('innstillinger')],
    ['Statistikk', 'Seire, roller og gjetninger for hver vennegjeng.', 'clock', () => nav.go('historikk')],
  ];
  return html`<${Screen} title="Premium">
    <p class="lead">Dette er din egen fullversjon. Alt er åpent for alle som spiller, og ingenting må kjøpes.</p>
    <div class="premium-list">${items.map(([t, s, i, go]) => html`<button type="button" class="pick" onClick=${go}><${Icon} n=${i} /><b>${t}<small>${s}</small></b><${Icon} n="chev" size="18" /></button>`)}</div>
    <h2 class="sec">Dette er også med</h2>
    <p>Lagrede vennegjenger og regelsett, serier på 3, 5 og 7 partier, hintlogg, Kveldens sitat og spill uten nett.</p>
  <//>`;
}

const P = (name, color, symbol) => ({ name, color, symbol });
const SCENES = [
  ['Alle får et ord. Nesten.', 'De fleste får samme ord. Imposteren får et ord som ligner. Mr. White får et tomt kort.',
    html`<div style="width:112px;transform:rotate(-7deg)"><${CardBack} tone="b" /></div><div style="width:122px;transform:rotate(5deg)"><${CardBack} /></div>`],
  ['Si ett ord hver', 'Hintet skal vise at du kjenner ordet, uten å røpe det. Ikke si selve ordet, første bokstav eller noe som er sagt før.',
    html`<div class="talk"><div><${Avatar} p=${P('Olav', 0, 0)} size="38" /><span>påske</span></div><div class="me"><${Avatar} p=${P('Henrik', 2, 4)} size="38" /><span>Nederland</span></div><div><${Avatar} p=${P('Even', 3, 2)} size="38" /><span>bukett</span></div></div>`],
  ['Stem ut den dere mistenker', 'De sivile vinner når alle bedragerne er ute. Bedragerne vinner når de er like mange som de andre. Mr. White får gjette ordet hvis hen blir stemt ut.',
    html`<div class="crowd" style="max-width:250px">${['Olav', 'Henrik', 'Even', 'Sara', 'Ida', 'Jonas'].map((n, i) => html`<span class=${cx('face', i === 2 && 'gone')}><${Avatar} p=${P(n, i, i)} size="52" />${n}</span>`)}</div>`],
];
export function How({ first }) {
  const [i, go] = useState(0);
  const end = () => { set('seenHow', true); if (first) nav.swap(db.draft.players.length >= 3 ? 'oppsett' : 'spillere'); else nav.back(); };
  const [title, text, art] = SCENES[i], x0 = useRef(0);
  const step = d => { const n = i + d; if (n >= 0 && n < 3) { go(n); sound('trykk'); } };
  return html`<${Screen} title="Slik spiller dere" onBack=${() => i ? go(i - 1) : nav.back()} right=${html`<button type="button" class="btn quiet" onClick=${end}>${first ? 'Hopp over' : 'Lukk'}</button>`}
    foot=${html`<div class="dots" aria-label=${`Side ${i + 1} av 3`}>${SCENES.map((_, k) => html`<i class=${k === i ? 'on' : ''} />`)}</div><${Button} arrow onClick=${() => i < 2 ? go(i + 1) : end()}>${i < 2 ? 'Neste' : first ? 'Legg til spillere' : 'Ferdig'}<//>`}>
    <div class="stack" style="min-height:100%" onPointerDown=${e => { x0.current = e.clientX; }} onPointerUp=${e => { const d = e.clientX - x0.current; if (Math.abs(d) > 60) step(d < 0 ? 1 : -1); }}>
      <div class="how" key=${i}><div class="scene">${art}</div><h2>${title}</h2><p class="lead">${text}</p></div></div>
  <//>`;
}
