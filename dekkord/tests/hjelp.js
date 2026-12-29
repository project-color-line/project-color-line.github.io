// Fast rollefordeling og fast ordpar. Brukes bare i tester.
import { act, createGame, dealTurn, hintTurn, planGame, voteTurn } from '../js/core/game.js';
import { DEFAULT_RULES } from '../js/core/rules.js';
import { seeded } from '../js/core/rng.js';

export const NAMES = ['Olav', 'Henrik', 'Even', 'Sara', 'Ida', 'Jonas'];
export const people = n => Array.from({ length: n }, (_, i) => ({ id: (NAMES[i] ?? `P${i}`).toLowerCase(), name: NAMES[i] ?? `P${i}`, color: i % 10, symbol: i % 12 }));
export const WORD = { pairId: 'p:lilje~tulipan', category: 'Blomster og planter', civ: 'Lilje', alt: 'Tulipan', ok: [] };
export const BLANDET = { olav: 'sivil', henrik: 'imposter', even: 'mrwhite', sara: 'sivil', ida: 'sivil', jonas: 'sivil' };
export const TWO_WHITE = { olav: 'sivil', henrik: 'mrwhite', even: 'mrwhite', sara: 'sivil', ida: 'sivil', jonas: 'sivil' };

export function game({ n = 6, roles = null, rules = {}, word = WORD, seed = 1, joke = false, ...rest } = {}) {
  const rng = seeded(seed), r = { ...DEFAULT_RULES, ...rules }, players = people(n);
  const plan = planGame(r, n, rng, { joke });
  if (roles) {
    plan.counts = {};
    for (const x of Object.values(roles)) if (x !== 'sivil') plan.counts[x] = (plan.counts[x] ?? 0) + 1;
    plan.needPair = ['imposter', 'agent', 'muldvarp'].some(x => plan.counts[x]);
  }
  const box = { rng, now: 1000 };
  box.s = createGame({ id: 'g' + seed, players, rules: r, plan, word, rng, now: box.now, forceRoles: roles, forceStart: players[0].id, ...rest });
  box.do = (type, a = {}) => (box.s = act(box.s, { type, ...a }, { now: box.now, rng }));
  box.deal = () => { while (box.s.phase === 'utdeling') { const pid = dealTurn(box.s); box.do('open', { pid }); box.do('close'); box.do('confirm', { pid }); } return box; };
  box.hints = () => { if (box.s.phase === 'hint' && !box.s.step.ready) box.do('begin'); while (box.s.phase === 'hint') box.do('next', { pid: hintTurn(box.s) }); return box; };
  // votes: { olav: 'even', ... }
  box.ballot = votes => {
    if (box.s.phase === 'diskusjon') box.do('vote');
    while (box.s.phase === 'avstemning') { const pid = voteTurn(box.s); box.do('open', { pid }); box.do('cast', { pid, target: votes[pid] }); }
    box.do('show'); return box;
  };
  box.out = who => { // alle stemmer ut én
    const other = box.s.active.find(p => p !== who);
    box.ballot(Object.fromEntries(box.s.active.map(p => [p, p === who ? other : who])));
    box.do('next'); return box;
  };
  box.toVote = () => box.deal().hints();
  return box;
}
