{
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const db = supabase.createClient(DATABASE.url, DATABASE.nokkel, { auth: { flowType: 'pkce' } });
const STATUS = { ny: 'Ny', godkjent: 'Godkjent', avslatt: 'Avslått' };
const FILTRE = [['ny', 'Nye'], ['godkjent', 'Godkjent'], ['avslatt', 'Avslått'], ['alle', 'Alle']];
let soknader = [], filter = 'ny', eier = false, meg = {};

const vis = n => { for (const s of ['laster', 'inn', 'sperre', 'app']) $(s).hidden = s !== n; };
const si = (tekst, feil) => { $('beskjed').textContent = tekst; $('beskjed').hidden = !tekst; $('beskjed').className = feil ? 'feil' : ''; };
/* Alle tider er norsk tid med 24 timer, uansett hva telefonen til den som ser på er stilt inn på */
const OSLO = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const oslo = d => { const p = Object.fromEntries(OSLO.formatToParts(new Date(d)).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
const isodag = d => oslo(d).slice(0, 10), kl = d => oslo(d).slice(11);
const fraOslo = (dag, tid) => { const u = Date.parse(`${dag}T${tid}Z`); if (isNaN(u)) return null; let t = u; for (let i = 0; i < 2; i++) t = u - (Date.parse(oslo(t) + 'Z') - t); return new Date(t); };
const skrevet = (iso, valg) => new Date(iso + 'T12:00Z').toLocaleDateString('no', { timeZone: 'UTC', day: 'numeric', month: 'long', ...valg });
const dato = d => `${skrevet(isodag(d))} kl. ${kl(d)}`;

/* Første trykk spør, andre trykk gjør det. Går tilbake etter fire sekunder. */
const sikker = (knapp, spor) => {
  if (knapp.dataset.sikker) return true;
  const for_ = knapp.textContent; knapp.dataset.sikker = 1; knapp.textContent = spor;
  setTimeout(() => { if (knapp.isConnected) { delete knapp.dataset.sikker; knapp.textContent = for_; } }, 4000);
  return false;
};

const tegnSoknader = () => {
  const antall = s => s === 'alle' ? soknader.length : soknader.filter(x => x.status === s).length;
  $('filter').innerHTML = FILTRE.map(([id, n]) => `<button type="button" data-filter="${id}" aria-pressed="${filter === id}">${n} (${antall(id)})</button>`).join('');
  const l = soknader.filter(x => filter === 'alle' || x.status === filter);
  $('liste').innerHTML = l.map(s => `<article class="s" data-id="${esc(s.id)}">
    <header><h2>${esc(s.stilling)}</h2><span class="soft">${esc(dato(s.opprettet))}</span></header>
    <dl class="kort"><div><dt>Roblox</dt><dd>${esc(s.roblox)}</dd></div><div><dt>Discord</dt><dd>${esc(s.discord)}</dd></div><div><dt>Kan være med</dt><dd>${esc(s.tid.join(', ') || 'Ikke oppgitt')}</dd></div></dl>
    <dl>${s.svar ? `<div class="bred"><dt>${esc(s.sporsmal || 'Oppgave')}</dt><dd>${esc(s.svar)}</dd></div>` : ''}<div class="bred"><dt>Hvorfor vil du ha stillingen?</dt><dd>${esc(s.hvorfor)}</dd></div>${s.erfaring ? `<div class="bred"><dt>Erfaring</dt><dd>${esc(s.erfaring)}</dd></div>` : ''}</dl>
    ${s.status === 'ny' ? '' : `<p><span class="st ${esc(s.status)}">${esc(STATUS[s.status])}</span> <span class="soft">av ${esc(s.behandlet_av || 'ukjent')}, ${esc(dato(s.behandlet))}</span></p>`}
    <div class="knapper">${s.status === 'ny' ? '<button type="button" class="hoved" data-status="godkjent">Godkjenn</button><button type="button" data-status="avslatt">Avslå</button>' : '<button type="button" data-status="ny">Sett tilbake til ny</button>'}${eier ? '<button type="button" class="fare" data-slett>Slett</button>' : ''}</div>
  </article>`).join('') || `<p class="soft" style="padding-block:28px">${filter === 'ny' ? 'Ingen nye søknader akkurat nå.' : 'Ingen søknader her.'}</p>`;
};

const hentSoknader = async () => {
  const { data, error } = await db.from('soknader').select('*').order('opprettet', { ascending: false }).limit(1000);
  if (error) return si('Klarte ikke å hente søknadene. Last siden på nytt.', true);
  soknader = data; tegnSoknader();
};

const ROLLER = { tilgang: 'Moderator', hostere: 'Hoster' };
const hentFolk = async () => {
  const [m, h] = await Promise.all([db.from('tilgang').select('discord_id,navn,rolle').order('lagt_til'), db.from('hostere').select('discord_id,navn').order('lagt_til')]);
  if (m.error || h.error) return si('Klarte ikke å hente lista over tilgang. Last siden på nytt.', true);
  const folk = new Map();
  for (const p of m.data) folk.set(p.discord_id, { ...p, tilgang: true });
  for (const p of h.data) folk.set(p.discord_id, { ...p, ...folk.get(p.discord_id), hostere: true });
  $('folk').innerHTML = [...folk.values()].map(p => `<li data-id="${esc(p.discord_id)}" data-navn="${esc(p.navn)}"><div><b>${esc(p.navn)}</b><span class="soft">ID ${esc(p.discord_id)}</span></div>${p.rolle === 'eier' ? '<span class="soft">Eier, har alle roller</span>'
    : `<div class="roller">${Object.entries(ROLLER).map(([t, n]) => `<label class="kryss"><input type="checkbox" data-rolle="${t}"${p[t] ? ' checked' : ''}>${n}</label>`).join('')}<button type="button" class="fare" data-fjern>Fjern</button></div>`}</li>`).join('');
};

/* Sidene. Den som ikke har rollen til en side, får bare sperra. Databasen sjekker rollen en gang til. */
const FANER = { soknader: ['Søknader', () => !!meg.rolle, 'Søknadene er bare for moderatorer.'], turer: ['Turer', () => meg.hoster === true, 'Turer er bare for hostere.'], tilgang: ['Tilgang', () => eier, 'Denne siden er bare for eieren.'], gjeng: ['Gjengen', () => eier, 'Denne siden er bare for eieren.'] };
const sperr = (tekst, til) => {
  $('stekst').textContent = `${tekst} Eieren av prosjektet deler ut rollene.`; $('minid').textContent = meg.discord_id || 'ukjent';
  $('tilbake').textContent = til ? `Gå til ${FANER[til][0].toLowerCase()}` : 'Prøv igjen'; $('tilbake').onclick = () => til ? apne(til) : start();
  vis('sperre'); $('stittel').focus();
};
const apne = f => {
  const [navn, lov, nei] = FANER[f]; si(''); sessionStorage.fane = f;
  if (location.hash !== '#' + f) history.replaceState(null, '', '#' + f);
  if (!lov()) return sperr(nei, Object.keys(FANER).find(x => FANER[x][1]()));
  for (const b of $('faner').children) b.setAttribute('aria-selected', b.dataset.fane === f);
  for (const x in FANER) $('f-' + x).hidden = x !== f;
  $('tittel').textContent = navn; vis('app');
  ({ soknader: hentSoknader, turer: visTurer, tilgang: hentFolk, gjeng: hentGjeng })[f]();
};

const start = async () => {
  const { data: { session } } = await db.auth.getSession();
  $('ut').hidden = !session;
  if (!session) return vis('inn');
  const { data, error } = await db.rpc('min_tilgang');
  if (error) { vis('inn'); return si('Klarte ikke å sjekke tilgangen din. Last siden på nytt.', true); }
  meg = data; eier = data.rolle === 'eier'; for (const b of document.querySelectorAll('[data-eier]')) b.hidden = !eier;
  if (!data.rolle && !data.hoster) return sperr('Denne siden er bare for moderatorer og hostere.');
  $('hvem').textContent = `Logget inn som ${data.navn}`;
  const onsket = location.hash.slice(1) || sessionStorage.fane;
  apne(FANER[onsket] ? onsket : data.rolle ? 'soknader' : 'turer');
};

$('logginn').onclick = async () => {
  si('');
  const { error } = await db.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: location.origin + location.pathname } });
  if (error) si('Innloggingen virket ikke. Prøv igjen.', true);
};
$('ut').onclick = $('sut').onclick = async () => { await db.auth.signOut({ scope: 'local' }); sessionStorage.clear(); location.replace(location.pathname); };

