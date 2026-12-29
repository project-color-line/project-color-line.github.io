// Numrene følger testlisten i spesifikasjonen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, people, BLANDET, TWO_WHITE, WORD } from './hjelp.js';
import { act, cardFor, dealTurn, hintTurn, planGame, pointsFor, publicView, remember, resultOf, shelve, stepKey, timeLeft, voteTurn } from '../js/core/game.js';
import { assignRoles, badCount, isBad, chaosCounts, civCount, countsProblem, countsText, DEFAULT_RULES, rosterText, resolveCounts, ROLES, setupProblem } from '../js/core/rules.js';
import { addRecord, champions, countGame, jokeIsNext, makeRecord, newSeries, playerStats, seriesDone, standings } from '../js/core/evening.js';
import { seeded } from '../js/core/rng.js';

const rejects = (f, code) => assert.throws(f, e => e.code === code, `forventet avvisning: ${code}`);

test('01 tre spillere: sivil stemmes ut, Mr. White vinner ved likt antall', () => {
  const g = game({ n: 3, rules: { mode: 'mrwhite' }, roles: { olav: 'sivil', henrik: 'sivil', even: 'mrwhite' } }).toVote().out('olav');
  assert.equal(g.s.phase, 'eliminert');
  g.do('next');
  assert.equal(g.s.phase, 'resultat');
  assert.deepEqual([g.s.result.winner, g.s.result.pids, g.s.result.why], ['bedragere', ['even'], 'antall']);
  assert.equal(resultOf(g.s).alt, null, 'det ubrukte ordet skal ikke finnes i resultatet');
  assert.ok(!JSON.stringify(g.s).includes('Tulipan'));
});

test('02 fire spillere og to bedragere stoppes med forklaring, fem er lov', () => {
  const rules = { ...DEFAULT_RULES, mode: 'egen', counts: { imposter: 1, mrwhite: 1 } };
  assert.match(setupProblem(rules, 4), /Legg til én spiller eller fjern én spesialrolle/);
  assert.equal(setupProblem(rules, 5), null);
  assert.throws(() => planGame(rules, 4, seeded(1)), /én spiller/);
  assert.equal(setupProblem({ ...DEFAULT_RULES }, 4), null);
  assert.deepEqual(resolveCounts(DEFAULT_RULES, 4), { imposter: 0, mrwhite: 1 });
  assert.equal(countsText(resolveCounts(DEFAULT_RULES, 6), 6), '4 sivile · 1 Imposter · 1 Mr. White');
});

test('03 seks spillere i Blandet: hvert kort viser rollen, ordet og hva rollen går ut på', () => {
  const g = game({ roles: BLANDET }), [olav, henrik, even] = ['olav', 'henrik', 'even'].map(p => cardFor(g.s, p));
  assert.deepEqual([olav.label, olav.word], ['Sivil', 'Lilje']); assert.deepEqual([henrik.label, henrik.word], ['Imposter', 'Tulipan']);
  assert.equal(even.label, 'Mr. White'); assert.equal(even.kind, 'tomt'); assert.ok(!JSON.stringify(even).match(/Lilje|Tulipan/));
  assert.ok((even.title + ' ' + even.note).startsWith('Du har ikke fått noe ord. Lytt til de andre og bløff deg gjennom runden.'));
});

test('03 når rollen er skjult, får Olav og Henrik samme korttype', () => {
  for (const rules of [{ blind: true }, { mode: 'blind' }, { mode: 'kaos', blind: true }]) {
    const g = game({ roles: BLANDET, rules }), olav = cardFor(g.s, 'olav'), henrik = cardFor(g.s, 'henrik');
    assert.deepEqual([olav.word, henrik.word], ['Lilje', 'Tulipan']); assert.deepEqual({ ...olav, word: 0 }, { ...henrik, word: 0 });
    assert.deepEqual([olav.role, olav.label], [null, 'Sivil eller Imposter?']);
  }
  assert.equal(cardFor(game({ roles: { olav: 'sivil', henrik: 'sivil', even: 'mrwhite' }, n: 3, rules: { blind: true, counts: { imposter: 0, mrwhite: 1 } } }).s, 'olav').label, 'Sivil', 'uten Imposter er det ingenting å lure på');
});

