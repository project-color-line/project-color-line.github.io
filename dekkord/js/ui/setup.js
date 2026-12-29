import { html, useState, useRef, useEffect, Button, IconButton, Screen, Sheet, Row, Toggle, Choice, Stepper, Tabs, cx, nav, toast, ask, buzz, joinNames, useBack, useWide } from './lib.js';
import { Icon, Avatar, COLORS, COLOR_NAMES, SYMBOLS, RoleIcon } from './art.js';
import { db, set, patch, setRules, NAME_MAX, freeLook, saveGroup } from '../store.js';
import { DISCUSS_TIMES, HINT_TIMES, MODES, ROLES, SERIES, SPECIAL, VOTE_TIMES, countsProblem, countsText, rosterText, eitherBad, civCount, isBlind, modeById, resolveCounts, rulesSummary, secText, setupProblem, DEFAULT_RULES } from '../core/rules.js';
import { LEVELS, clean, norm, levelName } from '../core/words.js';
import { activeSeries, catalog, startLocal, startProblem, usedWords, wordStatus } from '../local.js';
import { newId } from '../core/rng.js';

// På nett kommer spillerantallet fra rommet i stedet for den lokale gjengen.
export const party = { online: null };
const count = () => party.online ?? db.draft.players.length;

/* ---------- spillere ---------- */
export function addNames(text) {
  const players = [...db.draft.players], errors = []; let added = 0;
  for (const raw of String(text).split(/[\n\r,;]+/)) {
    const name = clean(raw).slice(0, NAME_MAX);
    if (!name) continue;
    if (players.length >= 20) { errors.push('Dere kan være høyst 20 spillere.'); break; }
    if (players.some(p => norm(p.name) === norm(name))) { errors.push(`${name} er allerede med.`); continue; }
    players.push({ id: newId('m'), name, ...freeLook(players) }); added++;
  }
  if (added) patch('draft', { players });
  return { added, error: errors[0] ?? null };
}

export function PlayersList() {
  const { players } = db.draft, [edit, setEdit] = useState(null), [drag, setDrag] = useState(null), box = useRef();
  const move = (id, to) => { const list = [...players], from = list.findIndex(p => p.id === id); if (to < 0 || to >= list.length || to === from) return; const [p] = list.splice(from, 1); list.splice(to, 0, p); patch('draft', { players: list }); buzz(6); };
  const onMove = e => {
    if (!drag) return;
    const rows = [...box.current.children]; let to = rows.findIndex(r => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
    if (to < 0) to = rows.length - 1; else if (to > players.findIndex(p => p.id === drag)) to--;
    move(drag, to);
  };
  const end = () => setDrag(null), p = players.find(x => x.id === edit);
  return html`<div class="picks" ref=${box}>${players.map((p, i) => html`<div class=${cx('pl', drag === p.id && 'drag')} key=${p.id}>
      <button type="button" class="who" onClick=${() => setEdit(p.id)} aria-label=${`Endre ${p.name}, plass ${i + 1}`}><${Avatar} p=${p} size="42" /><b>${p.name}</b></button>
      <span class="iconbtn grip" aria-hidden="true" onPointerDown=${e => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(p.id); }} onPointerMove=${onMove} onPointerUp=${end} onPointerCancel=${end}><${Icon} n="grip" /></span>
    </div>`)}</div>
    ${p && html`<${EditPlayer} p=${p} seat=${players.indexOf(p)} n=${players.length} move=${to => move(p.id, to)} onClose=${() => setEdit(null)} />`}`;
}

