import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILTIN, buildCatalog, checkItem, drawEach, drawWord, exportPacks, makeItem, pairId, parseImport, pool, reshuffle } from '../js/core/words.js';
import { DEFAULT_RULES, MODES, ROLES, rulesSummary, sanitizeRules } from '../js/core/rules.js';
import { existsSync, readFileSync } from 'node:fs';
import { seeded } from '../js/core/rng.js';

test('ordbanken har 30 kategorier og 240 unike par', () => {
  assert.equal(BUILTIN.length, 30);
  const all = BUILTIN.flatMap(p => p.items);
  assert.equal(all.length, 240); assert.equal(new Set(all.map(i => i.id)).size, 240); assert.equal(new Set(BUILTIN.map(p => p.id)).size, 30);
  assert.ok(BUILTIN.every(p => p.items.length === 8 && p.items.every(i => i.a && i.b)));
  assert.equal(BUILTIN.find(p => p.name === 'Blomster og planter').items[2].level, 'normal');
  assert.ok(all.some(i => i.a === 'Kvikk Lunsj'));
});

test('10 én kategori og ett nivå: alle parene spilles før utvalget er tomt, omvendt teller som brukt', () => {
  const items = pool(buildCatalog(), { packs: ['dyr'], levels: ['lett'] });
  assert.equal(items.length, 2);
  for (let seed = 0; seed < 50; seed++) {
    const rng = seeded(seed); let used = [];
    for (let i = 0; i < 2; i++) { const w = drawWord(items, used, rng); assert.ok(!used.includes(w.pairId)); used.push(w.pairId); }
    assert.equal(drawWord(items, used, rng), null);
    const last = used.at(-1); used = reshuffle(items, used);
    assert.deepEqual(used, [last]); assert.notEqual(drawWord(items, used, rng).pairId, last);
  }
  assert.equal(pairId('Hund', 'Katt'), pairId(' katt ', 'HUND'));
});

test('begge retninger trekkes, og små pakker får like stor sjanse som store', () => {
  const big = { id: 'egen', name: 'Stor', type: 'par', items: Array.from({ length: 200 }, (_, i) => makeItem({ a: 'a' + i, b: 'b' + i, level: 'lett' })) };
  const items = pool(buildCatalog({ custom: [big] }), { packs: ['dyr', 'egen'], levels: ['lett'] });
  const rng = seeded(5); let dyr = 0; const civs = new Set();
  for (let i = 0; i < 2000; i++) { const w = drawWord(items, [], rng); if (w.category === 'Dyr') { dyr++; civs.add(w.civ); } }
  assert.ok(dyr > 880 && dyr < 1120, String(dyr)); assert.deepEqual([...civs].sort(), ['Hest', 'Hund', 'Katt', 'Ku']);
});

test('Mr. White-pakker brukes bare når modusen trenger ett ord', () => {
  const solo = { id: 'solo', name: 'Solo', type: 'enkel', items: [makeItem({ a: 'Trampoline' }, 'enkel')] };
  const cat = buildCatalog({ custom: [solo] });
  assert.equal(pool(cat, { packs: ['solo'], levels: ['normal'] }).length, 0);
  const w = drawWord(pool(cat, { packs: ['solo'], levels: ['normal'], needPair: false }), [], seeded(1), false);
  assert.deepEqual([w.civ, w.alt], ['Trampoline', null]);
  assert.equal(drawWord(pool(cat, { packs: ['dyr'], levels: ['normal'], needPair: false }), [], seeded(1), false).alt, null);
});

test('duplikater, omvendte duplikater og like ord oppdages', () => {
  const ex = [makeItem({ a: 'Hund', b: 'Katt' })];
  assert.match(checkItem({ a: 'hund', b: 'KATT' }, 'par', ex), /finnes fra før/);
  assert.match(checkItem({ a: 'Katt', b: 'Hund' }, 'par', ex), /omvendt/);
  assert.match(checkItem({ a: 'Ås', b: 'ås ' }), /like/); assert.match(checkItem({ a: 'Ås', b: '' }), /mangler/);
});

