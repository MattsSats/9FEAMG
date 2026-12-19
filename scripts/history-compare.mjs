// Rebuilds fantasyhoff.com's record book (the records in Colin's screenshots, Dec 19, 2026) from the
// Yahoo history file that /api/yahoo/history downloads, and prints each record as Yahoo has it next to
// fantasyhoff's number. Read only; nothing is written.
//   node scripts/history-compare.mjs <9feamg-yahoo-history.json> [--from 2022] [--detail]
// fantasyhoff covers 2022 on, so that's the default. Managers are named the way fantasyhoff names them:
// Yahoo's manager nickname, or the team name when Yahoo hides the manager (so 2022–23's "11 Shots In").
// Unfinished games (the week in progress) are left out.
// --tony counts 2022–23's "11 Shots In" (Yahoo hides the manager) as Tony's ("Anthony"), which it is
// (Matt, Dec 19, 2026); fantasyhoff lists it as a separate manager, so the plain run compares its way.
// --site names managers the way 9feamg.cloud does (Jerger, Tony, Mr. G, Andy, DLin) and implies --tony.
// fantasyhoff's names are mapped the same way, so the comparison still lines up.
import fs from 'node:fs';

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
if (!file) { console.error('usage: node scripts/history-compare.mjs <history.json> [--from 2022] [--detail]'); process.exit(2); }
const from = +(args[args.indexOf('--from') + 1] || 2022) || 2022, detail = args.includes('--detail'), site = args.includes('--site'), tony = site || args.includes('--tony');
const H = JSON.parse(fs.readFileSync(file, 'utf8'));
const seasons = H.seasons.filter(s => s.season >= from);

const cap = s => s.replace(/^\w/, c => c.toUpperCase());
// fantasyhoff / Yahoo manager name -> the site's name (Patrick G is Mr. G, Matt, Dec 19, 2026).
const SITE = { Joe: 'Jerger', Anthony: 'Tony', '11 Shots In': 'Tony', 'Patrick G': 'Mr. G', Andrew: 'Andy', 'D Lin': 'DLin' };
const nm = n => site && SITE[n] ? SITE[n] : n;
const nmList = w => w == null ? w : String(w).split(/,\s*/).map(nm).join(', ');
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;

// ---- flatten ----
const who = {};          // `${season}|${teamKey}` -> manager
const games = [];        // one row per team per finished matchup
for (const s of seasons) {
  for (const t of s.teams) {
    const nick = t.managers[0]?.nickname;
    who[s.season + '|' + t.teamKey] = nick && nick != '--hidden--' ? cap(nick) : t.name;
    if (tony && who[s.season + '|' + t.teamKey] == '11 Shots In') who[s.season + '|' + t.teamKey] = 'Anthony';
    who[s.season + '|' + t.teamKey] = nm(who[s.season + '|' + t.teamKey]);
  }
  for (const [w, ms] of Object.entries(s.weeks)) for (const m of ms) {
    if (m.status && m.status != 'postevent') continue;
    const [a, b] = m.teams;
    for (const [x, y] of [[a, b], [b, a]]) games.push({
      season: s.season, week: +w, kind: m.kind, tk: x.teamKey, m: who[s.season + '|' + x.teamKey], opp: who[s.season + '|' + y.teamKey],
      pf: x.pts, pa: y.pts, win: m.tied ? 0.5 : m.winner == x.teamKey ? 1 : 0
    });
  }
}
const reg = games.filter(g => g.kind == 'regular');
const wkKey = g => g.season + '|' + g.week;
const byWeek = {};
for (const g of reg) (byWeek[wkKey(g)] ||= []).push(g);
// all-play, median and top score per regular-season game
for (const g of reg) {
  const wk = byWeek[wkKey(g)], others = wk.filter(o => o !== g);
  g.apW = others.filter(o => o.pf < g.pf).length + others.filter(o => o.pf == g.pf).length / 2;
  g.apL = others.length - g.apW;
  g.topHalf = g.apW >= others.length / 2 ? 1 : 0;   // beat the median
  g.high = g.pf == Math.max(...wk.map(o => o.pf)) ? 1 : 0;
  g.leagueAvg = wk.reduce((t, o) => t + o.pf, 0) / wk.length;
}
const managers = [...new Set(games.map(g => g.m))];
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
const group = (a, k) => a.reduce((o, x) => ((o[k(x)] ||= []).push(x), o), {});