function EditPlayer({ p, seat, n, move, onClose }) {
  const [name, setName] = useState(p.name);
  const err = !clean(name) ? 'Skriv et navn.' : db.draft.players.some(x => x.id !== p.id && norm(x.name) === norm(name)) ? 'En annen spiller har dette navnet.' : null;
  const save = part => patch('draft', { players: db.draft.players.map(x => x.id === p.id ? { ...x, ...part } : x) });
  const done = () => { if (err) return; save({ name: clean(name).slice(0, NAME_MAX) }); onClose(); };
  const remove = () => { const before = db.draft.players; patch('draft', { players: before.filter(x => x.id !== p.id) }); onClose(); toast(`${p.name} er fjernet.`, { name: 'Angre', do: () => patch('draft', { players: before }) }); };
  return html`<${Sheet} title=${p.name} onClose=${() => err ? onClose() : done()} foot=${html`<${Button} disabled=${!!err} onClick=${done}>Ferdig<//>`}>
    <label class="lbl" for="pnavn">Navn</label>
    <input id="pnavn" class="field" value=${name} maxlength=${NAME_MAX} autocomplete="off" onInput=${e => setName(e.target.value)} onKeyDown=${e => e.key === 'Enter' && done()} />
    ${err && html`<p class="err" style="margin:8px 0 0">${err}</p>`}
    <h3 class="sec">Plass ved bordet</h3>
    <div class="pair"><${Button} kind="line" icon="up" disabled=${seat === 0} onClick=${() => move(seat - 1)}>Flytt opp<//><${Button} kind="line" icon="dn" disabled=${seat === n - 1} onClick=${() => move(seat + 1)}>Flytt ned<//></div>
    <p class="note" style="margin:8px 0 0">Plass ${seat + 1} av ${n}. Rekkefølgen brukes når turen går rundt bordet.</p>
    <h3 class="sec">Farge</h3>
    <div class="swatches">${COLORS.map((c, i) => html`<button type="button" class=${i === p.color ? 'on' : ''} aria-label=${COLOR_NAMES[i]} aria-pressed=${i === p.color ? 'true' : 'false'} onClick=${() => save({ color: i })}><i style=${{ background: c }} /></button>`)}</div>
    <h3 class="sec">Symbol</h3>
    <div class="swatches">${SYMBOLS.map(([t, d], i) => html`<button type="button" class=${i === p.symbol ? 'on' : ''} aria-label=${t} aria-pressed=${i === p.symbol ? 'true' : 'false'} onClick=${() => save({ symbol: i })}><svg viewBox="0 0 24 24"><path d=${d} /></svg></button>`)}</div>
    <${Button} kind="text" icon="trash" cls="gapt" onClick=${remove}>Fjern ${p.name}<//>
  <//>`;
}

export function AddPlayer({ focus }) {
  const [v, setV] = useState(''), [err, setErr] = useState(null), ref = useRef();
  useEffect(() => { if (focus) ref.current.focus(); }, []);
  const add = text => { const r = addNames(text); setErr(r.error); if (r.added) setV(''); return r; };
  return html`<div><form class="addline" onSubmit=${e => { e.preventDefault(); if (clean(v)) add(v); else setErr('Skriv et navn.'); ref.current.focus(); }}>
      <input ref=${ref} id="nyspiller" class="field" value=${v} placeholder="Skriv et navn" aria-label="Navn på spiller" maxlength="400" autocomplete="off" autocapitalize="words" enterkeyhint="done"
        onInput=${e => { setV(e.target.value); setErr(null); }}
        onPaste=${e => { const t = e.clipboardData?.getData('text') ?? ''; if (/[\n\r]/.test(t.trim())) { e.preventDefault(); const r = add(t); if (r.added) toast(`${r.added} spillere er lagt til.`); } }} />
      <button type="submit" class="btn main" aria-label="Legg til"><${Icon} n="plus" /></button></form>
    <p class=${err ? 'err' : 'note'} role=${err ? 'alert' : undefined} style="margin-top:8px">${err ?? 'Du kan også lime inn en liste med ett navn per linje.'}</p></div>`;
}

