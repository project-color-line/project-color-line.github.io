// Ordredigering. Ligger for seg selv, slik at den som setter opp spillet også kan være med.
import { html, useState, useRef, Button, IconButton, Screen, Sheet, Tabs, cx, nav, toast, ask, buzz } from './lib.js';
import { Icon } from './art.js';
import { db, set } from '../store.js';
import { LEVELS, checkItem, clean, exportPacks, levelName, makeItem, norm, parseImport, MAX_WORD } from '../core/words.js';
import { catalog } from '../local.js';
import { newId } from '../core/rng.js';
import { saveFile } from './share.js';

const savePack = p => set('custom', db.custom.some(x => x.id === p.id) ? db.custom.map(x => x.id === p.id ? p : x) : [...db.custom, p]);

export function WordsHome() {
  const cat = catalog(), own = cat.filter(p => !p.builtin), [sheet, setSheet] = useState(null), [q, setQ] = useState('');
  const list = cat.filter(p => p.builtin && norm(p.name).includes(norm(q)));
  return html`<${Screen} title="Ord" foot=${html`<${Button} icon="plus" onClick=${() => setSheet('ny')}>Lag egen ordpakke<//>`}>
    <h2 class="sec" style="margin-top:4px">Egne pakker</h2>
    ${own.length ? html`<div class="picks">${own.map(p => html`<button type="button" class="pick" key=${p.id} onClick=${() => nav.go('pakke', { id: p.id })}><b>${p.name}<small>${p.items.length} ${p.type === 'par' ? 'par' : 'ord til Mr. White'}</small></b><${Icon} n="chev" size="18" /></button>`)}</div>` : html`<p>Lag par med interne vitser, steder dere kjenner eller folk dere vet hvem er.</p>`}
    <div class="pair" style="margin-top:12px"><${Button} kind="line" onClick=${() => setSheet('inn')}>Importer<//><${Button} kind="line" disabled=${!own.length} onClick=${() => setSheet('ut')}>Eksporter<//></div>
    <h2 class="sec">Følger med</h2>
    <div class="warn" style="margin-bottom:12px"><${Icon} n="eye" /><span>Når du åpner en pakke, ser du ordene. Vil du være med og spille, kan du la være.</span></div>
    <input id="ordsok" class="field" type="search" placeholder="Søk i kategorier" aria-label="Søk i kategorier" value=${q} onInput=${e => setQ(e.target.value)} /><div style="height:10px" />
    <div class="picks">${list.map(p => html`<button type="button" class="pick" key=${p.id} onClick=${() => nav.go('pakke', { id: p.id })}><b>${p.name}<small>${p.items.filter(i => !i.off).length} par</small></b><${Icon} n="chev" size="18" /></button>`)}</div>
    ${sheet === 'ny' && html`<${NewPack} onClose=${() => setSheet(null)} />`}
    ${sheet === 'inn' && html`<${Import} onClose=${() => setSheet(null)} />`}
    ${sheet === 'ut' && html`<${Export} packs=${own} onClose=${() => setSheet(null)} />`}
  <//>`;
}

function NewPack({ onClose }) {
  const [name, setName] = useState(''), [type, setType] = useState('par'), twin = db.custom.some(p => norm(p.name) === norm(name));
  const make = () => { const p = { id: newId('o'), name: clean(name).slice(0, 40), type, items: [] }; savePack(p); onClose(); nav.go('pakke', { id: p.id }); };
  return html`<${Sheet} title="Ny ordpakke" onClose=${onClose} foot=${html`<${Button} disabled=${!clean(name) || twin} onClick=${make}>Lag pakken<//>`}>
    <label class="lbl" for="pakkenavn">Navn</label><input id="pakkenavn" class="field" maxlength="40" placeholder="Hyttekveld" value=${name} onInput=${e => setName(e.target.value)} />
    ${twin && html`<p class="err" style="margin:8px 0 0">Du har allerede en pakke med dette navnet.</p>`}
    <h3 class="sec">Innhold</h3><${Tabs} label="Innhold" value=${type} onChange=${setType} options=${[['par', 'Ordpar'], ['enkel', 'Enkle ord']]} />
    <p class="note" style="margin-top:10px">${type === 'par' ? 'To ord som ligner på hverandre. Virker i alle moduser.' : 'Ett ord om gangen. Brukes når Mr. White er eneste bedrager.'}</p><//>`;
}