test('alle rollene har navn og en kort forklaring på kortet', () => {
  const roles = { olav: 'sivil', henrik: 'imposter', even: 'mrwhite', sara: 'agent', ida: 'narr', jonas: 'livvakt', p6: 'jeger' };
  const g = game({ n: 7, roles, rules: { mode: 'egen' } });
  for (const [p, r] of Object.entries(roles)) { const c = cardFor(g.s, p); assert.equal(c.role, r); assert.equal(c.label, ROLES[r].name); assert.ok(c.note.length > 20 && c.note.length <= 110, `${r}: ${c.note}`); }
});

test('04 kortet kan leses på nytt før bekreftelse, aldri etterpå', () => {
  const g = game({ roles: BLANDET });
  rejects(() => g.do('confirm', { pid: 'olav' }), 'usett');
  g.do('open', { pid: 'olav' });
  rejects(() => g.do('confirm', { pid: 'olav' }), 'apent');
  g.do('close'); g.do('open', { pid: 'olav' }); g.do('close');
  rejects(() => g.do('open', { pid: 'henrik' }), 'tur');
  g.do('confirm', { pid: 'olav' });
  assert.equal(dealTurn(g.s), 'henrik');
  rejects(() => g.do('open', { pid: 'olav' }), 'tur');
  rejects(() => g.do('confirm', { pid: 'henrik' }), 'usett');
  g.do('open', { pid: 'henrik' });
  assert.equal(shelve(g.s, g.now).step.open, false, 'gjenåpning skal være tildekket');
});

test('05 delt førsteplass to ganger: forsvar, omvalg, ingen ryker, samme ord og roller', () => {
  const g = game({ roles: BLANDET }).toVote();
  const tie = { olav: 'even', henrik: 'even', sara: 'even', even: 'olav', ida: 'olav', jonas: 'olav' };
  g.ballot(tie); assert.deepEqual(g.s.step.top.sort(), ['even', 'olav']);
  g.do('next'); assert.equal(g.s.phase, 'forsvar'); assert.equal(timeLeft(g.s.timer, g.now), 15000);
  g.do('next'); g.do('next');
  assert.equal(g.s.phase, 'avstemning'); assert.equal(g.s.step.ballot, 2);
  assert.deepEqual([...g.s.step.candidates].sort(), ['even', 'olav']);
  g.do('open', { pid: 'olav' });
  rejects(() => g.do('cast', { pid: 'olav', target: 'ida' }), 'kandidat');
  rejects(() => g.do('cast', { pid: 'olav', target: 'olav' }), 'selv');
  g.do('cast', { pid: 'olav', target: 'even' });
  g.ballot(tie); g.do('next');
  assert.equal(g.s.phase, 'hint'); assert.equal(g.s.round, 2); assert.equal(g.s.active.length, 6);
  assert.deepEqual(g.s.words, { ...WORD }); assert.deepEqual(g.s.roles, BLANDET);
  assert.equal(g.s.order[0], 'henrik', 'neste ved bordet starter');
});

test('06 siste sjanse: LILJE gir soloseier, linje og tulipan er feil uten fasit', () => {
  const start = () => game({ roles: BLANDET }).toVote().out('even');
  const g = start();
  assert.equal(g.s.phase, 'sistesjanse');
  rejects(() => g.do('guess', { pid: 'olav', text: 'Lilje' }), 'tur');
  rejects(() => g.do('guess', { pid: 'even', text: '   ' }), 'tomt');
  g.do('guess', { pid: 'even', text: ' LILJE ' });
  assert.deepEqual([g.s.phase, g.s.result.winner, g.s.result.pids], ['resultat', 'solo', ['even']]);
  for (const text of ['linje', 'tulipan', 'Liljer', 'Li lje']) {
    const f = start(); f.do('guess', { pid: 'even', text });
    assert.equal(f.s.phase, 'feilgjett', text);
    assert.ok(!JSON.stringify(publicView(f.s, 0)).match(/Lilje|Tulipan/i), 'ingen fasit mens partiet fortsetter');
    rejects(() => f.do('guess', { pid: 'even', text: 'Lilje' }), 'fase');
    f.do('next'); assert.equal(f.s.phase, 'hint'); assert.equal(f.s.round, 2); assert.ok(!f.s.order.includes('even'));
  }
});