export function Players() {
  const { draft, groups } = db, n = draft.players.length, [gs, setGs] = useState(false), [name, setName] = useState(null);
  const go = () => { if (nav.stack.at(-2)?.name === 'oppsett') nav.back(); else nav.swap('oppsett'); };
  return html`<${Screen} title="Spillere" right=${groups.length > 0 && html`<${IconButton} n="users" label="Lagrede gjenger" cls="edge" onClick=${() => setGs(true)} />`}
    foot=${html`<${Button} arrow disabled=${n < 3} onClick=${go}>${n < 3 ? `Legg til ${3 - n} til` : 'Velg spill'}<//>`}>
    <div class="gang" style="margin-bottom:14px"><button type="button" style="min-height:48px" onClick=${() => setName(draft.name)} aria-label="Endre navn på gjengen"><h2 style="font-size:1.6rem">${draft.name}</h2></button><span class="note">${n} av 20</span></div>
    <${AddPlayer} focus=${n === 0} />
    <div style="height:16px" /><${PlayersList} />
    ${n > 1 && html`<p class="note" style="margin-top:14px">Dra i prikkene for å endre plass ved bordet.</p>`}
    ${gs && html`<${Groups} onClose=${() => setGs(false)} />`}
    ${name != null && html`<${Sheet} small title="Navn på gjengen" onClose=${() => setName(null)}><form onSubmit=${e => { e.preventDefault(); const v = clean(name).slice(0, 24) || 'Gjengen'; patch('draft', { name: v }); if (draft.groupId) saveGroup({ id: draft.groupId, name: v, players: draft.players }); setName(null); }}>
      <input id="gjengnavn" class="field" value=${name} maxlength="24" aria-label="Navn på gjengen" onInput=${e => setName(e.target.value)} /><div style="height:14px" /><button class="btn main" type="submit">Lagre navnet</button></form><//>`}
  <//>`;
}

export function Groups({ onClose }) {
  const { groups, draft } = db;
  const use = g => { patch('draft', { groupId: g.id, name: g.name, players: g.players }); onClose(); toast(`${g.name} er klar.`); };
  const del = async g => { if (await ask({ title: `Slette ${g.name}?`, text: 'Gruppen forsvinner fra denne enheten. Historikken deres blir liggende til du sletter den selv.', yes: 'Slett gruppen', danger: true })) { set('groups', db.groups.filter(x => x.id !== g.id)); { const { [g.id]: _, ...rest } = db.past; set('past', rest); } if (db.draft.groupId === g.id) patch('draft', { groupId: null }); } };
  return html`<${Sheet} title="Gjenger" onClose=${onClose} foot=${html`<${Button} kind="line" icon="plus" onClick=${() => { patch('draft', { groupId: null, name: 'Ny gjeng', players: [] }); onClose(); if (nav.top.name !== 'spillere') nav.go('spillere'); }}>Ny gjeng<//>`}>
    ${groups.length ? html`<div class="picks">${groups.map(g => html`<div class="pl" key=${g.id}><button type="button" class="who" onClick=${() => use(g)}><b>${g.name}${g.id === draft.groupId ? ' (valgt)' : ''}<small class="note" style="display:block;font-weight:400;margin-top:3px">${joinNames(g.players.map(p => p.name))}</small></b></button><${IconButton} n="trash" label=${`Slett ${g.name}`} onClick=${() => del(g)} /></div>`)}</div>` : html`<p>Gjengen lagres når dere starter det første partiet.</p>`}
  <//>`;
}

/* ---------- oppsett ---------- */
export const levelText = l => l.length === 4 ? 'Alle nivåer' : l.length ? l.map((x, i) => i ? levelName(x).toLowerCase() : levelName(x)).join(l.length > 2 ? ', ' : ' og ') : 'Ingen';
export const packText = r => { const cat = catalog(); if (r.packs === 'alle') return `Alle ${cat.length}`; const on = cat.filter(p => r.packs.includes(p.id)); return on.length === 1 ? on[0].name : on.length ? `${on.length} valgt` : 'Ingen'; };

