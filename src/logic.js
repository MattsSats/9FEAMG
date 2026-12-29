// App logic. build.cjs splices this into src/app.html's x-dc script before bundling.
// All season numbers come from data/season.js (window.SEASON).
// Yahoo sync (window.YAHOO from /api/league) fills in the numbers: final scores, schedule,
// and the live week's scores and player points; during games window.YAHOO_LIVE (/api/live, read
// from Yahoo about once a minute) goes on top with the same merge, so the newest read wins. Booth lines, captions and parlays stay in season.js.
// The league math the server also runs (api/_shared.js) is pasted in here by build.cjs:
/*SHARED*/
// Everything computed from the season data (data/season.js, with Yahoo's sync and live read on top).
// derive() sets it at load, and again when the game-day poll brings new numbers for the same week, so
// the page redraws in place instead of reloading (Matt, Oct 31, 2026).
// What a hurt player's row says, by ESPN's latest note (Dec 20, 2026; addLiveProj's RETURN_ODDS).
const HURT_SUB = { hurt: 'no ruling', p: 'P to return', q: 'Q to return', d: 'D to return', out: 'ruled out' };
let STAND, D, MGR, INIT, HUE, SC, NF, LIVE, LW, NEXT, LIVEPTS, PLAYING, LIVE_STARTED, HOME_WK, BOOTH_WK, PPROJ, PAIRS, PROJ, ST, WIN, PO, BR, RW, LASTDONE;
function derive() {
  D = mergeYahoo(mergeYahoo(window.SEASON, window.YAHOO), window.YAHOO_LIVE);
  MGR = D ? D.managers.map(x => x.m) : [];
  INIT = D ? Object.fromEntries(D.managers.map(x => [x.m, x.init])) : {};
  HUE = D ? Object.fromEntries(D.managers.map(x => [x.m, x.hue])) : {};
  SC = D ? D.scores : {};
  NF = D ? Math.max(0, ...MGR.map(m => (SC[m] || []).length)) : 0; // weeks final (regular season)
  // The playoffs (mergeYahoo, playoffBracket): final playoff weeks keep their scores in PO, not SC.
  RW = D?.regularSeasonWeeks || 14;
  PO = D?.playoffs || null;
  LASTDONE = Math.max(NF, ...Object.keys(PO?.scores || {}).map(Number));
  LIVE = D ? D.live : null;
  LW = LIVE ? LIVE.week : null;
  NEXT = D ? D.next : null;
  LIVEPTS = LIVE?.playerPoints || {};
  // Players still on the field: their points are so far, not final.
  PLAYING = new Set(LIVE?.inProgress || []);
  // The live week has points on the board (until then it's a preview: projections, "Week 6 · Preview").
  LIVE_STARTED = weekStarted(D);
  // Gameday opens on the week that just finished through Tuesday (Monday night's results), then
  // on the live week from Wednesday, or sooner once it has points on the board.
  HOME_WK = LW && (LIVE_STARTED || !NF || Date.now() >= (kickoffAt(D, LW, 'Wed 12:00 AM')?.getTime() ?? Infinity)) ? LW : LASTDONE;
  // The week /#booth opens (the /s/booth link): the live week once it has lines, else the latest
  // week with any, the same set api/section.js puts in the link preview.
  BOOTH_WK = (() => { const has = w => [D?.boothPreview, D?.boothSnf, D?.booth].some(s => s?.[w]?.length);
    return has(LW) ? LW : Object.keys(D?.schedule || {}).map(Number).filter(has).sort((a, b) => b - a)[0] ?? HOME_WK; })();
  PPROJ = D?.projections || {};
  PAIRS = D ? D.schedule : {};
  PROJ = Object.fromEntries(MGR.map(m => [m, LIVE?.scores?.[m]?.[1] ?? 0]));
  // Standings (wins, then points for), from the shared math. max is filled in by setMaxPF once the
  // box scores load.
  ST = D ? seasonStats(D, null).rows.sort(byStandings) : [];
  // One team order for every list of the ten (pickers, Teams, the scores heatmap; Matt, Nov 15, 2026): standings.
  STAND = ST.length == MGR.length ? ST.map(r => r.m) : MGR;
  BR = D ? playoffBracket(D) : null;
  WIN = [undefined, null];
}
// A week with final scores (regular season or playoffs), and a team's final score in it.
const doneWk = w => w <= NF || PO?.scores?.[w] != null;
// The Season tab opens on Playoffs once the seeds are set (Matt, Dec 20, 2026), on Standings before that.
const SV0 = () => BR && NF >= RW ? 'Playoffs' : 'Standings';
const scoreOf = (m, w) => w <= RW ? SC[m]?.[w - 1] : PO?.scores?.[w]?.[m];
// A playoff game's bracket entry ({ label, side, … }, playoffBracket) by week and either team.
const roundOf = (w, m) => BR?.weeks?.[w]?.find(g => g.a == m || g.b == m) || null;
derive();
// Team link slugs: 'Mr. G' → 'mr-g' (#team-mr-g).
const teamSlug = m => m.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Three-letter initials (Tony's ASG) shrink to fit inside the crest.
if (D && typeof document != 'undefined' && !document.getElementById('ini-fit')) {
  const st = document.createElement('style'); st.id = 'ini-fit';
  st.textContent = D.managers.filter(x => (x.init || '').length > 2).map(x => `.crest .ini[data-i="${x.init}"]{font-size:.72em;letter-spacing:-.02em}`).join('');
  document.head.appendChild(st);
}
// Season on phones is three views (Matt, Nov 17, 2026): which one each section lives in, by element id.
// Gameday is two views (Matt, Nov 17, 2026): Matchups (with the Booth) and Parlays (requests, tickets, the ledger).
const GD_VIEW = { matchups: 'Matchups', booth: 'Matchups', parlays: 'Parlays', ledger: 'Parlays', 'parlays-more': 'Parlays' };
const SEASON_VIEW = { standings: 'Standings', power: 'Standings', odds: 'Playoffs', bracket: 'Playoffs', pfpa: 'Stats', luck: 'Stats', xw: 'Stats', bench: 'Stats', src: 'Stats', weekly: 'Standings', howto: 'Stats' };
// Manager colors: lightness comes from --mgrL (0.76 dark, 0.61 light) so dots and bars hold 3:1 on the light background.
const col = m => `oklch(var(--mgrL, 0.76) 0.12 ${HUE[m] ?? 0})`;
// Parlays can belong to someone outside the league (e.g. 'The Booth'), who gets the accent color.
const ownerCol = m => m in HUE ? col(m) : 'var(--accent)';
// "Your team": the manager this phone picked (request form, "I'm on it" or the Gameday prompt).
const MY_TEAM = (() => { try { const m = localStorage.getItem('9feamg-req-mgr'); return MGR.includes(m) ? m : null; } catch { return null; } })();
// "Scores as of Thu 10:19 PM" (Central).
const asOfLabel = iso => { const d = new Date(iso); return isNaN(d) ? '' : 'Scores as of ' + d.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }).replace(',', ''); };
// Win odds for the live week's matchups (matchupOdds in api/_shared.js), by "a|b". Q and D starters
// count once the rosters file has loaded (winOf(rosters)); until then it's Yahoo's totals alone.
const winMap = (r, opts) => D ? Object.fromEntries((matchupOdds(D, r, Date.now(), opts) || []).map(o => [o.a + '|' + o.b, o.pa])) : {};
const winOf = r => { if (WIN[0] !== r) WIN = [r, winMap(r), winMap(r, { best: false })]; return WIN[1]; };
// The same odds with the lineups as they're set right now (Matt, Nov 17, 2026), shown beside the main ones when they differ.
const winSetOf = r => { winOf(r); return WIN[2] || {}; };
// The Booth's pick for a matchup: [pick, win % when picked] (boothPicks[week], schedule order).
const pickOf = (wk, pair) => { const i = (PAIRS[wk] || []).findIndex(p => p[0] == pair[0] && p[1] == pair[1]); return i < 0 ? null : D?.boothPicks?.[wk]?.[i] || null; };
// Parlay request risk levels: total American odds, low to high. A doubling ladder (Matt, Oct 18, 2026):
// each step up about doubles the payout and halves the chance to hit.
const RISKS = [
  { k: 'safe', label: 'Safe', lo: 150, hi: 400 }, { k: 'balanced', label: 'Balanced', lo: 400, hi: 900 },
  { k: 'spicy', label: 'Spicy', lo: 900, hi: 1900 }, { k: 'longshot', label: 'Long shot', lo: 1900, hi: 4900 },
  { k: 'lottery', label: 'Lottery', lo: 4900, hi: 19900 }
];
// Parlay request bet types, with a rough range of what one leg of that kind pays (decimal odds),
// used only to warn when a risk level and leg count are out of reach.
const BET_TYPES = [
  { k: 'mix', label: 'Mix it up', lo: 1.2, hi: 7 }, { k: 'td', label: 'Anytime TD', lo: 1.5, hi: 7 },
  { k: 'yards', label: 'Yardage overs', lo: 1.6, hi: 4 }, { k: 'lines', label: 'Game lines', lo: 1.2, hi: 5 }
];
// NFL team names by Yahoo's abbreviation, for "→ Packers moneyline".
const NFL = { Ari: 'Cardinals', Atl: 'Falcons', Bal: 'Ravens', Buf: 'Bills', Car: 'Panthers', Chi: 'Bears', Cin: 'Bengals', Cle: 'Browns', Dal: 'Cowboys', Den: 'Broncos', Det: 'Lions', GB: 'Packers', Hou: 'Texans', Ind: 'Colts', Jax: 'Jaguars', KC: 'Chiefs', LAC: 'Chargers', LAR: 'Rams', LV: 'Raiders', Mia: 'Dolphins', Min: 'Vikings', NE: 'Patriots', NO: 'Saints', NYG: 'Giants', NYJ: 'Jets', Phi: 'Eagles', Pit: 'Steelers', SF: '49ers', Sea: 'Seahawks', TB: 'Buccaneers', Ten: 'Titans', Was: 'Commanders' };
// The leg a picked player can be: anytime TD, a yardage over, or their team's moneyline.
const PICK_LEGS = [{ k: 'td', label: () => 'TD' }, { k: 'yards', label: () => 'Yards' }, { k: 'ml', label: p => (NFL[p.nfl] || 'Team') + ' ML' }];
const pickText = { td: 'TD', yards: 'yards', ml: 'ML' };
// Kickoffs as real times ('Sun 12:00 PM · CHI @ GB', Central, counted from that week's Thursday),
// a team's game this week and whether it's on bye. Tails lock at a ticket's first kickoff.
const kickoff = (week, game) => kickoffAt(D, week, game);
const nflGame = (team, wk) => nflGameOf(D, team, wk);
const onBye = (team, wk) => onByeOf(D, team, wk);
const INJ = { Q: 'Q', D: 'D', O: 'Out', IR: 'IR', PUP: 'PUP', NA: 'NA', SUSP: 'Susp' };
const SLOT_NAME = { QB: 'QB', RB: 'RB', WR: 'WR', TE: 'TE', WRT: 'FLEX', K: 'K', DEF: 'DEF' };
const tailsLocked = (week, p) => p.legs.some(l => (l.status || 'open') != 'open')
  || (ks => ks.length > 0 && Date.now() >= Math.min(...ks))(p.legs.map(l => kickoff(week, l.game)).filter(Boolean));
const legCount = l => l == 'any' ? null : l == '6+' ? 6 : +l;
// A warning (never a block) when n legs of this type can't land in the risk range.
function reqReach(risk, bt, legs) {
  const n = legCount(legs), b = BET_TYPES.find(x => x.k == bt) || BET_TYPES[0];
  if (!n) return '';
  const minD = b.lo ** n, maxD = b.hi ** n, lo = 1 + risk.lo / 100, hi = risk.hi ? 1 + risk.hi / 100 : Infinity;
  const what = `${n} ${{ mix: 'legs', td: 'anytime TD legs', yards: 'yardage overs', lines: 'game-line legs' }[b.k]}`;
  if (minD > hi) return `Hard to hit: ${what} usually pay more than ${risk.label}. Send it anyway and it’s built as close as the lines allow, flagged.`;
  if (maxD < lo) return `Hard to hit: ${what} rarely reach ${risk.label}. Send it anyway and it’s built as close as the lines allow, flagged.`;
  return '';
}
const pay10 = a => '$' + Math.round(10 * (1 + a / 100)).toLocaleString('en-US');
const riskText = r => '+' + r.lo + (r.hi ? ' to +' + r.hi : ' and up');
const riskPay = r => '$10 pays ' + pay10(r.lo) + (r.hi ? '–' + pay10(r.hi) : '+');
// Rough chance to hit at the book's price: 1 in the decimal odds ("Hits about 1 in 5–10").
const riskChance = r => 'Hits about 1 in ' + Math.round(1 + r.lo / 100) + (r.hi ? '–' + Math.round(1 + r.hi / 100) : '+');
// Share images: CSS width they render at, at 3× pixels. Wide enough to stay short in a chat,
// narrow enough that the text still reads in an iMessage bubble.
const SHOT_W = 400;
// Screenshot library for the share buttons, loaded on demand.
const SHOT_LIB = {
  src: 'https://cdn.jsdelivr.net/npm/html-to-image@1.11.13/dist/html-to-image.js',
  integrity: 'sha384-Tha/42qsYmpYmQ07pX+nJzkKumO0BzKJxK/uzVc7xyBQxVCUgQBhQIG8L7vXK+9C'
};
const ORD = { QB: 0, RB: 1, WR: 2, TE: 3, WRT: 4, K: 5, DEF: 6 };
const f1 = n => n.toFixed(1), f2 = n => n.toFixed(2);
const sgn = n => n > 0 ? '+' + n.toFixed(2) : n < 0 ? '−' + Math.abs(n).toFixed(2) : '0.00';
// History's All-time subtabs (three since Matt, Dec 19, 2026): Overview (a year opens from its champions list), and two
// tabs of records, each holding the record groups under headings. Links: #history, #history-managers,
// #history-games-and-players, #history-2024 (a year); the older group links (#history-careers) open the tab on that group,
// and a record's own link (#history-players-best-bench-discipline) opens it on that card.
const HIST_TABS = { managers: ['Managers', ['Careers', 'Trophies', 'Streaks', 'Front office']], 'games-and-players': ['Games & players', ['Single season', 'Games', 'Players']] };
const HIST_SECS = { careers: 'Careers', trophies: 'Trophies', 'single-season': 'Single season', games: 'Games', players: 'Players', streaks: 'Streaks', 'front-office': 'Front office' };
const histTabOf = group => Object.values(HIST_TABS).find(([, gs]) => gs.includes(group))?.[0] || null;
const histGroupId = group => 'hi-' + group.toLowerCase().replace(/[^a-z]+/g, '-');
const histHash = (S, hb, rec = true) => {
  const sec = S.histSec || 'Overview';
  if (rec && S.histFocus && hb?.groups.some(g => histTabOf(g.group) == sec && g.records.some(r => r.id == S.histFocus))) return '#history-' + S.histFocus;
  if (sec == 'Years') { const y = S.histYear || hb?.seasons.find(s => s.done)?.y; return y ? '#history-' + y : '#history'; }
  const slug = Object.keys(HIST_TABS).find(k => HIST_TABS[k][0] == sec);
  return slug ? '#history-' + slug : '#history';
};
const ord = n => n + (n % 10 == 1 && n != 11 ? 'st' : n % 10 == 2 && n != 12 ? 'nd' : n % 10 == 3 && n != 13 ? 'rd' : 'th');
// "Oct 14", in Central wherever the viewer is.
const shortDate = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Chicago' });
// One tap in a ticket's history: "Tony is on it · Fri 8:14 PM" (owners "placed it").
const tapLine = (e, owners) => {
  const what = { on: owners.includes(e.m) ? 'placed it' : 'is on it', off: owners.includes(e.m) ? 'unmarked placed' : 'took back I’m on it', pass: 'didn’t bet it', unpass: 'undid didn’t bet' }[e.a] || e.a;
  const when = new Date(e.at).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }).replace(',', '');
  return `${e.m} ${what}${e.by ? ' (' + e.by + ' tapped)' : ''} · ${when}${e.late ? ' · late' : ''}`;
};
// Transaction times ("Oct 9, 1:39 pm") are Central, read the same wherever the viewer is.
const parseWhen = s => parseCT(s, D.year);
function opp(m, w) { const p = (PAIRS[w] || []).find(p => p.includes(m)); return p ? (p[0] == m ? p[1] : p[0]) : null; }
function won(m, w) { const o = opp(m, w), a = scoreOf(m, w), b = scoreOf(o, w); return o != null && a != null && (a > b || (a == b && w > RW && BR?.seeds?.[m] < BR?.seeds?.[o])); }
function rec(m, upto) { let w = 0, l = 0; for (let i = 1; i <= upto; i++) { if (!opp(m, i)) continue; won(m, i) ? w++ : l++; } return w + '–' + l; }
// Power rankings, from the shared math (the standings, ST, are set in derive()).
const power = n => powerRanks(D, n);
// The worked example for xW: in the latest final week, the best score that still lost its matchup.
function xwWeek() {
  if (!NF) return '';
  const wk = NF, by = [...MGR].filter(m => opp(m, wk)).sort((a, b) => SC[b][wk - 1] - SC[a][wk - 1]);
  const m = by.find(x => !won(x, wk)) || by[0], o = opp(m, wk), b = allPlay(m, wk).w, n = MGR.length - 1, sc = SC[m][wk - 1].toFixed(2);
  return `Week ${wk}: ${m} scored ${sc} and ${won(m, wk) ? 'beat' : 'lost to'} ${o}. But ${sc} beat ${b} of the other ${n} teams, so ${m} still earned ${b}/${n} = ${(b / n).toFixed(2)} xW that week. Add up every week and you get each team’s season xW below: the wins your scores earned, no matter who you played.`;
}
function allPlay(m, wk) { const s = SC[m][wk - 1]; const w = MGR.filter(o => o != m && SC[o][wk - 1] < s).length; return { w, l: MGR.length - 1 - w, rank: MGR.length - w }; }



// Sets each manager's season Max PF, or leaves it null when any final week's box score is missing.
const LEG_TAG = {
  open: { tag: 'OPEN', bg: 'var(--surface2)', fg: 'var(--muted)' },
  hit: { tag: 'HIT', bg: 'var(--pos)', fg: 'var(--onStatus)' },
  miss: { tag: 'MISS', bg: 'var(--neg)', fg: 'var(--onStatus)' },
  push: { tag: 'PUSH', bg: 'var(--surface2)', fg: 'var(--ink)' }
};
// A leg in a few words for a collapsed card: "Allen TD", "London 80+ rec", "Nabers u54.5 rec", "Dolphins ML", "JAX–CIN o51.5".
const STAT_SHORT = [[/pass/i, 'pass'], [/rush/i, 'rush'], [/recep|catches/i, 'catches'], [/rec/i, 'rec']];
function legShort(l) {
  const t = String(l.text || '');
  if (l.type == 'td' && l.player) return lastName(l.player) + (l.count > 1 ? ` ${l.count}+ TDs` : ' TD');
  if (l.type == 'over' && l.player && l.line != null) {
    const st = (STAT_SHORT.find(([re]) => re.test(l.stat || t)) || [])[1];
    return `${lastName(l.player)} ${Math.ceil(l.line)}+` + (st ? ' ' + st : '');
  }
  if (l.type == 'under' && l.player && l.line != null) {
    const st = (STAT_SHORT.find(([re]) => re.test(l.stat || t)) || [])[1];
    return `${lastName(l.player)} u${l.line}` + (st ? ' ' + st : '');
  }
  if (l.type == 'ml' && / moneyline/.test(t)) return t.split(' moneyline')[0] + ' ML';
  if (l.type == 'spread') return t.split(' spread')[0] + (l.line != null ? ' ' + (l.line > 0 ? '+' : '') + l.line : ' spread');
  if (l.type == 'total' && l.line != null && l.teams?.length == 2) return l.teams.map(x => x.toUpperCase()).join('–') + ` ${l.side == 'under' ? 'u' : 'o'}${l.line}`;
  return t;
}
function setMaxPF(box) {
  ST.forEach(s => {
    let t = 0;
    for (let w = 1; w <= NF; w++) {
      const x = box?.weeks?.[w]?.[s.m];
      if (!x) { t = null; break; }
      t += optimalLineup([...x.starters, ...x.bench]);
    }
    s.max = t;
  });
}

