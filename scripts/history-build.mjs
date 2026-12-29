// Writes data/history.json, the finished seasons behind the History tab (Matt, Dec 19, 2026), from the file
// /api/yahoo/history downloads:  node scripts/history-build.mjs <9feamg-yahoo-history.json>
// The season in progress isn't in it: the site adds it from data/season.js and the box scores, so the
// records move as this season goes. Run it again after each season ends (once its final week is in).
// Per season: teams [m, team name, final place, seed, W, L, T, PF, PA]; games [week, kind, a, a's points,
// b, b's points, result] with kind 'r' regular season, 'p' the championship bracket (a seeded team's games
// until it loses) or 'c' every other postseason game, result 1 a won, 2 b won, 0 tie; lineups [week, m,
// points, best possible lineup]; stars [week, m, player, pos, points] (starters with 30+); franchise
// [player, pos, m, points] (a player's season total as a starter for one manager, 40+).
import fs from 'node:fs';
import { optimalLineup } from '../api/_shared.js';

const file = process.argv[2];
if (!file) { console.error('usage: node scripts/history-build.mjs <9feamg-yahoo-history.json>'); process.exit(2); }
const H = JSON.parse(fs.readFileSync(file, 'utf8'));

// Yahoo's manager names (or the team name, when Yahoo hides the manager) -> the site's names.
// "Rey Starwar" (2020–21) and "11 Shots In" (2022–23) are Tony (Matt, Dec 19, 2026); Patrick G is Mr. G.
const NAME = { joe: 'Jerger', anthony: 'Tony', '11 shots in': 'Tony', 'rey starwar': 'Tony', 'patrick g': 'Mr. G', andrew: 'Andy', 'd lin': 'DLin', kurt: 'Kurt', colin: 'Colin', tristan: 'Tristan', matt: 'Matt', pablo: 'Pablo', joseph: 'Joseph', vince: 'Vince', sam: 'Sam' };
const nameOf = t => {
  const nick = t.managers[0]?.nickname, raw = nick && nick != '--hidden--' ? nick : t.name;
  return NAME[raw.toLowerCase()] || raw;
};
const r2 = x => Math.round(x * 100) / 100;

const out = { source: `Yahoo Fantasy API, pulled ${H.pulledAt}`, builtAt: new Date().toISOString(), seasons: [] };
for (const s of H.seasons.filter(s => s.finished).sort((a, b) => a.season - b.season)) {
  const who = Object.fromEntries(s.teams.map(t => [t.teamKey, nameOf(t)]));
  const games = [], weeks = Object.keys(s.weeks).map(Number).sort((a, b) => a - b);
  const alive = new Set(s.teams.filter(t => t.seed && t.seed <= s.numPlayoffTeams).map(t => t.teamKey));
  for (const w of weeks) {
    const out = [];
    for (const m of s.weeks[w]) {
      const [a, b] = m.teams;
      let k = m.kind == 'regular' ? 'r' : 'c';
      if (m.kind == 'playoffs' && alive.has(a.teamKey) && alive.has(b.teamKey)) k = 'p';
      const res = m.tied ? 0 : m.winner == a.teamKey ? 1 : 2;
      games.push([w, k, who[a.teamKey], r2(a.pts), who[b.teamKey], r2(b.pts), res]);
      if (k == 'p') out.push(res == 1 ? b.teamKey : a.teamKey);
    }
    out.forEach(t => alive.delete(t));
  }
  const lineups = [], stars = [], fr = {}, pos = {}, ps = {};
  const regWeeks = new Set(weeks.filter(w => s.weeks[w].some(g => g.kind == 'regular')));
  // Only teams that played that week (a bye in the playoffs still has a roster).
  for (const w of weeks) for (const [tk, rows] of Object.entries(s.rosters[w] || {})) {
    if (!s.weeks[w].some(g => g.teams.some(t => t.teamKey == tk))) continue;
    const m = who[tk], st = rows.filter(r => r[0] != 'BN' && r[0] != 'IR');
    const pts = r2(st.reduce((t, r) => t + r[4], 0));
    lineups.push([w, m, pts, r2(optimalLineup(rows))]);
    for (const r of st) {
      if (r[4] >= 30) stars.push([w, m, r[1], r[3], r[4]]);
      const k = r[1] + '|' + r[3] + '|' + m; fr[k] = (fr[k] || 0) + r[4];
      // Starter points by position, regular season (a flex counts as the player's own position).
      if (regWeeks.has(w)) { const q = (pos[m + '|' + r[3]] ||= [0, 0]); q[0] += r[4]; q[1]++; const p = (ps[m + '|' + r[1]] ||= [0, 0]); p[0] += r[4]; p[1]++; }
    }
  }
  const franchise = Object.entries(fr).filter(([, v]) => v > 0).map(([k, v]) => [...k.split('|'), r2(v)]).sort((a, b) => b[3] - a[3]);
  out.seasons.push({
    season: s.season, league: s.name, playoffTeams: s.numPlayoffTeams, playoffStart: s.playoffStartWeek,
    teams: s.teams.map(t => [who[t.teamKey], '', t.rank, t.seed, t.wins, t.losses, t.ties, r2(t.pf), r2(t.pa)]).sort((a, b) => a[2] - b[2]),
    games, lineups, stars, franchise,
    // Regular-season starter points per player and team [m, player, points, starts], for draft value (Dec 19, 2026).
    ps: Object.entries(ps).filter(([, [v]]) => v > 0).map(([k, [v, n]]) => [...k.split('|'), r2(v), n]),
    pos: Object.entries(pos).map(([k, [pts, n]]) => [...k.split('|'), r2(pts), n]),
    ...office(s, who)
  });
}
// The season in progress: only its front office (moves, trades, FAAB) and draft; its games come from the site.
const cur = H.seasons.find(s => !s.finished);
if (cur) out.live = { season: cur.season, pulledAt: cur.pulledAt, ...office(cur, Object.fromEntries(cur.teams.map(t => [t.teamKey, nameOf(t)]))) };

// Front office: tx [kind ('a' add, 'd' drop, 'ad' add/drop, 't' trade), manager, trade partner, FAAB, player added]
// (commissioner moves left out, as fantasyhoff does), and the draft [round, pick, manager, player, pos].
function office(s, who) {
  const kind = { add: 'a', drop: 'd', 'add/drop': 'ad', trade: 't' };
  const tx = (s.tx || []).filter(t => kind[t.type]).map(t => {
    if (t.type == 'trade') return ['t', who[t.trader], who[t.tradee], null, null];
    const tk = t.players.map(p => p.to || p.from).find(Boolean), add = t.players.find(p => p.type == 'add');
    return [kind[t.type], who[tk], null, t.faab ?? null, add?.name ?? null];
  });
  const draft = (s.draft || []).map(d => [d.round, d.pick, who[d.teamKey], d.name, d.pos]);
  return { tx, draft };
}
fs.writeFileSync(new URL('../data/history.json', import.meta.url), JSON.stringify(out));
const size = fs.statSync(new URL('../data/history.json', import.meta.url)).size;
console.log(`data/history.json: ${out.seasons.map(s => s.season).join(', ')} (${(size / 1024).toFixed(0)} KB)`);
for (const s of out.seasons) console.log(` ${s.season}: ${s.teams.map(t => t[0]).join(', ')}`);