$('faner').onclick = e => { const f = e.target.dataset.fane; if (f) apne(f); };
addEventListener('hashchange', () => { const f = location.hash.slice(1); if (FANER[f] && meg.discord_id) apne(f); });
$('filter').onclick = e => { const f = e.target.dataset.filter; if (f) { filter = f; tegnSoknader(); } };

$('liste').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.closest('article').dataset.id, s = soknader.find(x => x.id === id);
  if ('slett' in b.dataset) {
    if (!sikker(b, 'Slette for godt?')) return;
    b.disabled = true;
    const { data, error } = await db.from('soknader').delete().eq('id', id).select('id');
    if (error || !data.length) { b.disabled = false; return si('Søknaden ble ikke slettet. Prøv igjen.', true); }
    soknader = soknader.filter(x => x.id !== id); si('Søknaden er slettet.');
  } else {
    b.disabled = true;
    const { data, error } = await db.from('soknader').update({ status: b.dataset.status }).eq('id', id).select();
    if (error || !data.length) { b.disabled = false; return si('Endringen ble ikke lagret. Prøv igjen.', true); }
    Object.assign(s, data[0]);
    si(s.status === 'ny' ? `Søknaden fra ${s.roblox} er satt tilbake til ny.` : `Søknaden fra ${s.roblox} er ${STATUS[s.status].toLowerCase()}. Husk å gi beskjed til ${s.discord} på Discord.`);
  }
  tegnSoknader();
};

$('folk').onchange = async e => {
  const k = e.target, tabell = k.dataset.rolle, { id, navn } = k.closest('li').dataset, rolle = ROLLER[tabell].toLowerCase();
  k.disabled = true;
  const { data, error } = k.checked ? await db.from(tabell).insert({ discord_id: id, navn }) : await db.from(tabell).delete().eq('discord_id', id).select('discord_id');
  k.disabled = false;
  if (error || (!k.checked && !data.length)) { k.checked = !k.checked; return si(`Rollen til ${navn} ble ikke endret. Prøv igjen.`, true); }
  const rad = k.closest('li');
  if (!rad.querySelector(':checked')) { rad.remove(); return si(`${navn} har ikke tilgang lenger og er borte fra lista.`); }
  si(k.checked ? `${navn} er nå ${rolle}.` : `${navn} er ikke lenger ${rolle}.`);
};
$('leggtil').onsubmit = async e => {
  e.preventDefault();
  const navn = $('mnavn').value.trim(), id = $('mid').value.trim(), valgt = [$('mmod').checked && 'tilgang', $('mhost').checked && 'hostere'].filter(Boolean);
  if (!navn) { si('Skriv et navn.', true); return $('mnavn').focus(); }
  if (!/^\d{17,20}$/.test(id)) { si('Discord-ID-en skal være et tall med 17 til 20 sifre.', true); return $('mid').focus(); }
  if (!valgt.length) { si('Velg minst én rolle.', true); return $('mmod').focus(); }
  const svar = await Promise.all(valgt.map(t => db.from(t).insert({ discord_id: id, navn })));
  await hentFolk();
  if (svar.some(s => s.error && s.error.code !== '23505')) return si('Tilgangen ble ikke lagret. Prøv igjen.', true);
  if (svar.every(s => s.error)) return si('Denne personen har tilgang fra før.', true);
  e.target.reset(); si(`${navn} er nå ${valgt.map(t => ROLLER[t].toLowerCase()).join(' og ')} og kan logge inn.`);
};

