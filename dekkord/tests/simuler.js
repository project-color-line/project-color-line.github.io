// Spiller tusenvis av hele partier med tilfeldige valg. Delt på flere filer slik at de går samtidig.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, WORD } from './hjelp.js';
import { voteTurn } from '../js/core/game.js';
import { DEFAULT_RULES, MODES, setupProblem } from '../js/core/rules.js';

export function simulate(part, parts) {
  MODES.filter((_, i) => i % parts === part).forEach((m, mi) => test(`${m.name}: hele partier fra ${m.min} til 20 spillere`, () => {
    for (let n = m.min; n <= 20; n++) for (let k = 0; k < 6; k++) {
      const g = game({ n, seed: 1e6 * (mi * parts + part) + n * 10 + k, rules: { mode: m.id, order: k % 2 ? 'tilfeldig' : 'bord', chaosSpecial: k % 2 === 0 } });
      if (m.auto && !m.joke) assert.equal(setupProblem({ ...DEFAULT_RULES, mode: m.id }, n), null, `${m.id} ${n}`);
      g.deal();
      let rounds = 0, herd = null;
      while (g.s.phase !== 'resultat') {
        const r = g.rng, s = g.s;
        if (s.phase === 'avstemning') {
          const pid = voteTurn(s), c = s.step.candidates.filter(p => p !== pid);
          if (!c.includes(herd) || !s.step.voted.length) herd = c[Math.floor(r() * c.length)];
          g.do('open', { pid }); g.do('cast', { pid, target: herd !== pid && r() < 0.6 ? herd : c[Math.floor(r() * c.length)] });
        } else if (s.phase === 'diskusjon') g.do('vote');
        else if (s.phase === 'hint' && !s.step.ready) g.do('begin');
        else if (s.phase === 'opptelling') { g.do('show'); g.do('next'); }
        else if (s.phase === 'sistesjanse') g.do('guess', { pid: s.step.pid, text: r() < 0.1 ? WORD.civ : 'feil' });
        else g.do('next');
        if (g.s.round > rounds) { rounds = g.s.round; assert.ok(rounds < 200, 'partiet henger'); assert.deepEqual([...g.s.order].sort(), [...g.s.active].sort()); }
      }
      assert.ok(['sivile', 'bedragere', 'solo', 'tull'].includes(g.s.result.winner));
      assert.equal(m.joke === true, g.s.result.winner === 'tull');
    }
  }));
}
