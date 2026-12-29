// Serier, historikk og statistikk. Ingen DOM her.
import { modeById } from './rules.js';
import { resultOf } from './game.js';

// Tullerunden legges tilfeldig mellom to vanlige partier, aldri først eller sist.
export function newSeries({ id, groupId, length, joke = false, rng }) {
  return { id, groupId, length, games: [], scores: {}, jokeAfter: joke && length > 1 ? 1 + Math.floor(rng() * (length - 1)) : null, jokeDone: false };
}
export const jokeIsNext = s => !!s && s.jokeAfter != null && !s.jokeDone && s.games.length === s.jokeAfter;
export const seriesDone = s => !!s && s.length > 0 && s.games.length >= s.length;

// Samme parti telles bare én gang, selv om resultatet åpnes på nytt.
export function countGame(series, game) {
  if (game.joke) return game.result && !series.jokeDone && series.jokeAfter != null ? { ...series, jokeDone: true } : series;
  if (!game.result || series.games.includes(game.id) || seriesDone(series)) return series;
  const scores = { ...series.scores };
  for (const [p, n] of Object.entries(resultOf(game).points)) scores[p] = (scores[p] ?? 0) + n;
  return { ...series, games: [...series.games, game.id], scores };
}
export function standings(series, players) {
  const rows = players.map(p => ({ ...p, points: series.scores[p.id] ?? 0 })).sort((a, b) => b.points - a.points);
  let place = 0, last = null;
  rows.forEach((r, i) => { if (r.points !== last) { place = i + 1; last = r.points; } r.place = place; });
  return rows;
}
export const champions = (series, players) => standings(series, players).filter((r, i, all) => r.points === all[0].points && r.points > 0);

export function makeRecord(game, { groupId, seriesId = null }) {
  const r = resultOf(game);
  return {
    id: game.id, at: game.endedAt, groupId, seriesId,
    mode: r.mode, modeName: modeById(r.mode).name, lightning: r.lightning, joke: r.joke,
    players: game.players.map(p => ({ ...p, role: r.roles[p.id], won: (r.points[p.id] ?? 0) > 0, points: seriesId ? (r.points[p.id] ?? 0) : 0 })),
    pairId: game.words.pairId, civ: r.civ, alt: r.alt, each: r.each, category: r.category, winner: r.winner, solo: r.role ?? null, pids: r.pids, bounty: r.bounty,
    out: r.out, rounds: r.rounds, ms: r.ms, votes: r.votes, hints: r.hints, guesses: r.guesses, quote: null,
  };
}
export const addRecord = (history, rec) => history.some(h => h.id === rec.id) ? history : [rec, ...history].slice(0, 500);

export function playerStats(history) {
  const by = new Map();
  for (const h of [...history].reverse()) {
    for (const p of h.players) {
      const s = by.get(p.id) ?? { games: 0, wins: 0, points: 0, roles: {}, guessRight: 0, guesses: 0 };
      by.set(p.id, Object.assign(s, { id: p.id, name: p.name, color: p.color, symbol: p.symbol }));
      if (h.joke) continue;
      s.games++; s.points += p.points; if (p.won) s.wins++;
      s.roles[p.role] = (s.roles[p.role] ?? 0) + 1;
    }
    for (const g of h.guesses) { const s = by.get(g.pid); if (s) { s.guesses++; if (g.right) s.guessRight++; } }
  }
  return [...by.values()].sort((a, b) => b.wins - a.wins || b.points - a.points || a.name.localeCompare(b.name, 'nb'));
}