/* Gjengen. Bildet klippes til på telefonen før det sendes, så stedet det er tatt og annet skjult i bildefila blir ikke med. */
let gjengen = [], valgt = { bilde: null, blob: null }, endrerId = null, ferdig = null;
const rundbilde = p => p.bilde ? `<img src="${esc(gjengbilde(p.bilde))}" alt="">` : esc(([...p.navn][0] || '?').toUpperCase());
const hentGjeng = async () => {
  const { data, error } = await db.from('gjeng').select('id,gruppe,navn,rolle,bilde').order('opprettet');
  if (error) return si('Klarte ikke å hente gjengen. Last siden på nytt.', true);
  gjengen = data;
  $('medlemmer').innerHTML = GJENG.map(g => [g, gjengen.filter(p => p.gruppe === g.id)]).filter(([, l]) => l.length).map(([g, l]) => `<h2>${esc(g.gruppe)}</h2><ul>${l.map(p => `<li data-id="${esc(p.id)}"><div class="rund" aria-hidden="true">${rundbilde(p)}</div><div><b>${esc(p.navn)}</b><span class="soft">${esc(p.rolle)}</span></div>
    <div class="knapper"><button type="button" data-bytt>${p.bilde ? 'Bytt bilde' : 'Legg til bilde'}</button><button type="button" data-endrep>Endre</button><button type="button" class="fare" data-fjern>Fjern</button></div></li>`).join('')}</ul>`).join('') || '<p class="soft">Ingen ligger ute ennå.</p>';
};
const visValgt = () => {
  const x = $('pbilde'); x.innerHTML = '';
  if (valgt.blob) { const i = new Image(); i.alt = ''; i.onload = () => URL.revokeObjectURL(i.src); i.src = URL.createObjectURL(valgt.blob); x.append(i); } else x.innerHTML = rundbilde({ bilde: valgt.bilde, navn: $('pnavn').value.trim() });
  $('utenbilde').hidden = !valgt.blob && !valgt.bilde; $('velgbilde').textContent = $('utenbilde').hidden ? 'Velg bilde' : 'Bytt bilde';
};
const grupperolle = () => GJENG.find(g => g.id === $('pgruppe').value).rolle;
const medlemskjema = p => {
  endrerId = p?.id || null; valgt = { bilde: p?.bilde || null, blob: null };
  $('pgruppe').value = p?.gruppe || 'utviklere'; $('pnavn').value = p?.navn || ''; $('prolle').value = p?.rolle || grupperolle();
  $('medlemtittel').textContent = p ? `Endre ${p.navn}` : 'Legg til en person'; $('plagre').textContent = p ? 'Lagre' : 'Legg til'; $('pavbryt').hidden = !p; visValgt();
};
$('pgruppe').innerHTML = GJENG.map(g => `<option value="${g.id}">${esc(g.gruppe)}</option>`).join('');
medlemskjema();
$('pgruppe').onchange = () => { const na = $('prolle').value.trim(); if (!na || GJENG.some(g => g.rolle === na)) $('prolle').value = grupperolle(); };
$('pnavn').oninput = () => { if (!valgt.blob && !valgt.bilde) visValgt(); };

