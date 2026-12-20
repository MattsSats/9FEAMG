// Roster strength for the playoff odds (playoffOdds in api/_shared.js; Matt, Nov 8, 2026): what each
// team's best healthy lineup projects to score, by week, written to data/season.js as `rosterProj`.
// rosterProj[w] is the roster at the start of week w: weeks already final from the box scores file
// (that week's roster and Yahoo's projections), the live week from the rosters file. The odds as of
// week W blend this (rosterProj[W + 1]) with the season average, so a trade or a season-ending
// injury shows up that day instead of weeks later.
// Best lineup: QB, 2 RB, 2 WR, TE, a RB/WR/TE flex, K and DEF from everyone not on IR or tagged Out.
// A player on bye that week counts at his projection from the nearest week he had one (box scores,
// any team); a player with no Yahoo projection yet (a new add) at ESPN's, else the same lookup.
// Run after each Yahoo apply: node scripts/roster-strength.mjs [--dry-run]
//
// The playoffs (Matt, Dec 20, 2026): nobody moves the rosters file past Week 14 and Yahoo's API has no
// player projections, so for Yahoo's current week once it's past the regular season (or --week N) each
// roster is the rosters file's, with the lineups Yahoo's API has for the teams playing that week, and each
// player counts at ESPN's projection for that week (half-PPR, as espn-proj.mjs reads it). A kicker, a
// defense, or a player ESPN doesn't project that week (bye, not found) counts at his nearest Yahoo projection
// from the box scores, so the number stays a read on the roster for the weeks after this one too. Out and IR
// don't count. bracketOdds uses the latest week here for the title odds' later games.
// Two guards on the playoff week (Matt, Dec 20, 2026; Andy's Week 15 read 78.75 against 97.94 the week before):
// - A team Yahoo has no lineup for that week (a first-round bye) keeps the week before's number: its only
//   roster is the rosters file from the regular season's last week, with that week's lineup and injury tags.
// - A team whose number moved 15 points or more with no add, drop or trade since the week before
//   ended (rosterJumps) keeps the week before's number too: a jump with no move is the data, not the roster.
import fs from 'fs';
import vm from 'vm';
import { rosterJumps } from '../api/_shared.js';

const SEASON = 'data/season.js', dry = process.argv.includes('--dry-run');
const src = fs.readFileSync(SEASON, 'utf8'), box = { window: {} };
vm.createContext(box); vm.runInContext(src, box);
const S = box.window.SEASON, MGR = S.managers.map(x => x.m), LW = S.live?.week;
const B = JSON.parse(fs.readFileSync('uploads/9feamg-boxscores.json', 'utf8')).weeks;
const R = JSON.parse(fs.readFileSync('uploads/9feamg-rosters.json', 'utf8'));

// Every projection a player had, by week, from the box scores (any team).
const seen = {};
for (const [w, teams] of Object.entries(B)) for (const t of Object.values(teams))
  for (const [, name, , , , proj] of [...t.starters, ...t.bench]) if (proj > 0) (seen[name] ||= {})[w] = proj;
const nearest = (name, w) => {
  const h = seen[name]; if (!h) return 0;
  const k = Object.keys(h).map(Number).sort((a, b) => Math.abs(a - w) - Math.abs(b - w) || b - a)[0];
  return k ? h[k] : 0;
};
// A player's real position (the rosters file lists a flex starter as WRT, and best() would drop him):
// the box scores' position column, any week.
const posSeen = {};
for (const teams of Object.values(B)) for (const t of Object.values(teams)) for (const r of [...t.starters, ...t.bench]) if (!['WRT', 'W/R/T'].includes(r[3])) posSeen[r[1]] = r[3];
const realPos = (name, pos) => ['WRT', 'W/R/T'].includes(pos) ? posSeen[name] || 'WR' : pos;
const onBye = (nfl, w) => (S.nfl?.[w]?.byes || []).includes(String(nfl).toUpperCase());

