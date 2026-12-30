// Spill på nett. Hver spiller bruker sin egen mobil, og serveren styrer partiet.
import { html, plain, useState, useEffect, useRef, Button, IconButton, Screen, Sheet, Toggle, Choice, cx, nav, toast, ask, joinNames, useNow, useWakeLock, useBack, sound, buzz } from './lib.js';
import { Icon, Avatar, CardBack } from './art.js';
import { Ballot, Bars, CardFace, Crowd, GuessForm, HintList, OutView, Ring, SecretCard, Stage, starterFor, TallyView, Timer, VoteClock, WrongView } from './play.js';
import { party, RuleRows, RuleSummary, RuleSets, levelText } from './setup.js';
import { Result } from './result.js';
import { db, set, NAME_MAX } from '../store.js';
import { countsText, isBlind, modeById, resolveCounts, rulesSummary, setupProblem } from '../core/rules.js';
import { clean, hintProblem, HINT_PROBLEMS } from '../core/words.js';
import { catalog, startProblem } from '../local.js';
import { connect, createRoom, joinRoom, leave, net, probe, roomLink, send } from '../net.js';
import { encode } from '../vendor/uqr.js';
export { probe };

const say = async p => { const r = await p; if (r?.error && !['gammel', 'fase', 'stemt'].includes(r.error)) toast(r.message); return !r?.error; };
const doit = (type, extra) => say(send(type, extra));
net.onGame = () => { if (nav.top.name !== 'nett') nav.root('nett'); };
net.onGone = () => { toast('Du er ikke med i rommet lenger.'); if (nav.stack.some(r => r.name === 'nett')) nav.root('nett'); };

