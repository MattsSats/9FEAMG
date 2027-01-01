// Checks data/season.js and the uploads before a push, using the same math as the site and the
// link previews (api/_shared.js). Prints problems (✗), warnings (!) and what the site will show
// for the Wire line and lineup alerts. Exits 1 if anything is wrong. Usage: node scripts/check.js
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { seasonStats, byStandings, kickoffAt, nflKey, lineupIssues, wireOf, pointsOf, ticketSlug, parlayState, parlayFair, impliedProb, toAmerican, playoffOdds, oddsPct, raceText, matchupOdds, boothPickRecord, expertPickRecord, mergeYahoo, liveRosters, playoffScenarios, seasonAwards, bracketOdds, rosterJumps } from '../api/_shared.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const box = { window: {} }; vm.runInNewContext(read('data/season.js'), box);
const S0 = box.window.SEASON, rosters = JSON.parse(read('uploads/9feamg-rosters.json'));
const tx = JSON.parse(read('uploads/9feamg-transactions.json')), scores = JSON.parse(read('uploads/9feamg-boxscores.json'));
const MGR = S0.managers.map(x => x.m), bad = [], warn = [], R = S0.regularSeasonWeeks || 14;
// Yahoo's saved sync (/api/league) laid over season.js the way the site and link previews do (Matt,
// Oct 31, 2026), so the odds printed here are the site's and the playoff weeks have their games;
// season.js alone when it can't be read. A season.js final that disagrees with Yahoo's is flagged.
let Y = null;
try { const r = await fetch('https://www.9feamg.cloud/api/league', { signal: AbortSignal.timeout(10000) }); if (r.ok) Y = await r.json(); } catch {}
if (!Y?.weeks) warn.push('Couldn’t read /api/league: checked season.js alone, without Yahoo’s numbers on top.');
else for (const [w, Wk] of Object.entries(Y.weeks)) if (Wk.status == 'postevent' && +w <= R) for (const m of MGR) {
  const mine = S0.scores[m]?.[w - 1], ys = Wk.teams?.[m]?.pts;
  if (mine != null && ys != null && Math.abs(mine - ys) > 0.005) warn.push(`Week ${w} ${m}: season.js has ${mine}, Yahoo has ${ys} (the site shows Yahoo's).`);
}
// And during games the live read on top (null otherwise), so the numbers match what the site shows right now.
let L = null;
try { const r = await fetch('https://www.9feamg.cloud/api/live', { signal: AbortSignal.timeout(10000) }); if (r.ok) L = await r.json(); } catch {}
const S = L?.weeks ? mergeYahoo(mergeYahoo(S0, Y), L) : Y?.weeks ? mergeYahoo(S0, Y) : S0;
const st = seasonStats(S, scores), NF = st.NF, LW = S.live?.week;
// The rosters file with Yahoo's current lineups laid over it, the way the site does (src/logic.js), so the
// win odds and lineup alerts match the site's after managers change lineups (Matt, Nov 17, 2026).
const RL = liveRosters(liveRosters(rosters, Y), L);