test('06b æ, ø og å er egne bokstaver, Unicode normaliseres, og bare egne godkjente svar teller', () => {
  const mk = word => game({ roles: BLANDET, word: { ...WORD, ...word } }).toVote().out('even');
  let g = mk({ civ: 'Blåveis' }); g.do('guess', { pid: 'even', text: 'bla\u030Aveis' }); assert.equal(g.s.phase, 'resultat');
  g = mk({ civ: 'Blåveis' }); g.do('guess', { pid: 'even', text: 'blaveis' }); assert.equal(g.s.phase, 'feilgjett');
  g = mk({ civ: 'Bærbar PC' }); g.do('guess', { pid: 'even', text: 'bærbar   pc' }); assert.equal(g.s.phase, 'resultat');
  g = mk({ ok: ['liljer'] }); g.do('guess', { pid: 'even', text: 'Liljer' }); assert.equal(g.s.phase, 'resultat');
});

test('07 siste Mr. White får gjette før de sivile kan vinne', () => {
  const g = game({ n: 3, rules: { mode: 'mrwhite' }, roles: { olav: 'sivil', henrik: 'sivil', even: 'mrwhite' } }).toVote().out('even');
  assert.equal(g.s.phase, 'sistesjanse'); assert.equal(g.s.result, null);
  g.do('guess', { pid: 'even', text: 'Rose' }); g.do('next');
  assert.deepEqual([g.s.result.winner, g.s.result.pids], ['sivile', ['olav', 'henrik']]);
});

test('08 siste Imposter ut gir seier til de sivile. To Mr. White beholder hver sin sjanse', () => {
  const g = game({ rules: { mode: 'klassisk' }, roles: { ...BLANDET, even: 'sivil' } }).toVote().out('henrik');
  g.do('next'); assert.equal(g.s.result.winner, 'sivile');
  const w = game({ rules: { mode: 'mrwhite', counts: { mrwhite: 2 } }, roles: TWO_WHITE }).toVote().out('henrik');
  assert.equal(w.s.step.pid, 'henrik');
  rejects(() => w.do('guess', { pid: 'even', text: 'Lilje' }), 'tur');
  w.do('guess', { pid: 'henrik', text: 'Tulipan' }); w.do('next');
  assert.equal(w.s.phase, 'hint');
  w.hints().out('even'); assert.equal(w.s.step.pid, 'even');
  w.do('guess', { pid: 'even', text: 'lilje' });
  assert.deepEqual([w.s.result.winner, w.s.result.pids, pointsFor(w.s)], ['solo', ['even'], { even: 2 }]);
});

test('09 anonym stemme: ett kryss per spiller, ingen spor av hvem som stemte hva', () => {
  const g = game({ roles: BLANDET }).toVote(); g.do('vote');
  rejects(() => g.do('cast', { pid: 'olav', target: 'even' }), 'lukket');
  g.do('open', { pid: 'olav' });
  const key = stepKey(g.s);
  g.do('cast', { pid: 'olav', target: 'even', key });
  rejects(() => g.do('cast', { pid: 'olav', target: 'even' }), 'stemt');
  rejects(() => g.do('cast', { pid: 'henrik', target: 'even', key }), 'gammel');
  assert.equal(voteTurn(g.s), 'henrik');
  assert.deepEqual(g.s.step.named, []);
  assert.ok(!('tally' in publicView(g.s, 0).step));
  g.ballot({ henrik: 'even', even: 'olav', sara: 'even', ida: 'even', jonas: 'even' }); g.do('next');
  g.do('guess', { pid: 'even', text: 'lilje' });
  const rec = makeRecord(g.s, { groupId: 'x' });
  assert.deepEqual(rec.votes, [{ round: 1, ballot: 1, tally: { even: 5, olav: 1 } }]);
  const n = game({ roles: BLANDET, rules: { namedVotes: true } }).toVote().out('even');
  n.do('guess', { pid: 'even', text: 'lilje' });
  assert.equal(makeRecord(n.s, { groupId: 'x' }).votes[0].named.length, 6);
  assert.ok(!JSON.stringify(publicView(game({ roles: BLANDET, rules: { namedVotes: true } }).toVote().s, 0)).includes('"from"'));
});