export function RuleRows() {
  const r = db.draft.rules, m = modeById(r.mode);
  return html`<div class="panel">
    <${Row} label="Modus" value=${m.name + (r.lightning && !(r.simple && party.online == null) ? ' + lyn' : '')} onClick=${() => nav.go('modus')} />
    ${!m.joke && html`<${Row} label="Ordpakker" value=${packText(r)} onClick=${() => nav.go('pakker')} /><${Row} label="Nivå" value=${levelText(r.levels)} onClick=${() => nav.go('pakker', { level: true })} />`}
  </div>`;
}
export function RuleSummary({ n }) {
  const r = db.draft.rules, m = modeById(r.mode), extra = rulesSummary(r).split(', ').slice(1).filter(x => !/^(enkel runde|nivå|alle nivåer|\d+ ordpakk|utvalgte)/.test(x));
  const text = m.joke ? 'Alle er Mr. White' : rosterText(r, n);
  return html`${!setupProblem(r, n) && html`<p class="count">${text}</p>`}${extra.length > 0 && html`<p class="note" style="text-align:center;margin-top:5px">${extra.join(', ').replace(/^./, c => c.toUpperCase())}.</p>`}`;
}

export function Setup({ start }) {
  const { draft } = db, n = draft.players.length, r = draft.rules;
  const problem = startProblem(r, n), [sheet, setSheet] = useState(start ? 'tomt' : null), series = activeSeries();
  const wide = useWide(), w = wordStatus(r, n), joke = modeById(r.mode).joke;
  const go = () => {
    if (problem) return problem.fix === 'spillere' ? nav.go('spillere') : nav.go(problem.fix);
    if (startLocal()?.empty) setSheet('tomt');
  };
  return html`<${Screen} cls="wide" left=${html`<${IconButton} n="back" label="Tilbake" cls="edge" onClick=${() => nav.back()} />`} title="Nytt spill" right=${html`<button type="button" class="mono" style="min-height:48px" onClick=${() => nav.go('regler')}>Regler</button>`}
    foot=${html`${problem && html`<div class="warn" role="alert"><${Icon} n="warn" /><span>${problem.why}</span></div>`}
      <${Button} arrow onClick=${go}>${!problem ? 'Del ut kort' : problem.fix === 'pakker' ? 'Velg ordpakker' : problem.fix === 'spillere' ? 'Legg til spillere' : 'Endre roller'}<//>`}>
    <div>
      <div class="gang"><button type="button" onClick=${() => setSheet('gjenger')} aria-label=${`${draft.name}. Bytt gjeng`}><h2>${draft.name}</h2></button><button type="button" class="pill" onClick=${() => nav.go('spillere')}><span>${n} ${n === 1 ? 'spiller' : 'spillere'}</span></button></div>
      ${wide ? html`<div style="margin-top:18px"><${PlayersList} /><div style="height:14px" /><${AddPlayer} /></div>` : html`<button type="button" class="faces" onClick=${() => nav.go('spillere')} aria-label="Endre spillere">${draft.players.map(p => html`<span class="face" key=${p.id}><${Avatar} p=${p} size="42" />${p.name}</span>`)}</button>`}
    </div>
    <div>
      <h2 class="sec">Spillvalg</h2>
      <${RuleRows} />
      <div class="panel" style="margin-top:12px"><${Choice} label="Etter at alle har sett kortet" sub=${r.simple ? 'Mobilen ligger på bordet. Dere gir hint høyt og peker på den dere mistenker.' : 'Mobilen viser hvem som har turen, og går rundt når dere stemmer hemmelig.'} value=${r.simple} options=${[[false, 'Mobilen styrer'], [true, 'Enkel runde']]} onChange=${v => setRules({ simple: v })} /></div>
      <${RuleSummary} n=${n} />
      ${!joke && !problem && html`<p class="note" style="text-align:center;margin-top:5px">${series ? `Parti ${series.games.length + 1} av ${series.length} i serien. ` : ''}${w.left ? `${w.left} ${w.needPair ? 'nye par' : 'nye ord'} igjen for ${draft.name}.` : 'Alle ordene i utvalget er spilt.'}</p>`}
      <div class="pair" style="margin-top:12px"><${Button} kind="text" onClick=${() => nav.go('valg')}>Flere valg<//><${Button} kind="text" onClick=${() => setSheet('sett')}>Regelsett<//></div>
    </div>
    ${sheet === 'sett' && html`<${RuleSets} onClose=${() => setSheet(null)} />`}
    ${sheet === 'gjenger' && html`<${Groups} onClose=${() => setSheet(null)} />`}
    ${sheet === 'tomt' && html`<${Sheet} small title="Dere har spilt alle disse parene" onClose=${() => setSheet(null)}><p>Bland på nytt for å bruke de samme ordene igjen, eller velg flere ordpakker eller nivåer.</p>
      <div class="stack gap"><${Button} onClick=${() => { setSheet(null); startLocal({ mix: true }); }}>Bland på nytt<//><${Button} kind="line" onClick=${() => { setSheet(null); nav.go('pakker'); }}>Velg flere<//></div><//>`}
  <//>`;
}

