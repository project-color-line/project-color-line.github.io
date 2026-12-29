// Roller, moduser og gyldige oppsett. Ingen DOM her.

export const ROLES = {
  sivil:    { name: 'Sivil',        plural: 'sivile',          team: 'sivil' },
  imposter: { name: 'Imposter',     plural: 'Impostere',       team: 'bedrager' },
  mrwhite:  { name: 'Mr. White',    plural: 'Mr. White',       team: 'bedrager' },
  agent:    { name: 'Dobbeltagent', plural: 'Dobbeltagenter',  team: 'bedrager' },
  muldvarp: { name: 'Muldvarp',     plural: 'Muldvarper',      team: 'bedrager' },
  livvakt:  { name: 'Livvakt',      plural: 'Livvakter',       team: 'bedrager' },
  narr:     { name: 'Narr',         plural: 'Narrer',          team: 'alene' },
  jeger:    { name: 'Dusørjeger',   plural: 'Dusørjegere',     team: 'alene' },
};
export const SPECIAL = ['imposter', 'mrwhite', 'agent', 'muldvarp', 'livvakt', 'narr', 'jeger'];
export const isBad = role => ROLES[role]?.team === 'bedrager';
const hasAlt = c => (c.imposter ?? 0) + (c.agent ?? 0) + (c.muldvarp ?? 0) > 0;
export const needsPair = c => hasAlt(c);

const few = n => n >= 17 ? 4 : n >= 12 ? 3 : n >= 7 ? 2 : 1;

// blind: true/false er låst, 'valg' kan endres (standard i blindDefault).
export const MODES = [
  { id: 'klassisk', name: 'Klassisk', tab: 'vanlig', min: 3, line: 'Imposteren vet at hen har et annet ord.',
    how: 'De sivile får samme ord. Imposteren får et ord som ligner, og vet det selv.',
    auto: n => ({ imposter: few(n) }), edit: ['imposter'], blind: false },
  { id: 'mrwhite', name: 'Mr. White', tab: 'vanlig', min: 3, line: 'Én spiller har ikke noe ord. Perfekt for tre eller fire.',
    how: 'Mr. White får et kort uten ord og må bløffe. Blir hen stemt ut, får hen én sjanse til å gjette ordet.',
    auto: n => ({ mrwhite: few(n) }), edit: ['mrwhite'], blind: false },
  { id: 'blandet', name: 'Blandet', tab: 'vanlig', min: 3, line: 'Imposter og Mr. White i samme parti.',
    how: 'Imposteren får et ord som ligner. Mr. White har ikke noe ord.',
    auto: n => n < 5 ? { mrwhite: 1 } : { imposter: few(n), mrwhite: n >= 14 ? 2 : 1 }, edit: ['imposter', 'mrwhite'], blind: 'valg', blindDefault: false },
  { id: 'blind', name: 'Blind Imposter', tab: 'vanlig', min: 3, line: 'Ingen vet om ordet sitt er det vanlige.',
    how: 'Sivile og Impostere får like kort. Imposteren må selv finne ut at ordet er et annet.',
    auto: n => ({ imposter: few(n) }), edit: ['imposter'], blind: true },
  { id: 'egen', name: 'Egendefinert', tab: 'vanlig', min: 3, line: 'Bestem alle rollene selv.',
    how: 'Sett antall av hver rolle. Spillet sier fra hvis noe ikke går opp.',
    auto: n => n < 5 ? { mrwhite: 1 } : { imposter: 1, mrwhite: 1 }, edit: SPECIAL, blind: 'valg', blindDefault: false },

  { id: 'kaos', name: 'Kaos', tab: 'spesial', min: 3, line: 'Ingen vet hvor mange bedragere som er med.',
    how: 'Rollene trekkes tilfeldig før utdeling. Antallet er hemmelig til resultatet.',
    auto: null, edit: [], blind: 'valg', blindDefault: false },
  { id: 'agent', name: 'Dobbeltagent', tab: 'spesial', min: 5, line: 'Agenten ser begge ordene og hjelper bedragerne.',
    how: 'Dobbeltagenten ser ordet til de sivile og ordet til Imposteren, men ingen navn. Agenten vinner sammen med bedragerne.',
    auto: n => ({ imposter: few(n), agent: 1 }), edit: ['imposter', 'agent', 'mrwhite'], blind: 'valg', blindDefault: false },
  { id: 'muldvarp', name: 'Muldvarpen', tab: 'spesial', min: 5, line: 'To bedragere, men bare den ene vet det.',
    how: 'Imposteren kjenner rollen sin. Muldvarpen har samme ord som Imposteren, men tror at hen er sivil.',
    auto: n => ({ imposter: n >= 9 ? 2 : 1, muldvarp: 1 }), edit: ['imposter', 'muldvarp'], blind: false },
  { id: 'narr', name: 'Narren', tab: 'spesial', min: 4, line: 'Narren vil bli stemt ut.',
    how: 'Narren har samme ord som de sivile, men vinner alene hvis gruppen stemmer hen ut.',
    auto: n => ({ imposter: n >= 6 ? 2 : 1, narr: 1 }), edit: ['imposter', 'narr'], blind: 'valg', blindDefault: false },
  { id: 'livvakt', name: 'Livvakten', tab: 'spesial', min: 5, line: 'Livvakten passer på en Imposter.',
    how: 'Livvakten har ordet til de sivile og vet hvem Imposteren er. Ryker Imposteren, taper Livvakten også.',
    auto: n => ({ imposter: n >= 9 ? 2 : 1, livvakt: 1 }), edit: ['imposter', 'livvakt'], blind: 'valg', blindDefault: false },
  { id: 'dusor', name: 'Dusørjakt', tab: 'spesial', min: 4, line: 'Dusørjegeren er ute etter én bestemt spiller.',
    how: 'Jegeren har ordet til de sivile og et hemmelig mål. Jegeren vinner i tillegg til laget som vinner, hvis målet stemmes ut mens hen selv er med.',
    auto: n => ({ imposter: n >= 6 ? 2 : 1, jeger: 1 }), edit: ['imposter', 'jeger'], blind: 'valg', blindDefault: false },
  { id: 'duell', name: 'Duellen', tab: 'spesial', min: 6, line: 'Dusørjegeren mot Livvakten.',
    how: 'Begge vet hvem Imposteren er. Jegeren vil ha hen ut. Livvakten vil redde hen.',
    auto: n => ({ imposter: 1, livvakt: 1, jeger: 1 }), edit: [], blind: 'valg', blindDefault: false },
  { id: 'tull', name: 'Alle er Mr. White', tab: 'spesial', min: 3, line: 'Dere vet at ingen har ord, og bløffer likevel.',
    how: 'Alle får beskjed om at de er Mr. White. Etter én hintrunde og én avstemning kommer sannheten. Ingen poeng.',
    auto: n => ({ mrwhite: n }), edit: [], blind: false, joke: true },
];
export const modeById = id => MODES.find(m => m.id === id) ?? MODES[2];