test('11 tullerunden: alle er Imposter med hvert sitt ord, uten fasit eller poeng', () => {
  const each = ['Lilje', 'Rose', 'Tulipan', 'Løvetann', 'Bregne', 'Mose'];
  for (const mode of ['blandet', 'klassisk', 'mrwhite', 'kaos']) {
    const g = game({ joke: true, rules: { mode, category: 'offentlig', whiteTip: true }, word: { category: 'Blomster og planter', each } }), cards = g.s.players.map(p => cardFor(g.s, p.id));
    assert.deepEqual(cards.map(c => c.word), each, 'alle har et ord'); assert.ok(cards.every(c => c.kind === 'ord' && c.role === cards[0].role && c.note === cards[0].note)); assert.ok(!cards.some(c => c.kind === 'tomt'));
    g.toVote(); assert.equal(publicView(g.s, 0).category, 'Blomster og planter'); assert.ok(!JSON.stringify(publicView(g.s, 0)).includes('Løvetann')); g.out('even');
    assert.deepEqual([g.s.phase, g.s.result.winner, g.s.out.length, pointsFor(g.s), Object.values(resultOf(g.s).each)], ['resultat', 'tull', 0, {}, each]);
  }
  const t = game({ rules: { mode: 'tull' }, word: WORD }); assert.ok(t.s.players.every(p => cardFor(t.s, p.id).kind === 'tomt')); // Bare når dere selv velger modusen «Alle er Mr. White».
  const g = game({ joke: true, word: { category: 'x', each } }).toVote().out('even');
  const s = newSeries({ id: 's', length: 3, joke: true, rng: seeded(3) });
  assert.equal(countGame({ ...s, games: Array(s.jokeAfter).fill(0).map((_, i) => 'a' + i) }, g.s).games.length, s.jokeAfter, 'teller ikke mot serielengden');
});

test('11b Dobbeltagent: bare agenten får begge ordene før partiet er over', () => {
  const roles = { olav: 'sivil', henrik: 'imposter', even: 'agent', sara: 'sivil', ida: 'sivil', jonas: 'sivil' };
  const g = game({ rules: { mode: 'agent' }, roles });
  assert.deepEqual([cardFor(g.s, 'even').civ, cardFor(g.s, 'even').alt], ['Lilje', 'Tulipan']);
  for (const p of g.s.active.filter(p => p !== 'even')) { const c = JSON.stringify(cardFor(g.s, p)); assert.ok(!(c.includes('Lilje') && c.includes('Tulipan'))); }
  assert.ok(!JSON.stringify(cardFor(g.s, 'even')).includes('Henrik'));
  g.toVote().out('even'); assert.equal(g.s.phase, 'eliminert', 'ingen siste gjetning');
  assert.match(setupProblem({ ...DEFAULT_RULES, mode: 'agent' }, 4), /minst fem/);
  assert.match(countsProblem({ agent: 1 }, 6), /trenger minst én Imposter/);
});

test('12 serie: hvert parti telles én gang, delt seier er mulig', () => {
  let s = newSeries({ id: 's', groupId: 'x', length: 3, rng: seeded(1) });
  const wins = ['sivile', 'solo', 'bedragere'].map((w, i) => {
    const g = game({ roles: BLANDET, seed: i + 10 }).toVote();
    if (w === 'solo') { g.out('even'); g.do('guess', { pid: 'even', text: 'Lilje' }); }
    if (w === 'sivile') { g.out('even'); g.do('guess', { pid: 'even', text: 'x' }); g.do('next'); g.hints().out('henrik'); g.do('next'); }
    if (w === 'bedragere') { g.out('olav'); g.do('next'); g.hints().out('sara'); g.do('next'); }
    assert.equal(g.s.result.winner, w); return g.s;
  });
  for (const g of wins) { s = countGame(s, g); s = countGame(s, g); s = countGame(JSON.parse(JSON.stringify(s)), g); }
  assert.ok(seriesDone(s)); assert.equal(s.games.length, 3);
  assert.deepEqual(s.scores, { olav: 1, sara: 1, ida: 1, jonas: 1, even: 3, henrik: 1 });
  assert.deepEqual(champions(s, people(6)).map(p => p.id), ['even']);
  assert.equal(countGame(s, game({ seed: 99, roles: BLANDET }).toVote().out('even').s), s, 'uferdig parti teller ikke');
  const tie = { ...s, scores: { olav: 2, even: 2, ida: 1 } };
  assert.deepEqual(champions(tie, people(6)).map(p => p.id), ['olav', 'even']);
  assert.deepEqual(standings(tie, people(6)).map(r => r.place), [1, 1, 3, 4, 4, 4]);
  let h = []; for (const g of [...wins, ...wins]) h = addRecord(h, makeRecord(g, { groupId: 'x', seriesId: 's' }));
  assert.equal(h.length, 3);
  const even = playerStats(h).find(p => p.id === 'even');
  assert.deepEqual([even.wins, even.points, even.guessRight, even.guesses, even.roles.mrwhite], [2, 3, 1, 2, 3]);
});