export function Pack({ id }) {
  const p = catalog().find(x => x.id === id), [edit, setEdit] = useState(null), [a, setA] = useState(''), [b, setB] = useState(''), [level, setLevel] = useState('normal'), [err, setErr] = useState(null), first = useRef();
  if (!p) return html`<${Screen} title="Ordpakke"><p>Pakken er slettet.</p><//>`;
  const pair = p.type === 'par', all = catalog().filter(x => x.type === p.type).flatMap(x => x.items);
  const add = e => {
    e.preventDefault(); let [x, y] = [a, b];
    if (pair && !clean(y) && x.includes('/')) [x, y] = x.split('/');
    const why = checkItem({ a: x, b: y }, p.type, all); if (why) return setErr(why);
    savePack({ ...db.custom.find(c => c.id === p.id), items: [...p.items, makeItem({ a: x, b: y, level }, p.type)] }); setA(''); setB(''); setErr(null); first.current.focus();
  };
  const del = async () => { if (await ask({ title: `Slette «${p.name}»?`, text: `Pakken med ${p.items.length} ${pair ? 'par' : 'ord'} forsvinner fra denne enheten.`, yes: 'Slett pakken', danger: true })) { nav.back(); set('custom', db.custom.filter(x => x.id !== p.id)); const r = db.draft.rules; if (r.packs !== 'alle') set('draft', { ...db.draft, rules: { ...r, packs: r.packs.filter(x => x !== p.id) } }); } };
  return html`<${Screen} title=${p.name} right=${!p.builtin && html`<${IconButton} n="trash" label="Slett pakken" cls="edge" onClick=${del} />`}>
    ${!p.builtin && html`<form class="stack gap" onSubmit=${add} style="margin-bottom:22px">
      <div class=${pair ? 'pair' : ''}><input ref=${first} id="orda" class="field" value=${a} maxlength=${MAX_WORD * 2} placeholder=${pair ? 'Badstue' : 'Skriv et ord'} aria-label=${pair ? 'Første ord' : 'Ord'} autocomplete="off" onInput=${e => { setA(e.target.value); setErr(null); }} />${pair && html`<input id="ordb" class="field" value=${b} maxlength=${MAX_WORD} placeholder="Vedfyring" aria-label="Andre ord" autocomplete="off" onInput=${e => { setB(e.target.value); setErr(null); }} />`}</div>
      <div class="levels">${LEVELS.map(l => html`<button type="button" class=${cx('chip', level === l.id && 'on')} aria-pressed=${level === l.id ? 'true' : 'false'} onClick=${() => setLevel(l.id)}>${l.name}</button>`)}</div>
      ${err && html`<p class="err" role="alert">${err}</p>`}<button type="submit" class="btn main"><${Icon} n="plus" /><span>${pair ? 'Legg til paret' : 'Legg til ordet'}</span></button></form>`}
    <div class="picks">${p.items.map(i => html`<button type="button" class="pick" key=${i.id} onClick=${() => setEdit(i.id)}><b style=${i.off ? 'opacity:.5;text-decoration:line-through' : ''}>${i.a}${pair ? ` / ${i.b}` : ''}<small>${i.off ? 'Tatt ut av spillet' : levelName(i.level)}${(i.okA?.length || i.okB?.length) ? ', egne godkjente svar' : ''}</small></b><${Icon} n="edit" size="18" /></button>`)}</div>
    ${!p.items.length && html`<p style="text-align:center;padding:14px 0">Pakken er tom. Skriv det første ${pair ? 'paret' : 'ordet'} over.</p>`}
    ${edit && html`<${EditItem} p=${p} item=${p.items.find(i => i.id === edit)} onClose=${() => setEdit(null)} />`}
  <//>`;
}

function EditItem({ p, item, onClose }) {
  const pair = p.type === 'par', [a, setA] = useState(item.a), [b, setB] = useState(item.b ?? ''), [level, setLevel] = useState(item.level), [okA, setOkA] = useState((item.okA ?? []).join(', ')), [okB, setOkB] = useState((item.okB ?? []).join(', ')), [err, setErr] = useState(null);
  const save = () => {
    const next = makeItem({ a, b, level, okA, okB }, p.type);
    if (p.builtin) set('edits', { ...db.edits, [item.id]: { ...db.edits[item.id], level: next.level, okA: next.okA, okB: next.okB } });
    else {
      const why = checkItem({ a, b }, p.type, catalog().filter(x => x.type === p.type).flatMap(x => x.items).filter(i => i.id !== item.id)); if (why) return setErr(why);
      savePack({ ...db.custom.find(x => x.id === p.id), items: p.items.map(i => i.id === item.id ? next : i) });
    }
    onClose();
  };
  const off = () => { if (p.builtin) set('edits', { ...db.edits, [item.id]: { ...db.edits[item.id], off: !item.off } }); else { const before = db.custom; savePack({ ...db.custom.find(x => x.id === p.id), items: p.items.filter(i => i.id !== item.id) }); toast('Fjernet.', { name: 'Angre', do: () => set('custom', before) }); } onClose(); };
  return html`<${Sheet} title=${pair ? `${item.a} / ${item.b}` : item.a} onClose=${onClose} foot=${html`<${Button} onClick=${save}>Lagre<//><${Button} kind="quiet" onClick=${off}>${p.builtin ? (item.off ? 'Ta med i spillet igjen' : 'Ta ut av spillet') : 'Slett'}<//>`}>
    ${!p.builtin && html`<label class="lbl" for="ea">${pair ? 'Første ord' : 'Ord'}</label><input id="ea" class="field" maxlength=${MAX_WORD} value=${a} onInput=${e => setA(e.target.value)} />${pair && html`<label class="lbl" for="eb" style="margin-top:16px">Andre ord</label><input id="eb" class="field" maxlength=${MAX_WORD} value=${b} onInput=${e => setB(e.target.value)} />`}${err && html`<p class="err" style="margin:8px 0 0">${err}</p>`}`}
    <h3 class="sec">Nivå</h3><div class="levels">${LEVELS.map(l => html`<button type="button" class=${cx('chip', level === l.id && 'on')} aria-pressed=${level === l.id ? 'true' : 'false'} onClick=${() => setLevel(l.id)}>${l.name}</button>`)}</div>
    <h3 class="sec">Andre godkjente svar</h3><p class="note" style="margin-bottom:12px">Mr. White må ellers treffe ordet nøyaktig. Skriv for eksempel bøyninger, med komma mellom.</p>
    <label class="lbl" for="oa">For ${item.a}</label><input id="oa" class="field" value=${okA} maxlength="300" autocomplete="off" onInput=${e => setOkA(e.target.value)} />
    ${pair && html`<label class="lbl" for="ob" style="margin-top:16px">For ${item.b}</label><input id="ob" class="field" value=${okB} maxlength="300" autocomplete="off" onInput=${e => setOkB(e.target.value)} />`}
  <//>`;
}