// ---- records ----
const rows = [];
const top = (list, desc = true) => [...list].sort((a, b) => desc ? b.v - a.v : a.v - b.v);
// Leader(s) of a list of { m, v } (ties shared), formatted.
function leader(list, desc = true, fmt = v => String(v)) {
  const s = top(list, desc), best = s[0]?.v;
  const tied = s.filter(x => Math.abs(x.v - best) < 1e-9);
  return { who: tied.map(x => x.m).join(', '), v: best, text: fmt(best), list: s };
}
function rec(chapter, name, mine, theirs, note = '') {
  const ok = theirs.v == null ? null : Math.abs(mine.v - theirs.v) < (theirs.tol ?? 0.051) && (!theirs.who || norm(mine.who) == norm(theirs.who));
  rows.push({ chapter, name, mine, theirs, ok, note });
}
const norm = s => String(s).toLowerCase().split(/,\s*/).sort().join(',');
const perMgr = (gs, f, min = 0) => Object.entries(group(gs, g => g.m)).filter(([, a]) => a.length >= min).map(([m, a]) => ({ m, v: f(a) }));
// fantasyhoff leaves one-season managers (Vince, 2022) off the rate boards; 15 games is the cutoff used here.
const MIN = 15;
const perSeason = (gs, f) => Object.entries(group(gs, g => g.m + '|' + g.season)).map(([k, a]) => ({ m: k.split('|')[0] + ' ' + k.split('|')[1], v: f(a), mm: k.split('|')[0], season: +k.split('|')[1] }));
const T = (who, v, tol) => ({ who: nmList(who), v, tol });

