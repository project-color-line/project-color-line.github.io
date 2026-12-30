import { html, useState, Button, Screen, Toggle, Choice, Sheet, nav, ask, toast, sound, buzz } from './lib.js';
import { CardBack, Icon } from './art.js';
import { Groups } from './setup.js';
import { db, patch, wipe, persistent } from '../store.js';
import { install } from '../install.js';

export const THEMES = [['midnatt', 'Midnatt', 'Dyp fiolett og lavendel'], ['nordlys', 'Nordlys', 'Mørk sjøgrønn og mint'], ['papir', 'Papir', 'Varme lyse flater og svart blekk']];
export function applySettings() {
  const s = db.settings, d = document.documentElement;
  d.dataset.theme = s.theme; d.toggleAttribute('data-big', s.big); d.toggleAttribute('data-calm', s.calm);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(d).getPropertyValue('--bg').trim());
}
export function Settings() {
  const s = db.settings, put = p => patch('settings', p), [gs, setGs] = useState(false), inst = install.state();
  return html`<${Screen} title="Innstillinger">
    <h2 class="sec" style="margin-top:4px">Tema</h2>
    <div class="themepick" role="radiogroup" aria-label="Tema">${THEMES.map(([id, n, sub]) => html`<button type="button" class="pick" role="radio" data-theme=${id} aria-checked=${s.theme === id ? 'true' : 'false'} onClick=${() => { put({ theme: id }); buzz(8); }}><${CardBack} /><b>${n}<small>${sub}</small></b><span class="tick"><${Icon} n="check" size="15" /></span></button>`)}</div>
    <h2 class="sec">Kort</h2>
    <div class="panel"><${Choice} label="Slik åpnes kortet" value=${s.reveal} options=${[['hold', 'Hold inne'], ['trykk', 'Trykk']]} onChange=${v => put({ reveal: v })} />
      ${s.reveal === 'trykk' && html`<${Choice} label="Skjul kortet etter" value=${s.autoClose} options=${[4, 6, 10, 15].map(v => [v, `${v} sek`])} onChange=${v => put({ autoClose: v })} />`}</div>
    <h2 class="sec">Lyd og skjerm</h2>
    <div class="panel"><${Toggle} label="Lyd" on=${s.sound} onChange=${v => { put({ sound: v }); if (v) sound('avslor'); }} />
      <${Toggle} label="Vibrasjon" sub=${'vibrate' in navigator ? 'Lik for alle kort, uansett rolle.' : 'Denne enheten lar ikke nettsider vibrere.'} disabled=${!('vibrate' in navigator)} on=${s.vibrate && 'vibrate' in navigator} onChange=${v => { put({ vibrate: v }); if (v) buzz(30); }} />
      <${Toggle} label="Hold skjermen våken" sub=${'wakeLock' in navigator ? 'Mens et parti er i gang.' : 'Støttes ikke på denne enheten.'} disabled=${!('wakeLock' in navigator)} on=${s.awake && 'wakeLock' in navigator} onChange=${v => put({ awake: v })} />
      <${Toggle} label="Stor tekst" on=${s.big} onChange=${v => put({ big: v })} />
      <${Toggle} label="Mindre bevegelse" sub="Kortene bytter side uten animasjon." on=${s.calm} onChange=${v => put({ calm: v })} /></div>
    <h2 class="sec">Appen</h2>
    ${inst !== 'skjult' && html`<${InstallCard} inst=${inst} />`}
    <div class="stack gap" style="margin-top:10px"><${Button} kind="line" onClick=${() => nav.go('regler')}>Slik spiller dere<//><${Button} kind="line" onClick=${() => setGs(true)}>Gjenger<//>
      <${Button} kind="quiet" icon="trash" onClick=${async () => { if (await ask({ title: 'Slette alt?', text: 'Gjenger, egne ord, regelsett, historikk og innstillinger forsvinner fra denne enheten.', yes: 'Slett alt', danger: true })) { nav.root('hjem'); wipe(); toast('Alt er slettet.'); } }}>Slett alt på denne enheten<//></div>
    ${!persistent && html`<div class="warn" style="margin-top:12px"><${Icon} n="warn" /><span>Lagring er sperret her. Spillet virker, men gjenger og historikk forsvinner når du lukker siden.</span></div>`}
    <p class="note" style="text-align:center;margin-top:18px">DEKKORD Premium 1.4.${!persistent ? '' : ' Historikk, gjenger og egne ord ligger på denne enheten.'}</p>
    ${gs && html`<${Groups} onClose=${() => setGs(false)} />`}
  <//>`;
}
function InstallCard({ inst }) {
  const [open, setOpen] = useState(false), ios = inst === 'ios';
  return html`<${Button} icon="share" onClick=${async () => { if (inst === 'klar') install.ask(); else setOpen(true); }}>Installer DEKKORD på mobilen<//>
    ${open && html`<${Sheet} small title="Installer appen" onClose=${() => setOpen(false)}><ol class="steps">${(ios ? ['Åpne siden i Safari.', 'Trykk på Del nederst på skjermen.', 'Velg «Legg til på Hjem-skjerm».'] : ['Åpne siden i Chrome.', 'Trykk på de tre prikkene øverst.', 'Velg «Installer app» eller «Legg til på startsiden».']).map(t => html`<li>${t}</li>`)}</ol><p>Etterpå starter spillet som en vanlig app, også uten nett.</p><//>`}`;
}