const best = ps => {
  const by = pos => ps.filter(p => p.pos == pos).sort((a, b) => b.v - a.v), take = (l, n) => l.splice(0, n).reduce((s, p) => s + p.v, 0);
  const QB = by('QB'), RB = by('RB'), WR = by('WR'), TE = by('TE'), K = by('K'), D = by('DEF');
  let t = take(QB, 1) + take(RB, 2) + take(WR, 2) + take(TE, 1) + take(K, 1) + take(D, 1);
  const flex = [...RB, ...WR, ...TE].sort((a, b) => b.v - a.v);
  return Math.round((t + take(flex, 1)) * 100) / 100;
};

const out = {};
// The playoff week, if any (Yahoo's current week past the regular season, or --week N).
const RS = S.regularSeasonWeeks || 14, wArg = process.argv.indexOf('--week');
let Y = null; try { const r = await fetch('https://www.9feamg.cloud/api/league', { signal: AbortSignal.timeout(10000) }); if (r.ok) Y = await r.json(); } catch {}
const PW = wArg > 0 ? +process.argv[wArg + 1] : +Y?.currentWeek > RS ? +Y.currentWeek : null;
if (PW > RS) {
  const key = n => String(n || '').toLowerCase().replace(/\s*d\/st$/, '').replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, '').replace(/[^a-z0-9]/g, '');
  const feed = async scoring => {
    const filter = { players: { filterSlotIds: { value: [0, 2, 4, 6, 16, 17] }, filterStatsForTopScoringPeriodIds: { value: 2, additionalValue: [`11${S.year}${PW}`] }, sortPercOwned: { sortPriority: 1, sortAsc: false }, limit: 2000 } };
    const r = await fetch(`https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${S.year}/segments/0/leaguedefaults/${scoring}?view=kona_player_info`, { headers: { 'x-fantasy-filter': JSON.stringify(filter), accept: 'application/json' } });
    if (!r.ok) throw new Error(`ESPN ${r.status}`);
    const m = new Map(), POS = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE' };
    for (const { player: p } of (await r.json()).players || []) { const st = (p.stats || []).find(x => x.statSourceId == 1 && x.scoringPeriodId == PW && x.seasonId == S.year);
      if (POS[p.defaultPositionId] && st?.appliedTotal != null) (m.get(key(p.fullName)) || m.set(key(p.fullName), []).get(key(p.fullName))).push({ pos: POS[p.defaultPositionId], pts: st.appliedTotal }); }
    return m;
  };
  const [std, ppr] = await Promise.all([feed(1), feed(3)]);
  const espn = (name, pos) => { const pick = m => { const l = m.get(key(name)) || []; return l.length == 1 ? l[0] : l.find(x => x.pos == pos) || null; }, a = pick(std), b = pick(ppr); return a && b ? (a.pts + b.pts) / 2 : null; };
  const YB = Y?.weeks?.[PW]?.box || {};
  let fromEspn = 0, fromNear = 0;
  out[PW] = Object.fromEntries(MGR.map(m => {
    const yb = YB[m], file = R.teams.find(t => t.name == m)?.players || [];
    const ps = yb ? [...yb.starters, ...yb.bench].filter(r => r[0] != 'IR' && !['O', 'IR'].includes(String(r[6] || '').toUpperCase())).map(r => ({ name: r[1], pos: realPos(r[1], r[3]) }))
      : file.filter(p => p.slot != 'IR' && !['O', 'IR'].includes(String(p.inj || '').toUpperCase())).map(p => ({ name: p.name, pos: realPos(p.name, p.pos) }));
        return [m, best(ps.map(p => { const e = ['K', 'DEF'].includes(p.pos) ? null : espn(p.name, p.pos); if (e != null) fromEspn++; else fromNear++; return { pos: p.pos, v: e ?? nearest(p.name, PW) }; }))];
  }));
  console.log(`Week ${PW} (playoffs): ${fromEspn} players at ESPN's Week ${PW} projection, ${fromNear} at their nearest Yahoo projection; lineups from Yahoo for ${Object.keys(YB).join(', ') || 'nobody'}, the rosters file for the rest.`);
}
// Final weeks, from the box scores.
for (const [wk, teams] of Object.entries(B)) {
  // The live week comes from the rosters file below, except in the playoffs, where the file stays on the
  // regular season's last week and that week's final box scores count like any other.
  const w = +wk; if ((w == LW && !(PW > RS)) || w == PW) continue;
  out[w] = Object.fromEntries(MGR.map(m => {
    const t = teams[m]; if (!t) return [m, null];
    const ps = [...t.starters, ...t.bench].filter(([slot]) => slot != 'IR')
      .map(([, name, nfl, pos, , proj]) => ({ pos, v: onBye(nfl, w) ? nearest(name, w) : proj || 0 }));
    return [m, best(ps)];
  }));
}
// The live week, from the rosters file.
if (LW && R.week == LW && !(PW > RS)) out[LW] = Object.fromEntries(MGR.map(m => {
  const t = R.teams.find(t => t.name == m); if (!t) return [m, null];
  const ps = t.players.filter(p => p.slot != 'IR' && !['O', 'IR'].includes(String(p.inj || '').toUpperCase()))
    .map(p => ({ pos: realPos(p.name, p.pos), v: onBye(p.nfl, LW) ? nearest(p.name, LW) : p.proj > 0 ? p.proj : p.espn > 0 ? p.espn : nearest(p.name, LW) }));
  return [m, best(ps)];
}));