// Careers
rec('Careers', 'Career wins', leader(perMgr(reg, a => sum(a, g => g.win))), T('Colin', 42));
rec('Careers', 'Career losses', leader(perMgr(reg, a => sum(a, g => 1 - g.win))), T('Kurt', 42));
rec('Careers', 'Best win percentage', leader(perMgr(reg, a => r1(100 * sum(a, g => g.win) / a.length))), T('Andrew', 60.7));
rec('Careers', 'Career all-play wins', leader(perMgr(reg, a => sum(a, g => g.apW))), T('Joe', 369));
rec('Careers', 'Career all-play losses', leader(perMgr(reg, a => sum(a, g => g.apL))), T('Kurt', 386));
rec('Careers', 'Best record vs the median', leader(perMgr(reg, a => r1(100 * sum(a, g => g.topHalf) / a.length), MIN)), T('Joe', 64.3));
rec('Careers', 'Best all-play record', leader(perMgr(reg, a => r1(100 * sum(a, g => g.apW) / sum(a, g => g.apW + g.apL)), MIN)), T('Joe', 58.6));
// Blowout and narrow thresholds aren't published: find the margins that give fantasyhoff's totals.
const margins = (cut, close) => perMgr(reg, a => a.filter(g => g.win == 1 && (close ? g.pf - g.pa < cut : g.pf - g.pa >= cut)).length);
const fit = (close, want) => { for (const c of close ? [3, 4, 5, 5.5, 6, 7, 8, 10] : [25, 30, 35, 40, 45, 50]) { const l = leader(margins(c, close)); if (l.v == want.v && norm(l.who) == norm(want.who)) return [c, l]; } return [null, leader(margins(close ? 5 : 40, close))]; };
{ const [c, l] = fit(false, T('Colin', 17)); rec('Careers', 'Blowout wins', l, T('Colin', 17), c ? `matches with a ${c}-point margin` : 'no margin from 25 to 50 matches (shown at 40)'); }
{ const [c, l] = fit(true, T('Patrick G, Joe, Matt', 6)); rec('Careers', 'Narrow wins', l, T('Patrick G, Joe, Matt', 6), c ? `matches with wins by under ${c}` : 'no margin from 3 to 10 matches (shown under 5)'); }
rec('Careers', 'Career points', leader(perMgr(reg, a => Math.round(sum(a, g => g.pf)))), T('Joe', 8060, 1));
rec('Careers', 'High-score weeks', leader(perMgr(reg, a => sum(a, g => g.high))), T('Colin', 13));
rec('Careers', 'Top-half consistency', leader(perMgr(reg, a => r1(100 * sum(a, g => g.topHalf) / a.length), MIN)), T('Joe', 64.3));
// Playoff games are the championship bracket only: a seeded team's games until it loses (fantasyhoff
// leaves out Yahoo's placement games, the 3rd and 5th place ones, which Yahoo also marks as playoffs).
// Seasons still in their playoffs are left out until they finish.
const po = [];
for (const s of seasons) {
  if (!s.finished) continue;
  const alive = new Set(s.teams.filter(t => t.seed && t.seed <= s.numPlayoffTeams).map(t => t.teamKey));
  for (const w of Object.keys(s.weeks).map(Number).sort((a, b) => a - b)) {
    const wk = games.filter(g => g.season == s.season && g.week == w && g.kind == 'playoffs' && alive.has(g.tk) && alive.has(s.weeks[w].find(m => m.teams.some(t => t.teamKey == g.tk)).teams.find(t => t.teamKey != g.tk).teamKey));
    po.push(...wk);
    wk.filter(g => g.win == 0).forEach(g => alive.delete(g.tk));
  }
}
rec('Careers', 'Playoff wins', leader(perMgr(po, a => sum(a, g => g.win))), T('Joe, Matt', 5));
rec('Careers', 'Playoff losses', leader(perMgr(po, a => sum(a, g => 1 - g.win))), T('Colin, Andrew, Tristan', 3));
rec('Careers', 'Playoff points', leader(perMgr(po, a => Math.round(sum(a, g => g.pf)))), T('Matt', 760, 1));
// Hardware from the final standings and the championship game.
const finals = seasons.filter(s => s.finished).map(s => {
  const lastW = Math.max(...Object.keys(s.weeks).map(Number));
  const g = games.filter(x => x.season == s.season && x.week == lastW && x.kind == 'playoffs');
  const champ = s.teams.find(t => t.rank == 1), runner = s.teams.find(t => t.rank == 2);
  return { season: s.season, champ: who[s.season + '|' + champ.teamKey], runner: who[s.season + '|' + runner.teamKey], g };
});
rec('Careers', 'Championships', leader(managers.map(m => ({ m, v: finals.filter(f => f.champ == m).length }))), T('Joe', 2));
rec('Careers', 'Championship appearances', leader(managers.map(m => ({ m, v: finals.filter(f => f.champ == m || f.runner == m).length }))), T('Colin, Joe, Matt', 2));
// Seeds count once the regular season is over (2026's, from Week 15); appearances only once the season is finished.
const regDone = s => s.finished || s.currentWeek >= s.playoffStartWeek;
const seeded = seasons.flatMap(s => s.teams.filter(t => t.seed && t.seed <= s.numPlayoffTeams && regDone(s)).map(t => ({ season: s.season, finished: s.finished, m: who[s.season + '|' + t.teamKey], seed: t.seed })));
rec('Careers', 'Playoff appearances', leader(managers.map(m => ({ m, v: seeded.filter(x => x.m == m && x.finished).length }))), T('Colin', 4), 'finished seasons only');
rec('Careers', 'Regular-season titles', leader(managers.map(m => ({ m, v: seeded.filter(x => x.m == m && x.seed == 1).length }))), T('Anthony, Andrew, Patrick G, Joe, Matt', 1), 'the 1 seed; counts 2026');
const seasonBest = f => seasons.map(s => leader(perMgr(reg.filter(g => g.season == s.season), f)).who.split(', ')).flat();
rec('Careers', 'Points titles', leader(managers.map(m => ({ m, v: seasonBest(a => sum(a, g => g.pf)).filter(x => x == m).length }))), T('Joe', 2));
rec('Careers', 'All-play titles', leader(managers.map(m => ({ m, v: seasonBest(a => sum(a, g => g.apW)).filter(x => x == m).length }))), T('Joe', 2));
// Schedule: points against per game as a % of that season's league-average score.
const seasonAvg = {}; for (const [y, a] of Object.entries(group(reg, g => g.season))) seasonAvg[y] = sum(a, g => g.pf) / a.length;
const sched = a => r1(100 * sum(a, g => g.pa / seasonAvg[g.season]) / a.length);
// fantasyhoff leaves Vince (2022) and the hidden-manager "11 Shots In" (2022–23) off its career luck and
// schedule boards; the reason isn't shown. Those boards are compared without them, and the note gives theirs.
const OFF = ['Vince', nm('11 Shots In')].filter(m => !tony || m != 'Tony');
const offNote = f => 'left off by fantasyhoff: ' + OFF.filter(m => reg.some(g => g.m == m)).map(m => m + ' ' + f(reg.filter(g => g.m == m))).join(', ');
const careerOn = reg.filter(g => !OFF.includes(g.m));
const luck = a => sum(a, g => g.win) - sum(a, g => g.apW / (g.apW + g.apL));
rec('Careers', 'Luckiest career', leader(perMgr(careerOn, a => r1(luck(a)))), T('Anthony', 3.7), offNote(a => r1(luck(a))));
rec('Careers', 'Unluckiest career', leader(perMgr(careerOn, a => r1(luck(a))), false), T('D Lin', -3.6), offNote(a => r1(luck(a))));
rec('Careers', 'Hardest career schedule', leader(perMgr(careerOn, sched)), T('Joe', 103.4), offNote(sched));
rec('Careers', 'Easiest career schedule', leader(perMgr(careerOn, sched), false), T('Anthony', 94.2), offNote(sched));