export function Online({ code }) {
  const v = net.view; party.online = v ? v.members.length : null;
  useEffect(() => { if (db.net && net.state === 'av') connect(); if (/^#rom-/i.test(location.hash)) try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* samme */ } }, []);
  const out = async () => { if (await ask({ title: 'Forlate rommet?', text: v?.status === 'spill' ? 'Partiet kan ikke fortsette uten deg. Verten må avbryte det uten poeng.' : 'Du kan bli med igjen med den samme koden.', yes: 'Forlat rommet', no: 'Bli her', danger: true })) { nav.root('hjem'); leave(); } };
  if (!db.net) return html`<${Entry} code=${code} />`;
  if (!v) return html`<${Screen} title="Spill på nett" onBack=${out}><div class="play" style="display:grid;place-items:center;min-height:50vh;text-align:center"><div><h2 style="font-size:1.6rem">Kobler til rom ${db.net.code}</h2><p style="margin-top:10px">${net.state === 'brutt' ? 'Får ikke kontakt med spillserveren. Vi prøver igjen.' : 'Et øyeblikk.'}</p></div></div><//>`;
  if (v.game && v.status !== 'lobby') return html`<${NetGame} v=${v} out=${out} />`;
  return html`<${Lobby} v=${v} out=${out} />`;
}

function Entry({ code: c0 }) {
  const [tab, setTab] = useState(c0 ? 'bli' : null), [name, setName] = useState(db.myName ?? ''), [code, setCode] = useState(c0 ?? ''), [busy, setBusy] = useState(false), [err, setErr] = useState(null);
  const go = async e => { e?.preventDefault(); if (busy) return; setBusy(true); setErr(null); const r = await (tab === 'bli' ? joinRoom(code, clean(name)) : createRoom(clean(name))); setBusy(false); if (r.error) setErr(r.message); };
  const field = html`<label class="lbl" for="mittnavn">Navnet ditt</label><input id="mittnavn" class="field" value=${name} maxlength=${NAME_MAX} autocomplete="nickname" autocapitalize="words" onInput=${e => { setName(e.target.value); setErr(null); }} />`;
  if (!tab) return html`<${Screen} title="Spill på nett" cls="play" foot=${html`<${Button} arrow onClick=${() => setTab('lag')}>Lag et rom<//><${Button} kind="line" arrow onClick=${() => setTab('bli')}>Bli med i et rom<//>`}>
    <div class="mid"><div class="cardspot"><div class="flip"><${CardBack} tone="b" /></div></div><h2 class="big" style="font-family:var(--display)">Hver sin mobil</h2><p class="sub">Alle får kortet sitt på egen skjerm og stemmer hver for seg. Dere kan sitte sammen eller ringe hverandre.</p></div><//>`;
  return html`<${Screen} title=${tab === 'bli' ? 'Bli med' : 'Lag et rom'} onBack=${() => c0 ? nav.back() : setTab(null)} foot=${html`<${Button} arrow disabled=${busy || !clean(name) || (tab === 'bli' && clean(code).length < 5)} onClick=${go}>${busy ? 'Kobler til' : tab === 'bli' ? 'Bli med' : 'Lag rommet'}<//>`}>
    <form onSubmit=${go}>${tab === 'bli' && html`<label class="lbl" for="romkode">Romkode</label><input id="romkode" class="field codefield" value=${code} maxlength="5" autocomplete="off" autocapitalize="characters" ref=${plain} spellcheck=${false} onInput=${e => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); setErr(null); }} /><div style="height:18px" />`}${field}
      ${err && html`<p class="err" role="alert" style="margin:12px 0 0">${err}</p>`}<button type="submit" hidden></button></form>
    <p class="note" style="margin-top:14px">${tab === 'bli' ? 'Verten har koden på skjermen sin.' : 'Rommet er privat. Bare de som har koden, kommer inn.'}${net.sky ? ' Rommet slettes senest en time etter at dere er ferdige.' : ''}</p><//>`;
}

export function Qr({ text }) {
  const { data, size } = encode(text, { border: 1 }); let d = '';
  data.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x} ${y}h1v1h-1z`; }));
  return html`<div class="qr" role="img" aria-label="QR-kode til rommet"><svg viewBox=${`0 0 ${size} ${size}`} shape-rendering="crispEdges"><path d=${d} fill="#101019" /></svg></div>`;
}
const packsFor = rules => { const own = catalog().filter(p => !p.builtin); return rules.packs === 'alle' ? own : own.filter(p => rules.packs.includes(p.id)); };
const startPack = (rules, extra = {}) => ({ custom: packsFor(rules), edits: db.edits, used: db.used.nett ?? [], fixture: globalThis.__DEKKORD_TEST__ ?? undefined, ...extra });

function Lobby({ v, out }) {
  const { host, ready } = v.me, r = host ? db.draft.rules : v.rules, m = modeById(r.mode), here = v.members.filter(x => x.on), wait = here.filter(x => !x.ready), problem = host ? startProblem(r, here.length)?.why : setupProblem(r, here.length);
  const [share, setShare] = useState(false), [sheet, setSheet] = useState(null), rules = JSON.stringify(db.draft.rules), sent = useRef(null);
  useBack(out);
  useEffect(() => { if (host && sent.current !== rules) { sent.current = rules; if (rules !== JSON.stringify(v.rules)) doit('regler', { rules: db.draft.rules, written: v.written }); } }, [host, rules]);
  const start = async mix => { const x = await send('start', startPack(db.draft.rules, { mix })); if (x.error === 'brukt') setSheet('tomt'); else if (x.error) toast(x.message); };
  const link = roomLink(), copy = async () => { try { if (navigator.share) await navigator.share({ title: 'DEKKORD', text: `Bli med i rom ${v.code}`, url: link }); else { await navigator.clipboard.writeText(link); toast('Lenken er kopiert.'); } } catch (e) { if (e.name !== 'AbortError') toast('Kunne ikke dele lenken. Bruk koden i stedet.'); } };
  const busy = v.status === 'spill', count = Math.max(here.length, m.min);
  return html`<${Screen} title="Venterom" onBack=${out} right=${host && html`<${IconButton} n=${v.locked ? 'lock' : 'unlock'} label=${v.locked ? 'Åpne rommet' : 'Lås rommet'} cls="edge" onClick=${() => { doit('las', { on: !v.locked }); }} />`}
    foot=${busy ? html`<p class="lead" style="text-align:center"><b>Et parti er i gang. Du er med fra det neste.</b></p>` : host ? html`${problem ? html`<div class="warn"><${Icon} n="warn" /><span>${problem}</span></div>` : wait.length > 0 && html`<p class="note" style="text-align:center">Venter på ${joinNames(wait.map(x => x.name))}</p>`}<${Button} arrow disabled=${!!problem || wait.length > 0} onClick=${() => start(false)}>Del ut kort<//>` : html`<${Button} kind=${ready ? 'line' : 'main'} icon=${ready ? 'check' : null} onClick=${() => doit('klar', { on: !ready })}>${ready ? 'Du er klar' : 'Jeg er klar'}<//>`}>
    <${Net} v=${v} />
    <p class="note" style="text-align:center;margin-bottom:8px">Romkode</p><div class="code" aria-label=${`Romkode ${[...v.code].join(' ')}`}>${[...v.code].map(c => html`<span aria-hidden="true">${c}</span>`)}</div>
    ${v.locked ? html`<p class="note" style="text-align:center;margin-top:12px">Rommet er låst. Ingen flere kan bli med.</p>` : html`<div class="pair" style="margin-top:10px"><${Button} kind="text" icon="share" onClick=${copy}>Del lenken<//><${Button} kind="text" icon="qr" onClick=${() => setShare(true)}>Vis QR-kode<//></div>`}
    <h2 class="sec">${here.length} ${here.length === 1 ? 'spiller' : 'spillere'}</h2>
    <div class="picks">${v.members.map(p => html`<div class="pl" key=${p.id} style="padding-left:14px"><${Avatar} p=${p} size="42" /><b style="flex:1;min-width:0;padding:10px 0;color:var(--head)">${p.name}${p.id === v.me.id ? ' (deg)' : ''}<small class="note" style="display:block;font-weight:400;margin-top:2px">${!p.on ? html`<${Away} left=${p.left} at=${net.at} />` : p.id === v.host ? 'Vert' : p.ready ? 'Klar' : 'Ikke klar ennå'}</small></b><i class=${cx('dot', p.on && 'on')} style="margin-right:14px" />${host && p.id !== v.me.id && !busy && html`<${IconButton} n="x" label=${`Fjern ${p.name}`} onClick=${async () => { if (await ask({ title: `Fjerne ${p.name}?`, yes: 'Fjern', danger: true })) doit('fjern', { pid: p.id }); }} />`}</div>`)}</div>
    <h2 class="sec">Spillvalg</h2>
    ${host && !busy ? html`<${RuleRows} /><${RuleSummary} n=${count} />
      <div class="panel" style="margin-top:12px"><${Choice} label="Hint" sub=${v.written ? 'Den som har tur, skriver ett ord. Alle ser det.' : 'Dere sier hintene høyt, rundt bordet eller på telefon.'} value=${v.written ? 'skriv' : 'si'} options=${[['si', 'Muntlig'], ['skriv', 'Skriftlig']]} onChange=${x => doit('regler', { rules: db.draft.rules, written: x === 'skriv' })} /></div>
      <div class="pair" style="margin-top:8px"><${Button} kind="text" onClick=${() => nav.go('valg')}>Flere valg<//><${Button} kind="text" onClick=${() => setSheet('sett')}>Regelsett<//></div>`
      : html`<div class="panel"><div class="row"><span class="lab">Modus</span><b>${m.name}</b></div>${!m.joke && html`<div class="row"><span class="lab">Nivå</span><b>${levelText(r.levels)}</b></div>`}<div class="row"><span class="lab">Hint</span><b>${v.written ? 'Skriftlig' : 'Muntlig'}</b></div><div class="row"><span class="lab">Stemmer</span><b>${r.namedVotes ? 'Vises med navn' : 'Anonyme'}</b></div></div><p class="note" style="text-align:center;margin-top:10px">${m.how}</p>`}
    ${share && html`<${Sheet} small title=${`Rom ${v.code}`} onClose=${() => setShare(false)}><div style="display:grid;place-items:center;gap:14px;padding-bottom:14px"><${Qr} text=${link} /><p class="note" style="text-align:center;overflow-wrap:anywhere">${link}</p></div><//>`}
    ${sheet === 'sett' && html`<${RuleSets} onClose=${() => setSheet(null)} />`}
    ${sheet === 'tomt' && html`<${Sheet} small title="Dere har spilt alle disse parene" onClose=${() => setSheet(null)}><p>Bland på nytt for å bruke de samme ordene igjen, eller velg flere ordpakker eller nivåer.</p><div class="stack gap"><${Button} onClick=${() => { setSheet(null); start(true); }}>Bland på nytt<//><${Button} kind="line" onClick=${() => { setSheet(null); nav.go('pakker'); }}>Velg flere<//></div><//>`}
  <//>`;
}
const secs = ms => Math.max(0, Math.ceil(ms / 1000));
const Away = ({ left, at }) => { const s = secs(left - (useNow(true, 500) - at)); return html`${s ? `Frakoblet. Plassen holdes i ${s} sek.` : 'Frakoblet'}`; };

// Forbindelse og spillere partiet venter på.
function Net({ v, abort }) {
  const [wait, setWait] = useState(null), missing = v.game?.missing ?? [], now = useNow(missing.length > 0, 500);
  if (net.state !== 'pa') return html`<div class="warn banner" role="status"><${Icon} n="wifi" /><span>Mistet kontakten. Kobler til igjen.</span></div>`;
  if (!missing.length || !abort) return null;
  const ps = missing.map(id => v.members.find(m => m.id === id) ?? { id, name: v.game.players.find(p => p.id === id)?.name, left: 0 }), left = Math.max(...ps.map(p => secs((p.left ?? 0) - (now - net.at)))), key = missing.join();
  if (left > 0) return html`<div class="warn banner" role="status"><${Icon} n="wifi" /><span>${joinNames(ps.map(p => p.name))} er frakoblet. Plassen holdes i ${left} sekunder.</span></div>`;
  if (wait === key || !v.me.host) return html`<div class="warn banner" role="status"><${Icon} n="wifi" /><span>Venter på ${joinNames(ps.map(p => p.name))}. ${v.me.host ? 'Du kan avbryte fra menyen.' : 'Verten kan avbryte uten poeng.'}</span></div>`;
  return html`<${Sheet} small title=${`${joinNames(ps.map(p => p.name))} er borte`} onClose=${() => setWait(key)}><p>Dere kan vente, eller avbryte uten poeng og dele ut nye kort til dem som er her.</p><div class="stack gap"><${Button} onClick=${() => abort(true)}>Avbryt og del ut på nytt<//><${Button} kind="line" onClick=${() => setWait(key)}>Vent litt til<//></div><//>`;
}

function NetGame({ v, out }) {
  const s = v.game, me = v.me, [menu, setMenu] = useState(false), key = s.key, last = useRef(null), busy = useRef(false);
  const go = (act, extra = {}) => { if (busy.current && !['pause', 'resume', 'more'].includes(act)) return Promise.resolve(false); busy.current = true; return doit('spill', { act, key, ...extra }).finally(() => { busy.current = false; }); };
  const abort = async again => { setMenu(false); const x = await send('avbryt', { again }); if (x.error) { toast(x.message); if (again) send('lobby'); } };
  useWakeLock(true); useBack(() => v.status === 'spill' ? setMenu(true) : out());
  useEffect(() => { if (last.current && last.current !== key) { if (s.phase === 'opptelling') sound('kort'); if (s.phase === 'resultat') sound('seier'); if (s.phase === 'hint' && s.order[s.step.i] === me.id) { sound('avslor'); buzz([20, 40, 20]); } } last.current = key; }, [key]);
  if (v.rec) return html`<${Result} key=${v.rec.id} rec=${v.rec} fresh net=${{ series: v.series, leave: out }} actions=${me.host ? html`<${Button} arrow onClick=${async () => { const x = await send('start', startPack(v.rules, { again: true })); if (x.error) { toast(x.message); if (x.error !== 'nett') doit('lobby'); } }}>${v.series && !v.series.done ? 'Neste parti' : 'Spill igjen'}<//><${Button} kind="quiet" onClick=${() => doit('lobby')}>Endre oppsett<//>` : html`<p class="lead" style="text-align:center;padding:10px 0">${v.members.find(m => m.id === v.host)?.name ?? 'Verten'} starter neste parti.</p>`} />`;
  const p = { v, s, me, go, menu: () => setMenu(true), clock: s.timer ? { total: s.timer.total, paused: s.timer.paused, left: now => Math.max(0, s.timer.paused ? s.timer.left : s.timer.left - (now - net.at)) } : null, P: id => s.players.find(x => x.id === id) };
  const View = { utdeling: NDeal, hint: NHint, diskusjon: NTalk, avstemning: NVote, opptelling: NTally, forsvar: NDefense, eliminert: NOut, sistesjanse: NLast, feilgjett: NWrong }[s.phase];
  return html`<div class="netbar"><${Net} v=${v} abort=${abort} /></div>${View && html`<${View} key=${key} ...${p} />`}
    ${menu === 'kort' && me.card && html`<${Sheet} title="Kortet ditt" onClose=${() => setMenu(false)}><div class="mycard"><${SecretCard} name="" getCard=${() => net.view?.me.card} below="Pass på at ingen ser skjermen." /></div><//>`}
    ${menu === true && html`<${Sheet} title=${`Rom ${v.code}`} onClose=${() => setMenu(false)}><p>${s.counts}</p><div class="picks" style="margin-bottom:16px">${v.members.map(m => html`<div class="tline" key=${m.id}><${Avatar} p=${m} size="32" /><b>${m.name}${m.id === v.host ? ' (vert)' : ''}</b><i class=${cx('dot', m.on && 'on')} /></div>`)}</div>
      <div class="stack gap"><${Button} onClick=${() => setMenu(false)}>Spill videre<//>${me.card && !(s.phase === 'utdeling' && !s.step.done.includes(me.id)) && html`<${Button} kind="line" icon="card" onClick=${() => setMenu('kort')}><span class="two">Se kortet ditt igjen<small>Hvis du har glemt ordet</small></span><//>`}${me.host && html`<${Button} kind="line" onClick=${async () => { if (await ask({ title: 'Dele ut på nytt?', text: 'Partiet avbrytes uten poeng, og alle får nye kort.', yes: 'Del ut nye kort', danger: true })) abort(true); }}>Avbryt og del ut på nytt<//><${Button} kind="line" onClick=${() => abort(false)}>Tilbake til venterommet<//>`}<${Button} kind="quiet" onClick=${() => { setMenu(false); out(); }}>Forlat rommet<//></div><//>`}`;
}
const Waiting = ({ children }) => html`<p class="lead" role="status" style="text-align:center;padding:12px 0">${children}</p>`;
const MyCard = ({ me }) => { const [open, setOpen] = useState(false); return html`<${Button} kind="text" icon="card" onClick=${() => setOpen(true)}>Se kortet ditt<//>${open && html`<${Sheet} title="Kortet ditt" onClose=${() => setOpen(false)}><div class="mycard"><${SecretCard} name="" getCard=${() => net.view?.me.card} below="Pass på at ingen ser skjermen." /></div><//>`}`; };

function NDeal({ v, s, me, go, menu }) {
  const [seen, setSeen] = useState(false), done = s.step.done.includes(me.id), left = s.active.filter(p => !s.step.done.includes(p)).map(p => s.players.find(x => x.id === p).name);
  if (done) return html`<${Stage} left="Utdeling" right=${`${s.step.done.length} av ${s.active.length}`} menu=${menu} bars=${html`<${Bars} n=${s.active.length} on=${s.step.done.length} />`} foot=${html`<${MyCard} me=${me} />`}><div class="mid"><h1 class="big">Du er klar</h1><p class="sub">Venter på ${joinNames(left)}.</p><${Crowd} players=${s.players} active=${s.step.done} size="50" /></div><//>`;
  return html`<${Stage} left="Privat kort" right=${`${s.players.length} spillere`} menu=${menu} bars=${html`<${Bars} n=${s.active.length} on=${s.step.done.length} />`}>
    <${SecretCard} name=${s.players.find(p => p.id === me.id).name} getCard=${() => net.view?.me.card} seen=${seen} onOpen=${() => setSeen(true)} below=${s.rules.namedVotes ? 'Bare du skal se kortet. Stemmene vises med navn etter partiet.' : 'Bare du skal se kortet.'} foot=${html`<${Button} arrow onClick=${() => go('confirm')}>Jeg har sett kortet<//>`} /><//>`;
}
// Verten kan hjelpe en tur videre når tiden er ute, eller når spilleren er borte.
function useStuck(s, clock, pid, v) { const now = useNow(true, 500), away = !v.members.find(m => m.id === pid)?.on; return away || (clock ? clock.left(now) <= 0 : s.stuckIn - (now - net.at) <= 0); }

function NHint({ v, s, me, go, menu, clock, P }) {
  const pid = s.order[s.step.i], p = P(pid), next = P(s.order[s.step.i + 1]), mine = pid === me.id, n = s.order.length, [text, setText] = useState(''), t = clean(text), bad = t ? hintProblem(t, s.hints.map(h => h.text)) : null, stuck = useStuck(s, clock, pid, v);
  const round = s.hints.filter(h => h.round === s.round);
  return html`<${Stage} left=${`Runde ${s.round}`} right=${`Hint ${s.step.i + 1} av ${n}`} menu=${menu} bars=${html`<${Bars} n=${n} on=${s.step.i + 1} />`}
    foot=${mine ? html`${s.written && html`<input id="hintord" class="field" style="text-align:center" value=${text} maxlength="60" placeholder="Skriv ett ord" aria-label="Hintet ditt" autocomplete="off" ref=${plain} spellcheck=${false} onInput=${e => setText(e.target.value)} />${bad && html`<p class="err" role="alert" style="text-align:center">${HINT_PROBLEMS[bad]}</p>`}`}<${Button} arrow disabled=${s.written && (!t || !!bad)} onClick=${() => go('next', { text: t })}>${s.written ? 'Send hintet' : next ? 'Neste spiller' : 'Ferdig'}<//>`
      : html`${me.host && stuck ? html`<${Button} kind="line" onClick=${() => go('next')}>Gå videre uten ${p.name}<//>` : html`<${Waiting}>${p.name} har turen.<//>`}`}>
    <div class="mid"><div><h1 class="big">${mine ? `Din tur, ${p.name}` : `${p.name} gir hint`}</h1><p class="sub" style="margin-top:6px">${mine ? (s.written ? 'Skriv ett ord.' : 'Si ett ord.') : s.written ? 'Hintet dukker opp her.' : 'Hør godt etter.'}</p></div>
      <${Timer} clock=${clock} idle=${html`<${Avatar} p=${p} size="116" />`} />
      <p>${next ? `Neste spiller er ${next.id === me.id ? 'deg' : next.name}` : 'Siste hint i runden'}${s.category ? html`<br /><span class="note">Kategori: ${s.category}</span>` : ''}</p>
      ${s.written && round.length > 0 && html`<${HintList} hints=${round} players=${s.players} round />`}
      <${MyCard} me=${me} /></div><//>`;
}
function NTalk({ s, me, go, menu, clock }) {
  const now = useNow(!!clock, 500), over = clock && clock.left(now) <= 0;
  return html`<${Stage} left=${`Runde ${s.round}`} right="Diskusjon" menu=${menu} foot=${me.host ? html`<${Button} arrow onClick=${() => go('vote')}>Gå til avstemning<//>${clock && html`<div class="pair"><${Button} kind="line" onClick=${() => go('more')}>+30 sek<//><${Button} kind="line" disabled=${over} onClick=${() => go(clock.paused ? 'resume' : 'pause')}>${clock.paused ? 'Fortsett' : 'Pause'}<//></div>`}` : over && s.active.includes(me.id) ? html`<${Button} arrow onClick=${() => go('vote')}>Gå til avstemning<//>` : html`<${Waiting}>Verten starter avstemningen.<//>`}>
    <div class="mid"><h1 class="big">Hvem bløffer?</h1>${clock && html`<${Timer} clock=${clock} />`}<p class="starter">${starterFor(s.id, s.round)}</p>
      <${Crowd} players=${s.players.filter(p => s.active.includes(p.id))} active=${s.active} size="44" />${s.hints.length > 0 && html`<div style="width:100%"><h2 class="sec">Alle hintene</h2><${HintList} hints=${s.hints} players=${s.players} /></div>`}<${MyCard} me=${me} /></div><//>`;
}
function NVote({ s, me, go, menu, clock, P }) {
  const st = s.step, voted = st.voted.includes(me.id), out = !s.active.includes(me.id), left = s.active.filter(p => !st.voted.includes(p)), [sent, setSent] = useState(false);
  const b = Ballot({ candidates: st.candidates.filter(c => c !== me.id).map(P), busy: sent, onCast: t => { setSent(true); go('cast', { target: t }).then(ok => { if (!ok) setSent(false); }); } });
  if (voted || out) return html`<${Stage} left=${st.ballot === 2 ? 'Omvalg' : 'Hemmelig stemme'} right=${`${st.voted.length} av ${s.active.length}`} menu=${menu} bars=${html`<${Bars} n=${s.active.length} on=${st.voted.length} />`}><div class="mid"><h1 class="big">${out ? 'Du er ute' : 'Stemmen er levert'}</h1><p class="sub">${left.length ? `Venter på ${joinNames(left.map(p => P(p).name))}.` : ''}</p><${Crowd} players=${s.players.filter(p => s.active.includes(p.id))} active=${st.voted} size="50" /></div><//>`;
  return html`<${Stage} left=${st.ballot === 2 ? 'Omvalg' : 'Hemmelig stemme'} right=${P(me.id).name} menu=${menu} foot=${b.button}><div style="width:100%;text-align:left;margin-bottom:18px"><h1 style="font-size:1.75rem">Hvem mistenker du?</h1><p style="margin-top:6px">${st.ballot === 2 ? 'Det ble likt. Velg mellom dem som fikk flest.' : 'Bare du kan se valget ditt.'}</p>${clock && html`<${VoteClock} clock=${clock} />`}</div>${b.list}<//>`;
}
const hostNext = (me, go, text = 'Fortsett') => me.host ? html`<${Button} arrow onClick=${() => go('next')}>${text}<//>` : html`<${Waiting}>Verten går videre.<//>`;
const NTally = ({ s, me, go, menu }) => html`<${TallyView} s=${s} top=${s.step.top} ballot=${s.step.ballot} shown=${s.step.shown} menu=${menu} onShow=${me.host ? () => go('show') : null} onNext=${me.host ? () => go('next') : null} waiting=${html`<${Waiting}>${s.step.shown ? 'Verten går videre.' : 'Verten viser resultatet.'}<//>`} />`;
function NDefense({ v, s, me, go, menu, clock, P }) {
  const pid = s.step.order[s.step.i], p = P(pid), next = s.step.order[s.step.i + 1], stuck = useStuck(s, clock, pid, v);
  return html`<${Stage} left="Forsvar" right=${`${s.step.i + 1} av ${s.step.order.length}`} menu=${menu} bars=${html`<${Bars} n=${s.step.order.length} on=${s.step.i + 1} />`} foot=${pid === me.id || (me.host && stuck) ? html`<${Button} arrow onClick=${() => go('next')}>${next ? `Neste: ${P(next).name}` : 'Til ny avstemning'}<//>` : html`<${Waiting}>${p.name} har ordet.<//>`}>
    <div class="mid"><h1 class="big">${pid === me.id ? 'Forsvar deg' : `${p.name} forsvarer seg`}</h1><p class="sub">${pid === me.id ? 'Hvorfor skal du få bli?' : `Hvorfor skal ${p.name} få bli?`}</p><${Timer} clock=${clock} /></div><//>`;
}
const NOut = ({ s, me, go, menu, P }) => html`<${OutView} s=${s} p=${P(s.step.pid)} role=${s.out.find(o => o.pid === s.step.pid)?.role} menu=${menu} foot=${hostNext(me, go)} />`;
function NLast({ s, me, go, menu, P }) {
  const p = P(s.step.pid), [open, setOpen] = useState(false);
  if (p.id !== me.id) return html`<${Stage} left=${`Runde ${s.round}`} right="Mr. White" menu=${menu} foot=${html`<${Waiting}>${p.name} skriver.<//>`}><div class="mid reveal"><${Avatar} p=${p} size="104" /><h1 class="big">${p.name} har én siste sjanse</h1><p class="sub">${p.name} er Mr. White, og får gjette ordet én gang.</p></div><//>`;
  if (!open) return html`<${Stage} left=${`Runde ${s.round}`} right="Mr. White" menu=${menu} foot=${html`<${Button} arrow onClick=${() => setOpen(true)}>Skriv svaret<//>`}><div class="mid reveal"><${Avatar} p=${p} size="104" /><h1 class="big">Du har én siste sjanse</h1><p class="sub">Gjett ordet til de sivile. Treffer du, vinner du alene.</p></div><//>`;
  return html`<${Stage} left="Siste sjanse" right=${p.name}><${GuessForm} onLock=${text => go('guess', { text })} /><//>`;
}
const NWrong = ({ s, me, go, menu, P }) => html`<${WrongView} s=${s} p=${P(s.step.pid)} menu=${menu} foot=${hostNext(me, go)} />`;