test('tullerunden plasseres aldri først eller sist i en serie', () => {
  for (let i = 0; i < 300; i++) for (const length of [3, 5, 7]) { const s = newSeries({ length, joke: true, rng: seeded(i) }); assert.ok(s.jokeAfter >= 1 && s.jokeAfter < length); assert.ok(!jokeIsNext(s)); }
  assert.equal(newSeries({ length: 5, joke: false, rng: seeded(1) }).jokeAfter, null);
});

test('Muldvarpen ser ut som en sivil, Imposteren kjenner rollen sin', () => {
  const g = game({ rules: { mode: 'muldvarp' }, roles: { olav: 'sivil', henrik: 'imposter', even: 'muldvarp', sara: 'sivil', ida: 'sivil', jonas: 'sivil' } });
  assert.deepEqual({ ...cardFor(g.s, 'olav'), word: 0 }, { ...cardFor(g.s, 'even'), word: 0 });
  assert.deepEqual([cardFor(g.s, 'even').role, cardFor(g.s, 'even').label], [null, 'Sivil eller Muldvarp?']);
  assert.equal(cardFor(g.s, 'henrik').role, 'imposter'); assert.equal(cardFor(g.s, 'even').word, 'Tulipan');
  g.toVote().out('henrik').do('next'); assert.equal(g.s.phase, 'hint', 'muldvarpen er fortsatt en bedrager');
});

test('Narren vinner alene når gruppen stemmer hen ut', () => {
  const g = game({ rules: { mode: 'narr' }, roles: { olav: 'sivil', henrik: 'imposter', even: 'narr', sara: 'sivil', ida: 'sivil', jonas: 'sivil' } }).toVote().out('even');
  assert.deepEqual([g.s.result.winner, g.s.result.role, pointsFor(g.s)], ['solo', 'narr', { even: 2 }]);
});

test('Livvakten taper når Imposteren ryker, og teller ellers som bedrager', () => {
  const roles = { olav: 'sivil', henrik: 'imposter', even: 'livvakt', sara: 'sivil', ida: 'sivil', jonas: 'sivil' };
  const g = game({ rules: { mode: 'livvakt' }, roles });
  assert.match(cardFor(g.s, 'even').note, /Henrik/); assert.equal(cardFor(g.s, 'even').word, 'Lilje');
  g.toVote().out('henrik').do('next'); assert.equal(g.s.result.winner, 'sivile');
  const b = game({ rules: { mode: 'livvakt' }, roles }).toVote().out('olav'); b.do('next'); b.hints().out('sara').do('next');
  assert.deepEqual([b.s.result.winner, b.s.result.pids], ['bedragere', ['henrik', 'even']]);
});

test('Dusørjegeren får dusøren bare hvis hen selv er med når målet ryker', () => {
  const roles = { olav: 'sivil', henrik: 'imposter', even: 'jeger', sara: 'sivil', ida: 'sivil', jonas: 'livvakt' };
  const g = game({ rules: { mode: 'duell' }, roles });
  assert.equal(g.s.targets.even, 'henrik'); assert.match(cardFor(g.s, 'even').note, /stemme ut Henrik/);
  const h = game({ rules: { mode: 'duell' }, roles }).toVote().out('even'); h.do('next'); h.hints().out('henrik').do('next');
  assert.deepEqual([h.s.result.winner, h.s.result.bounty], ['sivile', []]);
  g.toVote().out('henrik').do('next');
  assert.deepEqual(pointsFor(g.s), { olav: 1, sara: 1, ida: 1, even: 1 });
});