/* ---------- regelsett ---------- */
export function RuleSets({ onClose }) {
  const [name, setName] = useState(''), r = db.draft.rules;
  const save = async () => {
    const v = clean(name).slice(0, 30); if (!v) return;
    const old = db.sets.find(s => norm(s.name) === norm(v));
    if (old && !(await ask({ title: `Overskrive «${old.name}»?`, text: 'Regelsettet får reglene dere bruker nå.', yes: 'Overskriv', danger: true }))) return;
    set('sets', old ? db.sets.map(s => s.id === old.id ? { ...s, rules: r } : s) : [{ id: newId('r'), name: v, rules: r }, ...db.sets]); setName(''); toast(`«${v}» er lagret.`);
  };
  const del = async s => { if (await ask({ title: `Slette «${s.name}»?`, yes: 'Slett', danger: true })) set('sets', db.sets.filter(x => x.id !== s.id)); };
  const packs = s => s.rules.packs === 'alle' ? null : s.rules.packs.length;
  return html`<${Sheet} title="Regelsett" onClose=${onClose}>
    <div class="picks">
      <button type="button" class="pick" onClick=${() => { setRules({ ...DEFAULT_RULES }); onClose(); toast('Standardreglene er på plass.'); }}><b>Standard<small>Blandet, normalt nivå, 60 sekunder diskusjon.</small></b></button>
      ${db.sets.map(s => html`<div class="pl" key=${s.id}><button type="button" class="who" onClick=${() => { setRules(s.rules); onClose(); toast(`«${s.name}» er valgt.`); }}><b>${s.name}<small class="note" style="display:block;font-weight:400;margin-top:3px">${rulesSummary(s.rules, packs(s))}.</small></b></button><${IconButton} n="trash" label=${`Slett ${s.name}`} onClick=${() => del(s)} /></div>`)}
    </div>
    <h3 class="sec">Lagre reglene dere har nå</h3>
    <p class="note" style="margin-bottom:10px">${rulesSummary(r, packs({ rules: r }))}.</p>
    <form class="addline" onSubmit=${e => { e.preventDefault(); save(); }}><input id="settnavn" class="field" value=${name} placeholder="Navn på regelsettet" aria-label="Navn på regelsettet" maxlength="30" onInput=${e => setName(e.target.value)} /><button class="btn main" type="submit" disabled=${!clean(name)}>Lagre</button></form>
  <//>`;
}

/* ---------- modus ---------- */
export const RoleChip = ({ role, n }) => html`<span class="rolechip" style=${{ '--rc': `var(--r-${role})` }}><${RoleIcon} role=${role} />${n != null ? `${n} ` : ''}${n == null || n === 1 || role === 'mrwhite' ? ROLES[role].name : ROLES[role].plural}</span>`;