// Seasons
const fmtS = l => ({ ...l, who: l.list.filter(x => Math.abs(x.v - l.v) < 1e-9).map(x => x.mm).join(', '), season: l.list[0].season });
const sl = (f, desc = true) => fmtS(leader(perSeason(reg, f), desc));
rec('Seasons', 'Most wins in a season', sl(a => sum(a, g => g.win)), T('Anthony', 12));
rec('Seasons', 'Best season win percentage', sl(a => r1(100 * sum(a, g => g.win) / a.length)), T('Anthony', 85.7));
rec('Seasons', 'Most points in a season', sl(a => r1(sum(a, g => g.pf))), T('Joe', 1742.3));
rec('Seasons', 'Best season vs the median', sl(a => r1(100 * sum(a, g => g.topHalf) / a.length)), T(null, 78.6));
rec('Seasons', 'Best all-play season', sl(a => r1(100 * sum(a, g => g.apW) / sum(a, g => g.apW + g.apL))), T('Joe', 69.0));
rec('Seasons', 'Most all-play wins in a season', sl(a => sum(a, g => g.apW)), T('Joe', 87));
rec('Seasons', 'Best point differential', sl(a => r1(sum(a, g => g.pf - g.pa) / a.length)), T('Anthony', 28.7), 'per game');
rec('Seasons', 'Most high-score weeks', sl(a => sum(a, g => g.high)), T('Anthony', 5));
rec('Seasons', 'Most all-play losses in a season', sl(a => sum(a, g => g.apL)), T('Anthony', 100));
rec('Seasons', 'Most losses in a season', sl(a => sum(a, g => 1 - g.win)), T('Anthony', 12));
rec('Seasons', 'Fewest points in a season', sl(a => r1(sum(a, g => g.pf)), false), T('Anthony', 1287.7));
rec('Seasons', 'Luckiest season', sl(a => r1(luck(a))), T('Anthony', 2.4));
rec('Seasons', 'Unluckiest season', sl(a => r1(luck(a)), false), T('11 Shots In', -3.6));
rec('Seasons', 'Toughest schedule', sl(sched), T('11 Shots In', 109.0));
rec('Seasons', 'Easiest schedule', sl(sched, false), T('Anthony', 86.5));

// Matchups (every finished game, consolation included)
const gl = (f, desc = true) => { const s = [...games].sort((a, b) => desc ? f(b) - f(a) : f(a) - f(b)); const g = s[0]; return { who: g.m, v: r2(f(g)), text: `${g.m} ${g.season} W${g.week} ${g.pf}-${g.pa}`, list: [] }; };
rec('Matchups', 'Highest team score', gl(g => g.pf), T('Colin', 182.8));
rec('Matchups', 'Lowest team score', gl(g => g.pf, false), T('Pablo', 41.4));
{ const s = [...games].filter(g => g.pf >= g.pa).sort((a, b) => b.pf + b.pa - a.pf - a.pa)[0]; rec('Matchups', 'Highest combined score', { who: s.m, v: r1(s.pf + s.pa), text: `${s.m} vs ${s.opp} ${s.season} W${s.week}` }, T(null, 309.6)); }
{ const s = [...games].filter(g => g.pf >= g.pa).sort((a, b) => a.pf + a.pa - b.pf - b.pa)[0]; rec('Matchups', 'Lowest combined score', { who: s.m, v: r1(s.pf + s.pa), text: `${s.m} vs ${s.opp} ${s.season} W${s.week}` }, T(null, 128.6)); }
rec('Matchups', 'Biggest blowout', gl(g => g.pf - g.pa), T('Colin', 100.0));
{ const s = games.filter(g => g.win == 1).sort((a, b) => (a.pf - a.pa) - (b.pf - b.pa))[0]; rec('Matchups', 'Narrowest win', { who: s.m, v: r2(s.pf - s.pa), text: `${s.m} ${s.season} W${s.week}` }, T('Patrick G', 0.22, 0.006)); }
rec('Matchups', 'Highest score in a loss', gl(g => g.win == 0 ? g.pf : -1), T('Joseph', 141.8));
rec('Matchups', 'Lowest score in a win', gl(g => g.win == 1 ? g.pf : 999, false), T('Patrick G', 73.0));

