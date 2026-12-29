// One copy of the league math, used by the site and the server so they can't drift apart.
//   Server: api/* import it like any module.
//   Site: build.cjs pastes it into src/logic.js at /*SHARED*/ (dropping the `export`s), so the
//   names below are globals there. Keep it pure: no imports, no window, no fetch, and no names
//   that src/logic.js also declares.
// Every function takes the season data (data/season.js, after mergeYahoo) it needs.

// ---- Time: everything is US Central ----
export const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
// Days from the week's Thursday. A Wednesday game (the opener, Christmas) is the day before it.
const KICK_DAYS = { Wed: -1, Thu: 0, Fri: 1, Sat: 2, Sun: 3, Mon: 4, Tue: 5 };
// Central Daylight Time from the second Sunday of March until the first Sunday of November
// (month 0-based), so the January weeks (17 and 18) are Standard Time.
const nthSun = (y, mo, n) => 1 + ((7 - new Date(Date.UTC(y, mo, 1)).getUTCDay()) % 7) + 7 * (n - 1);
const isCDT = (y, mo, d) => (mo > 2 && mo < 10) || (mo == 2 && d >= nthSun(y, 2, 2)) || (mo == 10 && d < nthSun(y, 10, 1));
// A game's kickoff as a Date, from its day and Central time ('Sun 12:00 PM · CHI @ GB'),
// counted from that week's Thursday.
export function kickoffAt(season, week, game) {
  const m = String(game || '').match(/^(Thu|Fri|Sat|Sun|Mon|Tue|Wed)\s+(\d{1,2}):(\d{2})\s*(AM|PM)/);
  if (!m || !season?.week1Thursday) return null;
  const d = new Date(season.week1Thursday + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 7 * (week - 1) + KICK_DAYS[m[1]]);
  const h = (+m[2] % 12) + (m[4] == 'PM' ? 12 : 0), ymd = d.toISOString().slice(0, 10);
  return new Date(`${ymd}T${String(h).padStart(2, '0')}:${m[3]}:00${isCDT(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) ? '-05:00' : '-06:00'}`);
}
// A transaction time ("Oct 9, 1:39 pm", Central) as a Date, wherever the code runs. Yahoo leaves
// the year off, so January to June moves belong to the year after the season's.
export function parseCT(s, year) {
  const m = String(s || '').match(/(\w+) (\d+), (\d+):(\d+) (am|pm)/);
  if (!m) return new Date(Date.UTC(year, 8, 1));
  let h = +m[3] % 12; if (m[5] == 'pm') h += 12;
  const mo = MON[m[1]], d = +m[2], y = mo < 6 ? year + 1 : year;
  return new Date(Date.UTC(y, mo, d, h + (isCDT(y, mo, d) ? 5 : 6), +m[4]));
}
// When a week is over: its last kickoff (Monday night when the schedule isn't on file) plus 3.5 hours.
export function weekEndAt(season, w) {
  const ks = (season.nfl?.[w]?.games || []).map(g => kickoffAt(season, w, g)?.getTime()).filter(Boolean);
  return new Date((ks.length ? Math.max(...ks) : kickoffAt(season, w, 'Mon 7:15 PM').getTime()) + 3.5 * 36e5);
}
// The NFL regular season's weeks: the fantasy playoffs (15 to 17) run past regularSeasonWeeks.
const NFL_WEEKS = 18;
// The fantasy week a moment falls in, and when it started (the end of the week before).
export function fantasyWeekAt(season, now = Date.now()) {
  let wk = 1; while (wk < NFL_WEEKS && now >= weekEndAt(season, wk).getTime()) wk++;
  return { wk, start: wk > 1 ? weekEndAt(season, wk - 1) : new Date(Date.UTC(season.year, 7, 1)) };
}
// Game days, for polling: a Central day with a kickoff in this fantasy week or the last one,
// until 2 AM the next morning. Weeks without a schedule on file use the usual Thursday,
// Sunday and Monday slots; weeks 15 to 17 add Saturdays, and Christmas can fall on any day.
const USUAL_KICKS = ['Thu 7:15 PM', 'Sun 8:30 AM', 'Sun 12:00 PM', 'Sun 3:25 PM', 'Sun 7:20 PM', 'Mon 7:15 PM'];
const kickoffsAround = (season, now) => { const { wk } = fantasyWeekAt(season, now);
  return [wk - 1, wk].filter(w => w >= 1).flatMap(w => (season.nfl?.[w]?.games?.length ? season.nfl[w].games : USUAL_KICKS).map(g => kickoffAt(season, w, g)?.getTime()).filter(Boolean)); };
const ctDay = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
export function isGameDay(season, now = Date.now()) {
  const today = ctDay(now - 2 * 36e5);
  return kickoffsAround(season, now).some(k => ctDay(k) == today);
}
// Game time, for the server's Yahoo refresh: 15 minutes before a kickoff until 5 hours after it.
export const isGameTime = (season, now = Date.now()) => kickoffsAround(season, now).some(k => now >= k - 15 * 6e4 && now < k + 5 * 36e5);

// ---- NFL schedule: a team's game this week, and byes ----
// Roster files spell a few teams differently (Was/WSH, Jac/JAX), so compare normalized.
const NFL_ALIAS = { WSH: 'WAS', JAC: 'JAX', LA: 'LAR' };
export const nflKey = t => { const u = String(t || '').toUpperCase(); return NFL_ALIAS[u] || u; };
export const nflGameOf = (season, team, wk) => (season?.nfl?.[wk]?.games || []).find(g => { const m = g.match(/·\s*(\S+)\s*@\s*(\S+)/); return m && [nflKey(m[1]), nflKey(m[2])].includes(nflKey(team)); }) || null;
export const onByeOf = (season, team, wk) => (season?.nfl?.[wk]?.byes || []).map(nflKey).includes(nflKey(team));

// ---- Names ----
export const lastName = n => { const w = String(n || '').split(' ').filter(x => !/^(Jr\.?|Sr\.?|II|III|IV)$/.test(x)); return w.length > 1 ? w.slice(1).join(' ') : w[0] || ''; };
export const slugOf = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// A ticket's link and tails key: 'w5-ground-and-pound' (id, else title, else owner).
export const ticketSlug = (wk, p) => `w${wk}-` + slugOf(p.id ?? p.title ?? p.owner);

// ---- Parlays ----
export const toDecimal = o => { const n = parseFloat(o); return isNaN(n) || n == 0 ? null : n > 0 ? 1 + n / 100 : 1 + 100 / -n; };
export const toAmerican = d => d >= 2 ? '+' + Math.round((d - 1) * 100) : '−' + Math.round(100 / (d - 1));
// The book's implied chance of a leg hitting (includes the book's cut).
export const impliedProb = o => { const n = parseFloat(o); return isNaN(n) || n == 0 ? null : n > 0 ? 100 / (n + 100) : -n / (-n + 100); };
export const pct = x => x < 0.1 ? (Math.max(x, 0.001) * 100).toFixed(1) + '%' : Math.round(x * 100) + '%';
// The priced pieces of a ticket, multiplied together for the parlay odds: one per same-game
// group (legs with sgp: n, priced by p.sgps[n - 1]) plus one per other leg. A pushed leg
// (status 'push': a moneyline that ended in a tie) is voided, so it drops out, as the book does.
export function parlayParts(p) {
  const parts = [], seen = new Set();
  for (const l of p.legs) {
    if (l.status == 'push' && !l.sgp) continue;
    if (l.sgp) { if (!seen.has(l.sgp)) { seen.add(l.sgp); parts.push(p.sgps?.[l.sgp - 1] ?? null); } }
    else parts.push(l.odds ?? null);
  }
  return parts;
}
// A ticket's state from its legs (any miss = BUSTED, all hit = CASHED, else OPEN) and its price.
// A ticket-level price (the book's, for the whole slip) overrides the leg math.
export function parlayState(p) {
  const st = p.legs.map(l => l.status || 'open');
  const live = st.filter(s => s != 'push');
  const status = st.includes('miss') ? 'BUSTED' : live.length && live.every(s => s == 'hit') ? 'CASHED' : 'OPEN';
  if (toDecimal(p.odds)) return { status, priced: true, dec: toDecimal(p.odds) };
  const decs = parlayParts(p).map(toDecimal), priced = decs.length > 0 && decs.every(d => d != null);
  return { status, priced, dec: priced ? decs.reduce((a, b) => a * b, 1) : null };
}
// Odds-implied chance a ticket still cashes: legs that hit count as done, any miss is 0.
// A same-game group (or a ticket-level price) with some legs in is split evenly across its
// legs, so it's a rough number. Book prices include the vig, so it runs a little high.
export function hitChance(p) {
  const st = l => l.status || 'open';
  if (p.legs.some(l => st(l) == 'miss')) return 0;
  const groups = [];
  if (toDecimal(p.odds)) groups.push({ odds: p.odds, legs: p.legs });
  else {
    const by = new Map();
    for (const l of p.legs) {
      if (!l.sgp) { groups.push({ odds: l.odds, legs: [l] }); continue; }
      if (!by.has(l.sgp)) by.set(l.sgp, { odds: p.sgps?.[l.sgp - 1], legs: [] });
      by.get(l.sgp).legs.push(l);
    }
    groups.push(...by.values());
  }
  let prob = 1;
  for (const g of groups) {
    const open = g.legs.filter(l => st(l) == 'open').length;
    if (!open) continue;
    const ip = impliedProb(g.odds);
    if (ip == null) return null;
    prob *= Math.pow(ip, open / g.legs.length);
  }
  return prob;
}
// A leg's no-vig chance: `fair` as given (a probability), or worked out from `vs`, the other
// side's price, by taking the book's cut out proportionally: p = imp(a) / (imp(a) + imp(b)).
export function fairProb(l) {
  if (typeof l.fair == 'number') return l.fair > 0 && l.fair < 1 ? l.fair : null;
  const a = impliedProb(l.odds), b = impliedProb(l.vs);
  if (a != null && b != null) return a / (a + b);
  return ladderProb(l);
}
// The one estimate (Matt, Oct 18, 2026): a TD leg has no No side, so its fair chance is estimated from
// the book's own TD ladder, `ladder: ['-190', '+285', '+1100']` (1+, 2+, 3+ TDs, same book and pull).
// TDs follow a Poisson count, so the ratio of the 2+ price to the 1+ price fixes the scoring rate λ
// whatever the cut (assumed the same share on both rungs); the leg's fair chance is P(count ≥ n | λ).
const poissonAtLeast = (lam, n) => { let s = 0, t = Math.exp(-lam); for (let i = 0; i < n; i++) { s += t; t *= lam / (i + 1); } return 1 - s; };
export function ladderProb(l) {
  if (l.type != 'td' || !Array.isArray(l.ladder)) return null;
  const q1 = impliedProb(l.ladder[0]), q2 = impliedProb(l.ladder[1]);
  if (q1 == null || q2 == null || !(q2 < q1)) return null;
  const ratio = q2 / q1;
  let lo = 0.01, hi = 6; // P(≥2)/P(≥1) rises with λ
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; poissonAtLeast(m, 2) / poissonAtLeast(m, 1) < ratio ? lo = m : hi = m; }
  return poissonAtLeast((lo + hi) / 2, l.count || 1);
}
// A ticket's fair (no-vig) price and the book's edge on it: fair decimal = 1 / Πp, edge = 1 − dec × Πp.
// Null unless every priced leg has a fair value (anytime TDs usually don't: DraftKings only offers
// Yes; a TD leg with its `ladder` gets an estimate), and for book-priced tickets and same-game groups,
// which have no other side to compare. est is true when a ladder estimate went in, and the site then
// shows "fair ~+X (est.) · book edge ~Y%".
export function parlayFair(p) {
  if (toDecimal(p.odds) || p.legs.some(l => l.sgp)) return null;
  const { priced, dec } = parlayState(p);
  if (!priced) return null;
  let prob = 1, est = false;
  for (const l of p.legs) {
    if (l.status == 'push') continue;
    const f = fairProb(l);
    if (f == null) return null;
    if (typeof l.fair != 'number' && l.vs == null) est = true; // from a TD ladder
    prob *= f;
  }
  return { dec: 1 / prob, prob, edge: 1 - dec * prob, est };
}
// Everyone on a ticket (placedBy, tailers, "I'm on it" taps), minus anyone who said they didn't bet it.
export const onTicket = (p, taps = [], passes = []) => [...new Set([...(p.placedBy || []), ...(p.tailers || []), ...taps])].filter(m => !passes.includes(m));