test('import viser hvilke linjer som ikke kunne brukes, og eksport kan leses igjen', () => {
  const r = parseImport('Hytta|Badstue/Vedfyring|Hund/Katt|Feil\nTante Berit/Onkel Per\nOnkel Per/Tante Berit\nIs/is\nSnømåking', buildCatalog());
  assert.equal(r.count, 3); assert.deepEqual(r.packs.map(p => p.name), ['Hytta', 'Egne par', 'Mr. White-ord']);
  assert.equal(r.problems.length, 4); assert.equal(r.problems[0].where, 'Linje 1');
  const back = parseImport(exportPacks(r.packs)); assert.equal(back.count, 3); assert.equal(back.problems.length, 0);
  assert.match(parseImport('{feil').problems[0].why, /gyldig JSON/); assert.equal(parseImport('{"pakker":[{"navn":"x"},null,5]}').count, 0);
  const evil = parseImport('<img src=x onerror=alert(1)>/<b>hei</b>'); assert.equal(evil.packs[0]?.items[0]?.a ?? '<img src=x onerror=alert(1)>', '<img src=x onerror=alert(1)>');
});

test('regelsett beskrives på én linje og ugyldige verdier ryddes', () => {
  assert.equal(rulesSummary({ ...DEFAULT_RULES, mode: 'kaos', lightning: true, series: 5 }), 'Kaos, lynrunde, serie på 5');
  const r = sanitizeRules({ mode: 'hack', hintTime: 9999, levels: ['ekstrem', 'lett', 'x'], counts: { imposter: 99, x: 3 }, blind: 'ja' });
  assert.deepEqual([r.mode, r.hintTime, r.levels, r.counts.imposter, r.blind], ['blandet', 0, ['lett', 'ekstrem'], 9, null]);
});

test('tullerunden gir hver spiller et eget ord fra én valgt kategori', () => {
  const cat = buildCatalog();
  for (let i = 0; i < 400; i++) { const n = 3 + i % 18, r = drawEach(cat, i % 2 ? 'alle' : [cat[3].id], n, seeded(i)); assert.equal(r.each.length, n); assert.ok(r.each.every(Boolean)); if (n <= 16) assert.equal(new Set(r.each).size, n); if (i % 2 === 0) assert.equal(r.category, cat[3].name); }
  assert.equal(drawEach(cat, [], 5, seeded(1)).each.length, 5);
});

test('samme kategori kommer ikke igjen med en gang', () => {
  const items = pool(buildCatalog({}), { packs: 'alle', levels: ['normal'] }), few = items.filter(i => ['Dyr', 'Havet', 'Vær'].includes(i.packName));
  for (const [list, gap, games] of [[items, 6, 40], [few, 1, 5]]) for (let k = 0; k < 60; k++) {
    const rng = seeded(k), used = [], cats = [];
    for (let i = 0; i < games; i++) { const w = drawWord(list, used, rng); assert.ok(!cats.slice(-gap).includes(w.category) || list === few, `${w.category} kom igjen: ${cats.slice(-gap)}`); if (list === few && i < 3) assert.notEqual(w.category, cats.at(-1)); used.push(w.pairId); cats.push(w.category); }
  }
  // Med bare én kategori må den få komme hver gang.
  const one = items.filter(i => i.packName === 'Dyr'), used = []; for (const _ of one) used.push(drawWord(one, used, seeded(1)).pairId); assert.equal(new Set(used).size, one.length);
});

test('nettsiden stemmer med spillet', () => {
  const root = new URL('..', import.meta.url), page = readFileSync(new URL('index.html', root), 'utf8'), has = t => assert.ok(page.includes(t), `mangler «${t}»`);
  for (const m of MODES) has(`<dt>${m.name}</dt><dd>${m.line}</dd>`); for (const r of Object.values(ROLES)) has(`<h4>${r.name}</h4>`);
  has(`${MODES.length} måter å spille på`); has(`${BUILTIN.reduce((n, p) => n + p.items.length, 0)} ordpar`); has(`${BUILTIN.length} kategorier`);
  for (const [, a, b] of page.matchAll(/<td>([^<]+)<\/td><td class="alt">([^<]+)<\/td>/g)) assert.ok(BUILTIN.some(p => p.items.some(i => i.a === a && i.b === b)), `${a}/${b}`);
  for (const [, f] of page.matchAll(/(?:src|href)="([^"#:]+)"/g)) assert.ok(existsSync(new URL(f, root)), `${f} finnes ikke`);
  for (const [, id] of page.matchAll(/href="#([\w-]+)"/g)) assert.ok(id === 'top' || page.includes(`id="${id}"`), `#${id} finnes ikke`);
});
