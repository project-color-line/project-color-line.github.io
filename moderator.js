{
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const db = supabase.createClient(DATABASE.url, DATABASE.nokkel, { auth: { flowType: 'pkce' } });
const STATUS = { ny: 'Ny', godkjent: 'Godkjent', avslatt: 'Avslått' };
const FILTRE = [['ny', 'Nye'], ['godkjent', 'Godkjent'], ['avslatt', 'Avslått'], ['alle', 'Alle']];
let soknader = [], filter = 'ny', eier = false, meg = {};

const vis = n => { for (const s of ['laster', 'inn', 'sperre', 'app']) $(s).hidden = s !== n; };
const si = (tekst, feil) => { $('beskjed').textContent = tekst; $('beskjed').hidden = !tekst; $('beskjed').className = feil ? 'feil' : ''; };
const dato = d => new Date(d).toLocaleString('no', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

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
    : `<div class="roller">${Object.entries(ROLLER).map(([t, n]) => `<label class="kryss"><input type="checkbox" data-rolle="${t}"${p[t] ? ' checked' : ''}>${n}</label>`).join('')}</div>`}</li>`).join('');
};

/* Sidene. Den som ikke har rollen til en side, får bare sperra. Databasen sjekker rollen en gang til. */
const FANER = { soknader: ['Søknader', () => !!meg.rolle, 'Søknadene er bare for moderatorer.'], turer: ['Turer', () => meg.hoster === true, 'Turer er bare for hostere.'], tilgang: ['Tilgang', () => eier, 'Denne siden er bare for eieren.'] };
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
  ({ soknader: hentSoknader, turer: visTurer, tilgang: hentFolk })[f]();
};

const start = async () => {
  const { data: { session } } = await db.auth.getSession();
  $('ut').hidden = !session;
  if (!session) return vis('inn');
  const { data, error } = await db.rpc('min_tilgang');
  if (error) { vis('inn'); return si('Klarte ikke å sjekke tilgangen din. Last siden på nytt.', true); }
  meg = data; eier = data.rolle === 'eier'; $('tilgangfane').hidden = !eier;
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

/* Turer. Reglene er de samme som i spillet: skipet trenger 60 minutter til Kiel og 50 minutter hjem igjen. */
const SLAG = [['Vanlig tur', 'Passasjerer og mannskap på en helt vanlig tur'], ['Kveldstur', 'En rolig tur på kvelden'], ['Opplæring av mannskap', 'Nye styrmenn og nytt mannskap øver'], ['Arrangement om bord', 'Noe ekstra skjer på skipet']];
const TURFEIL = { ikke_tilgang: 'Du har ikke hoster-rollen lenger.', ikke_din: 'Du kan bare endre dine egne turer.', for_tidlig: 'Turen må gå minst fem minutter fram i tid.', for_sent: 'Turen kan ikke være mer enn tre måneder fram i tid.', opptatt: 'Skipet er på en annen tur da. Velg et annet tidspunkt.', for_mange: 'Det ligger ute for mange turer. Vent til noen er ferdige.', borte: 'Turen er innstilt eller ferdig.', dratt: 'Turen har alt gått og kan ikke endres.', salg_over: 'Billettsalget ville vært over med en gang. La det stoppe nærmere avgang.', ugyldig: 'Noe i skjemaet er feil. Se over det og prøv igjen.' };
const FELT = ['dato', 'kl', 'opphold', 'stopp', 'stoppkl', 'vert', 'forste', 'andre', 'mannskap', 'notat'];
let turer = [], endrer = null;
const turfeil = e => TURFEIL[e.message] || 'Det virket ikke. Sjekk nettet og prøv igjen.';
const kl = d => new Date(d).toLocaleTimeString('no', { hour: '2-digit', minute: '2-digit' });
const dag = d => { const s = new Date(d).toLocaleDateString('no', { weekday: 'long', day: 'numeric', month: 'long' }); return s[0].toUpperCase() + s.slice(1); };
const nestedag = (a, b) => new Date(a).toDateString() === new Date(b).toDateString() ? '' : ' neste dag';
const salg = (d, m) => new Date(new Date(d) - m * 6e4);
const nar = (d, tur) => `${new Date(d).toDateString() === new Date(tur).toDateString() ? '' : dag(d).toLowerCase() + ' '}kl. ${kl(d)}`;
const slaget = () => +(document.querySelector('[name=slag]:checked')?.value || 1);
$('slag').innerHTML = SLAG.map(([n, t], i) => `<label><input type="radio" name="slag" value="${i + 1}"${i ? '' : ' checked'}><span>${n}<small>${t}</small></span></label>`).join('');

const tegnTurer = () => {
  $('turliste').innerHTML = turer.map(t => {
    const naa = new Date(), igang = new Date(t.naar) <= naa, slutt = salg(t.naar, t.salgstopp), slutt2 = salg(t.retur, t.salgstopp), apent = t.status === 'apen' && slutt2 > naa;
    const status = t.status === 'innstilt' ? 'Innstilt' : !apent ? 'Billettsalget er stoppet' : slutt > naa ? 'Billettene selges' : 'Bare returen selges';
    const felt = [['Type', SLAG[t.slag - 1][0]], ['Host', t.vert], ['Lagt ut av', t.lagt_ut_av], ['Førstestyrmann', t.forste], ['Annenstyrmann', t.andre], ['Salget stopper', `${nar(slutt, t.naar)}, returen ${nar(slutt2, t.naar)}`]];
    return `<article class="s ${esc(t.status)}" data-id="${esc(t.id)}"><header><h2>${esc(dag(t.naar))}</h2><span class="st ${apent ? 'godkjent' : 'avslatt'}">${status}</span></header>
    <div class="rutetid"><span>${kl(t.naar)}<span>Oslo til Kiel</span></span><span>${kl(t.retur)}<span>Kiel til Oslo${nestedag(t.naar, t.retur)}</span></span></div>
    <dl>${felt.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}${t.mannskap ? `<div class="bred"><dt>Resten av mannskapet</dt><dd>${esc(t.mannskap)}</dd></div>` : ''}${t.notat ? `<div class="bred"><dt>Notat</dt><dd>${esc(t.notat)}</dd></div>` : ''}</dl>
    ${t.min && t.status !== 'innstilt' ? `<div class="knapper">${igang ? '' : '<button type="button" data-endre>Endre</button>'}${slutt2 > naa ? `<button type="button" data-tur="${t.status === 'stengt' ? 'apen' : 'stengt'}">${t.status === 'stengt' ? 'Start billettsalget igjen' : 'Stopp billettsalget nå'}</button>` : ''}<button type="button" class="fare" data-tur="innstilt">Innstill turen</button></div>` : ''}</article>`;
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
const avgang = () => { const d = new Date(`${$('dato').value}T${$('kl').value}`); return isNaN(d) ? null : d; };
const isodag = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const MIN = 6e4, UKER = 12;
const pluss = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const mandag = d => pluss(d, -((d.getDay() + 6) % 7));
const ukenr = d => { const to = pluss(mandag(d), 3), forste = mandag(new Date(to.getFullYear(), 0, 4)); return 1 + Math.round((mandag(d) - forste) / 6048e5); };
const lengde = () => ($('opphold').value * 1 + 50) * MIN;
const krasj = (a, l) => turer.find(t => t.id !== endrer && t.status !== 'innstilt' && +new Date(t.naar) < +a + l && +new Date(t.ferdig) > +a);
const settTid = d => { $('dato').value = isodag(d); $('kl').value = d.toTimeString().slice(0, 5); };
/* Minutter før avgang salget stopper. Et eget klokkeslett er alltid det siste før avgang, så 23:00 for en tur kl. 01:00 er kvelden før */
const stopp = a => {
  if ($('stopp').value !== 'eget') return +$('stopp').value;
  const [t, m] = $('stoppkl').value.split(':').map(Number); if (!a || m === undefined) return null;
  return (a.getHours() * 60 + a.getMinutes() - t * 60 - m + 1440) % 1440;
};
const rund = d => new Date(Math.ceil(d / (5 * MIN)) * 5 * MIN); // opp til hele fem minutter
/* Uka og dagene. Dager som er over, kan ikke velges, og en prikk viser at det alt går en tur den dagen */
const tegnUke = () => {
  const naa = new Date(), valgt = new Date($('dato').value + 'T00:00'), m = mandag(valgt), nr = Math.round((m - mandag(naa)) / 6048e5);
  $('ukenavn').innerHTML = `${nr === 0 ? 'Denne uka' : nr === 1 ? 'Neste uke' : `Om ${nr} uker`}<small>Uke ${ukenr(m)}, ${m.toLocaleDateString('no', { day: 'numeric', month: 'long' })} til ${pluss(m, 6).toLocaleDateString('no', { day: 'numeric', month: 'long' })}</small>`;
  $('ukeminus').disabled = nr <= 0; $('ukepluss').disabled = nr >= UKER;
  $('dager').innerHTML = [0, 1, 2, 3, 4, 5, 6].map(i => {
    const d = pluss(m, i), iso = isodag(d), har = turer.some(t => t.status !== 'innstilt' && new Date(t.naar).toDateString() === d.toDateString()), idag = d.toDateString() === naa.toDateString();
    return `<button type="button" data-dag="${iso}" aria-pressed="${iso === $('dato').value}" aria-label="${esc(dag(d))}${idag ? ', i dag' : ''}${har ? ', har en tur' : ''}"${har ? ' class="har"' : ''}${d < pluss(naa, 0) ? ' disabled' : ''}>${idag ? 'I dag' : ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn'][i]}<b>${d.getDate()}</b></button>`;
  }).join('');
};
const byttUke = n => { const naa = pluss(new Date(), 0), d = pluss(new Date($('dato').value + 'T00:00'), n * 7); $('dato').value = isodag(d < naa ? naa : d); lagre(); regn(); };
$('ukeminus').onclick = () => byttUke(-1); $('ukepluss').onclick = () => byttUke(1);
$('dager').onclick = e => { const b = e.target.closest('[data-dag]'); if (!b) return; $('dato').value = b.dataset.dag; lagre(); regn(); $('dager').querySelector('[aria-pressed=true]').focus(); };
$('hurtig').onclick = e => { const m = e.target.dataset.om; if (m) { settTid(rund(new Date(Date.now() + m * MIN))); lagre(); regn(); } };
$('ledig').onclick = () => { settTid(new Date(+$('ledig').dataset.tid)); lagre(); regn(); $('kl').focus(); };
const regn = () => {
  if (!$('dato').value) return;
  const a = avgang(), r = $('regnet'), hjem = a && new Date(+a + $('opphold').value * MIN), klar = a && new Date(+a + lengde()), opptatt = a && krasj(a, lengde()), forbi = a && a < Date.now() + 5 * MIN;
  tegnUke(); $('e-kl').textContent = ''; $('kl').removeAttribute('aria-invalid');
  r.className = opptatt || forbi ? 'feil' : ''; r.hidden = !a; $('ledig').hidden = !(opptatt || forbi);
  if (a) $('regntekst').textContent = forbi ? 'Klokka er passert det tidspunktet.' : opptatt ? `Skipet er opptatt da. Turen kl. ${kl(opptatt.naar)} er ferdig kl. ${kl(opptatt.ferdig)}.` : `Returen fra Kiel går kl. ${kl(hjem)}${nestedag(a, hjem)}. Skipet er klart i Oslo igjen kl. ${kl(klar)}.`;
  if (opptatt || forbi) { // første tidspunkt etter det valgte der skipet er ledig lenge nok
    let f = rund(new Date(Math.max(a, Date.now() + 10 * MIN))), x; while ((x = krasj(f, lengde()))) f = rund(new Date(x.ferdig));
    $('ledig').dataset.tid = +f; $('ledig').textContent = `Bruk første ledige tid: ${f.toDateString() === a.toDateString() ? '' : dag(f).toLowerCase() + ' '}kl. ${kl(f)}`;
  }
  const st = stopp(a), over = a && st !== null && !forbi && !endrer && salg(a, st) <= Date.now() + MIN;
  $('egetstopp').hidden = $('stopp').value !== 'eget'; $('salget').hidden = !a || st === null; $('salget').className = over ? 'ferr' : 'soft';
  if (a && st !== null) $('salget').textContent = over ? TURFEIL.salg_over : `Ingen kan bestille fra Oslo etter ${nar(salg(a, st), a)}, eller returen etter ${nar(salg(hjem, st), a)}.`;
  const samme = turer.filter(t => t.id !== endrer && t.status !== 'innstilt' && [t.naar, t.ferdig].some(x => isodag(new Date(x)) === $('dato').value));
  $('opptatte').textContent = samme.length ? `Skipet er opptatt denne dagen kl. ${samme.map(t => `${kl(t.naar)} til ${kl(t.ferdig)}`).join(', ')}.` : 'Skipet er ledig hele denne dagen.';
  $('skjerm').innerHTML = `<header>M/S COLOR LANE</header><div><h3>Velg avgang</h3><article><time>${a ? kl(a) : '--:--'}</time><b>Oslo – Kiel</b><p>${esc(SLAG[slaget() - 1][0])}</p><p>Vert: ${esc($('vert').value.trim() || 'Roblox-navn')}</p>${a && st !== null ? `<p>Billetter selges til ${esc(nar(salg(a, st), a))}</p>` : ''}<p class="ok">INNSJEKKING ÅPEN</p></article></div>`;
  return opptatt || forbi ? 'tid' : over ? 'salg' : '';
};
const stoppfelt = t => [...$('stopp').options].some(o => o.value === String(t.salgstopp)) ? { stopp: t.salgstopp } : { stopp: 'eget', stoppkl: salg(t.naar, t.salgstopp).toTimeString().slice(0, 5) };
const lukkSkjema = () => { endrer = null; delete sessionStorage.tur; $('turskjema').hidden = true; $('turoversikt').hidden = false; $('tittel').textContent = 'Turer'; };
const skjema = (t, v) => {
  endrer = t?.id || null; $('turform').reset();
  for (const f of FELT) if (v[f] !== undefined) $(f).value = v[f];
  if (!($('dato').value >= isodag(new Date()))) $('dato').value = isodag(new Date());
  document.querySelector(`[name=slag][value="${v.slag || 1}"]`).checked = true;
  (v.k || []).forEach((x, i) => { $('k' + (i + 1)).checked = x; });
  document.querySelectorAll('#turform .ferr').forEach(x => { x.textContent = ''; }); document.querySelectorAll('#turform [aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
  $('leggut').textContent = endrer ? 'Lagre endringene' : 'Legg ut turen'; $('tittel').textContent = endrer ? 'Endre tur' : 'Ny tur';
  $('turoversikt').hidden = true; $('turskjema').hidden = false; regn();
};
$('nytur').onclick = () => { si(''); const d = rund(new Date(Date.now() + 30 * MIN)); skjema(null, { dato: isodag(d), kl: d.toTimeString().slice(0, 5), vert: localStorage.vert || '' }); scrollTo(0, 0); };
$('avbryt').onclick = () => { lukkSkjema(); scrollTo(0, 0); };
$('stopp').onchange = () => { const d = avgang(); if ($('stopp').value === 'eget' && d && !$('stoppkl').value) { $('stoppkl').value = salg(d, 10).toTimeString().slice(0, 5); lagre(); regn(); } };
$('turform').oninput = e => { const f = e.target, x = $('e-' + f.id); if (x) { x.textContent = ''; f.removeAttribute('aria-invalid'); } if (f.type === 'checkbox') $('e-kryss').textContent = ''; lagre(); regn(); };

const NAVN = /^[A-Za-z0-9_]{3,20}$/;
const sjekkTur = () => {
  const feil = [], f = (id, tekst) => { feil.push(id); $('e-' + id).textContent = tekst; $(id).setAttribute('aria-invalid', true); }, a = avgang();
  if (!a) f('kl', 'Velg et klokkeslett.'); else { const r = regn(); if (r === 'tid') f('kl', 'Velg et ledig tidspunkt.'); if (r === 'salg') feil.push('stopp'); }
  if ($('stopp').value === 'eget' && !$('stoppkl').value) f('stoppkl', 'Velg et klokkeslett.');
  for (const id of ['vert', 'forste', 'andre']) if (!NAVN.test($(id).value.trim())) f(id, $(id).value.trim() ? 'Roblox-navn har 3 til 20 bokstaver, tall eller _.' : 'Skriv Roblox-navnet.');
  if (!feil.includes('andre') && $('forste').value.trim().toLowerCase() === $('andre').value.trim().toLowerCase()) f('andre', 'Det må være to forskjellige styrmenn.');
  if (![1, 2, 3].every(i => $('k' + i).checked)) { feil.push('k' + [1, 2, 3].find(i => !$('k' + i).checked)); $('e-kryss').textContent = 'Kryss av på alle tre før du legger ut turen.'; }
  if (feil.length) $(feil[0]).focus();
  return !feil.length;
};
$('turform').onsubmit = async e => {
  e.preventDefault(); $('e-send').textContent = '';
  if (!sjekkTur()) return;
  const b = $('leggut'), v = id => $(id).value.trim(), ny = !endrer, a = avgang();
  b.disabled = true;
  const { error } = await db.rpc('lagre_tur', { p_id: endrer, p_naar: a.toISOString(), p_opphold: +v('opphold'), p_slag: slaget(), p_vert: v('vert'), p_forste: v('forste'), p_andre: v('andre'), p_mannskap: v('mannskap'), p_notat: v('notat'), p_salgstopp: stopp(a) });
  b.disabled = false;
  if (error) { $('e-send').textContent = turfeil(error); return hentTurer().then(regn); }
  localStorage.vert = v('vert'); lukkSkjema(); await hentTurer(); scrollTo(0, 0);
  si(ny ? `Turen ${dag(a).toLowerCase()} kl. ${kl(a)} er lagt ut.` : 'Endringene er lagret.');
};
$('turliste').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  const t = turer.find(x => x.id === b.closest('article').dataset.id);
  if ('endre' in b.dataset) { si(''); const d = new Date(t.naar); skjema(t, { ...t, dato: isodag(d), kl: d.toTimeString().slice(0, 5), opphold: (new Date(t.retur) - d) / MIN, ...stoppfelt(t), k: [true, true, true] }); return scrollTo(0, 0); }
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