test('Kaos gir alltid en gyldig fordeling', () => {
  const kinds = new Set();
  for (let i = 0; i < 20000; i++) { const n = 3 + i % 18, c = chaosCounts(n, seeded(i), { special: i % 2 === 0 }); assert.equal(countsProblem(c, n), null, JSON.stringify([n, c])); assert.ok(civCount(c, n) > badCount(c)); kinds.add(JSON.stringify(c)); }
  assert.ok(kinds.size > 30);
  assert.equal(publicView(game({ rules: { mode: 'kaos' } }).s, 0).counts, 'Antallet er hemmelig');
});

test('rollene fordeles jevnt uansett plass i listen, og start kan være Mr. White', () => {
  const rng = seeded(42), hits = {}, ids = people(6).map(p => p.id);
  for (let i = 0; i < 12000; i++) for (const [p, r] of Object.entries(assignRoles(ids, { imposter: 1, mrwhite: 1 }, rng))) if (r === 'mrwhite') hits[p] = (hits[p] ?? 0) + 1;
  for (const p of ids) assert.ok(Math.abs(hits[p] - 2000) < 200, `${p}: ${hits[p]}`);
  let white = 0, blocked = 0;
  for (let i = 0; i < 600; i++) {
    const a = game({ seed: i, roles: BLANDET, forceStart: null }); if (a.s.starter === 'even') white++;
    const b = game({ seed: i, roles: BLANDET, forceStart: null, rules: { whiteCanStart: false } }); if (b.s.starter === 'even') blocked++;
    const c = game({ seed: i, roles: BLANDET, forceStart: null, past: [{ start: 'ida', roles: {} }] }); assert.notEqual(c.s.starter, 'ida');
  }
  assert.ok(white > 60); assert.equal(blocked, 0);
});

test('klokken kan pauses, forlenges og utløpe uten at noen ryker', () => {
  const g = game({ roles: BLANDET, rules: { lightning: true } }).deal();
  assert.equal(g.s.timer, null, 'klokken venter til runden startes'); rejects(() => g.do('next'), 'fase'); g.do('begin');
  assert.equal(timeLeft(g.s.timer, g.now), 5000);
  g.now += 2000; g.do('pause'); g.now += 60000; assert.equal(timeLeft(g.s.timer, g.now), 3000);
  g.do('resume'); g.now += 9000; assert.equal(timeLeft(g.s.timer, g.now), 0); assert.equal(hintTurn(g.s), 'olav');
  g.hints(); assert.equal(timeLeft(g.s.timer, g.now), 60000); g.do('more'); assert.equal(timeLeft(g.s.timer, g.now), 90000);
  g.now += 100000; g.do('more'); assert.equal(timeLeft(g.s.timer, g.now), 30000);
});

test('skjulte roller viser bare at spilleren er ute, bortsett fra Mr. White', () => {
  const g = game({ roles: BLANDET, rules: { revealRoles: false } }).toVote().out('olav');
  assert.equal(publicView(g.s, 0).out[0].role, null);
  g.do('next'); g.hints().out('even'); assert.equal(publicView(g.s, 0).out[1].role, 'mrwhite');
});

test('ugyldige handlinger i feil fase avvises og endrer ikke tilstanden', () => {
  const g = game({ roles: BLANDET }), before = JSON.stringify(g.s);
  for (const type of ['next', 'vote', 'cast', 'guess', 'show', 'constructor', '__proto__', 'more']) assert.throws(() => act(g.s, { type, pid: 'olav' }, { now: 0, rng: g.rng }));
  assert.equal(JSON.stringify(g.s), before);
});

test('skriftlige hint: tomt, flere ord og gjentakelser avvises, men aldri treff på ordet', () => {
  const g = game({ roles: BLANDET, written: true }).deal(); g.do('begin');
  rejects(() => g.do('next', { text: ' ' }), 'tomt'); rejects(() => g.do('next', { text: 'to ord' }), 'flere');
  g.do('next', { text: 'påske' }); rejects(() => g.do('next', { text: 'PÅSKE' }), 'gjentatt');
  g.do('next', { text: 'Lilje' }); g.do('next', { skip: true });
  assert.deepEqual(g.s.hints.map(h => h.text), ['påske', 'Lilje']);
});