// ---- Season stats ----
// Max PF: the best legal lineup each final week from that week's starters + bench (IR can't
// start). Filling the fixed slots with the top scorers at each position, then the FLEX with the
// best remaining RB/WR/TE, is optimal for this lineup shape. Rows are [slot, name, nfl, pos, pts, proj].
const LINEUP = ['QB', 'RB', 'RB', 'WR', 'WR', 'TE', 'K', 'DEF'], FLEX_POS = ['RB', 'WR', 'TE'];
export function optimalLineup(players) {
  const pool = players.filter(p => p[0] != 'IR').map(p => ({ pos: p[3], pts: p[4] })).sort((a, b) => b.pts - a.pts);
  const take = ok => { const i = pool.findIndex(p => ok(p.pos)); return i < 0 ? 0 : pool.splice(i, 1)[0].pts; };
  return LINEUP.reduce((t, slot) => t + take(pos => pos == slot), 0) + take(pos => FLEX_POS.includes(pos));
}
// Record, points, expected wins (xW: each week's score ranked against the whole league) and luck
// (W − xW) per manager through the final weeks; max is null unless every week's box score is there.
export function seasonStats(season, box) {
  const MGR = season.managers.map(x => x.m), SC = season.scores, PAIRS = season.schedule;
  const NF = Math.max(0, ...MGR.map(m => (SC[m] || []).length));
  const opp = (m, w) => { const p = (PAIRS[w] || []).find(p => p.includes(m)); return p ? (p[0] == m ? p[1] : p[0]) : null; };
  const rows = MGR.map(m => {
    let w = 0, l = 0, pf = 0, pa = 0, xw = 0, max = 0;
    for (let i = 1; i <= NF; i++) {
      const o = opp(m, i); if (!o) continue;
      const s = SC[m][i - 1];
      pf += s; pa += SC[o][i - 1];
      s > SC[o][i - 1] ? w++ : l++;
      xw += MGR.filter(x => x != m && SC[x][i - 1] < s).length / (MGR.length - 1);
      const bx = box?.weeks?.[i]?.[m];
      max = max == null || !bx ? null : max + optimalLineup([...bx.starters, ...bx.bench]);
    }
    const mg = season.managers.find(x => x.m == m);
    return { m, init: mg.init, hue: mg.hue, w, l, pf, pa, xw, luck: Math.round((w - xw) * 100) / 100, max };
  });
  return { NF, rows, maxOk: rows.every(r => r.max != null) };
}
// A points-against rank (1 = fewest of n) in words: "3rd fewest", or "2nd most" for the top half,
// since allowing a lot is the story there (Matt, Nov 10, 2026). ord turns 2 into "2nd".
export const paRankLabel = (rank, n, ord) => rank == 1 ? 'fewest in league' : rank == n ? 'most in league' : rank > n / 2 ? ord(n + 1 - rank) + ' most' : ord(rank) + ' fewest';
// Points for vs against scatter (the Season tab and its share card). Each dot carries its luck
// number underneath, so a dot's footprint is a box DX wide and DY tall (fractions of the plot).
// spreadDots nudges boxes apart until none overlap (the old round test let a neighbour sit on a
// number), and keeps any dot above or below a corner label (the outer xSpan of the width) at least
// top / bottom away from that edge. scatterPad is the room to add above and below the PA range so
// the highest and lowest dots clear those labels at their true positions (Matt, Nov 15, 2026).
export function spreadDots(pts, DX, DY, { xSpan = 0, top = 0, bottom = 0 } = {}) {
  for (let it = 0; it < 120; it++) {
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j], dx = b.x - a.x, dy = b.y - a.y, ox = DX - Math.abs(dx), oy = DY - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      if (ox / DX <= oy / DY) { const s = dx >= 0 ? 1 : -1; a.x -= s * ox / 2; b.x += s * ox / 2; }
      else { const s = dy >= 0 ? 1 : -1; a.y -= s * oy / 2; b.y += s * oy / 2; }
    }
    for (const p of pts) if (p.x < xSpan || p.x > 1 - xSpan) p.y = Math.min(1 - bottom, Math.max(top, p.y));
  }
  return pts;
}
export const scatterPad = (range, keep, min = 45) => Math.max(min, Math.ceil(keep * range / (1 - 2 * keep) / 5) * 5);
// Standings order: wins, then points for.
export const byStandings = (a, b) => b.w - a.w || b.pf - a.pf;
// The league's week-to-week spread: how far a team's weekly score lands from its own average
// (pooled standard deviation through week W0; 25 before there's enough to go on).
export function weeklySpread(season, W0) {
  const MGR = season.managers.map(x => x.m), SC = season.scores;
  let ss = 0, n = 0;
  for (const m of MGR) { const s = SC[m].slice(0, W0), mu = s.reduce((t, x) => t + x, 0) / (s.length || 1); for (const x of s) { ss += (x - mu) ** 2; n++; } }
  return n > MGR.length ? Math.sqrt(ss / (n - MGR.length)) : 25;
}
// Playoff odds: the rest of the regular season played out `sims` times. A team's weekly score is
// drawn around its average, pulled toward the league average as if it had played `shrink` more weeks
// at the league average (halfway after five weeks, less as the season goes on), with the league's
// week-to-week spread. The live week starts from Yahoo's projection, and its spread shrinks as points
// come in. Seeds go by wins, then points for, like the standings; the top `playoffTeams` make it and
// the seeds that skip the first round (two of six) get a bye. A fixed seed makes every run give the
// same numbers, so the site, link previews and check.js agree. `through` (default: every final week)
// with live: false gives the odds as they stood after an earlier week, for the change since then.
// Two refinements (Matt, Nov 8, 2026), both on by default, off with roster: false / spread: false:
// - Roster strength: the average is blended with what the roster projects to score now
//   (season.rosterProj[W0 + 1], from scripts/roster-strength.mjs, centered on the league average),
//   weighted 40% plus 2 points a week (56% after Week 8, at most 70%), so a trade or a season-ending
//   injury moves the odds that day. Without rosterProj for that week, the average alone.
// - Unknown strength: each simulated season draws every team's true level once, around its average,
//   with the uncertainty its weeks so far leave (the weekly spread over √(weeks + shrink)); the weeks
//   are then rolled around that. One run's teams are hot or cold all season, as real ones are, so the
//   far ends (>99%, <1%) come in a little less sure. The live week stays on Yahoo's projection.
// With `rosters` (the live week's rosters file), the live week is counted the way the win odds count
// it (liveSides; Matt, Nov 17, 2026): Yahoo's and ESPN's projections averaged, Q and D starters marked
// down, and a bye, Out or empty slot filled from the bench, so a lineup nobody has set yet doesn't
// drag a team's odds down.
// Each team also gets (Matt, Nov 17, 2026): `records`, how often it finishes on each record and how
// often that record makes the playoffs ([{ w, l, share, in }], most wins first), and `root`, the other
// games of the next week with its playoff odds under each result ([{ a, b, inA, inB }], biggest gap first).
// Returns null when a week left to play has no schedule.
// What the playoff odds’ ± compares against (Matt, Dec 6, 2026): once the live week has points on the
// board, the odds after the last final week with the live week simulated, so ± is this week’s movement alone;
// before that (and after a final), the odds a week earlier, so ± is last week’s result. null in Week 1.
export function oddsBase(season, NF) {
  const L = season.live, started = !!L && L.week == NF + 1 && (Object.keys(L.playerPoints || {}).length > 0 || Object.values(L.scores || {}).some(s => s[0] > 0));
  return started ? { through: NF, live: false, thisWeek: true } : NF > 1 ? { through: NF - 1, live: false, thisWeek: false } : null;
}
export function playoffOdds(season, { through, live = true, sims = 20000, shrink = 5, roster = true, spread = true, rosters = null, now = Date.now(), edge = 1 } = {}) {
  const MGR = season.managers.map(x => x.m), SC = season.scores, PAIRS = season.schedule || {};
  const NF = Math.max(0, ...MGR.map(m => (SC[m] || []).length)), W0 = Math.min(through ?? NF, NF), R = season.regularSeasonWeeks || 14;
  const P = season.playoffTeams || 6, byes = Math.max(0, 2 ** Math.ceil(Math.log2(P)) - P), N = MGR.length;
  for (let w = W0 + 1; w <= R; w++) if (!PAIRS[w]) return null;
  // Record and points through week W0.
  const wins = Object.fromEntries(MGR.map(m => [m, 0])), pf = Object.fromEntries(MGR.map(m => [m, 0]));
  for (let w = 1; w <= W0; w++) for (const [a, b] of PAIRS[w] || []) {
    const sa = SC[a][w - 1], sb = SC[b][w - 1]; pf[a] += sa; pf[b] += sb;
    if (sa > sb) wins[a]++; else if (sb > sa) wins[b]++; else { wins[a] += 0.5; wins[b] += 0.5; }
  }
  // Each team's expected weekly score, and the league's week-to-week spread around team averages.
  const all = MGR.flatMap(m => SC[m].slice(0, W0)), lg = all.length ? all.reduce((s, x) => s + x, 0) / all.length : 110;
  const avg = Object.fromEntries(MGR.map(m => { const s = SC[m].slice(0, W0); return [m, (s.reduce((t, x) => t + x, 0) + shrink * lg) / (s.length + shrink)]; }));
  const RP = roster ? season.rosterProj?.[W0 + 1] : null;
  if (RP && MGR.every(m => RP[m] > 0)) {
    const a = Math.min(0.7, 0.4 + 0.02 * W0), mu = MGR.reduce((t, m) => t + RP[m], 0) / N;
    for (const m of MGR) avg[m] = (1 - a) * avg[m] + a * (RP[m] - mu + lg);
  }
  // edge scales how far each team sits from the league average in the weeks after the live one (1 = as
  // measured, 0 = every such game a coin flip); for testing how much team strength should count weeks ahead.
  if (edge != 1) for (const m of MGR) avg[m] = lg + edge * (avg[m] - lg);
  const sd = weeklySpread(season, W0), tau = spread ? edge * sd / Math.sqrt(W0 + shrink) : 0;
  // The live week (the one right after W0) from Yahoo: points so far plus the rest of the projection.
  const LV = live && W0 < R && season.live?.week == W0 + 1 && season.live.scores ? season.live.scores : null;
  const SIDES = LV && rosters ? liveSides(season, rosters, now) : null;
  const wk = {};
  for (let w = W0 + 1; w <= R; w++) wk[w] = Object.fromEntries(MGR.map(m => {
    const s = LV && w == W0 + 1 ? LV[m] : null;
    if (!s || !(s[1] > 0)) return [m, [avg[m], sd]];
    const x = SIDES?.[m];
    if (x) return [m, [x.proj, Math.sqrt(sd * sd * x.left + x.iv)]];
    const left = Math.max(0, s[1] - (s[0] || 0)) / s[1];
    return [m, [s[1], sd * Math.sqrt(left)]];
  }));
  // Seeded random numbers (mulberry32) and normal draws (Box-Muller).
  let seed = 9 + W0 * 7919 + (LV ? Math.round(MGR.reduce((t, m) => t + LV[m][0] * 100 + (SIDES?.[m]?.proj ?? LV[m][1]), 0)) : 0);
  const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const draw = (mu, s) => s ? mu + s * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()) : mu;
  const out = Object.fromEntries(MGR.map(m => [m, { playoffs: 0, bye: 0, top: 0, last: 0, toilet: 0, wins: 0 }]));
  // The swing (Matt, Oct 31, 2026): playoff odds in the runs where a team wins its next game (the first
  // week simulated, W0 + 1) and in the runs where it loses.
  const S1 = W0 < R ? W0 + 1 : null, sw = Object.fromEntries(MGR.map(m => [m, { w: 0, wIn: 0, l: 0, lIn: 0 }]));
  // By final record, and by who won each of the next week's games.
  const G1 = S1 ? PAIRS[S1] : [], recs = Object.fromEntries(MGR.map(m => [m, {}])), rootT = Object.fromEntries(MGR.map(m => [m, G1.map(() => [0, 0, 0, 0])]));
  for (let i = 0; i < sims; i++) {
    const W = { ...wins }, F = { ...pf }, first = {}, lvl = Object.fromEntries(MGR.map(m => [m, draw(0, tau)]));
    for (let w = W0 + 1; w <= R; w++) for (const [a, b] of PAIRS[w]) {
      const live1 = LV && w == W0 + 1, sa = draw(...wk[w][a]) + (live1 ? 0 : lvl[a]), sb = draw(...wk[w][b]) + (live1 ? 0 : lvl[b]); F[a] += sa; F[b] += sb;
      if (sa > sb) W[a]++; else if (sb > sa) W[b]++; else { W[a] += 0.5; W[b] += 0.5; }
      if (w == S1 && sa != sb) { first[a] = sa > sb; first[b] = sb > sa; }
    }
    const order = MGR.map(m => ({ m, w: W[m], pf: F[m] })).sort(byStandings);
    // The Toilet Bowl King (Matt, Dec 6, 2026): seeds 7–10 play Week 16 (7 v 10, 8 v 9), the losers meet in
    // Week 17, and that game's loser finishes 10th. Each game at the teams' regular-season level, a tie to
    // the higher seed. Without exactly four teams below the line, 10th in the standings stands in.
    const tb = order.slice(P).map(r => r.m);
    if (tb.length == 4) {
      const lose = (hi, lo) => draw(avg[hi], sd) + lvl[hi] >= draw(avg[lo], sd) + lvl[lo] ? lo : hi;
      const l1 = lose(tb[0], tb[3]), l2 = lose(tb[1], tb[2]), [hi, lo] = tb.indexOf(l1) < tb.indexOf(l2) ? [l1, l2] : [l2, l1];
      out[lose(hi, lo)].toilet++;
    } else out[order[N - 1].m].toilet++;
    order.forEach((r, k) => { const o = out[r.m], s = sw[r.m]; o.wins += W[r.m];
      const rc = recs[r.m][W[r.m]] ||= [0, 0]; rc[0]++; if (k < P) rc[1]++;
      G1.forEach(([a], g) => { if (first[a] == null) return; const t = rootT[r.m][g], j = first[a] ? 0 : 2; t[j]++; if (k < P) t[j + 1]++; }); if (k < P) o.playoffs++; if (k < byes) o.bye++; if (k == 0) o.top++; if (k == N - 1) o.last++;
      if (first[r.m] === true) { s.w++; if (k < P) s.wIn++; } else if (first[r.m] === false) { s.l++; if (k < P) s.lIn++; } });
  }
  for (const m of MGR) { for (const k in out[m]) out[m][k] /= sims; const s = sw[m]; out[m].ifWin = s.w ? s.wIn / s.w : null; out[m].ifLose = s.l ? s.lIn / s.l : null;
    out[m].records = Object.entries(recs[m]).map(([w, [n, k]]) => ({ w: +w, l: R - +w, share: n / sims, in: k / n })).sort((a, b) => b.w - a.w);
    out[m].root = G1.map(([a, b], g) => ({ a, b, t: rootT[m][g] })).filter(x => x.a != m && x.b != m && x.t[0] >= sims / 100 && x.t[2] >= sims / 100)
      .map(({ a, b, t }) => ({ a, b, inA: t[1] / t[0], inB: t[3] / t[2] })).sort((x, y) => Math.abs(y.inA - y.inB) - Math.abs(x.inA - x.inB)); }
  // What's already settled, from wins alone and never from a simulation: a team is in when at most
  // P − 1 others can still reach its win total even if it loses out (a tie on wins counts as a loss,
  // since it comes down to points), and out when P others already have more wins than it can reach.
  // The same for a bye (byes) and for last place. null = still open (playoffsSure, byeSure, lastSure).
  // A team sure of the playoffs can't be the Toilet Bowl King (toiletSure false); nothing else settles it
  // before the bracket is played.
  const games = m => { let g = 0; for (let w = W0 + 1; w <= R; w++) if (PAIRS[w].some(p => p.includes(m))) g++; return g; };
  const G = Object.fromEntries(MGR.map(m => [m, games(m)]));
  for (const m of MGR) {
    const others = MGR.filter(y => y != m), lo = wins[m], hi = wins[m] + G[m];
    const canReach = others.filter(y => wins[y] + G[y] >= lo).length, ahead = others.filter(y => wins[y] > hi).length;
    const o = out[m];
    o.playoffsSure = canReach < P ? true : ahead >= P ? false : null;
    o.byeSure = canReach < byes ? true : ahead >= byes ? false : null;
    o.lastSure = ahead == N - 1 ? true : others.some(y => wins[y] + G[y] < lo) ? false : null;
    o.toiletSure = o.playoffsSure === true ? false : null;
  }
  return { through: W0, weeksLeft: R - W0, live: !!LV, sims, playoffTeams: P, byes, swingWeek: S1, teams: out };
}
// A playoff-odds cell as the site shows it (k: 'playoffs', 'bye', 'last' or 'toilet'): "In" or "Out" once the
// wins settle it, else the simulated share (oddsPct).
export const raceText = (o, k, done) => o?.[k + 'Sure'] == null ? oddsPct(o[k], done) : o[k + 'Sure'] ? 'In' : 'Out';
// A share as the site shows it. Simulated ends aren't certain, so they read ">99%" and "<1%"; once
// no weeks are left (done = true) they're "In" and "Out".
// Win odds for the live week's matchups, in schedule order: { a, b, pa } with pa a's chance to win.
// Each side is its points so far plus the rest of Yahoo's projection; the league's weekly spread
// (weeklySpread) shrinks with the share of the projection still to play, so a finished side counts
// as certain. Before kickoff it's projection against projection. Same model as the live week in
// playoffOdds. With the rosters file, a starter tagged Q or D whose game hasn't started counts at
// INJ_PLAY of his projection (he may sit), and that play/sit coin flip adds p(1−p)·proj² of
// variance to his side; O and IR are already 0 in Yahoo's projection.
// A dead slot (bye, Out, empty) counts as filled from the bench; see fillOf. Players with an ESPN
// projection (scripts/espn-proj.mjs) count at the average of Yahoo's and ESPN's; see projOf.
// Questionable starters count in full (Matt, Nov 17, 2026: the 85% markdown wasn't clearly helping; most Q players play).
export const INJ_PLAY = { D: 0.35 };
// A player's projection for the win odds: Yahoo's and ESPN's averaged when the rosters file has both
// for the live week (Matt, Oct 29, 2026: one source's projections are noisier than two), else Yahoo's.
export const projOf = (p, rosters, wk) => p.espn != null && p.proj > 0 && rosters?.espn?.week == wk ? (p.proj + p.espn) / 2 : p.proj;
// The live week's sides as the win odds count them, by manager: { proj: the adjusted projection, left:
// the share of Yahoo's projection still to play, iv: variance the Q and D tags add }. matchupOdds and
// the live week in playoffOdds both start from these, so the two agree (Matt, Nov 17, 2026). null
// without live scores.
// best: false counts the lineups as they're set right now (no swaps), for the "As set" odds beside the main ones.
export function liveSides(season, rosters = null, now = Date.now(), { best = true } = {}) {
  const L = season.live, wk = L?.week;
  if (!L?.scores) return null;
  // A rosters file for another week (the playoffs: nobody pulls Yahoo's lineups past Week 14) says nothing
  // about this week's lineups; the team's PROJ (addLiveProj, ESPN's projections) carries the week alone (Dec 20, 2026).
  if (rosters?.week != null && wk != null && +rosters.week != +wk) rosters = null;
  const pts = L.playerPoints || {}, playing = new Set(L.inProgress || []);
  const proj = p => projOf(p, rosters, wk), started = p => pts[p.name] != null || playing.has(p.name) || now >= (kickoffAt(season, wk, nflGameOf(season, p.nfl, wk) || 'Sun 12:00 PM')?.getTime() ?? Infinity);
  // Starters still to play: { cut: expected points lost to Q/D tags, v: variance added, espn: what
  // averaging in ESPN adds to Yahoo's team projection }.
  const injOf = m => {
    let cut = 0, v = 0, espn = 0;
    for (const p of rosters?.teams?.find(t => t.name == m)?.players || []) {
      if (p.slot != 'starter' || !(p.proj > 0) || started(p)) continue;
      espn += proj(p) - p.proj;
      const q = INJ_PLAY[String(p.inj || '').toUpperCase()];
      if (q != null) { cut += (1 - q) * proj(p); v += q * (1 - q) * proj(p) * proj(p); }
    }
    return { cut, v, espn };
  };
  // Waiver level: the lowest projection any other team starts at that position.
  const T = rosters?.teams || [], FLEXP = ['RB', 'WR', 'TE', 'WRT'], fits = (pos, k) => k == 'WRT' ? FLEXP.includes(pos) : pos == k;
  const waiver = (m, pos) => Math.min(...T.filter(t => t.name != m).flatMap(t => t.players)
    .filter(p => p.slot == 'starter' && p.proj > 0 && fits(p.pos, pos)).map(p => p.proj), Infinity);
  // Before kickoff the set lineup says little (Matt, Nov 17, 2026): waivers clear Wednesday and most
  // lineups aren't set until game day. So each team counts as the best lineup it can still field: every
  // slot whose starter hasn't kicked off goes to the best player on the roster (starters and bench) who
  // can still go in (game not started, not on bye or Out; Q and D at INJ_PLAY of his projection), fixed
  // slots before the FLEX, waiver level where nobody fits. Never less than the lineup as set. Once a
  // player's game starts he's locked where he is, so by Monday night it's the real lineup.
  const fillOf = m => {
    const t = T.find(t => t.name == m); if (!t) return 0;
    const tag = p => String(p.inj || '').toUpperCase(), val = p => (proj(p) || 0) * (INJ_PLAY[tag(p)] ?? 1), w = pos => { const v = waiver(m, pos); return isFinite(v) ? v : 0; };
    const open = { ...SLOTS };
    // A starter with no projection on file (new to the roster since the last pull) is already in Yahoo's team
    // projection, so his slot stays his: filling it from the bench counted the slot twice (Dec 12, 2026).
    const held = p => p.proj == null && !onByeOf(season, p.nfl, wk) && !['O', 'IR'].includes(tag(p));
    for (const p of t.players) if (p.slot == 'starter' && (started(p) || held(p))) { if (open[p.pos] > 0) open[p.pos]--; else if (FLEXP.includes(p.pos) && open.WRT > 0) open.WRT--; }
    const pool = t.players.filter(p => (p.slot == 'starter' || p.slot == 'bench') && p.proj > 0 && !started(p) && !onByeOf(season, p.nfl, wk) && !['O', 'IR'].includes(tag(p)))
      .map(p => ({ pos: p.pos, v: val(p) })).sort((a, b) => b.v - a.v);
    const take = k => { const n = pool.findIndex(p => fits(p.pos, k)); return n < 0 ? w(k) : pool.splice(n, 1)[0].v; };
    let best = 0;
    for (const k of ['QB', 'RB', 'WR', 'TE', 'K', 'DEF']) for (let n = 0; n < (open[k] || 0); n++) best += take(k);
    for (let n = 0; n < (open.WRT || 0); n++) best += take('WRT');
    const set = t.players.filter(p => p.slot == 'starter' && p.proj > 0 && !started(p)).reduce((x, p) => x + val(p), 0);
    return Math.max(0, best - set);
  };
  const side = m => { const [pnow, proj] = L.scores[m] || [0, 0], I = injOf(m);
    // Never below the points already scored: Yahoo's pregame number can be passed mid-game.
    return { proj: Math.max(pnow || 0, (proj || pnow || 0) + I.espn - I.cut + (best ? fillOf(m) : 0)), left: proj > 0 ? Math.max(0, proj - (pnow || 0)) / proj : 0, iv: I.v + (L.hurtV?.[m] || 0) }; };
  return Object.fromEntries(season.managers.map(x => [x.m, side(x.m)]));
}
export function matchupOdds(season, rosters = null, now = Date.now(), opts = {}) {
  const L = season.live, wk = L?.week, NF = Math.max(0, ...season.managers.map(x => (season.scores[x.m] || []).length));
  if (!L?.scores || !season.schedule?.[wk]) return null;
  const sd = weeklySpread(season, NF), SIDES = liveSides(season, rosters, now, opts);
  // Normal CDF through erf (Abramowitz and Stegun 7.1.26).
  const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x < 0 ? -y : y; };
  return season.schedule[wk].map(([a, b]) => {
    const A = SIDES[a], B = SIDES[b], v = sd * sd * (A.left + B.left) + A.iv + B.iv, d = A.proj - B.proj;
    return { a, b, pa: v > 0 ? 0.5 * (1 + erf(d / Math.sqrt(2 * v))) : d > 0 ? 1 : d < 0 ? 0 : 0.5 };
  });
}
// Picks graded once their week is final. byWeek[week] holds one pick per matchup in schedule order,
// either a name or [name, win % when picked]. Returns { graded: [{ wk, i, pick, pct, winner, hit }], w, l }.
export function pickRecord(season, byWeek) {
  const NF = Math.max(0, ...season.managers.map(x => (season.scores[x.m] || []).length)), graded = [];
  for (const [w, picks] of Object.entries(byWeek || {})) {
    // A playoff week is graded from its final scores (season.playoffs, mergeYahoo).
    const po = season.playoffs?.scores?.[w];
    if (+w > NF && !po) continue;
    (picks || []).forEach((p, i) => {
      const pair = season.schedule?.[w]?.[i]; if (!p || !pair) return;
      const [pick, pct] = Array.isArray(p) ? p : [p, null];
      const [a, b] = pair, sa = po ? po[a] : season.scores[a][w - 1], sb = po ? po[b] : season.scores[b][w - 1];
      const winner = sa > sb ? a : sb > sa ? b : null;
      graded.push({ wk: +w, i, pick, pct, winner, hit: winner == pick });
    });
  }
  return { graded, w: graded.filter(g => g.hit).length, l: graded.filter(g => g.winner && !g.hit).length };
}
// The week's first kickoff (ms), from nfl[week].games; null if the week's games aren't on file.
export function weekFirstKick(season, w) {
  const t = (season.nfl?.[w]?.games || []).map(g => kickoffAt(season, w, g)).filter(Boolean).map(Number);
  return t.length ? Math.min(...t) : null;
}
// Jerger's picks and Tristan's or Colin's rankings can be set on the site (api/pundits.js, Matt, Oct 20, 2026):
// picks for the live week until its first kickoff (like the Booth's), rankings for the last final week
// until the next week's first kickoff. The site and the server both ask this, so they always agree.
export function punditOpen(season, kind, w, now = Date.now()) {
  const NF = Math.max(0, ...season.managers.map(x => (season.scores[x.m] || []).length));
  const k = kind == 'picks' ? (w == season.live?.week ? weekFirstKick(season, w) : -1) : kind == 'ranks' ? (w == NF ? weekFirstKick(season, w + 1) : -1) : -1;
  return k == null || (k > 0 && now < k);
}
// Who may set which: Jerger posts the experts' picks; Tristan or Colin the rankings (Colin since Nov 25, 2026),
// one of them a week: whoever posts a week's rankings first has that week.
export const PUNDIT_OF = { picks: ['Jerger'], ranks: ['Tristan', 'Colin'] };
// The Booth's picks: boothPicks[week] holds [pick, win % when picked] per matchup in schedule order.
export const boothPickRecord = season => pickRecord(season, season.boothPicks);
// Jerger's preview picks ("the experts"): expertPicks[week] holds a name per matchup (Matt, Oct 20, 2026).
export const expertPickRecord = season => pickRecord(season, season.expertPicks);
// The Booth's pick, one label everywhere (Matt, Nov 15, 2026): "Preview pick: Tony" on the cards and link
// previews, "Preview pick: Tony 54%" on the Booth's line. Picks are made with the preview, before the week's
// first kickoff, and never change, so next to live odds that favor the other side it reads as that call.
export const pickChip = (season, wk, pick) => `Booth pick: ${pick}`;
export const oddsPct = (x, done) => done ? (x >= 0.5 ? 'In' : 'Out') : x >= 0.995 ? '>99%' : x < 0.005 ? '<1%' : Math.round(x * 100) + '%';
// Power rankings through week n, 0–100: half season all-play win %, a quarter actual win %,
// a quarter all-play win % over the last two weeks (form). Ties go to PF.
export function powerRanks(season, n) {
  const MGR = season.managers.map(x => x.m), SC = season.scores, PAIRS = season.schedule, k = MGR.length - 1;
  const opp = (m, w) => { const p = (PAIRS[w] || []).find(p => p.includes(m)); return p ? (p[0] == m ? p[1] : p[0]) : null; };
  return MGR.map(m => {
    let ap = 0, apW = 0, w = 0, g = 0, form = 0, fg = 0, pf = 0;
    for (let i = 1; i <= n; i++) {
      const o = opp(m, i); if (!o) continue;
      const a = MGR.filter(x => x != m && SC[x][i - 1] < SC[m][i - 1]).length;
      ap += a / k; apW += a; g++; pf += SC[m][i - 1];
      if (SC[m][i - 1] > SC[o][i - 1]) w++;
      if (i > n - 2) { form += a / k; fg++; }
    }
    const score = g ? 100 * (0.5 * ap / g + 0.25 * w / g + 0.25 * (fg ? form / fg : 0)) : 0;
    return { m, score, pf, wl: w + '–' + (g - w), ap: apW + '–' + (g * k - apW) };
  }).sort((a, b) => b.score - a.score || b.pf - a.pf);
}
// A team page's roast: roasts[week] holds the set written after that week went final. It shows only
// while that week is the latest final one (NF), so a roast's record and numbers never sit beside
// newer ones (Matt, Oct 31, 2026); until the next set comes in, team pages go without.
export const roastOf = (season, m, NF) => season.roasts?.[NF]?.[m] || '';