// Players & lineups, from each week's roster (starters = any slot but BN and IR)
const SLOTS = s => s.settings.rosterPositions.filter(([p]) => p != 'BN' && p != 'IR');
const lineups = [];
for (const s of seasons) for (const [w, teams] of Object.entries(s.rosters)) {
  const done = new Set(games.filter(g => g.season == s.season && g.week == +w).map(g => g.tk));
  for (const [tk, rows] of Object.entries(teams)) {
    if (!done.has(tk)) continue;
    const st = rows.filter(r => r[0] != 'BN' && r[0] != 'IR'), bn = rows.filter(r => r[0] == 'BN' || r[0] == 'IR');
    // Optimal lineup: fill fixed slots best-first, then flex from what's left.
    const pool = [...rows].sort((a, b) => b[4] - a[4]), used = new Set(); let opt = 0;
    const flex = [];
    for (const [p, n] of SLOTS(s)) { if (p == 'W/R/T') { flex.push(n); continue; } for (let i = 0; i < n; i++) { const x = pool.find(r => !used.has(r) && r[3] == p); if (x) { used.add(x); opt += x[4]; } } }
    for (const n of flex) for (let i = 0; i < n; i++) { const x = pool.find(r => !used.has(r) && ['WR', 'RB', 'TE'].includes(r[3])); if (x) { used.add(x); opt += x[4]; } }
    lineups.push({ season: s.season, week: +w, m: who[s.season + '|' + tk], st, bn, pts: sum(st, r => r[4]), opt });
  }
}
{ const all = lineups.flatMap(l => l.st.map(r => ({ ...l, r }))).sort((a, b) => b.r[4] - a.r[4]); const x = all[0];
  rec('Players', 'Best player game', { who: x.r[1], v: x.r[4], text: `${x.r[1]} for ${x.m} ${x.season} W${x.week}` }, T('Joe Mixon', 53.1)); }
{ const f = {}; for (const l of lineups) for (const r of l.st) { const k = r[1] + ' · ' + l.m; f[k] = (f[k] || 0) + r[4]; }
  const x = Object.entries(f).sort((a, b) => b[1] - a[1])[0]; rec('Players', 'Franchise players', { who: x[0].split(' · ')[0], v: r1(x[1]), text: x[0] }, T('Josh Allen', 713.2), 'starter points for one manager'); }
{ const x = [...lineups].sort((a, b) => (b.opt - b.pts) - (a.opt - a.pts))[0]; rec('Players', 'Most points left on the bench', { who: x.m, v: r1(x.opt - x.pts), text: `${x.m} ${x.season} W${x.week}` }, T('Colin', 91.0), 'best possible lineup minus the one played'); }
{ const x = [...lineups].sort((a, b) => b.opt - a.opt)[0]; rec('Players', 'Highest optimal lineup', { who: x.m, v: r1(x.opt), text: `${x.m} ${x.season} W${x.week}` }, T('Matt', 200.4)); }
{ const pts = {}, all = {}; for (const l of lineups) { for (const r of l.st) pts[r[1]] = (pts[r[1]] || 0) + r[4]; for (const r of [...l.st, ...l.bn]) all[r[1]] = (all[r[1]] || 0) + r[4]; }
  const a = Object.entries(pts).sort((x, y) => y[1] - x[1])[0], b = Object.entries(all).sort((x, y) => y[1] - x[1])[0];
  const pick = Math.abs(b[1] - 1722.2) < Math.abs(a[1] - 1722.2) ? [b, 'started or benched'] : [a, 'as a starter'];
  rec('Players', 'Most career player points', { who: pick[0][0], v: r1(pick[0][1]), text: pick[1] }, T('Josh Allen', 1722.2), `starter points ${r1(a[1])}, with bench ${r1(b[1])}`); }