/* Utsnittet: ux og uy er punktet i bildet som ligger midt i ringen */
const lerret = $('utsnitt'), penn = lerret.getContext('2d'), pekere = new Map();
let foto = null, ux = 0, uy = 0;
const skala = () => 600 / Math.min(foto.naturalWidth, foto.naturalHeight) * 10 ** ($('zoom').value / 100); // opp til ti ganger
const mal = (p, st) => { const s = skala() * st / 600; p.fillStyle = '#dcefed'; p.fillRect(0, 0, st, st); p.imageSmoothingQuality = 'high'; p.drawImage(foto, st / 2 - ux * s, st / 2 - uy * s, foto.naturalWidth * s, foto.naturalHeight * s); };
const tegnUtsnitt = () => {
  const h = 300 / skala(); ux = Math.min(foto.naturalWidth - h, Math.max(h, ux)); uy = Math.min(foto.naturalHeight - h, Math.max(h, uy));
  mal(penn, 600); penn.beginPath(); penn.rect(0, 0, 600, 600); penn.moveTo(598, 300); penn.arc(300, 300, 298, 0, 7); penn.fillStyle = '#041215a6'; penn.fill('evenodd');
  penn.beginPath(); penn.arc(300, 300, 296, 0, 7); penn.lineWidth = 5; penn.strokeStyle = '#fff'; penn.stroke();
};
const velgBilde = gjor => { ferdig = gjor; $('fil').value = ''; $('fil').click(); };
$('fil').onchange = () => {
  const f = $('fil').files[0]; if (!f) return;
  const i = new Image(), u = URL.createObjectURL(f), nei = () => { URL.revokeObjectURL(u); si('Bildet kan ikke åpnes. Prøv et annet bilde eller et skjermbilde.', true); scrollTo(0, 0); };
  i.onload = () => { if (!i.naturalWidth) return nei(); si(''); foto = i; ux = i.naturalWidth / 2; uy = i.naturalHeight / 2; $('zoom').value = 0; $('klipp').showModal(); tegnUtsnitt(); };
  i.onerror = nei; i.src = u;
};
$('zoom').oninput = tegnUtsnitt;
lerret.onpointerdown = e => { lerret.setPointerCapture(e.pointerId); pekere.set(e.pointerId, [e.clientX, e.clientY]); };
lerret.onpointerup = lerret.onpointercancel = e => pekere.delete(e.pointerId);
lerret.onpointermove = e => {
  const for_ = pekere.get(e.pointerId); if (!for_) return;
  const s = skala() * lerret.clientWidth / 600, andre = [...pekere].find(([id]) => id !== e.pointerId)?.[1], na = [e.clientX, e.clientY], n = pekere.size;
  ux -= (na[0] - for_[0]) / s / n; uy -= (na[1] - for_[1]) / s / n;
  if (andre) { const l = p => Math.hypot(p[0] - andre[0], p[1] - andre[1]) || 1; $('zoom').value = +$('zoom').value + Math.log10(l(na) / l(for_)) * 100; }
  pekere.set(e.pointerId, na); tegnUtsnitt();
};
lerret.onwheel = e => { e.preventDefault(); $('zoom').value = +$('zoom').value - e.deltaY / 12; tegnUtsnitt(); };
lerret.onkeydown = e => { const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] || []; if (x === undefined) return; e.preventDefault(); ux += x * 20 / skala(); uy += y * 20 / skala(); tegnUtsnitt(); };
$('klippavbryt').onclick = () => $('klipp').close();
$('klipp').onclose = () => { pekere.clear(); if (foto) URL.revokeObjectURL(foto.src); foto = null; };
$('brukbilde').onclick = () => {
  const c = document.createElement('canvas'); c.width = c.height = 480; mal(c.getContext('2d'), 480);
  c.toBlob(b => { $('klipp').close(); b ? ferdig(b) : si('Bildet kunne ikke brukes. Prøv et annet.', true); }, 'image/jpeg', .88);
};

/* Lagrer bildet først og så personen. Går det siste galt, ryddes bildet bort igjen. */
const bildelager = () => db.storage.from('gjeng'), slettBilde = b => b && !b.startsWith('folk-') && bildelager().remove([b]);
const lagreMedlem = async (id, felt, blob, gammelt) => {
  if (blob) { felt.bilde = crypto.randomUUID() + '.jpg'; const { error } = await bildelager().upload(felt.bilde, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) return false; }
  const { data, error } = id ? await db.from('gjeng').update(felt).eq('id', id).select('id') : await db.from('gjeng').insert(felt).select('id');
  if (error || !data.length) { if (blob) await slettBilde(felt.bilde); return false; }
  if (gammelt !== felt.bilde) await slettBilde(gammelt);
  return true;
};
$('velgbilde').onclick = () => velgBilde(b => { valgt.blob = b; visValgt(); $('velgbilde').focus(); });
$('utenbilde').onclick = () => { valgt = { bilde: null, blob: null }; visValgt(); $('velgbilde').focus(); };
$('pavbryt').onclick = () => { medlemskjema(); si(''); };
$('medlem').onsubmit = async e => {
  e.preventDefault(); const navn = $('pnavn').value.trim(), rolle = $('prolle').value.trim(), id = endrerId;
  if (!navn) { si('Skriv et navn.', true); return $('pnavn').focus(); }
  if (!rolle) { si('Skriv en rolle.', true); return $('prolle').focus(); }
  $('plagre').disabled = true;
  const ok = await lagreMedlem(id, { navn, rolle, gruppe: $('pgruppe').value, bilde: valgt.bilde }, valgt.blob, gjengen.find(p => p.id === id)?.bilde);
  $('plagre').disabled = false;
  if (!ok) { si('Det ble ikke lagret. Sjekk nettet og prøv igjen.', true); return scrollTo(0, 0); }
  medlemskjema(); await hentGjeng(); si(id ? `${navn} er oppdatert på nettsiden.` : `${navn} ligger nå på nettsiden.`); scrollTo(0, 0);
};
$('medlemmer').onclick = async e => {
  const b = e.target.closest('button'), p = b && gjengen.find(x => x.id === b.closest('li').dataset.id); if (!p) return;
  if ('endrep' in b.dataset) { si(''); medlemskjema(p); $('medlem').scrollIntoView(); return $('medlemtittel').focus({ preventScroll: true }); }
  if ('bytt' in b.dataset) return velgBilde(async blob => {
    si('Lagrer bildet …'); const ok = await lagreMedlem(p.id, {}, blob, p.bilde); if (ok && endrerId === p.id) medlemskjema();
    await hentGjeng(); si(ok ? `${p.navn} har fått nytt bilde på nettsiden.` : 'Bildet ble ikke lagret. Sjekk nettet og prøv igjen.', !ok); scrollTo(0, 0);
  });
  apneFjern(p.navn, 'gjeng', p.id);
};