// ---- Yahoo (the site's own sync, /api/league) on top of data/season.js ----
// Yahoo fills final scores and the schedule. For the live week the newer source wins: Yahoo's
// numbers replace season.js's only when Yahoo was read after season.js's live.asOf, so a hand
// update on a Sunday night isn't covered up by the morning's Yahoo pull.
export function mergeYahoo(S, Y) {
  if (!S || !Y?.weeks) return S;
  const ws = Object.keys(Y.weeks).map(Number).sort((a, b) => a - b), R = S.regularSeasonWeeks || 14;
  // A week counts once Yahoo has every team in it: all of them in the regular season; in the playoffs
  // (the weeks after R), every team in that week's games, since byes and the eliminated sit out.
  const inWeek = w => w > R ? (Y.weeks[w].matchups || []).flat() : S.managers.map(x => x.m);
  // The page merges twice (/api/league, then /api/live with just the current week). Each playoff week keeps
  // when it was read (at), and an older read never replaces a newer one's status, games or scores.
  const stale = w => S.playoffs?.weeks?.[w]?.at > Y.syncedAt;
  const full = w => !stale(w) && inWeek(w).length > 0 && inWeek(w).every(m => Y.weeks[w].teams?.[m]);
  S = { ...S, schedule: { ...S.schedule }, scores: Object.fromEntries(S.managers.map(x => [x.m, [...(S.scores[x.m] || [])]])) };
  // The playoffs (Matt, Oct 31, 2026) come from Yahoo alone: each playoff week's games go in the schedule,
  // with their kinds and, once final, their scores (season.scores stays the regular season), plus
  // Yahoo's seeds once it has them. playoffBracket labels the games and works out the places.
  // Weeks, scores, byes and seeds from an earlier merge stay (Dec 25, 2026: the live read's one week wiped
  // Week 15's results, and an eliminated team had title odds).
  const P0 = S.playoffs, PO = { weeks: { ...P0?.weeks }, scores: { ...P0?.scores }, ...(P0?.byes ? { byes: { ...P0.byes } } : {}) };
  for (const w of ws) {
    const Wk = Y.weeks[w];
    if (!full(w)) continue;
    if (w > R) {
      S.schedule[w] = Wk.matchups;
      PO.weeks[w] = { status: Wk.status, at: Y.syncedAt, kinds: Wk.kinds || Wk.matchups.map(() => 'playoffs') };
      if (Wk.status == 'postevent') PO.scores[w] = Object.fromEntries(inWeek(w).map(m => [m, Wk.teams[m].pts])); else delete PO.scores[w];
      // The teams with no game that week (byeScores): [points, on-pace PROJ or null], for Gameday's Byes card.
      if (Wk.byes && Object.keys(Wk.byes).length) (PO.byes ||= {})[w] = Object.fromEntries(Object.entries(Wk.byes).map(([m, b]) => [m, [b.pts, Wk.status == 'midevent' ? b.live ?? null : null]]));
      continue;
    }
    if (!S.schedule[w] && Wk.matchups?.length == S.managers.length / 2) S.schedule[w] = Wk.matchups;
    if (Wk.status == 'postevent') for (const x of S.managers) { const a = S.scores[x.m]; if (a.length >= w - 1) a[w - 1] = Wk.teams[x.m].pts; }
  }
  const seeds = S.managers.every(x => Y.managers?.[x.m]?.seed) ? Object.fromEntries(S.managers.map(x => [x.m, Y.managers[x.m].seed])) : P0?.seeds || null;
  if (Object.keys(PO.weeks).length || seeds) S.playoffs = { ...PO, seeds };
  const live = ws.find(w => Y.weeks[w].status == 'midevent' && full(w));
  if (live) {
    const Wk = Y.weeks[live], same = S.live?.week == live;
    const ahead = S.live?.week > live, older = same && S.live?.asOf && Date.parse(Y.syncedAt) <= Date.parse(S.live.asOf);
    if (!ahead && !older) {
      const pp = { ...(same ? S.live.playerPoints : {}) };
      for (const t of Object.values(Wk.box || {})) for (const r of [...t.starters, ...t.bench]) if (r[4] || (r[0] != 'IR' && Wk.started?.includes(String(r[2]).toUpperCase()))) pp[r[1]] = r[4] || 0;
      // Wk.playing (addLiveProj, ESPN's clock): the NFL teams on the field now. Without it a player with points reads as Final.
      const inProgress = Wk.playing && Object.values(Wk.box || {}).flatMap(t => [...t.starters, ...t.bench]).filter(r => Wk.playing.includes(String(r[2]).toUpperCase())).map(r => r[1]);
      // Wk.clock (Nov 15, 2026): each NFL team's game on ESPN's clock, for the lineup sheet's progress
      // bars; box: Yahoo's lineups right now ([slot, name, nfl, pos, pts, proj, inj] rows), so the sheet
      // shows a FLEX player's real position and a starter tagged Out mid-game.
      const own = same && !['Live', 'Preview'].includes(S.live.status) ? S.live.status : null; // a status set by hand stays
      S.live = { ...(same ? S.live : {}), sheetNote: 'Live from Yahoo. Each player is tagged Final, Live or proj.', week: live, playerPoints: pp, asOf: Y.syncedAt, ...(inProgress ? { inProgress } : {}),
        ...(Wk.clock ? { clock: Wk.clock } : {}), ...(Wk.box ? { box: Wk.box } : {}),
        // Wk.hurt / Wk.back (addLiveProj, ESPN's play-by-play): players who left their game, and ones who returned.
        ...(Wk.hurt ? { hurt: Wk.hurt, back: Wk.back || [], hurtNote: Wk.hurtNote || {} } : {}),
        // hurtV (Dec 20, 2026): the spread a hurt player's maybe-return adds to each team's PROJ, for the win odds.
        // pre (Dec 29, 2026): each team's projection before its games started, on the same footing as its PROJ
        // (addLiveProj's pre; Yahoo's pregame number while PROJ is Yahoo's), for bracketOdds' kickoff odds.
        pre: Object.fromEntries(inWeek(live).map(m => [m, (Wk.teams[m].live != null ? Wk.teams[m].pre : Wk.teams[m].proj) ?? null])),
        hurtV: Object.fromEntries(inWeek(live).filter(m => Wk.teams[m].liveV > 0).map(m => [m, Wk.teams[m].liveV])),
        scores: Object.fromEntries(inWeek(live).map(m => [m, [Wk.teams[m].pts, Wk.teams[m].live ?? Wk.teams[m].proj]])) };
      S.live.status = own || (weekStarted(S) ? 'Live' : 'Preview');
    }
  } else if (S.live && Y.weeks[S.live.week]?.status == 'postevent' && full(S.live.week)) S.live = null;
  // Between playoff weeks nothing is live and nobody moves season.js on: the next playoff week Yahoo has
  // games for opens as a preview with Yahoo's projections, so Gameday moves on by itself.
  const next = ws.find(w => w > R && Y.weeks[w].status == 'preevent' && full(w));
  if (next && !(S.live?.week >= next)) S.live = { status: 'Preview', sheetNote: 'Preview from Yahoo: projections until kickoff.', week: next, playerPoints: {}, asOf: Y.syncedAt,
    scores: Object.fromEntries(inWeek(next).map(m => [m, [0, Y.weeks[next].teams[m].proj]])) };
  return S;
}
// The playoff bracket (Matt, Oct 31, 2026): seeds (Yahoo's, else the final standings once the regular
// season is over) and every playoff week's games in schedule order as { a, b, label, side, sa, sb, winner },
// then the final places once Week R + 3 is in. Seeds 1–6 are the championship side, 7–10 the Toilet Bowl
// side. Labels go by who's still alive on each side: Quarterfinal; Semifinal or 5th place; Championship,
// 3rd place or 5th place; on the other side Consolation, then 7th place or the Toilet Bowl (9th place; its
// loser finishes 10th, the Toilet Bowl King). A tie goes to the higher seed (Yahoo's playoff tiebreaker).
// null until there are seeds.
export function playoffBracket(season) {
  const R = season.regularSeasonWeeks || 14, P = season.playoffTeams || 6, PO = season.playoffs;
  const NF = Math.max(0, ...season.managers.map(x => (season.scores[x.m] || []).length));
  const seeds = PO?.seeds || (NF >= R ? Object.fromEntries(seasonStats(season, null).rows.sort(byStandings).map((r, i) => [r.m, i + 1])) : null);
  if (!seeds) return null;
  const lost = {}, weeks = {};
  for (const w of Object.keys(season.schedule || {}).map(Number).filter(w => w > R).sort((a, b) => a - b)) {
    const sc = PO?.scores?.[w], alive = m => !lost[m];
    weeks[w] = season.schedule[w].map(([a, b]) => {
      const side = seeds[a] <= P ? 'champ' : 'toilet';
      const label = side == 'champ'
        ? (w == R + 1 ? 'Quarterfinal' : alive(a) && alive(b) ? (w >= R + 3 ? 'Championship' : 'Semifinal') : lost[a] == R + 2 && lost[b] == R + 2 ? '3rd place' : '5th place')
        : (w <= R + 2 ? 'Consolation' : alive(a) && alive(b) ? '7th place' : 'Toilet Bowl');
      const sa = sc?.[a] ?? null, sb = sc?.[b] ?? null;
      const winner = sa == null || sb == null ? null : sa > sb ? a : sb > sa ? b : seeds[a] < seeds[b] ? a : b;
      return { a, b, label, side, sa, sb, winner };
    });
    for (const g of weeks[w]) if (g.winner) { const l = g.winner == g.a ? g.b : g.a; lost[l] ??= w; }
  }
  // Final places from the placement games, whichever week Yahoo played them in (the 5th place game can
  // come in Week R + 2), once the last week is in; a place stays unset when Yahoo didn't play that game.
  const places = {}, all = weeks[R + 3]?.every(g => g.winner) ? Object.values(weeks).flat() : [];
  const put = (label, first) => { const g = all.filter(x => x.label == label && x.winner).at(-1); if (g) { places[g.winner] = first; places[g.winner == g.a ? g.b : g.a] = first + 1; } };
  put('Championship', 1); put('3rd place', 3); put('5th place', 5); put('7th place', 7); put('Toilet Bowl', 9);
  return { seeds, weeks, places, champion: Object.keys(places).find(m => places[m] == 1) || null, king: Object.keys(places).find(m => places[m] == 10) || null };
}
// Title odds (Matt, Dec 20, 2026): once the seeds are set, the rest of the bracket played out `sims` times.
// Each game goes by the same rules as playoffBracket: quarterfinals 3 v 6 and 4 v 5 in Week R + 1, then
// the semifinals reseed (the top seed left plays the lowest), the final in Week R + 3, a tie to the higher
// seed; on the other side 7 v 10 and 8 v 9 in Week R + 2 and the losers' Toilet Bowl in Week R + 3. A game
// Yahoo already has (playoffBracket's weeks) is played as Yahoo has it, a final one counts as it ended,
// and the live week counts like the win odds (liveSides with `rosters`: points so far and what's left).
// Other games use each team's level as playoffOdds has it after the regular season: its average pulled
// toward the league's, blended half and half with its latest roster projection (Matt, Dec 20, 2026: 70%
// let one week's ESPN read of a roster swamp 14 weeks of scores), and a true level drawn once per run.
// Returns { teams: { m: { semis, final, title, king, alive, kingOut } }, level, sd, sims, live } with
// shares of runs; `alive` false once a team is out of the title race, `kingOut` true once it can't be
// the Toilet Bowl King. null before there are seeds or when the format isn't 6 of 10.
// pairOdds(BO, a, b): a's chance to beat b in a game not yet played, from the same levels.
export const ROSTER_WEIGHT_PLAYOFFS = 0.5;
// Roster strength that jumped (Matt, Dec 20, 2026): teams whose number for week w moved `min` points or more
// from week w − 1's with no add, drop or trade since week w − 1 ended (weekEndAt). A jump like that with no
// move is a data problem (a stale lineup, a projection source that changed), not a new roster.
// rp is rosterProj or the same shape; w defaults to its latest week. Returns [{ m, w, from, to }].
export function rosterJumps(season, rp, tx, { w, min = 15 } = {}) {
  w ??= Math.max(...Object.keys(rp || {}).map(Number));
  const A = rp?.[w - 1], B = rp?.[w]; if (!A || !B) return [];
  const since = weekEndAt(season, w - 1).getTime();
  const moved = new Set((tx || []).filter(t => t.manager && (parseCT(t.when, season.year)?.getTime() ?? 0) >= since).map(t => t.manager));
  return season.managers.map(x => x.m).filter(m => A[m] > 0 && B[m] > 0 && Math.abs(B[m] - A[m]) >= min && !moved.has(m)).map(m => ({ m, w, from: A[m], to: B[m] }));
}
// kickoff: the odds as the live week kicked off, for the change since: the same runs with every team at its
// pregame projection (live.pre) and nothing played (Dec 29, 2026; it used season-long levels, so the change
// showed a swing of 10 points before anyone had scored). null when the pregame projections aren't known.
export function bracketOdds(season, { sims = 20000, shrink = 5, rosters = null, now = Date.now(), live = true, kickoff = false } = {}) {
  const scored = season.live?.scores;
  if (kickoff) {
    const P = season.live?.pre, ms = Object.keys(scored || {});
    if (!ms.length || !ms.every(m => P?.[m] > 0)) return null;
    season = { ...season, live: { week: season.live.week, scores: Object.fromEntries(ms.map(m => [m, [0, P[m]]])) } }; rosters = null;
  }
  const BR = playoffBracket(season); if (!BR) return null;
  const R = season.regularSeasonWeeks || 14, P = season.playoffTeams || 6, MGR = season.managers.map(x => x.m), N = MGR.length, SC = season.scores;
  if (P != 6 || N != 10) return null;
  const bySeed = Object.fromEntries(Object.entries(BR.seeds).map(([m, s]) => [s, m])), seed = m => BR.seeds[m];
  const all = MGR.flatMap(m => SC[m].slice(0, R)), lg = all.reduce((s, x) => s + x, 0) / (all.length || 1);
  const avg = Object.fromEntries(MGR.map(m => { const s = SC[m].slice(0, R); return [m, (s.reduce((t, x) => t + x, 0) + shrink * lg) / (s.length + shrink)]; }));
  const rk = Object.keys(season.rosterProj || {}).map(Number).filter(w => w <= R + 3).sort((a, b) => b - a)[0], RP = rk ? season.rosterProj[rk] : null;
  if (RP && MGR.every(m => RP[m] > 0)) { const a = ROSTER_WEIGHT_PLAYOFFS, mu = MGR.reduce((t, m) => t + RP[m], 0) / N; for (const m of MGR) avg[m] = (1 - a) * avg[m] + a * (RP[m] - mu + lg); }
  const sd = weeklySpread(season, R), tau = sd / Math.sqrt(R + shrink);
  const L = season.live, LW = live && L?.week > R && L.scores && !BR.weeks[L.week]?.every(g => g.winner) ? L.week : null;
  const SIDES = LW ? liveSides(season, rosters, now) : null;
  const liveOf = m => { if (!LW || !L.scores[m]) return null; const x = SIDES?.[m]; if (x) return [x.proj, Math.sqrt(sd * sd * x.left + x.iv)];
    const [p, pr] = L.scores[m]; if (!(pr > 0)) return [p || 0, 0]; return [pr, sd * Math.sqrt(Math.max(0, pr - (p || 0)) / pr)]; };
  let rs = 20261220 + Math.round(MGR.reduce((t, m) => t + (scored?.[m]?.[0] || 0) * 100, 0));
  const rand = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const draw = (mu, s) => s ? mu + s * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()) : mu;
  // A game in week w: Yahoo's result if it's final, else a draw. Returns the winner.
  const known = (w, a, b) => BR.weeks[w]?.find(g => (g.a == a && g.b == b) || (g.a == b && g.b == a));
  const play = (w, a, b, lvl) => {
    const g = known(w, a, b); if (g?.winner) return g.winner;
    const la = w == LW && liveOf(a), lb = w == LW && liveOf(b);
    const sa = la ? draw(...la) : draw(avg[a], sd) + lvl[a], sb = lb ? draw(...lb) : draw(avg[b], sd) + lvl[b];
    return sa > sb ? a : sb > sa ? b : seed(a) < seed(b) ? a : b;
  };
  const loser = (g, w) => g[0] == w ? g[1] : g[0];
  // Yahoo's own games for a round once it has them (by side and label), else the rules.
  const yGames = (w, side) => (BR.weeks[w] || []).filter(g => g.side == side).map(g => [g.a, g.b, g.label]);
  const out = Object.fromEntries(MGR.map(m => [m, { semis: 0, final: 0, title: 0, king: 0 }]));
  for (let i = 0; i < sims; i++) {
    const lvl = Object.fromEntries(MGR.map(m => [m, draw(0, tau)]));
    const qf = (yGames(R + 1, 'champ').filter(g => g[2] == 'Quarterfinal').length ? yGames(R + 1, 'champ').filter(g => g[2] == 'Quarterfinal') : [[bySeed[3], bySeed[6]], [bySeed[4], bySeed[5]]]);
    const four = [bySeed[1], bySeed[2], ...qf.map(([a, b]) => play(R + 1, a, b, lvl))].sort((x, y) => seed(x) - seed(y));
    const sf = yGames(R + 2, 'champ').filter(g => g[2] == 'Semifinal'), sfG = sf.length == 2 ? sf : [[four[0], four[3]], [four[1], four[2]]];
    for (const [a, b] of sfG) { out[a].semis++; out[b].semis++; }
    const two = sfG.map(([a, b]) => play(R + 2, a, b, lvl));
    for (const m of two) out[m].final++;
    out[play(R + 3, two[0], two[1], lvl)].title++;
    const cs = yGames(R + 2, 'toilet'), csG = cs.length == 2 ? cs : [[bySeed[7], bySeed[10]], [bySeed[8], bySeed[9]]];
    const tl = csG.map(g => loser(g, play(R + 2, g[0], g[1], lvl)));
    out[loser(tl, play(R + 3, tl[0], tl[1], lvl))].king++;
  }
  // What's settled, from the games alone: out of the title race once a team is on the Toilet Bowl side or
  // has lost a bracket game; safe from the crown once it's on the title side or has won a Toilet Bowl side game.
  const lostIn = {}; for (const w of Object.keys(BR.weeks).map(Number)) for (const g of BR.weeks[w]) if (g.winner) lostIn[g.winner == g.a ? g.b : g.a] ??= w;
  const wonTB = new Set(Object.values(BR.weeks).flat().filter(g => g.side == 'toilet' && g.winner).map(g => g.winner));
  for (const m of MGR) { const o = out[m]; for (const k of ['semis', 'final', 'title', 'king']) o[k] /= sims;
    o.alive = seed(m) <= P && !lostIn[m]; o.kingOut = seed(m) <= P || wonTB.has(m) || !!(BR.king && BR.king != m); }
  return { teams: out, level: avg, sd: Math.sqrt(2) * Math.sqrt(sd * sd + tau * tau), sims, live: !!LW, liveWeek: LW, seeds: BR.seeds, king: BR.king };
}
// The whole bracket (Matt, Dec 20, 2026), for the playoff picture and its share image: every playoff week,
// Yahoo's games where it has them (playoffBracket), else the games the rules set up (quarterfinals 3 v 6 and
// 4 v 5; the semifinals reseed, the top seed left playing the lowest; 7 v 10 and 8 v 9; then the
// Championship and the Toilet Bowl), with { ph: text } where a team isn't known yet. Returns
// Has the live week kicked off? Yahoo opens the week days earlier, and until a game starts the site says
// Preview, never Live (Matt, Dec 23, 2026).
export function weekStarted(season) {
  const L = season?.live;
  return !!L && (Object.keys(L.playerPoints || {}).length > 0 || Object.values(L.scores || {}).some(s => s[0] > 0));
}
// on: the live week has kicked off, for the "live" labels (live itself is also true before kickoff).
// [{ w, live, on, byes: [m], games: [{ label, a, b, sa, sb, winner, pa }] }] in each week's order (the title
// side first, by its best seed): sa and sb are final scores, else the live week's points once it has kicked off; pa is
// a's chance to win, from odds(w, a, b, live) when given, for a game still to finish with both teams known.
// null before the regular season is over.
export function bracketPlan(season, BR = playoffBracket(season), odds = null) {
  const R = season.regularSeasonWeeks || 14, NF = Math.max(0, ...season.managers.map(x => (season.scores[x.m] || []).length));
  if (!BR || NF < R) return null;
  const sd = BR.seeds, bySeed = Object.fromEntries(Object.entries(sd).map(([m, n]) => [n, m])), W = [R + 1, R + 2, R + 3];
  const won = x => x.g?.winner || null, lost = x => x.g?.winner ? (x.g.winner == x.g.a ? x.g.b : x.g.a) : null, G = (label, a, b) => ({ label, a, b }), bySd = (x, y) => sd[x] - sd[y];
  const wk = {};
  for (const w of W) if (BR.weeks[w]) wk[w] = BR.weeks[w].map(g => ({ label: g.label, a: g.a, b: g.b, g }));
  wk[W[0]] ||= [[3, 6], [4, 5]].map(([x, y]) => G('Quarterfinal', bySeed[x], bySeed[y]));
  // The semifinals before Yahoo has them: each top seed's opponent is whoever it would face for every way the
  // quarterfinals still to finish can go ("Tristan, Colin or Pablo"), a team once that's one name.
  if (!wk[W[1]]) { const qf = wk[W[0]].filter(x => x.label == 'Quarterfinal'), ws = qf.map(won), f = ws.every(Boolean) ? [bySeed[1], bySeed[2], ...ws].sort(bySd) : null;
    const opp = { [bySeed[1]]: new Set(), [bySeed[2]]: new Set() };
    if (!f && qf.length == 2) for (const a of ws[0] ? [ws[0]] : [qf[0].a, qf[0].b]) for (const b of ws[1] ? [ws[1]] : [qf[1].a, qf[1].b]) {
      const four = [bySeed[1], bySeed[2], a, b].sort(bySd); opp[four[0]].add(four[3]); opp[four[1]].add(four[2]); }
    const list = l => l.length < 3 ? l.join(' or ') : l.slice(0, -1).join(', ') + ' or ' + l.at(-1);
    const vs = (top, ph) => opp[top].size == 1 ? [...opp[top]][0] : opp[top].size ? { ph: list([...opp[top]].sort(bySd)) } : { ph };
    wk[W[1]] = [...(f ? [G('Semifinal', f[0], f[3]), G('Semifinal', f[1], f[2])] : [G('Semifinal', bySeed[1], vs(bySeed[1], 'Lowest seed left')), G('Semifinal', bySeed[2], vs(bySeed[2], 'Other quarterfinal winner'))]),
      G('Consolation', bySeed[7], bySeed[10]), G('Consolation', bySeed[8], bySeed[9])]; }
  if (!wk[W[2]]) { const sw = wk[W[1]].filter(x => x.label == 'Semifinal').map(won).filter(Boolean).sort(bySd), cl = wk[W[1]].filter(x => x.label == 'Consolation').map(lost).filter(Boolean).sort(bySd);
    wk[W[2]] = [G('Championship', sw[0] || { ph: 'Semifinal winner' }, sw[1] || { ph: 'Semifinal winner' }), G('Toilet Bowl', cl[0] || { ph: 'Consolation loser' }, cl[1] || { ph: 'Consolation loser' })]; }
  const top = x => Math.min(...[x.a, x.b].map(m => typeof m == 'string' ? sd[m] : 99)), low = x => ['Toilet Bowl', 'Consolation', '7th place'].includes(x.label) ? 1 : 0;
  return W.map(w => { const live = season.live?.week == w && !BR.weeks[w]?.every(g => g.winner), on = live && weekStarted(season), lv = on ? season.live.scores || {} : {};
    return { w, live, on, byes: w == R + 1 ? Object.keys(sd).filter(m => sd[m] <= 2).sort(bySd) : [],
      games: [...wk[w]].sort((x, y) => low(x) - low(y) || top(x) - top(y)).map(x => { const g = x.g, known = typeof x.a == 'string' && typeof x.b == 'string';
        return { label: x.label, a: x.a, b: x.b, sa: g?.sa ?? lv[x.a]?.[0] ?? null, sb: g?.sb ?? lv[x.b]?.[0] ?? null, winner: g?.winner || null,
          pa: known && !g?.winner && odds ? odds(w, x.a, x.b, live) ?? null : null }; }) }; });
}
export function pairOdds(BO, a, b) {
  const d = BO.level[a] - BO.level[b], x = d / (BO.sd * Math.SQRT2);
  const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return 0.5 * (1 + (x < 0 ? -y : y));
}
// Yahoo's box scores fill the final weeks the uploads file doesn't have.
export function mergeBox(box, Y) {
  for (const [w, Wk] of Object.entries(Y?.weeks || {})) if (Wk.status == 'postevent' && Wk.box && !box?.weeks?.[w]) { box ||= { weeks: {} }; box.weeks ||= {}; box.weeks[w] = Wk.box; }
  return box;
}
// Yahoo's box scores for the current week (/api/league, /api/live) on top of the rosters file: when
// Yahoo was read after the rosters file, each team's starters, bench and IR follow Yahoo's lineup (Oct 29,
// 2026: Tristan set eight empty slots after the 6:11 PM browser pull, and the odds counted those slots as
// empty and filled at once), and injury tags follow Yahoo's (box rows carry them since Oct 30, 2026).
// Players keep the file's projection and ESPN number; anyone new to the team comes in without them. A
// team Yahoo didn't send stays as the file has it.
const BOX_SLOT = { 'W/R/T': 'WRT', BN: null, IR: null };
// In the playoffs (Yahoo's current week after the regular season, playoffsFrom) nobody moves the rosters
// file on, so when Yahoo is on a later week than the file, the lineups come from Yahoo's week anyway and
// the file's projections are dropped, since they belong to the file's week (Matt, Oct 31, 2026).
export function liveRosters(R, Y, playoffsFrom = 15) {
  const cw = +Y?.currentWeek, moved = cw >= playoffsFrom && cw > +R?.week;
  const Wk = Y?.weeks?.[moved ? cw : R?.week];
  if (!Wk?.box || (!moved && cw != +R.week) || !(Date.parse(Y.syncedAt) > Date.parse(R.asOf || 0))) return R;
  const fresh = p => { if (!moved) return p; const { proj, espn, projected, projections, ...rest } = p; return rest; };
  return { ...R, ...(moved ? { week: cw } : {}), asOf: Y.syncedAt, teams: R.teams.map(t => {
    const B = Wk.box[t.name]; if (!B) return t;
    const had = new Map(t.players.map(p => [nameKey(p.name), fresh(p)]));
    const put = (r, slot) => { const p = { ...(had.get(nameKey(r[1])) || { name: r[1], nfl: r[2] }), slot, pos: slot == 'starter' ? (BOX_SLOT[r[0]] || r[0]) : r[3] };
      if (r.length > 6) { if (r[6]) p.inj = r[6]; else delete p.inj; }
      return p; };
    return { ...t, players: [...B.starters.filter(r => r[1]).map(r => put(r, 'starter')), ...B.bench.filter(r => r[1]).map(r => put(r, r[0] == 'IR' ? 'IR' : 'bench'))] };
  }) };
}
// Yahoo's transactions (/api/league's tx, Oct 30, 2026) on top of uploads/9feamg-transactions.json:
// every Yahoo move the file doesn't have yet, newest first, ahead of the file's. A file row (read from
// Yahoo's website, so it has no Yahoo key) is the same move when the manager, action and player match
// and its time is within 36 hours of Yahoo's, so a time zone slip can't count a move twice.
export function mergeTx(tx, Y) {
  if (!Y?.tx?.length) return tx;
  const year = +Y.season || new Date().getFullYear(), left = [...(tx || [])].map(t => ({ t, k: [t.manager, t.action, nameKey(t.player)].join('|'), at: parseCT(t.when, year).getTime() }));
  const add = Y.tx.filter(y => {
    const k = [y.manager, y.action, nameKey(y.player)].join('|'), i = left.findIndex(f => f.k == k && Math.abs(f.at - y.ts * 1000) < 36 * 3600e3);
    if (i < 0) return true;
    left.splice(i, 1); return false;
  });
  return add.length ? [...add, ...(tx || [])] : tx;
}
// FAAB left and adds per manager: Yahoo's own numbers when /api/league has them, else counted from
// the transactions. Returns { [m]: { left, adds } }.
export function faabOf(season, tx, Y) {
  const out = {}, budget = season.faabBudget ?? 100;
  for (const { m } of season.managers) out[m] = { left: budget, adds: 0 };
  for (const t of tx || []) if (t.action == 'add' && out[t.manager]) { out[t.manager].adds++; out[t.manager].left -= parseInt(String(t.faab || '').replace(/\D/g, '')) || 0; }
  for (const [m, y] of Object.entries(Y?.managers || {})) if (out[m] && y.faab != null) out[m] = { left: y.faab, adds: y.moves };
  return out;
}
// A player's fantasy points in a week: live points for the live week, else that week's box score.
export function pointsOf(season, box, name, w) {
  if (w == season.live?.week) return season.live?.playerPoints?.[name] ?? null;
  for (const t of Object.values(box?.weeks?.[w] || {})) { const p = [...t.starters, ...t.bench].find(x => x[1] == name); if (p) return p[4]; }
  return null;
}