// Streaks: weekly, regular season, carried across seasons
function streak(m, test) { let best = 0, cur = 0; for (const g of reg.filter(g => g.m == m).sort((a, b) => a.season - b.season || a.week - b.week)) { cur = test(g) ? cur + 1 : 0; best = Math.max(best, cur); } return best; }
rec('Streaks', 'Longest win streak', leader(managers.map(m => ({ m, v: streak(m, g => g.win == 1) }))), T('D Lin, Joe', 9));
rec('Streaks', 'Longest losing skid', leader(managers.map(m => ({ m, v: streak(m, g => g.win == 0) }))), T('Anthony', 14));
rec('Streaks', 'Top-half streak', leader(managers.map(m => ({ m, v: streak(m, g => g.topHalf) }))), T('Colin', 11));
rec('Streaks', 'Top-three streak', leader(managers.map(m => ({ m, v: streak(m, g => g.apW >= 7) }))), T('Anthony, D Lin', 5));
rec('Streaks', 'High-score drought', leader(managers.map(m => ({ m, v: streak(m, g => !g.high) }))), T('Patrick G', 38));
rec('Streaks', 'Top-half drought', leader(managers.map(m => ({ m, v: streak(m, g => !g.topHalf) }))), T('Joseph', 11));

// Front office
const tx = seasons.flatMap(s => (Array.isArray(s.tx) ? s.tx : []).map(t => ({ ...t, season: s.season })));
const trades = tx.filter(t => t.type == 'trade');
rec('Front Office', 'Most trades', leader(managers.map(m => ({ m, v: trades.filter(t => [t.trader, t.tradee].some(k => who[t.season + '|' + k] == m)).length }))), T('Colin', 20));
{ const p = {}; for (const t of trades) { const k = [who[t.season + '|' + t.trader], who[t.season + '|' + t.tradee]].sort().join(' ↔ '); p[k] = (p[k] || 0) + 1; }
  const x = Object.entries(p).sort((a, b) => b[1] - a[1])[0]; rec('Front Office', 'Most frequent trade partners', { who: x[0], v: x[1], text: x[0] }, T(null, 8), 'fantasyhoff: Colin ↔ Tristan'); }
// Roster moves: every completed add, drop, add/drop and trade, one per transaction (commissioner moves left out).
const moves = m => tx.filter(t => t.type != 'commish' && (t.type == 'trade' ? [t.trader, t.tradee] : [t.players.map(p => p.to || p.from).find(Boolean)]).some(k => who[t.season + '|' + k] == m)).length;
rec('Front Office', 'Most roster moves', leader(managers.map(m => ({ m, v: moves(m) }))), T('Colin, Tristan', 318));
{ const x = tx.filter(t => t.faab != null).sort((a, b) => b.faab - a.faab)[0]; rec('Front Office', 'Highest FAAB bid', { who: x?.players.find(p => p.type == 'add')?.name, v: x?.faab, text: `${x?.season}` }, T('Tyrone Tracy Jr.', 55)); }

// ---- print ----
const yes = rows.filter(r => r.ok === true).length, no = rows.filter(r => r.ok === false);
console.log(`Yahoo history ${seasons[0].season}–${seasons.at(-1).season} (file pulled ${H.pulledAt}) vs fantasyhoff.com`);
console.log(`${rows.length} records: ${yes} match, ${no.length} differ\n`);
let ch = '';
for (const r of rows) {
  if (r.chapter != ch) { ch = r.chapter; console.log('== ' + ch); }
  const mark = r.ok === true ? 'OK  ' : r.ok === false ? 'DIFF' : '    ';
  console.log(`${mark} ${r.name}: Yahoo ${r.mine.who} ${r.mine.v}${r.mine.text && r.mine.text != String(r.mine.v) ? ' (' + r.mine.text + ')' : ''}${r.mine.season ? ' ' + r.mine.season : ''} | fantasyhoff ${r.theirs.who ?? ''} ${r.theirs.v}${r.note ? '  · ' + r.note : ''}`);
  if (detail && r.mine.list?.length) console.log('       ' + r.mine.list.slice(0, 5).map(x => `${x.m} ${x.v}`).join(' · '));
}
// Yahoo's own standings vs the games, as a sanity check on the file.
const bad = [];
for (const s of seasons) for (const t of s.teams) {
  const gs = reg.filter(g => g.season == s.season && g.tk == t.teamKey), w = sum(gs, g => g.win);
  if (s.finished && (w != t.wins + t.ties / 2 || Math.abs(sum(gs, g => g.pf) - t.pf) > 0.05)) bad.push(`${s.season} ${who[s.season + '|' + t.teamKey]}: games ${w} wins ${r2(sum(gs, g => g.pf))} pts, standings ${t.wins}-${t.losses}-${t.ties} ${t.pf}`);
}
console.log('\nYahoo standings vs Yahoo games: ' + (bad.length ? bad.join('; ') : 'all finished seasons agree'));