// The playoff week's guards (see the top): carry the week before's number for a bye team or an unexplained jump.
if (PW > RS && out[PW] && out[PW - 1]) {
  const YB = Y?.weeks?.[PW]?.box || {}, tx = JSON.parse(fs.readFileSync('uploads/9feamg-transactions.json', 'utf8'));
  for (const m of MGR) if (!YB[m] && out[PW - 1][m] > 0) { console.log(`Week ${PW} ${m}: no Yahoo lineup this week (bye), keeping Week ${PW - 1}'s ${out[PW - 1][m]} (would be ${out[PW][m]}).`); out[PW][m] = out[PW - 1][m]; }
  for (const j of rosterJumps(S, out, tx, { w: PW })) { console.log(`Week ${PW} ${j.m}: ${j.from} → ${j.to} with no moves since Week ${PW - 1}, keeping ${j.from}.`); out[PW][j.m] = j.from; }
}
for (const w of Object.keys(out)) if (MGR.some(m => out[w][m] == null)) delete out[w];
const weeks = Object.keys(out).map(Number).sort((a, b) => a - b);
for (const w of weeks) console.log(`Week ${w}: ` + MGR.map(m => `${m} ${out[w][m].toFixed(2)}`).join(', '));

const block = '  // Roster strength (scripts/roster-strength.mjs): each team\'s best healthy lineup, projected, at the\n' +
  '  // start of each week. The playoff odds blend it with the season average. Written by the script; don\'t edit.\n' +
  '  rosterProj: {\n' + weeks.map(w => `    ${w}: { ` + MGR.map(m => `${/^[A-Za-z]+$/.test(m) ? m : `'${m}'`}: ${out[w][m]}`).join(', ') + ' }').join(',\n') + '\n  },\n';
let next;
if (/\n  \/\/ Roster strength[\s\S]*?\n  rosterProj: \{[\s\S]*?\n  \},\n/.test(src)) next = src.replace(/\n  \/\/ Roster strength[\s\S]*?\n  rosterProj: \{[\s\S]*?\n  \},\n/, '\n' + block);
else next = src.replace(/\n  \/\/ Final scores/, '\n' + block + '\n  // Final scores');
if (next == src) { console.log('rosterProj unchanged.'); process.exit(0); }
if (dry) { console.log('Dry run: nothing written.'); process.exit(0); }
fs.writeFileSync(SEASON, next);
console.log(`Written: ${SEASON} (rosterProj, weeks ${weeks[0]}–${weeks.at(-1)})`);