test('i Kaos blir aldri alle Imposter eller Mr. White, og det er alltid flest sivile', () => {
  for (let n = 3; n <= 20; n++) for (let i = 0; i < 400; i++) {
    const g = game({ n, seed: n * 1000 + i, rules: { mode: 'kaos', chaosSpecial: i % 2 === 0 } }), roles = Object.values(g.s.roles), bad = roles.filter(isBad).length;
    assert.ok(bad >= 1 && roles.length - bad > bad, `${n} spillere: ${roles}`);
    assert.ok(new Set(Object.keys(g.s.roles).map(p => cardFor(g.s, p).word ?? cardFor(g.s, p).title)).size > 1, 'ikke alle kan ha samme kort');
  }
});

test('enkel runde: peking, likt og siste sjanse uten at mobilen går rundt', () => {
  const g = game({ roles: BLANDET, rules: { simple: true, discussTime: 60, voteTime: 20, namedVotes: true } }).deal();
  assert.equal(g.s.phase, 'hint'); assert.equal(g.s.timer, null); g.do('talk'); assert.equal(g.s.phase, 'diskusjon'); assert.equal(g.s.timer.total, 60000);
  g.do('vote'); assert.throws(() => g.do('cast', { pid: 'olav', target: 'even' })); assert.throws(() => g.do('point', { targets: [] })); assert.throws(() => g.do('point', { targets: ['olav', 'ukjent'] }));
  g.do('point', { targets: ['olav', 'even'] }); assert.equal(g.s.phase, 'forsvar'); g.do('next'); g.do('next'); assert.deepEqual(g.s.step.candidates, ['olav', 'even']); assert.throws(() => g.do('point', { targets: ['sara'] }));
  g.do('point', { targets: ['olav', 'even'] }); assert.deepEqual([g.s.phase, g.s.round, g.s.active.length], ['hint', 2, 6]);
  g.do('talk'); g.do('vote'); g.do('point', { targets: ['even'] }); assert.equal(g.s.phase, 'sistesjanse'); g.do('guess', { pid: 'even', text: 'x' }); g.do('next'); g.do('talk'); g.do('vote'); g.do('point', { targets: ['henrik'] }); g.do('next');
  assert.equal(g.s.result.winner, 'sivile'); assert.deepEqual(g.s.votes.map(v => v.pointed), [['olav', 'even'], ['olav', 'even'], ['even'], ['henrik']]);
  const h = game({ roles: BLANDET }).toVote(); h.do('vote'); assert.throws(() => h.do('point', { targets: ['even'] })); assert.throws(() => game({ roles: BLANDET }).deal().do('talk'));
});

// Spiller mange kvelder på rad med samme gjeng og ser på hva hver enkelt får.
function evenings(n, rules, { nights = 150, games = 12 } = {}) {
  const out = { three: 0, same: 0, deals: 0, again: 0, bads: 0, dry: 0, hits: {}, kinds: {}, starts: 0 };
  for (let k = 0; k < nights; k++) {
    let past = [], prev = null; const seq = {}, starts = [];
    for (let i = 0; i < games; i++) {
      const { s } = game({ n, seed: 7000 * n + 100 * k + i, rules, forceStart: null, past }), ids = s.players.map(p => p.id); past = remember(past, s);
      if (prev) { out.deals++; if (ids.every(p => s.roles[p] === prev[p])) out.same++; for (const p of ids) if (prev[p] !== 'sivil') { out.bads++; if (s.roles[p] !== 'sivil') out.again++; } }
      for (const p of ids) { (seq[p] ??= []).push(s.roles[p]); if (s.roles[p] !== 'sivil') { out.hits[p] = (out.hits[p] ?? 0) + 1; out.kinds[s.roles[p]] = (out.kinds[s.roles[p]] ?? 0) + 1; } }
      const recent = starts.slice(-Math.max(1, Math.floor((n - 1) / 2))); if (recent.includes(s.starter)) out.starts++;
      starts.push(s.starter); prev = s.roles;
    }
    for (const r of Object.values(seq)) { if (r.some((x, i) => i > 1 && x !== 'sivil' && r[i - 1] !== 'sivil' && r[i - 2] !== 'sivil')) out.three++; if (r.every(x => x === 'sivil')) out.dry++; }
  }
  return out;
}