// Schedule: every regular-season week pairs all ten managers once (playoff weeks come from Yahoo).
for (const [w, pairs] of Object.entries(S.schedule)) {
  if (+w > R) continue;
  const seen = pairs.flat();
  if (seen.length != MGR.length || new Set(seen).size != MGR.length || !seen.every(m => MGR.includes(m))) bad.push(`Week ${w} schedule doesn't pair all ${MGR.length} managers once.`);
}
// Scores: one per final week for everyone, and only for weeks on the schedule.
for (const m of MGR) if ((S.scores[m] || []).length != NF) bad.push(`${m} has ${(S.scores[m] || []).length} final scores; others have ${NF}.`);
for (let w = 1; w <= NF; w++) if (!S.schedule[w]) bad.push(`Week ${w} has final scores but no schedule.`);
if (LW && LW <= R && LW != NF + 1) warn.push(`live.week is ${LW} but ${NF} weeks are final.`);
if (LW && !S.schedule[LW]) bad.push(`live.week ${LW} has no schedule.`);
// A half-done sync (Nov 22, 2026: rosters and the status line said "Thursday final" while the live
// scores and asOf were still Wednesday's): once a live-week game has kicked off, season.js's own live
// block must have been read from Yahoo after that kickoff. Checked on season.js alone (S0), since
// mergeYahoo stamps Yahoo's syncedAt over asOf and would hide it.
const L0 = S0.live, kicked = L0?.week ? (S0.nfl?.[L0.week]?.games || []).map(g => kickoffAt(S0, L0.week, g)).filter(d => d && d <= Date.now()) : [];
if (kicked.length) {
  const last = new Date(Math.max(...kicked)), at = Date.parse(L0.asOf), ct = d => d.toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: '2-digit' });
  if (!(at >= last)) bad.push(`live.asOf (${isNaN(at) ? 'missing' : ct(new Date(at))}) is older than the Week ${L0.week} game that kicked off ${ct(last)}: refresh live.scores, playerPoints and asOf from Yahoo before pushing.`);
}
if (LW && !S.nfl?.[LW]) warn.push(`No nfl[${LW}] (ESPN schedule): kickoff times and bye alerts fall back to Sunday noon / Monday night.`);
if (st.maxOk === false) warn.push('Some final weeks have no box score, so Max PF and bench points are blank.');
// Booth lines run in schedule order: line i is about matchup i.
for (const key of ['booth', 'boothSnf', 'boothPreview']) for (const [w, lines] of Object.entries(S[key] || {})) lines.forEach(([m], i) => {
  const pair = S.schedule[w]?.[i];
  if (!pair) bad.push(`${key}[${w}] line ${i + 1} (${m}) has no matchup ${i + 1}.`);
  else if (!pair.includes(m)) bad.push(`${key}[${w}] line ${i + 1} is tagged ${m} but matchup ${i + 1} is ${pair.join(' vs ')}.`);
});
// Parlays: unique links, legs with a readable kickoff and a game this week, and a price.
// Games compare on their teams (nflKey), since weeks spell Washington WSH or WAS.
const matchupKey = g => { const m = String(g || '').match(/·\s*(\S+)\s*@\s*(\S+)/); return m ? nflKey(m[1]) + '@' + nflKey(m[2]) : null; };
for (const [w, list] of Object.entries(S.parlays || {})) {
  const slugs = list.map(p => ticketSlug(w, p));
  slugs.forEach((s, i) => { if (slugs.indexOf(s) != i) bad.push(`Two week ${w} tickets share the link ${s}.`); });
  for (const p of list) {
    for (const l of p.legs) {
      if (!kickoffAt(S, +w, l.game)) bad.push(`${ticketSlug(w, p)}: leg "${l.text}" has no readable kickoff ("${l.game}").`);
      else if (S.nfl?.[w] && !S.nfl[w].games.some(g => matchupKey(g) == matchupKey(l.game)) && / · /.test(l.game)) warn.push(`${ticketSlug(w, p)}: "${l.game}" isn't in nfl[${w}].`);
      if (!['open', 'hit', 'miss', 'push', undefined].includes(l.status)) bad.push(`${ticketSlug(w, p)}: leg "${l.text}" has status "${l.status}".`);
      if (l.fair != null && !(typeof l.fair == 'number' && l.fair > 0 && l.fair < 1)) bad.push(`${ticketSlug(w, p)}: leg "${l.text}" has fair ${l.fair} (a chance between 0 and 1).`);
      if (l.ladder != null && (l.type != 'td' || !Array.isArray(l.ladder) || l.ladder.length < 2 || l.ladder.some(o => impliedProb(o) == null))) bad.push(`${ticketSlug(w, p)}: leg "${l.text}" has a bad ladder (a TD leg's 1+, 2+ and 3+ TD prices).`);
      if (l.vs != null && impliedProb(l.vs) == null) bad.push(`${ticketSlug(w, p)}: leg "${l.text}" has an unreadable vs price "${l.vs}".`);
    }
    const ps = parlayState(p);
    if (!ps.priced) warn.push(`${ticketSlug(w, p)} isn't fully priced.`);
    const fr = parlayFair(p);
    if (fr && !(fr.edge > 0 && fr.edge < 0.5)) warn.push(`${ticketSlug(w, p)}: book edge ${Math.round(fr.edge * 100)}% looks wrong; check the vs prices.`);
    if (p.request && !p.requestAt) warn.push(`${ticketSlug(w, p)} was built for ${p.request}'s request but has no requestAt.`);
  }
}
// Rosters: the live week's lineups name only known managers.
for (const t of rosters.teams) if (!MGR.includes(t.name)) bad.push(`Roster file has an unknown team "${t.name}".`);

// What the site will show.
const out = [];
const ST = [...st.rows].sort(byStandings);
out.push('Standings: ' + ST.map((r, i) => `${i + 1}. ${r.m} ${r.w}–${r.l}`).join(', '));
// Win odds for the live week's matchups (Post-SNF lines quote these), and the Booth's picks.
const MO = matchupOdds(S, RL);
if (MO) out.push(`Win odds, Week ${LW}: ` + MO.map(o => `${o.a} ${oddsPct(o.pa)}–${oddsPct(1 - o.pa)} ${o.b}`).join(', ')
  + (RL?.espn?.week == LW ? ` (Yahoo and ESPN projections averaged; ESPN read ${new Date(RL.espn.asOf).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: '2-digit' })})` : ' (Yahoo projections only: run node scripts/espn-proj.mjs)'));