export const DEFAULT_RULES = {
  mode: 'blandet', counts: null, lightning: false, blind: null,
  order: 'bord', category: 'hemmelig', whiteTip: false,
  hintTime: 0, discussTime: 60, voteTime: 0,
  simple: false, revealRoles: true, whiteCanStart: true, namedVotes: false, hintLog: false,
  joke: false, chaosSpecial: false, series: 0,
  packs: 'alle', levels: ['normal'],
};
export const isBlind = rules => {
  const m = modeById(rules.mode);
  return m.blind === 'valg' ? (rules.blind ?? m.blindDefault) : m.blind;
};
export const hintSeconds = rules => rules.lightning ? 5 : rules.hintTime;

// Null betyr at antallet er hemmelig (Kaos).
export function resolveCounts(rules, n) {
  const m = modeById(rules.mode);
  if (!m.auto) return null;
  if (rules.counts && m.edit.length) return Object.fromEntries(m.edit.map(r => [r, rules.counts[r] ?? 0]));
  return { ...Object.fromEntries(m.edit.map(r => [r, 0])), ...m.auto(n) };
}
const sum = c => SPECIAL.reduce((t, r) => t + (c[r] ?? 0), 0);
export const badCount = c => SPECIAL.filter(isBad).reduce((t, r) => t + (c[r] ?? 0), 0);
export const civCount = (c, n) => n - sum(c);

const NUM = ['ingen', 'én', 'to', 'tre', 'fire', 'fem', 'seks', 'sju', 'åtte', 'ni', 'ti'];
export const num = n => NUM[n] ?? String(n);
const more = k => `${num(k)} spiller${k === 1 ? '' : 'e'}`;