// ---- Where a team's points come from ----
// Names are compared on letters and digits only (the draft has "JK Dobbins", box scores "J.K. Dobbins").
export const nameKey = n => String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// Every way a team got a player (draft pick, add, trade) with the points he scored for that team
// in the final weeks' box scores. Each week's points go to the team's latest way of getting him
// before his kickoff, so a player added, dropped and added again counts as two stints.
// Returns [{ m, player, pos, nfl, how: 'draft'|'add'|'trade', round, faab, waivers, at, started,
// starts, bench, weeks }], where faab is the winning bid (null for free agents) and at a Date
// (null for draft picks).
export function acquisitionsOf(season, box, draft, tx) {
  const bidOf = t => { const n = parseFloat(String(t.faab ?? '').replace('$', '')); return isNaN(n) ? null : n; }; // "$11" in the file
  const ev = {}, all = [], put = (m, name, a) => { a.m = m; a.player = name; a.started = 0; a.starts = 0; a.bench = 0; a.weeks = 0; all.push(a); (ev[m + '|' + nameKey(name)] ||= []).push(a); };
  for (const r of Object.values(draft?.rosters || {})) for (const p of r.picks || []) put(r.manager, p.player, { how: 'draft', round: p.round, overall: p.overall, pos: p.pos, nfl: p.nfl, at: null });
  for (const t of tx || []) if (t.action == 'add' || t.action == 'trade') put(t.manager, t.player, { how: t.action, pos: t.pos, nfl: t.nfl, at: parseCT(t.when, season.year), faab: bidOf(t), waivers: t.via == 'Waivers' });
  Object.values(ev).forEach(l => l.sort((a, b) => (a.at ?? -Infinity) - (b.at ?? -Infinity)));
  for (const [w, W] of Object.entries(box?.weeks || {})) for (const [m, T] of Object.entries(W)) {
    for (const [list, started] of [[T.starters, true], [T.bench, false]]) for (const p of list) {
      const kick = kickoffAt(season, +w, nflGameOf(season, p[2], +w) || 'Sun 12:00 PM');
      const a = (ev[m + '|' + nameKey(p[1])] || []).filter(a => !a.at || !kick || a.at < kick).pop();
      if (!a) continue;
      a.weeks++;
      if (started) { a.started += p[4] || 0; a.starts++; } else a.bench += p[4] || 0;
    }
  }
  return all;
}
// Where each team's started points came from (acquisitionsOf): draft picks, adds off waivers or free
// agency, streams (a kicker or defense added, usually a week at a time; Matt, Oct 22, 2026) and trades.
// wirePct leaves streams out, so it measures real pickups. Most wire-built team first.
export const isStream = a => a.how == 'add' && ['K', 'DEF'].includes(a.pos);
export function pointSources(season, box, draft, tx) {
  const A = acquisitionsOf(season, box, draft, tx);
  return season.managers.map(x => x.m).map(m => {
    const sum = ok => A.filter(a => a.m == m && ok(a)).reduce((t, a) => t + a.started, 0);
    const r = { m, draft: sum(a => a.how == 'draft'), wire: sum(a => a.how == 'add' && !isStream(a)), stream: sum(isStream), trade: sum(a => a.how == 'trade') };
    r.total = r.draft + r.wire + r.stream + r.trade; r.wirePct = r.total ? r.wire / r.total : 0;
    return r;
  }).sort((a, b) => b.wirePct - a.wirePct || b.wire - a.wire);
}