/* Fjerner noen helt. Lista over tilgang og «Vår gjeng» henger ikke sammen, så navnene sammenlignes, og eieren ser hva som blir borte før det skjer. */
let fjernes = [], fjernnavn = '';
const ord = s => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const samme = (a, b) => { const [x, y] = [ord(a), ord(b)].sort((p, q) => p.length - q.length); return x.length > 0 && x.every((o, i) => o === y[i]); };
const apneFjern = async (navn, fra, id) => {
  si('');
  const [m, h, g] = await Promise.all([db.from('tilgang').select('discord_id,navn,rolle'), db.from('hostere').select('discord_id,navn'), db.from('gjeng').select('id,navn,bilde')]);
  if (m.error || h.error || g.error) { si('Klarte ikke å hente listene. Prøv igjen.', true); return scrollTo(0, 0); }
  const har = p => fra === 'tilgang' ? p.discord_id === id : samme(p.navn, navn), sted = g.data.filter(p => fra === 'gjeng' ? p.id === id : samme(p.navn, navn));
  const roller = [...m.data.filter(p => p.rolle !== 'eier' && har(p)).map(p => ({ ...p, tabell: 'tilgang' })), ...h.data.filter(har).map(p => ({ ...p, tabell: 'hostere' }))];
  const enRolle = fra === 'tilgang' || new Set(roller.map(p => p.discord_id)).size === 1, ettSted = fra === 'gjeng' || sted.length === 1;
  fjernes = [...roller.map(p => ({ tabell: p.tabell, felt: 'discord_id', id: p.discord_id, pa: enRolle, tekst: `Tilgang som ${ROLLER[p.tabell].toLowerCase()}`, navn: p.navn })),
    ...sted.map(p => ({ tabell: 'gjeng', felt: 'id', id: p.id, bilde: p.bilde, pa: ettSted, tekst: 'Plassen på Vår gjeng', navn: p.navn }))];
  if (!fjernes.length) { await (fra === 'gjeng' ? hentGjeng : hentFolk)(); return si(`${navn} er allerede fjernet.`); }
  fjernnavn = navn; $('fjerntittel').textContent = `Fjerne ${navn}?`;
  $('fjernvalg').innerHTML = fjernes.map((f, i) => `<label class="kryss"><input type="checkbox" value="${i}"${f.pa ? ' checked' : ''}><span>${esc(f.tekst)}<small>${esc(f.navn)}</small></span></label>`).join('');
  $('fjernvalg').onchange(); $('fjernboks').showModal();
};
$('fjernvalg').onchange = () => { $('fjernja').disabled = !$('fjernvalg').querySelector(':checked'); };
$('fjernnei').onclick = () => $('fjernboks').close();
$('fjernja').onclick = async () => {
  const valgte = [...$('fjernvalg').querySelectorAll(':checked')].map(k => fjernes[k.value]), igjen = [];
  $('fjernja').disabled = true;
  for (const f of valgte) {
    const { data, error } = await db.from(f.tabell).delete().eq(f.felt, f.id).select(f.felt);
    if (error || !data.length) igjen.push(f.tekst.toLowerCase());
    else if (f.tabell === 'gjeng') { await slettBilde(f.bilde); if (endrerId === f.id) medlemskjema(); }
  }
  $('fjernboks').close(); await ($('f-gjeng').hidden ? hentFolk : hentGjeng)(); scrollTo(0, 0);
  if (igjen.length) return si(`Dette ble ikke fjernet for ${fjernnavn}: ${igjen.join(', ')}. Prøv igjen.`, true);
  si(valgte.length === fjernes.length ? `${fjernnavn} er fjernet for alltid.` : `Fjernet for ${fjernnavn}: ${valgte.map(f => f.tekst.toLowerCase()).join(', ')}.`);
};
$('folk').onclick = e => { const b = e.target.closest('[data-fjern]'); if (b) { const { id, navn } = b.closest('li').dataset; apneFjern(navn, 'tilgang', id); } };

/* Turer. Reglene er de samme som i spillet: skipet trenger 60 minutter til Kiel og 50 minutter hjem igjen. */
const SLAG = [['Vanlig tur', 'Passasjerer og mannskap på en helt vanlig tur'], ['Kveldstur', 'En rolig tur på kvelden'], ['Opplæring av mannskap', 'Nye styrmenn og nytt mannskap øver'], ['Arrangement om bord', 'Noe ekstra skjer på skipet']];
const TURFEIL = { ikke_tilgang: 'Du har ikke hoster-rollen lenger.', ikke_din: 'Du kan bare endre dine egne turer.', for_tidlig: 'Turen må gå minst fem minutter fram i tid.', for_sent: 'Turen kan ikke være mer enn tre måneder fram i tid.', opptatt: 'Skipet er på en annen tur da. Velg et annet tidspunkt.', for_mange: 'Det ligger ute for mange turer. Vent til noen er ferdige.', borte: 'Turen er innstilt eller ferdig.', dratt: 'Turen har alt gått og kan ikke endres.', salg_over: 'Billettsalget ville vært over med en gang. La det stoppe nærmere avgang.', ugyldig: 'Noe i skjemaet er feil. Se over det og prøv igjen.' };
const FELT = ['dato', 'kl', 'varighet', 'salgstopp', 'vert', 'forste', 'andre', 'mannskap', 'notat'];
let turer = [], endrer = null;
const turfeil = e => TURFEIL[e.message] || 'Det virket ikke. Sjekk nettet og prøv igjen.';
const stor = s => s[0].toUpperCase() + s.slice(1), dag = d => stor(skrevet(isodag(d), { weekday: 'long' }));
const nestedag = (a, b) => isodag(a) === isodag(b) ? '' : ' neste dag';
const salg = (d, m) => new Date(new Date(d) - m * 6e4);
/* En tur er Oslo, Kiel og Oslo igjen. Basen lagrer når skipet drar fra Kiel, en halvtime før det er tilbake, og det er klart for en ny tur 20 minutter etterpå */
const HJEM = 30, KLAR = 20, tilbake = t => salg(t.retur, -HJEM);
const nar = (d, tur) => `${isodag(d) === isodag(tur) ? '' : dag(d).toLowerCase() + ' '}kl. ${kl(d)}`;
const slaget = () => +(document.querySelector('[name=slag]:checked')?.value || 1);
$('slag').innerHTML = SLAG.map(([n, t], i) => `<label><input type="radio" name="slag" value="${i + 1}"${i ? '' : ' checked'}><span>${n}<small>${t}</small></span></label>`).join('');