// Gir null når oppsettet kan startes, ellers en forklaring som sier hva som må endres.
export function setupProblem(rules, n) {
  const m = modeById(rules.mode);
  if (n < 3) return `Dere må være minst tre. Legg til ${more(3 - n)}.`;
  if (n > 20) return `Dere kan være høyst 20. Fjern ${more(n - 20)}.`;
  if (n < m.min) return `${m.name} krever minst ${num(m.min)} spillere. Legg til ${more(m.min - n)} eller velg en annen modus.`;
  if (m.joke || !m.auto) return null;
  return countsProblem(resolveCounts(rules, n), n, m);
}
export function countsProblem(c, n, m = {}) {
  const bad = badCount(c), civ = civCount(c, n);
  if (m.id === 'klassisk' || m.id === 'blind') { if (!c.imposter) return 'Velg minst én Imposter.'; }
  if (m.id === 'mrwhite' && !c.mrwhite) return 'Velg minst én Mr. White.';
  if (m.id === 'muldvarp' && !(c.imposter && c.muldvarp)) return 'Velg minst én Imposter og én Muldvarp.';
  if (m.id === 'narr' && !(c.imposter && c.narr)) return 'Velg minst én Imposter og én Narr.';
  if (m.id === 'dusor' && !(c.imposter && c.jeger)) return 'Velg minst én Imposter og én Dusørjeger.';
  if (m.id === 'agent' && !c.agent) return 'Velg minst én Dobbeltagent.';
  if (m.id === 'livvakt' && !c.livvakt) return 'Velg minst én Livvakt.';
  if (!bad) return 'Velg minst én bedrager.';
  if (c.agent && n < 5) return `Dobbeltagent krever minst fem spillere. Legg til ${more(5 - n)}.`;
  if (c.agent && !c.imposter) return 'En Dobbeltagent trenger minst én Imposter.';
  if (c.livvakt && !c.imposter) return 'En Livvakt trenger minst én Imposter å passe på.';
  if (civ <= bad) {
    const need = bad + 1 - civ;
    return `Det må være flere sivile enn bedragere. Legg til ${more(need)} eller fjern én spesialrolle.`;
  }
  return null;
}

export function countsText(c, n) {
  if (!c) return 'Antallet er hemmelig';
  const parts = [`${civCount(c, n)} ${civCount(c, n) === 1 ? 'sivil' : 'sivile'}`];
  for (const r of SPECIAL) if (c[r]) parts.push(`${c[r]} ${c[r] === 1 ? ROLES[r].name : ROLES[r].plural}`);
  return parts.join(' · ');
}

// I Blandet med tre eller fire er det bare plass til én bedrager. Da trekkes det om det blir Imposter eller Mr. White.
export const eitherBad = (rules, n) => rules.mode === 'blandet' && !rules.counts && n < 5;
export const rosterText = (rules, n) => eitherBad(rules, n) ? `${n - 1} sivile · 1 Imposter eller Mr. White` : countsText(resolveCounts(rules, n), n);

export function chaosCounts(n, rng, { special = false } = {}) {
  const maxBad = Math.min(Math.ceil(n / 2) - 1, Math.max(2, Math.round(n / 3)));
  const c = Object.fromEntries(SPECIAL.map(r => [r, 0]));
  const bad = 1 + Math.floor(rng() * maxBad);
  for (let i = 0; i < bad; i++) c[rng() < 0.55 ? 'imposter' : 'mrwhite']++;
  if (n >= 5 && c.imposter && c.mrwhite && rng() < 0.3) { c.mrwhite--; c.agent = 1; }
  if (special) {
    if (c.imposter && c.mrwhite && rng() < 0.4) { c.mrwhite--; c.livvakt = 1; }
    for (const r of ['narr', 'jeger']) if (civCount(c, n) - 1 > badCount(c) && rng() < 0.4) c[r] = 1;
  }
  return c;
}

export function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Hvor lett en spiller trekkes til en spesialrolle. «had» er rollene hen har hatt før, den siste først.
// Den som nettopp hadde en, trekkes sjeldnere, men er aldri helt trygg. To på rad er nok, så lenge andre kan ta den tredje.
function chance(role, had) {
  const was = had.map(r => r !== 'sivil'); let w = 1;
  if (was[0]) w *= was[1] ? 1e-6 : 0.65;
  if (had.find(r => r !== 'sivil') === role) w *= 0.45; // Helst en annen spesialrolle enn sist.
  const wait = was.indexOf(true); // Partier på rad som sivil.
  return w * (1 + (wait < 0 ? was.length : wait) / 2);
}
// Rollene er uavhengige av rekkefølgen i listen. «past» er de siste partiene i gjengen, det siste først.
export function assignRoles(ids, counts, rng, past = []) {
  const left = shuffle(ids, rng), roles = Object.fromEntries(ids.map(id => [id, 'sivil']));
  const had = Object.fromEntries(ids.map(id => [id, past.map(g => g.roles?.[id]).filter(Boolean)]));
  for (const role of shuffle(SPECIAL.flatMap(r => Array(counts[r] ?? 0).fill(r)), rng)) {
    const w = left.map(id => chance(role, had[id])); let x = rng() * w.reduce((a, b) => a + b, 0), i = 0;
    while (i < left.length - 1 && (x -= w[i]) >= 0) i++;
    roles[left.splice(i, 1)[0]] = role;
  }
  return roles;
}

