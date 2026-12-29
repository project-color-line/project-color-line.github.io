import { html, useState, Button, IconButton, Screen, Sheet, Tabs, Empty, cx, nav, ask, toast } from './lib.js';
import { Icon, Avatar } from './art.js';
import { RoleChip, Groups } from './setup.js';
import { headline } from './result.js';
import { db, set } from '../store.js';
import { playerStats } from '../core/evening.js';
import { ROLES } from '../core/rules.js';

const day = t => new Intl.DateTimeFormat('nb', { weekday: 'long', day: 'numeric', month: 'long' }).format(t).replace(/^./, c => c.toUpperCase());
export function History() {
  const { history, groups, draft } = db, ids = [...new Set(history.map(h => h.groupId))];
  const [g, setG] = useState(ids.includes(draft.groupId) ? draft.groupId : ids[0]), [tab, setTab] = useState('partier'), [pick, setPick] = useState(null);
  const cur = ids.includes(g) ? g : ids[0], list = history.filter(h => h.groupId === cur), name = id => id === 'nett' ? 'Spilt på nett' : groups.find(x => x.id === id)?.name ?? 'Slettet gjeng';
  if (!history.length) return html`<${Screen} title="Historikk"><${Empty} title="Ingen partier ennå" text="Når dere har spilt ferdig et parti, finner dere resultatet, stemmetallene og statistikken her."><${Button} onClick=${() => nav.root(draft.players.length >= 3 ? 'oppsett' : 'spillere')}>Spill et parti<//><//><//>`;
  const del = async () => { if (await ask({ title: `Slette historikken til ${name(cur)}?`, text: `${list.length} ${list.length === 1 ? 'parti' : 'partier'} og statistikken forsvinner. Gjengen og ordene blir værende.`, yes: 'Slett historikken', danger: true })) { set('history', db.history.filter(h => h.groupId !== cur)); if (db.series?.groupId === cur) set('series', null); toast('Historikken er slettet.'); } };
  const stats = playerStats(list), days = [...new Set(list.map(h => day(h.at)))], best = pick && stats.find(s => s.id === pick);
  return html`<${Screen} title="Historikk" right=${html`<${IconButton} n="trash" label="Slett historikken" cls="edge" onClick=${del} />`}>
    ${ids.length > 1 && html`<div class="chips" style="margin:0 0 14px">${ids.map(id => html`<button type="button" class=${cx('chip', id === cur && 'on')} aria-pressed=${id === cur ? 'true' : 'false'} onClick=${() => setG(id)}>${name(id)}</button>`)}</div>`}
    ${ids.length === 1 && html`<h2 style="font-size:1.9rem;margin-bottom:14px">${name(cur)}</h2>`}
    <${Tabs} label="Visning" value=${tab} onChange=${setTab} options=${[['partier', 'Partier'], ['statistikk', 'Statistikk'], ['sitater', 'Sitater']]} />
    ${tab === 'partier' && days.map(d => html`<h3 class="sec">${d}</h3><div class="picks">${list.filter(h => day(h.at) === d).map(h => html`<button type="button" class="pick" key=${h.id} onClick=${() => nav.go('resultat', { id: h.id, old: true })}><b>${headline(h)[0]}<small>${h.modeName}${h.civ ? `, ${h.civ}${h.alt ? ` og ${h.alt}` : ''}` : ''}</small></b><${Icon} n="chev" size="18" /></button>`)}</div>`)}
    ${tab === 'statistikk' && html`<div class="table" style="margin-top:18px">${stats.map(p => html`<button type="button" class="tline" style="width:100%" key=${p.id} onClick=${() => setPick(p.id)}><${Avatar} p=${p} size="40" /><b>${p.name}<small>${p.games} ${p.games === 1 ? 'parti' : 'partier'}${p.guesses ? `, ${p.guessRight} av ${p.guesses} riktige gjetninger` : ''}</small></b><b style="flex:none">${p.wins} ${p.wins === 1 ? 'seier' : 'seire'}</b></button>`)}</div>`}
    ${tab === 'sitater' && (list.some(h => h.quote) ? html`<div class="picks" style="margin-top:18px">${list.filter(h => h.quote).map(h => html`<button type="button" class="quote" onClick=${() => nav.go('resultat', { id: h.id, old: true })}><q>${h.quote.text}</q>${h.quote.why && html`<span>${h.quote.why}</span>`}<span class="note">${h.players.find(p => p.id === h.quote.pid)?.name ?? ''}${h.quote.pid && h.civ ? ', ' : ''}${h.civ ? `ordet var ${h.civ}` : ''}</span></button>`)}</div>` : html`<${Empty} title="Ingen sitater ennå" text="Åpne et parti og velg et hint dere vil huske." />`)}
    ${best && html`<${Sheet} title=${best.name} onClose=${() => setPick(null)}>
      <div class="facts"><div><b>${best.games}</b>partier</div><div><b>${best.wins}</b>${best.wins === 1 ? 'seier' : 'seire'}</div><div><b>${best.points}</b>seriepoeng</div><div><b>${best.guessRight} av ${best.guesses}</b>riktige gjetninger</div></div>
      <h3 class="sec">Roller</h3><div class="table">${Object.entries(best.roles).sort((a, b) => b[1] - a[1]).map(([r, n]) => html`<div class="tline"><b><${RoleChip} role=${r} /></b><span class="meter" aria-hidden="true"><i style=${{ width: `${n / best.games * 100}%` }} /></span><b style="flex:none">${n}</b></div>`)}</div><//>`}
  <//>`;
}