const tegnTurer = () => {
  $('turliste').innerHTML = turer.map(t => {
    const naa = new Date(), igang = new Date(t.naar) <= naa, slutt = salg(t.naar, t.salgstopp), apent = t.status === 'apen' && slutt > naa;
    const status = t.status === 'innstilt' ? 'Innstilt' : apent ? 'Billettene selges' : 'Billettsalget er stoppet';
    const felt = [['Type', SLAG[t.slag - 1][0]], ['Host', t.vert], ['Lagt ut av', t.lagt_ut_av + (t.fra_spillet ? ' (i spillet)' : '')], ['Førstestyrmann', t.forste], ['Annenstyrmann', t.andre], ['Salget stopper', nar(slutt, t.naar)]];
    return `<article class="s ${esc(t.status)}" data-id="${esc(t.id)}"><header><h2>${esc(dag(t.naar))}</h2><span class="st ${apent ? 'godkjent' : 'avslatt'}">${status}</span></header>
    <div class="rutetid"><span>${kl(t.naar)}<span>Avgang fra Oslo</span></span><span>${kl(tilbake(t))}<span>Tilbake i Oslo (ca.)${nestedag(t.naar, tilbake(t))}</span></span></div>
    <dl>${felt.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}${t.mannskap ? `<div class="bred"><dt>Resten av mannskapet</dt><dd>${esc(t.mannskap)}</dd></div>` : ''}${t.notat ? `<div class="bred"><dt>Notat</dt><dd>${esc(t.notat)}</dd></div>` : ''}</dl>
    ${t.min && t.status !== 'innstilt' ? `<div class="knapper">${igang ? '' : '<button type="button" data-endre>Endre</button>'}${slutt > naa ? `<button type="button" data-tur="${t.status === 'stengt' ? 'apen' : 'stengt'}">${t.status === 'stengt' ? 'Start billettsalget igjen' : 'Stopp billettsalget nå'}</button>` : ''}<button type="button" class="fare" data-tur="innstilt">Innstill turen</button></div>` : ''}</article>`;
  }).join('') || '<p class="soft" style="padding-block:28px">Det ligger ikke ute noen turer nå. Trykk «Lag ny tur» for å legge ut den første.</p>';
};
const hentTurer = async () => {
  const { data, error } = await db.rpc('hent_turer');
  if (error) return si(error.message === 'ikke_tilgang' ? TURFEIL.ikke_tilgang : 'Klarte ikke å hente turene. Last siden på nytt.', true);
  turer = data; tegnTurer();
};
const visTurer = () => { const u = lesUtkast(); u ? skjema(u.id && { id: u.id }, u) : lukkSkjema(); return hentTurer().then(regn); };

/* Skjemaet */
const lesUtkast = () => { try { return JSON.parse(sessionStorage.tur || 'null'); } catch { return null; } };
const lagre = () => { sessionStorage.tur = JSON.stringify({ id: endrer, slag: slaget(), k: [1, 2, 3].map(i => $('k' + i).checked), ...Object.fromEntries(FELT.map(f => [f, $(f).value])) }); };
const avgang = () => fraOslo($('dato').value, $('kl').value);
const MIN = 6e4, UKER = 12;
/* Dagene i kalenderen er tekster som 2026-12-30, og ukene begynner på mandag */
const pluss = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
const mandag = iso => pluss(iso, -((new Date(iso).getUTCDay() + 6) % 7));
const uker = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 6048e5);
const ukenr = iso => 1 + uker(mandag(pluss(mandag(iso), 3).slice(0, 4) + '-01-04'), mandag(iso));
const LENGST = 360, KORTEST = 90; // minutter fra avgang til skipet er tilbake
const varighet = () => +$('varighet').value, lengde = () => (Math.min(LENGST, Math.max(KORTEST, varighet())) + KLAR) * MIN;
const krasj = (a, l) => turer.find(t => t.id !== endrer && t.status !== 'innstilt' && +new Date(t.naar) < +a + l && +new Date(t.ferdig) > +a);
const settTid = d => { $('dato').value = isodag(d); $('kl').value = kl(d); };
/* Hosten velger klokkeslett for når skipet er tilbake og når salget stopper. De lagres som minutter fra avgangen, så de følger med når avgangen flyttes */
const minutter = (fra, til) => { const [a, b, c, d] = `${fra}:${til}`.split(':').map(Number); return (c * 60 + d - a * 60 - b + 1440) % 1440; };
const settKlokke = id => { const x = `${$(id + '-t').value}:${$(id + '-m').value}`;
  if (id === 'kl') $('kl').value = x; else if (id === 'tilbake') $('varighet').value = minutter($('kl').value, x); else $('salgstopp').value = minutter(x, $('kl').value); };
/* Klokkevelgeren: to lister, time og minutt. Avgangen ligger i et skjult felt som 18:30 */
for (const v of document.querySelectorAll('[data-klokke]')) v.innerHTML = [['t', 24, 1, 'time'], ['m', 60, 5, 'minutt']].map(([d, n, steg, navn]) => `<select id="${v.dataset.klokke}-${d}" data-tid="${v.dataset.klokke}" aria-label="${v.dataset.navn}, ${navn}">${Array.from({ length: n / steg }, (_, i) => `<option>${String(i * steg).padStart(2, '0')}</option>`).join('')}</select>`).join('<b aria-hidden="true">:</b>');
const visKlokker = a => { for (const [id, d] of [['kl', a], ['tilbake', salg(a, -varighet())], ['stoppkl', salg(a, $('salgstopp').value)]]) kl(d).split(':').forEach((x, i) => {
  const s = $(`${id}-${'tm'[i]}`); if (![...s.options].some(o => o.value === x)) s.add(new Option(x)); s.value = x; }); };