export function Modes({ tab: t0 }) {
  const r = db.draft.rules, n = count(), cur = modeById(r.mode), [tab, setTab] = useState(t0 ?? cur.tab);
  const shown = n >= 3 ? n : 6; // Uten nok spillere vises et eksempel.
  const pick = m => { if (m.id !== r.mode) setRules({ mode: m.id, counts: null, blind: null }); buzz(8); };
  return html`<${Screen} title="Modus" foot=${html`<${Button} onClick=${() => { if (nav.stack.length > 1) nav.back(); }}>Bruk ${cur.name}<//>`}>
    <div class="panel"><${Toggle} label="Lynrunde" sub=${r.simple && party.online == null ? 'Virker når mobilen styrer turen. Dere har valgt enkel runde.' : 'Fem sekunder per hint. Kan brukes sammen med alle modusene.'} disabled=${r.simple && party.online == null} on=${r.lightning && !(r.simple && party.online == null)} onChange=${v => setRules({ lightning: v })} /></div>
    <div style="height:14px" /><${Tabs} label="Type modus" value=${tab} onChange=${setTab} options=${[['vanlig', 'Klassikere'], ['spesial', 'Spesial']]} />
    <div class="modes" role="radiogroup" aria-label="Modus">${MODES.filter(m => m.tab === tab).map(m => {
      const on = m.id === r.mode, size = Math.max(shown, m.min), c = m.joke ? null : on ? resolveCounts(r, size) : resolveCounts({ ...r, mode: m.id, counts: null }, size), few = n > 0 && n < m.min, either = eitherBad(on ? r : { mode: m.id }, size);
      return html`<div class=${cx('mode', on && 'on')} key=${m.id}>
        <button type="button" role="radio" aria-checked=${on ? 'true' : 'false'} onClick=${() => pick(m)}><h3>${m.name}<span class="tick"><${Icon} n="check" size="15" /></span></h3><p>${on ? m.how : m.line}</p>
          <span class="rc">${m.joke ? html`<${RoleChip} role="mrwhite" />` : either ? html`<${RoleChip} role="sivil" n=${size - 1} /><${RoleChip} role="imposter" /><span class="note">eller</span><${RoleChip} role="mrwhite" />` : c ? html`<${RoleChip} role="sivil" n=${civCount(c, size)} />${SPECIAL.filter(x => c[x]).map(x => html`<${RoleChip} role=${x} n=${c[x]} />`)}` : html`<span class="rolechip" style="--rc:var(--body)">Antallet er hemmelig</span>`}</span>
          ${few && html`<span class="note">Krever minst ${m.min} spillere.</span>`}</button>
        ${on && m.edit.length > 0 && html`<div class="more"><${CountEditor} m=${m} n=${size} real=${n} /></div>`}
      </div>`; })}</div>
  <//>`;
}
const ROLE_HELP = { imposter: 'Får det andre ordet', mrwhite: 'Får ikke noe ord', agent: 'Ser begge ordene', muldvarp: 'Har det andre ordet uten å vite det', livvakt: 'Passer på en Imposter', narr: 'Vinner ved å bli stemt ut', jeger: 'Vil ha ut én bestemt spiller' };
function CountEditor({ m, n, real }) {
  const r = db.draft.rules, c = resolveCounts(r, n), change = (role, v) => setRules({ counts: { ...c, [role]: v } });
  const bad = countsProblem(c, n, m);
  return html`${m.edit.map(role => html`<${Stepper} key=${role} label=${ROLES[role].name} sub=${m.edit.length > 3 ? ROLE_HELP[role] : null} value=${c[role] ?? 0} max=${['agent', 'livvakt'].includes(role) ? 1 : ['narr', 'jeger', 'muldvarp'].includes(role) ? 2 : 9} onChange=${v => change(role, v)} />`)}
    ${bad ? html`<p class="err" role="alert" style="padding-top:6px">${bad}</p>` : html`<p class="note" style="padding-top:4px">${real < 3 || real !== n ? `Vist for ${n} spillere.` : 'Antallet tilpasses når dere blir flere eller færre.'}${eitherBad(r, n) ? ' Spillet trekker om det blir Imposter eller Mr. White.' : ''}${r.counts ? html` <button type="button" class="linkish" onClick=${() => setRules({ counts: null })}>Bruk anbefalt antall</button>` : ''}</p>`}`;
}