function Import({ onClose }) {
  const [text, setText] = useState(''), [res, setRes] = useState(null);
  const check = t => setRes(parseImport(t, catalog()));
  const file = async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 2e6) return toast('Filen er for stor.'); const t = await f.text(); setText(t.length < 20000 ? t : ''); check(t); };
  const use = async () => {
    const same = res.packs.filter(p => db.custom.some(c => norm(c.name) === norm(p.name) && c.type === p.type)); let replace = false;
    if (same.length) replace = await ask({ title: 'Pakken finnes fra før', text: `Vil du overskrive ${same.map(p => `«${p.name}»`).join(' og ')}? Ellers legges de nye ordene til i pakken.`, yes: 'Overskriv', no: 'Legg til', danger: true });
    let list = [...db.custom];
    for (const p of res.packs) { const old = list.find(c => norm(c.name) === norm(p.name) && c.type === p.type); if (old) list = list.map(c => c === old ? { ...old, items: replace ? p.items : [...old.items, ...p.items] } : c); else list.push({ id: newId('o'), ...p }); }
    set('custom', list); onClose(); toast(`${res.count} ord og par er lagt til.`);
  };
  return html`<${Sheet} title="Importer ord" onClose=${onClose} foot=${res?.count ? html`<${Button} onClick=${use}>Legg til ${res.count}<//>` : html`<${Button} disabled=${!clean(text)} onClick=${() => check(text)}>Sjekk listen<//>`}>
    <p>Velg en fil fra DEKKORD, eller lim inn ett par per linje, som «Hund/Katt».</p>
    <label class="btn line" style="cursor:pointer"><span>Velg fil</span><input type="file" accept=".json,.txt,application/json,text/plain" onChange=${file} style="position:absolute;opacity:0;width:1px;height:1px" /></label><div style="height:12px" />
    <textarea id="importtekst" class="field" aria-label="Ord å importere" value=${text} onInput=${e => { setText(e.target.value); setRes(null); }} />
    ${res && html`<div aria-live="polite" style="margin-top:14px"><p class="lead"><b>${res.count ? `${res.count} kan legges til` : 'Ingen linjer kan brukes'}</b>${res.packs.length ? ` i ${res.packs.map(p => p.name).join(', ')}.` : '.'}</p>
      ${res.problems.length > 0 && html`<h3 class="sec">${res.problems.length} ble ikke brukt</h3><div class="table">${res.problems.slice(0, 60).map(x => html`<div class="tline"><b>${x.text || x.where}<small>${x.text ? x.where + '. ' : ''}${x.why}</small></b></div>`)}</div>`}</div>`}
  <//>`;
}

function Export({ packs, onClose }) {
  const [on, setOn] = useState(packs.map(p => p.id)), text = exportPacks(packs.filter(p => on.includes(p.id)));
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast('Listen er kopiert.'); } catch { toast('Kunne ikke kopiere. Merk teksten og kopier selv.'); } };
  return html`<${Sheet} title="Eksporter ord" onClose=${onClose} foot=${html`<${Button} disabled=${!on.length} onClick=${() => saveFile('dekkord-ord.json', new Blob([text], { type: 'application/json' }))}>Lagre som fil<//><${Button} kind="line" icon="copy" disabled=${!on.length} onClick=${copy}>Kopier<//>`}>
    <div class="picks">${packs.map(p => html`<button type="button" class="pick" role="checkbox" aria-checked=${on.includes(p.id) ? 'true' : 'false'} onClick=${() => setOn(on.includes(p.id) ? on.filter(x => x !== p.id) : [...on, p.id])}><b>${p.name}<small>${p.items.length} ${p.type === 'par' ? 'par' : 'ord'}</small></b><span class="tick"><${Icon} n="check" size="15" /></span></button>`)}</div>
    <h3 class="sec">Innhold</h3><textarea class="field" readonly aria-label="Eksportert tekst" value=${text} style="font-family:var(--mono);font-size:.8125rem" />
  <//>`;
}