for (const [w, picks] of Object.entries(S.boothPicks || {})) (picks || []).forEach((p, i) => {
  const pair = S.schedule[w]?.[i];
  if (!pair) bad.push(`boothPicks[${w}][${i}] has no matchup.`);
  else if (!pair.includes(p?.[0])) bad.push(`boothPicks[${w}][${i}] picks ${p?.[0]}, who isn't in ${pair.join(' vs ')}.`);
  else if (!(p[1] >= 1 && p[1] <= 99)) bad.push(`boothPicks[${w}][${i}]: the win % should be 1–99, not ${p[1]}.`);
});
{ const R = boothPickRecord(S), open = Object.entries(S.boothPicks || {}).filter(([w]) => +w > NF).flatMap(([w, p]) => p.map(x => `W${w} ${x[0]} ${x[1]}%`));
  if (R.graded.length || open.length) out.push(`Booth picks: ${R.w}–${R.l} graded${open.length ? ' · open: ' + open.join(', ') : ''}`); }
// Jerger's expert picks (a name per matchup) and the chat's power rankings (chatRanks: who wrote them, all ten managers once each).
for (const [w, picks] of Object.entries(S.expertPicks || {})) (picks || []).forEach((p, i) => {
  const pair = S.schedule[w]?.[i];
  if (!pair) bad.push(`expertPicks[${w}][${i}]: Week ${w} has no matchup ${i + 1}.`);
  else if (!pair.includes(p)) bad.push(`expertPicks[${w}][${i}] picks ${p}, who isn't in ${pair.join(' vs ')}.`);
});
{ const R = expertPickRecord(S); if (R.graded.length) out.push(`Jerger's experts: ${R.w}–${R.l} graded`); }
if (S.tristanRanks) bad.push('tristanRanks is now chatRanks: { week: { by, order } }.');
for (const [w, r] of Object.entries(S.chatRanks || {})) {
  const all = S.managers.map(x => x.m), order = r?.order || [];
  if (!all.includes(r?.by)) bad.push(`chatRanks[${w}].by should be a manager, not ${r?.by}.`);
  if (order.length != all.length || all.some(m => !order.includes(m))) bad.push(`chatRanks[${w}].order must list all ${all.length} managers once each.`);
}
// Playoff odds as the site shows them (to check odds quoted in Booth lines against).
const OD = playoffOdds(S, { rosters: RL });
if (!OD) warn.push(`No playoff odds: the schedule needs every week through ${S.regularSeasonWeeks}.`);
else out.push('Playoff odds (playoffs/bye/toilet): ' + Object.entries(OD.teams).sort((a, b) => b[1].playoffs - a[1].playoffs).map(([m, o]) => `${m} ${raceText(o, 'playoffs', !OD.weeksLeft)}/${raceText(o, 'bye', !OD.weeksLeft)}/${raceText(o, 'toilet', !OD.weeksLeft)}`).join(', '));
if (OD?.swingWeek) out.push(`Playoff odds by team (Week ${OD.swingWeek} win/loss · by final record · other games, playoff odds if the first-named wins/loses):` + Object.entries(OD.teams).filter(([, o]) => o.playoffsSure == null).map(([m, o]) => `
  ${m}: ${oddsPct(o.ifWin)}/${oddsPct(o.ifLose)} · ${o.records.filter(r => r.share >= 0.01).map(r => `${r.w}–${r.l} ${oddsPct(r.in)}`).join(', ')} · ${o.root.slice(0, 3).map(r => `${r.a} v ${r.b} ${oddsPct(r.inA)}/${oddsPct(r.inB)}`).join(', ')}`).join(''));
// Roster strength that jumped 15+ points in its latest week with no add, drop or trade behind it (rosterJumps;
// Matt, Dec 20, 2026): the playoff odds lean on it, so a stale lineup or a bad projection read moves them.
for (const j of rosterJumps(S0, S0.rosterProj, tx)) warn.push(`Roster strength: ${j.m} went ${j.from} → ${j.to} in Week ${j.w} with no moves since Week ${j.w - 1}. Check the rosters file and projections (scripts/roster-strength.mjs).`);
// Title odds once the seeds are set (bracketOdds): the bracket played out, as the Playoffs view shows them.
{ const BO = bracketOdds(S, { rosters: RL }); if (BO) out.push(`Title odds (semis/final/title · Toilet Bowl King)${BO.live ? ', Week ' + BO.liveWeek + ' live' : ''}: ` + Object.entries(BO.teams).sort((a, b) => b[1].title - a[1].title || a[1].king - b[1].king)
  .map(([m, o]) => o.alive || o.final == 1 ? `${m} ${o.semis == 1 ? "In" : oddsPct(o.semis)}/${o.final == 1 ? "In" : oddsPct(o.final)}/${o.title == 1 ? "Champion" : oddsPct(o.title)}` : `${m} ${o.king == 1 && BO.king == m ? 'Toilet Bowl King' : o.kingOut ? 'out' : 'King ' + oddsPct(o.king)}`).join(', ')); }