// ---- Lineup alerts (live week) ----
// ---- Season awards (Matt, Nov 8, 2026) ----
// The regular season so far, from the final scores and box scores (`box`, uploads/9feamg-boxscores.json
// after mergeBox), so it moves on by itself when a week goes final. Each award is { group, title, m
// (whose crest shows), value, line }; every line is plain fact, for the page and for the Booth.
// A bench swap only counts where the benched player could have played: same position, or a RB, WR or
// TE into the FLEX. The worst bench decision is the biggest swap that would have turned a loss into a
// win; if no swap ever did, the biggest swap.
// The six headline awards, in this order, for the awards link preview and the page's share image (Matt, Nov 16, 2026).
export const AWARD_HEADLINE = ['Highest score', 'Biggest blowout', 'Closest game', 'Luckiest team', 'Unluckiest team', 'Most points left on the bench'];
export const awardHeadline = awards => [...AWARD_HEADLINE.map(t => awards.find(a => a.title == t)).filter(Boolean), ...awards].filter((a, i, l) => l.indexOf(a) == i).slice(0, 6);
// A team's award count by kind (Dec 13, 2026): "3 trophies · 1 ouch", so four rough ones don't read like four trophies.
// short: the leading kind alone, for the share image's narrow tiles.
export const awardCount = (list, short) => {
  const g = list.filter(a => a.tone == 'good').length, r = list.filter(a => a.tone == 'rough').length, o = list.length - g - r;
  const parts = [g && g + (g == 1 ? ' trophy' : ' trophies'), r && r + ' ouch', o && o + ' other'].filter(Boolean);
  return short ? parts[0] || '' : parts.join(' · ');
};
export function seasonAwards(season, box, { tx } = {}) {
  const st = seasonStats(season, box), NF = Math.min(st.NF, season.regularSeasonWeeks || 14), SC = season.scores, PAIRS = season.schedule || {};
  if (!NF) return null;
  const n = x => (x < 0 ? '−' : '') + Math.abs(x).toFixed(2), sign = x => (x > 0 ? '+' : '') + n(x);
  const rank = (l, f) => [...l].sort((a, b) => f(b) - f(a));
  // "an 18.53 projection", "a 15.04 projection": eight, eleven and eighteen take "an".
  const an = v => (/^(8|11\.|18\.)/.test(v) ? 'an ' : 'a ') + v;
  const score = (a, b) => `${n(a)}–${n(b)}`, N = season.managers.length;
  const games = [];
  for (let w = 1; w <= NF; w++) for (const [a, b] of PAIRS[w] || []) {
    const sa = SC[a]?.[w - 1], sb = SC[b]?.[w - 1];
    if (sa == null || sb == null || sa == sb) continue;
    const [W, L, sw, sl] = sa > sb ? [a, b, sa, sb] : [b, a, sb, sa];
    const beat = (s, m) => season.managers.filter(x => x.m != m && SC[x.m][w - 1] < s).length;
    games.push({ w, W, L, sw, sl, gap: sw - sl, beatL: beat(sl, L), beatW: beat(sw, W) });
  }
  const teams = games.flatMap(g => [{ w: g.w, m: g.W, s: g.sw, opp: g.L, os: g.sl, won: true }, { w: g.w, m: g.L, s: g.sl, opp: g.W, os: g.sw, won: false }]);
  // Each award: the leader, a unit for its number, a tone (good, rough or neutral, for the trophy case)
  // and the runner-up (`next`), since the race moves every week (Matt, Nov 15, 2026).
  const out = [], add = (group, title, tone, unit, m, value, line, next) => out.push({ group, title, tone, unit, m, value, line, next: next || null });
  const nx = (m, value, w) => (m ? { m, value, w: w ?? null } : null);
  if (games.length) {
    const b = rank(games, g => g.gap), c = rank(games, g => -g.gap), hi = rank(teams, t => t.s), lo = rank(teams, t => -t.s);
    // Luck is all-play here like everywhere else: the loss that beat the most teams (then the higher score), the win
    // that beat the fewest (then the lower score). Dec 12, 2026: it was the highest losing score, which the line contradicted.
    const lost = rank(games, g => g.beatL * 1000 + g.sl), lucky = rank(games, g => -(g.beatW * 1000 + g.sw));
    // The winner's crest and credit on blowouts and close games (Matt, Nov 15, 2026).
    add('Games', 'Biggest blowout', 'good', 'margin', b[0].W, n(b[0].gap), `${b[0].W} beat ${b[0].L} ${score(b[0].sw, b[0].sl)} in Week ${b[0].w}, the biggest margin of the season.`, b[1] && nx(b[1].W, n(b[1].gap), b[1].w));
    add('Games', 'Closest game', 'good', 'margin', c[0].W, n(c[0].gap), `${c[0].W} held off ${c[0].L} ${score(c[0].sw, c[0].sl)} in Week ${c[0].w}, the closest finish of the season.`, c[1] && nx(c[1].W, n(c[1].gap), c[1].w));
    add('Games', 'Highest score', 'good', 'points', hi[0].m, n(hi[0].s), `${hi[0].m} scored ${n(hi[0].s)} against ${hi[0].opp} in Week ${hi[0].w}, the best score of the season.`, hi[1] && nx(hi[1].m, n(hi[1].s), hi[1].w));
    add('Games', 'Lowest score', 'rough', 'points', lo[0].m, n(lo[0].s), `${lo[0].m} scored ${n(lo[0].s)} against ${lo[0].opp} in Week ${lo[0].w}, the lowest score of the season.`, lo[1] && nx(lo[1].m, n(lo[1].s), lo[1].w));
    add('Games', 'Unluckiest loss', 'rough', 'points in a loss', lost[0].L, n(lost[0].sl), `${lost[0].L} lost to ${lost[0].W} ${score(lost[0].sl, lost[0].sw)} in Week ${lost[0].w}, with a score that beat ${lost[0].beatL} of the other ${N - 1} teams.`, lost[1] && nx(lost[1].L, n(lost[1].sl), lost[1].w));
    add('Games', 'Luckiest win', 'neutral', 'points in a win', lucky[0].W, n(lucky[0].sw), `${lucky[0].W} beat ${lucky[0].L} ${score(lucky[0].sw, lucky[0].sl)} in Week ${lucky[0].w}, with a score that beat ${lucky[0].beatW} of the other ${N - 1} teams.`, lucky[1] && nx(lucky[1].W, n(lucky[1].sw), lucky[1].w));
  }
  // Lineups and players, for the weeks with a box score.
  const swaps = [], left = [], starts = [], total = {};
  for (let w = 1; w <= NF; w++) for (const t of teams.filter(x => x.w == w)) {
    const bx = box?.weeks?.[w]?.[t.m]; if (!bx) continue;
    const opt = optimalLineup([...bx.starters, ...bx.bench]);
    left.push({ w, m: t.m, s: t.s, opt, gap: opt - t.s });
    (total[t.m] ||= { s: 0, opt: 0, wk: 0 }); total[t.m].s += t.s; total[t.m].opt += opt; total[t.m].wk++;
    for (const r of bx.starters) starts.push({ w, m: t.m, name: r[1], pts: r[4] || 0, proj: r[5] || 0, over: (r[4] || 0) - (r[5] || 0) });
    for (const bn of bx.bench.filter(r => r[0] == 'BN')) for (const s of bx.starters) {
      if (!(s[0] == bn[3] || (s[0] == 'W/R/T' && FLEX_POS.includes(bn[3])))) continue;
      const gain = bn[4] - s[4];
      if (gain > 0) swaps.push({ w, m: t.m, bn: bn[1], bp: bn[4], st: s[1], sp: s[4], gain, flips: !t.won && gain > t.os - t.s, by: t.os - t.s, opp: t.opp });
    }
  }
  // The worst bench decision is the biggest swap that would have turned a loss into a win (if none ever
  // did, the biggest swap), one per team-week so the runner-up is a different week.
  const flips = swaps.filter(s => s.flips), pool = rank(flips.length ? flips : swaps, s => s.gain).filter((s, i, l) => l.findIndex(x => x.w == s.w && x.m == s.m) == i);
  const worst = pool[0];
  if (worst) add('Lineups and moves', 'Worst bench decision', 'rough', 'point swing', worst.m, n(worst.gain), `${worst.m} started ${worst.st} (${n(worst.sp)}) over ${worst.bn} (${n(worst.bp)}) in Week ${worst.w}` + (worst.flips ? ` and lost to ${worst.opp} by ${n(worst.by)}. The swap would have won it.` : '.'), pool[1] && nx(pool[1].m, n(pool[1].gain), pool[1].w));
  if (left.length) { const l = rank(left, x => x.gap); add('Lineups and moves', 'Most points left on the bench', 'rough', 'points left', l[0].m, n(l[0].gap), `${l[0].m} scored ${n(l[0].s)} in Week ${l[0].w}, when the best possible lineup scored ${n(l[0].opt)}.`, l[1] && nx(l[1].m, n(l[1].gap), l[1].w)); }
  const eff = Object.entries(total).map(([m, t]) => ({ m, ...t, pct: t.s / t.opt }));
  if (eff.length) {
    const say = e => `${e.m} scored ${n(e.s)} of a possible ${n(e.opt)} points.`, pc = e => (e.pct * 100).toFixed(1) + '%';
    const hi = rank(eff, e => e.pct), lo = rank(eff, e => -e.pct);
    add('Lineups and moves', 'Highest lineup efficiency', 'good', 'of possible points', hi[0].m, pc(hi[0]), say(hi[0]), hi[1] && nx(hi[1].m, pc(hi[1])));
    add('Lineups and moves', 'Lowest lineup efficiency', 'rough', 'of possible points', lo[0].m, pc(lo[0]), say(lo[0]), lo[1] && nx(lo[1].m, pc(lo[1])));
  }
  // Pickups (needs the transactions): started points from players added off waivers or free agency
  // (kickers and defenses left out, as streams), and adds made, both through the last final week.
  if (tx?.length) {
    const end = weekEndAt(season, NF).getTime(), boxNF = { weeks: Object.fromEntries(Object.entries(box?.weeks || {}).filter(([w]) => +w <= NF)) };
    const by = {};
    for (const a of acquisitionsOf(season, boxNF, null, tx)) if (a.how == 'add' && !isStream(a) && a.started > 0) {
      const p = (by[a.m + '|' + a.player] ||= { m: a.m, player: a.player, started: 0, starts: 0 }); p.started += a.started; p.starts += a.starts;
    }
    const pk = rank(Object.values(by), p => p.started);
    if (pk[0]) add('Lineups and moves', 'Best pickup', 'good', 'started points', pk[0].m, n(pk[0].started), `${pk[0].m} added ${pk[0].player}, who has scored ${n(pk[0].started)} in ${pk[0].starts} start${pk[0].starts == 1 ? '' : 's'} since.`, pk[1] && nx(pk[1].m, n(pk[1].started)));
    const adds = {};
    for (const t of tx) if (t.action == 'add' && t.manager) { const at = parseCT(t.when, season.year); if (at && at.getTime() <= end) adds[t.manager] = (adds[t.manager] || 0) + 1; }
    const ad = rank(Object.entries(adds), e => e[1]);
    if (ad[0]) add('Lineups and moves', 'Most adds', 'neutral', 'adds', ad[0][0], String(ad[0][1]), `${ad[0][0]} made ${ad[0][1]} adds through Week ${NF}` + (ad[1] ? `, ${ad[0][1] - ad[1][1]} more than anyone else.` : '.'), ad[1] && nx(ad[1][0], String(ad[1][1])));
  }
  if (starts.length) {
    const top = rank(starts, x => x.pts), proj = starts.filter(x => x.proj > 0), up = rank(proj, x => x.over),
      // A starter who got hurt during the game (hurtInGame, from ESPN) did not bust (Matt, Nov 16, 2026).
      hurt = w => new Set(season.hurtInGame?.[w] || []), dn = rank(proj.filter(x => !hurt(x.w).has(x.name)), x => -x.over);
    add('Players', 'Top player week', 'good', 'points', top[0].m, n(top[0].pts), `${top[0].name} scored ${n(top[0].pts)} for ${top[0].m} in Week ${top[0].w}, the best start of the season.`, top[1] && nx(top[1].m, n(top[1].pts), top[1].w));
    if (up[0]) add('Players', 'Biggest boom', 'good', 'vs projection', up[0].m, '+' + n(up[0].over), `${up[0].name} scored ${n(up[0].pts)} on ${an(n(up[0].proj))} projection for ${up[0].m} in Week ${up[0].w}.`, up[1] && nx(up[1].m, '+' + n(up[1].over), up[1].w));
    if (dn[0]) add('Players', 'Biggest bust', 'rough', 'vs projection', dn[0].m, n(dn[0].over), `${dn[0].name} scored ${n(dn[0].pts)} on ${an(n(dn[0].proj))} projection for ${dn[0].m} in Week ${dn[0].w}.`, dn[1] && nx(dn[1].m, n(dn[1].over), dn[1].w));
    // The same three over the season (Matt, Nov 16, 2026): one player for one team, summed over his starts.
    // The bust leaves out the weeks he left a game hurt, like the weekly bust.
    const sum = list => Object.values(list.reduce((o, x) => { const k = x.m + '|' + x.name, y = (o[k] ||= { m: x.m, name: x.name, pts: 0, proj: 0, starts: 0 });
      y.pts += x.pts; y.proj += x.proj; y.starts++; return o; }, {})).map(y => ({ ...y, over: y.pts - y.proj }));
    const st = c => c + (c == 1 ? ' start' : ' starts');
    const all = sum(proj), healthy = sum(proj.filter(x => !hurt(x.w).has(x.name)));
    const sTop = rank(sum(starts), y => y.pts), sUp = rank(all, y => y.over), sDn = rank(healthy, y => -y.over);
    add('Players', 'Top player season', 'good', 'points', sTop[0].m, n(sTop[0].pts), `${sTop[0].name} has scored ${n(sTop[0].pts)} for ${sTop[0].m} in ${st(sTop[0].starts)}, the most by one player for one team.`, sTop[1] && nx(sTop[1].m, n(sTop[1].pts) + ' · ' + sTop[1].name));
    if (sUp[0]) add('Players', 'Season boom', 'good', 'vs projection', sUp[0].m, '+' + n(sUp[0].over), `${sUp[0].name} has scored ${n(sUp[0].pts)} on ${n(sUp[0].proj)} projected for ${sUp[0].m} in ${st(sUp[0].starts)}.`, sUp[1] && nx(sUp[1].m, '+' + n(sUp[1].over) + ' · ' + sUp[1].name));
    if (sDn[0]) add('Players', 'Season bust', 'rough', 'vs projection', sDn[0].m, n(sDn[0].over), `${sDn[0].name} has scored ${n(sDn[0].pts)} on ${n(sDn[0].proj)} projected for ${sDn[0].m} in ${st(sDn[0].starts)}` + (sDn[0] && proj.some(x => x.m == sDn[0].m && x.name == sDn[0].name && hurt(x.w).has(x.name)) ? ', not counting the game he left hurt.' : '.'), sDn[1] && nx(sDn[1].m, n(sDn[1].over) + ' · ' + sDn[1].name));
  }
  const rec = r => `${r.w}–${r.l} on ${r.xw.toFixed(2)} expected wins`;
  const lk = rank(st.rows, r => r.luck), ul = rank(st.rows, r => -r.luck), pa = rank(st.rows, r => r.pa), fa = rank(st.rows, r => -r.pa);
  add('Season', 'Luckiest team', 'neutral', 'wins vs expected', lk[0].m, sign(lk[0].luck), `${lk[0].m} is ${rec(lk[0])}.`, nx(lk[1].m, sign(lk[1].luck)));
  add('Season', 'Unluckiest team', 'rough', 'wins vs expected', ul[0].m, sign(ul[0].luck), `${ul[0].m} is ${rec(ul[0])}.`, nx(ul[1].m, sign(ul[1].luck)));
  add('Season', 'Most points against', 'rough', 'points against', pa[0].m, n(pa[0].pa), `Opponents have scored the most against ${pa[0].m}, ${n(pa[0].pa / NF)} a week.`, nx(pa[1].m, n(pa[1].pa)));
  add('Season', 'Easiest schedule', 'neutral', 'points against', fa[0].m, n(fa[0].pa), `Opponents have scored the fewest against ${fa[0].m}, ${n(fa[0].pa / NF)} a week.`, nx(fa[1].m, n(fa[1].pa)));
  // Steadiest and streakiest: the standard deviation of each team's weekly scores.
  const sd = season.managers.map(x => { const s = SC[x.m].slice(0, NF), avg = s.reduce((a, b) => a + b, 0) / s.length; return { m: x.m, avg, sd: Math.sqrt(s.reduce((a, b) => a + (b - avg) ** 2, 0) / s.length) }; });
  const steady = rank(sd, x => -x.sd), wild = rank(sd, x => x.sd);
  add('Season', 'Most consistent', 'good', 'typical swing', steady[0].m, '±' + n(steady[0].sd), `${steady[0].m} averages ${n(steady[0].avg)} a week and usually lands within ${n(steady[0].sd)} of it, the steadiest in the league.`, nx(steady[1].m, '±' + n(steady[1].sd)));
  add('Season', 'Wildest swings', 'neutral', 'typical swing', wild[0].m, '±' + n(wild[0].sd), `${wild[0].m} averages ${n(wild[0].avg)} a week but usually lands ${n(wild[0].sd)} away from it, the widest swings in the league.`, nx(wild[1].m, '±' + n(wild[1].sd)));
  return { through: NF, awards: out };
}

