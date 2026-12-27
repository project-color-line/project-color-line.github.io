{
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const db = supabase.createClient(DATABASE.url, DATABASE.nokkel, { auth: { flowType: 'pkce' } });
const STATUS = { ny: 'Ny', godkjent: 'Godkjent', avslatt: 'Avslått' };
const FILTRE = [['ny', 'Nye'], ['godkjent', 'Godkjent'], ['avslatt', 'Avslått'], ['alle', 'Alle']];
let soknader = [], filter = 'ny', eier = false;

const vis = n => { for (const s of ['laster', 'inn', 'nei', 'app']) $(s).hidden = s !== n; };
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

const hentFolk = async () => {
  const { data, error } = await db.from('tilgang').select('discord_id,navn,rolle').order('lagt_til');
  if (error) return si('Klarte ikke å hente lista over tilgang. Last siden på nytt.', true);
  $('folk').innerHTML = data.map(p => `<li><div><b>${esc(p.navn)}</b><span class="soft">${p.rolle === 'eier' ? 'Eier' : 'Moderator'}, ID ${esc(p.discord_id)}</span></div>${p.rolle === 'eier' ? '' : `<button type="button" class="fare" data-fjern="${esc(p.discord_id)}">Fjern tilgang</button>`}</li>`).join('');
};

const start = async () => {
  const { data: { session } } = await db.auth.getSession();
  $('ut').hidden = !session;
  if (!session) return vis('inn');
  const { data, error } = await db.rpc('min_tilgang');
  if (error) { vis('nei'); $('minid').textContent = 'Ukjent'; return si('Klarte ikke å sjekke tilgangen din. Prøv igjen.', true); }
  if (!data.rolle) { $('minid').textContent = data.discord_id || 'Ukjent'; return vis('nei'); }
  eier = data.rolle === 'eier';
  $('hvem').textContent = `Logget inn som ${data.navn}`;
  $('faner').hidden = !eier;
  vis('app');
  await Promise.all([hentSoknader(), eier && hentFolk()]);
};

$('logginn').onclick = async () => {
  si('');
  const { error } = await db.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: location.origin + location.pathname } });
  if (error) si('Innloggingen virket ikke. Prøv igjen.', true);
};
$('ut').onclick = async () => { await db.auth.signOut({ scope: 'local' }); location.replace(location.pathname); };
$('igjen').onclick = () => { si(''); start(); };

$('faner').onclick = e => {
  const f = e.target.dataset.fane; if (!f) return;
  for (const b of $('faner').children) b.setAttribute('aria-selected', b.dataset.fane === f);
  $('f-soknader').hidden = f !== 'soknader'; $('f-tilgang').hidden = f !== 'tilgang';
  $('tittel').textContent = f === 'tilgang' ? 'Tilgang' : 'Søknader'; si('');
};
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

$('folk').onclick = async e => {
  const b = e.target.closest('[data-fjern]'); if (!b || !sikker(b, 'Fjerne tilgangen?')) return;
  b.disabled = true;
  const { data, error } = await db.from('tilgang').delete().eq('discord_id', b.dataset.fjern).select('navn');
  if (error || !data.length) { b.disabled = false; return si('Tilgangen ble ikke fjernet. Prøv igjen.', true); }
  si(`${data[0].navn} har ikke lenger tilgang.`); hentFolk();
};
$('leggtil').onsubmit = async e => {
  e.preventDefault();
  const navn = $('mnavn').value.trim(), id = $('mid').value.trim();
  if (!navn) { si('Skriv et navn.', true); return $('mnavn').focus(); }
  if (!/^\d{17,20}$/.test(id)) { si('Discord-ID-en skal være et tall med 17 til 20 sifre.', true); return $('mid').focus(); }
  const { error } = await db.from('tilgang').insert({ discord_id: id, navn });
  if (error) return si(error.code === '23505' ? 'Denne personen har tilgang fra før.' : 'Tilgangen ble ikke lagret. Prøv igjen.', true);
  e.target.reset(); si(`${navn} har fått tilgang og kan logge inn nå.`); hentFolk();
};

if (new URLSearchParams(location.search).has('error')) { si('Innloggingen ble avbrutt. Prøv igjen.', true); history.replaceState(null, '', location.pathname); }
start().catch(() => { vis('inn'); si('Noe gikk galt. Last siden på nytt.', true); });
}