const SCN = playoffScenarios(S);
if (SCN) out.push(`Playoff scenarios (a win or loss means Week ${SCN.week}):` + Object.entries(SCN.teams).map(([m, t]) => `
  ${m}: ${t.lines.join(' ')}`).join(''));
const AW = seasonAwards(S, scores, { tx });
if (AW) out.push(`Season awards (through Week ${AW.through}):` + AW.awards.map(a => `
  ${a.title}: ${a.m}, ${a.value} ${a.unit}. ${a.line}${a.next ? ` Next: ${a.next.m}, ${a.next.value}${a.next.w ? ` (Week ${a.next.w})` : ''}.` : ''}`).join(''));
const pts = (n, w) => pointsOf(S, scores, n, w);
out.push('Wire, this week: ' + wireOf(S, tx, pts, 'week').line);
out.push('Wire, season:    ' + wireOf(S, tx, pts, 'season').line);
// Lineup alerts, with the week and the read they came from (Dec 31, 2026: they printed nothing when every lineup
// was fine, and the rosters file says Week 14 all through the playoffs, so a run couldn't tell they were on
// Week 17). Only teams with a game that week count. In the playoffs every lineup has to come from Yahoo.
if (LW) {
  const games = (S.schedule[LW] || []).flat(), inBox = m => [L, Y].some(d => d?.weeks?.[LW]?.box?.[m]);
  const behind = !Y?.weeks && !L?.weeks && NF >= R, missing = LW > R ? games.filter(m => !inBox(m)) : [];
  if (behind) warn.push(`Lineup alerts NOT checked: Yahoo couldn’t be read, and the rosters file stops at Week ${rosters.week}. Check the lineups in Yahoo or run this again.`);
  else {
    if (missing.length) warn.push(`Lineup alerts NOT checked for ${missing.join(', ')}: Yahoo sent no Week ${LW} lineup. Check them in Yahoo or run this again.`);
    const alerts = [];
    for (const t of RL.teams) {
      if (!games.includes(t.name) || missing.includes(t.name)) continue;
      const { bye, out: o, empty, noProj } = lineupIssues(S, t.players.filter(p => p.slot == 'starter'), LW, S.live.playerPoints || {});
      const bits = [...bye.map(p => p.name + ' on bye'), ...o.map(p => p.name + ' Out'), ...(empty.length ? [empty.length + ' empty'] : []), ...(RL.week == LW ? noProj.map(p => p.name + ' no projection (Yahoo or ESPN)') : [])];
      if (bits.length) alerts.push(`Alert, ${t.name}: ${bits.join(', ')}`);
    }
    const read = new Date(RL.asOf).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: '2-digit' });
    out.push(`Lineup alerts, Week ${LW} (${games.length - missing.length} teams, lineups read ${read} CT): ${alerts.length || 'none'}`, ...alerts);
  }
}
for (const p of S.parlays?.[LW] || []) { const s = parlayState(p); const f = parlayFair(p); out.push(`Ticket ${ticketSlug(LW, p)}: ${s.status}${s.priced ? ' ' + toAmerican(s.dec) : ''}${f ? ` (fair ${f.est ? '~' : ''}${toAmerican(f.dec)}${f.est ? ' est.' : ''}, book edge ${(f.edge * 100).toFixed(1)}%)` : ''}`); }

console.log(out.join('\n'));
if (warn.length) console.log('\n' + warn.map(x => '! ' + x).join('\n'));
if (bad.length) { console.log('\n' + bad.map(x => '✗ ' + x).join('\n')); process.exit(1); }
console.log('\nOK: data/season.js checks out.');
// Then the built page itself, in a headless browser (scripts/smoke.mjs): a script error in the
// bundle passes every data check above and still takes the site down. --no-smoke skips it.
if (!process.argv.includes('--no-smoke')) {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  process.exit(spawnSync(process.execPath, [fileURLToPath(new URL('./smoke.mjs', import.meta.url))], { stdio: 'inherit' }).status ?? 1);
}