/* ---------- ordpakker ---------- */
export function Packs({ level }) {
  const r = db.draft.rules, [q, setQ] = useState(''), cat = catalog(), n = Math.max(3, count()), w = wordStatus(r, n), used = new Set(usedWords());
  const on = new Set(r.packs === 'alle' ? cat.map(p => p.id) : r.packs);
  const put = s => { const ids = cat.map(p => p.id).filter(id => s.has(id)); setRules({ packs: ids.length === cat.length ? 'alle' : ids }); };
  const flip = id => { on.has(id) ? on.delete(id) : on.add(id); put(on); buzz(8); };
  const list = cat.filter(p => norm(p.name).includes(norm(q)));
  const size = p => p.items.filter(i => !i.off && r.levels.includes(i.level) && (!w.needPair || p.type === 'par'));
  const levels = l => { const s = r.levels.includes(l) ? r.levels.filter(x => x !== l) : [...r.levels, l]; setRules({ levels: LEVELS.map(x => x.id).filter(x => s.includes(x)) }); buzz(8); };
  return html`<${Screen} title=${level ? 'Nivå og ordpakker' : 'Ordpakker'} foot=${html`<p class=${w.total ? 'note' : 'err'} style="text-align:center" aria-live="polite">${!r.levels.length ? 'Velg minst ett nivå.' : !w.packs ? 'Velg minst én ordpakke.' : !w.total ? 'Utvalget er tomt på dette nivået.' : `${w.total} ${w.needPair ? 'par' : 'ord'} i utvalget, ${w.left} er nye for dere.`}</p><${Button} onClick=${() => nav.back()}>Bruk utvalget<//>`}>
    <h2 class="sec" style="margin-top:4px">Nivå</h2>
    <div class="levels">${LEVELS.map(l => html`<button type="button" class=${cx('chip', r.levels.includes(l.id) && 'on')} aria-pressed=${r.levels.includes(l.id) ? 'true' : 'false'} onClick=${() => levels(l.id)}>${l.name}</button>`)}</div>
    <p class="note" style="margin-top:8px">Jo vanskeligere nivå, jo mer ligner de to ordene på hverandre.</p>
    <h2 class="sec">Kategorier</h2>
    <input id="pakkesok" class="field" type="search" placeholder="Søk i kategorier" aria-label="Søk i kategorier" value=${q} onInput=${e => setQ(e.target.value)} />
    <div class="pair" style="margin:8px 0"><${Button} kind="text" onClick=${() => { list.forEach(p => on.add(p.id)); put(on); }}>${q ? 'Velg treffene' : 'Velg alle'}<//><${Button} kind="text" onClick=${() => { list.forEach(p => on.delete(p.id)); put(on); }}>${q ? 'Fjern treffene' : 'Fjern alle'}<//></div>
    <div class="picks">${list.map(p => { const s = size(p), fresh = s.filter(i => !used.has(i.id)).length, o = on.has(p.id);
      return html`<button type="button" class="pick" role="checkbox" aria-checked=${o ? 'true' : 'false'} key=${p.id} onClick=${() => flip(p.id)}><b>${p.name}<small>${!s.length ? (p.type === 'enkel' && w.needPair ? 'Bare for Mr. White uten Imposter' : 'Ingen på dette nivået') : `${s.length} ${p.type === 'par' ? 'par' : 'ord'}${fresh < s.length ? `, ${fresh} nye` : ''}`}</small></b><span class="tick"><${Icon} n="check" size="15" /></span></button>`; })}
      ${!list.length && html`<p style="text-align:center;padding:20px 0">Ingen kategorier passer med «${q}».</p>`}</div>
    <${Button} kind="text" cls="gapt" onClick=${() => nav.go('ord')}>Lag egne ordpar<//>
  <//>`;
}