// ---- Playoff scenarios (Matt, Nov 8, 2026) ----
// Plain lines per team from the final scores so far and the games left (the live week counts as
// unplayed). Exact, not simulated: "could this team miss / make it?" comes down to who can be given
// which remaining wins, a small matching problem. Seeds go by wins, then points for, and points can't
// be known ahead, so a clinch must hold with every tie on wins going against the team and elimination
// must hold with every tie going for it. Off with more than 8 weeks left (too early, and too slow).
export function playoffScenarios(season, { through } = {}) {
  const MGR = season.managers.map(x => x.m), SC = season.scores, PAIRS = season.schedule || {}, N = MGR.length;
  const NF = Math.max(0, ...MGR.map(m => (SC[m] || []).length)), W0 = Math.min(through ?? NF, NF), R = season.regularSeasonWeeks || 14;
  const P = season.playoffTeams || 6, BYES = Math.max(0, 2 ** Math.ceil(Math.log2(P)) - P), left = R - W0;
  if (left <= 0 || left > 8) return null;
  for (let w = W0 + 1; w <= R; w++) if (!PAIRS[w]) return null;
  const wins = Object.fromEntries(MGR.map(m => [m, 0]));
  for (let w = 1; w <= W0; w++) for (const [a, b] of PAIRS[w] || []) {
    const sa = SC[a][w - 1], sb = SC[b][w - 1];
    if (sa > sb) wins[a]++; else if (sb > sa) wins[b]++; else { wins[a] += 0.5; wins[b] += 0.5; }
  }
  const G = []; for (let w = W0 + 1; w <= R; w++) for (const [a, b] of PAIRS[w]) G.push({ w, a, b });
  const combos = (l, k, fn, from = 0, pick = []) => {
    if (pick.length == k) return fn(pick);
    for (let i = from; i <= l.length - (k - pick.length); i++) if (combos(l, k, fn, i + 1, [...pick, l[i]])) return true;
    return false;
  };
  // Can every item take one of its options, with each option holding at most cap(option) items?
  const fits = (items, cap) => {
    const held = new Map();
    const place = (i, seen) => {
      for (const o of items[i]) {
        if (seen.has(o)) continue; seen.add(o);
        if (!held.has(o)) held.set(o, []);
        const l = held.get(o);
        if (l.length < cap(o)) { l.push(i); return true; }
        for (let k = 0; k < l.length; k++) if (place(l[k], seen)) { l[k] = i; return true; }
      }
      return false;
    };
    return items.every((_, i) => place(i, new Set()));
  };
  // Results so far under `fixed` ({ game index: winner }) with x's other games all going `mode`.
  const setup = (x, fixed, mode) => {
    const cur = { ...wins }, free = [];
    G.forEach((g, i) => {
      const w = fixed[i] ?? (g.a == x || g.b == x ? (mode == 'win' ? x : g.a == x ? g.b : g.a) : null);
      if (w) cur[w]++; else free.push(i);
    });
    return { cur, free, T: cur[x], others: MGR.filter(m => m != x) };
  };
  // Can x finish outside the top c, losing every tie?
  const canMiss = (x, c, fixed = {}) => {
    const { cur, free, T, others } = setup(x, fixed, 'lose');
    return combos(others, c, S => {
      const items = S.flatMap(t => { const n = Math.ceil(T - cur[t]); return n > 0 ? Array(n).fill(free.filter(i => G[i].a == t || G[i].b == t)) : []; });
      return items.length <= free.length && fits(items, () => 1);
    });
  };
  // Can x finish inside the top c, winning every tie? N - c other teams must stay at or below x.
  const canMake = (x, c, fixed = {}) => {
    const { cur, free, T, others } = setup(x, fixed, 'win');
    return combos(others, N - c, S => {
      if (S.some(t => cur[t] > T)) return false;
      const lim = Object.fromEntries(S.map(t => [t, Math.floor(T - cur[t])]));
      return fits(free.map(i => [G[i].a, G[i].b]), o => lim[o] ?? Infinity);
    });
  };
  const nextG = G.map((g, i) => i).filter(i => G[i].w == W0 + 1);
  // The fewest other Week W0 + 1 results that make test(fixed) true on top of `base`: one result, then two.
  const helped = (base, mine, test) => {
    const rest = nextG.filter(i => i != mine), res = i => [G[i].a, G[i].b].map(w => ({ i, w, l: w == G[i].a ? G[i].b : G[i].a }));
    const one = rest.flatMap(res).filter(r => test({ ...base, [r.i]: r.w }));
    if (one.length) return { one };
    const two = [];
    combos(rest, 2, ([p, q]) => { for (const r of res(p)) for (const s of res(q)) if (test({ ...base, [r.i]: r.w, [s.i]: s.w })) two.push([r, s]); return false; });
    return two.length ? { two } : null;
  };
  const list = a => a.length < 3 ? a.join(' or ') : a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1];
  const say = (h, key, word) => {
    if (h.one) return list(h.one.slice(0, 3).map(r => `a ${r[key]} ${word}`));
    const [r, s] = h.two[0];
    return `${word}${word == 'loss' ? 'es' : 's'} by ${r[key]} and ${s[key]}` + (h.two.length > 1 ? ' (other combinations work too)' : '');
  };
  const win = n => `${n} more win${n == 1 ? '' : 's'}`;
  return { through: W0, week: W0 + 1, left, teams: Object.fromEntries(MGR.map(x => {
    const mine = nextG.find(i => G[i].a == x || G[i].b == x), opp = G[mine].a == x ? G[mine].b : G[mine].a;
    const W = { [mine]: x }, L = { [mine]: opp }, lines = [];
    const t = { clinched: !canMiss(x, P), out: !canMake(x, P), byeClinched: BYES > 0 && !canMiss(x, BYES), winClinch: false, lossOut: false, lock: null, chance: null };
    if (t.clinched) lines.push('Clinched a playoff spot.');
    else if (t.out) lines.push('Eliminated from the playoffs.');
    else {
      t.winClinch = !canMiss(x, P, W); t.lossOut = !canMake(x, P, L);
      const h1 = t.winClinch ? null : helped(W, mine, f => !canMiss(x, P, f)), h2 = t.lossOut ? null : helped(L, mine, f => !canMake(x, P, f));
      if (t.winClinch) lines.push('Clinches a playoff spot with a win.'); else if (h1) lines.push(`Clinches a playoff spot with a win and ${say(h1, 'l', 'loss')}.`);
      if (t.lossOut) lines.push('Eliminated with a loss.'); else if (h2) lines.push(`Eliminated with a loss and ${say(h2, 'w', 'win')}.`);
      // How many more wins lock it, whichever games they come in, and the fewest that could be enough.
      const mineAll = G.map((g, i) => i).filter(i => G[i].a == x || G[i].b == x), fix = wonSet => Object.fromEntries(mineAll.map(i => [i, wonSet.includes(i) ? x : G[i].a == x ? G[i].b : G[i].a]));
      for (let k = 0; k <= left && t.lock == null; k++) if (!combos(mineAll, k, s => canMiss(x, P, fix(s)))) t.lock = k;
      for (let k = 0; k <= left && t.chance == null; k++) if (combos(mineAll, k, s => canMake(x, P, fix(s)))) t.chance = k;
      if (!lines.length) {
        if (t.lock != null) lines.push((t.lock == left ? 'Locks a playoff spot by winning out' : `Locks a playoff spot with ${win(t.lock)}`) + (t.chance < t.lock ? (t.chance ? `; ${t.chance} could be enough with help.` : '; could get in without another win, with help.') : '.'));
        else lines.push(`Can’t lock a spot on wins alone. Needs at least ${win(t.chance)} and help.`);
      }
    }
    if (t.byeClinched) lines.push('Clinched a first-round bye.');
    else if (BYES > 0 && !t.out && canMake(x, BYES)) {
      if (!canMiss(x, BYES, W)) lines.push('Clinches a bye with a win.');
      else { const h = helped(W, mine, f => !canMiss(x, BYES, f)); if (h) lines.push(`Clinches a bye with a win and ${say(h, 'l', 'loss')}.`); }
    }
    return [x, { ...t, lines }];
  })) };
}

// Starters a lineup needs (Yahoo: QB, 2 RB, 2 WR, TE, W/R/T, K, DEF).
export const SLOTS = { QB: 1, RB: 2, WR: 2, TE: 1, WRT: 1, K: 1, DEF: 1 };
// Starters who can't score and empty slots. A player's Out alert clears at his kickoff (Sunday noon
// when his game isn't on file); bye and empty-slot alerts clear at the week's last kickoff
// (Monday night when the schedule isn't on file), when nothing can be swapped in any more.
// noProj (Matt, Nov 8, 2026): a starter still to play with no projection from Yahoo or ESPN, which pins
// the team's live PROJ to Yahoo's pregame number (addLiveProj). Clears at his kickoff, like Out. It only
// means something when the starters come from the live week's rosters file, so callers check that;
// the playoffs have no player projections, so never there.
export function lineupIssues(season, starters, wk, livePts = {}, now = Date.now()) {
  const games = season.nfl?.[wk]?.games || [];
  const lastKick = games.length ? Math.max(0, ...games.map(g => kickoffAt(season, wk, g)?.getTime() || 0)) : kickoffAt(season, wk, 'Mon 7:15 PM')?.getTime() || 0;
  const open = now < lastKick, bye = [], out = [], empty = [], noProj = [];
  for (const p of starters) {
    if (livePts[p.name] != null) continue;
    if (onByeOf(season, p.nfl, wk)) { if (open) bye.push(p); continue; }
    const k = kickoffAt(season, wk, nflGameOf(season, p.nfl, wk) || 'Sun 12:00 PM');
    if (k && now >= k.getTime()) continue;
    if (['O', 'IR'].includes(String(p.inj || '').toUpperCase())) out.push(p);
    else if (!(p.proj > 0) && !(p.espn > 0) && wk <= (season.regularSeasonWeeks || 14)) noProj.push(p);
  }
  if (open) {
    const have = {}; starters.forEach(p => { have[p.pos] = (have[p.pos] || 0) + 1; });
    for (const [k, n] of Object.entries(SLOTS)) for (let i = have[k] || 0; i < n; i++) empty.push(k);
  }
  return { open, bye, out, empty, noProj };
}

// ---- The Wire: adds per manager and the line at the top of the tab ----
// "This week" is the fantasy week (from the end of last Monday night's game); Season is everything.
// The line is the first of these that's true, so the joke always matches the numbers:
//   1. Drop regret (this week): a player dropped in the window who has scored the most since another
//      manager picked him up.
//   2. Best pickup (this week): the add in the window with the most points since.
//   3. Adds vs record (Season, or this week when 1-2 don't apply): the busiest adder against the
//      best record among the light adders (fewer season adds than the league median).
//   4. Trades in the window, when nobody has added anyone (Matt, Nov 10, 2026): who got whom.
//   5. No adds in the window.
// "Since" counts a player's points in games that kicked off after the move (Sunday noon for weeks
// without a schedule on file). ptsOf(name, week) gives a player's points. Never FAAB amounts.
export function wireOf(season, tx, ptsOf, mode, now = Date.now()) {
  const MGR = season.managers.map(x => x.m), st = seasonStats(season, null), LW = season.live?.week, NF = st.NF;
  const ST = [...st.rows].sort(byStandings), recOf = m => { const r = ST.find(x => x.m == m); return r.w + '–' + r.l; };
  const seasonMode = mode == 'season', when = t => parseCT(t.when, season.year);
  const { wk, start: cut } = fantasyWeekAt(season, now);
  const adds = Object.fromEntries(MGR.map(m => [m, 0])), wkAdds = {};
  tx.forEach(t => { if (t.action == 'add' && t.manager in adds) { adds[t.manager]++; if (when(t) >= cut) wkAdds[t.manager] = (wkAdds[t.manager] || 0) + 1; } });
  const n = m => seasonMode ? adds[m] : wkAdds[m] || 0;
  const rows = [...MGR].sort((a, b) => n(b) - n(a)).map(m => ({ ...season.managers.find(x => x.m == m), n: n(m), rec: recOf(m) }));
  const byAdds = [...MGR].sort((a, b) => adds[b] - adds[a]), top = byAdds[0];
  const sorted = byAdds.map(m => adds[m]).sort((a, b) => a - b), mid = sorted.length / 2;
  const median = sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
  const light = MGR.filter(m => adds[m] < median), place = m => ST.findIndex(x => x.m == m);
  const pickLow = not => (light.length ? light : MGR).filter(m => m != not).sort((a, b) => place(a) - place(b))[0];
  const gameAt = (nfl, w) => kickoffAt(season, w, nflGameOf(season, nfl, w) || 'Sun 12:00 PM');
  const ptsSince = (t, at) => { let s = 0; for (let w = 1; w <= (LW || NF); w++) { const k = gameAt(t.nfl, w); if (k && k > at) s += ptsOf(t.player, w) || 0; } return s; };
  // Last names, unless another player on file shares it (Javonte, Kyren and Jameson Williams): then the full name.
  const nameOf = p => new Set(tx.filter(t => lastName(t.player) == lastName(p)).map(t => t.player)).size > 1 ? p : lastName(p);
  const who = t => t.pos == 'DEF' ? `the ${t.player} defense` : nameOf(t.player);
  const f2 = x => x.toFixed(2), s = (k, w) => k + (w == 1 ? '' : 's');
  const inWin = tx.filter(t => when(t) >= cut), dayOf = d => d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'America/Chicago' });
  const regret = inWin.filter(t => t.action == 'drop').map(d => {
    const at = when(d), pick = tx.filter(t => t.action == 'add' && t.player == d.player && t.manager != d.manager && when(t) >= at).sort((a, b) => when(a) - when(b))[0];
    return pick ? { d, pick, pts: ptsSince(d, when(pick)) } : null;
  }).filter(x => x && x.pts > 0).sort((a, b) => b.pts - a.pts)[0];
  const pickup = inWin.filter(t => t.action == 'add').map(a => ({ a, pts: ptsSince(a, when(a)) })).filter(x => x.pts > 0).sort((a, b) => b.pts - a.pts)[0];
  const topWk = Object.keys(wkAdds).sort((a, b) => wkAdds[b] - wkAdds[a])[0];
  // This window's trades, oldest first: one deal per time and pair of managers ("trade from <Yahoo team>").
  const teamMgr = Object.fromEntries(tx.map(t => [t.yahooTeam, t.manager])), deals = [];
  [...inWin].filter(t => t.action == 'trade' && MGR.includes(t.manager)).sort((a, b) => when(a) - when(b)).forEach(t => {
    const from = teamMgr[String(t.via || '').replace('trade from ', '')]; if (!from) return;
    let d = deals.find(x => x.when == t.when && x.got[t.manager] && x.got[from]);
    if (!d) deals.push(d = { when: t.when, got: { [t.manager]: [], [from]: [] } });
    d.got[t.manager].push(nameOf(t.player));
  });
  const list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0];
  // Each deal is told from the side of whoever traded most this week, so one name leads the line.
  const dealt = m => deals.filter(d => d.got[m]).length;
  const tradeLine = deals.map(d => {
    const [a, b] = Object.keys(d.got).sort((x, y) => dealt(y) - dealt(x));
    return `${a} got ${list(d.got[a])} from ${b}` + (d.got[b].length ? ` for ${list(d.got[b])}` : '');
  }).join('; ');
  const addsVsRecord = (m, lead) => {
    const low = pickLow(m), x = ST.find(r => r.m == m), y = ST.find(r => r.m == low);
    const end = x.w - x.l > y.w - y.l ? 'Turns out the waiver wire works.' : x.w - x.l < y.w - y.l ? (x.w > x.l ? (seasonMode ? 'Both are winning; one of them does more paperwork.' : 'Both are winning; only one is still shopping.') : 'Busy is not the same as good.')
      : adds[m] > adds[low] ? `Same record, ${adds[m] - adds[low]} more ${s('trip', adds[m] - adds[low])} to the waiver wire.` : 'Same record either way.';
    return `${lead} ${low} has made ${adds[low]}${seasonMode ? '' : ' all season'} and is ${recOf(low)}. ${end}`;
  };
  const line = seasonMode ? addsVsRecord(top, `${top} leads the league with ${adds[top]} ${s('add', adds[top])} and is ${recOf(top)}.`)
    : regret ? `${regret.d.manager} dropped ${who(regret.d)}. ${regret.pick.manager} picked ${regret.d.pos == 'DEF' ? 'it' : 'him'} up, and ${regret.d.pos == 'DEF' ? 'that defense' : lastName(regret.d.player)} has ${f2(regret.pts)} since.`
    : pickup ? `${pickup.a.manager} picked up ${who(pickup.a)} on ${dayOf(when(pickup.a))}. ${f2(pickup.pts)} since.`
    : topWk ? addsVsRecord(topWk, `${topWk} made ${wkAdds[topWk]} ${s('add', wkAdds[topWk])} this week and is ${recOf(topWk)}.`)
    : deals.length ? `${deals.length == 1 ? 'A trade' : deals.length + ' trades'} this week: ${tradeLine}.`
    : 'Nobody has added anyone this week. Suspiciously quiet.';
  return { mode: seasonMode ? 'season' : 'week', wk, cut, adds, wkAdds, rows, line, total: rows.reduce((a, r) => a + r.n, 0) };
}