const rund = d => new Date(Math.ceil(d / (5 * MIN)) * 5 * MIN); // opp til hele fem minutter
/* Uka og dagene. Dager som er over, kan ikke velges, og en prikk viser at det alt går en tur den dagen */
const tegnUke = () => {
  const idag = isodag(Date.now()), m = mandag($('dato').value), nr = uker(mandag(idag), m);
  $('ukenavn').innerHTML = `${nr === 0 ? 'Denne uka' : nr === 1 ? 'Neste uke' : `Om ${nr} uker`}<small>Uke ${ukenr(m)}, ${skrevet(m)} til ${skrevet(pluss(m, 6))}</small>`;
  $('ukeminus').disabled = nr <= 0; $('ukepluss').disabled = nr >= UKER;
  $('dager').innerHTML = [0, 1, 2, 3, 4, 5, 6].map(i => {
    const iso = pluss(m, i), har = turer.some(t => t.status !== 'innstilt' && isodag(t.naar) === iso);
    return `<button type="button" data-dag="${iso}" aria-pressed="${iso === $('dato').value}" aria-label="${stor(skrevet(iso, { weekday: 'long' }))}${iso === idag ? ', i dag' : ''}${har ? ', har en tur' : ''}"${har ? ' class="har"' : ''}${iso < idag ? ' disabled' : ''}>${iso === idag ? 'I dag' : ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn'][i]}<b>${+iso.slice(8)}</b></button>`;
  }).join('');
};
const byttUke = n => { const idag = isodag(Date.now()), d = pluss($('dato').value, n * 7); $('dato').value = d < idag ? idag : d; lagre(); regn(); };
$('ukeminus').onclick = () => byttUke(-1); $('ukepluss').onclick = () => byttUke(1);
$('dager').onclick = e => { const b = e.target.closest('[data-dag]'); if (!b) return; $('dato').value = b.dataset.dag; lagre(); regn(); $('dager').querySelector('[aria-pressed=true]').focus(); };
$('hurtig').onclick = e => { const m = e.target.dataset.om; if (m) { settTid(rund(new Date(Date.now() + m * MIN))); lagre(); regn(); } };
$('ledig').onclick = () => { settTid(new Date(+$('ledig').dataset.tid)); lagre(); regn(); $('kl-t').focus(); };
const ferr = (id, tekst) => { $('e-' + id).textContent = tekst; for (const x of [id + '-t', id + '-m']) tekst ? $(x).setAttribute('aria-invalid', true) : $(x).removeAttribute('aria-invalid'); };
const regn = () => {
  const a = avgang(); if (!a) return;
  const r = $('regnet'), hjem = salg(a, -varighet()), klar = new Date(+a + lengde()), opptatt = krasj(a, lengde()), forbi = a < Date.now() + 5 * MIN;
  const kort = varighet() < KORTEST || varighet() > 1080, lang = !kort && varighet() > LENGST, st = +$('salgstopp').value, sent = st > 720, over = !sent && !forbi && !endrer && salg(a, st) <= Date.now() + MIN;
  tegnUke(); visKlokker(a); ferr('kl', '');
  ferr('tilbake', kort ? `Skipet rekker ikke tilbake før kl. ${kl(salg(a, -KORTEST))}.` : lang ? `En tur kan vare i seks timer, til kl. ${kl(salg(a, -LENGST))}.` : '');
  ferr('stoppkl', sent ? 'Velg et klokkeslett før turen går, høyst 12 timer før.' : over ? TURFEIL.salg_over : '');
  $('salget').textContent = sent || over ? '' : st ? `Ingen kan bestille etter ${nar(salg(a, st), a)}.` : 'Billettene selges helt til turen går.';
  r.className = opptatt || forbi ? 'feil' : ''; $('ledig').hidden = !(opptatt || forbi); r.hidden = (kort || lang) && !opptatt && !forbi;
  $('regntekst').textContent = forbi ? 'Klokka er passert det tidspunktet.' : opptatt ? `Skipet er opptatt da. Turen kl. ${kl(opptatt.naar)} er ferdig kl. ${kl(opptatt.ferdig)}.` : `Skipet er klart for en ny tur kl. ${kl(klar)}${nestedag(a, klar)}.`;
  if (opptatt || forbi) { // første tidspunkt etter det valgte der skipet er ledig lenge nok
    let f = rund(new Date(Math.max(a, Date.now() + 10 * MIN))), x; while ((x = krasj(f, lengde()))) f = rund(new Date(x.ferdig));
    $('ledig').dataset.tid = +f; $('ledig').textContent = `Bruk første ledige tid: ${isodag(f) === isodag(a) ? '' : dag(f).toLowerCase() + ' '}kl. ${kl(f)}`;
  }
  const samme = turer.filter(t => t.id !== endrer && t.status !== 'innstilt' && [t.naar, t.ferdig].some(x => isodag(x) === $('dato').value));
  $('opptatte').textContent = samme.length ? `Skipet er opptatt denne dagen kl. ${samme.map(t => `${kl(t.naar)} til ${kl(t.ferdig)}`).join(', ')}.` : 'Skipet er ledig hele denne dagen.';
  $('skjerm').innerHTML = `<header>MS NORDIC STAR</header><div><h3>Velg avgang</h3><article><time>${kl(a)}</time><b>Oslo – Kiel</b><p>Tilbake i Oslo ca. ${kl(hjem)}</p><p>${esc(SLAG[slaget() - 1][0])}</p><p>Vert: ${esc($('vert').value.trim() || 'Roblox-navn')}</p><p>Billettsalg til ${esc(nar(salg(a, st), a))}</p><p class="ok">INNSJEKKING ÅPEN</p></article></div>`;
  return opptatt || forbi ? 'kl' : kort || lang ? 'tilbake' : sent || over ? 'stoppkl' : '';
};
const lukkSkjema = () => { endrer = null; delete sessionStorage.tur; $('turskjema').hidden = true; $('turoversikt').hidden = false; $('tittel').textContent = 'Turer'; };
const skjema = (t, v) => {
  endrer = t?.id || null; $('turform').reset();
  for (const f of FELT) $(f).value = v[f] ?? { varighet: KORTEST, salgstopp: 10 }[f] ?? '';
  if (!($('dato').value >= isodag(new Date()))) $('dato').value = isodag(new Date());
  document.querySelector(`[name=slag][value="${v.slag || 1}"]`).checked = true;
  (v.k || []).forEach((x, i) => { $('k' + (i + 1)).checked = x; });
  document.querySelectorAll('#turform .ferr').forEach(x => { x.textContent = ''; }); document.querySelectorAll('#turform [aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
  $('leggut').textContent = endrer ? 'Lagre endringene' : 'Legg ut turen'; $('tittel').textContent = endrer ? 'Endre tur' : 'Ny tur';
  $('turoversikt').hidden = true; $('turskjema').hidden = false; regn();
};
$('nytur').onclick = () => { si(''); const d = rund(new Date(Date.now() + 30 * MIN)); skjema(null, { dato: isodag(d), kl: kl(d), vert: localStorage.vert || '' }); scrollTo(0, 0); };
$('avbryt').onclick = () => { lukkSkjema(); scrollTo(0, 0); };
$('turform').oninput = e => { const f = e.target, t = f.dataset.tid; if (t) settKlokke(t); const x = $('e-' + f.id); if (x) { x.textContent = ''; f.removeAttribute('aria-invalid'); } if (f.type === 'checkbox') $('e-kryss').textContent = ''; lagre(); regn(); };

const NAVN = /^[A-Za-z0-9_]{3,20}$/;
const sjekkTur = () => {
  const feil = [], f = (id, tekst) => { feil.push(id); $('e-' + id).textContent = tekst; for (const x of $(id + '-t') ? [id + '-t', id + '-m'] : [id]) $(x).setAttribute('aria-invalid', true); };
  const r = regn(); if (r === 'kl') f('kl', 'Velg et ledig tidspunkt.'); else if (r) feil.push(r);
  for (const id of ['vert', 'forste', 'andre']) if (!NAVN.test($(id).value.trim())) f(id, $(id).value.trim() ? 'Roblox-navn har 3 til 20 bokstaver, tall eller _.' : 'Skriv Roblox-navnet.');
  if (!feil.includes('andre') && $('forste').value.trim().toLowerCase() === $('andre').value.trim().toLowerCase()) f('andre', 'Det må være to forskjellige styrmenn.');
  if (![1, 2, 3].every(i => $('k' + i).checked)) { feil.push('k' + [1, 2, 3].find(i => !$('k' + i).checked)); $('e-kryss').textContent = 'Kryss av på alle tre før du legger ut turen.'; }
  if (feil.length) ($(feil[0] + '-t') || $(feil[0])).focus();
  return !feil.length;
};
$('turform').onsubmit = async e => {
  e.preventDefault(); $('e-send').textContent = '';
  if (!sjekkTur()) return;
  const b = $('leggut'), v = id => $(id).value.trim(), ny = !endrer, a = avgang();
  b.disabled = true;
  const { error } = await db.rpc('lagre_tur', { p_id: endrer, p_naar: a.toISOString(), p_opphold: varighet() - HJEM, p_slag: slaget(), p_vert: v('vert'), p_forste: v('forste'), p_andre: v('andre'), p_mannskap: v('mannskap'), p_notat: v('notat'), p_salgstopp: +v('salgstopp') });
  b.disabled = false;
  if (error) { $('e-send').textContent = turfeil(error); return hentTurer().then(regn); }
  localStorage.vert = v('vert'); lukkSkjema(); await hentTurer(); scrollTo(0, 0);
  si(ny ? `Turen ${dag(a).toLowerCase()} kl. ${kl(a)} er lagt ut.` : 'Endringene er lagret.');
};
$('turliste').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  const t = turer.find(x => x.id === b.closest('article').dataset.id);
  if ('endre' in b.dataset) { si(''); const d = new Date(t.naar); skjema(t, { ...t, dato: isodag(d), kl: kl(d), varighet: (tilbake(t) - d) / MIN, k: [true, true, true] }); return scrollTo(0, 0); }
  const status = b.dataset.tur;
  if (status === 'innstilt' && !sikker(b, 'Sikker? Trykk igjen')) return;
  b.disabled = true;
  const { error } = await db.rpc('sett_turstatus', { p_id: t.id, p_status: status });
  if (error) { b.disabled = false; return si(turfeil(error), true); }
  si({ apen: 'Billettene selges igjen.', stengt: 'Billettsalget er stoppet. Ingen nye kan bestille turen.', innstilt: `Turen kl. ${kl(t.naar)} er innstilt.` }[status]); await hentTurer();
};

if (new URLSearchParams(location.search).has('error')) { si('Innloggingen ble avbrutt. Prøv igjen.', true); history.replaceState(null, '', location.pathname); }
start().catch(() => { vis('inn'); si('Noe gikk galt. Last siden på nytt.', true); });
}