/* ---------- flere valg ---------- */
export function Options() {
  const r = db.draft.rules, m = modeById(r.mode), opt = (list, f = secText) => list.map(v => [v, f(v)]), online = party.online != null, simple = r.simple && !online;
  return html`<${Screen} title="Flere valg" foot=${html`<${Button} onClick=${() => nav.back()}>Ferdig<//>`}>
    <h2 class="sec" style="margin-top:4px">Kveld</h2>
    <div class="panel">
      <${Choice} label="Poeng" sub=${r.series ? 'Vinnerlaget får ett poeng hver. Den som vinner alene, får to.' : 'Fri kveld uten poeng.'} value=${r.series} options=${SERIES.map(v => [v, v ? `Serie på ${v}` : 'Fri kveld'])} onChange=${v => setRules({ series: v })} />
      <${Toggle} label="Skjult tullerunde" sub=${r.series ? 'Et sted i serien er alle Imposter og får hvert sitt ord. Runden gir ingen poeng.' : 'Virker bare når dere spiller en serie.'} disabled=${!r.series} on=${r.joke && !!r.series} onChange=${v => setRules({ joke: v })} />
    </div>
    <h2 class="sec">Tid</h2>
    <div class="panel">
      ${simple ? null : r.lightning ? html`<div class="row"><span class="lab">Hint<small>Lynrunde bruker fem sekunder.</small></span><b>5 sek</b></div>` : html`<${Choice} label="Tid per hint" sub="Når tiden er ute, går dere videre selv. Ingen ryker av klokken." value=${r.hintTime} options=${opt(HINT_TIMES)} onChange=${v => setRules({ hintTime: v })} />`}
      <${Choice} label="Diskusjon" value=${r.discussTime} options=${opt(DISCUSS_TIMES)} onChange=${v => setRules({ discussTime: v })} />
      ${!simple && html`<${Choice} label="Påminnelse ved stemming" sub="Klokken minner bare om tiden. Den stemmer aldri for noen." value=${r.voteTime} options=${opt(VOTE_TIMES)} onChange=${v => setRules({ voteTime: v })} />`}
    </div>
    <h2 class="sec">Tur og hint</h2>
    <div class="panel">
      <${Choice} label="Rekkefølge" value=${r.order} options=${[['bord', 'Rundt bordet'], ['tilfeldig', 'Tilfeldig']]} onChange=${v => setRules({ order: v })} />
      ${!m.joke && html`<${Toggle} label="Mr. White kan starte" sub=${r.whiteCanStart ? 'Alle kan bli trukket ut til å begynne.' : 'Den som begynner første runde, er aldri Mr. White. Det vet alle.'} on=${r.whiteCanStart} onChange=${v => setRules({ whiteCanStart: v })} />`}
      ${!online && !simple && html`<${Toggle} label="Hintlogg" sub="Én noterer hvert hint. Dere ser hele listen i diskusjonen." on=${r.hintLog} onChange=${v => setRules({ hintLog: v })} />`}
    </div>
    <h2 class="sec">Hva dere får vite</h2>
    <div class="panel">
      <${Choice} label="Kategori" sub=${r.category === 'offentlig' ? 'Alle ser kategorien, også Mr. White.' : 'Ingen ser hvilken kategori ordet kommer fra.'} value=${r.category} options=${[['hemmelig', 'Hemmelig'], ['offentlig', 'Åpen']]} onChange=${v => setRules({ category: v })} />
      <${Toggle} label="Tips til Mr. White" sub="Mr. White ser kategorien på kortet sitt, for eksempel «Middag»." on=${r.whiteTip} onChange=${v => setRules({ whiteTip: v })} />
      ${m.blind === 'valg' && html`<${Toggle} label="Vis rollen på kortet" sub=${isBlind(r) ? 'Sivile og Impostere får like kort. Ingen vet om ordet sitt er det vanlige.' : 'Alle ser hvilken rolle de har.'} on=${!isBlind(r)} onChange=${v => setRules({ blind: !v })} />`}
      <${Toggle} label="Vis rollen til den som ryker" sub=${r.revealRoles ? 'Ordet er fortsatt hemmelig.' : 'Dere får bare vite at spilleren er ute. Unntaket er Mr. White, som må få sin siste sjanse.'} on=${r.revealRoles} onChange=${v => setRules({ revealRoles: v })} />
      ${!simple && html`<${Toggle} label="Vis stemmene med navn etterpå" sub=${r.namedVotes ? 'Alle får beskjed før utdeling. Resultatet viser hvem som stemte på hvem.' : 'Stemmene er anonyme og kan aldri åpnes senere.'} on=${r.namedVotes} onChange=${v => setRules({ namedVotes: v })} />`}
      ${r.mode === 'kaos' && html`<${Toggle} label="Alle roller i Kaos" sub="Narren, Livvakten og Dusørjegeren kan også dukke opp." on=${r.chaosSpecial} onChange=${v => setRules({ chaosSpecial: v })} />`}
    </div>
  <//>`;
}