class Component extends DCLogic {
  state = { tab: this.props.startTab ?? 'Gameday', week: HOME_WK, theme: null, sheet: null, team: MY_TEAM || MGR[0], wire: 'This week', draftMode: 'Board', draftRound: 1, draftTeam: MGR[0], rosters: null, draft: null, tx: null, loaded: false,
    // Parlay request form: who's asking is remembered on this device.
    reqMgr: MY_TEAM, teamSheet: null, reqOpen: false, shareSheet: null, newScores: false, compact: false,
    req: { risk: 1, legs: 'any', players: [], playerLegs: {}, game: '', bias: false, sending: false }, tails: {}, passes: {}, tlog: {}, tailsDone: {}, tailBusy: null, reqs: null, pundits: null, triEdit: null, punditBusy: false };
  componentDidMount() {
    try { addEventListener('resize', () => this.syncSticky()); new ResizeObserver(() => this.syncSticky()).observe(document.body); } catch {}
    // Keyboard: Enter or Space activates clickable rows (role="button"); Escape closes the lineup sheet.
    document.addEventListener('keydown', e => {
      if (e.key == 'Escape' && this.state.sheet) { this.setState({ sheet: null }); return; }
      const el = e.target;
      if ((e.key == 'Enter' || e.key == ' ') && el?.getAttribute?.('role') == 'button' && el.tagName != 'BUTTON') { e.preventDefault(); el.click(); }
    });
    this.applyTheme();
    Promise.all(['uploads/9feamg-rosters.json', 'uploads/9feamg-draft-rosters.json', 'uploads/9feamg-transactions.json', 'uploads/9feamg-boxscores.json']
      .map(u => fetch(u, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null)))
      .then(([rosters, draft, tx, box]) => {
        // The files as loaded, for laying Yahoo's newer reads over them again (applyFresh).
        this.raw = { rosters, tx, box };
        // Yahoo fills box-score weeks the uploads file doesn't have.
        box = mergeBox(box, window.YAHOO);
        // And the live week's lineups, when Yahoo was read after the rosters file.
        if (rosters) rosters = liveRosters(liveRosters(rosters, window.YAHOO), window.YAHOO_LIVE);
        // And the moves Yahoo has that the file doesn't yet.
        if (tx) tx = mergeTx(tx, window.YAHOO);
        setMaxPF(box); this.setState({ rosters, draft, tx, box, loaded: true }); });
    // Parlay requests for the live week (api/requests.js). The slider and the game box are read
    // with plain listeners; everything else on the form is a tap.
    if (LW) this.loadRequests();
    this.loadTails();
    this.loadPundits();
    // Taps keep coming in while the page is open: re-read the live week's every 2 minutes
    // (and on coming back to the tab), so the cards and Latest taps stay current.
    if (LW) {
      setInterval(() => { if (!document.hidden) this.loadTails(LW); }, 120000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) this.loadTails(LW); });
    }
    const onReq = e => {
      const el = e.target;
      if (el?.dataset?.reqRisk != null) this.setState({ req: { ...this.state.req, risk: +el.value } });
      else if (el?.dataset?.reqGame != null) this.state.req.game = el.value; // read on send; no re-render while typing
    };
    document.addEventListener('input', onReq); document.addEventListener('change', onReq);
    setTimeout(() => { this.syncRiskSlider(); this.syncChips(); this.syncTeamStrip(); }, 0);
    // Week chips start at W1; once the season is long, scroll just enough to show the open week.
    setTimeout(() => { const el = document.querySelector('[data-weekchips] [data-on="1"]'); if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, 0);
    this.restoreAfterRefresh();
    this.pollScores();
    // Phones: tuck the header and week row down to a slim bar while scrolling down; back on the way up.
    // The bars resize in one step and the scroll moves by the same amount in that frame, so the page
    // under them stays put (Safari has no scroll anchoring to do it, and Chrome's would fight the
    // animation). Decide on distance travelled in one direction (16px down to tuck, 32px up to
    // expand), ignore the scroll our own correction causes, and ignore overscroll bounce.
    let lastY = window.scrollY, run = 0, lockUntil = 0, ticking = false, glue = () => {};
    const setCompact = c => {
      const app = document.querySelector('.app'), bars = () => [...document.querySelectorAll('.hdr, .wk')].reduce((s, e) => s + e.offsetHeight, 0);
      if (app && window.innerWidth < 900) {
        const y0 = window.scrollY, h0 = bars();
        app.classList.toggle('compact', c);
        const d = bars() - h0;
        if (d) window.scrollTo(0, Math.max(0, y0 + d));
        lastY = window.scrollY;
      }
      this.setState({ compact: c });
    };
    const onScroll = () => {
      ticking = false; glue();
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = Math.min(Math.max(window.scrollY, 0), Math.max(max, 0)), now = performance.now();
      if (now < lockUntil) { lastY = y; run = 0; return; }
      const d = y - lastY; lastY = y;
      if (!d) return;
      run = Math.sign(d) == Math.sign(run) ? run + d : d;
      const c = y < 60 ? false : y > 120 && run >= 16 ? true : run <= -32 ? false : this.state.compact;
      if (c != this.state.compact) { lockUntil = now + 120; run = 0; setCompact(c); }
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    // The sticky week row sits exactly under the header's real height, every frame of the resize.
    if (window.ResizeObserver) {
      let glued = null;
      const ro = new ResizeObserver(es => { const h = es[0]?.borderBoxSize?.[0]?.blockSize ?? es[0]?.target.offsetHeight; if (h) document.documentElement.style.setProperty('--hdrLive', Math.round(h) + 'px'); });
      glue = () => { const el = document.querySelector('.hdr'); if (el && el !== glued) { ro.disconnect(); ro.observe(el, { box: 'border-box' }); glued = el; } };
      setTimeout(glue, 0);
    }
    // Preload the screenshot library so the first share is quick.
    setTimeout(() => this.loadShotLib().catch(() => {}), 1500);
    // Parlay deep links: #w4-the-truce opens that week and scrolls to the card.
    this.openHash();
    // Back/forward and typed hashes (popstate fires for both).
    this.navI = history.state?.i ?? 0; this.navY = {};
    if (history.state?.i == null) history.replaceState({ i: 0 }, '');
    if (this.navI) this.setState({ navI: this.navI });
    window.addEventListener('pointerdown', () => { this.tapY = window.scrollY; }, true);
    window.addEventListener('keydown', () => { this.tapY = window.scrollY; }, true);
    window.addEventListener('popstate', () => this.popNav());
  }
  // Game days (any day with a kickoff on the NFL schedule, Saturdays and Christmas included, and
  // the early hours after; api/_shared.js isGameDay): check season.js and the Yahoo feeds every
  // 2 minutes. New numbers for the same week redraw the page in place (applyFresh), so nothing open
  // closes and nothing flashes (Matt, Oct 31, 2026); while someone is typing, a "New scores" button
  // waits for them. A new week, or anything going wrong, still reloads.
  pollScores() {
    if (!LW) return;
    // null for a feed that didn't load, so a failed read never counts as new numbers.
    const read = () => Promise.all(['/data/season.js', '/api/league?format=js', '/api/live?format=js'].map(u => fetch(u, { cache: 'no-store' }).then(r => r.ok ? r.text() : null).catch(() => null)));
    let base = null;
    read().then(t => { if (!t.includes(null)) base = t.join('\n'); });
    setInterval(async () => {
      if (document.hidden || !isGameDay(D)) return;
      const t = await read();
      if (t.includes(null)) return;
      if (base == null) { base = t.join('\n'); return; }
      if (t.join('\n') == base) return;
      base = t.join('\n'); this.fresh = t;
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) this.setState({ newScores: true }); else this.refreshInPlace();
    }, 120000);
  }
  refreshInPlace() {
    try { if (this.fresh && this.applyFresh(this.fresh)) return; } catch (e) { console.error('In-place update failed; reloading', e); }
    const S = this.state;
    try { sessionStorage.setItem('9feamg-restore', JSON.stringify({ t: Date.now(), y: window.scrollY, tab: S.tab, week: S.week, team: S.team })); } catch {}
    location.reload();
  }
  // Playoff odds for the current numbers (playoffOdds in api/_shared.js), once per set of numbers. 20,000
  // seasons take a moment on a phone: the Season tab (full, with the change since the week before)
  // waits for them; elsewhere they're worked out just after the page draws, and what uses them (the
  // swing lines) appears a beat later. null until then.
  // They wait for the rosters file (Matt, Nov 17, 2026): the live week is counted like the win odds
  // (liveSides: bench fills, Q and D tags, ESPN), and one set of numbers beats two that differ.
  odds(full) {
    if (!this.state.loaded) return null;
    const keyOf = () => NF + '|' + this.sidesSig(this.state.rosters), key = keyOf(), M = this.oddsMemo?.key == key ? this.oddsMemo : null;
    const run = () => playoffOdds(D, { rosters: this.state.rosters });
    if (full) return M && 'prev' in M ? M : (this.oddsMemo = { key, now: M?.now ?? run(), prev: (b => { const o = b && playoffOdds(D, b); return o ? Object.assign(o, { thisWeek: b.thisWeek }) : null; })(oddsBase(D, NF)) });
    if (M) return M;
    if (this.oddsLater != key) { this.oddsLater = key; setTimeout(() => { const k = keyOf(); if (this.oddsMemo?.key != k) { this.oddsMemo = { key: k, now: run() }; this.setState({ oddsAt: Date.now() }); } }, 80); }
    return null;
  }
  // Title odds (bracketOdds, Matt, Dec 20, 2026), once per set of numbers, with the odds at the live week's
  // kickoff (kickoff: true) for the change so far this week.
  titleOdds() {
    if (!this.state.loaded || !BR || NF < RW) return null;
    const key = NF + '|' + this.sidesSig(this.state.rosters);
    if (this.boMemo?.key != key) this.boMemo = { key, now: bracketOdds(D, { rosters: this.state.rosters }), prev: LIVE_STARTED && LW > RW ? bracketOdds(D, { kickoff: true }) : null };
    return this.boMemo;
  }
  // What the live week's odds start from, as a string: the odds are redone only when it changes.
  sidesSig(R) {
    const k = JSON.stringify(LIVE?.scores || null);
    if (this.sgR !== R || this.sgK != k) { this.sgR = R; this.sgK = k; const sd = R && D ? liveSides(D, R) : null;
      this.sg = k + '|' + (sd ? MGR.map(m => sd[m].proj.toFixed(1) + ':' + sd[m].iv.toFixed(0)).join(',') : ''); }
    return this.sg;
  }
  // Runs the three data scripts the poll read, recomputes everything (derive), lays Yahoo's reads over
  // the files again and redraws. False when the week changed (a final or a new week), which reloads.
  applyFresh([season, league, live]) {
    if (!this.raw) return false;
    const was = [LW, NF];
    window.YAHOO_LIVE = null;
    for (const t of [season, league, live]) if (t) new Function(t)();
    derive();
    if (LW != was[0] || NF != was[1]) return false;
    const R = this.raw, box = mergeBox(R.box, window.YAHOO);
    const rosters = R.rosters ? liveRosters(liveRosters(R.rosters, window.YAHOO), window.YAHOO_LIVE) : null;
    setMaxPF(box); this.fresh = null;
    this.setState({ rosters, tx: R.tx ? mergeTx(R.tx, window.YAHOO) : null, box, newScores: false });
    return true;
  }
  restoreAfterRefresh() {
    let r = null;
    try { r = JSON.parse(sessionStorage.getItem('9feamg-restore') || 'null'); sessionStorage.removeItem('9feamg-restore'); } catch {}
    if (!r || Date.now() - r.t > 60000) return;
    this.setState({ tab: r.tab, week: r.week, team: r.team });
    setTimeout(() => window.scrollTo(0, r.y), 50);
  }
  // Your team: one picker (the header's crest button), remembered on this phone. Requests,
  // "I'm on it" and "Didn't bet" all use it; when they need it first, the picker opens and
  // carries on with what was tapped (teamSheet.then).
  setMine(m) {
    const S = this.state, then = S.teamSheet?.then;
    try { localStorage.setItem('9feamg-req-mgr', m); } catch {}
    this.setState({ reqMgr: m, teamSheet: null, team: S.tab == 'Teams' ? S.team : m, ...(m != S.reqMgr ? { req: { ...S.req, players: [], playerLegs: {} } } : {}) });
    if (typeof then == 'function') then(m);
  }
  clearMine() {
    try { localStorage.removeItem('9feamg-req-mgr'); } catch {}
    this.setState({ reqMgr: null, teamSheet: null, req: { ...this.state.req, players: [], playerLegs: {} } });
  }
  // One Share button per card: a sheet offers the link or the image.
  shareMenu(title, link, img) { return e => { e?.stopPropagation?.(); this.setState({ shareSheet: { title, link, img } }); }; }
  // Scrolls to a section; a Season section in another phone view switches to that view first.
  jump(id) {
    const go = () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), v = SEASON_VIEW[id], g = GD_VIEW[id];
    if (v && this.state.tab == 'Season' && (this.state.seasonView || SV0()) != v) { this.setState({ seasonView: v }); setTimeout(go, 80); }
    else if (g && this.state.tab == 'Gameday' && (this.state.gdView || 'Matchups') != g) { this.setState({ gdView: g }); setTimeout(go, 80); } else go();
  }
  // Back (Matt, Nov 17, 2026): every tab, week and team change is a history entry (syncUrl), numbered
  // in history.state so Back knows there's somewhere to go; the scroll position each one was left at
  // (where the tap that left it happened) comes back with it.
  pushNav(url) {
    this.navY[this.navI] = this.tapY ?? window.scrollY;
    history.pushState({ i: ++this.navI }, '', url);
    if (this.state.navI != this.navI) this.setState({ navI: this.navI });
  }
  popNav() {
    this.navY[this.navI] = window.scrollY;
    // A typed or linked hash (not Back/Forward) arrives with no state: a new entry, opened at its own spot.
    if (history.state?.i == null) { history.replaceState({ i: ++this.navI }, ''); this.openHash(true); this.setState({ navI: this.navI }); return; }
    const i = history.state.i, y = this.navY[i];
    this.navI = i; this.openHash(true); this.setState({ navI: i });
    if (y != null) setTimeout(() => window.scrollTo(0, y), 380);
  }
  loadRequests() {
    fetch('/api/requests?week=' + LW, { cache: 'no-store' }).then(r => r.ok ? r.json() : null)
      .then(d => d && this.setState({ reqs: d.requests || {} })).catch(() => {});
  }
  // Who's on each ticket (/api/tails), for every week that has tickets (or just one). tailsDone
  // marks the weeks that have answered (or failed), so the ledger waits for all of them.
  loadTails(only) {
    for (const w of only ? [only] : Object.keys(D?.parlays || {})) {
      const done = () => ({ tailsDone: { ...this.state.tailsDone, [w]: true } });
      fetch('/api/tails?week=' + w, { cache: 'no-store' }).then(r => r.ok ? r.json() : null)
        .then(d => this.setState({ ...done(), ...(d ? { tails: { ...this.state.tails, [w]: d.tails || {} }, passes: { ...this.state.passes, [w]: d.passes || {} }, tlog: { ...this.state.tlog, [w]: d.log || {} } } : {}) }))
        .catch(() => this.setState(done()));
    }
  }
  // "I'm on it": the first tap asks who you are (remembered with the request form's pick).
  // "Didn't bet it" (pass) goes through the same endpoint; only the ticket's owner or requester can.
  // onBehalf: Undo on someone's "didn't bet" acts for them without making them this phone's team.
  // Each tap says what it should end up as (on or off), so a double tap or a retry can't undo it.
  async toggleTail(week, slug, as, pass = false, onBehalf = false) {
    const S = this.state, m = as || S.reqMgr;
    if (!m) return this.setState({ teamSheet: { then: me => this.toggleTail(week, slug, me, pass) } });
    if (S.tailBusy == slug) return;
    if (as && !onBehalf) { try { localStorage.setItem('9feamg-req-mgr', as); } catch {} }
    const on = !((pass ? S.passes : S.tails)?.[week]?.[slug] || []).includes(m);
    this.setState({ ...(onBehalf ? {} : { reqMgr: m }), tailBusy: slug });
    try {
      const r = await fetch('/api/tails', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ week, slug, manager: m, on, ...(pass ? { pass: true } : {}), ...(onBehalf && S.reqMgr && S.reqMgr != m ? { by: S.reqMgr } : {}) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Couldn’t save that. Try again.');
      this.setState({ tailBusy: null, tails: { ...this.state.tails, [week]: d.tails || {} }, passes: { ...this.state.passes, [week]: d.passes || {} }, tlog: { ...this.state.tlog, [week]: d.log || {} } });
    } catch (err) {
      this.setState({ tailBusy: null });
      this.toast(err.message || 'Couldn’t save that. Try again.');
    }
  }
  // Jerger's picks and Tristan's rankings set on the site (/api/pundits), laid over data/season.js (expertPicks, chatRanks).
  loadPundits() {
    fetch('/api/pundits', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => d && this.setState({ pundits: d })).catch(() => {});
  }
  async savePundit(body, okMsg) {
    if (this.state.punditBusy) return;
    this.setState({ punditBusy: true });
    try {
      const r = await fetch('/api/pundits', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Couldn’t save that. Try again.');
      this.setState({ pundits: d, punditBusy: false, ...(body.order ? { triEdit: null } : {}) });
      if (okMsg) this.toast(okMsg);
    } catch (err) {
      this.setState({ punditBusy: false });
      this.toast(err.message || 'Couldn’t save that. Try again.');
      this.loadPundits();
    }
  }
  async sendRequest(cancel) {
    const S = this.state, m = S.reqMgr;
    if (!m || S.req.sending) return;
    const body = cancel ? { week: LW, manager: m, cancel: true }
      : { week: LW, manager: m, risk: RISKS[S.req.risk].k, legs: S.req.legs, betType: 'mix', players: S.req.players, playerLegs: S.req.playerLegs, game: S.reqAddOpen ? S.req.game.trim() : '', bias: !!S.req.bias };
    this.setState({ req: { ...S.req, sending: true } });
    try {
      const r = await fetch('/api/requests', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Couldn’t save that. Try again.');
      this.setState({ reqs: d.requests || {}, req: { ...this.state.req, sending: false } });
      this.toast(cancel ? 'Request canceled.' : 'Request sent. It’s built with real DraftKings lines on the next sync and shows here as Built.');
    } catch (err) {
      this.setState({ req: { ...this.state.req, sending: false } });
      this.toast(err.message || 'Couldn’t save that. Try again.');
    }
  }
  // Home: Gameday on the current week, back at the top, with a clean URL (drops #parlay links and ?query).
  goHome(e) {
    e?.preventDefault?.();
    this.setState({ tab: 'Gameday', week: HOME_WK, sheet: null });
    if (location.pathname != '/' || location.search || location.hash) this.pushNav('/');
    window.scrollTo(0, 0);
  }
  openHash(nav) {
    // #w5 opens that week, #season the standings, #team-mr-g a team page, #wire, #draft and #awards those tabs.
    const h = location.hash, wk = h.match(/^#w(\d+)$/), tm = h.match(/^#team-([\w-]+)$/);
    if (!h && nav) { this.setState({ tab: 'Gameday', week: HOME_WK, sheet: null, gdView: 'Matchups' }); window.scrollTo(0, 0); return; }
    // Gameday's Parlays view: #parlays (this week) and #w5-parlays.
    const gp = h.match(/^#(?:w(\d+)-)?parlays$/);
    if (gp) { this.setState({ tab: 'Gameday', week: gp[1] ? +gp[1] : HOME_WK, sheet: null, gdView: 'Parlays' }); window.scrollTo(0, 0); return; }
    if (h == '#wire' || h == '#wire-season' || h == '#draft') { this.setState({ tab: h == '#draft' ? 'Draft' : 'Wire', ...(h == '#draft' ? {} : { wire: h == '#wire-season' ? 'Season' : 'This week' }), sheet: null }); window.scrollTo(0, 0); return; }
    if (wk) { this.setState({ tab: 'Gameday', week: +wk[1], sheet: null, gdView: 'Matchups' }); window.scrollTo(0, 0); return; }
    // Season's views have their own links (Matt, Nov 17, 2026): #season, #season-playoffs, #season-stats.
    const sv = h.match(/^#season(?:-(playoffs|stats))?$/);
    if (sv) { this.setState({ tab: 'Season', sheet: null, seasonView: sv[1] ? sv[1][0].toUpperCase() + sv[1].slice(1) : 'Standings' }); window.scrollTo(0, 0); return; }
    if (h == '#awards' || h == '#history') { this.setState({ tab: 'Awards', histView: h == '#history' ? 'All-time' : 'Awards', histSec: 'Overview', sheet: null }); window.scrollTo(0, 0); return; }
    // #history-careers, #history-front-office, #history-2024 (a year): History's All-time sections.
    const hx = h.match(/^#history-([a-z0-9-]+)$/);
    if (hx) {
      const p = hx[1], y = /^\d{4}$/.test(p) ? +p : null, tk = HIST_TABS[p];
      const sk = y || tk ? null : Object.keys(HIST_SECS).filter(k => p == k || p.startsWith(k + '-')).sort((a, b) => b.length - a.length)[0];
      // A shared record (#history-players-best-bench-discipline, Matt, Dec 19, 2026): its tab, scrolled to the card, leaderboard open.
      const rec = sk && p != sk ? p : null, sec = y ? 'Years' : tk ? tk[0] : sk ? histTabOf(HIST_SECS[sk]) : p == 'years' ? 'Years' : 'Overview';
      this.setState({ tab: 'Awards', histView: 'All-time', histSec: sec, histYear: y, sheet: null, histFocus: rec,
        histJump: rec ? 'hr-' + rec : sk ? histGroupId(HIST_SECS[sk]) : null, histOpen: rec ? [...new Set([...(this.state.histOpen || []), rec])] : this.state.histOpen });
      window.scrollTo(0, 0); return;
    }
    // #awards-players (and -trophy, -games, -lineups-and-moves, -season) opens the awards scrolled to that section.
    // The box scores load after the tab opens, so wait for the section to exist.
    const aw = h.match(/^#awards-([a-z-]+)$/);
    if (aw) { this.setState({ tab: 'Awards', histView: 'Awards', sheet: null }); let n = 0; const go = () => { const el = document.getElementById('aw-' + aw[1]);
      if (el) { el.scrollIntoView({ block: 'start' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } else if (++n < 40) setTimeout(go, 150); }; setTimeout(go, 200); return; }
    // Season sections: #power, #pfpa, #luck, #xw, #bench, #src open the Season tab scrolled to that section.
    if (['#power', '#odds', '#bracket', '#pfpa', '#luck', '#xw', '#bench', '#src'].includes(h)) { this.setState({ tab: 'Season', sheet: null, seasonView: SEASON_VIEW[h.slice(1)] }); setTimeout(() => document.getElementById(h.slice(1))?.scrollIntoView({ block: 'start' }), 350); return; }
    if (h == '#ledger') { this.setState({ tab: 'Gameday', week: HOME_WK, sheet: null, gdView: 'Parlays' }); setTimeout(() => document.getElementById('ledger')?.scrollIntoView({ block: 'start' }), 350); return; }
    if (h == '#booth') { this.setState({ tab: 'Gameday', week: BOOTH_WK, sheet: null, gdView: 'Matchups' }); setTimeout(() => document.getElementById('booth')?.scrollIntoView({ block: 'start' }), 350); return; }
    // #team-tony-awards (and -weeks, -h2h) opens the team page scrolled to that section (Matt, Nov 16, 2026).
    const ts = h.match(/^#team-([\w-]+?)-(awards|weeks|h2h)$/), tt = ts && MGR.find(x => teamSlug(x) == ts[1]);
    if (tt) { this.setState({ tab: 'Teams', team: tt, sheet: null }); let n = 0; const go = () => { const el = document.getElementById('tm-' + ts[2]);
      if (el) { el.scrollIntoView({ block: 'start' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } else if (++n < 40) setTimeout(go, 150); }; setTimeout(go, 200); return; }
    if (tm) { const t = MGR.find(x => teamSlug(x) == tm[1]); if (t) { this.setState({ tab: 'Teams', team: t, sheet: null }); window.scrollTo(0, 0); } return; }
    // A matchup link (/s/w10-tony-vs-colin lands on #w10-tony-vs-colin) opens that matchup's lineup sheet.
    const mu = h.match(/^#w(\d+)-([\w-]+?)-vs-([\w-]+)$/), ma = mu && MGR.find(x => teamSlug(x) == mu[2]), mb = mu && MGR.find(x => teamSlug(x) == mu[3]);
    if (ma && mb) { this.setState({ tab: 'Gameday', week: +mu[1], sheet: { a: ma, b: mb, wk: +mu[1] }, gdView: 'Matchups' }); return; }
    const m = h.match(/^#w(\d+)-([\w-]+)$/);
    if (!m) return;
    this.setState({ tab: 'Gameday', week: +m[1], gdView: 'Parlays', bustedOpen: true, unbetOpen: true, prOpen: { ...this.state.prOpen, [m[0].slice(1)]: true } });
    setTimeout(() => {
      const el = document.getElementById(m[0].slice(1));
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    }, 350);
  }
  // Copies text (a pundit's starter) to the clipboard, with the old textarea fallback.
  async copyText(text, msg) {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    this.toast(msg || 'Copied.');
  }
  // Shares a link through the phone's share sheet where there is one, otherwise copies it.
  async shareLink(url, title, e) {
    e?.stopPropagation?.();
    if (navigator.share) {
      try { await navigator.share({ title, url }); return; }
      catch (err) { if (err.name == 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); }
    catch {
      // Older browsers: copy through a temporary text field.
      const t = document.createElement('textarea'); t.value = url; t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    this.toast('Link copied.');
  }
  loadShotLib() {
    if (window.htmlToImage) return Promise.resolve(window.htmlToImage);
    if (!this._shotLib) this._shotLib = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = SHOT_LIB.src; s.integrity = SHOT_LIB.integrity; s.crossOrigin = 'anonymous';
      s.onload = () => window.htmlToImage ? res(window.htmlToImage) : rej(new Error('html-to-image missing'));
      s.onerror = () => { this._shotLib = null; rej(new Error('html-to-image failed to load')); };
      document.head.appendChild(s);
    });
    return this._shotLib;
  }
  toast(text, file) {
    clearTimeout(this._toastT);
    this.setState({ toast: { text, file } });
    this._toastT = setTimeout(() => this.setState({ toast: null }), file ? 10000 : 3500);
  }
  // Renders the element marked data-shot="<name>" to a PNG, then opens the share
  // sheet (phones), copies it (desktop) or downloads it as a last resort.
  // Images render from an off-screen copy at phone width (SHOT_W), so they read the same
  // in an iMessage bubble whichever screen shared them, and the page doesn't move.
  async share(name, e) {
    e?.stopPropagation?.();
    const el = document.querySelector(`[data-shot="${name}"]`);
    if (!el || this.state.sharing) return;
    this.setState({ sharing: name });
    const stage = document.createElement('div');
    // Season sections (data-shot-card, Matt, Nov 16, 2026) share in the awards style: a kicker and the section's
    // title on the page background, the section itself in a white card, the footer under it. 32px wider keeps
    // the content as wide as before.
    // data-shot-card="wrap" (the Teams images, Matt, Nov 16, 2026) is already in white cards: it gets the kicker
    // and the footer only. data-shot-kick names the tab in the kicker.
    const wrapped = el.hasAttribute('data-shot-card'), card = wrapped && el.dataset.shotCard != 'wrap';
    stage.className = 'offstage'; stage.style.width = (+el.dataset.shotW || SHOT_W) + (card ? 32 : 0) + 'px';
    const copy = el.cloneNode(true);
    // Icon colors like fill:var(--hi-a) come out blank in the image, so bake in the real color.
    const vSrc = el.querySelectorAll('[style*="var(--"]'), vDst = copy.querySelectorAll('[style*="var(--"]');
    vSrc.forEach((n, i) => {
      const d = vDst[i], cs = getComputedStyle(n), st = n.getAttribute('style');
      if (!d) return;
      if (/fill:\s*var/.test(st)) d.style.fill = cs.fill;
      if (/stroke:\s*var/.test(st)) d.style.stroke = cs.stroke;
    });
    copy.removeAttribute('id'); copy.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    // Drop what images leave out before layout, so the card closes up around the gap.
    copy.querySelectorAll('.no-shot').forEach(n => n.remove());
    copy.classList.add('capturing'); copy.style.margin = '0'; copy.style.width = 'auto';
    let target = copy;
    if (wrapped) {
      target = document.createElement('div'); target.className = 'capturing scw-wrap' + (card ? '' : ' flat');
      const kick = document.createElement('div'); kick.className = 'scw-kick'; kick.textContent = el.dataset.shotKick || '9FEAMG · Season';
      const head = card && copy.querySelector('.sec-head'), foot = copy.querySelector('.shot-footer');
      if (card) copy.classList.add('scw-card');
      target.append(kick); if (head) target.append(head); target.append(copy); if (foot) target.append(foot);
    }
    stage.appendChild(target); document.body.appendChild(stage);
    let file;
    try {
      const lib = await this.loadShotLib();
      await new Promise(r => setTimeout(r, 30)); // let the copy lay out (rAF stalls in background tabs)
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
      const blob = await lib.toBlob(target, { pixelRatio: 3, backgroundColor: bg, filter: n => !n.classList?.contains('no-shot') });
      file = new File([blob], `9feamg-${name}.png`, { type: 'image/png' });
    } catch (err) {
      console.error('share capture failed', err);
      this.toast('Couldn’t create the image. Try again.');
      return;
    } finally {
      stage.remove();
      this.setState({ sharing: null });
    }
    await this.deliver(file);
  }
  async histImg(n, e) {
    e?.stopPropagation?.();
    try { const r = await fetch('/api/section?name=' + n + '&img=1'); if (!r.ok || !/png/.test(r.headers.get('content-type') || '')) throw 0; await this.deliver(new File([await r.blob()], `9feamg-${n}.png`, { type: 'image/png' })); }
    catch { this.toast("Couldn't make the image. Try Send link."); }
  }
  // A shared record: once its card is on the page, scroll to it and light it up for a moment.
  syncHistJump() {
    const id = this.state.histJump, el = id && document.getElementById(id);
    if (!el) return;
    this.setState({ histJump: null, histFlash: id.startsWith('hr-') });
    el.scrollIntoView({ block: 'start' });
    clearTimeout(this.flashT); this.flashT = setTimeout(() => this.setState({ histFlash: false }), 2200);
  }
  async deliver(file) {
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
      if (navigator.clipboard?.write && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]);
        this.toast('Image copied. Paste it into the chat.');
        return;
      }
    } catch (err) {
      if (err.name == 'AbortError') return;
      // iOS drops the tap's permission while the image renders; a second tap re-grants it.
      if (err.name == 'NotAllowedError' && navigator.canShare?.({ files: [file] })) { this.toast('Image ready.', file); return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    this.toast('Image saved.');
  }
  componentDidUpdate() { this.syncHistJump(); this.loadHist(); this.applyTheme(); this.syncRiskSlider(); this.syncUrl(); this.syncSticky(); this.syncChips(); this.syncTeamStrip(); }
  // Teams tab: the crest strip scrolls sideways on phones; bring the shown team's crest into view
  // when the strip appears or the team changes (Dec 13, 2026). Only the strip moves, never the page.
  syncTeamStrip() {
    const el = typeof document != 'undefined' && document.querySelector('[data-teamstrip]'); if (!el) { this.stripTeam = null; return; }
    const on = el.querySelector('[data-on="1"]'), key = on?.textContent; if (!on || this.stripTeam == key) return; this.stripTeam = key;
    const place = () => { const er = el.getBoundingClientRect(), r = on.getBoundingClientRect(); if (r.left < er.left + 8 || r.right > er.right - 8) el.scrollLeft += r.left - er.left - (er.width - r.width) / 2; };
    place(); document.fonts?.ready.then(place);
  }
  // The week chips scroll sideways when they don't fit (a laptop with 12+ weeks): the edge with more
  // chips past it fades, the row starts at the newest weeks, and the picked week scrolls into view (Matt, Nov 17, 2026).
  syncChips() {
    const el = typeof document != 'undefined' && document.querySelector('[data-weekchips]'); if (!el) return;
    const edges = () => { const more = el.scrollWidth - el.clientWidth > 2; el.classList.toggle('fade-l', more && el.scrollLeft > 2); el.classList.toggle('fade-r', more && el.scrollLeft < el.scrollWidth - el.clientWidth - 2); };
    // The picked chip has to sit clear of the 48px fades, not just inside the row; chips widen once the
    // web fonts load, so this runs again then and on resize (Nov 18, 2026: W11 sat under the right fade).
    const place = () => { const on = el.querySelector('[data-on="1"]'); if (!on) return edges(); const F = 48, max = el.scrollWidth - el.clientWidth;
      const l = on.offsetLeft, r = l + on.offsetWidth, sl = el.scrollLeft;
      if ((sl > 2 && l < sl + F) || (sl < max - 2 && r > sl + el.clientWidth - F)) el.scrollLeft = Math.max(0, Math.min(max, l - (el.clientWidth - on.offsetWidth) / 2));
      edges(); };
    if (el._wired !== el) { el._wired = el; el.addEventListener('scroll', edges, { passive: true }); window.addEventListener('resize', place); document.fonts?.ready.then(place); this.chipWk = null; }
    if (this.chipWk != this.state.week) { this.chipWk = this.state.week; place(); }
    edges();
  }
  // Desktop columns marked .stick (Gameday's, Wire's side; Matt, Nov 15, 2026) stay in view beside the longer
  // one: a column shorter than the window pins under the header, a taller one scrolls until its bottom shows,
  // then pins there (a negative top), so nothing in it is ever out of reach.
  syncSticky() {
    if (typeof window == 'undefined' || !window.matchMedia?.('(min-width:900px)').matches) return;
    const hdr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdrLive')) || 64;
    for (const el of document.querySelectorAll('.stick')) el.style.top = Math.round(Math.min(hdr + 12, innerHeight - el.offsetHeight - 16)) + 'px';
  }
  // League history (data/history.json, the finished seasons from Yahoo) loads the first time History's All-time view opens.
  loadHist() {
    if (this.state.tab != 'Awards' || this.state.histView != 'All-time' || this.histAsked) return;
    this.histAsked = true;
    fetch('/data/history.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null)
      .then(h => this.setState({ hist: h || { seasons: [] } }));
  }
  // The address bar follows the tabs, so it's always a link to what's on screen:
  // / for this week's Gameday, #w3 for another week, #season, #team-mr-g, #wire, #draft.
  // A deep link that's already more specific (#w4-the-truce, #power) stays put.
  syncUrl() {
    const S = this.state, h = location.hash;
    const gv = S.gdView || 'Matchups';
    const want = S.tab == 'Gameday' ? (gv == 'Parlays' ? (S.week == HOME_WK ? '#parlays' : '#w' + S.week + '-parlays') : S.week == HOME_WK ? '' : '#w' + S.week)
      : S.tab == 'Season' ? ((S.seasonView || SV0()) == 'Standings' ? '#season' : '#season-' + (S.seasonView || SV0()).toLowerCase()) : S.tab == 'Teams' ? '#team-' + teamSlug(S.team)
      : S.tab == 'Wire' ? (S.wire == 'Season' ? '#wire-season' : '#wire') : S.tab == 'Draft' ? '#draft' : S.tab == 'Awards' ? (S.histView == 'All-time' ? histHash(S, this.hb) : '#awards') : null;
    if (want == null || h == want) return;
    // A deep link stays while its view is showing: a matchup sheet or the Booth in Matchups, a ticket or the ledger in Parlays.
    const deep = h.startsWith('#w' + S.week + '-') && h != '#w' + S.week + '-parlays', sheetLink = /^#w\d+-[\w-]+?-vs-[\w-]+$/.test(h);
    if (S.tab == 'Gameday' && (gv == 'Matchups' ? h == '#w' + S.week || (deep && sheetLink) || (h == '#booth' && S.week == BOOTH_WK) : (deep && !sheetLink) || h == '#ledger')) return;
    if (S.tab == 'Awards' && S.histView != 'All-time' && /^#awards-[a-z-]+$/.test(h)) return;
    if (S.tab == 'Teams' && /^-(awards|weeks|h2h)$/.test(h.slice(('#team-' + teamSlug(S.team)).length)) && h.startsWith('#team-' + teamSlug(S.team) + '-')) return;
    if (S.tab == 'Season' && ['#power', '#odds', '#bracket', '#pfpa', '#luck', '#xw', '#bench', '#src'].includes(h) && SEASON_VIEW[h.slice(1)] == (S.seasonView || SV0())) return;
    if (!want && !h) return;
    this.pushNav(want || location.pathname + location.search);
  }
  // The risk slider isn't bound to a value (a bound one is read-only here), so set its
  // position from state when it first appears or the form resets.
  syncRiskSlider() {
    const el = document.querySelector('[data-req-risk]');
    if (el && +el.value != this.state.req.risk) el.value = this.state.req.risk;
    // Same for the "Add a leg?" box, which is unbound so typing isn't interrupted.
    const g = document.querySelector('[data-req-game]');
    if (g && g.value != this.state.req.game) g.value = this.state.req.game;
  }
  // A viewer's own pick, remembered on their device; without one, the phone's light or dark setting
  // (Matt, Oct 31, 2026; it used to start light everywhere).
  theme() {
    if (this.state.theme) return this.state.theme;
    try { const t = localStorage.getItem('9feamg-theme'); if (t == 'light' || t == 'dark') return t; } catch {}
    // Light unless this phone picked Dark (Matt, Nov 15, 2026): the phone's own dark mode doesn't switch it.
    return this.props.theme ?? 'light';
  }
  applyTheme() {
    const t = this.theme();
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || (t == 'dark' ? '#151413' : '#F7F5F0'));
  }
  players(m) { const t = this.state.rosters?.teams?.find(t => t.name == m); return t ? t.players : []; }
  // Whose roster a player (or team defense, by team name) is on: { m, starter, pos }.
  // Final weeks use that week's box score; otherwise the current roster file.
  rosterSpot(name, wk) {
    const wkBox = wk != LW ? this.state.box?.weeks?.[wk] : null;
    if (wkBox) for (const [m, t] of Object.entries(wkBox)) {
      const p = [...t.starters, ...t.bench].find(x => x[1] == name);
      if (p) return { m, starter: p[0] != 'BN' && p[0] != 'IR', pos: p[0] == 'W/R/T' ? 'FLEX' : p[0] == 'DEF' ? 'D/ST' : p[0] };
    }
    for (const t of this.state.rosters?.teams || []) {
      const p = t.players.find(x => x.name == name);
      if (p) return { m: t.name, starter: p.slot == 'starter', pos: p.pos == 'WRT' ? 'FLEX' : p.pos == 'DEF' ? 'D/ST' : p.pos };
    }
    return null;
  }
  // Managers starting at least one player from these NFL teams (e.g. ['Jax', 'Cin']).
  gameStakes(teams, wk) {
    const want = new Set(teams.map(t => t.toLowerCase())), out = [];
    const wkBox = wk != LW ? this.state.box?.weeks?.[wk] : null;
    if (wkBox) Object.entries(wkBox).forEach(([m, t]) => { if (t.starters.some(p => want.has(String(p[2]).toLowerCase()))) out.push(m); });
    else (this.state.rosters?.teams || []).forEach(t => { if (t.players.some(p => p.slot == 'starter' && want.has(String(p.nfl).toLowerCase()))) out.push(t.name); });
    return MGR.filter(m => out.includes(m));
  }
  // A player's fantasy points for the week, if known (live points or final box score).
  fantasyPts(name, wk) {
    if (wk == LW) return LIVEPTS[name] ?? null;
    for (const t of Object.values(this.state.box?.weeks?.[wk] || {})) {
      const p = [...t.starters, ...t.bench].find(x => x[1] == name);
      if (p) return p[4];
    }
    return null;
  }
  // Yahoo box score for a manager's final week: { total, starters, bench }, players as [slot, name, nfl, pos, pts, proj].
  box(m, wk) { return wk != LW ? this.state.box?.weeks?.[wk]?.[m] : null; }
  boxPlayers(list) {
    return list.map(([slot, name, nfl, pos, pts, proj]) => ({
      slot: slot == 'W/R/T' ? 'FLEX' : slot, name,
      meta: [nfl.toUpperCase(), slot == 'W/R/T' || slot == 'BN' || slot == 'IR' ? pos : null, slot == 'BN' || slot == 'IR' || proj == null ? null : 'proj ' + f1(proj)].filter(Boolean).join(' · '),
      pts: slot == 'IR' ? '' : f2(pts),
      // Green when a player beat his projection by 8+, red when he missed it by 8+.
      ptsColor: proj == null ? 'var(--ink)' : pts - proj >= 8 ? 'var(--pos)' : proj - pts >= 8 ? 'var(--neg)' : 'var(--ink)'
    }));
  }
  starters(m, wk) {
    const live = wk == LW, bx = this.box(m, wk);
    if (bx) return this.boxPlayers(bx.starters);
    return this.players(m).filter(p => p.slot == 'starter').sort((a, b) => (ORD[a.pos] ?? 9) - (ORD[b.pos] ?? 9)).map(p => {
      const lp = live ? LIVEPTS[p.name] : null;
      const v = lp ?? (live ? (p.proj ?? p.projected ?? p.projections?.[wk] ?? PPROJ[p.name] ?? p.espn) : (p.points?.[wk] ?? p.weeks?.[wk] ?? p.pts?.[wk]));
      return { slot: p.pos == 'WRT' ? 'FLEX' : p.pos, name: p.name, meta: (p.nfl ? p.nfl.toUpperCase() : '—') + (lp != null ? (PLAYING.has(p.name) ? ' · Live' : ' · Final') : live ? (pg => pg + (v != null && !nflGame(p.nfl, wk) && !onBye(p.nfl, wk) ? ' · proj' : ''))(this.preGame(p, wk)) : ''), pts: v != null ? f2(+v) : '—', ptsColor: lp != null ? (PLAYING.has(p.name) ? 'var(--accentInk)' : 'var(--ink)') : v != null && !live ? 'var(--ink)' : 'var(--muted)' };
    });
  }
  // Lineup sheet (Matt, Nov 15, 2026 redesign): a manager's starters and bench for the week as
  // { slot, pos, name, nfl, pts, proj, inj }. A final week reads its box score; the live week reads
  // Yahoo's live lineup (LIVE.box, so a FLEX player keeps his real position and tags are current),
  // else the rosters file. pts is null until the player's game starts.
  sheetPlayers(m, wk) {
    const bx = this.box(m, wk), slotOf = s => s == 'W/R/T' || s == 'WRT' ? 'FLEX' : s;
    if (bx) { const row = ([slot, name, nfl, pos, pts, proj]) => ({ slot: slotOf(slot), pos, name, nfl, pts, proj, inj: null }); return { st: bx.starters.map(row), bn: bx.bench.map(row) }; }
    if (wk != LW) return { st: this.starters(m, wk).map(p => ({ slot: p.slot, pos: p.slot, name: p.name, nfl: '', pts: p.pts == '—' ? null : +p.pts, proj: null, inj: null })), bn: [] };
    const ros = this.players(m), by = Object.fromEntries(ros.map(p => [p.name, p]));
    const projOf = n => { const p = by[n]; return p?.proj ?? p?.projected ?? p?.projections?.[wk] ?? PPROJ[n] ?? p?.espn ?? null; };
    const ptsOf = n => LIVEPTS[n] ?? null, lb = LIVE?.box?.[m];
    if (lb) { const row = ([slot, name, nfl, pos, , , inj]) => ({ slot: slotOf(slot), pos, name, nfl, pts: ptsOf(name), proj: projOf(name), inj: inj || null }); return { st: lb.starters.map(row), bn: lb.bench.map(row) }; }
    // The rosters file keeps a FLEX starter as pos WRT: his real position comes from an earlier box score.
    const realPos = n => { for (const w of Object.values(this.state.box?.weeks || {})) for (const t of Object.values(w)) { const r = [...t.starters, ...t.bench].find(x => x[1] == n); if (r) return r[3]; } return ''; };
    const row = p => ({ slot: p.slot == 'IR' ? 'IR' : p.slot == 'starter' ? slotOf(p.pos) : 'BN', pos: p.pos == 'WRT' ? realPos(p.name) : p.pos, name: p.name, nfl: p.nfl, pts: ptsOf(p.name), proj: projOf(p.name), inj: p.inj || null });
    return { st: ros.filter(p => p.slot == 'starter').map(row), bn: ros.filter(p => p.slot != 'starter').map(row) };
  }
  // One side of a sheet row: the state (pre, live, hurt, final, bye, empty) and what each shows.
  sheetCell(p, wk) {
    if (!p) return { empty: true, name: 'Empty', last: 'Empty', meta: '', num: '—', numCls: 'none', sub: '', subCls: '', inj: '', injCls: '', sideCls: 'ls-empty', hasBar: false, hasClk: false, clk: '', clkShort: '', hasInj: false, dot: false };
    const g = nflGame(p.nfl, wk), m = g && g.match(/·\s*(.+)$/), live = wk == LW;
    const ck = live ? LIVE.clock?.[String(p.nfl).toUpperCase()] : null, inj = String(p.inj || '').toUpperCase();
    const out = inj == 'O' || inj == 'IR' || inj == 'PUP', bye = onBye(p.nfl, wk);
    const playing = live && !bye && (ck ? ck.s == 'in' : PLAYING.has(p.name));
    const started = !live || (ck ? ck.s != 'pre' : p.pts != null);
    // Left his game (Nov 15, 2026): ESPN's play-by-play says he was hurt and hasn't returned (LIVE.hurt), or
    // Yahoo tags him O or IR mid-game and ESPN doesn't say he came back (LIVE.back). The server's on-pace
    // counts him at his points only, the same rule (addLiveProj).
    // A Yahoo O/IR tag means he left only if he's scored in this game; with nothing, he never played (Puka on IR).
    const left = playing && (LIVE?.hurt?.includes(p.name) || out && p.pts > 0 && !LIVE?.back?.includes(p.name));
    const sat = live && started && out && !left && !(p.pts > 0) && !LIVE?.back?.includes(p.name);
    const state = !live ? (p.pts == null ? 'none' : 'final') : bye ? 'bye' : playing ? (left ? 'hurt' : 'live') : started ? 'final' : 'pre';
    const c = { name: p.name, last: lastName(p.name) || p.name, meta: (m ? m[1].toUpperCase() : String(p.nfl || '').toUpperCase()), empty: false,
      // The tag as Yahoo has it: OUT for O, IR and PUP by name (red), Q and D (amber).
      inj: out ? (inj == 'O' ? 'OUT' : inj) : inj == 'Q' || inj == 'D' ? inj : '', injCls: out ? 'ls-out' : 'ls-q', sideCls: (out && state != 'final' && state != 'live' || state == 'hurt' ? 'ls-hurtrow' : '') + (state == 'live' ? ' ls-on' : state == 'hurt' ? ' ls-on ls-on-hurt' : ''), dot: false, hasBar: false, hasClk: false, clk: '', clkShort: '' };
    c.hasInj = !!c.inj;
    if (state == 'bye') return { ...c, meta: String(p.nfl || '').toUpperCase(), num: '0.00', numCls: 'bye', sub: 'bye', subCls: '' };
    if (sat) return { ...c, dot: false, num: '0.00', numCls: 'bye', sub: 'out', subCls: '' };
    if (state == 'pre') {
      const k = g && kickoff(wk, g), today = k && k.toLocaleDateString('en-US', { timeZone: 'America/Chicago' }) == new Date().toLocaleDateString('en-US', { timeZone: 'America/Chicago' });
      const t = k ? k.toLocaleString('en-US', { timeZone: 'America/Chicago', ...(today ? {} : { weekday: 'short' }), hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/, '').replace(',', '') : '';
      return { ...c, num: p.proj != null ? f2(+p.proj) : '—', numCls: 'pre', sub: today ? t + ' proj' : t || 'proj', subCls: '' };
    }
    if (state == 'live' || state == 'hurt') {
      // The game clock goes on the game line, not a line of its own (Matt, Nov 22, 2026). Phones only have room
      // for his own team and the clock.
      const clk = ck ? (ck.h ? 'Half' : (ck.q >= 5 ? 'OT' : 'Q' + ck.q) + (ck.c && !ck.h ? ' ' + ck.c : '')) : '';
      const bar = clk ? { clk: ' · ' + clk, clkShort: String(p.nfl || '').toUpperCase() + ' ' + clk, hasClk: true } : {};
      return { ...c, ...bar, num: f2(p.pts ?? 0), numCls: state, sub: state == 'hurt' ? HURT_SUB[LIVE?.hurtNote?.[p.name]] || 'left game' : p.proj != null ? 'of ' + f1(+p.proj) : 'live', subCls: state == 'hurt' ? 'neg' : '' };
    }
    if (state == 'none') return { ...c, num: '—', numCls: 'none', sub: '', subCls: '' };
    const pts = p.pts ?? 0, d = p.proj == null ? null : pts - p.proj;
    return { ...c, num: f2(pts), numCls: 'final', sub: d == null ? 'final' : 'final ' + sgn(d), subCls: d == null ? '' : d >= 0 ? 'pos' : 'neg' };
  }
  // The slot chip, tinted by position; a FLEX chip is split, each half its player's real position.
  sheetChip(slot, pa, pb) {
    const t = pos => ({ QB: 'var(--pQB)', RB: 'var(--pRB)', WR: 'var(--pWR)', TE: 'var(--pTE)', K: 'var(--pK)', DEF: 'var(--pDEF)' }[pos] || 'var(--surface2)');
    if (slot == 'FLEX') return { label: 'FLEX', style: `background:linear-gradient(90deg,${t(pa?.pos)} 50%,${t(pb?.pos)} 50%)` };
    if (slot == 'BN' || slot == 'IR') return { label: slot, style: 'background:var(--surface2);color:var(--muted)' };
    return { label: slot, style: `background:${t(slot)}` };
  }
  side(m, o, wk) {
    // In the playoffs a side reads by seed and regular-season record ("Seed 3 · 9–5").
    const place = ord(ST.findIndex(x => x.m == m) + 1), poInfo = wk > RW && BR?.seeds?.[m] ? `Seed ${BR.seeds[m]} · ${rec(m, NF)}` : null;
    if (wk == LW) {
      const [c, p] = LIVE.scores[m] || [0, 0], op = (LIVE.scores[o] || [0, 0])[1];
      const left = this.leftText(this.startersLeft(m));
      return { m, init: INIT[m], color: col(m), rec: poInfo || rec(m, NF) + ' · ' + place, info: poInfo || rec(m, NF) + ' · ' + place, left, score: f2(p), raw: p, now: f2(c), status: 'Now ' + f2(c), scoreColor: p < op ? 'var(--muted)' : 'var(--ink)', nowColor: c < (LIVE.scores[o] || [0])[0] ? 'var(--muted)' : 'var(--ink)' };
    }
    const s = scoreOf(m, wk), os = scoreOf(o, wk), win = won(m, wk);
    return { m, init: INIT[m], color: col(m), rec: poInfo || rec(m, wk), info: poInfo || rec(m, wk), score: f2(s), raw: s, now: '', left: '', status: win ? 'Won' : 'Lost', scoreColor: win ? 'var(--ink)' : 'var(--muted)', nowColor: 'var(--muted)' };
  }
  match(pair, wk) {
    const [a, b] = pair, A = this.side(a, b, wk), B = this.side(b, a, wk), gap = Math.abs(A.raw - B.raw), live = wk == LW;
    const lead = A.raw > B.raw ? A.m : B.raw > A.raw ? B.m : null;
    // Lineup alerts, one line per manager: "Pablo: Tetairoa McMillan is on a bye".
    const alerts = [a, b].flatMap(m => { const l = this.lineupAlerts(m, wk); return l.length ? [`${m}: ${l.join('; ')}`] : []; });
    // Win odds for the live week, and the Booth's pick (graded once the week is final).
    const pa = live ? winOf(this.state.rosters)[a + '|' + b] : undefined, fav = pa == null ? null : pa >= 0.5 ? a : b, fp = pa == null ? 0 : Math.max(pa, 1 - pa);
    const ps = live ? winSetOf(this.state.rosters)[a + '|' + b] : undefined, favS = ps == null ? null : ps >= 0.5 ? a : b, fpS = ps == null ? 0 : Math.max(ps, 1 - ps);
    const setChip = live && fav && favS && (favS != fav || Math.abs(Math.round(fpS * 100) - Math.round(fp * 100)) >= 5) ? `As set now: ${favS} ${oddsPct(fpS)}` : '';
    const pk = pickOf(wk, pair), done = doneWk(wk), winner = done ? (won(a, wk) ? a : won(b, wk) ? b : null) : null;
    // A playoff game's round ("Semifinal", "Toilet Bowl"), shown on its card.
    const rd = wk > RW ? roundOf(wk, a) : null;
    // Live: the gray chip is the site's own win odds ("Odds: Matt 59% to win": Yahoo and ESPN projections,
    // injury tags, each side's best lineup; Matt, Oct 29 and Nov 17, 2026), with a second chip for the lineups
    // as set right now when that gives a different number, and the Booth chip names the pick alone
    // ("Booth pick: Matt"): a second % beside the odds read as a disagreement (Matt, Oct 31, 2026). The %
    // it was made at stays on the Booth line's tag.
    return { a: A, b: B, live, alerts: alerts.map(t => ({ t })), hasAlerts: alerts.length > 0, round: rd?.label || '', hasRound: !!rd,
      hasPick: !!pk, pickText: pk ? pickChip(D, wk, pk[0], done || live && LIVE_STARTED) + (done ? (winner == pk[0] ? ' ✓' : ' ✗') : '') : '',
      pickColor: !pk || !done ? 'var(--muted)' : winner == pk[0] ? 'var(--pos)' : 'var(--neg)',
      // Column headers: Now (live only) and Proj, or Final once the week is done.
      colNow: live ? 'Now' : '', colScore: live ? 'Proj' : 'Final',
      // The gap in words, leader first: "Pablo +3.55 proj" or "Tony won by 9.04".
      chipSet: setChip, hasSet: !!setChip,
      chip: live && fav ? `Odds: ${fav} ${oddsPct(fp)} to win`
        : (lead ? (live ? `${lead} +${f2(gap)} proj` : `${lead} won by ${f2(gap)}`) : live ? 'Even on projection' : 'Tied') + (lead && fav == lead ? ` · ${oddsPct(fp)} to win` : fav ? ` · ${fav} ${oddsPct(fp)} to win` : ''),
      open: () => this.setState({ sheet: { a, b, wk } }) };
  }
  // Live week: how many of a manager's starters haven't finished (not started or still playing).
  // Before kickoff: "Sun 12:00 PM · Q" (or "Bye"), from the NFL week and the roster's injury tag.
  preGame(p, wk) {
    if (onBye(p.nfl, wk)) return ' · Bye';
    const g = nflGame(p.nfl, wk), inj = INJ[String(p.inj || '').toUpperCase()];
    return (g ? ' · ' + g.split(' · ')[0].replace(':00 ', ' ') : '') + (inj ? ' · ' + inj : '');
  }
  // Lineup alerts for the live week (api/_shared.js lineupIssues): starters on bye and empty slots
  // until the week's last kickoff, a starter listed Out until his game.
  lineupAlerts(m, wk) {
    if (wk != LW || !opp(m, wk)) return [];
    const { bye, out, empty, noProj } = lineupIssues(D, this.players(m).filter(p => p.slot == 'starter'), wk, LIVEPTS);
    const lines = [...bye.map(p => `${p.pos == 'DEF' ? p.name + ' defense' : p.name} is on a bye`), ...out.map(p => `${p.name} is listed Out`)];
    // Empty slots only once the rosters have loaded (before then every lineup looks empty).
    const names = this.state.rosters ? empty.map(k => SLOT_NAME[k]) : [];
    if (names.length) lines.push(names.length == 1 ? `Empty ${names[0]} slot` : `${names.length} empty slots (${[...new Set(names)].join(', ')})`);
    // No projection from Yahoo or ESPN, only against this week's rosters file (a starter still to play).
    const np = this.state.rosters?.week == wk ? noProj : [];
    if (np.length > 2) lines.push(`${np.length} starters have no projection`);
    else lines.push(...np.map(p => `${p.pos == 'DEF' ? p.name + ' defense' : p.name} has no projection`));
    return lines;
  }
  // A manager's starters in the live week by state, the lineup sheet's own (Matt, Nov 15, 2026: one meaning
  // of "left" everywhere): live = playing now, left = hasn't kicked off, final = done (a bye counts as done).
  startersLeft(m) {
    const st = this.sheetPlayers(m, LW).st;
    if (!st.length) return null;
    const k = st.map(p => this.sheetCell(p, LW).numCls), n = x => k.filter(c => x.includes(c)).length;
    return { live: n(['live', 'hurt']), left: n(['pre']) };
  }
  leftText(l) { return !l ? '' : [l.live && l.live + ' live', l.left && l.left + ' left'].filter(Boolean).join(' · ') || 'done'; }
  // A week's caption. Strings always show; { pair, text } only when that pair is featured.
  // A live week whose featured matchup has no caption gets a plain one from the scores.
  heroCaption(wk, hero) {
    const c = D.captions?.[wk], pair = hero ? [hero.a.m, hero.b.m].sort().join() : '';
    if (typeof c == 'string') return c;
    if (c?.text && [...c.pair].sort().join() == pair) return c.text;
    if (wk != LW || !hero) return '';
    const [A, B] = [hero.a.m, hero.b.m], ca = LIVE.scores[A]?.[0] ?? 0, cb = LIVE.scores[B]?.[0] ?? 0;
    const projLead = hero.a.raw >= hero.b.raw ? A : B, nowLead = ca == cb ? null : ca > cb ? A : B;
    const out = [nowLead ? `${nowLead} is up ${f2(Math.abs(ca - cb))} so far${nowLead == projLead ? '' : ', but the projection favors ' + projLead}.` : 'Level so far.'];
    const la = this.startersLeft(A), lb = this.startersLeft(B);
    if (la && lb) out.push(`Starters: ${A} ${this.leftText(la)}, ${B} ${this.leftText(lb)}.`);
    // The biggest projection still to kick off on either side.
    const next = [A, B].flatMap(m => this.players(m).filter(p => p.slot == 'starter' && LIVEPTS[p.name] == null && p.proj).map(p => ({ m, p })))
      .sort((x, y) => y.p.proj - x.p.proj)[0];
    if (next) out.push(`Still to come: ${next.p.name}, ${f2(next.p.proj)} projected for ${next.m}.`);
    return out.join(' ');
  }
  renderVals() {
    const S = this.state, themeLabel = this.theme() == 'dark' ? 'Light' : 'Dark', toggleTheme = () => { const t = this.theme() == 'dark' ? 'light' : 'dark'; try { localStorage.setItem('9feamg-theme', t); } catch {} this.setState({ theme: t }); };
    if (!D) return { ok: false, dataError: true, themeLabel, toggleTheme };
    const wk = S.week, boothOn = this.props.trashTalk ?? true;
    // Draft lives in the header (it's rarely used), so the tab bar has four tabs.
    const tabsL = ['Gameday', 'Season', 'Teams', 'Wire', 'Awards'];
    const tabs = tabsL.map(t => ({ label: t == 'Awards' ? 'History' : t, aria: t == 'Awards' ? 'History' : t, fg: S.tab == t ? 'var(--ink)' : 'var(--muted)', cls: S.tab == t ? 'tab on' : 'tab', cur: S.tab == t ? 'page' : 'false', ['is' + t]: true, pick: t == 'Gameday' ? e => this.goHome(e) : () => { this.setState({ tab: t }); window.scrollTo(0, 0); } }));

    // Gameday
    // Final weeks (the playoffs' too), the live week, and the next one.
    const chipWeeks = [...Array(NF).keys()].map(i => i + 1).concat(Object.keys(PO?.scores || {}).map(Number).sort((a, b) => a - b));
    if (LW && !chipWeeks.includes(LW)) chipWeeks.push(LW);
    if (NEXT && NEXT.week != LW && NEXT.week > LASTDONE) chipWeeks.push(NEXT.week);
    const weekChips = chipWeeks.map(w => { const on = w == wk; return { label: 'W' + w, aria: `Week ${w}, ${w == LW ? (LIVE_STARTED ? 'live' : 'preview') : doneWk(w) ? 'final' : 'next'}`, cur: on ? 'true' : 'false', on: on ? '1' : '0', live: w == LW && !!LIVE_STARTED, sub: w == LW ? (LIVE_STARTED ? 'LIVE' : 'PREVIEW') : doneWk(w) ? 'FINAL' : 'NEXT', bg: on ? 'var(--accent)' : 'var(--surface)', fg: on ? 'var(--onAccent)' : (w == LW ? 'var(--accentInk)' : 'var(--ink)'), border: on ? 'var(--accent)' : 'var(--line)', pick: () => { this.setState({ week: w }); if (window.scrollY > 150) window.scrollTo(0, 0); } }; });
    const hasWeek = (doneWk(wk) || wk == LW) && !!PAIRS[wk];
    let matchups = [], hero = null;
    let heroMine = false;
    if (hasWeek) {
      // Playoff weeks lead with the biggest game (the Championship, then the Toilet Bowl), the regular
      // season with the closest one.
      const RANK = ['Championship', 'Toilet Bowl', 'Semifinal', 'Quarterfinal', '3rd place', '5th place', '7th place', 'Consolation'];
      const all = PAIRS[wk].map(p => this.match(p, wk)).sort(wk > RW ? (x, y) => RANK.indexOf(x.round) - RANK.indexOf(y.round) : (x, y) => Math.abs(x.a.raw - x.b.raw) - Math.abs(y.a.raw - y.b.raw));
      // Your matchup leads, with you on top; otherwise the closest one.
      const mine = S.reqMgr ? all.find(x => x.a.m == S.reqMgr || x.b.m == S.reqMgr) : null;
      hero = mine || all[0]; heroMine = !!mine; matchups = all.filter(x => x != hero);
      if (mine && mine.b.m == S.reqMgr) hero = { ...mine, a: mine.b, b: mine.a };
    }
    const blank = { a: {}, b: {}, share: '50%' };
    const isNext = !hasWeek;
    // A week that hasn't opened yet (Matt, Oct 31, 2026): its matchups from the schedule, yours first
    // with you on top, each side's record and place, and how the last meeting went (Weeks 10–14 replay
    // Weeks 1–5). Projections, odds and lineups come with the week itself.
    const recPlace = m => { const i = ST.findIndex(x => x.m == m); return i < 0 ? '' : `${ST[i].w}–${ST[i].l} · ${ord(i + 1)}`; };
    const lastMeet = (a, b, w) => { const w0 = Object.keys(PAIRS).map(Number).filter(x => x < w && x <= NF && PAIRS[x].some(p => p.includes(a) && p.includes(b))).sort((x, y) => y - x)[0];
      return w0 ? { w: w0, sa: SC[a][w0 - 1], sb: SC[b][w0 - 1] } : null; };
    const upcoming = isNext && wk > (LW ?? NF) && PAIRS[wk] ? PAIRS[wk]
      .map(p => S.reqMgr && p[1] == S.reqMgr ? [p[1], p[0]] : p)
      .sort((x, y) => (y[0] == S.reqMgr) - (x[0] == S.reqMgr))
      .map(([a, b]) => { const lm = lastMeet(a, b, wk), side = m => ({ m, init: INIT[m], color: col(m), info: recPlace(m) });
        return { a: side(a), b: side(b), mine: !!S.reqMgr && a == S.reqMgr,
          meet: wk > RW ? roundOf(wk, a)?.label || 'Playoffs' : !lm ? 'First meeting' : `Rematch of Week ${lm.w} · ${lm.sa >= lm.sb ? a : b} won ${f2(Math.max(lm.sa, lm.sb))}–${f2(Math.min(lm.sa, lm.sb))}` }; }) : [];
    // A team's playoff race in a line (Matt, Oct 31, 2026): settled ("Playoff spot clinched"), or what
    // the coming game is worth: its playoff odds with a win and with a loss (playoffOdds' swing).
    const swingOf = (od, m) => { const o = od?.teams?.[m]; if (!o) return '';
      return o.playoffsSure === true ? 'Playoff spot clinched' : o.playoffsSure === false ? 'Out of the playoff race'
        : o.ifWin != null && o.ifLose != null ? `Playoffs: ${oddsPct(o.ifWin)} with a win · ${oddsPct(o.ifLose)} with a loss` : ''; };
    // On your matchup, once the odds are worked out just after the page draws.
    const heroOD = heroMine && wk == LW ? this.odds(false)?.now : null;
    const heroSwing = heroOD?.swingWeek == wk ? swingOf(heroOD, hero.a.m) : '';
    // Week recap (final weeks): every final score with its Booth line, for sharing.
    // booth[week] runs in schedule order, one line per matchup. Closest finish first;
    // one score row per matchup keeps the phone-width image short.
    // The live week gets the same image as a preview: projections before kickoff (live points
    // once games start) with each matchup's Booth preview line.
    const isFinal = doneWk(wk), livePreview = !isFinal && wk == LW && !!PAIRS[wk] && !!LIVE?.scores;
    const hasRecap = (isFinal || livePreview) && !!PAIRS[wk];
    const liveIdx = LIVE_STARTED ? 0 : 1;
    const recap = hasRecap ? PAIRS[wk].map(([a, b], i) => {
      const sa = isFinal ? scoreOf(a, wk) : LIVE.scores[a]?.[liveIdx] ?? 0, sb = isFinal ? scoreOf(b, wk) : LIVE.scores[b]?.[liveIdx] ?? 0;
      const side = (m, s, win) => ({ m, init: INIT[m], color: col(m), score: f2(s), weight: win ? 800 : 500, fg: win ? 'var(--ink)' : 'var(--muted)' });
      const bl = isFinal ? D.booth?.[wk]?.[i] : D.boothSnf?.[wk]?.[i] || D.boothPreview?.[wk]?.[i];
      const line = boothOn && bl ? bl[1] + (bl[3] == 'claude' ? ' *' : '') : '';
      return { a: side(a, sa, sa > sb), b: side(b, sb, sb > sa), booth: line, hasBooth: !!line, gap: Math.abs(sa - sb), winner: sa > sb ? a : b };
    }).sort((x, y) => x.gap - y.gap).map((r, i) => ({ ...r, wide: i == 0, wideLabel: `Closest finish · ${r.winner} by ${f2(r.gap)}` })) : [];
    // The Booth: up to three sets a week, one line per matchup in each: the Preview (before
    // Thursday), Post-SNF (Sunday, after the night game) and the Recap (after Monday night).
    // Buttons pick the set (newest by default); a sentence under the heading says when it was
    // written, and each line's tag says the day ("PREVIEW · WED", "POST-SNF · SUN 11:06 PM").
    // Preview and Recap buttons show every week; a set with no lines yet is dimmed and says when they go up.
    // Post-SNF is optional, so its button only shows for a week that has those lines (Matt, Oct 25, 2026).
    const boothAll = [['Preview', D.boothPreview?.[wk] || []], ['Post-SNF', D.boothSnf?.[wk] || []], ['Recap', D.booth?.[wk] || []]]
      .filter(([label, l]) => label != 'Post-SNF' || l.length);
    const boothSets = boothAll.filter(([, l]) => l.length);
    const boothSet = boothAll.find(([label]) => label == S.boothSet?.[wk]) || boothSets.at(-1) || boothAll[0];
    // Previews rewritten after the week's first kickoff (Matt, Nov 15, 2026: Week 10, in the Booth's lighter
    // voice) say so; their numbers and picks stay from before Thursday's kickoff.
    const firstKick = Math.min(...(D.nfl?.[wk]?.games || []).map(g => kickoff(wk, g)?.getTime()).filter(Boolean));
    const reAt = (D.boothPreview?.[wk] || []).map(l => Date.parse(l[2])).filter(t => t > firstKick).sort().at(-1);
    const BOOTH_NOTE = { Preview: reAt ? `Rewritten ${new Date(reAt).toLocaleDateString('en-US', { timeZone: 'America/Chicago', weekday: 'short' })} after kickoff. Numbers and picks are from before Thursday’s kickoff.` : 'Written before Thursday’s kickoff. Numbers are from then.', 'Post-SNF': isFinal ? 'Written after Sunday night, before Monday night’s game.' : 'Written after Sunday night. Monday night is still to play.', Recap: 'Final.' };
    const written = (line, label) => {
      const at = line[2] || (label == 'Preview' && D.boothPreviewAt?.[wk] ? D.boothPreviewAt[wk] + 'T12:00:00-05:00' : null);
      if (!at) return '';
      const d = new Date(at), o = { timeZone: 'America/Chicago' };
      // Short: the day ("Wed"; the Sunday set adds the time) within six days, else the date ("Oct 6").
      if (Date.now() - d > 6 * 864e5) return d.toLocaleDateString('en-US', { ...o, month: 'short', day: 'numeric' });
      return d.toLocaleDateString('en-US', { ...o, weekday: 'short' }) + (label == 'Post-SNF' && line[2] ? ' ' + d.toLocaleTimeString('en-US', { ...o, hour: 'numeric', minute: '2-digit' }) : '');
    };
    // A fourth field 'claude' marks an old Claude draft: " *".
    const boothLines = boothSet[1].map((line, i) => {
      const [label] = boothSet, c = line[3] == 'claude', when = written(line, label), pair = PAIRS[wk]?.[i] || [line[0]];
      // The Booth's pick rides on the preview (with its odds then) and the recap (graded).
      const pk = D.boothPicks?.[wk]?.[i], fin = doneWk(wk), won = fin && PAIRS[wk]?.[i] ? (([x, y]) => scoreOf(x, wk) > scoreOf(y, wk) ? x : scoreOf(y, wk) > scoreOf(x, wk) ? y : null)(PAIRS[wk][i]) : null;
      const graded = !!pk && label == 'Recap' && fin, hit = graded && won == pk[0];
      const tag = pk && label == 'Preview' ? `Pick: ${pk[0]} ${pk[1]}%` : graded ? `Pick: ${pk[0]}` : label == 'Post-SNF' ? when : '';
      return { crests: pair.map(m => ({ m, init: INIT[m], color: col(m) })), matchup: pair.join(' vs '),
        text: line[1] + (c ? ' *' : ''), label: tag, mark: graded ? (hit ? '✓' : '✗') : '', markColor: hit ? 'var(--pos)' : 'var(--neg)', draft: c };
    }).filter(Boolean); // a week can leave some games without a line
    // Same order as the matchup cards: the featured one, then the rest.
    const cardOrder = hasWeek ? [hero, ...matchups].map(x => x.a.m) : [];
    const slotOf = b => { const i = cardOrder.findIndex(m => b.crests.some(c => c.m == m)); return i < 0 ? 99 : i; };
    boothLines.sort((x, y) => slotOf(x) - slotOf(y));
    // Jerger's picks and Tristan's rankings: what's been set on the site (/api/pundits) over data/season.js.
    const PAPI = S.pundits || {}, EP = { ...(D.expertPicks || {}), ...(PAPI.picks || {}) };
    const boothWaiting = boothOn && !boothLines.length, PICKS = boothPickRecord(D), XPICKS = pickRecord(D, EP);
    // Picks this season: the Booth against Jerger's experts (expertPicks), both graded once a week is final.
    // The table shows the week on screen when it has graded picks, otherwise the latest graded week.
    const pickWks = [...new Set([...PICKS.graded, ...XPICKS.graded].map(g => g.wk))].sort((a, b) => a - b);
    // The live week shows its picks (not graded yet) once either side has one in.
    const livePicks = !!LW && LW > NF && !!((D.boothPicks?.[LW] || []).length || (EP[LW] || []).some(Boolean));
    const pickWk = wk == LW && livePicks ? LW : pickWks.includes(wk) ? wk : pickWks.length ? pickWks[pickWks.length - 1] : livePicks ? LW : null;
    const pickMark = g => !g ? { pick: '—', mark: '', markColor: 'var(--muted)' } : { pick: g.pick, mark: !g.winner ? 'push' : g.hit ? '✓' : '✗', markColor: !g.winner ? 'var(--muted)' : g.hit ? 'var(--pos)' : 'var(--neg)' };
    // A final playoff week's scores are in season.playoffs, not scores (like pickRecord; Dec 29, 2026).
    const pickPO = pickWk ? D.playoffs?.scores?.[pickWk] : null;
    const pickRows = !pickWk ? [] : (D.schedule[pickWk] || []).map(([a, b], i) => {
      if (pickWk > NF && !pickPO) {
        const plain = p => ({ pick: p || '—', mark: '', markColor: 'var(--muted)' });
        // A week in progress reads Live with the score now (Nov 15, 2026), not "not played yet".
        const ls = pickWk == LW && LIVE_STARTED ? [LIVE.scores[a]?.[0] ?? 0, LIVE.scores[b]?.[0] ?? 0] : null;
        return { won: a, init: INIT[a], color: col(a), vs: 'vs ' + b, beat: ls ? `Live · ${f2(ls[0])}–${f2(ls[1])}` : 'not played yet', booth: plain(D.boothPicks?.[pickWk]?.[i]?.[0]), experts: plain(EP[pickWk]?.[i]) };
      }
      const sa = pickPO ? pickPO[a] : D.scores[a]?.[pickWk - 1], sb = pickPO ? pickPO[b] : D.scores[b]?.[pickWk - 1], won = sa >= sb ? a : b, lost = won == a ? b : a;
      const bg = PICKS.graded.find(g => g.wk == pickWk && g.i == i), xg = XPICKS.graded.find(g => g.wk == pickWk && g.i == i);
      return { won, init: INIT[won], color: col(won), vs: 'over ' + lost, beat: `${f2(Math.max(sa, sb))}–${f2(Math.min(sa, sb))}`, booth: pickMark(bg), experts: pickMark(xg) };
    });
    // Same order as the cards and Booth lines above it (Dec 12, 2026), when it is the week on screen.
    if (hasWeek && pickWk == wk && hero) { const key = (x, y) => [x, y].sort().join('|'), ordK = [hero, ...matchups].map(x => key(x.a.m, x.b.m)), sched = (D.schedule[pickWk] || []).map(p => key(p[0], p[1]));
      const at = new Map(pickRows.map((r, i) => [r, ordK.indexOf(sched[i])])); pickRows.sort((x, y) => at.get(x) - at.get(y)); }
    // Jerger, with Jerger picked in Pick team: tap a winner in each live-week matchup until the first kickoff.
    const kickLabel = t => new Date(t).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }).replace(',', '');
    const lastLog = a => { const e = (PAPI.log || []).filter(x => x.a == a).slice(-1)[0]; return e ? `Last change ${kickLabel(e.at)}${a == 'pick' ? `: ${e.v ?? 'cleared a pick'}` : ''}` : ''; };
    const xEdit = !!LW && S.reqMgr == 'Jerger' && punditOpen(D, 'picks', LW);
    const xFirst = LW ? weekFirstKick(D, LW) : null;
    const xEditRows = !xEdit ? [] : (D.schedule[LW] || []).map(([a, b], i) => {
      const cur = EP[LW]?.[i], side = m => ({ m, init: INIT[m], color: col(m), on: String(cur == m), bg: cur == m ? 'var(--ink)' : 'transparent', fg: cur == m ? 'var(--bg)' : 'var(--ink)',
        // Tapping the pick he already has clears it (Matt, Oct 20, 2026), until the lock.
        pick: () => { const v = cur == m ? null : m; this.setState({ pundits: { ...PAPI, picks: { ...(PAPI.picks || {}), [LW]: (EP[LW] || D.schedule[LW].map(() => null)).map((x, j) => j == i ? v : x) } } }); this.savePundit({ manager: 'Jerger', week: LW, i, pick: v }); } });
      return { a: side(a), b: side(b) };
    });
    // Prep for the preview: each side's record and streak, Yahoo's projections, the site's win odds and the
    // Booth's pick if it's in, plus a starter Jerger can copy into the group chat and write over.
    const recOf = m => { const s = ST.find(x => x.m == m); return s ? s.w + '-' + s.l : ''; };
    const streakOf = m => { let k = 0, t = null; for (let w = NF; w >= 1; w--) { const p = (PAIRS[w] || []).find(x => x.includes(m)); if (!p) continue; const o = p[0] == m ? p[1] : p[0], r = SC[m][w - 1] > SC[o][w - 1] ? 'W' : 'L'; if (t && r != t) break; t = r; k++; } return t ? t + k : ''; };
    const streakText = (m, st) => { const n = +st.slice(1), won = st[0] == 'W'; return n == 1 ? `${m} ${won ? 'won' : 'lost'} last week` : `${m} has ${won ? 'won' : 'lost'} ${n} straight`; };
    const xFacts = !xEdit ? [] : (D.schedule[LW] || []).map(([a, b], i) => {
      const pa = winOf(S.rosters)[a + '|' + b], [na, pra] = LIVE?.scores?.[a] || [], [nb, prb] = LIVE?.scores?.[b] || [], bp = D.boothPicks?.[LW]?.[i];
      const fav = pa == null ? null : pa >= 0.5 ? a : b, fp = pa == null ? null : Math.round(Math.max(pa, 1 - pa) * 100);
      return { a, b, recA: recOf(a), recB: recOf(b), stA: streakOf(a), stB: streakOf(b), proj: pra && prb ? `${f2(pra)}–${f2(prb)}` : '', fav, fp, booth: bp ? bp[0] : null };
    });
    xEditRows.forEach((r, i) => { const f = xFacts[i]; r.facts = [`${f.a} ${f.recA} (${f.stA}) · ${f.b} ${f.recB} (${f.stB})`, f.proj ? `proj ${f.proj}` : '', f.fav ? `${f.fav} ${f.fp}% to win` : '', f.booth ? `Booth pick: ${f.booth}` : ''].filter(Boolean).join(' · '); });
    const xStarter = () => [`Week ${LW} preview`, '', ...xFacts.flatMap((f, i) => [`${f.a} (${f.recA}) vs ${f.b} (${f.recB})`, `\t•\t${[f.proj ? 'Projected ' + f.proj : '', f.fav ? f.fav + ' ' + f.fp + '% to win on 9feamg' : '', f.stA ? streakText(f.a, f.stA) + ', ' + streakText(f.b, f.stB) : ''].filter(Boolean).join('. ')}. Experts pick ${EP[LW]?.[i] || '___'}.`, ''])].join('\n');
    const xEditInfo = !xEdit ? null : { title: `Your Week ${LW} picks`, lock: xFirst ? `Locks at kickoff, ${kickLabel(xFirst)}` : '', last: lastLog('pick'), rows: xEditRows,
      copy: () => this.copyText(xStarter(), 'Preview starter copied. Paste it in the chat and write over it.') };
    // What each record covers (Matt, Nov 15, 2026): graded picks and their weeks, so 11–9 next to 6–9 isn't
    // read as the same set (the experts skipped Week 7).
    const wkList = ws => { const r = []; for (const w of ws) { const l = r.at(-1); if (l && w == l[1] + 1) l[1] = w; else r.push([w, w]); } return r.map(([a, b]) => a == b ? a : a + '–' + b).join(', '); };
    const gradedWks = g => [...new Set(g.map(x => x.wk))].sort((a, b) => a - b), bw = gradedWks(PICKS.graded), xw = gradedWks(XPICKS.graded), miss = bw.filter(w => !xw.includes(w));
    const recNote = `Booth: ${PICKS.graded.length} graded picks, Week${bw.length > 1 ? 's' : ''} ${wkList(bw)}. Experts: ${XPICKS.graded.length}, Week${xw.length > 1 ? 's' : ''} ${wkList(xw)}${miss.length ? ` (no picks in Week ${wkList(miss)})` : ''}.`;
    const pundits = { show: pickRows.length > 0 || xEdit, booth: `${PICKS.w}–${PICKS.l}`, experts: `${XPICKS.w}–${XPICKS.l}`, recNote, wkLabel: !pickWk ? '' : pickWk == LW ? `This week · Week ${pickWk}` : pickWk == LW - 1 ? `Last week · Week ${pickWk} · final` : `Week ${pickWk} · final`, rows: pickRows, hasRows: pickRows.length > 0, edit: xEditInfo || {}, hasEdit: xEdit };
    // What an empty set says: when its lines go up (the live week), or that the week didn't have any.
    const boothEmpty = wk != LW ? `No ${boothSet[0] == 'Post-SNF' ? 'Post-SNF' : boothSet[0].toLowerCase()} lines for Week ${wk}.`
      : boothSet[0] == 'Preview' ? (LIVE_STARTED ? `No preview lines for Week ${wk}.` : `Week ${wk} previews go up before Thursday’s kickoff.`)
      : boothSet[0] == 'Post-SNF' ? `Week ${wk}’s Post-SNF lines go up after Sunday night’s game.` : `Week ${wk}’s recaps go up after Monday night’s game.`;
    // Parlay requests (live week only): who's asking, a risk slider, legs, and optional
    // players (their own starters) or a game. A published parlay with request: <manager> fills it.
    const hasReq = !!LW && wk == LW, R = S.req, rk = RISKS[R.risk], rm = S.reqMgr, mine = S.reqs?.[rm];
    // A request is built when a ticket carries its manager and its exact send time (requestAt), so
    // asking again after a ticket is built shows as waiting instead of pointing at the old ticket.
    const builtFor = r => r ? (D.parlays?.[LW] || []).find(p => p.request == r.manager && p.requestAt == r.at) : null;
    const sentAt = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }).replace(',', ''); };
    const anchorOf = p => `w${LW}-` + String(p.id ?? p.title ?? p.owner).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const pickMgr = m => () => { try { localStorage.setItem('9feamg-req-mgr', m); } catch {} this.setState({ reqMgr: m, reqPicking: false, req: { ...R, players: [], playerLegs: {} } }); };
    // The requester's starters (no K or DEF, nobody on bye, Out or on IR, and nobody whose game has
    // kicked off, since a leg on a player who can't play or a game already under way only bounces at
    // build time), and the two with the best points per game in final weeks.
    const kicked = p => LIVEPTS[p.name] != null || PLAYING.has(p.name) || Date.now() >= (kickoffAt(D, LW, nflGame(p.nfl, LW) || 'Sun 12:00 PM')?.getTime() ?? Infinity);
    const reqStarters = !hasReq || !rm ? [] : this.players(rm).filter(p => p.slot == 'starter' && !['K', 'DEF'].includes(p.pos) && !onBye(p.nfl, LW) && !['O', 'IR'].includes(p.inj) && !kicked(p));
    const ppg = n => { let t = 0, g = 0; for (let w = 1; w <= NF; w++) { const v = this.fantasyPts(n, w); if (v != null) { t += v; g++; } } return g ? t / g : 0; };
    const suggNames = reqStarters.map(p => [p.name, ppg(p.name)]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
    const togglePlayer = n => () => { const on = R.players.includes(n), players = on ? R.players.filter(x => x != n) : [...R.players, n].slice(-3), playerLegs = {};
      for (const x of players) playerLegs[x] = R.playerLegs[x] || 'td';
      this.setState({ req: { ...R, players, playerLegs } }); };
    const chip = n => { const on = R.players.includes(n); return { name: n, short: n.replace(/^(\S)\S*\s+/, '$1. '), bg: on ? 'var(--accent)' : 'transparent', fg: on ? 'var(--onAccent)' : 'var(--ink)', border: on ? 'var(--accent)' : 'var(--line)', pressed: String(on), pick: togglePlayer(n) }; };
    const sugg = suggNames.map(chip), otherPicks = R.players.filter(n => !suggNames.includes(n)).length;
    const oppOf = m => { const p = (PAIRS?.[LW] || []).find(x => x.includes(m)); return p ? p.find(x => x != m) : null; };
    const parlaysBy = m => Object.values(D.parlays || {}).flat().filter(p => p.owner == m || p.owners?.includes(m)).length;
    const reqForm = !hasReq ? {} : {
      // One sliding row, in standings order like every other list of the ten.
      mgrs: STAND.map(m => ({ m, init: INIT[m], color: col(m), ring: m == rm ? 'var(--ink)' : 'transparent', fg: m == rm ? 'var(--ink)' : 'var(--muted)', pick: pickMgr(m), pressed: String(m == rm) })),
      // Once someone's picked, the ten crests fold into "Requesting as Matt · Change".
      mgrCollapsed: !!rm, needMgr: !rm, me: rm ? { m: rm, init: INIT[rm], color: col(rm) } : {}, changeMgr: () => this.setState({ teamSheet: {} }),
      hasMgr: !!rm, risk: R.risk, riskLabel: rk.label, riskRange: riskText(rk), riskPay: riskPay(rk), riskChance: riskChance(rk),
      reach: reqReach(rk, 'mix', R.legs), hasReach: !!reqReach(rk, 'mix', R.legs),
      legs: ['any', '2', '3', '4', '5', '6+'].map(l => ({ label: l == 'any' ? 'Any' : l, bg: R.legs == l ? 'var(--ink)' : 'transparent', fg: R.legs == l ? 'var(--bg)' : 'var(--ink)', pressed: String(R.legs == l), pick: () => this.setState({ req: { ...R, legs: l } }) })),
      // The rest of the starters (the two suggestions are already above). Empty once every game has kicked off.
      players: reqStarters.filter(p => !suggNames.includes(p.name)).map(p => chip(p.name)),
      hasMore: reqStarters.length > suggNames.length, noPlayers: !!rm && !reqStarters.length,
      // Each picked player gets a leg: TD, Yards or their team's moneyline.
      picks: !rm ? [] : R.players.map(n => { const p = this.players(rm).find(x => x.name == n) || { name: n }, cur = R.playerLegs[n] || 'td';
        return { name: n, opts: PICK_LEGS.map(o => ({ label: o.label(p), pressed: String(cur == o.k), bg: cur == o.k ? 'var(--ink)' : 'transparent', fg: cur == o.k ? 'var(--bg)' : 'var(--ink)',
          pick: () => this.setState({ req: { ...R, playerLegs: { ...R.playerLegs, [n]: o.k } } }) })) }; }),
      hasPicks: R.players.length > 0,
      // Two suggested players (best points per game so far), then "Your team" opens the full list.
      suggest: sugg, teamOpen: !!S.reqTeamOpen,
      team: { open: String(!!S.reqTeamOpen), label: (S.reqTeamOpen ? 'Hide team' : 'Your team') + (otherPicks ? ' · ' + otherPicks : ''),
        bg: otherPicks ? 'var(--accent)' : S.reqTeamOpen ? 'var(--ink)' : 'transparent', fg: otherPicks ? 'var(--onAccent)' : S.reqTeamOpen ? 'var(--bg)' : 'var(--ink)', border: otherPicks ? 'var(--accent)' : S.reqTeamOpen ? 'var(--ink)' : 'var(--line)',
        toggle: () => this.setState({ reqTeamOpen: !S.reqTeamOpen }) },
      // "Add a leg?": a typed player or team, folded away until asked for. Opening or closing it starts fresh.
      addOpen: !!S.reqAddOpen, addLabel: S.reqAddOpen ? '− Add a leg?' : '+ Add a leg?',
      toggleAdd: () => this.setState({ reqAddOpen: !this.state.reqAddOpen, req: { ...this.state.req, game: '' } }),
      // Team bias (off by default): off builds the best parlay on the board from any game; on leans the
      // open legs on the requester's starters and against their opponent's this week.
      bias: { on: !!R.bias, pressed: String(!!R.bias), bg: R.bias ? 'var(--accent)' : 'var(--line)', knob: R.bias ? '20px' : '2px',
        note: R.bias ? `Leans on your starters${oppOf(rm) ? ' and against ' + oppOf(rm) + '’s' : ''}.` : 'Off: the best parlay on the board, from any game.',
        toggle: () => this.setState({ req: { ...this.state.req, bias: !this.state.req.bias } }) },
      sendLabel: R.sending ? 'Sending…' : mine && !builtFor(mine) ? 'Update request' : mine ? 'Request another' : 'Request parlay', send: () => this.sendRequest(false),
      hasMine: !!mine && !builtFor(mine), cancel: () => this.sendRequest(true)
    };
    const reqList = Object.values(S.reqs || {}).sort((a, b) => a.at < b.at ? -1 : 1).map(r => {
      const band = RISKS.find(x => x.k == r.risk) || RISKS[1], built = builtFor(r);
      // Older requests may carry a bet type or a typed game bet; show them if so.
      const who = (r.players || []).map(n => r.playerLegs?.[n] ? `${n} ${pickText[r.playerLegs[n]]}` : n);
      const bits = [band.label + ' (' + riskText(band) + ')', r.betType && r.betType != 'mix' ? (BET_TYPES.find(x => x.k == r.betType) || {}).label : '', r.legs == 'any' ? 'any legs' : r.legs + ' legs', who.length ? 'with ' + who.join(', ') : '', r.game || '', r.bias ? 'team bias' : ''].filter(Boolean);
      return { m: r.manager, init: INIT[r.manager], color: col(r.manager), text: bits.join(' · '), status: built ? 'Built ›' : 'Waiting · sent ' + sentAt(r.at),
        statusFg: built ? 'var(--pos)' : 'var(--muted)', href: built ? '#' + anchorOf(built) : null, hasHref: !!built, waiting: !built };
    });
    const nextTitle = NEXT && wk == NEXT.week ? 'Not yet' : 'No matchups';
    const nextNote = NEXT && wk == NEXT.week ? NEXT.note : 'Add this week to the schedule in data/season.js.';
    // Booth parlays for the selected week (data/season.js -> parlays[week]).
    const parlays = (D.parlays?.[wk] || []).map((p, i) => {
      const { status, dec, priced } = parlayState(p), chance = hitChance(p), fair = parlayFair(p);
      const vs = p.vs ?? opp(p.owner, wk), shot = 'parlay-' + i;
      // Stable link name from the parlay's id, title or owner: 'w4-the-truce'.
      const anchor = ticketSlug(wk, p);
      const legs = p.legs.map(l => {
        const who = l.type == 'ml' ? null : l.player;
        const spot = who ? this.rosterSpot(who, wk) : null, pts = who ? this.fantasyPts(who, wk) : null;
        // Game legs (totals, moneylines) list the managers starting someone in that game.
        const stakes = !who && l.teams ? this.gameStakes(l.teams, wk) : null;
        const owner = spot ? spot.m + '’s ' + (spot.starter ? spot.pos : 'bench') : who ? 'Free agent'
          : stakes ? (stakes.length ? 'Starters in this game: ' + stakes.join(', ') : 'No league starters in this game') : '';
        const meta = [l.result || (pts != null ? f2(pts) + ' fantasy pts' : l.game), l.line != null && !l.text.includes(String(l.line)) ? 'line ' + l.line : null].filter(Boolean).join(' · ');
        const d = toDecimal(l.odds), ip = impliedProb(l.odds), g = l.sgp ? p.sgps?.[l.sgp - 1] : null;
        return { text: l.text, odds: l.sgp ? 'SGP ' + l.sgp : l.odds ? String(l.odds).replace('-', '−') : '—', oddsSub: l.sgp ? (g ? String(g).replace('-', '−') + ' together' : 'no line') : d ? `×${d.toFixed(2)} · ${Math.round(ip * 100)}%` : 'no line', owner, ownerColor: spot ? col(spot.m) : stakes ? 'var(--accent)' : 'transparent', hasOwner: !!owner,
          // Game legs list every league starter in the game; images leave that list out to stay short.
          ownerCls: stakes ? 'no-shot' : '', meta, ...(LEG_TAG[l.status] || LEG_TAG.open), spot };
      });
      // How the ticket lines up with the fantasy matchup.
      const mine = legs.filter(l => l.spot && l.spot.m == p.owner && l.spot.starter).length, theirs = vs ? legs.filter(l => l.spot && l.spot.m == vs && l.spot.starter).length : 0;
      const proj = wk == LW && p.legs.every(l => (l.status || 'open') != 'miss') && p.legs.some(l => (l.status || 'open') == 'open') ? LIVE.scores?.[p.owner]?.[1] : null, angle = [];
      if (mine) angle.push((mine == legs.length ? (mine == 1 ? 'The leg is' : `All ${mine} legs are`) : `${mine} of ${legs.length} legs ${mine == 1 ? 'is' : 'are'}`) + ` ${p.owner}’s starter${mine == 1 ? '' : 's'}.` + (proj ? ` If this cashes, that ${f2(proj)} projection is probably low.` : ''));
      if (theirs) angle.push(`${theirs == 1 ? 'One leg is' : theirs + ' legs are'} ${vs}’s starter${theirs == 1 ? '' : 's'}. ${p.owner} is betting on the opponent.`);
      // Everyone on the ticket: placedBy/tailers from season.js plus taps from the site.
      // Anyone who said they didn't bet it (owner or requester) comes off.
      const taps = S.tails?.[wk]?.[anchor] || [], fixed = [...(p.placedBy || []), ...(p.tailers || [])], passes = S.passes?.[wk]?.[anchor] || [];
      const owners = p.owners || [p.owner], me = S.reqMgr, onIt = [...new Set([...fixed, ...taps])].filter(m => !passes.includes(m));
      const makers = [...new Set([...owners, p.request].filter(m => MGR.includes(m)))], iPassed = !!me && passes.includes(me);
      const lockedNow = tailsLocked(wk, p), iTapped = !!me && taps.includes(me);
      onIt.filter(m => m == vs && mine).forEach(m => angle.push(`${m} is rooting against these players in the matchup and for them on the ticket.`));
      // Joint tickets (owners: ['Andy', 'Tony']): how many legs come from each lineup.
      if (p.owners?.length > 1) {
        const per = p.owners.map(m => ({ m, n: legs.filter(l => l.spot && l.spot.m == m && l.spot.starter).length })).filter(x => x.n);
        if (per.length) angle.push(per.map(x => `${x.n} ${x.n == 1 ? 'leg' : 'legs'} from ${x.m}’s starters`).join(', ') + '.');
        if (p.owners.length == 2 && opp(p.owners[0], wk) == p.owners[1]) angle.push(`${p.owners[0]} and ${p.owners[1]} play each other this week, so every leg that hits helps one of them in the matchup and both of them on the ticket.`);
      }
      return {
        shot, title: p.title ?? p.owner + '’s parlay', init: INIT[p.owner] ?? p.init ?? p.owner.replace(/^The /, '').slice(0, 2).toUpperCase(), color: ownerCol(p.owner),
        sub: [p.owners ? p.owners.join(' + ') : vs ? 'vs ' + vs : null, 'Week ' + wk, legs.length + (legs.length == 1 ? ' leg' : ' legs')].filter(Boolean).join(' · '),
        legs, status, settled: status != 'OPEN',
        // Collapsed cards show the legs in a few words: solid green ✓ hit, solid red ✗ miss,
        // outlined for legs still to play.
        peek: p.legs.map(l => { const s = l.status || 'open';
          return { t: (s == 'hit' ? '✓ ' : s == 'miss' ? '✗ ' : s == 'push' ? '= ' : '') + legShort(l) + (s == 'push' ? ' push' : ''),
            bg: s == 'hit' ? 'var(--pos)' : s == 'miss' ? 'var(--neg)' : 'transparent', fg: s == 'open' || s == 'push' ? 'var(--ink)' : 'var(--onStatus)',
            border: s == 'hit' ? 'var(--pos)' : s == 'miss' ? 'var(--neg)' : s == 'push' ? 'var(--muted)' : 'var(--line)', weight: s == 'open' ? 500 : 700 }; }),
        showPeek: !S.prOpen?.[anchor],
        stampColor: status == 'CASHED' ? 'var(--pos)' : 'var(--neg)',
        statusBg: status == 'CASHED' ? 'var(--pos)' : status == 'BUSTED' ? 'var(--neg)' : 'var(--surface2)',
        statusFg: status == 'OPEN' ? 'var(--muted)' : 'var(--onStatus)',
        // "Parlay +603 · fair +707 · book edge 13%" when every leg has the other side's price.
        oddsLabel: (priced ? 'Parlay ' + toAmerican(dec) : 'Lines TBD') + (fair ? ` · fair ${fair.est ? '~' : ''}${toAmerican(fair.dec)}${fair.est ? ' (est.)' : ''} · book edge ${fair.est ? '~' : ''}${Math.round(fair.edge * 100)}%` : '') + (status == 'OPEN' && chance != null ? ` · ~${pct(chance)} to hit${p.legs.some(l => l.status == 'hit') ? ' now' : ''}` : ''),
        by: (p.owners ? p.owners.join(' & ') : p.owner) + '’s Parlay',
        // e.g. "2.20 × 1.87 × 1.67 = ×6.86 · hits about 1 in 7 (15%)"
        oddsMath: toDecimal(p.odds) ? (new Set(p.legs.map(l => l.game)).size == 1 ? 'Same-game parlay · book price ' : 'Book price for the whole ticket ') + String(p.odds).replace('-', '−') : priced ? (() => {
          const parts = parlayParts(p), decs = parts.map(toDecimal), prob = parts.reduce((a, o) => a * impliedProb(o), 1);
          return decs.map(x => x.toFixed(2)).join(' × ') + ` = ×${dec.toFixed(2)} · before kickoff about 1 in ${Math.max(1, Math.round(1 / prob))}`;
        })() : `${parlayParts(p).filter(o => toDecimal(o)).length} of ${parlayParts(p).length} ${p.sgps ? 'parts' : 'legs'} priced`,        payout: !priced ? 'Odds calculate once every leg has a line' : (status == 'CASHED' ? '$10 paid $' : status == 'BUSTED' ? '$10 would have paid $' : '$10 pays $') + (10 * dec).toFixed(2),
        angle: angle.join(' '), hasAngle: angle.length > 0,
        // "On it" row: crests of everyone on the ticket, each tagged. The owner on it means they
        // placed it; anyone else is tailing, and tailing your own opponent's parlay is a hedge
        // (win the matchup or cash the ticket).
        withList: onIt.map(m => { const tag = owners.includes(m) ? 'PLACED' : m == vs ? 'HEDGE' : 'TAILING'; return { m, init: INIT[m] ?? m.slice(0, 2).toUpperCase(), color: ownerCol(m), tag, hasTag: !!tag }; }),
        hasWith: onIt.length > 0, unbet: status == 'OPEN' && !onIt.length && !(me && owners.includes(me)), withLabel: status == 'CASHED' ? 'Cashed with' : status == 'BUSTED' ? 'Busted with' : 'On it',
        // Open until the ticket cashes or busts: someone who bet it can still say so after kickoff
        // (that tap shows as late in Taps).
        canTail: status == 'OPEN' && !(me && fixed.includes(me)) && !iPassed,
        // "First game Sun 12 PM": the ticket's first kickoff, after which taps show as late.
        ...(k => ({ hasLock: !lockedNow && status == 'OPEN' && k < Infinity, lockLabel: k < Infinity ? 'First game ' + new Date(k).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }).replace(',', '').replace(':00 ', ' ') + ' · taps after that show as late' : '' }))(Math.min(Infinity, ...p.legs.map(l => kickoff(wk, l.game)?.getTime()).filter(Boolean))),
        // Nobody on it: "Nobody's on it yet" beside the button, or "Locked" once it can't be joined.
        nobodyYet: !onIt.length && !passes.length && !lockedNow && !(me && makers.includes(me)), lockedPaper: status == 'OPEN' && !onIt.length && lockedNow, lockedLabel: 'Started · nobody’s marked it', locked: lockedNow,
        showTails: onIt.length > 0 || !lockedNow || passes.length > 0 || (!!me && makers.includes(me)) || (status == 'OPEN' && lockedNow),
        // "Didn't bet": shown to the ticket's owner or requester once the phone knows who you are.
        canPass: !!me && makers.includes(me) && !iPassed && status == 'OPEN',
        passLabel: S.tailBusy == anchor ? '…' : 'Didn’t bet',
        tapPass: () => this.toggleTail(wk, anchor, null, true),
        // "<name> didn't bet this one · Undo", one per person who passed. Undo shows only to that
        // person and the ticket's owner or requester.
        hasPassed: passes.length > 0, passedList: passes.map(m => ({ line: m + ' didn’t bet this one.', canUndo: !!me && (me == m || makers.includes(me)) && status == 'OPEN', undo: () => this.toggleTail(wk, anchor, m, true, true) })),
        // Who tapped what and when, newest first (the last five): "Tony is on it · Fri 8:14 PM".
        history: (S.tlog?.[wk]?.[anchor] || []).slice(-5).reverse().map(e => ({ t: tapLine(e, owners) })),
        hasHistory: (S.tlog?.[wk]?.[anchor] || []).length > 0,
        tailLabel: S.tailBusy == anchor ? '…' : iTapped ? (owners.includes(me) ? 'Placed ✓' : 'You’re on it ✓') : me && owners.includes(me) ? 'I placed it' : lockedNow ? 'I bet it' : 'I’m on it',
        tailPressed: String(iTapped), tailBg: iTapped ? 'var(--accent)' : 'transparent', tailFg: iTapped ? 'var(--onAccent)' : 'var(--ink)', tailBorder: iTapped ? 'var(--accent)' : 'var(--line)',
        tapTail: () => this.toggleTail(wk, anchor, null, false),
        // Once you're on it, the tag on your crest says so; a small "Take back" undoes a stray tap.
        showTailBtn: !iTapped, iTapped, takeBackLabel: S.tailBusy == anchor ? '…' : 'Take back',
        booth: p.booth || '', hasBooth: boothOn && !!p.booth,
        share: e => this.share(shot, e), shareLabel: S.sharing == shot ? '…' : 'Image',
        // /p/<anchor> serves a preview of this parlay to chat apps, then forwards to /#<anchor>.
        anchor, shareLink: e => this.shareLink(location.origin + '/p/' + anchor, p.title, e),
        menu: this.shareMenu(p.title ?? p.owner + '’s parlay', e => this.shareLink(location.origin + '/p/' + anchor, p.title, e), e => this.share(shot, e)),
        // Parlays start collapsed to the header and payout; a deep link opens its card.
        expanded: String(!!S.prOpen?.[anchor]), bodyDisplay: S.prOpen?.[anchor] ? 'block' : 'none',
        legCount: legs.length + (legs.length == 1 ? ' leg' : ' legs'), toggleLabel: S.prOpen?.[anchor] ? 'Hide legs ▴' : 'Show legs ▾',
        toggle: () => this.setState({ prOpen: { ...S.prOpen, [anchor]: !S.prOpen?.[anchor] } }),
        shotLabel: `${p.owner}’s parlay · Week ${wk}`,
        rank: status == 'CASHED' ? 2 : status == 'OPEN' ? 1 : 0, chance: chance ?? -1,
        // Sort keys: yours (you own it or you're on it), first kickoff, legs hit and missed.
        mineSort: !!me && (owners.includes(me) || onIt.includes(me)) ? 0 : 1,
        firstKick: Math.min(Infinity, ...p.legs.map(l => kickoff(wk, l.game)?.getTime()).filter(Boolean)),
        hitN: p.legs.filter(l => l.status == 'hit').length, missN: p.legs.filter(l => l.status == 'miss').length
      };
    });
    // Cashed and open tickets someone's on (by chance to hit) first, then two collapsible
    // sections: open tickets nobody's on (your own team's stay up top), then busted ones.
    // Each section's toggle sits above its first card. Inside each group:
    //   on it: yours first, then cashed, then open by chance to hit;
    //   Nobody's on these: joinable by soonest first kickoff (about to lock), then locked ones;
    //   Busted: closest calls first (most legs hit, then fewest missed).
    const group = x => x.status == 'BUSTED' ? 2 : x.unbet ? 1 : 0;
    const within = [
      (a, b) => a.mineSort - b.mineSort || b.rank - a.rank || b.chance - a.chance,
      (a, b) => a.locked - b.locked || (a.locked ? b.chance - a.chance : a.firstKick - b.firstKick || b.chance - a.chance),
      (a, b) => b.hitN - a.hitN || a.missN - b.missN];
    parlays.sort((a, b) => group(a) - group(b) || within[group(a)](a, b));
    const sections = [
      { g: 1, open: S.unbetOpen !== false, key: 'unbetOpen', label: n => `Nobody’s on these · ${n}` },
      { g: 2, open: S.bustedOpen !== false, key: 'bustedOpen', label: n => `Busted · ${n}` }];
    // Display order inside the parlays column (CSS order): tickets someone's on (1), the ledger (2),
    // Nobody's on these (3), Busted (4).
    parlays.forEach(x => { x.firstGroup = false; x.wrapDisplay = 'block'; x.order = [1, 3, 4][group(x)]; });
    for (const sec of sections) {
      const list = parlays.filter(x => group(x) == sec.g);
      list.forEach(x => {
        x.firstGroup = x == list[0];
        x.wrapDisplay = sec.open ? 'block' : 'none';
        x.groupLabel = sec.label(list.length);
        x.groupToggleLabel = sec.open ? 'Hide ▴' : 'Show ▾';
        x.groupExpanded = String(sec.open);
        x.toggleGroup = () => this.setState({ [sec.key]: !sec.open });
      });
    }
    // Season ledger: real bets only, a flat $10 each. Everyone who placed or tailed a ticket
    // (placedBy, tailers, "I'm on it" taps) is one bet; tickets nobody is on count as paper.
    const allParlays = Object.entries(D.parlays || {}).flatMap(([w, ps]) => ps.map(p => [w, p]));
    const money = n => (n < 0 ? '−' : n > 0 ? '+' : '') + '$' + Math.abs(n).toFixed(2), moneyCol = n => n > 0 ? 'var(--pos)' : n < 0 ? 'var(--neg)' : 'var(--muted)';
    const ledger = { w: 0, l: 0, open: 0, net: 0, unpriced: 0 }, paper = { w: 0, l: 0, open: 0, tix: [] }, byOwner = {};
    // Each row opens to its tickets (Matt, Nov 15, 2026): week, title, result, linked to the card.
    const tix = (w, p, k, amt) => ({ wk: 'W' + w, title: p.title ?? (p.owners || [p.owner]).join(' & ') + '’s parlay', href: '#' + ticketSlug(w, p),
      res: k == 'w' ? 'Cashed' + (amt ? ' ' + money(amt) : '') : k == 'l' ? 'Busted' : 'Open', resColor: k == 'w' ? 'var(--pos)' : k == 'l' ? 'var(--neg)' : 'var(--muted)' });
    allParlays.forEach(([w, p]) => {
      const s = parlayState(p), k = s.status == 'CASHED' ? 'w' : s.status == 'BUSTED' ? 'l' : 'open';
      const slug = ticketSlug(w, p), passed = S.passes?.[w]?.[slug] || [];
      const bettors = [...new Set([...(p.placedBy || []), ...(p.tailers || []), ...(S.tails?.[w]?.[slug] || [])])].filter(m => !passed.includes(m));
      if (!bettors.length) { paper.tix.push(tix(w, p, k, 0)); return paper[k]++; }
      bettors.forEach(m => {
        const o = byOwner[m] ??= { m, w: 0, l: 0, open: 0, net: 0, tix: [] };
        ledger[k]++; o[k]++;
        const won = k == 'w' ? (s.priced ? 10 * (s.dec - 1) : 0) : k == 'l' ? -10 : 0;
        o.tix.push(tix(w, p, k, won));
        ledger.net += won; o.net += won;
        if (k == 'w' && !s.priced) ledger.unpriced++;
      });
    });
    const bets = ledger.w + ledger.l + ledger.open;
    // Until every week's taps are in, season.js alone undercounts, so the numbers wait.
    const tailsReady = Object.keys(D.parlays || {}).every(w => S.tailsDone?.[w]);
    const ledgerTiles = tailsReady ? [
      { label: 'RECORD', value: `${ledger.w}–${ledger.l}`, color: 'var(--ink)' },
      { label: 'NET', value: money(ledger.net), color: moneyCol(ledger.net) },
      { label: 'OPEN', value: String(ledger.open), color: 'var(--ink)' }]
      : ['RECORD', 'NET', 'OPEN'].map(label => ({ label, value: '—', color: 'var(--muted)' }));
    // Latest taps: the week's last six taps across every ticket, newest first, late ones marked.
    const tapTickets = Object.fromEntries((D.parlays?.[wk] || []).map(p => [ticketSlug(wk, p), p]));
    const latestTaps = Object.entries(S.tlog?.[wk] || {}).flatMap(([slug, es]) => tapTickets[slug] ? es.map(e => ({ e, p: tapTickets[slug], slug })) : [])
      .sort((x, y) => String(y.e.at).localeCompare(String(x.e.at))).slice(0, 6)
      .map(({ e, p, slug }) => ({ t: tapLine(e, p.owners || [p.owner]), ticket: p.title ?? p.owner + '’s parlay', href: '#' + slug, color: e.late ? 'var(--accentInk)' : 'var(--muted)' }));
    const ledgerSub = !tailsReady ? 'Loading who’s on each ticket…' : `${bets} ${bets == 1 ? 'bet' : 'bets'} · $10 each · counts tickets someone placed or tapped I’m on it; Paper is the rest` + (ledger.unpriced ? ` · ${ledger.unpriced} cashed without a line` : '');
    // Best net first; each row: crest, record, open count, net.
    const ledgerOwners = Object.values(byOwner).sort((a, b) => b.net - a.net || b.w - a.w || a.l - b.l).map(o => ({
      m: o.m, init: INIT[o.m] ?? o.m.slice(0, 2).toUpperCase(), color: ownerCol(o.m), rec: `${o.w}–${o.l}`,
      open: o.open ? o.open + ' open' : '', net: money(o.net), netColor: moneyCol(o.net),
      tix: [...o.tix].reverse(), isOpen: S.ledgerOpen == o.m, exp: String(S.ledgerOpen == o.m), toggle: () => this.setState({ ledgerOpen: S.ledgerOpen == o.m ? null : o.m }) }));
    const paperTix = [...paper.tix].reverse(), paperOpen = S.ledgerOpen == '~paper', togglePaper = () => this.setState({ ledgerOpen: paperOpen ? null : '~paper' });
    const hasPaper = tailsReady && paper.w + paper.l + paper.open > 0;
    const paperLine = `${paper.w}–${paper.l}` + (paper.open ? ` · ${paper.open} open` : '');
    const weekStatus = wk == LW ? `Week ${wk} · ${LIVE.status}` : NEXT && wk == NEXT.week ? `Week ${wk} · ${NEXT.dates}` : `Week ${wk} · Final`;

    // Season
    const P = D.playoffTeams;
    // Power rankings, with movement since the week before.
    const prevRank = NF > 1 ? Object.fromEntries(power(NF - 1).map((r, i) => [r.m, i + 1])) : {};
    // The group chat's own power rankings for the same week (chatRanks: { by, order }), when someone has
    // posted them. Rankings set on the site (/api/pundits: an order, and ranksBy says whose; none means Tristan's).
    const TR = { ...(D.chatRanks || {}), ...Object.fromEntries(Object.entries(S.pundits?.ranks || {}).map(([w, o]) => [w, { by: S.pundits.ranksBy?.[w] || 'Tristan', order: o }])) };
    const triBy = TR[NF]?.by || '', triMine = triBy && triBy == S.reqMgr ? TR[NF].order : null;
    const triRank = TR[NF] ? Object.fromEntries(TR[NF].order.map((m, i) => [m, i + 1])) : null;
    const triHead = triBy.toUpperCase();
    // Tristan or Colin, picked in Pick team: reorder the ten and save, until next week's first kickoff. One of
    // them a week: once one has posted that week's rankings, the other's editor stays hidden.
    const triCan = NF > 0 && PUNDIT_OF.ranks.includes(S.reqMgr) && (!triBy || triBy == S.reqMgr) && punditOpen(D, 'ranks', NF);
    const triOrder = S.triEdit;
    // Prep for Tristan's write-ups: the site's rank, record, luck and the week's score with its rank.
    const siteRank = NF ? Object.fromEntries(power(NF).map((r, i) => [r.m, i + 1])) : {};
    const weekRank = m => 1 + MGR.filter(x => SC[x][NF - 1] > SC[m][NF - 1]).length;
    const ordinal = n => n + (n % 10 == 1 && n != 11 ? 'st' : n % 10 == 2 && n != 12 ? 'nd' : n % 10 == 3 && n != 13 ? 'rd' : 'th');
    const triFacts = !triCan ? {} : Object.fromEntries(MGR.map(m => { const s = ST.find(x => x.m == m) || {}; return [m, `site #${siteRank[m]} · ${s.w}-${s.l} · Wk ${NF} ${f2(SC[m][NF - 1])} (${ordinal(weekRank(m))}) · luck ${sgn(s.luck)}`]; }));
    const triMove = (i, d) => { const o = [...triOrder], j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; this.setState({ triEdit: o }); };
    const triEditor = !triCan ? { show: false } : {
      show: true, open: !!triOrder, label: triMine ? `Edit your Week ${NF} rankings` : `Post your Week ${NF} rankings`,
      start: () => this.setState({ triEdit: triMine ? [...triMine] : power(NF).map(r => r.m) }),
      cancel: () => this.setState({ triEdit: null }),
      save: () => this.savePundit({ manager: S.reqMgr, week: NF, order: triOrder }, 'Rankings saved. They show beside the site’s now.'),
      saveLabel: S.punditBusy ? 'Saving…' : 'Save rankings',
      lock: (k => k ? `Open until kickoff, ${new Date(k).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }).replace(',', '')}` : '')(weekFirstKick(D, NF + 1)),
      rows: (triOrder || []).map((m, i) => ({ rank: i + 1, m, init: INIT[m], color: col(m), facts: triFacts[m], up: () => triMove(i, -1), down: () => triMove(i, 1), upOp: i == 0 ? '.3' : '1', downOp: i == triOrder.length - 1 ? '.3' : '1' })),
      copy: () => this.copyText([`Week ${NF} power rankings`, '', ...(triOrder || []).map((m, i) => `${i + 1}. ${m} (${(ST.find(x => x.m == m) || {}).w}-${(ST.find(x => x.m == m) || {}).l}) - `)].join('\n'), 'Rankings starter copied, in your order. Paste it in the chat and write over it.')
    };
    const powerCols = triRank ? '30px 44px minmax(0,1fr) 54px 48px' : '30px 44px minmax(0,1fr) 48px';
    const powerRows = NF ? power(NF).map((r, i) => {
      const mv = prevRank[r.m] ? prevRank[r.m] - (i + 1) : 0;
      const tr = triRank?.[r.m], td = tr ? (i + 1) - tr : 0;
      // One-liner per team for the latest rankings (data/season.js -> powerNotes[week]), from the Booth skill.
      const note = boothOn ? D.powerNotes?.[NF]?.[r.m] || '' : '';
      return { rank: i + 1, m: r.m, init: INIT[r.m], color: col(r.m), score: f1(r.score), wl: r.wl, ...(l => ({ luck: sgn(l), luckColor: l > 0 ? 'var(--pos)' : l < 0 ? 'var(--neg)' : 'var(--muted)' }))(ST.find(s => s.m == r.m).luck), note, hasNote: !!note,
        move: mv > 0 ? '▲' + mv : mv < 0 ? '▼' + -mv : '–', moveColor: mv > 0 ? 'var(--pos)' : mv < 0 ? 'var(--neg)' : 'var(--muted)',
        tri: tr || '–', triGap: !tr || !td ? '' : td > 0 ? '▲' + td : '▼' + -td, triColor: td > 0 ? 'var(--pos)' : td < 0 ? 'var(--neg)' : 'var(--muted)',
        open: () => { this.setState({ tab: 'Teams', team: r.m }); window.scrollTo(0, 0); } };
    }) : [];
    // Tapping a standings row opens what's behind its columns (Matt, Nov 17, 2026; the power rankings already
    // link to the team page): the results week by week, points for and against with their ranks, how much of
    // the best possible lineup was scored, where the luck number comes from, and the next game.
    const stNum = n => n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const stRank = (m, val, low) => ord([...ST].sort((x, y) => low ? val(x) - val(y) : val(y) - val(x)).findIndex(x => x.m == m) + 1);
    const stWhy = r => {
      const m = r.m, res = [];
      for (let w = 1; w <= NF; w++) { const p = (PAIRS[w] || []).find(x => x.includes(m)); if (!p) continue;
        const o = p[0] == m ? p[1] : p[0], a = SC[m][w - 1], b = SC[o][w - 1]; res.push({ w, o, a, b, r: a > b ? 'W' : a < b ? 'L' : 'T' }); }
      const last = res[res.length - 1]; let k = 0; for (let i = res.length - 1; i >= 0 && res[i].r == last.r; i--) k++;
      const nextW = NF < RW ? NF + 1 : null, np = nextW && (PAIRS[nextW] || []).find(x => x.includes(m)), no = np && (np[0] == m ? np[1] : np[0]), nr = no && ST.find(x => x.m == no);
      return [
        res.length && { k: 'Results', t: res.map(x => x.r).join(' ') + ` · ${last.r == 'W' ? 'won' : last.r == 'L' ? 'lost' : 'tied'} ${k == 1 ? 'the last one' : k + ' straight'}` },
        last && { k: 'Week ' + last.w, t: `${last.r == 'W' ? 'Beat' : last.r == 'L' ? 'Lost to' : 'Tied'} ${last.o} ${f2(last.a)}–${f2(last.b)}` },
        { k: 'Points for', t: `${stNum(r.pf)} · ${f1(r.pf / (NF || 1))} a week · ${stRank(m, x => x.pf)} most` },
        { k: 'Against', t: `${stNum(r.pa)} · ${f1(r.pa / (NF || 1))} a week · ${stRank(m, x => x.pa)} most` },
        r.max > 0 && { k: 'Max PF', t: `Scored ${(100 * r.pf / r.max).toFixed(1)}% of the best lineup it could have set (${stNum(r.max)}) · ${stRank(m, x => x.max > 0 ? x.pf / x.max : 0)} best` },
        r.xw != null && { k: 'Luck', t: `${r.w} wins on ${r.xw.toFixed(2)} expected · ${sgn(r.luck)}` },
        no && { k: 'Week ' + nextW, t: `vs ${no}${nr ? ' (' + nr.w + '–' + nr.l + ')' : ''}` },
      ].filter(Boolean);
    };
    const standings = ST.map((s, i) => ({ rank: i + 1, m: s.m, rowBg: s.m == S.reqMgr ? 'var(--surface2)' : 'transparent', rowEdge: s.m == S.reqMgr ? col(s.m) : 'transparent', you: s.m == S.reqMgr,
      // The row just above the playoff line has no rule of its own; the line is the divider.
      rowLine: i == P - 1 ? 'transparent' : 'var(--line)', init: INIT[s.m], color: col(s.m), pa: f1(s.pa), max: s.max == null ? '—' : f1(s.max), wl: s.w + '–' + s.l, pf: f1(s.pf), luck: sgn(s.luck), luckColor: s.luck > 0 ? 'var(--pos)' : s.luck < 0 ? 'var(--neg)' : 'var(--muted)', cut: i == P - 1, open: () => this.setState({ stOpen: this.state.stOpen == s.m ? null : s.m }),
      isOpen: S.stOpen == s.m, expanded: String(S.stOpen == s.m), why: S.stOpen == s.m ? stWhy(s) : [], teamLabel: s.m + '’s team page', toTeam: () => { this.setState({ tab: 'Teams', team: s.m }); window.scrollTo(0, 0); } }));
    // Playoff picture (Matt, Oct 31, 2026): the bracket if the regular season ended today, seeded by the
    // standings (wins, then points for). Seeds 1 and 2 sit out Week 15 while 3 plays 6 and 4 plays 5, and
    // the semifinals reseed. Seeds 7–10 play from Week 16, 7 v 10 and 8 v 9; the two losers meet in Week
    // 17's Toilet Bowl for 9th, and its loser finishes 10th: the Toilet Bowl King (Yahoo's consolation
    // bracket, read Oct 31, 2026).
    const seedOf = n => { const s = ST[n - 1]; return { n, m: s.m, init: INIT[s.m], color: col(s.m), wl: s.w + '–' + s.l, open: () => { this.setState({ tab: 'Teams', team: s.m }); window.scrollTo(0, 0); } }; };
    // Once Yahoo has playoff games (playoffBracket): each playoff week's games with their round and
    // score (points so far in the live week), the Week 15 byes, and the final places once Week 17 is in.
    const bSide = (m, sc, win) => ({ role: 'button', tab: '0', cls: 'hov', cursor: 'pointer', n: BR?.seeds?.[m] ?? '', m, init: INIT[m], color: col(m), score: sc == null ? '' : f2(sc), weight: win === false ? 500 : 700, fg: win === false ? 'var(--muted)' : 'var(--ink)',
      open: () => { this.setState({ tab: 'Teams', team: m }); window.scrollTo(0, 0); } });
    // The whole bracket (Matt, Dec 20, 2026): every playoff week, Yahoo's games where it has them, else the
    // games the rules set up (the semifinals reseed: the top seed left plays the lowest), with a placeholder
    // where a team isn't known yet. Each game still to finish carries its favorite's odds on its label line:
    // the win odds in the live week, else the title odds' levels (pairOdds).
    const BO = S.tab == 'Season' || S.tab == 'Teams' || (S.tab == 'Gameday' && BR && NF >= RW) ? this.titleOdds() : null;
    const phSide = t => ({ n: '', m: t, init: '?', color: 'var(--line)', score: '', weight: 500, fg: 'var(--muted)', open: () => {}, role: 'presentation', tab: '-1', cls: '', cursor: 'default' });
    // The live week's win odds (winOf) for a game in either order, else the title odds' levels (pairOdds).
    const gameOdds = (w, a, b, live) => live ? winOf(S.rosters)[a + '|' + b] ?? (p => p == null ? null : 1 - p)(winOf(S.rosters)[b + '|' + a]) : BO?.now ? pairOdds(BO.now, a, b) : null;
    const PLAN = bracketPlan(D, BR, gameOdds) || null, poRounds = PLAN?.map(r => ({ w: r.w, title: `Week ${r.w}` + (r.on ? ' · live' : ''), byes: r.byes.map(m => bSide(m, null, null)),
      games: r.games.map(x => { const side = (m, sc) => typeof m == 'string' ? bSide(m, sc, x.winner ? x.winner == m : null) : phSide(m.ph);
        return { raw: { label: x.label, a: typeof x.a == 'string' ? x.a : null, b: typeof x.b == 'string' ? x.b : null, phA: x.a?.ph, phB: x.b?.ph, done: !!x.winner, pa: x.pa },
          label: x.label + (x.pa == null ? '' : ` · ${x.pa >= 0.5 ? x.a : x.b} ${oddsPct(Math.max(x.pa, 1 - x.pa))}`), a: side(x.a, x.sa), b: side(x.b, x.sb) }; }) })) || null;
    const PLACE = { 1: 'Champion', 2: 'Runner-up', 10: 'Toilet Bowl King' };
    const places = BR?.champion ? Object.entries(BR.places).sort((x, y) => x[1] - y[1]).map(([m, n]) => ({ n, m, title: PLACE[n] || ord(n), init: INIT[m], color: col(m) })) : [];
    const pic = ST.length == 10 && P == 6 ? { sub: BR?.champion ? `Champion: ${BR.champion} · Toilet Bowl King: ${BR.king}` : poRounds ? `Weeks ${RW + 1}–${RW + 3} · Yahoo’s games, later rounds by the bracket’s rules` : NF < RW ? `If the season ended today · through Week ${NF}` : 'The regular season is over: these are the seeds.',
      projected: !poRounds, rounds: poRounds || [], hasRounds: !!poRounds, places, hasPlaces: places.length > 0,
      byes: [seedOf(1), seedOf(2)], qf: [[3, 6], [4, 5]].map(([a, b]) => ({ a: seedOf(a), b: seedOf(b) })), cons: [[7, 10], [8, 9]].map(([a, b]) => ({ a: seedOf(a), b: seedOf(b) })) } : null;
    // Playoff odds (playoffOdds in api/_shared.js) with the change since the week before (this.odds).
    // Once the seeds are set the title odds take the table over, so the regular season's odds and scenarios
    // (40,000 more simulated seasons) aren't worked out there.
    const poSet = !!BR && NF >= RW, OD = S.tab == 'Season' && !poSet ? this.odds(true) : null, oddsDone = OD?.now?.weeksLeft == 0;
    // Playoff scenarios (playoffScenarios in api/_shared.js), once per set of final scores.
    const scnKey = S.tab == 'Season' && !poSet ? JSON.stringify(SC) : null;
    if (scnKey && this.scnKey != scnKey) { this.scnKey = scnKey; this.scn = playoffScenarios(D); }
    const SCN = scnKey ? this.scn : null;
    // In a team's panel under the exact sentences, for a team still in the race (Matt, Nov 17, 2026), from the simulations:
    // what this week's game is worth, the odds on each final record, and which other games to root for
    // (the result that helps, by how many points of playoff odds over the other result; 3 or more).
    const simsOf = m => { const o = OD?.now?.teams[m], t = SCN?.teams[m]; if (!o || !t || t.clinched || t.out || o.playoffsSure != null || OD.now.through != SCN.through) return [];
      // Records it lands on at least 1% of the time; a run of sure things at either end reads "8–6 or better >99%".
      const rl = (o.records || []).filter(r => Number.isInteger(r.w) && r.share >= 0.01).map(r => ({ rec: r.w + '–⁠' + r.l, p: oddsPct(r.in) }));
      const top = rl.findIndex(r => r.p != '>99%'), nTop = top < 0 ? rl.length : top, bot = rl.length - 1 - rl.findLastIndex(r => r.p != '<1%');
      const mid = rl.slice(nTop > 1 ? nTop - 1 : 0, bot > 1 ? rl.length - bot + 1 : rl.length);
      if (nTop > 1) mid[0] = { rec: mid[0].rec + ' or better', p: '>99%' };
      if (bot > 1 && mid.length > (nTop > 1 ? 1 : 0)) mid[mid.length - 1] = { rec: mid[mid.length - 1].rec + ' or worse', p: '<1%' };
      const recs = mid.map(r => (r.rec + ' ' + r.p).replace(/ /g, ' '));
      const root = (o.root || []).map(r => ({ w: r.inA >= r.inB ? r.a : r.b, l: r.inA >= r.inB ? r.b : r.a, d: Math.round(Math.abs(r.inA - r.inB) * 100) })).filter(r => r.d >= 3).slice(0, 3);
      return [
        recs.length > 1 && { k: 'Finish', t: recs.join(' · ') },
        root.length && { k: 'Root for', t: root.map(r => `${r.w} over ${r.l} +${r.d}`.replace(/ /g, ' ')).join(' · ') },
      ].filter(Boolean); };
    // Tapping a row opens what's behind its number (Matt, Nov 17, 2026): the team's scenario (the exact
    // sentences, which had their own section until the Season tab got too long), what this week's game is
    // worth, the odds on each final record, who to root for, then points for (the tiebreaker), what the
    // roster projects now and who's left. The picked team's row starts open.
    const poOpen = S.poOpen === undefined ? MY_TEAM : S.poOpen;
    const rankOf = (m, val) => ord([...MGR].sort((x, y) => val(y) - val(x)).indexOf(m) + 1), pfOf = m => ST.find(x => x.m == m)?.pf || 0, wlOf = m => { const r = ST.find(x => x.m == m); return r ? r.w + '–' + r.l : ''; };
    const RPN = D.rosterProj?.[NF + 1], oppIn = (m, w) => { const p = (PAIRS[w] || []).find(p => p.includes(m)); return p ? (p[0] == m ? p[1] : p[0]) : null; };
    const whyOf = (m, o) => {
      const left = []; for (let w = NF + 1; w <= RW; w++) { const x = oppIn(m, w); if (x) left.push(x + ' ' + wlOf(x)); }
      const sw = OD.now.swingWeek, x = sw ? oppIn(m, sw) : null, pair = x && (PAIRS[sw] || []).find(p => p.includes(m)), pa = pair && sw == LW ? winOf(S.rosters)[pair[0] + '|' + pair[1]] : null;
      const win = pa == null ? '' : Math.round((pair[0] == m ? pa : 1 - pa) * 100) + '% to beat ' + x;
      const swing = o.playoffsSure == null && o.ifWin != null && o.ifLose != null ? `playoffs ${oddsPct(o.ifWin)} with a win, ${oddsPct(o.ifLose)} with a loss` : '';
      const scn = SCN && OD.now.through == SCN.through ? SCN.teams[m].lines : [];
      return [
        scn.length && { k: 'Scenario', t: scn.join(' ') },
        (win || swing) && { k: 'Week ' + sw, t: [win, swing].filter(Boolean).join(' · ') },
        ...simsOf(m),
        { k: 'Points for', t: `${f1(pfOf(m))} · ${rankOf(m, pfOf)} · breaks ties on wins` },
        RPN?.[m] > 0 && { k: 'Roster now', t: `Projects ${f1(RPN[m])} a week · ${rankOf(m, y => RPN[y])}` },
        left.length && { k: 'Left to play', t: left.join(', ') },
      ].filter(Boolean);
    };
    const oddsRows = !OD?.now ? [] : MGR.map(m => ({ m, o: OD.now.teams[m], p: OD.prev?.teams[m], s: ST.find(x => x.m == m) }))
      .sort((a, b) => b.o.playoffs - a.o.playoffs || b.o.bye - a.o.bye || a.o.toilet - b.o.toilet || ST.indexOf(a.s) - ST.indexOf(b.s)).map(({ m, o, p, s }) => {
        const ch = p ? Math.round(o.playoffs * 100) - Math.round(p.playoffs * 100) : 0;
        return { m, init: INIT[m], color: col(m), wl: s.w + '–' + s.l, pct: raceText(o, 'playoffs', oddsDone), bar: (o.playoffs * 100).toFixed(1) + '%',
          bye: raceText(o, 'bye', oddsDone), toilet: raceText(o, 'toilet', oddsDone), move: !p ? '' : ch > 0 ? '▲' + ch : ch < 0 ? '▼' + -ch : '–',
          moveColor: ch > 0 ? 'var(--pos)' : ch < 0 ? 'var(--neg)' : 'var(--muted)', open: () => this.setState({ poOpen: poOpen == m ? null : m }),
          isOpen: poOpen == m, expanded: String(poOpen == m), why: poOpen == m ? whyOf(m, o) : [], teamLabel: m + '’s team page', toTeam: () => { this.setState({ tab: 'Teams', team: m }); window.scrollTo(0, 0); } };
      });
    // Title odds (Matt, Dec 20, 2026): once the seeds are set, the table plays out the bracket: the title (bar),
    // the final, and the Toilet Bowl crown. Out, In and – only where the games already settle it.
    // A share of exactly 1 is settled by the games (a team in the final stays In there after losing it).
    const poCell = (o, k) => k == 'king' ? (BR.king == o.m ? 'King' : o.kingOut ? '–' : oddsPct(o.king)) : o[k] == 1 ? 'In' : !o.alive ? 'Out' : oddsPct(o[k]);
    // A team's next game in the bracket, with its chance to win when both sides are known.
    // A team's next game in the bracket ({ w, label, opp, win }: opp a name or a placeholder, win its chance when
    // both sides are known), and the sentence the odds panel shows for it.
    const nextOf = m => { for (const r of poRounds || []) for (const g of r.games) { const x = g.raw; if (x.done || (x.a != m && x.b != m)) continue;
      const o = x.a == m ? x.b : x.a; return { w: r.w, label: x.label, opp: o || (ph => /^(Lowest|Other|Semifinal|Consolation) /.test(ph) ? ph.toLowerCase() : ph)(x.a == m ? x.phB : x.phA), win: x.pa == null ? null : x.a == m ? x.pa : 1 - x.pa }; }
      return null; };
    // Gameday in the playoffs (Matt, Dec 20, 2026: "it's the playoffs, why is the home page so bare"): the
    // round in the headings, the title race beside the Booth, and the bracket still to come under the games.
    const gdWk = S.week ?? LW, gdPO = S.tab == 'Gameday' && !!BR && NF >= RW && gdWk > RW && gdWk == LW && !BR.champion && !!BO?.now;
    const ROUND = { [RW + 1]: 'Quarterfinals', [RW + 2]: 'Semifinals', [RW + 3]: 'Championship week' };
    const gdRace = !gdPO ? null : (() => { const T = Object.fromEntries(MGR.map(m => [m, { ...BO.now.teams[m], m }])), short = m => { const n = nextOf(m); if (!n) return '';
        const bye = gdWk == RW + 1 && BR.seeds[m] <= 2; return bye ? 'Bye this week' : `vs ${n.opp}${n.win == null ? '' : ' · ' + oddsPct(n.win)}`; };
      const alive = MGR.filter(m => T[m].alive).sort((a, b) => T[b].title - T[a].title || BR.seeds[a] - BR.seeds[b]);
      const king = MGR.filter(m => !T[m].kingOut && T[m].king > 0).sort((a, b) => T[b].king - T[a].king);
      return { rows: alive.map(m => ({ m, init: INIT[m], color: col(m), sub: `#${BR.seeds[m]} · ${short(m)}`, pct: poCell(T[m], 'title'), bar: (T[m].title * 100).toFixed(1) + '%', fin: poCell(T[m], 'final'),
          open: () => { this.setState({ tab: 'Teams', team: m }); window.scrollTo(0, 0); } })),
        king: king.map(m => ({ m, init: INIT[m], color: col(m), pct: poCell(T[m], 'king') })), hasKing: king.length > 0 }; })();
    const gdAhead = !gdPO ? [] : (poRounds || []).filter(r => r.w > gdWk);
    // The bracket drawn as a bracket on Gameday (Matt, Dec 20, 2026): quarterfinals (with the byes) into the
    // semifinals into the final, joined by lines, and the Toilet Bowl side's two games into the Toilet Bowl.
    // Cards are a fixed height so the connectors (.brk-c) meet each card's middle. Each team shows its points
    // once its game has them, else its chance to win; phones show only the chance (.brk-w / .brk-n).
    const brTree = (() => { if (!gdPO || !PLAN) return null;
      const R = w => PLAN.find(r => r.w == w), W1 = R(RW + 1), W2 = R(RW + 2), W3 = R(RW + 3); if (!W1 || !W2 || !W3) return null;
      const lst = l => l.length < 3 ? l.join(' or ') : l.slice(0, -1).join(', ') + ' or ' + l.at(-1);
      const PH = { 'Semifinal winner': 'Winner', 'Consolation loser': 'Loser', 'Lowest seed left': 'Lowest seed', 'Other quarterfinal winner': 'QF winner' };
      const phTxt = ph => { const ns = ph.split(/, | or /).map(n => BR.seeds[n]); return ns.every(Boolean) ? lst(ns.sort((a, b) => a - b).map(n => '#' + n)) : PH[ph] || ph; };
      const phShort = ph => { const ns = ph.split(/, | or /).map(n => BR.seeds[n]).sort((a, b) => a - b); return ns.length > 1 && ns.every(Boolean) && ns.at(-1) - ns[0] == ns.length - 1 ? `#${ns[0]}–${ns.at(-1)}` : phTxt(ph); };
      const row = (x, sc, g, isA, live) => { if (typeof x != 'string') return { n: '', m: phTxt(x.ph), mn: phShort(x.ph), init: '?', color: 'var(--line)', fg: 'var(--muted)', weight: 500, wide: '', narrow: '', open: () => {}, role: 'presentation', tab: '-1', cursor: 'default', cls: '' };
        const win = g.winner ? g.winner == x : null, p = g.pa == null ? null : isA ? g.pa : 1 - g.pa, hasSc = sc != null && (!!g.winner || live);
        return { n: BR.seeds[x] ?? '', m: x, mn: x, init: INIT[x], color: col(x), fg: win === false ? 'var(--muted)' : 'var(--ink)', weight: win === false ? 500 : win ? 700 : 600,
          // A game in progress shows each side's PROJ (Matt, Dec 20, 2026: the bracket is about who goes through); phones keep the chance.
          wide: live && !g.winner && LIVE?.scores?.[x] ? f2(LIVE.scores[x][1]) : hasSc ? f2(sc) : p != null ? oddsPct(p) : '', narrow: !g.winner && p != null ? oddsPct(p) : '', role: 'button', tab: '0', cursor: 'pointer', cls: 'hov',
          open: () => { this.setState({ tab: 'Teams', team: x }); window.scrollTo(0, 0); } }; };
      const card = (g, live, pos) => ({ card: true, pos, a: row(g.a, g.sa, g, true, live), b: row(g.b, g.sb, g, false, live) });
      const bye = (m, pos) => ({ card: true, pos, a: row(m, null, {}, true, false), b: { n: '', m: 'Bye', mn: 'Bye', init: '', color: 'transparent', fg: 'var(--muted)', weight: 500, wide: '', narrow: '', open: () => {}, role: 'presentation', tab: '-1', cursor: 'default', cls: '' } });
      const conn = (pos, h) => ({ conn: true, pos: pos + `;margin:${h}px 0` });
      const H = 62, GAP = 8, at = (c, r) => `grid-column:${c};grid-row:${r}`;
      const qf = W1.games.filter(g => g.label == 'Quarterfinal'), sf = W2.games.filter(g => g.label == 'Semifinal'), fin = W3.games.find(g => g.label == 'Championship');
      const cons = W2.games.filter(g => g.label == 'Consolation'), tb = W3.games.find(g => g.label == 'Toilet Bowl');
      // Live: wide screens show PROJ in the cards ("· proj"), phones the chance to win ("· live").
      const head = (t, w, c) => ({ t, w: `Week ${w.w}`, n: w.on ? ' · live' : '', x: w.live ? ' · proj' : '', pos: `grid-column:${c}` });
      let title = null;
      if (qf.length == 2 && sf.length == 2 && fin) {
        // Each semifinal's top seed sat out Week 15; its quarterfinal is the one its opponent came from, or
        // before that's known the one that pairs with it when the favorites win (1 with 4 v 5, 2 with 3 v 6).
        const topOf = g => [g.a, g.b].filter(m => typeof m == 'string' && BR.seeds[m] <= 2)[0];
        const has = (g, m) => g.a == m || g.b == m, used = new Set();
        const src = sf.map(g => { const o = [g.a, g.b].find(m => typeof m == 'string' && BR.seeds[m] > 2), q = o ? qf.find(x => has(x, o)) : null; if (q) used.add(q); return q; });
        sf.forEach((g, i) => { if (!src[i]) { const top = BR.seeds[topOf(g)], q = qf.filter(x => !used.has(x)).sort((x, y) => (top == 1 ? -1 : 1) * (Math.min(BR.seeds[x.a] ?? 99, BR.seeds[x.b] ?? 99) - Math.min(BR.seeds[y.a] ?? 99, BR.seeds[y.b] ?? 99)))[0]; src[i] = q; used.add(q); } });
        const items = [];
        sf.forEach((g, i) => { const t = topOf(g); items.push(t ? bye(t, at(1, 2 * i + 1)) : { card: false, pos: at(1, 2 * i + 1) }, card(src[i], W1.live, at(1, 2 * i + 2)),
          conn(at(2, `${2 * i + 1}/${2 * i + 3}`), H / 2), card(g, W2.live, at(3, `${2 * i + 1}/${2 * i + 3}`) + ';align-self:center')); });
        items.push(conn(at(4, '1/5'), H + GAP / 2), card(fin, W3.live, at(5, '1/5') + ';align-self:center'));
        title = { heads: [head('Quarterfinals', W1, 1), head('Semifinals', W2, 3), head('Final', W3, 5)], items, cols: 'minmax(0,1fr) 14px minmax(0,1fr) 14px minmax(0,1fr)' };
      }
      const toilet = cons.length == 2 && tb ? { heads: [head('Consolation', W2, 1), head('Toilet Bowl', W3, 3)],
        items: [card(cons[0], W2.live, at(1, 1)), card(cons[1], W2.live, at(1, 2)), conn(at(2, '1/3'), H / 2), card(tb, W3.live, at(3, '1/3') + ';align-self:center')], cols: 'minmax(0,1fr) 14px minmax(0,1fr)' } : null;
      return title || toilet ? { title, toilet, hasTitle: !!title, hasToilet: !!toilet } : null; })();
    // The teams with no game this week (Matt, Dec 20, 2026: "show the teams on bye as well, to see who would
    // have moved on"): Yahoo still scores their lineups (byeScores). Rows like a matchup's, title side first,
    // and one line saying which of this week's title games each bye's score would have won.
    const byeCard = (() => { const B = S.tab == 'Gameday' && gdWk > RW ? D.playoffs?.byes?.[gdWk] : null; if (!B || !BR?.seeds) return null;
      const live = gdWk == LW && !!LIVE?.scores, val = m => B[m][1] ?? B[m][0];
      const ms = Object.keys(B).filter(m => MGR.includes(m)).sort((a, b) => (BR.seeds[a] || 99) - (BR.seeds[b] || 99)); if (!ms.length) return null;
      const kinds = D.playoffs?.weeks?.[gdWk]?.kinds || [], games = (D.schedule[gdWk] || []).filter((g, i) => kinds[i] == 'playoffs');
      const playing = games.flat(), their = m => live ? (LIVE.scores[m] || [0, 0])[1] : D.playoffs?.scores?.[gdWk]?.[m] ?? null;
      const and = l => l.length < 3 ? l.join(' and ') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1);
      const lines = gdWk == RW + 1 ? ms.filter(m => BR.seeds[m] <= 2 && playing.length).map(m => { const beat = playing.filter(o => their(o) != null && val(m) > their(o));
        return beat.length == playing.length ? `${m} would beat all ${playing.length}` : beat.length ? `${m} would beat ${and(beat)}` : `${m} would lose to all ${playing.length}`; }) : [];
      const note = lines.length ? (live ? 'On pace, ' : 'On these scores, ') + lines.join('; ') + '.' : '';
      return { colNow: live ? 'Now' : '', colScore: live && ms.some(m => B[m][1] != null) ? 'Proj' : live ? 'Now' : 'Final', note, hasNote: !!note,
        rows: ms.map(m => ({ m, init: INIT[m], color: col(m), info: `Seed ${BR.seeds[m]} · ${rec(m, NF)}`, now: live && B[m][1] != null ? f2(B[m][0]) : '', score: f2(val(m)),
          open: () => { this.setState({ tab: 'Teams', team: m }); window.scrollTo(0, 0); } })) }; })();
    const pathOf = m => { const n = nextOf(m); return n ? `Week ${n.w} ${n.label.toLowerCase()} vs ${n.opp}${n.win == null ? '' : ` · ${oddsPct(n.win)} to win`}` : ''; };
    const titleRows = !BO?.now ? null : MGR.map(m => ({ m, o: { ...BO.now.teams[m], m }, p: BO.prev?.teams[m], s: ST.find(x => x.m == m) }))
      .sort((a, b) => b.o.title - a.o.title || b.o.final - a.o.final || a.o.king - b.o.king || BR.seeds[a.m] - BR.seeds[b.m]).map(({ m, o, p, s }) => {
        // ± is the title odds' change alone, so it means one thing in every row (Toilet Bowl side rows go blank).
        const ch = p && o.alive ? Math.round(o.title * 100) - Math.round(p.title * 100) : null;
        const lost = Object.entries(BR.weeks).flatMap(([w, gs]) => gs.filter(g => g.winner && (g.a == m || g.b == m) && g.winner != m).map(g => `Lost to ${g.winner} in the Week ${w} ${g.label.toLowerCase()}, ${f2(g.winner == g.a ? g.sa : g.sb)}–${f2(g.winner == g.a ? g.sb : g.sa)}.`));
        const why = [
          pathOf(m) && { k: 'Next', t: pathOf(m) },
          o.alive ? { k: 'Odds', t: `Semifinal ${poCell(o, 'semis')} · final ${poCell(o, 'final')} · title ${poCell(o, 'title')}` } : !o.kingOut ? { k: 'Odds', t: `Toilet Bowl King ${poCell(o, 'king')}` } : null,
          lost.length && { k: 'Result', t: lost.join(' ') },
        ].filter(Boolean);
        return { m, init: INIT[m], color: col(m), wl: `#${BR.seeds[m]} · ${s.w}–${s.l}`, pct: poCell(o, 'title'), bar: (o.title * 100).toFixed(1) + '%', bye: poCell(o, 'final'), toilet: poCell(o, 'king'),
          move: ch == null ? '' : ch > 0 ? '▲' + ch : ch < 0 ? '▼' + -ch : '–', moveColor: ch > 0 ? 'var(--pos)' : ch < 0 ? 'var(--neg)' : 'var(--muted)', open: () => this.setState({ poOpen: poOpen == m ? null : m }),
          isOpen: poOpen == m, expanded: String(poOpen == m), why: poOpen == m ? why : [], teamLabel: m + '’s team page', toTeam: () => { this.setState({ tab: 'Teams', team: m }); window.scrollTo(0, 0); } };
      });
    const oddsSub = titleRows ? `${BO.now.sims.toLocaleString('en-US')} runs of the bracket${BO.now.live ? ` · Week ${LW} from ${LIVE_STARTED ? 'live scores and what’s left to play' : 'Yahoo’s and ESPN’s projections'}` : ''}${BO.prev ? ' · ± this week so far' : ''}` : !OD ? '' : !OD.now ? 'Odds start once the rest of the regular season is on the schedule.'
      : oddsDone ? 'The regular season is over.'
      : `${OD.now.sims.toLocaleString('en-US')} simulated seasons · ${OD.now.live ? `Week ${LW} from ${LIVE_STARTED ? 'live scores and what’s left to play' : 'Yahoo’s and ESPN’s projections'} · ` : ''}${!OD.prev ? '' : OD.prev.thisWeek ? '± this week so far' : '± since last week'}`;
    // Season awards (seasonAwards in api/_shared.js), once the box scores have loaded.
    const seasonAw = (S.tab == 'Awards' || S.tab == 'Teams') && S.box ? seasonAwards(D, S.box, { tx: S.tx }) : null;
    // Award cards (Matt, Nov 15, 2026): the number with its unit, the sentence, and the runner-up underneath,
    // since the race moves every week. Groups come in threes, so the grid has no orphan cards.
    // Each section shares on its own (Matt, Nov 16, 2026): an image of just that section, or the awards link.
    const awSlug = g => 'aw-' + g.toLowerCase().replace(/[^a-z]+/g, '-'), awMenu = (g, shot) => this.shareMenu('Season awards · ' + g,
      e => this.shareLink(location.origin + '/s/awards-' + shot.slice(3), '9FEAMG · Season awards · ' + g, e), e => this.share(shot, e));
    const awCard = a => ({ ...a, init: INIT[a.m], color: col(a.m), hasNext: !!a.next,
      nextM: a.next?.m || '', nextInit: INIT[a.next?.m] || '', nextColor: a.next ? col(a.next.m) : 'transparent',
      nextText: a.next ? a.next.value + (a.next.w ? ' · Week ' + a.next.w : '') : '' });
    const awardGroups = !seasonAw ? [] : [...new Set(seasonAw.awards.map(a => a.group))].map(group => ({ group, shot: awSlug(group), menu: awMenu(group, awSlug(group)),
      awards: seasonAw.awards.filter(a => a.group == group).map(awCard) }));
    // League history (Matt, Dec 19, 2026): History's All-time view, from data/history.json and this season.
    // The book is worked out once per history file and box-score set (it reads every game since 2020).
    const histOn = S.tab == 'Awards' && S.histView == 'All-time';
    // Former managers (Sam, Vince, Joseph) are hidden from the records and standings until shown (Matt, Dec 19, 2026).
    if (histOn && S.hist && (this.hbFor?.[0] !== S.hist || this.hbFor?.[1] !== S.box || this.hbFor?.[2] !== !!S.histFormer)) { this.hb = historyBook(S.hist, D, S.box, { all: !!S.histFormer }); this.hbFor = [S.hist, S.box, !!S.histFormer]; }
    const HB = histOn && S.hist ? this.hb : null;
    // Former managers (Joseph, Vince, Sam) get a grey crest with their first two letters.
    const hCol = m => HUE[m] == null ? 'var(--muted)' : col(m), hIni = m => INIT[m] || String(m).replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();
    const histModes = ['Awards', 'All-time'].map(l => { const on = (S.histView || 'Awards') == l; return { label: l, on: String(on), bg: on ? 'var(--surface2)' : 'transparent', fg: on ? 'var(--ink)' : 'var(--muted)', pick: () => this.setState({ histView: l }) }; });
    // All-time sections (Matt, Dec 19, 2026): Overview, Years (one season at a time), then the record groups.
    const HSECS = ['Overview', 'Years', ...Object.values(HIST_TABS).map(t => t[0])], hSec = HSECS.includes(S.histSec) ? S.histSec : 'Overview';
    const hChip = (on, pick, label) => ({ label, on: String(on), cls: on ? "hi-chip on" : "hi-chip", pick });
    const histSecs = HSECS.filter(l => l != 'Years').map(l => hChip(l == hSec || (l == 'Overview' && hSec == 'Years'), () => { this.setState({ histSec: l, histFocus: null }); window.scrollTo(0, 0); }, l));
    const histChamps = !HB ? [] : HB.champions.map(c => c.done
      ? { y: c.y, name: c.champ, init: hIni(c.champ), color: hCol(c.champ), line: `${c.score} over ${c.runner}`, open: () => this.setState({ histSec: 'Years', histYear: c.y }) }
      : { y: c.y, name: 'Under way', init: c.top ? hIni(c.top) : '', color: c.top ? hCol(c.top) : 'var(--line)', line: c.top ? `${c.top} is the 1 seed` : 'Regular season', open: () => this.setState({ histSec: 'Years', histYear: c.y }) });
    const histStand = !HB ? [] : HB.standings.map((r, i) => ({ rank: i + 1, m: r.m, init: hIni(r.m), color: hCol(r.m), rec: r.record, titles: r.titles || '–', po: r.poRecord,
      sub: `${r.span} · ${r.pct.toFixed(3).replace(/^0/, '')}` }));
    // A record card shows the leader, then the next four; "Full leaderboard" opens the top 15.
    const recKey = (g, a) => a.id;
    const tabGroups = Object.values(HIST_TABS).find(t => t[0] == hSec)?.[1] || [];
    const histGroups = !HB ? [] : tabGroups.map(n => HB.groups.find(g => g.group == n)).filter(Boolean).map(g => ({ group: g.group, id: histGroupId(g.group), records: g.records.map(a => {
      const open = (S.histOpen || []).includes(recKey(g.group, a));
      const t = a.title + ' · League history';
      return { id: 'hr-' + a.id, cls: S.histFocus == a.id && S.histFlash ? 'aw-card hi-focus' : 'aw-card', title: a.title, unit: a.unit,
        menu: this.shareMenu(a.title, e => this.shareLink(location.origin + '/s/history-' + a.id, '9FEAMG · ' + t, e), e => this.histImg('history-' + a.id, e)), who: a.who, value: a.value, line: a.line, init: hIni(a.m), color: hCol(a.m),
        list: a.rows.slice(1, open ? 15 : 5).map(r => ({ ...r, init: hIni(r.m), color: hCol(r.m), rank: String(r.rank).padStart(2, '0') })),
        more: a.rows.length > 5, moreLabel: open ? 'Show fewer' : `Full leaderboard (${a.rows.length})`,
        toggle: () => this.setState({ histOpen: open ? (S.histOpen || []).filter(k => k != recKey(g.group, a)) : [...(S.histOpen || []), recKey(g.group, a)] }) };
    }) }));
    // Years: one season's banner, final standings and playoff games.
    const yrsAll = HB ? HB.seasons.map(s => s.y) : [], hYr = yrsAll.includes(S.histYear) ? S.histYear : yrsAll.find(y => HB.seasons.find(s => s.y == y).done) ?? yrsAll[0];
    const histYearChips = yrsAll.map(y => hChip(y == hYr, () => this.setState({ histYear: y }), String(y)));
    const YS = HB?.seasons.find(s => s.y == hYr), f2h = x => x.toFixed(2);
    const histYear = !YS ? null : {
      y: YS.y, done: YS.done, head: YS.done ? YS.champ : 'Under way', init: YS.done ? hIni(YS.champ) : YS.top ? hIni(YS.top) : '', color: YS.done ? hCol(YS.champ) : YS.top ? hCol(YS.top) : 'var(--line)',
      label: YS.done ? 'Champion' : YS.regFinal ? 'Playoffs under way' : 'Regular season under way',
      line: YS.done ? `Beat ${YS.runner} ${YS.score} in the final.` : YS.regFinal ? `${YS.top} is the 1 seed.` : `${YS.n} teams.`,
      facts: [
        YS.done && YS.slot && { k: 'Draft slot', v: `${ord(YS.slot)} pick` },
        YS.done && YS.mvp && { k: 'Top player', v: `${YS.mvp.name}, ${f2h(YS.mvp.pts)}` },
        YS.regFinal && YS.top && { k: '1 seed', v: YS.top },
        YS.pointsLeader && { k: 'Most points', v: `${YS.pointsLeader.m}, ${f2h(YS.pointsLeader.pf)}` },
        YS.done && YS.last && { k: 'Last place', v: YS.last }
      ].filter(Boolean),
      teams: YS.teams.map(t => ({ ...t, init: hIni(t.m), color: hCol(t.m), place: YS.done ? String(t.place) : String(t.rank), seed: t.seed ? '#' + t.seed : '', pf: f2h(t.pf) })),
      standLabel: YS.done ? 'Final standings' : 'Standings',
      playoffs: YS.playoffs.map(g => ({ label: `${g.label} · Week ${g.w}`, win: g.win, lose: g.lose, score: `${f2h(g.ws)}–${f2h(g.ls)}`, init: hIni(g.win), color: hCol(g.win), muted: g.k == 'c' })),
      hasPlayoffs: YS.playoffs.length > 0 };
    // The page's share image (Matt, Nov 16, 2026): like the link preview, the trophy case and the six headline awards.
    const awardHeadlineCards = !seasonAw ? [] : awardHeadline(seasonAw.awards).map(awCard);
    // Trophy case: every team's awards in one place, most good ones first, then most awards, then standings.
    const TONE = { good: 'aw-good', rough: 'aw-rough', neutral: 'aw-neutral' };
    const trophyCase = !seasonAw ? [] : STAND.map(m => { const mine = seasonAw.awards.filter(a => a.m == m);
      return { m, init: INIT[m], color: col(m), good: mine.filter(a => a.tone == 'good').length, n: mine.length,
        count: mine.length ? awardCount(mine) : 'No awards yet', none: !mine.length,
        short: mine.length ? awardCount(mine, true) : 'none yet', countColor: mine.some(a => a.tone == 'good') ? 'var(--accentInk)' : 'var(--muted)',
        pills: mine.map(a => ({ t: a.title, cls: TONE[a.tone] || 'aw-neutral' })) }; })
      .sort((a, b) => b.good - a.good || b.n - a.n || STAND.indexOf(a.m) - STAND.indexOf(b.m));
    const allS = Object.values(SC).flat(), lo = Math.min(...allS), hi = Math.max(...allS);
    // Weekly scores: one column per regular-season week. Played weeks are shaded (darker = higher),
    // the live week shows current points, and future weeks are faint empty cells on desktop.
    // Phones show the weeks so far and fold the future into one "6–14" cell.
    const total = D.regularSeasonWeeks, lastShown = Math.min(LW ?? NF, total), restFrom = lastShown + 1;
    const restLabel = restFrom < total ? restFrom + '–' + total : restFrom == total ? 'W' + total : '';
    const weeksAll = [...Array(total).keys()].map(i => i + 1), fut = w => w > lastShown;
    const heatHead = weeksAll.map(w => ({ t: 'W' + w, cls: fut(w) ? 'heat-fut' : '', fg: w == LW ? 'var(--accentInk)' : 'inherit' }))
      .concat(restLabel ? [{ t: restLabel, cls: 'heat-rest', fg: 'inherit' }] : []);
    const heatColsM = `64px repeat(${lastShown},minmax(46px,1fr))` + (restLabel ? ' 46px' : ''), heatColsD = `64px repeat(${total},minmax(44px,1fr))`;
    const heatMinM = (64 + lastShown * 50 + (restLabel ? 50 : 0)) + 'px', heatMinD = (64 + total * 48) + 'px';
    // A highlighted team (tap a row here or in the charts below) greys out the other rows, like the charts.
    const heat = STAND.map(m => ({ m, op: S.hl && S.hl != m ? .3 : 1, pick: () => this.setState({ hl: S.hl == m ? null : m }), cells: weeksAll.map(w => {
      if (w <= NF) { const v = SC[m][w - 1], t = (v - lo) / (hi - lo || 1), k = Math.min(5, Math.floor(t * 5) + 1);
        return { v: f1(v), r: won(m, w) ? 'W' : 'L', bg: `var(--heat${k})`, fg: 'var(--ink)', bs: 'solid', bc: 'transparent', op: 1, cls: '', live: false }; }
      if (w == LW) return { v: LIVE_STARTED ? f1(LIVE.scores?.[m]?.[0] ?? 0) : '—', r: '', bg: 'transparent', fg: 'var(--ink)', bs: 'dashed', bc: 'var(--accent)', op: 1, cls: 'heat-live', live: !!LIVE_STARTED };
      return { v: '', r: '', bg: 'var(--surface2)', fg: 'var(--muted)', bs: 'solid', bc: 'transparent', op: .5, cls: 'heat-fut', live: false };
    }).concat(restLabel ? [{ v: '', r: '', bg: 'var(--surface2)', fg: 'var(--muted)', bs: 'solid', bc: 'transparent', op: 1, cls: 'heat-rest', live: false }] : []) }));
    let topW = { v: -1 };
    MGR.forEach(m => SC[m].forEach((v, i) => { if (v > topW.v) topW = { v, m, w: i + 1 }; }));
    const lucky = [...ST].sort((a, b) => b.luck - a.luck)[0], unlucky = [...ST].sort((a, b) => a.luck - b.luck)[0];
    const maxOk = ST.every(s => s.max != null);
    const bench = maxOk ? ST.map(s => ({ m: s.m, b: s.max - s.pf })).sort((a, b) => b.b - a.b)[0] : null;
    const seasonTiles = NF ? [
      { label: 'Top week', value: f2(topW.v), sub: topW.m + ' · W' + topW.w, dot: col(topW.m), color: 'var(--ink)' },
      { label: 'Luckiest', value: sgn(lucky.luck), sub: `${lucky.m} · ${lucky.w}–${lucky.l} on ${lucky.xw.toFixed(2)} xW`, dot: col(lucky.m), color: 'var(--pos)' },
      { label: 'Unluckiest', value: sgn(unlucky.luck), sub: `${unlucky.m} · ${unlucky.w}–${unlucky.l}`, dot: col(unlucky.m), color: 'var(--neg)' },
      bench ? { label: 'Left on bench', value: f1(bench.b), sub: bench.m + ' · ' + NF + (NF == 1 ? ' week' : ' weeks'), dot: col(bench.m), color: 'var(--accentInk)' }
        : { label: 'Left on bench', value: '—', sub: S.loaded ? 'Box scores unavailable' : 'Loading…', dot: 'transparent', color: 'var(--muted)' }
    ] : [];
    // In the playoffs the heading says where the bracket is (Matt, Dec 20, 2026).
    const poWk = Math.max(LW || 0, ...Object.keys(BR?.weeks || {}).map(Number));
    const seasonSub = BR?.champion ? `Final · ${BR.champion} won the title` : BR && NF >= RW && poWk > RW ? `Playoffs · Week ${poWk} of ${RW + 3} · regular season final` : `Through week ${NF} · ${NF} of ${total} weeks final`;

    // Transactions
    const tx = S.tx || [], txOk = !!S.tx;
    // FAAB left and adds: Yahoo's own numbers when /api/league has them (api/_shared.js faabOf).
    const budget = D.faabBudget, FA = faabOf(D, tx, window.YAHOO), adds = {}, spent = {};
    MGR.forEach(m => { adds[m] = FA[m].adds; spent[m] = budget - FA[m].left; });
    // Every draft pick, add and trade with the points it scored for that team in the final weeks
    // (api/_shared.js acquisitionsOf). Wire = adds; the tag says how the player arrived.
    const ACQ = S.loaded && S.box && S.draft ? acquisitionsOf(D, S.box, S.draft, tx) : [];
    const boxWeeks = Object.keys(S.box?.weeks || {}).length;
    const howTag = a => a.how == 'draft' ? 'Rd ' + a.round : a.how == 'trade' ? 'Trade' : a.waivers ? 'Waivers' + (a.faab != null ? ' $' + a.faab : '') : 'Free agent';
    const acqOfTx = new Map(ACQ.filter(a => a.at).map(a => [a.m + '|' + nameKey(a.player) + '|' + a.at.getTime(), a]));

    // Teams
    const tm = S.team, s = ST.find(x => x.m == tm), place = ST.indexOf(s) + 1;
    const res = [...Array(NF).keys()].map(i => won(tm, i + 1) ? 'W' : 'L');
    let k = 0; for (let i = res.length - 1; i >= 0 && res[i] == res[res.length - 1]; i--) k++;
    const pfRank = [...ST].sort((a, b) => b.pf - a.pf).indexOf(s) + 1, paRank = [...ST].sort((a, b) => a.pa - b.pa).indexOf(s) + 1, maxRank = [...ST].sort((a, b) => b.max - a.max).indexOf(s) + 1;
    const bn = s.max - s.pf, rt = S.rosters?.teams?.find(t => t.name == tm);
    const logWeeks = [...Array(NF).keys()].map(i => i + 1).concat(Object.keys(PO?.scores || {}).map(Number).sort((a, b) => a - b)).concat(LW && !doneWk(LW) ? [LW] : []);
    const log = logWeeks.filter(w => opp(tm, w)).map(w => {
      const o = opp(tm, w);
      if (w == LW) { const a = LIVE.scores[tm] || [0, 0], b = LIVE.scores[o] || [0, 0]; return { w, opp: o, color: col(o), sub: !LIVE_STARTED ? 'Preview · projected' : a[0] == a[1] && b[0] == b[1] ? 'Live · both done, waiting on the final' : 'Live · proj ' + f2(a[1]) + '–' + f2(b[1]), score: !LIVE_STARTED ? f2(a[1]) + '–' + f2(b[1]) : f2(a[0]) + '–' + f2(b[0]), r: '·', rbg: 'var(--surface2)', rfg: 'var(--muted)', open: () => this.setState({ sheet: { a: tm, b: o, wk: w } }) }; }
      const ap = w <= RW ? allPlay(tm, w) : null, win = won(tm, w);
      return { w, opp: o, color: col(o), sub: ap ? ord(ap.rank) + ' of ' + MGR.length + ' · all\u2011play\u00a0' + ap.w + '–' + ap.l : roundOf(w, tm)?.label || 'Playoffs', score: f2(scoreOf(tm, w)) + '–' + f2(scoreOf(o, w)), r: win ? 'W' : 'L', rbg: win ? 'var(--accent)' : 'var(--surface2)', rfg: win ? 'var(--onAccent)' : 'var(--muted)', open: () => this.setState({ sheet: { a: tm, b: o, wk: w } }) };
    });
    // Rest of the regular season (Matt, Oct 31, 2026): each week still to come with the opponent's record,
    // place and average score so far, and how the last meeting went. How hard the run-in is: the
    // opponents' average a week, ranked against what every other team has left (1st = toughest).
    // Games left (Season, Playoffs view): every regular-season week that isn't final yet.
    const restSched = [...Array(RW).keys()].map(i => i + 1).filter(w => w > NF && PAIRS[w]).map(w => ({ w, label: 'Week ' + w + (w == LW ? (LIVE_STARTED ? ' · live' : ' · this week') : ''), games: PAIRS[w].map(([a, b]) => ({ a, b, ca: col(a), cb: col(b) })) }));
    const restWks = m => [...Array(D.regularSeasonWeeks || 14).keys()].map(i => i + 1).filter(w => w > (LW ?? NF) && opp(m, w));
    const perWeek = m => NF ? ST.find(x => x.m == m).pf / NF : 0;
    const sosOf = m => { const o = restWks(m).map(w => opp(m, w)); return o.length ? o.reduce((t, x) => t + perWeek(x), 0) / o.length : 0; };
    const rest = restWks(tm).map(w => { const o = opp(tm, w), lm = lastMeet(tm, o, w);
      return { w, opp: o, color: col(o), sub: recPlace(o) + (NF ? ' · ' + f1(perWeek(o)) + ' a week' : ''),
        prev: lm ? (lm.sa > lm.sb ? 'W ' : 'L ') + f2(lm.sa) + '–' + f2(lm.sb) : '—', prevSub: lm ? 'Last met Week ' + lm.w : 'first meeting' }; });
    const restSub = rest.length && NF ? `Opponents average ${f1(sosOf(tm))} a week · ${ord([...MGR].sort((x, y) => sosOf(y) - sosOf(x)).indexOf(tm) + 1)} toughest left` : '';
    // The playoff race on the team card: odds to make it and for a bye, then what the next game is worth.
    const teamOD = S.tab == 'Teams' && !(BR && NF >= RW) ? this.odds(false)?.now : null, to = teamOD?.teams?.[tm], tDone = teamOD?.weeksLeft == 0;
    // In the playoffs (Matt, Dec 20, 2026) the same two lines carry the bracket: the seed and the title or
    // King odds (bracketOdds), then the next game with its chance to win, or how the team went out.
    const tPO = (() => { const sd = BR?.seeds?.[tm], o = BO?.now?.teams?.[tm]; if (!sd || NF < RW || !o) return null;
      const n = nextOf(tm), bye = LW == RW + 1 && sd <= 2 && !doneWk(LW), lost = Object.entries(BR.weeks).flatMap(([w, gs]) => gs.filter(g => g.winner && g.winner != tm && (g.a == tm || g.b == tm)).map(g => ({ w, label: g.label }))).find(x => x.label != '5th place' && x.label != '3rd place');
      const head = BR.champion == tm ? `Seed ${sd} · Champion` : BR.king == tm ? `Seed ${sd} · Toilet Bowl King` : sd <= P
        ? (o.alive ? `Seed ${sd} · Title ${oddsPct(o.title)} · Final ${o.final == 1 ? 'In' : oddsPct(o.final)}` : `Seed ${sd} · Out in the ${(lost?.label || 'playoffs').toLowerCase()}`)
        : `Seed ${sd} · Toilet Bowl side · King ${o.kingOut ? 'Out' : oddsPct(o.king)}`;
      const next = bye ? `Week ${LW} bye · next: ${n?.opp || 'the semifinal'}` : n ? `Week ${n.w} ${n.label.toLowerCase()} vs ${n.opp}${n.win == null ? '' : ` · ${oddsPct(n.win)} to win`}` : '';
      return { head, next }; })();
    const race = tPO ? tPO.head : !to ? '' : `Playoffs ${raceText(to, 'playoffs', tDone)} · Bye ${raceText(to, 'bye', tDone)}`;
    const swingTxt = !tPO && to && to.playoffsSure == null && teamOD.swingWeek ? swingOf(teamOD, tm).replace(/^Playoffs: /, '') : '';
    const raceSwing = tPO ? tPO.next : swingTxt ? `Week ${teamOD.swingWeek}: ` + swingTxt : '';
    const teamAcq = ACQ.filter(a => a.m == tm && a.weeks > 0).sort((a, b) => b.started - a.started || b.bench - a.bench);
    const srcTotal = teamAcq.reduce((t, a) => t + a.started, 0), srcOf = ok => teamAcq.filter(ok).reduce((t, a) => t + a.started, 0);
    // Streams: kickers and defenses added (api/_shared.js isStream), split from the real pickups.
    const srcParts = [['Draft', a => a.how == 'draft', 'var(--ink)'], ['Wire', a => a.how == 'add' && !isStream(a), 'var(--accent)'], ['Streams (K/DEF)', isStream, 'repeating-linear-gradient(135deg,var(--accent) 0 3px,var(--surface2) 3px 6px)'], ['Trades', a => a.how == 'trade', 'var(--muted)']]
      .map(([label, h, color]) => ({ label, pts: srcOf(h), color })).filter(x => x.pts > 0)
      // A sliver that rounds to 0% (or the rest to 100%) reads <1% (>99%), since it isn't nothing.
      .map(x => ({ ...x, w: (x.pts / srcTotal * 100) + '%', text: x.label + ' ' + (r => r == 0 ? '<1' : r == 100 && x.pts < srcTotal ? '>99' : r)(Math.round(x.pts / srcTotal * 100)) + '%' }));
    const srcAll = !!S.srcAll, SRC_N = 10;
    const src = { has: srcTotal > 0, sub: 'Started points · through Week ' + boxWeeks, parts: srcParts,
      rows: (srcAll ? teamAcq : teamAcq.slice(0, SRC_N)).map(a => ({ player: a.player, tag: howTag(a) + ' · ' + a.pos, wire: a.how != 'draft',
        tagFg: a.how == 'draft' ? 'var(--muted)' : 'var(--accentInk)', pts: a.started ? f2(a.started) : '—', starts: String(a.starts), bench: a.bench ? f2(a.bench) : '—' })),
      more: teamAcq.length > SRC_N, moreLabel: srcAll ? 'Show fewer ▴' : 'Show all ' + teamAcq.length + ' ▾', toggle: () => this.setState({ srcAll: !srcAll }) };
    const pl = this.players(tm), lineupWeek = LW ?? (LASTDONE > NF ? LASTDONE : NF + 1), lineupBox = this.box(tm, lineupWeek);
    // The live week's [points, PROJ]: a team with no playoff game that week has Yahoo's score for its lineup anyway (byes).
    const [lnNow, lnProj] = !LW ? [] : LIVE.scores[tm] || PO?.byes?.[LW]?.[tm] || [];
    const lineupMsg = !S.loaded ? 'Loading rosters…' : !S.rosters ? 'Couldn’t load rosters. Try refreshing in a minute.'
      : lineupWeek > RW && !opp(tm, lineupWeek) ? (lineupWeek == RW + 1 && BR?.seeds?.[tm] <= 2 ? `A Week ${lineupWeek} bye: the top two seeds skip the quarterfinals.` : `No game in Week ${lineupWeek}.`) : '';
    // Week by week (Matt, Nov 16, 2026): each final week's score as a bar, filled on a win, with a tick at the
    // opponent's score and a dashed mark at the league's average that week (regular season).
    const chartWks = logWeeks.filter(w => w != LW && opp(tm, w));
    const lgAvg = w => w <= NF ? MGR.reduce((t, m) => t + scoreOf(m, w), 0) / MGR.length : null;
    const top = Math.max(1, ...chartWks.flatMap(w => [scoreOf(tm, w), scoreOf(opp(tm, w), w), lgAvg(w) || 0])) * 1.04, pc = v => (v / top * 100).toFixed(1) + '%';
    const chart = chartWks.map(w => { const a = scoreOf(tm, w), b = scoreOf(opp(tm, w), w), win = won(tm, w), avg = lgAvg(w);
      return { w, label: 'W' + w, pts: f1(a), h: pc(a), opp: pc(b), hasAvg: avg != null, avg: pc(avg || 0), bg: win ? 'var(--accent)' : 'color-mix(in oklch, var(--muted) 30%, transparent)',
        tip: `Week ${w}: ${f2(a)}–${f2(b)} vs ${opp(tm, w)}` + (avg != null ? ` · league average ${f2(avg)}` : '') }; });
    const hiW = chartWks.reduce((x, y) => x == null || scoreOf(tm, y) > scoreOf(tm, x) ? y : x, null), loW = chartWks.reduce((x, y) => x == null || scoreOf(tm, y) < scoreOf(tm, x) ? y : x, null);
    const aboveAvg = chartWks.filter(w => w <= NF && scoreOf(tm, w) > lgAvg(w)).length;
    const chartSub = hiW == null ? '' : `High ${f2(scoreOf(tm, hiW))} (W${hiW}) · low ${f2(scoreOf(tm, loW))} (W${loW}) · above average ${aboveAvg} of ${chartWks.filter(w => w <= NF).length}`;
    // The team's season awards (seasonAwards, as on the Awards tab).
    const teamAwards = !seasonAw ? [] : seasonAw.awards.filter(a => a.m == tm).map(a => ({ ...awCard(a), tone: a.tone || 'neutral' }));
    // Head-to-head (Matt, Nov 16, 2026): the real games against each manager, and the all-play record
    // against them (every final week, whether they met or not).
    const finals = [...Array(NF).keys()].map(i => i + 1);
    const h2h = STAND.filter(m => m != tm).map(x => { const met = finals.filter(w => opp(tm, w) == x), hw = met.filter(w => won(tm, w)).length;
      const apw = finals.filter(w => scoreOf(tm, w) > scoreOf(x, w)).length, apl = finals.filter(w => scoreOf(tm, w) < scoreOf(x, w)).length;
      const tone = (p, q) => p > q ? 'var(--pos)' : p < q ? 'var(--neg)' : 'var(--muted)';
      return { m: x, init: INIT[x], color: col(x), rec: met.length ? hw + '–' + (met.length - hw) : '—', recColor: met.length ? tone(hw, met.length - hw) : 'var(--muted)',
        ap: apw + '–' + apl, apColor: tone(apw, apl), sub: met.length ? 'Met ' + met.map(w => 'W' + w).join(', ') : 'Haven’t met yet' }; });
    const team = {
      m: tm, init: INIT[tm], color: col(tm), teamName: rt?.team ?? '', roast: roastOf(D, tm, NF), hasRoast: boothOn && !!roastOf(D, tm, NF),
      line: `${s.w}–${s.l} · ${ord(place)} place` + (NF ? ` · ${res[res.length - 1]}${k} streak` : ''),
      lineupTitle: `${tm}’s Week ${lineupWeek} lineup`, proj: lnProj == null ? '' : !LIVE_STARTED || lnNow == null ? 'Proj ' + f2(lnProj) : f2(lnNow) == f2(lnProj) ? 'Now ' + f2(lnNow) + ' · all games done' : 'Now ' + f2(lnNow) + ' · proj ' + f2(lnProj),
      stats: [{ label: 'PF', value: f1(s.pf), sub: ord(pfRank) + ' in league' }, { label: 'PA', value: f1(s.pa), sub: paRankLabel(paRank, ST.length, ord) }, { label: 'Luck', value: sgn(s.luck), sub: 'W − xW', color: s.luck > 0 ? 'var(--pos)' : s.luck < 0 ? 'var(--neg)' : 'var(--ink)' }, { label: 'xW', value: s.xw.toFixed(2), sub: 'vs ' + s.w + ' real wins' }, { label: 'Max PF', value: maxOk ? f1(s.max) : '—', sub: maxOk ? ord(maxRank) + ' in league' : 'Best possible lineup' }, { label: 'Bench', value: maxOk ? f1(bn) : '—', sub: 'Points left sitting' }, { label: 'FAAB left', value: txOk ? '$' + (budget - spent[tm]) : '—', sub: 'of $' + budget }, { label: 'Adds', value: txOk ? String(adds[tm]) : '—', sub: 'This season' }].map(x => ({ color: 'var(--ink)', isLuck: x.label == 'Luck', isBench: x.label == 'Bench', ...x })),
      log, rest, hasRest: rest.length > 0, restSub, race, raceSwing, hasRace: !!race, hasRaceSwing: !!raceSwing, starters: this.starters(tm, lineupWeek), alerts: this.lineupAlerts(tm, lineupWeek).map(t => ({ t })), hasAlerts: this.lineupAlerts(tm, lineupWeek).length > 0,
      bench: lineupBox ? this.boxPlayers(lineupBox.bench).map(p => ({ ...p, meta: p.meta.split(' · ')[0], slot: p.slot == 'BN' ? p.meta.split(' · ')[1] || 'BN' : p.slot })) : pl.filter(p => p.slot != 'starter').sort((a, b) => (a.slot == 'IR') - (b.slot == 'IR')).map(p => { const lp = LIVEPTS[p.name]; const v = lp ?? p.proj ?? p.projected ?? p.projections?.[lineupWeek] ?? PPROJ[p.name] ?? (lineupWeek == LW ? p.espn : null); return { slot: p.slot == 'IR' ? 'IR' : p.pos, name: p.name, meta: (p.nfl || '').toUpperCase() + (lp == null && p.slot != 'IR' && lineupWeek == LW ? this.preGame(p, lineupWeek) : '') + (lp == null && v != null && p.slot != 'IR' && !(lineupWeek == LW && (nflGame(p.nfl, lineupWeek) || onBye(p.nfl, lineupWeek))) ? ' · proj' : lp != null ? (PLAYING.has(p.name) ? ' · Live' : ' · Final') : ''), pts: p.slot == 'IR' ? '' : (v != null ? f2(+v) : '—') }; }),
      // Bench and IR counted apart ("BENCH · 6 · IR 1"): the IR slot isn't a bench spot.
      benchCount: ((n, ir) => n + (ir ? ' · IR ' + ir : ''))(...(lineupBox ? ['BN', 'IR'].map(k => lineupBox.bench.filter(r => r[0] == k).length) : [pl.filter(p => p.slot != 'starter' && p.slot != 'IR').length, pl.filter(p => p.slot == 'IR').length])), lineupMsg, hasLineup: !lineupMsg, src,
      chart, hasChart: chart.length > 0, chartMany: chart.length > 10, chartSub, awards: teamAwards, hasAwardsOn: !!seasonAw, hasTeamAwards: teamAwards.length > 0, noTeamAwards: !!seasonAw && !teamAwards.length,
      awardsSub: !seasonAw ? '' : teamAwards.length ? awardCount(teamAwards) + ' · through Week ' + seasonAw.through : 'Through Week ' + seasonAw.through,
      goAwards: () => { this.setState({ tab: 'Awards' }); window.scrollTo(0, 0); },
      h2h, hasH2h: NF > 0, h2hSub: 'Real games and all-play · through Week ' + NF
    };
    const teamPicker = STAND.map(m => ({ m, init: INIT[m], color: col(m), ring: m == tm ? '2px solid var(--accent)' : '2px solid transparent', ringFill: m == tm ? 'var(--accent)' : 'transparent', on: m == tm ? '1' : '0', sel: m == tm, op: m == tm ? 1 : .75, fg: m == tm ? 'var(--ink)' : 'var(--muted)', pick: () => this.setState({ team: m }) }));

    // Draft
    const dr = S.draft, picks = [];
    if (dr) Object.entries(dr.rosters).forEach(([yt, r]) => r.picks.forEach(p => picks.push({ ...p, m: r.manager || dr.managerMap[yt] })));
    picks.sort((a, b) => a.overall - b.overall);
    const nT = dr?.teams ?? MGR.length;
    const pn = p => p.round + '.' + String(p.overall - (p.round - 1) * nT).padStart(2, '0');
    const firstOf = pos => picks.find(p => p.pos == pos);
    const draftFirsts = [['FIRST QB', 'QB'], ['FIRST TE', 'TE'], ['FIRST KICKER', 'K'], ['FIRST DEFENSE', 'DEF']].map(([label, pos]) => { const p = firstOf(pos); return p ? { label, player: p.player, pick: pn(p), m: p.m, color: col(p.m) } : { label, player: '—', pick: '', m: '', color: 'transparent' }; });
    const byRound = S.draftMode == 'By round';
    const draftModes = ['Board', 'By round', 'By team'].map(l => ({ label: l, bg: S.draftMode == l ? 'var(--surface2)' : 'transparent', fg: S.draftMode == l ? 'var(--ink)' : 'var(--muted)', pick: () => this.setState({ draftMode: l }) }));
    const rounds = dr?.rounds ?? 15;
    const draftChips = byRound ? Array.from({ length: rounds }, (_, i) => i + 1).map(r => { const on = r == S.draftRound; return { label: String(r), bg: on ? 'var(--accent)' : 'var(--surface)', fg: on ? 'var(--onAccent)' : 'var(--ink)', border: on ? 'var(--accent)' : 'var(--line)', pick: () => this.setState({ draftRound: r }) }; })
      : STAND.map(m => { const on = m == S.draftTeam; return { label: INIT[m], bg: on ? col(m) : 'var(--surface)', fg: on ? 'var(--onAccent)' : 'var(--ink)', border: on ? col(m) : 'var(--line)', pick: () => this.setState({ draftTeam: m }) }; });
    const rp = byRound ? picks.filter(p => p.round == S.draftRound) : picks.filter(p => p.m == S.draftTeam);
    const draftPicks = rp.map(p => ({ pick: pn(p), player: p.player, who: byRound ? p.m : 'Round ' + p.round + ' · ' + p.overall + ' overall', color: col(p.m), meta: (p.nfl || '').toUpperCase() + ' ' + p.pos }));
    const firstM = picks.filter(p => p.round == S.draftRound)[0]?.m;
    const draftTitle = byRound ? 'Round ' + S.draftRound : S.draftTeam;
    const draftSub = byRound ? (S.draftRound % 2 ? 'Snake →' : '← Snake') + (firstM ? ' · ' + firstM + ' first' : '') : rp.length + ' picks';
    // The whole draft on one board (Matt, Nov 15, 2026): a column per team in first-round order, a row per round,
    // each pick with its position and NFL team, tinted by position like the lineup sheet's chips.
    const isBoard = S.draftMode == 'Board', boardCols = picks.filter(p => p.round == 1).map(p => p.m);
    const tint = pos => ({ QB: 'var(--pQB)', RB: 'var(--pRB)', WR: 'var(--pWR)', TE: 'var(--pTE)', K: 'var(--pK)', DEF: 'var(--pDEF)' }[pos] || 'var(--surface2)');
    const boardHead = boardCols.map(m => ({ m, init: INIT[m], color: col(m) }));
    const boardRows = !isBoard ? [] : Array.from({ length: rounds }, (_, i) => ({ r: i + 1, cells: boardCols.map(m => { const p = picks.find(x => x.round == i + 1 && x.m == m);
      return p ? { name: lastName(p.player) || p.player, full: p.player, pick: pn(p), meta: p.pos + ' · ' + (p.nfl || '').toUpperCase(), bg: tint(p.pos) } : { name: '—', full: '', pick: '', meta: '', bg: 'var(--surface2)' }; }) }));
    const draftMsg = !S.loaded ? 'Loading the draft…' : !dr ? 'Couldn’t load the draft results. Try refreshing in a minute.' : '';

    // Wire
    const seasonMode = S.wire == 'Season';
    // "This week" is the fantasy week (from the end of last Monday night's game), and the line at the
    // top is the shared rule (api/_shared.js wireOf). The header date is the newest move on file.
    const txTimes = tx.map(t => parseWhen(t.when).getTime());
    const now = new Date(txTimes.length ? Math.max(...txTimes) : Date.now());
    const W = D ? wireOf(D, tx, (name, w) => this.fantasyPts(name, w), seasonMode ? 'season' : 'week') : null;
    const wireWk = W?.wk, cut = W?.cut;
    const byTime = tx.map((t, i) => [t, i]).sort((a, b) => parseWhen(b[0].when) - parseWhen(a[0].when) || a[1] - b[1]).map(x => x[0]);
    const groups = []; byTime.forEach(t => { const d = parseWhen(t.when); const last = groups[groups.length - 1]; if (last && last.m == t.manager && last.when == t.when) last.items.push(t); else groups.push({ m: t.manager, when: t.when, d, items: [t] }); });
    const ym = n => dr?.managerMap?.[n] ?? n;
    // A trade is one card (Matt, Nov 15, 2026): both sides' groups at the same moment fold together, each
    // player marked with who got him. The manager chips work on This week too.
    const merged = []; groups.forEach(g => {
      const tag = it => it.map(t => ({ ...t, _m: g.m }));
      if (!g.items.some(t => t.action == 'trade')) return merged.push({ ...g, ms: [g.m] });
      const o = merged.find(x => x.trade && x.when == g.when);
      if (o) { o.items.push(...tag(g.items)); o.ms.push(g.m); } else merged.push({ ...g, trade: true, ms: [g.m], items: tag(g.items) });
    });
    const wireMgr = MGR.includes(S.wireMgr) ? S.wireMgr : null;
    const shown = merged.filter(g => (seasonMode || g.d >= cut) && (!wireMgr || g.ms.includes(wireMgr)));
    const wireMgrs = [{ m: null, label: 'All' }, ...STAND.map(m => ({ m, label: INIT[m] }))].map(x => { const on = x.m == wireMgr;
      return { label: x.label, title: x.m || 'Everyone', pressed: String(on), bg: on ? (x.m ? col(x.m) : 'var(--ink)') : 'var(--surface)', fg: on ? (x.m ? 'var(--onAccent)' : 'var(--bg)') : 'var(--ink)', border: on ? (x.m ? col(x.m) : 'var(--ink)') : 'var(--line)', pick: () => this.setState({ wireMgr: x.m }) }; });
    const addPts = t => { const a = t.action != 'drop' && acqOfTx.get(t.manager + '|' + nameKey(t.player) + '|' + parseWhen(t.when).getTime()); return a && a.starts ? ' · ' + f2(a.started) + ' pts started' : ''; };
    const days = []; shown.forEach(g => {
      // Grouped by the Central date the move was made ("Oct 9"), wherever the viewer is.
      const key = g.when.split(',')[0]; let day = days.find(x => x.key == key);
      if (!day) { day = { key, label: g.d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/Chicago' }).toUpperCase() + ' · ' + key.toUpperCase(), moves: [] }; days.push(day); }
      const time = g.when.split(', ')[1].toUpperCase();
      if (g.trade) {
        const ms = [...new Set(g.ms)], line = t => ({ sign: t.action == 'drop' ? '−' : '→', color: t.action == 'drop' ? 'var(--neg)' : 'var(--accentInk)', player: t.player, weight: t.action == 'drop' ? 400 : 600, fg: t.action == 'drop' ? 'var(--muted)' : 'var(--ink)',
          meta: [t.action == 'drop' ? t._m + ' dropped' : 'to ' + t._m, t.pos, (t.nfl || '').toUpperCase()].filter(Boolean).join(' · ') + (t.action == 'drop' ? '' : addPts(t)) });
        const order = t => (t.action == 'drop') * 10 + ms.indexOf(t._m);
        day.moves.push({ m: 'Trade · ' + ms.join(' ⇄ '), init: '⇄', color: 'var(--accentInk)', time, lines: [...g.items].sort((a, b) => order(a) - order(b)).map(line) });
        return;
      }
      day.moves.push({ m: g.m, init: INIT[g.m], color: col(g.m), time, lines: g.items.sort((a, b) => (a.action == 'drop') - (b.action == 'drop')).map(t => ({ sign: t.action == 'add' ? '+' : t.action == 'drop' ? '−' : '⇄', color: t.action == 'add' ? 'var(--pos)' : t.action == 'drop' ? 'var(--neg)' : 'var(--accentInk)', player: t.player, weight: t.action == 'drop' ? 400 : 600, fg: t.action == 'drop' ? 'var(--muted)' : 'var(--ink)', meta: [t.pos, (t.nfl || '').toUpperCase(), t.action == 'trade' ? 'Trade with ' + ym(t.via.replace('trade from ', '')) : t.action == 'add' ? (t.via == 'Waivers' ? 'Waivers ' + (typeof t.faab == 'number' ? '$' + t.faab : t.faab ?? '') : 'Free agent') : null].filter(Boolean).join(' · ') + addPts(t) })) });
    });
    const wireModes = ['This week', 'Season'].map(l => ({ label: l, bg: S.wire == l ? 'var(--surface2)' : 'transparent', fg: S.wire == l ? 'var(--ink)' : 'var(--muted)', pick: () => this.setState({ wire: l }) }));
    // Activity vs record: season adds on Season, this fantasy week's adds on This week.
    const quiet = W && !seasonMode && W.total == 0 && wireWk > 1, AW = quiet ? wireOf(D, tx, (name, w) => this.fantasyPts(name, w), 'week', cut.getTime() - 1) : W;
    const wirePts = m => ACQ.filter(a => a.m == m && a.how != 'draft').reduce((t, a) => t + a.started, 0);
    const activity = AW ? AW.rows.map(r => ({ m: r.m, init: INIT[r.m], n: r.n, w: (r.n / Math.max(1, AW.rows[0].n) * 100) + '%', color: col(r.m), rec: r.rec, pts: seasonMode && ACQ.length ? f1(wirePts(r.m)) : '' })) : [];
    const activityLabel = seasonMode ? 'Adds · season' : quiet ? 'Adds · Week ' + AW.wk + ' (none yet in Week ' + wireWk + ')' : 'Adds · Week ' + wireWk;
    // Best pickups: the season's adds by points scored as a starter for the team that added them.
    const pickups = ACQ.filter(a => a.how == 'add' && a.started > 0).sort((a, b) => b.started - a.started).slice(0, 5)
      .map((a, i) => ({ n: i + 1, player: a.player, m: a.m, color: col(a.m), tag: howTag(a) + ' · ' + a.starts + (a.starts == 1 ? ' start' : ' starts'), pts: f2(a.started) }));
    const wireRoast = !S.loaded ? 'Loading the wire…' : !txOk ? 'Couldn’t load transactions. Try refreshing in a minute.' : W.line;
    const faab = [...MGR].sort((a, b) => spent[a] - spent[b]).map(m => ({ m, left: '$' + (budget - spent[m]), w: ((budget - spent[m]) / budget * 100) + '%', color: col(m) }));
    const noMoves = txOk && !days.length;
    // Season lists the latest moves first and the rest behind a button (Dec 12, 2026: the whole season was 40,000px on a phone).
    const WIRE_N = 30, moveN = days.reduce((n, d) => n + d.moves.length, 0), wireMore = seasonMode && moveN > WIRE_N;
    let wireDays = days;
    if (wireMore && !S.wireAll) { wireDays = []; let n = 0; for (const d of days) { if (n >= WIRE_N) break; wireDays.push(d); n += d.moves.length; } }
    const wireMoreLabel = S.wireAll ? 'Show fewer ▴' : 'Show all ' + moveN + ' moves ▾';

    // Lineup sheet
    // Lineup sheet (Matt, Nov 15, 2026 redesign, style A): points now and on-pace in the header, a bar
    // split by on-pace totals, rows paired by slot with position-tinted chips, and each player's state
    // (projection, live with his game's progress, final against his projection, bye, Out).
    let sheet = { a: {}, b: {}, rows: [], title: '', note: '' };
    if (S.sheet) {
      const { a, b, wk: w } = S.sheet, A = this.side(a, b, w), B = this.side(b, a, w), live = w == LW;
      const pa = this.sheetPlayers(a, w), pb = this.sheetPlayers(b, w);
      // Slots in lineup order, both sides lined up by slot so an empty slot shows as Empty.
      const LINE = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'K', 'DEF'], rank = s => { const i = LINE.indexOf(s); return i < 0 ? 9 : i; };
      // The league's lineup (QB, 2 RB, 2 WR, TE, FLEX, K, DEF) once either side has starters.
      const MIN = pa.st.length || pb.st.length ? { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 1, K: 1, DEF: 1 } : {};
      const slots = []; for (const s of LINE) { const n = Math.max(pa.st.filter(p => p.slot == s).length, pb.st.filter(p => p.slot == s).length, MIN[s] || 0); for (let i = 0; i < n; i++) slots.push([s, i]); }
      for (const p of [...pa.st, ...pb.st]) if (rank(p.slot) == 9 && !slots.some(x => x[0] == p.slot)) slots.push([p.slot, 0]);
      const nth = (list, s, i) => list.filter(p => p.slot == s)[i] || null;
      const rows = slots.map(([s, i]) => { const x = nth(pa.st, s, i), y = nth(pb.st, s, i); return { chip: this.sheetChip(s, x, y), a: this.sheetCell(x, w), b: this.sheetCell(y, w) }; });
      const bn = n => [...n.bn].sort((p, q) => (p.slot == 'IR') - (q.slot == 'IR'));
      const ba = bn(pa), bb = bn(pb), bench = Array.from({ length: Math.max(ba.length, bb.length) }, (_, i) => {
        const x = ba[i] || null, y = bb[i] || null, s = x && y && x.slot != y.slot ? 'BN' : (x || y).slot;
        return { chip: this.sheetChip(s), a: this.sheetCell(x, w), b: this.sheetCell(y, w) };
      });
      // Header: points now, on pace (or the final), and how many starters are final, live or still to play.
      const head = (m, side, p, o) => {
        const now = live ? (LIVE.scores[m] || [0, 0])[0] : side.raw, pace = live ? (LIVE.scores[m] || [0, 0])[1] : side.raw;
        const st = rows.map(r => r[p]).filter(c => !c.empty), n = k => st.filter(c => k.includes(c.numCls)).length;
        const counts = live ? [n(['final']) + ' final', n(['live', 'hurt']) + ' live', n(['pre']) + ' left'].join(' · ') : '';
        return { ...side, now: f2(now), pace: live ? (LIVE_STARTED ? 'On pace ' : 'Proj ') + f2(pace) : side.status + ' · ' + side.rec, paceRaw: pace, counts, hasCounts: !!counts,
          nowColor: now < (live ? (LIVE.scores[o] || [0])[0] : scoreOf(o, w)) ? 'var(--muted)' : 'var(--ink)' };
      };
      const HA = head(a, A, 'a', b), HB = head(b, B, 'b', a), tot = HA.paceRaw + HB.paceRaw;
      const missing = rows.some(r => r.a.num == '—' && !r.a.empty || r.b.num == '—' && !r.b.empty), hasBox = !!(this.box(a, w) && this.box(b, w));
      const asOf = S.rosters?.asOf ? shortDate(new Date(S.rosters.asOf)) : '';
      const note = hasBox ? 'Final, from Yahoo.'
        : !S.rosters && !LIVE?.box ? (S.loaded ? 'Couldn’t load rosters, so lineups aren’t available.' : 'Loading rosters…')
        : (live ? (LIVE.asOf ? asOfLabel(LIVE.asOf) + '.' : '') : `Lineups shown are current rosters${asOf ? ' as of ' + asOf : ''}, not the Week ${w} lineups.`) + (missing ? ' — = no ' + (live ? 'projection' : 'score') + ' in the data yet.' : '');
      sheet = { a: HA, b: HB, barA: (tot > 0 ? HA.paceRaw / tot * 100 : 50).toFixed(1) + '%', barB: (tot > 0 ? HB.paceRaw / tot * 100 : 50).toFixed(1) + '%',
        rows, bench, hasBench: bench.length > 0, title: 'WEEK ' + w + (live ? (LIVE_STARTED ? ' · LIVE' : ' · PREVIEW') : ' · FINAL'), live, note,
        // Share (Matt, Nov 15, 2026): any matchup's link (its preview card in chats; it opens this sheet) or an image of the starters.
        menu: this.shareMenu(`${a} vs ${b}`, e => this.shareLink(location.origin + `/s/w${w}-${teamSlug(a)}-vs-${teamSlug(b)}`, `9FEAMG · ${a} vs ${b}`, e), e => this.share('sheet', e)),
        shotLabel: `Week ${w} · ` + (live ? (LIVE.asOf ? asOfLabel(LIVE.asOf).replace('Scores as of ', '') : 'Live') : 'Final') };
    }

    // Charts
    const hl = S.hl, dim = m => hl && hl != m ? .3 : 1, pickHl = m => () => this.setState({ hl: S.hl == m ? null : m });
    const pfs = ST.map(x => x.pf), pas = ST.map(x => x.pa), x0 = Math.floor(Math.min(...pfs) / 10) * 10 - 5, x1 = Math.ceil(Math.max(...pfs) / 10) * 10 + 5;
    const avg = a => a.reduce((s, v) => s + v, 0) / a.length, sx = v => ((v - x0) / (x1 - x0) * 100).toFixed(1) + '%', sy = v => ((y1 - v) / (y1 - y0) * 100).toFixed(1) + '%';
    // Nudge overlapping dots apart so every crest stays readable and tappable. DX/DY are a
    // 30px dot plus a gap (and, up and down, the luck number under it), as a share of the plot:
    // 340px tall on phones (the screen width less the card's padding), 460px on desktop, where
    // the chart's column is 1/3 of the page (wide) or half of it.
    const vw = window.innerWidth || 440, plotH = vw >= 900 ? 460 : 340;
    const plotW = vw >= 1320 ? Math.min(vw, 1440) / 3 - 106 : vw >= 900 ? Math.min(vw, 1080) / 2 - 106 : Math.max(200, Math.min(vw, 440) - 94);
    // The corner labels are 11px type, 6px in from the edges: one line on desktop, two on phones.
    // A dot under one needs the label, half the dot (or the dot's lower half and its number) and a gap.
    const labelH = vw >= 900 ? 14 : 27, keepTop = (6 + labelH + 15 + 3) / plotH, keepBottom = (6 + labelH + 28 + 3) / plotH;
    const paLo = Math.floor(Math.min(...pas) / 10) * 10, paHi = Math.ceil(Math.max(...pas) / 10) * 10, yPad = scatterPad(paHi - paLo, keepBottom);
    const y0 = paLo - yPad, y1 = paHi + yPad;
    const pts = spreadDots(ST.map(x => ({ x: (x.pf - x0) / (x1 - x0), y: (y1 - x.pa) / (y1 - y0) })), 36 / plotW, 46 / plotH,
      { xSpan: Math.min(0.46, 171 / plotW), top: keepTop, bottom: keepBottom });
    const plotPos = v => (Math.min(0.97, Math.max(0.03, v)) * 100).toFixed(1) + '%';
    // Each dot's ring and small number are its luck (W − xW), the same as the Luck chart.
    const luckCol = l => l > 0 ? 'var(--pos)' : l < 0 ? 'var(--neg)' : 'var(--muted)';
    const scatter = ST.map((x, i) => ({ init: INIT[x.m], color: col(x.m), x: plotPos(pts[i].x), y: plotPos(pts[i].y), op: dim(x.m), ring: hl == x.m ? 'var(--ink)' : 'transparent', z: hl == x.m ? 5 : 1, pick: pickHl(x.m),
      luck: sgn(x.luck), luckColor: luckCol(x.luck), label: `${x.m}: PF ${f1(x.pf)}, PA ${f1(x.pa)}, luck ${sgn(x.luck)}` }));
    const maxL = Math.max(0.01, ...ST.map(x => Math.abs(x.luck)));
    const luckBars = [...ST].sort((a, b) => b.luck - a.luck).map(x => ({ m: x.m, v: sgn(x.luck), pos: x.luck > 0 ? (x.luck / maxL * 100) + '%' : '0%', neg: x.luck < 0 ? (-x.luck / maxL * 100) + '%' : '0%', color: x.luck > 0 ? 'var(--pos)' : x.luck < 0 ? 'var(--neg)' : 'var(--muted)', op: dim(x.m), pick: pickHl(x.m) }));
    // Expected wins: a hollow dot at each team's xW and a solid one at its real wins, on a 0 to NF scale.
    // The line between them is the luck, colored like the Luck chart.
    const xwAt = v => (NF ? v / NF * 100 : 0).toFixed(1) + '%';
    const xwBars = [...ST].sort((a, b) => b.xw - a.xw || b.w - a.w).map(x => ({ m: x.m, xw: x.xw.toFixed(2), w: x.w, op: dim(x.m), pick: pickHl(x.m),
      xAt: xwAt(x.xw), wAt: xwAt(x.w), lo: xwAt(Math.min(x.xw, x.w)), span: (NF ? Math.abs(x.w - x.xw) / NF * 100 : 0).toFixed(1) + '%', lineColor: luckCol(x.luck),
      label: `${x.m}: ${x.xw.toFixed(2)} expected wins, ${x.w} real` }));
    const xwTicks = Array.from({ length: NF + 1 }, (_, i) => ({ n: i, at: xwAt(i) }));
    // Where the points come from, league-wide: each team's started points split by how the players
    // arrived (api/_shared.js pointSources), the same split as the Teams tab. Most wire-built first.
    const SRC = S.loaded && S.box && S.draft ? pointSources(D, S.box, S.draft, tx).filter(r => r.total > 0) : [];
    const pctOf = (v, t) => (r => r == 0 && v > 0 ? '<1' : r == 100 && v < t ? '>99' : String(r))(Math.round(v / t * 100));
    // Tapping a bar (the highlight) opens that team's split under it: the totals, its best pickups (streamed
    // kickers and defenses left out; they get their own line) and its best draft picks by started points.
    const srcTop = (m, ok, n) => ACQ.filter(a => a.m == m && ok(a) && a.started > 0).sort((a, b) => b.started - a.started).slice(0, n)
      .map(a => ({ player: a.player, tag: howTag(a) + ' · ' + a.pos, pts: f2(a.started), starts: a.starts + (a.starts == 1 ? ' start' : ' starts') }));
    // The panel's position strip: the same started points by position, however the player arrived. One color
    // in five shades, so it doesn't compete with the draft and wire colors above.
    const POS_GROUPS = [['QB', ['QB'], 1], ['RB', ['RB'], .72], ['WR', ['WR'], .5], ['TE', ['TE'], .32], ['K/DEF', ['K', 'DEF'], .16]];
    const posSplit = r => POS_GROUPS.map(([k, ps, op]) => ({ k, op, v: ACQ.filter(a => a.m == r.m && ps.includes(a.pos)).reduce((t, a) => t + a.started, 0) }))
      .filter(x => x.v > 0).map(x => ({ ...x, w: (x.v / r.total * 100) + '%', text: x.k + ' ' + pctOf(x.v, r.total) + '%' }));
    const srcBars = SRC.map(r => ({ m: r.m, op: dim(r.m), pick: pickHl(r.m), v: pctOf(r.wire, r.total) + '%', open: hl == r.m, pos: hl == r.m ? posSplit(r) : [],
      totals: [['Draft', r.draft, 'var(--ink)'], ['Wire', r.wire, 'var(--accent)'], ['Streams', r.stream, 'repeating-linear-gradient(135deg,var(--accent) 0 3px,var(--surface2) 3px 6px)'], ['Trades', r.trade, 'var(--muted)']].filter(([, v], i) => v > 0 || i < 2).map(([k, v, c]) => ({ k, v: f2(v), c })),
      wireTop: srcTop(r.m, a => (a.how == 'add' && !isStream(a)) || a.how == 'trade', 3), draftTop: srcTop(r.m, a => a.how == 'draft', 2), hasWire: r.wire + r.trade > 0,
      streamNote: (s => s.length ? `Streamed K/DEF: ${s.length} ${s.length == 1 ? 'add' : 'adds'}, ${s.reduce((t, a) => t + a.starts, 0)} starts, ${f2(r.stream)} pts` : '')(ACQ.filter(a => a.m == r.m && isStream(a) && a.starts > 0)),
      d: (r.draft / r.total * 100) + '%', w: (r.wire / r.total * 100) + '%', s: (r.stream / r.total * 100) + '%', t: (r.trade / r.total * 100) + '%',
      label: `${r.m}: ${f1(r.wire)} of ${f1(r.total)} started points from the wire, ${f1(r.stream)} from streamed kickers and defenses, ${f1(r.draft)} from the draft` + (r.trade ? `, ${f1(r.trade)} from trades` : '') }));
    const srcTrades = SRC.some(r => r.trade > 0);
    const topMax = Math.max(...ST.map(x => x.max ?? x.pf));
    const benchBars = !maxOk ? [] : [...ST].sort((a, b) => (b.max - b.pf) - (a.max - a.pf)).map(x => ({ m: x.m, pf: (x.pf / topMax * 100) + '%', bench: ((x.max - x.pf) / topMax * 100) + '%', v: f1(x.max - x.pf), color: 'var(--muted)', op: dim(x.m), pick: pickHl(x.m) }));

    return {
      ok: true, dataError: false,
      scatter, plotH, scatterMidX: sx(avg(pfs)), scatterMidY: sy(avg(pas)), pfMin: x0, pfMax: x1, paMin: y0, paMax: y1, luckBars, xwBars, xwTicks, benchBars, srcBars, srcTrades, srcSub: 'Share of started points · through week ' + Object.keys(S.box?.weeks || {}).length + ' · wire % (not counting K/DEF streams) on the right · tap a team for details', hlHint: hl ? hl + ' · tap again to clear' : 'Tap a team',
      themeLabel, toggleTheme,
      draftIconCls: S.tab == 'Draft' ? 'hi play inv' : 'hi', goHome: e => this.goHome(e), openDraft: () => { this.setState({ tab: 'Draft' }); window.scrollTo(0, 0); },
      draftBtnBg: S.tab == 'Draft' ? 'var(--accent)' : 'var(--surface)', draftBtnFg: S.tab == 'Draft' ? 'var(--onAccent)' : 'var(--ink)', draftBtnBorder: S.tab == 'Draft' ? 'var(--accent)' : 'var(--line)',
      tabs, tabGameday: S.tab == 'Gameday', tabSeason: S.tab == 'Season', tabTeams: S.tab == 'Teams', tabDraft: S.tab == 'Draft', tabWire: S.tab == 'Wire', tabAwards: S.tab == 'Awards', histAwards: (S.histView || 'Awards') == 'Awards', histAll: S.histView == 'All-time', histModes,
      histLoading: histOn && !S.hist, histReady: !!HB, histChamps, histStand, histGroups, histSecs, histYearChips, histYear, histYearOn: !!histYear && hSec == 'Years',
      histOverview: hSec == 'Overview',
      histSub: HB ? `${HB.from}–${HB.to} · ${HB.champions.length} seasons · regular season unless noted` : 'Every season since 2020, from Yahoo',
      hasFormer: !!HB?.former.length, formerLabel: HB?.all ? 'Hide former managers' : `Show ${HB?.former.join(', ')}`,
      toggleFormer: () => this.setState({ histFormer: !S.histFormer }),
      histSource: HB ? `From Yahoo Fantasy: ${HB.from}–${HB.to - 1} as Yahoo has them, ${HB.to} from this site. Playoff records count the championship bracket; single-game records count every game. Rate records need 20 games.${HB.livePulled ? ` This season's roster moves are counted through ${new Date(HB.livePulled).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}.` : ''}` : '', openAwards: () => { this.setState({ tab: 'Awards' }); window.scrollTo(0, 0); }, backToSeason: () => { this.setState({ tab: 'Season' }); window.scrollTo(0, 0); }, awardGroups, awardHeadlineCards, awardsThrough: seasonAw?.through || '', trophyCase, hasTrophy: trophyCase.length > 0, awardsSub: seasonAw ? `Regular season through Week ${seasonAw.through} · updates when each week goes final` : '', hasAwards: awardGroups.length > 0, noAwards: !awardGroups.length,
      // Gameday header, jump links, your-team prompt, scores time, request toggle, share sheet.
      gamedaySub: gdPO ? `Playoffs · ${(ROUND[gdWk] || 'Playoffs').toLowerCase()} · scores + Booth` : hasRecap ? (isFinal ? 'Week recap · scores + Booth' : LIVE_STARTED ? 'Live week · scores + Booth' : 'Week preview · projections + Booth') : '9 Fantasy Experts & Mr. Glenn',
      gamedayShare: hasRecap ? this.shareMenu(`Week ${wk}`, e => this.shareLink(location.origin + '/s/w' + wk, '9FEAMG · Week ' + wk, e), e => this.share('recap', e)) : null, hasGamedayShare: !!hasRecap,
      // The same three chips on every week, so the row never moves (Matt, Nov 15, 2026): one with nothing to
      // jump to on that week is dimmed. Parlays always has the ledger.
      jumps: [['Matchups', 'matchups', hasWeek], ...(boothOn ? [['Booth', 'booth', boothLines.length > 0 || hasWeek]] : []), ['Parlays', 'parlays', true]].map(([label, id, on]) => ({ label, dis: String(!on), op: on ? '1' : '.4', go: () => on && this.jump(id) })), hasJumps: true,
      // Header crest button and the one "Your team" picker.
      hasMe: !!S.reqMgr, noMe: !S.reqMgr, meInit: INIT[S.reqMgr] || '', meColor: S.reqMgr ? col(S.reqMgr) : 'transparent',
      meLabel: S.reqMgr ? 'Your team: ' + S.reqMgr + '. Change' : 'Pick your team', openTeamSheet: () => this.setState({ teamSheet: {} }),
      hasTeamSheet: !!S.teamSheet, teamSheetNote: S.teamSheet?.then ? 'Pick your team to carry on.' : 'Your matchup goes first on Gameday, your Standings row is highlighted and Teams opens on you. Requests and “I’m on it” use it too.',
      teamSheetMgrs: STAND.map(m => ({ m, init: INIT[m], color: col(m), ring: m == S.reqMgr ? 'var(--ink)' : 'transparent', fg: m == S.reqMgr ? 'var(--ink)' : 'var(--muted)', pressed: String(m == S.reqMgr), pick: () => this.setMine(m) })),
      canClearTeam: !!S.reqMgr, clearTeam: () => this.clearMine(), closeTeamSheet: () => this.setState({ teamSheet: null }),
      heroMine,
      // Playoff weeks link to the title odds and bracket on the week line (Matt, Dec 20, 2026); the time drops
      // "Scores" there so the line still fits a phone.
      gdPO, gdRace: gdRace || { rows: [], king: [] }, gdAhead, hasGdAhead: gdAhead.length > 0, brTree: brTree || {}, hasBrTree: !!brTree, gdRound: gdPO ? ROUND[gdWk] || 'Playoffs' : 'Matchups',
      byeCard: byeCard || { rows: [] }, hasByeCard: !!byeCard,
      gdByes: gdPO && gdWk == RW + 1 ? Object.entries(BR.seeds).filter(([, n]) => n <= 2).sort((a, b) => a[1] - b[1]).map(([m]) => m).join(' and ') : '',
      poLink: wk > RW && !!BR, toPlayoffs: () => { this.setState({ tab: 'Season', seasonView: 'Playoffs', sheet: null }); window.scrollTo(0, 0); },
      scoresAsOf: wk == LW && LIVE?.asOf ? (wk > RW && BR ? asOfLabel(LIVE.asOf).replace('Scores as of', 'As of') : asOfLabel(LIVE.asOf)) : '', hasAsOf: wk == LW && !!LIVE?.asOf,
      newScores: !!S.newScores, refreshNow: () => this.refreshInPlace(),
      reqOpen: !!S.reqOpen, reqClosed: !S.reqOpen, openReq: () => this.setState({ reqOpen: true }), closeReq: () => this.setState({ reqOpen: false }),
      hasShareSheet: !!S.shareSheet, shareSheetTitle: S.shareSheet?.title || '',
      sheetLink: e => { const f = S.shareSheet?.link; this.setState({ shareSheet: null }); f?.(e); },
      sheetImg: e => { const f = S.shareSheet?.img; this.setState({ shareSheet: null }); f?.(e); },
      closeShareSheet: () => this.setState({ shareSheet: null }), stopTap: e => e.stopPropagation(),
      compactCls: S.compact ? 'app compact' : 'app',
      deskTabs: tabs,
      weekChips, isW5: isNext && !upcoming.length, nextTitle, nextNote, hasWeek, hero: hero || blank, matchups,
      upcoming, hasUpcoming: upcoming.length > 0, upNote: 'Projections, odds and lineups come in when the week opens on Tuesday.', heroSwing, hasHeroSwing: !!heroSwing,
      hasChamp: !!BR?.champion && wk >= RW + 3, champTitle: BR?.champion ? `${BR.champion} is the champion` : '', champSub: BR?.king ? `Toilet Bowl King: ${BR.king}` : '', heroLabel: heroMine ? 'Your matchup' + (wk > RW && hero?.round ? ' · ' + hero.round : '') : wk > RW && hero?.round ? hero.round : wk == LW ? 'Matchup of the week' : 'Closest finish', heroCaption: this.heroCaption(wk, hero),
      noTickets: parlays.length == 0 && !hasReq, noTicketsLine: 'No tickets in Week ' + wk + '.',
      hasRest: restSched.length > 0, restSched, restSub: restSched.length ? (restSched.length > 1 ? 'Weeks ' + restSched[0].w + '–' + restSched[restSched.length - 1].w : 'Week ' + restSched[0].w) + ' · regular season' : '',
      weekStatus, parlays: parlays.filter(x => group(x) == 0), parlaysMore: parlays.filter(x => group(x) > 0), hasParlays: parlays.length > 0, hasLedger: allParlays.length > 0, ledgerTiles, ledgerSub, ledgerOwners, hasLedgerRows: tailsReady && ledgerOwners.length > 0, hasPaper, paperLine, paperTix, paperOpen, paperExp: String(paperOpen), togglePaper, latestTaps, hasLatestTaps: latestTaps.length > 0,
      shareLedger: e => this.share('ledger', e), ledgerLabel: S.sharing == 'ledger' ? '…' : 'Image',
      linkLedger: e => this.shareLink(location.origin + '/s/ledger', '9FEAMG · Parlay ledger', e), shotLedger: `Parlay ledger · through week ${LW ?? NF}`,
      hasReq, reqForm, reqList, hasReqList: reqList.length > 0,
      // The live week before its first lines: the heading and when they're coming, so the Booth's
      // column isn't left blank on desktop.
      showBooth: boothOn, booth: boothLines, hasBooth: boothOn && (boothLines.length > 0 || hasWeek), boothCanShare: boothLines.length > 0,
      seasonSub, seasonTiles, standings, playoffLine: `Playoff line · top ${P} of ${MGR.length}`, oddsRows: titleRows || oddsRows, oddsSub, oddsTitle: titleRows ? 'Title odds' : 'Playoff odds', oddsH1: titleRows ? 'TITLE' : 'PLAYOFFS', oddsH2: titleRows ? 'FINAL' : 'BYE', oddsH3: titleRows ? 'KING' : 'TOILET', oddsHTip: 'Toilet Bowl King: loses the Week 17 Toilet Bowl and finishes 10th', poTapText: titleRows ? 'Tap a team for its next game and its odds by round.' : 'Tap a team for its scenario and what’s behind its number.', poHowSeason: !titleRows, poHowBracket: !!titleRows, poHow: !!S.poHow, poHowLabel: S.poHow ? 'Hide' : 'How this works', poHowTap: () => this.setState({ poHow: !this.state.poHow }), hasPoHow: !!titleRows || (oddsRows.length > 0 && !oddsDone), pic: pic || {}, hasPic: !!pic,
      heat, heatHead, heatColsM, heatColsD, heatMinM, heatMinD,
      team, teamPicker,
      draftInfo: D.draftInfo, draftToolUrl: D.draftToolUrl || '', hasDraftTool: !!D.draftToolUrl, draftOk: !draftMsg, draftMsg, draftFirsts, draftModes, draftChips, draftPicks, draftTitle, draftSub, isBoard, notBoard: !isBoard, boardHead, boardRows,
      wireSub: 'Adds, drops, trades and FAAB · through ' + shortDate(now), wireModes, activityLabel, wireSeason: txOk, showWirePts: seasonMode && ACQ.length > 0, wireMgrs, showWireMgrs: txOk, pickups, hasPickups: seasonMode && pickups.length > 0, pickupsSub: 'Points as a starter · through Week ' + boxWeeks, wireDays, wireMore, wireMoreLabel, wireToggle: () => this.setState({ wireAll: !S.wireAll }), noMoves, activity, wireRoast, wireBanner: boothOn || !txOk, faab, faabBudget: 'Waiver bid money left · $' + budget + ' to start', txOk,
      sheetOpen: !!S.sheet, sheet, closeSheet: () => this.setState({ sheet: null }),
      // Share buttons
      // The matchup link goes through /s/w5-andy-vs-pablo so chats show a picture of it (api/section.js).
      menuHero: this.shareMenu('This matchup', e => this.shareLink(location.origin + (hero ? `/s/w${S.week}-${teamSlug(hero.a.m)}-vs-${teamSlug(hero.b.m)}` : '/#w' + S.week), hero ? `9FEAMG · ${hero.a.m} vs ${hero.b.m}` : '9FEAMG · Week ' + S.week, e), e => this.share('hero', e)),
      // Season jump chips, like Gameday's (Matt, Nov 15, 2026).
      // Phones: Season's three views (the sections are all on the page; CSS shows the picked view's). Desktop shows everything.
      gdView: S.gdView || 'Matchups',
      gdViews: ['Matchups', 'Parlays'].map(v => { const on = v == (S.gdView || 'Matchups');
        return { label: v, on: String(on), bg: on ? 'var(--ink)' : 'transparent', fg: on ? 'var(--bg)' : 'var(--muted)', pick: () => { this.setState({ gdView: v }); if (window.scrollY > 160) window.scrollTo(0, 160); } }; }),
      seasonView: S.seasonView || SV0(),
      seasonViews: ['Standings', 'Playoffs', 'Stats'].map(v => { const on = v == (S.seasonView || SV0());
        return { label: v, on: String(on), bg: on ? 'var(--ink)' : 'transparent', fg: on ? 'var(--bg)' : 'var(--muted)', pick: () => { this.setState({ seasonView: v }); if (window.scrollY > 160) window.scrollTo(0, 160); } }; }),
      // Desktop view strip under the top bar (Matt, Nov 17, 2026): the current tab's views, one style everywhere.
      subViews: (S.tab == 'Gameday' ? ['Matchups', 'Parlays'].map(v => [v, v == (S.gdView || 'Matchups'), () => this.setState({ gdView: v })])
        : S.tab == 'Season' ? ['Standings', 'Playoffs', 'Stats'].map(v => [v, v == (S.seasonView || SV0()), () => this.setState({ seasonView: v })])
        : S.tab == 'Wire' ? ['This week', 'Season'].map(v => [v, v == (S.wire || 'This week'), () => this.setState({ wire: v })])
        : S.tab == 'Awards' ? ['Awards', 'All-time'].map(v => [v, v == (S.histView || 'Awards'), () => this.setState({ histView: v })]) : [])
        .map(([label, on, set]) => ({ label, cls: on ? 'sub-i on' : 'sub-i', cur: on ? 'page' : 'false', pick: () => { set(); if (window.scrollY > 0) window.scrollTo(0, 0); } })),
      hasSubViews: ['Gameday', 'Season', 'Wire', 'Awards'].includes(S.tab),
      canBack: (S.navI || 0) > 0, backCls: (S.navI || 0) > 0 ? 'hdr has-back' : 'hdr', goBack: () => history.back(),
      seasonJumps: [['Standings', 'standings'], ['Playoffs', 'odds'], ['Power', 'power'], ['Luck', 'luck'], ['Bench', 'bench'], ['Point sources', 'src'], ['Weekly scores', 'weekly']].map(([label, id]) => ({ label, go: () => this.jump(id) })),
      // Season awards: the link (/s/awards, its own preview card) or an image of the page.
      menuTrophy: this.shareMenu('Season awards · Trophy case', e => this.shareLink(location.origin + '/s/awards-trophy', '9FEAMG · Season awards · Trophy case', e), e => this.share('aw-trophy', e)),
      // History (Matt, Dec 19, 2026): the link and the image are the section or year on screen, from /s/history-….
      menuHist: (() => { const n = histHash(S, this.hb, false).slice(1).replace(/^history-years$/, 'history'), t = n == 'history' ? 'League history' : /\d{4}$/.test(n) ? n.slice(-4) + ' season' : 'League history · ' + hSec;
        return this.shareMenu(t, e => this.shareLink(location.origin + '/s/' + n, '9FEAMG · ' + t, e), e => this.histImg(n, e)); })(),
      menuAwards: this.shareMenu('Season awards', e => this.shareLink(location.origin + '/s/awards', '9FEAMG · Season awards', e), e => this.share('awards', e)),
      hasAwards: awardGroups.length > 0, shotAwards: `Season awards · through week ${NF}`,
      menuStandings: this.shareMenu('Standings', e => this.shareLink(location.origin + '/s/standings', '9FEAMG · Standings', e), e => this.share('standings', e)),
      menuOdds: this.shareMenu('Playoff odds', e => this.shareLink(location.origin + '/s/odds', '9FEAMG · Playoff odds', e), e => this.share('odds', e)),
      // Gameday's playoff sections share like the site's others: the section's link and an image of it.
      menuGdOdds: this.shareMenu('Title odds', e => this.shareLink(location.origin + '/s/odds', '9FEAMG · Title odds', e), e => this.share('gd-odds', e)),
      menuGdBracket: this.shareMenu('The bracket', e => this.shareLink(location.origin + '/s/bracket', '9FEAMG · The bracket', e), e => this.share('gd-bracket', e)),
      shotGdBracket: `The bracket · Week ${S.week ?? LW}${LIVE_STARTED ? ' live' : ''} · 9feamg.cloud`,
      menuBracket: this.shareMenu('Playoff picture', e => this.shareLink(location.origin + '/s/bracket', '9FEAMG · Playoff picture', e), e => this.share('bracket', e)),
      shotBracket: BR?.champion ? `Final · Champion: ${BR.champion}` : pic?.hasRounds ? 'The playoffs' : `If the season ended today · through week ${NF}`,
      menuPower: this.shareMenu('Power rankings', e => this.shareLink(location.origin + '/s/power', '9FEAMG · Power rankings', e), e => this.share('power', e)),
      menuTeam: this.shareMenu(S.team, e => this.shareLink(location.origin + '/s/team-' + teamSlug(S.team), '9FEAMG · ' + S.team, e), e => this.share('team', e)),
      // A team's lineup and schedule (Matt, Oct 31, 2026): images of those sections; the link is the team page.
      menuLineup: this.shareMenu(`${S.team} · Week ${lineupWeek} lineup`, e => this.shareLink(location.origin + '/s/team-' + teamSlug(S.team), '9FEAMG · ' + S.team, e), e => this.share('lineup', e)),
      menuSchedule: this.shareMenu(`${S.team} · schedule`, e => this.shareLink(location.origin + '/s/team-' + teamSlug(S.team), '9FEAMG · ' + S.team, e), e => this.share('schedule', e)),
      shotLineup: [tm, rt?.team].filter(Boolean).join(' · '),
      // The team page's newer sections share too (Matt, Nov 16, 2026); their links go to the team page.
      ...Object.fromEntries([['menuTeamAwards', 'awards', 'tm-awards', 'awards'], ['menuTeamChart', 'week by week', 'tm-chart', 'weeks'], ['menuTeamH2h', 'head-to-head', 'tm-h2h', 'h2h']].map(([k, label, shot, sec]) =>
        [k, this.shareMenu(`${S.team} · ${label}`, e => this.shareLink(location.origin + '/s/team-' + teamSlug(S.team) + '-' + sec, '9FEAMG · ' + S.team + ' · ' + label, e), e => this.share(shot, e))])),
      shotTeamAwards: `${tm} · awards · through week ${NF}`, shotTeamChart: `${tm} · ${s.w}–${s.l}, ${ord(place)} · through week ${NF}`, shotTeamH2h: `${tm} · head-to-head · through week ${NF}`,
      shotSchedule: `${tm} · ${s.w}–${s.l}, ${ord(place)} · through week ${NF}`,
      // Wire: the view on screen (this fantasy week or the season), as a link preview or an image.
      menuWire: this.shareMenu(seasonMode ? 'Wire · season' : 'Wire · Week ' + wireWk, e => this.shareLink(location.origin + (seasonMode ? '/s/wire-season' : '/s/wire-week'), seasonMode ? '9FEAMG · Wire · season' : '9FEAMG · Wire · Week ' + wireWk, e), e => this.share('wire', e)),
      shotWire: seasonMode ? 'Wire · season' : 'Wire · Week ' + wireWk,
      // The share image (Matt, Nov 16, 2026), in the awards style: adds in two columns of five, and in Season
      // the best pickups beside FAAB left.
      wireKick: seasonMode ? 'Wire · season · through Week ' + boxWeeks : 'Wire · Week ' + wireWk,
      wireActA: activity.slice(0, 5), wireActB: activity.slice(5), wirePtsHead: seasonMode && ACQ.length ? 'PTS' : '',
      wireShotSide: seasonMode,
      // The Booth: an image of each matchup's newest line (earlier stages stay off the image).
      boothNote: (boothWaiting ? boothEmpty : BOOTH_NOTE[boothSet[0]] || '') + (PICKS.w + PICKS.l && !pundits.show ? ` The Booth’s picks: ${PICKS.w}–${PICKS.l} this season.` : ''), hasBoothSets: true, pundits, hasPundits: pundits.show,
      boothSets: boothAll.map(([label, l]) => ({ label, on: String(label == boothSet[0]), bg: label == boothSet[0] ? 'var(--ink)' : 'transparent', fg: label == boothSet[0] ? 'var(--bg)' : 'var(--muted)', op: l.length || label == boothSet[0] ? 1 : 0.45,
        pick: () => this.setState({ boothSet: { ...this.state.boothSet, [wk]: label } }) })),
      boothShotLabel: `The Booth · Week ${wk} · ${boothSet[0]}`,
      menuBooth: this.shareMenu('The Booth · Week ' + wk, e => this.shareLink(location.origin + '/s/booth', '9FEAMG · The Booth', e), e => this.share('booth', e)),
      menuLedger: this.shareMenu('Parlay ledger', e => this.shareLink(location.origin + '/s/ledger', '9FEAMG · Parlay ledger', e), e => this.share('ledger', e)),
      ...Object.fromEntries([['Pfpa', 'pfpa', 'Points for vs against'], ['Luck', 'luck', 'Luck'], ['Xw', 'xw', 'Expected wins'], ['Bench', 'bench', 'Points left on bench'], ['Src', 'src', 'Where the points come from']].map(([k, id, title]) =>
        ['menu' + k, this.shareMenu(title, e => this.shareLink(location.origin + '/s/' + id, '9FEAMG · ' + title, e), e => this.share(id, e))])),
      shareHero: e => this.share('hero', e), shareStandings: e => this.share('standings', e), shareTeam: e => this.share('team', e),
      shareLabel: { hero: S.sharing == 'hero' ? '…' : 'Image', standings: S.sharing == 'standings' ? '…' : 'Image', team: S.sharing == 'team' ? '…' : 'Image' },
      hasRecap, recap, recapTitle: `Week ${wk} · ${isFinal ? 'Final' : LIVE_STARTED ? 'Live' : 'Preview'}`, recapBar: isFinal ? 'Week recap · scores + Booth' : LIVE_STARTED ? 'Live week · scores + Booth' : 'Week preview · projections + Booth', shareRecap: e => this.share('recap', e), recapLabel: S.sharing == 'recap' ? '…' : 'Image',
      // "What's this?" opens the explainer under the Expected wins chart: one real week, worked through.
      howTo: () => { const open = !this.state.xwHelp; this.setState(open ? { xwHelp: open, seasonView: 'Stats' } : { xwHelp: open }); if (open) setTimeout(() => document.getElementById('xw')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); },
      xwHelp: !!S.xwHelp, xwHelpLabel: S.xwHelp ? 'Hide' : 'What’s this?', xwExample: xwWeek(),
      // "How the odds work" under the live week's matchup cards.
      hasOddsHelp: wk == LW && !!LIVE, oddsHelp: !!S.oddsHelp, oddsHelpLabel: S.oddsHelp ? 'Hide' : 'How the odds work', oddsHow: () => this.setState({ oddsHelp: !this.state.oddsHelp }),
      powerRows, hasPower: powerRows.length > 0, powerCols, hasTri: !!triRank, triHead, triEditor, hasTriEditor: triEditor.show, triEditing: !!triEditor.open, triNotEditing: triEditor.show && !triEditor.open, triFlag: triRank ? '1' : '0', powerSub: `Through week ${NF}` + (triRank ? ` · ${triHead} = ${triBy}’s rankings (▲ ${triBy} has them higher, ▼ lower)` : ''), sharePower: e => this.share('power', e), powerLabel: S.sharing == 'power' ? '…' : 'Image',
      linkPower: e => this.shareLink(location.origin + '/#power', '9FEAMG · Power rankings', e), shotPower: `Power rankings · through week ${NF}`,
      // Season charts: a link to the chart and an image of it.
      ...Object.fromEntries([['Pfpa', 'pfpa', 'Points for vs against'], ['Luck', 'luck', 'Luck'], ['Xw', 'xw', 'Expected wins'], ['Bench', 'bench', 'Points left on bench'], ['Src', 'src', 'Where the points come from']].flatMap(([k, id, title]) => [
        // Links go through /s/<chart> so chats show a preview image of the chart (api/section.js).
        ['link' + k, e => this.shareLink(location.origin + '/s/' + id, '9FEAMG · ' + title, e)], ['shot' + k, e => this.share(id, e)],
        ['shotLabel' + k, S.sharing == id ? '…' : 'Image'], ['shotNote' + k, `${title} · through week ${NF}`]])),
      linkHero: e => this.shareLink(location.origin + '/#w' + S.week, '9FEAMG · Week ' + S.week, e),
      linkStandings: e => this.shareLink(location.origin + '/#season', '9FEAMG · Standings', e),
      linkTeam: e => this.shareLink(location.origin + '/#team-' + teamSlug(S.team), '9FEAMG · ' + S.team, e),
      shotHero: `Week ${wk} · ${wk == LW ? (LIVE_STARTED ? 'Live' : 'Preview') : 'Final'}`, shotStandings: `Standings · through week ${NF}`, shotOdds: titleRows ? `Title odds${BO.now.live ? ' · Week ' + LW + (LIVE_STARTED ? ' live' : ' preview') : ''}` : `Playoff odds · through week ${NF}${OD?.now?.live ? ' + Week ' + LW + ' projections' : ''}`, shotTeam: `${tm} · through week ${NF}`,
      toastOn: !!S.toast, toastText: S.toast?.text ?? '', toastAct: !!S.toast?.file,
      toastDo: () => { const f = S.toast?.file; this.setState({ toast: null }); if (f) navigator.share({ files: [f] }).catch(() => {}); }
    };
  }
}