const sec = s => s >= 60 && s % 60 === 0 ? `${s / 60} min` : `${s} sek`;
export const secText = s => s ? sec(s) : 'Av';

// Én linje om hva et regelsett endrer.
export function rulesSummary(r, packCount) {
  const d = DEFAULT_RULES, out = [modeById(r.mode).name];
  if (r.simple) out.push('enkel runde');
  else if (r.lightning) out.push('lynrunde');
  else if (r.hintTime) out.push(`${r.hintTime} sek per hint`);
  if (r.series) out.push(`serie på ${r.series}`);
  if (r.packs !== 'alle') out.push(packCount != null ? `${packCount} ${packCount === 1 ? 'ordpakke' : 'ordpakker'}` : 'utvalgte ordpakker');
  if (String(r.levels) !== String(d.levels)) out.push(r.levels.length === 4 ? 'alle nivåer' : 'nivå ' + r.levels.map(l => ({ lett: 'lett', normal: 'normal', vanskelig: 'vanskelig', ekstrem: 'ekstrem' }[l])).join(' og '));
  if (r.discussTime !== d.discussTime) out.push(r.discussTime ? `${sec(r.discussTime)} diskusjon` : 'fri diskusjon');
  if (r.voteTime && !r.simple) out.push(`${r.voteTime} sek per stemme`);
  if (r.order !== d.order) out.push('tilfeldig rekkefølge');
  if (r.category !== d.category) out.push('åpen kategori');
  if (r.whiteTip) out.push('tips til Mr. White');
  if (!r.revealRoles) out.push('skjulte roller');
  if (!r.whiteCanStart) out.push('Mr. White starter ikke');
  if (r.namedVotes && !r.simple) out.push('stemmer med navn');
  if (r.hintLog && !r.simple) out.push('hintlogg');
  if (r.joke) out.push('mulig tullerunde');
  if (r.chaosSpecial && r.mode === 'kaos') out.push('alle roller i Kaos');
  return out.join(', ');
}

// Rydder ukjente og ugyldige verdier, for eksempel fra eldre lagring eller fra nettet.
export function sanitizeRules(raw = {}) {
  const d = DEFAULT_RULES, r = { ...d };
  const oneOf = (k, list) => { if (list.includes(raw[k])) r[k] = raw[k]; };
  oneOf('mode', MODES.map(m => m.id));
  oneOf('order', ['bord', 'tilfeldig']); oneOf('category', ['hemmelig', 'offentlig']);
  oneOf('hintTime', HINT_TIMES); oneOf('discussTime', DISCUSS_TIMES); oneOf('voteTime', VOTE_TIMES); oneOf('series', SERIES);
  for (const k of ['simple', 'lightning', 'whiteTip', 'revealRoles', 'whiteCanStart', 'namedVotes', 'hintLog', 'joke', 'chaosSpecial']) if (typeof raw[k] === 'boolean') r[k] = raw[k];
  if (typeof raw.blind === 'boolean') r.blind = raw.blind;
  if (raw.counts && typeof raw.counts === 'object') r.counts = Object.fromEntries(SPECIAL.map(k => [k, Math.max(0, Math.min(9, Math.floor(Number(raw.counts[k]) || 0)))]));
  if (Array.isArray(raw.packs)) r.packs = raw.packs.filter(p => typeof p === 'string').slice(0, 500);
  if (Array.isArray(raw.levels)) r.levels = ['lett', 'normal', 'vanskelig', 'ekstrem'].filter(l => raw.levels.includes(l));
  return r;
}
export const HINT_TIMES = [0, 10, 15, 20, 30, 45, 60];
export const DISCUSS_TIMES = [0, 30, 60, 90, 120, 180, 300];
export const VOTE_TIMES = [0, 10, 20, 30];
export const SERIES = [0, 3, 5, 7];