test('samme spiller blir ikke sittende med samme rolle parti etter parti', () => {
  for (const mode of ['klassisk', 'blandet', 'mrwhite', 'kaos']) for (const n of [3, 4, 5, 6, 8, 12]) {
    const e = evenings(n, { mode }), at = `${mode} ${n}: ${JSON.stringify(e)}`, hits = Object.values(e.hits), mean = hits.reduce((a, b) => a + b, 0) / n;
    assert.equal(e.three, 0, 'spesialrolle tre ganger på rad. ' + at);
    assert.ok(e.same / e.deals < 0.15, 'hele bordet likt som sist. ' + at);
    assert.ok(e.again / e.bads > 0.02, 'forrige bedrager må fortsatt kunne trekkes, ellers er hen frikjent. ' + at);
    assert.ok(e.again / e.bads < 0.8 * mean * n / (150 * 12 * n), 'forrige bedrager trekkes for ofte. ' + at);
    if (n <= 6) assert.ok(e.dry / (150 * n) < 0.05, 'noen er sivil hele kvelden. ' + at);
    assert.equal(hits.length, n); for (const h of hits) assert.ok(Math.abs(h - mean) < mean * 0.15, 'ujevnt over tid. ' + at);
    assert.equal(e.starts, 0, 'samme startspiller for tett. ' + at);
  }
});

test('den som får en spesialrolle igjen, får som regel en annen enn sist', () => {
  for (const n of [3, 5, 8]) { let same = 0, all = 0;
    for (let k = 0; k < 200; k++) { let past = []; const last = {}; for (let i = 0; i < 12; i++) { const { s } = game({ n, seed: 500000 + 1000 * n + 20 * k + i, forceStart: null, past }); past = remember(past, s); for (const [p, r] of Object.entries(s.roles)) if (r !== 'sivil') { if (last[p]) { all++; if (last[p] === r) same++; } last[p] = r; } } }
    assert.ok(same / all < (n === 8 ? 0.5 : 0.42), `${n} spillere: ${(100 * same / all).toFixed(0)} % fikk den samme`); }
});

test('Blandet med tre eller fire veksler mellom Imposter og Mr. White', () => {
  for (const n of [3, 4]) {
    const { kinds } = evenings(n, { mode: 'blandet' }), all = kinds.imposter + kinds.mrwhite; assert.ok(kinds.imposter > all * 0.4 && kinds.mrwhite > all * 0.4, JSON.stringify(kinds));
    assert.equal(rosterText({ ...DEFAULT_RULES }, n), `${n - 1} sivile · 1 Imposter eller Mr. White`); assert.equal(publicView(game({ n }).s, 0).counts, rosterText({ ...DEFAULT_RULES }, n));
  }
  assert.equal(rosterText({ ...DEFAULT_RULES }, 6), '4 sivile · 1 Imposter · 1 Mr. White');
  // Bestemmer gruppen antallet selv, gjelder det. Uten ordpar må det bli Mr. White.
  for (let i = 0; i < 40; i++) { assert.deepEqual(planGame({ ...DEFAULT_RULES, counts: { imposter: 0, mrwhite: 1 } }, 4, seeded(i)).counts, { imposter: 0, mrwhite: 1 }); assert.equal(planGame({ ...DEFAULT_RULES }, 4, seeded(i), { pairs: false }).counts.mrwhite, 1); }
  // Med blind Imposter må de sivile få samme kort enten bedrageren er Imposter eller Mr. White.
  const kort = r => { const s = game({ n: 4, rules: { blind: true }, roles: { olav: 'sivil', henrik: r, even: 'sivil', sara: 'sivil' } }).s; return cardFor(s, 'olav').label; };
  assert.equal(kort('imposter'), kort('mrwhite'));
});

test('tullerunden teller ikke som rolle, men startspilleren huskes', () => {
  const g = game({ joke: true, word: { category: 'x', each: ['a', 'b', 'c', 'd', 'e', 'f'] } }), past = remember([], g.s); assert.deepEqual(past[0].roles, {}); assert.equal(past[0].start, g.s.starter);
  let p = []; for (let i = 0; i < 30; i++) p = remember(p, game({ seed: i }).s); assert.ok(p.length <= 8);
});