// ---- League history (Matt, Dec 19, 2026): the History tab's all-time record book ----
// hist is data/history.json (the finished seasons, from Yahoo: scripts/history-build.mjs); the season in
// progress comes from season (scores, schedule, playoffs) and box, so the records move as it goes. Definitions
// follow fantasyhoff's record book: regular-season games for standings, luck, schedule and season records;
// the championship bracket (a seeded team's games until it loses) for playoff records; every game, consolation
// ones included, for single-game records. Each record keeps its leaderboard (rows), best first, ties sharing a rank.
// opt.all: include former managers (Sam, Vince, Joseph). By default the records and all-time standings show only
// this season's managers (Matt, Dec 19, 2026); seasons, champions and finals stay as they happened.
export function historyBook(hist, season, box, opt = {}) {
  const S = [...(hist?.seasons || [])].map(s => ({
    y: s.season, n: s.teams.length, done: true, regFinal: true, po: s.playoffTeams,
    teams: s.teams.map(t => ({ m: t[0], place: t[2], seed: t[3], w: t[4], l: t[5], t: t[6], pf: t[7], pa: t[8] })),
    games: s.games.map(g => ({ w: g[0], k: g[1], a: g[2], as: g[3], b: g[4], bs: g[5], r: g[6] })),
    lineups: s.lineups.map(l => ({ w: l[0], m: l[1], pts: l[2], opt: l[3] })),
    stars: s.stars.map(x => ({ w: x[0], m: x[1], name: x[2], pos: x[3], pts: x[4] })),
    franchise: s.franchise.map(x => ({ name: x[0], pos: x[1], m: x[2], pts: x[3] })),
    pos: (s.pos || []).map(x => ({ m: x[0], pos: x[1], pts: x[2], n: x[3] })),
    tx: (s.tx || []).map(t => ({ k: t[0], m: t[1], m2: t[2], faab: t[3], name: t[4] })),
    draft: (s.draft || []).map(d => ({ round: d[0], pick: d[1], m: d[2], name: d[3], pos: d[4] }))
  }));
  const Y = season?.year;
  if (season && Y && !S.some(s => s.y == Y)) {
    const R = season.regularSeasonWeeks || 14, SC = season.scores || {};
    const NF = Math.max(0, ...season.managers.map(x => (SC[x.m] || []).length));
    const games = [];
    for (let w = 1; w <= Math.min(NF, R); w++) for (const [a, b] of season.schedule?.[w] || []) {
      const as = SC[a]?.[w - 1], bs = SC[b]?.[w - 1];
      if (as != null && bs != null) games.push({ w, k: 'r', a, as, b, bs, r: as > bs ? 1 : bs > as ? 2 : 0 });
    }
    const PB = NF >= R ? playoffBracket(season) : null;
    for (const [w, gs] of Object.entries(PB?.weeks || {})) for (const g of gs) if (g.winner)
      games.push({ w: +w, k: ['Quarterfinal', 'Semifinal', 'Championship'].includes(g.label) ? 'p' : 'c', label: g.label, a: g.a, as: g.sa, b: g.b, bs: g.sb, r: g.winner == g.a ? 1 : 2 });
    const lineups = [], stars = [], fr = {}, pos = {};
    for (const g of games) for (const m of [g.a, g.b]) {
      const bx = box?.weeks?.[g.w]?.[m]; if (!bx) continue;
      lineups.push({ w: g.w, m, pts: m == g.a ? g.as : g.bs, opt: optimalLineup([...bx.starters, ...bx.bench]) });
      for (const r of bx.starters) {
        if (r[4] >= 30) stars.push({ w: g.w, m, name: r[1], pos: r[3], pts: r[4] });
        const k = r[1] + '|' + r[3] + '|' + m; fr[k] = (fr[k] || 0) + (r[4] || 0);
        if (g.k == 'r') { const q = (pos[m + '|' + r[3]] ||= { m, pos: r[3], pts: 0, n: 0 }); q.pts += r[4] || 0; q.n++; }
      }
    }
    const final = PB?.champion ? PB.places : null, live = hist?.live?.season == Y ? hist.live : null;
    const st = seasonStats(season, box).rows;
    S.push({ y: Y, n: season.managers.length, done: !!final, regFinal: NF >= R, po: season.playoffTeams || 6, livePulled: live?.pulledAt,
      teams: season.managers.map(x => { const r = st.find(z => z.m == x.m); return { m: x.m, place: final?.[x.m] ?? null, seed: PB?.seeds?.[x.m] ?? null, w: r?.w ?? 0, l: r?.l ?? 0, t: 0, pf: r?.pf ?? 0, pa: r?.pa ?? 0 }; }),
      games, lineups, stars, franchise: Object.entries(fr).map(([k, pts]) => { const [name, pos, m] = k.split('|'); return { name, pos, m, pts }; }),
      pos: Object.values(pos),
      tx: (live?.tx || []).map(t => ({ k: t[0], m: t[1], m2: t[2], faab: t[3], name: t[4] })),
      draft: (live?.draft || []).map(d => ({ round: d[0], pick: d[1], m: d[2], name: d[3], pos: d[4] })) });
  }
  if (!S.length) return null;
  S.sort((a, b) => a.y - b.y);
  const LAST = S.at(-1).y;
  const f2 = x => (x < 0 ? '−' : '') + Math.abs(x).toFixed(2), f1 = x => (x < 0 ? '−' : '') + Math.abs(x).toFixed(1);
  const sgn = x => (x > 0 ? '+' : '') + f2(x), int = x => Math.round(x).toLocaleString('en-US'), pct = x => (x * 100).toFixed(1) + '%';
  const fw = x => Number.isInteger(x) ? String(x) : x.toFixed(1), s_ = (n, w) => `${n} ${w}${n == 1 ? '' : 's'}`;
  const rec = (w, l, t) => `${w}–${l}${t ? '–' + t : ''}`;
  const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
  const by = (a, k) => a.reduce((o, x) => ((o[k(x)] ||= []).push(x), o), {});
  const current = new Set((season?.managers || []).map(x => x.m));
  // One row per team per game; regular-season rows also know how the week went league-wide.
  const rows = S.flatMap(s => s.games.flatMap(g => [[g.a, g.as, g.b, g.bs, 1], [g.b, g.bs, g.a, g.as, 2]].map(([m, pf, opp, pa, side]) =>
    ({ y: s.y, w: g.w, k: g.k, m, pf, opp, pa, win: g.r == 0 ? 0.5 : g.r == side ? 1 : 0 }))));
  const reg = rows.filter(r => r.k == 'r');
  const lgAvg = Object.fromEntries(S.map(s => { const a = reg.filter(r => r.y == s.y); return [s.y, a.length ? sum(a, r => r.pf) / a.length : 0]; }));
  for (const r of reg) {
    const wk = reg.filter(o => o.y == r.y && o.w == r.w && o.m != r.m);
    r.beat = wk.filter(o => o.pf < r.pf).length; r.of = wk.length; r.high = r.beat == r.of ? 1 : 0;
    r.top = r.beat >= (r.of + 1) / 2 ? 1 : 0; r.top3 = r.beat >= r.of - 2 ? 1 : 0; r.sched = r.pa / lgAvg[r.y] * 100;
  }
  const wk = r => `${r.y} Week ${r.w}`;
  const MIN = 20; // games, for the rate records
  // put(group, title, unit, items {m, v, ...}, {asc, fmt, line, sub, who}): the page shows the leader with its line
  // and the leaderboard; ties share a rank and the line says how many share first.
  const groups = [], cur = season?.managers?.length ? new Set(season.managers.map(x => x.m)) : null;
  const keep = m => opt.all || !cur || cur.has(m);
  const hSlug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const put = (group, title, unit, items, { asc = false, fmt = f2, line, sub = () => '', who = x => x.m, show } = {}) => {
    const a = items.filter(x => x.v != null && isFinite(x.v) && keep(x.m) && (x.m2 == null || keep(x.m2))).sort((x, y) => asc ? x.v - y.v : y.v - x.v);
    if (!a.length) return;
    const same = (x, y) => Math.abs(x - y) < 1e-9, top = a[0], tied = a.filter(x => same(x.v, top.v));
    const val = show || (x => fmt(x.v));
    const rows = a.slice(0, 15).map(x => ({ m: x.m, who: who(x), rank: 1 + a.filter(y => !same(y.v, x.v) && (asc ? y.v < x.v : y.v > x.v)).length, value: val(x), sub: sub(x), active: !!x.active }));
    let g = groups.find(x => x.group == group); if (!g) groups.push(g = { group, records: [] });
    g.records.push({ id: hSlug(group) + '-' + hSlug(title), title, unit, m: top.m, who: tied.length > 1 && tied.length <= 3 ? tied.map(who).join(', ') : who(top), value: val(top), line: tied.length > 1 ? `${tied.length} share it. ${line(top)}` : line(top), rows });
  };
  // ---- Careers (regular season) ----
  const yrs = by(S.flatMap(s => s.teams.map(t => ({ m: t.m, y: s.y }))), x => x.m);
  const span = m => { const ys = yrs[m].map(x => x.y).sort(); return ys[0] == ys.at(-1) ? String(ys[0]) : `${ys[0]}–${String(ys.at(-1)).slice(2)}`; };
  const regDone = s => s.regFinal;
  const titles = {}, finals = {}, apps = {}, lasts = {}, seeds1 = {}, ptsT = {}, apT = {};
  for (const s of S) {
    for (const t of s.teams) {
      if (s.done && t.place == 1) titles[t.m] = (titles[t.m] || 0) + 1;
      if (s.done && t.place <= 2) finals[t.m] = (finals[t.m] || 0) + 1;
      if (regDone(s) && t.seed && t.seed <= s.po) apps[t.m] = (apps[t.m] || 0) + 1;
      if (regDone(s) && t.seed == 1) seeds1[t.m] = (seeds1[t.m] || 0) + 1;
      if (s.done && t.place == s.n) lasts[t.m] = (lasts[t.m] || 0) + 1;
    }
    if (regDone(s)) {
      const sr = Object.entries(by(reg.filter(r => r.y == s.y), r => r.m));
      const pf = [...sr].sort((a, b) => sum(b[1], r => r.pf) - sum(a[1], r => r.pf))[0];
      const ap = [...sr].sort((a, b) => sum(b[1], r => r.beat) - sum(a[1], r => r.beat))[0];
      if (pf) ptsT[pf[0]] = (ptsT[pf[0]] || 0) + 1;
      if (ap) apT[ap[0]] = (apT[ap[0]] || 0) + 1;
    }
  }
  const po = by(rows.filter(r => r.k == 'p'), r => r.m);
  const C = Object.entries(by(reg, r => r.m)).map(([m, g]) => {
    const w = sum(g, r => r.win == 1), l = sum(g, r => r.win == 0), t = sum(g, r => r.win == 0.5), p = po[m] || [];
    const apw = sum(g, r => r.beat), apl = sum(g, r => r.of - r.beat), mw = sum(g, r => r.top);
    return { m, current: current.has(m), seasons: yrs[m].length, span: span(m), w, l, t, games: g.length, pct: (w + t / 2) / g.length, pf: sum(g, r => r.pf),
      xw: sum(g, r => r.beat / r.of), apw, apl, mw, ml: g.length - mw, high: sum(g, r => r.high), top: sum(g, r => r.top) / g.length,
      blow: g.filter(r => r.win == 1 && r.pf - r.pa >= 30).length, close: g.filter(r => r.win == 1 && r.pf - r.pa < 5).length,
      sched: sum(g, r => r.sched) / g.length, poW: sum(p, r => r.win == 1), poL: sum(p, r => r.win == 0), poPF: sum(p, r => r.pf), poG: p.length,
      titles: titles[m] || 0, finals: finals[m] || 0, apps: apps[m] || 0, lasts: lasts[m] || 0, seeds1: seeds1[m] || 0, ptsT: ptsT[m] || 0, apT: apT[m] || 0,
      record: rec(w, l, t) };
  });
  C.forEach(r => r.poRecord = rec(r.poW, r.poL));
  const CM = C.filter(r => r.games >= MIN), yrsSub = r => `${s_(r.seasons, 'season')} · ${r.record}`;
  const cLine = r => `${r.m} is ${r.record} in ${s_(r.seasons, 'season')} (${r.span}).`;
  put('Careers', 'Most wins', 'regular season', C.map(r => ({ ...r, v: r.w })), { fmt: String, sub: yrsSub, line: cLine });
  put('Careers', 'Most losses', 'regular season', C.map(r => ({ ...r, v: r.l })), { fmt: String, sub: yrsSub, line: cLine });
  put('Careers', 'Best win rate', `of games won · ${MIN}+ games`, CM.map(r => ({ ...r, v: r.pct })), { fmt: pct, sub: yrsSub, line: r => `${r.m} is ${r.record} in the regular season.` });
  put('Careers', 'Most points', 'regular season', C.map(r => ({ ...r, v: r.pf })), { fmt: int, sub: r => `${f2(r.pf / r.games)} a game`, line: r => `${r.m} has averaged ${f2(r.pf / r.games)} over ${r.games} games.` });
  put('Careers', 'Points per game', `${MIN}+ games`, CM.map(r => ({ ...r, v: r.pf / r.games })), { sub: r => `${r.games} games`, line: r => `${r.m} has scored ${int(r.pf)} in ${r.games} regular-season games.` });
  put('Careers', 'Best all-play record', 'every week against everyone', CM.map(r => ({ ...r, v: r.apw / (r.apw + r.apl) })), { fmt: pct, sub: r => rec(r.apw, r.apl), line: r => `${r.m} is ${rec(r.apw, r.apl)} counting every week against every other team.` });
  put('Careers', 'Most all-play wins', 'every week against everyone', C.map(r => ({ ...r, v: r.apw })), { fmt: String, sub: r => rec(r.apw, r.apl), line: r => `${r.m} is ${rec(r.apw, r.apl)} counting every week against every other team.` });
  put('Careers', 'Best record vs the median', 'a win for a top-half week', CM.map(r => ({ ...r, v: r.mw / r.games })), { fmt: pct, sub: r => rec(r.mw, r.ml), line: r => `${r.m} has finished in the top half of the league in ${r.mw} of ${r.games} weeks.` });
  put('Careers', 'Most weekly high scores', "the week's top score", C.map(r => ({ ...r, v: r.high })), { fmt: String, sub: r => `of ${r.games} weeks`, line: r => `${r.m} has had the league's top score in ${r.high} of ${r.games} regular-season weeks.` });
  put('Careers', 'Most blowout wins', 'won by 30 or more', C.map(r => ({ ...r, v: r.blow })), { fmt: String, sub: r => `of ${r.w} wins`, line: r => `${r.blow} of ${r.m}'s ${r.w} wins were by 30 or more.` });
  put('Careers', 'Most narrow wins', 'won by less than 5', C.map(r => ({ ...r, v: r.close })), { fmt: String, sub: r => `of ${r.w} wins`, line: r => `${r.close} of ${r.m}'s ${r.w} wins were by less than 5.` });
  put('Careers', 'Luckiest career', 'wins above all-play', CM.map(r => ({ ...r, v: r.w + r.t / 2 - r.xw })), { fmt: sgn, sub: r => `${r.record} · ${f2(r.xw)} all-play`, line: r => `${r.m} has won ${fw(r.w + r.t / 2)} games, ${f2(r.xw)} if every week were played against everyone.` });
  put('Careers', 'Unluckiest career', 'wins below all-play', CM.map(r => ({ ...r, v: r.w + r.t / 2 - r.xw })), { asc: true, fmt: sgn, sub: r => `${r.record} · ${f2(r.xw)} all-play`, line: r => `${r.m} has won ${fw(r.w + r.t / 2)} games, ${f2(r.xw)} if every week were played against everyone.` });
  put('Careers', 'Toughest career schedule', "opponents' points vs the league average", CM.map(r => ({ ...r, v: r.sched })), { fmt: x => f1(x) + '%', sub: r => `${r.games} games`, line: r => `${r.m}'s opponents have scored ${f1(r.sched)}% of the league's average that season.` });
  put('Careers', 'Easiest career schedule', "opponents' points vs the league average", CM.map(r => ({ ...r, v: r.sched })), { asc: true, fmt: x => f1(x) + '%', sub: r => `${r.games} games`, line: r => `${r.m}'s opponents have scored ${f1(r.sched)}% of the league's average that season.` });
  // ---- Playoffs and trophies ----
  const T = (title, unit, key, line) => put('Trophies', title, unit, C.filter(r => r[key]).map(r => ({ ...r, v: r[key] })), { fmt: String, sub: r => s_(r.seasons, 'season'), line });
  T('Championships', 'titles', 'titles', r => `${r.m} has won ${s_(r.titles, 'title')} in ${s_(r.seasons, 'season')}, ${r.poRecord} in the playoffs.`);
  T('Title game appearances', 'finals', 'finals', r => `${r.m} has played in ${s_(r.finals, 'championship game')} and won ${r.titles}.`);
  T('Playoff appearances', 'seasons in the playoffs', 'apps', r => `${r.m} has made the playoffs in ${r.apps} of ${s_(r.seasons, 'season')}.`);
  T('Regular-season titles', 'finished 1st', 'seeds1', r => `${r.m} has been the 1 seed ${s_(r.seeds1, 'time')}.`);
  T('Points titles', 'most points in a season', 'ptsT', r => `${r.m} has scored the most regular-season points ${s_(r.ptsT, 'time')}.`);
  T('All-play titles', 'best all-play record in a season', 'apT', r => `${r.m} has had the best all-play record ${s_(r.apT, 'time')}.`);
  T('Last-place finishes', 'finished last', 'lasts', r => `${r.m} has finished last ${s_(r.lasts, 'time')}.`);
  put('Trophies', 'Most playoff wins', 'championship bracket', C.filter(r => r.poG).map(r => ({ ...r, v: r.poW - r.poL / 100 })), { show: r => String(r.poW), sub: r => r.poRecord, line: r => `${r.m} is ${r.poRecord} in the playoffs, with ${s_(r.titles, 'title')}.` });
  put('Trophies', 'Most playoff losses', 'championship bracket', C.filter(r => r.poL).map(r => ({ ...r, v: r.poL })), { fmt: String, sub: r => r.poRecord, line: r => `${r.m} is ${r.poRecord} in the playoffs.` });
  put('Trophies', 'Most playoff points', 'championship bracket', C.filter(r => r.poG).map(r => ({ ...r, v: r.poPF })), { sub: r => s_(r.poG, 'game'), line: r => `${r.m} has scored ${f2(r.poPF)} in ${s_(r.poG, 'playoff game')}, ${f2(r.poPF / r.poG)} a game.` });
  // ---- Single seasons (regular season) ----
  const SS = Object.values(by(reg.filter(r => regDone(S.find(s => s.y == r.y))), r => r.m + '|' + r.y)).map(g => {
    const w = sum(g, r => r.win == 1), l = sum(g, r => r.win == 0), t = sum(g, r => r.win == 0.5), pf = sum(g, r => r.pf), pa = sum(g, r => r.pa);
    const mean = pf / g.length, sd = Math.sqrt(sum(g, r => (r.pf - mean) ** 2) / g.length);
    return { m: g[0].m, y: g[0].y, games: g.length, w, l, t, pct: (w + t / 2) / g.length, pf, pa, mean, sd, apw: sum(g, r => r.beat), apl: sum(g, r => r.of - r.beat),
      mw: sum(g, r => r.top), high: sum(g, r => r.high), luck: w + t / 2 - sum(g, r => r.beat / r.of), sched: sum(g, r => r.sched) / g.length, record: rec(w, l, t) };
  });
  const ys = r => `${r.y} · ${r.record}`, sLine = r => `${r.m} went ${r.record} in ${r.y}, with ${f2(r.pf)} points.`;
  put('Single season', 'Best record', 'in a regular season', SS.map(r => ({ ...r, v: r.pct * 1e4 + r.pf / 1e4 })), { show: r => r.record, sub: r => String(r.y), line: sLine });
  put('Single season', 'Worst record', 'in a regular season', SS.map(r => ({ ...r, v: -r.pct * 1e4 - r.pf / 1e4 })), { show: r => r.record, sub: r => String(r.y), line: sLine });
  put('Single season', 'Most points', 'in a regular season', SS.map(r => ({ ...r, v: r.pf })), { sub: ys, line: r => `${r.m} scored ${f2(r.pf)} in ${r.y} (${f2(r.mean)} a game) and went ${r.record}.` });
  put('Single season', 'Fewest points', 'per game, in a regular season', SS.map(r => ({ ...r, v: r.mean })), { asc: true, sub: ys, line: r => `${r.m} averaged ${f2(r.mean)} in ${r.y} (${f2(r.pf)} in all) and went ${r.record}.` });
  put('Single season', 'Best point differential', 'points for minus against', SS.map(r => ({ ...r, v: r.pf - r.pa })), { fmt: sgn, sub: ys, line: r => `${r.m} scored ${f2(r.pf)} and allowed ${f2(r.pa)} in ${r.y}.` });
  put('Single season', 'Worst point differential', 'points for minus against', SS.map(r => ({ ...r, v: r.pf - r.pa })), { asc: true, fmt: sgn, sub: ys, line: r => `${r.m} scored ${f2(r.pf)} and allowed ${f2(r.pa)} in ${r.y}.` });
  put('Single season', 'Best all-play season', 'every week against everyone', SS.map(r => ({ ...r, v: r.apw / (r.apw + r.apl) })), { fmt: pct, sub: r => `${r.y} · ${rec(r.apw, r.apl)}`, line: r => `${r.m} went ${rec(r.apw, r.apl)} against the whole league in ${r.y}, ${r.record} on the schedule.` });
  put('Single season', 'Worst all-play season', 'every week against everyone', SS.map(r => ({ ...r, v: r.apw / (r.apw + r.apl) })), { asc: true, fmt: pct, sub: r => `${r.y} · ${rec(r.apw, r.apl)}`, line: r => `${r.m} went ${rec(r.apw, r.apl)} against the whole league in ${r.y}, ${r.record} on the schedule.` });
  put('Single season', 'Best season vs the median', 'top-half weeks', SS.map(r => ({ ...r, v: r.mw / r.games })), { fmt: pct, sub: r => `${r.y} · ${rec(r.mw, r.games - r.mw)}`, line: r => `${r.m} finished in the top half in ${r.mw} of ${r.games} weeks in ${r.y}.` });
  put('Single season', 'Most weekly high scores', 'in a season', SS.map(r => ({ ...r, v: r.high })), { fmt: String, sub: ys, line: r => `${r.m} had the league's top score ${s_(r.high, 'time')} in ${r.y}.` });
  put('Single season', 'Luckiest season', 'wins above all-play', SS.map(r => ({ ...r, v: r.luck })), { fmt: sgn, sub: ys, line: r => `${r.m} went ${r.record} in ${r.y}, ${sgn(r.luck)} wins against what the scores earned.` });
  put('Single season', 'Unluckiest season', 'wins below all-play', SS.map(r => ({ ...r, v: r.luck })), { asc: true, fmt: sgn, sub: ys, line: r => `${r.m} went ${r.record} in ${r.y}, ${sgn(r.luck)} wins against what the scores earned.` });
  put('Single season', 'Toughest schedule', "opponents' points vs the league average", SS.map(r => ({ ...r, v: r.sched })), { fmt: x => f1(x) + '%', sub: ys, line: r => `${r.m}'s ${r.y} opponents scored ${f1(r.sched)}% of the league average, ${f2(r.pa)} in all.` });
  put('Single season', 'Easiest schedule', "opponents' points vs the league average", SS.map(r => ({ ...r, v: r.sched })), { asc: true, fmt: x => f1(x) + '%', sub: ys, line: r => `${r.m}'s ${r.y} opponents scored ${f1(r.sched)}% of the league average, ${f2(r.pa)} in all.` });
  put('Single season', 'Most consistent season', 'standard deviation of weekly scores', SS.map(r => ({ ...r, v: r.sd })), { asc: true, sub: ys, line: r => `${r.m} averaged ${f2(r.mean)} in ${r.y} and usually landed within ${f2(r.sd)} of it.` });
  put('Single season', 'Wildest season', 'standard deviation of weekly scores', SS.map(r => ({ ...r, v: r.sd })), { sub: ys, line: r => `${r.m} averaged ${f2(r.mean)} in ${r.y} but usually landed ${f2(r.sd)} away from it.` });
  // ---- Games (every game) ----
  const won = rows.filter(r => r.win == 1), gsub = r => `${wk(r)}${r.k == 'r' ? '' : r.k == 'p' ? ' · playoffs' : ' · consolation'}`;
  const vs = (r, v = 'beat') => `${r.m} ${v} ${r.opp} ${f2(r.pf)}–${f2(r.pa)} in ${wk(r)}${r.k == 'p' ? ' (playoffs)' : r.k == 'c' ? ' (consolation)' : ''}.`;
  const gv = r => `${gsub(r)} · vs ${r.opp}`;
  put('Games', 'Highest score', 'points', rows.map(r => ({ ...r, v: r.pf })), { sub: gv, line: r => vs(r, r.win == 1 ? 'beat' : 'lost to') });
  put('Games', 'Lowest score', 'points', rows.map(r => ({ ...r, v: r.pf })), { asc: true, sub: gv, line: r => vs(r, r.win == 1 ? 'beat' : 'lost to') });
  put('Games', 'Biggest blowout', 'margin', won.map(r => ({ ...r, v: r.pf - r.pa })), { sub: gv, line: r => vs(r) });
  put('Games', 'Closest game', 'margin', won.map(r => ({ ...r, v: r.pf - r.pa })), { asc: true, sub: gv, line: r => vs(r) });
  put('Games', 'Highest combined score', 'both teams', won.map(r => ({ ...r, v: r.pf + r.pa })), { sub: gv, line: r => vs(r) });
  put('Games', 'Lowest combined score', 'both teams', won.map(r => ({ ...r, v: r.pf + r.pa })), { asc: true, sub: gv, line: r => vs(r) });
  put('Games', 'Highest score in a loss', 'points', rows.filter(r => r.win == 0).map(r => ({ ...r, v: r.pf })), { sub: gv, line: r => vs(r, 'lost to') });
  put('Games', 'Lowest score in a win', 'points', won.map(r => ({ ...r, v: r.pf })), { asc: true, sub: gv, line: r => vs(r) });
  // ---- Players and lineups ----
  const stars = S.flatMap(s => s.stars.map(x => ({ ...x, y: s.y })));
  put('Players', 'Best player game', 'points as a starter', stars.map(x => ({ ...x, v: x.pts })), { who: x => x.name, sub: x => `${x.pos} · ${x.m} · ${wk(x)}`, line: x => `${x.name} (${x.pos}) scored ${f2(x.pts)} for ${x.m} in ${wk(x)}.` });
  const frAll = S.flatMap(s => s.franchise);
  const fr = Object.values(by(frAll, x => x.name + '|' + x.m)).map(a => ({ ...a[0], v: sum(a, x => x.pts) }));
  put('Players', 'Franchise player', 'starter points for one team', fr, { who: x => x.name, sub: x => `${x.pos} · ${x.m}`, line: x => `${x.name} (${x.pos}) has scored ${f2(x.v)} as ${x.m}'s starter, the most any player has for one team.` });
  const pp = Object.values(by(frAll, x => x.name + '|' + x.pos)).map(a => { const t = Object.entries(by(a, x => x.m)).sort((p, q) => sum(q[1], x => x.pts) - sum(p[1], x => x.pts)); return { ...a[0], m: t[0][0], teams: t.length, v: sum(a, x => x.pts) }; });
  put('Players', 'Most career player points', 'as a starter, any team', pp, { who: x => x.name, sub: x => `${x.pos} · ${s_(x.teams, 'team')}`, line: x => `${x.name} (${x.pos}) has scored ${f2(x.v)} in this league's lineups for ${s_(x.teams, 'team')}, most of it for ${x.m}.` });
  // Position crown: a manager's points per start at a position against the league's, 100 = the league average (regular season).
  const allPos = S.flatMap(s => s.pos.map(x => ({ ...x, y: s.y })));
  const lgPos = Object.fromEntries(Object.entries(by(allPos, x => x.pos)).map(([p, a]) => [p, sum(a, x => x.pts) / sum(a, x => x.n)]));
  const pc = Object.values(by(allPos, x => x.m + '|' + x.pos)).map(a => ({ m: a[0].m, pos: a[0].pos, n: sum(a, x => x.n), yrs: new Set(a.map(x => x.y)).size, v: sum(a, x => x.pts) / sum(a, x => x.n) / lgPos[a[0].pos] * 100 })).filter(x => x.n >= 20);
  put('Players', 'Position crown', 'points per start vs the league (100)', pc, { fmt: f1, sub: x => `${x.pos} · ${s_(x.yrs, 'season')}`, line: x => `${x.m}'s ${x.pos} starters have scored ${f1(Math.abs(x.v - 100))}% ${x.v >= 100 ? 'more' : 'less'} than the league's average ${x.pos}, over ${x.n} starts.` });
  const lu = S.flatMap(s => s.lineups.map(l => ({ ...l, y: s.y })));
  put('Players', 'Most points left on the bench', 'best lineup minus the one played', lu.map(l => ({ ...l, v: l.opt - l.pts })), { sub: wk, line: l => `${l.m} scored ${f2(l.pts)} in ${wk(l)}; the best lineup on that roster had ${f2(l.opt)}.` });
  // Start/sit over a career: points left on the bench a week, regular season (Matt, Dec 19, 2026).
  const regKey = new Set(reg.map(r => r.y + '|' + r.w + '|' + r.m));
  const bench = Object.entries(by(lu.filter(l => regKey.has(l.y + '|' + l.w + '|' + l.m)), l => l.m)).map(([m, a]) => ({ m, n: a.length, lost: sum(a, l => l.opt - l.pts), v: sum(a, l => l.opt - l.pts) / a.length })).filter(x => x.n >= MIN);
  // Both ends of it are records (Matt, Dec 19, 2026): fewest is fantasyhoff's "Best bench discipline".
  const benchOpt = { sub: x => `${x.n} weeks · ${int(x.lost)} in all` };
  put('Players', 'Best bench discipline', `fewest points left on the bench a week · ${MIN}+ weeks`, bench, { ...benchOpt, asc: true, line: x => `${x.m} leaves the fewest points on the bench: ${f2(x.v)} a week, ${int(x.lost)} in ${x.n} regular-season weeks.` });
  put('Players', 'Worst bench discipline', `most points left on the bench a week · ${MIN}+ weeks`, bench, { ...benchOpt, line: x => `${x.m} leaves the most points on the bench: ${f2(x.v)} a week, ${int(x.lost)} in ${x.n} regular-season weeks.` });
  put('Players', 'Highest optimal lineup', 'the best lineup a roster had', lu.map(l => ({ ...l, v: l.opt })), { sub: l => `${wk(l)} · played ${f2(l.pts)}`, line: l => `${l.m}'s roster could have scored ${f2(l.opt)} in ${wk(l)}; the lineup played scored ${f2(l.pts)}.` });
  put('Players', 'Perfect lineups', 'weeks that matched the best lineup', Object.entries(by(lu, l => l.m)).map(([m, a]) => ({ m, n: a.length, v: a.filter(l => l.opt - l.pts < 0.005).length })), { fmt: String, sub: x => `of ${x.n} weeks`, line: x => `${x.m} has started the best possible lineup in ${x.v} of ${x.n} weeks.` });
  // ---- Streaks: weekly ones run across seasons (regular season); season ones count seasons in a row ----
  const lastWk = Object.fromEntries(Object.entries(by(reg, r => r.m)).map(([m, a]) => [m, a.reduce((x, y) => (y.y > x.y || (y.y == x.y && y.w > x.w) ? y : x))]));
  const runs = (m, ok) => {
    let best = null, cur = 0, from = null;
    for (const r of reg.filter(r => r.m == m).sort((a, b) => a.y - b.y || a.w - b.w)) { if (ok(r)) { if (!cur) from = r; cur++; if (!best || cur > best.n) best = { n: cur, from, to: r }; } else cur = 0; }
    if (best && best.to === lastWk[m] && current.has(m) && best.to.y == LAST) best.active = true;
    return best;
  };
  const sp = x => x.from.y == x.to.y ? `${x.from.y} Weeks ${x.from.w}–${x.to.w}` : `${x.from.y} W${x.from.w} to ${x.to.y} W${x.to.w}`;
  const W = (title, unit, ok, verb) => put('Streaks', title, unit, C.map(r => ({ m: r.m, ...(runs(r.m, ok) || {}) })).filter(x => x.n).map(x => ({ ...x, v: x.n })), { fmt: String, sub: x => sp(x) + (x.active ? ' · active' : ''), line: x => `${x.m} ${verb(x.n)}, ${sp(x)}${x.active ? ', and it is still going' : ''}.` });
  W('Longest win streak', 'games in a row', r => r.win == 1, n => `won ${n} straight`);
  W('Longest losing streak', 'games in a row', r => r.win == 0, n => `lost ${n} straight`);
  W('Top-half streak', 'weeks in a row', r => r.top, n => `finished in the top half ${n} weeks running`);
  W('Top-three streak', 'weeks in a row', r => r.top3, n => `finished in the top three ${n} weeks running`);
  W('High-score drought', "weeks without the week's top score", r => !r.high, n => `went ${n} weeks without the league's top score`);
  W('Top-half drought', 'weeks in a row in the bottom half', r => !r.top, n => `finished in the bottom half ${n} weeks running`);
  const sRuns = (m, ok, need) => {
    const a = S.filter(s => need(s) && s.teams.some(t => t.m == m)).map(s => ({ s, t: s.teams.find(t => t.m == m) }));
    let best = null, cur = 0, from = null;
    for (const x of a) { if (ok(x)) { if (!cur) from = x.s.y; cur++; if (!best || cur > best.n) best = { n: cur, from, to: x.s.y }; } else cur = 0; }
    const lastOk = S.filter(need).at(-1)?.y;
    if (best && current.has(m) && best.to == lastOk && a.at(-1)?.s.y == lastOk) best.active = true;
    return best;
  };
  const SR = (title, unit, ok, verb, need = regDone) => put('Streaks', title, unit, C.map(r => ({ m: r.m, ...(sRuns(r.m, ok, need) || {}) })).filter(x => x.n).map(x => ({ ...x, v: x.n })), { fmt: String, sub: x => (x.from == x.to ? String(x.from) : `${x.from}–${x.to}`) + (x.active ? ' · active' : ''), line: x => `${x.m} ${verb(x.n)}${x.from == x.to ? ` in ${x.from}` : `, ${x.from} to ${x.to}`}${x.active ? ', and counting' : ''}.` });
  SR('Winning-season streak', 'seasons in a row over .500', x => x.t.w > x.t.l, n => n == 1 ? 'had a winning season' : `had ${n} winning seasons in a row`);
  SR('Playoff streak', 'seasons in a row', x => x.t.seed && x.t.seed <= x.s.po, n => n == 1 ? 'made the playoffs' : `made the playoffs ${n} years running`);
  SR('Playoff drought', 'seasons in a row missing them', x => !(x.t.seed && x.t.seed <= x.s.po), n => n == 1 ? 'missed the playoffs' : `missed the playoffs ${n} years running`);
  SR('Title game streak', 'finals in a row', x => x.t.place && x.t.place <= 2, n => n == 1 ? 'played for the title' : `played for the title ${n} years running`, s => s.done);
  SR('Championship streak', 'titles in a row', x => x.t.place == 1, n => n == 1 ? 'won the title' : `won ${n} titles in a row`, s => s.done);
  // ---- Front office: every add, drop, add/drop and trade (no commissioner moves); this season's as of the last pull ----
  const tx = S.flatMap(s => s.tx.map(t => ({ ...t, y: s.y })));
  if (tx.length) {
    const mine = tx.flatMap(t => t.k == 't' ? [t, { ...t, m: t.m2, m2: t.m }] : [t]).filter(t => t.m);
    const fo = Object.entries(by(mine, t => t.m));
    put('Front office', 'Most roster moves', 'adds, drops and trades', fo.map(([m, a]) => ({ m, v: a.length, s: new Set(a.map(t => t.y)).size })), { fmt: String, sub: x => `${f1(x.v / x.s)} a season`, line: x => `${x.m} has made ${x.v} moves in ${s_(x.s, 'season')}, ${f1(x.v / x.s)} a season.` });
    put('Front office', 'Most moves in a season', 'adds, drops and trades', Object.values(by(mine, t => t.m + '|' + t.y)).map(a => ({ m: a[0].m, y: a[0].y, v: a.length })), { fmt: String, sub: x => String(x.y), line: x => `${x.m} made ${x.v} moves in ${x.y}.` });
    put('Front office', 'Most trades', 'trades made', fo.map(([m, a]) => ({ m, v: a.filter(t => t.k == 't').length })).filter(x => x.v), { fmt: String, sub: x => s_(yrs[x.m]?.length || 1, 'season'), line: x => `${x.m} has made ${s_(x.v, 'trade')}.` });
    const pairs = Object.entries(by(tx.filter(t => t.k == 't' && t.m && t.m2), t => [t.m, t.m2].sort().join('|'))).map(([k, a]) => { const [m, m2] = k.split('|'); return { m, m2, v: a.length }; });
    put('Front office', 'Favorite trade partners', 'trades between two teams', pairs, { fmt: String, who: x => `${x.m} & ${x.m2}`, line: x => `${x.m} and ${x.m2} have traded with each other ${s_(x.v, 'time')}.` });
    const bids = tx.filter(t => t.faab != null && t.name && t.m);
    put('Front office', 'Biggest FAAB bid', 'dollars on one player', bids.map(t => ({ ...t, v: t.faab })), { fmt: x => '$' + x, who: t => t.name, sub: t => `${t.m} · ${t.y}`, line: t => `${t.m} paid $${t.faab} for ${t.name} in ${t.y}.` });
  }
  // ---- The standings, champions and seasons ----
  const former = cur ? [...new Set(C.map(r => r.m))].filter(m => !cur.has(m)) : [];
  const standings = C.filter(r => keep(r.m)).map(r => ({ ...r })).sort((a, b) => b.titles - a.titles || b.pct - a.pct);
  const label = (s, g) => {
    if (g.label) return g.label;
    if (g.k == 'c') {
      // Two bracket teams meeting after losing in the same round: the 3rd-place or 5th-place game.
      const lost = m => s.games.filter(x => x.k == 'p' && x.w < g.w && (x.r == 1 ? x.b : x.a) == m).map(x => label(s, x))[0];
      const la = lost(g.a), lb = lost(g.b);
      return la && la == lb ? (la == 'Semifinal' ? '3rd place' : la == 'Quarterfinal' ? '5th place' : 'Consolation') : 'Consolation';
    }
    const pw = [...new Set(s.games.filter(x => x.k == 'p').map(x => x.w))].sort((a, b) => b - a);
    return ['Championship', 'Semifinal', 'Quarterfinal'][pw.indexOf(g.w)] || 'Playoffs';
  };
  const seasons = [...S].reverse().map(s => {
    const by1 = p => s.teams.find(t => t.place == p)?.m || null;
    const fin = s.done ? s.games.filter(x => x.k == 'p').sort((a, b) => b.w - a.w)[0] : null;
    const champ = by1(1), cs = fin ? (fin.a == champ ? [fin.as, fin.bs] : [fin.bs, fin.as]) : null;
    const sr = Object.entries(by(reg.filter(r => r.y == s.y), r => r.m)).sort((a, b) => sum(b[1], r => r.pf) - sum(a[1], r => r.pf))[0];
    const slot = champ ? s.draft.find(d => d.m == champ && d.round == 1)?.pick ?? null : null;
    const mvp = champ ? Object.values(by(s.franchise.filter(x => x.m == champ), x => x.name)).map(a => ({ name: a[0].name, pos: a[0].pos, pts: sum(a, x => x.pts) })).sort((a, b) => b.pts - a.pts)[0] || null : null;
    const order = [...s.teams].sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || (a.seed ?? 99) - (b.seed ?? 99) || (b.w - a.w) || (b.pf - a.pf));
    return { y: s.y, done: s.done, regFinal: s.regFinal, n: s.n, po: s.po, champ, runner: by1(2), last: by1(s.n), score: cs ? `${f2(cs[0])}–${f2(cs[1])}` : '',
      top: s.teams.find(t => t.seed == 1)?.m || null, pointsLeader: sr ? { m: sr[0], pf: sum(sr[1], r => r.pf) } : null, slot, mvp,
      teams: order.map((t, i) => ({ m: t.m, place: t.place, seed: t.seed, record: rec(t.w, t.l, t.t), pf: t.pf, pa: t.pa, rank: t.place ?? i + 1 })),
      playoffs: s.games.filter(g => g.k != 'r').sort((a, b) => b.w - a.w || (a.k == 'p' ? -1 : 1)).map(g => ({ w: g.w, label: label(s, g), k: g.k, win: g.r == 1 ? g.a : g.b, lose: g.r == 1 ? g.b : g.a, ws: Math.max(g.as, g.bs), ls: Math.min(g.as, g.bs) })) };
  });
  const champions = seasons.map(s => ({ y: s.y, done: s.done, champ: s.champ, runner: s.runner, last: s.last, n: s.n, score: s.score, top: s.top }));
  return { from: S[0].y, to: LAST, former, all: !!opt.all, standings, champions, seasons, groups, livePulled: S.at(-1).livePulled || null };
}
