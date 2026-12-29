// /s/<chart> (rewritten here by vercel.json) for the Season charts (luck, bench, pfpa), the
// Gameday parlay ledger (ledger), matchups (w5-andy-vs-pablo), standings, power, odds, team-<name>
// and a week's Gameday (w5).
// The answer is a page whose Open Graph tags point at a 1200x630 image of the chart (this same
// function with &img=1). Known preview bots get just that; anyone else gets the tags and is sent
// on to the chart on the site (/#<chart>) by a script in the page (goTo in _parlays.js).
// Numbers come from the live data/season.js and box scores, so the image is always current.
import { loadSeason, escapeHtml, hash, anchorFor, describe, BOTS, goTo } from './_parlays.js';
import { readJson, readData, dataOrigin } from './_yahoo.js';
import { seasonStats, loadBox, powerRanks } from './_stats.js';
import { loadTx, wireOf } from './_wire.js';
import { weekStarted, lineupIssues, playoffOdds, oddsBase, oddsPct, pickChip, seasonAwards, awardCount, awardHeadline, raceText, matchupOdds, bracketOdds, bracketPlan, pairOdds, pointSources, liveRosters, faabOf, roastOf, playoffBracket, byStandings, paRankLabel, spreadDots, scatterPad, historyBook } from './_shared.js';
import { C, F, h, fonts, mgrColor, ImageResponse } from './_ogkit.js';

const CHARTS = { luck: 'Luck', xw: 'Expected wins', src: 'Where the points come from', bench: 'Points left on bench', pfpa: 'Points for vs against', ledger: 'Parlay ledger' };
const f1 = n => n.toFixed(1), f2 = n => n.toFixed(2);
const money = n => (n < 0 ? '−' : n > 0 ? '+' : '') + '$' + Math.abs(n).toFixed(2);
const moneyCol = n => n > 0 ? C.pos : n < 0 ? C.neg : C.muted;
const sgn = n => n > 0 ? '+' + f2(n) : n < 0 ? '−' + f2(-n) : '0.00';

// The parlay ledger, counted like the site: each manager who placed or tailed a ticket (placedBy,
// tailers, "I'm on it" taps, minus "Didn't bet" passes) is one $10 bet; the rest is paper.
async function ledgerOf(season) {
  const all = { w: 0, l: 0, open: 0, net: 0 }, paper = { w: 0, l: 0, open: 0 }, by = {};
  for (const [week, list] of Object.entries(season.parlays || {})) {
    let t = null;
    try { t = await readJson(`tails/w${week}.json`); } catch { /* none saved */ }
    for (const p of list) {
      const slug = anchorFor(week, p), d = describe(week, p), k = d.status == 'CASHED' ? 'w' : d.status == 'BUSTED' ? 'l' : 'open';
      const passes = t?.passes?.[slug] || [];
      const who = [...new Set([...(p.placedBy || []), ...(p.tailers || []), ...(t?.tails?.[slug] || [])])].filter(m => !passes.includes(m));
      if (!who.length) { paper[k]++; continue; }
      const won = k == 'w' ? (d.payout ? +d.payout - 10 : 0) : k == 'l' ? -10 : 0;
      for (const m of who) {
        const o = by[m] ??= { m, w: 0, l: 0, open: 0, net: 0 };
        o[k]++; all[k]++; o.net += won; all.net += won;
      }
    }
  }
  return { all, paper, rows: Object.values(by).sort((a, b) => b.net - a.net || b.w - a.w || a.l - b.l) };
}

function ledgerCard(L, st) {
  const look = Object.fromEntries(st.rows.map(r => [r.m, r]));
  const tile = (label, value, color) => h('div', { flexDirection: 'column', padding: '16px 22px', borderRadius: 18, background: C.surface2 },
    h('div', { fontFamily: F.mono, fontSize: 18, fontWeight: 600, letterSpacing: 3, color: C.muted }, label),
    h('div', { fontFamily: F.display, fontSize: 64, fontWeight: 900, lineHeight: 1, marginTop: 8, color }, value));
  const rows = L.rows.slice(0, 8);
  return h('div', { gap: 40, marginTop: 26 },
    h('div', { flexDirection: 'column', gap: 12, width: 300 },
      tile('RECORD', `${L.all.w}–${L.all.l}`, C.ink), tile('NET', money(L.all.net), moneyCol(L.all.net)), tile('OPEN', String(L.all.open), C.ink)),
    h('div', { flexDirection: 'column', flex: 1 },
      rows.map(o => h('div', { alignItems: 'center', height: 46, borderTop: `2px solid ${C.line}` },
        h('div', { width: 34, height: 34, borderRadius: 999, background: look[o.m] ? mgrColor(look[o.m].hue) : C.muted, alignItems: 'center', justifyContent: 'center', fontFamily: F.display, fontSize: 15, fontWeight: 900, color: C.onAccent }, look[o.m]?.init || o.m.slice(0, 2).toUpperCase()),
        h('div', { flex: 1, marginLeft: 14, fontFamily: F.sans, fontSize: 26, fontWeight: 600, color: C.ink }, o.m),
        h('div', { width: 170, justifyContent: 'flex-end', fontFamily: F.mono, fontSize: 22, fontWeight: 600, color: C.muted }, `${o.w}–${o.l}` + (o.open ? ` · ${o.open} open` : '')),
        h('div', { width: 150, justifyContent: 'flex-end', fontFamily: F.mono, fontSize: 24, fontWeight: 600, color: moneyCol(o.net) }, money(o.net)))),
      rows.length ? null : h('div', { fontFamily: F.sans, fontSize: 26, color: C.muted, paddingTop: 12 }, 'Nobody has bet a ticket yet.'),
      L.paper.w + L.paper.l + L.paper.open ? h('div', { justifyContent: 'space-between', paddingTop: 12, borderTop: `2px dashed ${C.line}`, fontFamily: F.mono, fontSize: 18, fontWeight: 600, letterSpacing: 2, color: C.muted },
        h('div', {}, 'PAPER · NOBODY BET THESE'), h('div', {}, `${L.paper.w}–${L.paper.l}` + (L.paper.open ? ` · ${L.paper.open} open` : ''))) : null));
}

// One line for the chat preview text.
function summary(name, st, L) {
  if (name == 'ledger') {
    const bets = L.all.w + L.all.l + L.all.open, best = L.rows[0];
    return `${L.all.w}–${L.all.l} on ${bets} ${bets == 1 ? 'bet' : 'bets'}, ${money(L.all.net)} at $10 each.` + (best ? ` Best: ${best.m}, ${money(best.net)}.` : '') + (L.all.open ? ` ${L.all.open} still open.` : '');
  }
  const r = st.rows;
  if (name == 'luck') { const s = [...r].sort((a, b) => b.luck - a.luck); return `Luckiest: ${s[0].m} ${sgn(s[0].luck)}. Unluckiest: ${s.at(-1).m} ${sgn(s.at(-1).luck)}. Luck = real wins minus expected wins.`; }
  if (name == 'xw') { const s = [...r].sort((a, b) => b.xw - a.xw); return `Most expected wins: ${s[0].m} ${s[0].xw.toFixed(2)} (${s[0].w} real). Fewest: ${s.at(-1).m} ${s.at(-1).xw.toFixed(2)} (${s.at(-1).w} real). xW counts every team you outscored each week.`; }
  if (name == 'src') { const s = st.src || [], p = x => Math.round(x.wirePct * 100) + '%'; return s.length ? `Most built off the wire (not counting K/DEF streams): ${s[0].m}, ${p(s[0])} of started points. Most from the draft: ${s.at(-1).m}, ${p(s.at(-1))} from the wire.` : ''; }
  if (name == 'bench') { const s = [...r].sort((a, b) => (b.max - b.pf) - (a.max - a.pf)); return `Most left on the bench: ${s[0].m}, ${f1(s[0].max - s[0].pf)}. Least: ${s.at(-1).m}, ${f1(s.at(-1).max - s.at(-1).pf)}.`; }
  const pf = [...r].sort((a, b) => b.pf - a.pf)[0], pa = [...r].sort((a, b) => b.pa - a.pa)[0];
  return `Most points for: ${pf.m}, ${f1(pf.pf)}. Most points against: ${pa.m}, ${f1(pa.pa)}.`;
}

// Header shared by all of them: kicker, big title, a note on the right.
const header = (title, note, NF, kicker = 'SEASON') => h('div', { justifyContent: 'space-between', alignItems: 'flex-end' },
  h('div', { flexDirection: 'column' },
    h('div', { fontFamily: F.mono, fontSize: 22, fontWeight: 600, letterSpacing: 4, color: C.accentInk }, `${kicker} · THROUGH WEEK ${NF}`),
  // A long title (Where the points come from) drops a size so the legend still fits beside it.
    h('div', { fontFamily: F.display, fontSize: title.length > 22 ? 56 : 76, fontWeight: 900, lineHeight: 1, marginTop: 10, textTransform: 'uppercase', color: C.ink }, title)),
  note);

// Season previews put the section in a white panel, like the share images and the awards (Matt, Nov 16, 2026).
const panel = (body, bottom = 14) => h('div', { flexDirection: 'column', marginTop: 16, padding: `2px 22px ${bottom}px`, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16 }, body);
const nameCell = m => h('div', { width: 150, fontFamily: F.sans, fontSize: 25, fontWeight: 600, color: C.ink }, m);

function luckChart(st) {
  const rows = [...st.rows].sort((a, b) => b.luck - a.luck), max = Math.max(0.01, ...rows.map(r => Math.abs(r.luck)));
  return h('div', { flexDirection: 'column', gap: 7, marginTop: 22 }, rows.map(r => h('div', { alignItems: 'center', height: 32 },
    nameCell(r.m),
    h('div', { flex: 1, height: 26, justifyContent: 'flex-end', borderRight: `2px solid ${C.muted}` },
      r.luck < 0 ? h('div', { width: `${-r.luck / max * 100}%`, height: '100%', background: C.neg, borderRadius: '6px 0 0 6px' }) : null),
    h('div', { flex: 1, height: 26 },
      r.luck > 0 ? h('div', { width: `${r.luck / max * 100}%`, height: '100%', background: C.pos, borderRadius: '0 6px 6px 0' }) : null),
    h('div', { width: 120, justifyContent: 'flex-end', fontFamily: F.mono, fontSize: 24, fontWeight: 600, color: r.luck > 0 ? C.pos : r.luck < 0 ? C.neg : C.muted }, sgn(r.luck)))));
}

// Expected wins: hollow dot at xW, solid dot at real wins, the line between them is the luck.
function xwChart(st) {
  const rows = [...st.rows].sort((a, b) => b.xw - a.xw || b.w - a.w), N = Math.max(1, st.NF), at = v => `${v / N * 100}%`;
  return h('div', { flexDirection: 'column', gap: 7, marginTop: 22 }, rows.map(r => h('div', { alignItems: 'center', height: 32 },
    nameCell(r.m),
    h('div', { flex: 1, height: 26, position: 'relative', margin: '0 14px' },
      h('div', { position: 'absolute', left: 0, right: 0, top: 12, height: 3, background: C.line }),
      h('div', { position: 'absolute', left: at(Math.min(r.w, r.xw)), width: at(Math.abs(r.w - r.xw)), top: 10, height: 7, borderRadius: 4, background: r.luck > 0 ? C.pos : r.luck < 0 ? C.neg : C.muted }),
      h('div', { position: 'absolute', left: at(r.xw), top: 3, width: 20, height: 20, marginLeft: -10, borderRadius: 999, border: `4px solid ${C.ink}`, background: C.bg }),
      h('div', { position: 'absolute', left: at(r.w), top: 4, width: 18, height: 18, marginLeft: -9, borderRadius: 999, background: C.ink })),
    h('div', { width: 120, justifyContent: 'flex-end', fontFamily: F.mono, fontSize: 24, fontWeight: 600, color: C.ink }, r.xw.toFixed(2)))));
}

// Where the points come from: each team's started points, draft (ink), wire (accent) and trades (muted).
function srcChart(st) {
  return h('div', { flexDirection: 'column', gap: 7, marginTop: 22 }, (st.src || []).map(r => h('div', { alignItems: 'center', height: 32 },
    nameCell(r.m),
    h('div', { flex: 1, height: 26, gap: 3, borderRadius: 6, overflow: 'hidden' },
      h('div', { width: `${r.draft / r.total * 100}%`, height: '100%', background: C.ink }),
      h('div', { width: `${r.wire / r.total * 100}%`, height: '100%', background: C.accent }),
      r.stream ? h('div', { width: `${r.stream / r.total * 100}%`, height: '100%', backgroundImage: `repeating-linear-gradient(135deg, ${C.accent} 0px, ${C.accent} 6px, ${C.surface2} 6px, ${C.surface2} 12px)` }) : null,
      r.trade ? h('div', { width: `${r.trade / r.total * 100}%`, height: '100%', background: C.muted }) : null),
    h('div', { width: 120, justifyContent: 'flex-end', fontFamily: F.mono, fontSize: 24, fontWeight: 600, color: C.accentInk }, Math.round(r.wirePct * 100) + '%'))));
}

function benchChart(st) {
  const rows = [...st.rows].sort((a, b) => (b.max - b.pf) - (a.max - a.pf)), top = Math.max(...rows.map(r => r.max));
  return h('div', { flexDirection: 'column', gap: 7, marginTop: 22 }, rows.map(r => h('div', { alignItems: 'center', height: 32 },
    nameCell(r.m),
    h('div', { flex: 1, height: 26, borderRadius: 6, overflow: 'hidden', background: C.surface2 },
      h('div', { width: `${r.pf / top * 100}%`, height: '100%', background: C.muted }),
      h('div', { width: `${(r.max - r.pf) / top * 100}%`, height: '100%', backgroundImage: `repeating-linear-gradient(135deg, ${C.accent} 0px, ${C.accent} 6px, transparent 6px, transparent 12px)` })),
    h('div', { width: 120, justifyContent: 'flex-end', fontFamily: F.mono, fontSize: 24, fontWeight: 600, color: C.accentInk }, f1(r.max - r.pf)))));
}

function pfpaChart(st) {
  const r = st.rows, pfs = r.map(x => x.pf), pas = r.map(x => x.pa);
  const x0 = Math.floor(Math.min(...pfs) / 10) * 10 - 5, x1 = Math.ceil(Math.max(...pfs) / 10) * 10 + 5;
  const W = 960, H = 360, D = 50, avg = a => a.reduce((s, v) => s + v, 0) / a.length;
  // Room above and below keeps the top and bottom dots clear of the corner labels (16px type, 10px
  // in from the edges): the label, half the dot (or its lower half and the luck number) and a gap.
  const keepTop = (10 + 20 + D / 2 + 4) / H, keepBottom = (10 + 20 + D / 2 + 20 + 4) / H;
  const paLo = Math.floor(Math.min(...pas) / 10) * 10, paHi = Math.ceil(Math.max(...pas) / 10) * 10, yPad = scatterPad(paHi - paLo, keepBottom);
  const y0 = paLo - yPad, y1 = paHi + yPad;
  // Nudge overlapping dots apart, as the site does (up and down, room for the luck number under each dot).
  const pts = spreadDots(r.map(x => ({ x: (x.pf - x0) / (x1 - x0), y: (y1 - x.pa) / (y1 - y0) })), (D + 6) / W, (D + 26) / H,
    { xSpan: (12 + 225 + D / 2 + 6) / W, top: keepTop, bottom: keepBottom });
  const clamp = v => Math.min(0.96, Math.max(0.04, v));
  const corner = (text, color, pos) => h('div', { position: 'absolute', ...pos, fontFamily: F.mono, fontSize: 16, fontWeight: 600, letterSpacing: 2, color }, text);
  const axis = (text, pos) => h('div', { position: 'absolute', ...pos, fontFamily: F.mono, fontSize: 16, fontWeight: 600, color: C.muted }, text);
  return h('div', { position: 'relative', width: W, height: H, marginTop: 26, marginLeft: 60, borderLeft: `2px solid ${C.line}`, borderBottom: `2px solid ${C.line}` },
    h('div', { position: 'absolute', left: `${(avg(pfs) - x0) / (x1 - x0) * 100}%`, top: 0, bottom: 0, borderLeft: `2px dashed ${C.line}` }),
    h('div', { position: 'absolute', top: `${(y1 - avg(pas)) / (y1 - y0) * 100}%`, left: 0, right: 0, borderTop: `2px dashed ${C.line}` }),
    corner('BAD, TOUGH SCHEDULE', C.muted, { left: 12, top: 10 }), corner('GOOD, TOUGH SCHEDULE', C.muted, { right: 12, top: 10 }),
    corner('BAD, EASY SCHEDULE', C.muted, { left: 12, bottom: 10 }), corner('GOOD, EASY SCHEDULE', C.muted, { right: 12, bottom: 10 }),
    axis(String(y1), { left: -56, top: -4 }), axis(String(y0), { left: -56, bottom: -4 }), axis('PA ↑', { left: -56, top: H / 2 - 10 }),
    axis(String(x0), { left: -4, bottom: -28 }), axis(String(x1), { right: -4, bottom: -28 }), axis('PF →', { left: W / 2 - 20, bottom: -28 }),
    // Ring and small number = luck (W − xW), the same as the Luck chart.
    // Numbers go in after every dot so no dot covers one.
    r.map((x, i) => h('div', { position: 'absolute', left: clamp(pts[i].x) * W - D / 2, top: clamp(pts[i].y) * H - D / 2, width: D, height: D, borderRadius: 999, border: `4px solid ${x.luck > 0 ? C.pos : x.luck < 0 ? C.neg : C.muted}`, background: mgrColor(x.hue), alignItems: 'center', justifyContent: 'center', fontFamily: F.display, fontSize: x.init.length > 2 ? 17 : 21, fontWeight: 900, color: C.onAccent }, x.init)),
    r.map((x, i) => h('div', { position: 'absolute', left: clamp(pts[i].x) * W - D / 2 - 16, top: clamp(pts[i].y) * H + D / 2, width: D + 32, justifyContent: 'center' },
      h('div', { padding: '0 3px', borderRadius: 4, background: C.bg, fontFamily: F.mono, fontSize: 15, fontWeight: 600, color: x.luck > 0 ? C.pos : x.luck < 0 ? C.neg : C.muted }, sgn(x.luck)))));
}

async function image(name, st, L, LW) {
  const note = name == 'ledger' ? h('div', { fontFamily: F.mono, fontSize: 22, fontWeight: 600, color: C.muted, marginBottom: 8 }, '$10 a bet')
    : name == 'luck' ? h('div', { fontFamily: F.mono, fontSize: 22, fontWeight: 600, color: C.muted, marginBottom: 8 }, 'W − xW')
    : name == 'xw' ? h('div', { gap: 22, fontFamily: F.mono, fontSize: 20, fontWeight: 600, color: C.muted, marginBottom: 8 },
      h('div', { alignItems: 'center', gap: 8 }, h('div', { width: 18, height: 18, borderRadius: 999, border: `4px solid ${C.ink}` }), 'xW'),
      h('div', { alignItems: 'center', gap: 8 }, h('div', { width: 18, height: 18, borderRadius: 999, background: C.ink }), 'Real wins'))
    : name == 'src' ? h('div', { gap: 14, fontFamily: F.mono, fontSize: 17, fontWeight: 600, color: C.muted, marginBottom: 8 },
      h('div', { alignItems: 'center', gap: 8 }, h('div', { width: 18, height: 18, borderRadius: 4, background: C.ink }), 'Draft'),
      h('div', { alignItems: 'center', gap: 8 }, h('div', { width: 18, height: 18, borderRadius: 4, background: C.accent }), 'Wire'),
      h('div', { alignItems: 'center', gap: 8 }, h('div', { width: 18, height: 18, borderRadius: 4, backgroundImage: `repeating-linear-gradient(135deg, ${C.accent} 0px, ${C.accent} 4px, ${C.surface2} 4px, ${C.surface2} 8px)` }), 'K/DEF'),
      (st.src || []).some(r => r.trade) ? h('div', { alignItems: 'center', gap: 8 }, h('div', { width: 18, height: 18, borderRadius: 4, background: C.muted }), 'Trades') : null)
    : name == 'bench' ? h('div', { gap: 22, fontFamily: F.mono, fontSize: 20, fontWeight: 600, color: C.muted, marginBottom: 8 },
      h('div', { alignItems: 'center', gap: 8 }, h('div', { width: 18, height: 18, borderRadius: 4, background: C.muted }), 'Scored'),
      h('div', { alignItems: 'center', gap: 8 }, h('div', { width: 18, height: 18, borderRadius: 4, background: C.accent }), 'Left on bench'))
    : h('div', { flexDirection: 'column', alignItems: 'flex-end', fontFamily: F.mono, fontSize: 20, fontWeight: 600, color: C.muted, marginBottom: 6 }, h('div', {}, 'Ring = luck (W − xW)'), h('div', {}, 'Dashed lines: league average'));
  const body = name == 'ledger' ? ledgerCard(L, st) : name == 'luck' ? luckChart(st) : name == 'xw' ? xwChart(st) : name == 'src' ? srcChart(st) : name == 'bench' ? benchChart(st) : pfpaChart(st);
  const card = h('div', { width: '100%', height: '100%', flexDirection: 'column', background: C.bg, padding: '40px 64px 0', position: 'relative' },
    name == 'ledger' ? header(CHARTS[name], note, LW, 'PARLAYS') : header(CHARTS[name], note, st.NF), name == 'ledger' ? body : panel(body, name == 'pfpa' ? 36 : 14),
    h('div', { position: 'absolute', right: 64, top: 40, alignItems: 'flex-end', gap: 4 },
      h('div', { fontFamily: F.display, fontSize: 40, fontWeight: 900, lineHeight: 1, color: C.ink }, '9FEAMG'),
      h('div', { width: 10, height: 10, background: C.accent, marginBottom: 5 })),
    h('div', { position: 'absolute', left: 0, right: 0, bottom: 0, height: 10, background: C.accent }));
  return new ImageResponse(card, { width: 1200, height: 630, fonts: await fonts(), headers: { 'cache-control': 'public, max-age=300, s-maxage=300' } });
}

// ---- Matchup previews: /s/w5-andy-vs-pablo (the Gameday "Your matchup" card's Share link) ----
const slugOf = m => m.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const SHIELD = 'M24 2.5 L42.5 8 V22.5 C42.5 34 34.5 41.5 24 46 C13.5 41.5 5.5 34 5.5 22.5 V8 Z';
const crest = (mg, size) => h('div', { position: 'relative', width: size, height: size, alignItems: 'center', justifyContent: 'center' },
  { type: 'svg', props: { width: size, height: size, viewBox: '0 0 48 48', style: { position: 'absolute', left: 0, top: 0 }, children: { type: 'path', props: { d: SHIELD, fill: mgrColor(mg.hue) } } } },
  h('div', { fontFamily: F.display, fontSize: Math.round(size * (mg.init.length > 2 ? 0.3 : 0.38)), fontWeight: 900, color: C.onAccent, marginTop: -Math.round(size * 0.04) }, mg.init));

// Everything one matchup card shows, from data/season.js: live projections for the live week,
// final scores for a finished one.
// One short lineup alert per team for the live week, from api/_shared.js (the site's own rules):
// empty slots and starters on bye until the week's last kickoff, a starter listed Out until his game.
// It shows under the team's own row, so it has no name; og:description adds it.
function lineupAlert(season, rosters, m, wk) {
  const team = rosters?.teams?.find(t => t.name == m);
  if (!team || season.live?.week != wk) return '';
  const { bye, out, empty } = lineupIssues(season, team.players.filter(p => p.slot == 'starter'), wk, season.live.playerPoints || {});
  const bits = [], slots = empty.map(k => k == 'WRT' ? 'FLEX' : k);
  if (slots.length) bits.push(slots.length == 1 ? `Empty ${slots[0]} slot` : `${slots.length} empty slots (${[...new Set(slots)].join(', ')})`);
  if (bye.length) bits.push(bye.length == 1 ? `${bye[0].pos == 'DEF' ? bye[0].name + ' defense' : bye[0].name} on bye` : `${bye.length} starters on bye`);
  if (out.length) bits.push(out.length == 1 ? `${out[0].name} listed Out` : `${out.length} starters listed Out`);
  return bits.join(' · ');
}

// A finished week's score: the regular season's, or a playoff week's from Yahoo (season.playoffs). null until it's final.
const finalOf = (season, m, wk) => season.playoffs?.scores?.[wk]?.[m] ?? season.scores[m]?.[wk - 1] ?? null;
function matchupOf(season, st, wk, aSlug, bSlug, rosters) {
  const mgs = season.managers, find = s => mgs.find(x => slugOf(x.m) == s);
  const A = find(aSlug), B = find(bSlug);
  if (!A || !B || !(season.schedule?.[wk] || []).some(p => p.includes(A.m) && p.includes(B.m))) return null;
  const live = season.live?.week == wk;
  if (!live && [A.m, B.m].some(m => finalOf(season, m, wk) == null)) return null;
  const order = [...st.rows].sort((x, y) => y.w - x.w || y.pf - x.pf), place = m => order.findIndex(r => r.m == m) + 1;
  const ord = n => n + (n % 10 == 1 && n % 100 != 11 ? 'st' : n % 10 == 2 && n % 100 != 12 ? 'nd' : n % 10 == 3 && n % 100 != 13 ? 'rd' : 'th');
  const side = mg => {
    const r = st.rows.find(x => x.m == mg.m);
    const [now, proj] = live ? (season.live.scores?.[mg.m] || [0, 0]) : [null, finalOf(season, mg.m, wk)];
    return { ...mg, rec: `${r.w}–${r.l} · ${ord(place(mg.m))}`, now, score: proj, alert: lineupAlert(season, rosters, mg.m, wk) };
  };
  const a = side(A), b = side(B), lead = a.score == b.score ? null : a.score > b.score ? a : b, gap = Math.abs(a.score - b.score);
  // Like the site's card: live, the gray chip is the site's own win odds (matchupOdds) and the Booth chip
  // names the pick alone; a final week grades the pick ✓ or ✗.
  const o = live ? (matchupOdds(season, rosters) || []).find(x => [x.a, x.b].includes(A.m)) : null;
  const pA = o ? (o.a == A.m ? o.pa : 1 - o.pa) : null, fav = pA == null ? null : pA >= 0.5 ? A.m : B.m;
  const chip = fav ? `Odds: ${fav} ${oddsPct(Math.max(pA, 1 - pA))} to win`
    : lead ? (live ? `${lead.m} +${gap.toFixed(2)} proj` : `${lead.m} won by ${gap.toFixed(2)}`) : live ? 'Even on projection' : 'Tied';
  const pi = (season.schedule[wk] || []).findIndex(p => p.includes(A.m) && p.includes(B.m)), pk = season.boothPicks?.[wk]?.[pi];
  const winner = live || !lead ? null : lead.m;
  const started = !live || Object.values(season.live?.scores || {}).some(s => s[0] > 0);
  const pick = !pk ? '' : pickChip(season, wk, pk[0], started) + (!live ? (winner == pk[0] ? ' ✓' : ' ✗') : '');
  const pickColor = !pk || live ? C.accentInk : winner == pk[0] ? C.pos : C.neg;
  // A finished week shows its recap line; otherwise the preview, labelled with the day it was
  // written so its projections don't read as a mistake next to the live numbers.
  const recap = !live && (season.booth?.[wk] || []).find(l => l && (l[0] == A.m || l[0] == B.m));
  // The Post-SNF line (Sunday, after the night game) is newer than the preview, so it wins.
  const snf = (season.boothSnf?.[wk] || []).find(l => l && (l[0] == A.m || l[0] == B.m));
  const pre = snf || (season.boothPreview?.[wk] || []).find(l => l && (l[0] == A.m || l[0] == B.m));
  const line = recap || pre, booth = line ? line[1] + (line[3] == 'claude' ? ' *' : '') : '';
  const preAt = pre?.[2] || (!snf && season.boothPreviewAt?.[wk] ? season.boothPreviewAt[wk] + 'T12:00:00-05:00' : null);
  const preDay = preAt ? new Date(preAt).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/Chicago' }) : '';
  const boothLabel = !booth ? '' : recap ? 'The Booth' : (snf ? 'Booth · Post-SNF' : 'Booth preview') + (preDay && !snf ? ' · ' + preDay : '');
  const asOf = live && season.live.asOf ? new Date(season.live.asOf).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }).replace(',', '') : '';
  const early = live && !kickedOff(season);
  return { wk, live, early, a, b, chip, pick, pickColor, booth, boothLabel, asOf };
}

// The pick's ✓ or ✗, drawn: the image fonts don't have either character (they came out as empty boxes).
const mark = (ok, color) => ({ type: 'svg', props: { width: 22, height: 22, viewBox: '0 0 24 24', style: { marginLeft: 12, alignSelf: 'center' }, children: { type: 'path', props: { d: ok ? 'M4 13 L10 19 L20 5' : 'M5 5 L19 19 M19 5 L5 19', stroke: color, strokeWidth: 3.5, fill: 'none' } } } });
function matchupCard(M) {
  const row = s => h('div', { alignItems: 'center', height: 132, borderTop: `2px solid ${C.line}` },
    crest(s, 92),
    h('div', { flexDirection: 'column', flex: 1, marginLeft: 26 },
      h('div', { fontFamily: F.sans, fontSize: 46, fontWeight: 600, color: C.ink, lineHeight: 1.05 }, s.m),
      h('div', { fontFamily: F.mono, fontSize: 22, fontWeight: 600, color: C.muted, marginTop: 6 }, s.rec),
      s.alert ? h('div', { fontFamily: F.sans, fontSize: 21, fontWeight: 600, color: C.neg, marginTop: 6 }, '⚠ ' + s.alert) : null),
    M.live && !M.early ? h('div', { width: 170, justifyContent: 'flex-end', fontFamily: F.mono, fontSize: 30, fontWeight: 600, color: C.muted }, s.now.toFixed(2)) : null,
    h('div', { width: 300, justifyContent: 'flex-end', fontFamily: F.display, fontSize: 104, fontWeight: 900, lineHeight: 1, color: s == (M.a.score >= M.b.score ? M.a : M.b) ? C.ink : C.muted }, s.score.toFixed(2)));
  return h('div', { width: '100%', height: '100%', flexDirection: 'column', background: C.bg, padding: '40px 64px 0', position: 'relative' },
    h('div', { justifyContent: 'space-between', alignItems: 'flex-start' },
      h('div', { fontFamily: F.mono, fontSize: 22, fontWeight: 600, letterSpacing: 4, color: C.accentInk }, `WEEK ${M.wk} · ${M.live ? (M.early ? 'PREVIEW' : 'LIVE') + (M.asOf ? ' · AS OF ' + M.asOf.toUpperCase() : '') : 'FINAL'}`),
      h('div', { alignItems: 'flex-end', gap: 4 },
        h('div', { fontFamily: F.display, fontSize: 40, fontWeight: 900, lineHeight: 1, color: C.ink }, '9FEAMG'),
        h('div', { width: 10, height: 10, background: C.accent, marginBottom: 5 }))),
    h('div', { justifyContent: 'flex-end', gap: 0, marginTop: 18, fontFamily: F.mono, fontSize: 20, fontWeight: 600, letterSpacing: 3, color: C.muted },
      M.live && !M.early ? h('div', { width: 170, justifyContent: 'flex-end' }, 'NOW') : null,
      h('div', { width: 300, justifyContent: 'flex-end' }, M.live ? 'PROJ' : 'FINAL')),
    h('div', { flexDirection: 'column', marginTop: 8 }, row(M.a), row(M.b)),
    h('div', { marginTop: 18, borderTop: `2px solid ${C.line}`, paddingTop: 18, gap: 14 },
      h('div', { fontFamily: F.mono, fontSize: 26, fontWeight: 600, color: C.ink, padding: '8px 16px', borderRadius: 10, background: C.surface2, border: `2px solid ${C.line}` }, M.chip),
      M.pick ? h('div', { fontFamily: F.mono, fontSize: 26, fontWeight: 600, color: M.pickColor, padding: '8px 16px', borderRadius: 10, border: `2px solid ${M.pickColor}` }, M.pick.replace(/ [✓✗]$/, ''), / [✓✗]$/.test(M.pick) ? mark(M.pick.endsWith('✓'), M.pickColor) : null) : null),
    // The Booth's line on this matchup, labelled ("Booth preview · Wed"), up to two lines.
    M.booth ? h('div', { flexDirection: 'column', marginTop: 12 },
      h('div', { fontFamily: F.mono, fontSize: 17, fontWeight: 600, letterSpacing: 3, color: C.accentInk }, M.boothLabel.toUpperCase()),
      h('div', { marginTop: 4, maxHeight: 92, overflow: 'hidden', fontFamily: F.sans, fontSize: 23, fontWeight: 600, lineHeight: 1.3, color: C.muted }, fitLine(M.booth, 265))) : null,
    h('div', { position: 'absolute', left: 0, right: 0, bottom: 0, height: 10, background: C.accent }));
}

async function matchupRoute(url, request, m) {
  const wk = +m[1], dest = new URL(`/#w${wk}-${m[2]}-vs-${m[3]}`, url.origin).href, fallback = () => Response.redirect(new URL('/og.png', url.origin).href, 302);
  const isImg = url.searchParams.has('img'), person = !isImg && !BOTS.test(request.headers.get('user-agent') || '');
  let M;
  try {
    const season = await loadSeason(url.origin);
    let rosters = null;
    try { const r = await fetch(new URL('/uploads/9feamg-rosters.json', dataOrigin(url.origin)), { cache: 'no-store' }); rosters = r.ok ? await r.json() : null; } catch { /* no alerts then */ }
    if (rosters) try { rosters = liveRosters(rosters, await readData()); } catch { /* the file's lineups then */ }
    M = matchupOf(season, seasonStats(season, null), wk, m[2], m[3], rosters);
  } catch { return person ? Response.redirect(dest, 302) : fallback(); }
  if (!M) return isImg ? fallback() : Response.redirect(dest, 302);
  if (isImg) return new ImageResponse(matchupCard(M), { width: 1200, height: 630, fonts: await fonts(), headers: { 'cache-control': 'public, max-age=300, s-maxage=300' } });
  const name = m[0], e = escapeHtml;
  const title = `${M.a.m} vs ${M.b.m} · Week ${wk}${M.live ? (M.early ? ' · preview' : ' · live') : ' · final'} · 9FEAMG`;
  const score = s => M.live ? (M.early ? `${s.m} ${s.score.toFixed(2)} projected` : `${s.m} ${s.now.toFixed(2)} now, ${s.score.toFixed(2)} projected`) : `${s.m} ${s.score.toFixed(2)}`;
  const desc = `${score(M.a)}; ${score(M.b)}. ${M.chip}.` + (M.pick ? ` ${M.pick}.` : '') +[M.a, M.b].filter(s => s.alert).map(s => ` ⚠ ${s.m}: ${s.alert}.`).join('') + (M.booth ? ` ${M.boothLabel}: ${M.booth}` : '');
  const img = new URL(`/api/section?name=${name}&img=1&v=${hash(JSON.stringify([M.early, M.a.now, M.a.score, M.b.now, M.b.score, M.asOf, M.a.alert, M.b.alert, M.chip, M.pick, M.boothLabel, M.booth]))}`, url.origin).href;
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${e(title)}</title>
<meta name="description" content="${e(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="9FEAMG">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(desc)}">
<meta property="og:url" content="${e(new URL('/s/' + name, url.origin).href)}">
<meta property="og:image" content="${e(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
${person ? goTo(dest) : ''}</head><body><a href="/#w${wk}">${e(title)}</a></body></html>`, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', vary: 'User-Agent' } });
}

// ---- More link previews: /s/standings, /s/power, /s/team-<name>, /s/w<week> ----
const ordinal = n => n + (n % 10 == 1 && n % 100 != 11 ? 'st' : n % 10 == 2 && n % 100 != 12 ? 'nd' : n % 10 == 3 && n % 100 != 13 ? 'rd' : 'th');
const frame = (kicker, title, note, body) => h('div', { width: '100%', height: '100%', flexDirection: 'column', background: C.bg, padding: '40px 64px 0', position: 'relative' },
  h('div', { justifyContent: 'space-between', alignItems: 'flex-end' },
    h('div', { flexDirection: 'column' },
      h('div', { fontFamily: F.mono, fontSize: 22, fontWeight: 600, letterSpacing: 4, color: C.accentInk }, kicker),
      title ? h('div', { fontFamily: F.display, fontSize: 64, fontWeight: 900, lineHeight: 1, marginTop: 8, textTransform: 'uppercase', color: C.ink }, title) : null),
    note ? h('div', { fontFamily: F.mono, fontSize: 20, fontWeight: 600, color: C.muted, marginBottom: 6 }, note) : null),
  body,
  h('div', { position: 'absolute', right: 64, top: 40, alignItems: 'flex-end', gap: 4 },
    h('div', { fontFamily: F.display, fontSize: 40, fontWeight: 900, lineHeight: 1, color: C.ink }, '9FEAMG'),
    h('div', { width: 10, height: 10, background: C.accent, marginBottom: 5 })),
  h('div', { position: 'absolute', left: 0, right: 0, bottom: 0, height: 10, background: C.accent }));
const signed = n => n > 0 ? '+' + n.toFixed(2) : n < 0 ? '−' + (-n).toFixed(2) : '0.00';
const mono = (w, text, color = C.muted, size = 22) => h('div', { width: w, justifyContent: 'flex-end', fontFamily: F.mono, fontSize: size, fontWeight: 600, color }, text);

function standingsCard(season, st) {
  const rows = [...st.rows].sort((a, b) => b.w - a.w || b.pf - a.pf), P = season.playoffTeams || 6;
  const head = h('div', { marginTop: 10, paddingBottom: 6, fontFamily: F.mono, fontSize: 16, fontWeight: 600, letterSpacing: 2, color: C.muted },
    h('div', { width: 44 }, '#'), h('div', { flex: 1, marginLeft: 46 }, 'MANAGER'), mono(90, 'W–L', C.muted, 16), mono(130, 'PF', C.muted, 16), mono(130, 'PA', C.muted, 16), mono(120, 'LUCK', C.muted, 16));
  const line = r => h('div', { alignItems: 'center', height: 36, borderTop: `1px solid ${C.line}` },
    h('div', { width: 44, fontFamily: F.display, fontSize: 26, fontWeight: 900, color: C.muted }, String(rows.indexOf(r) + 1)),
    crest(r, 30), h('div', { flex: 1, marginLeft: 16, fontFamily: F.sans, fontSize: 25, fontWeight: 600, color: C.ink }, r.m),
    mono(90, `${r.w}–${r.l}`, C.ink), mono(130, r.pf.toFixed(1)), mono(130, r.pa.toFixed(1)), mono(120, signed(r.luck), r.luck > 0 ? C.pos : r.luck < 0 ? C.neg : C.muted));
  const cut = h('div', { alignItems: 'center', gap: 12, height: 26, fontFamily: F.mono, fontSize: 15, fontWeight: 600, letterSpacing: 2, color: C.accentInk },
    h('div', { flex: 1, height: 2, background: C.accent }), `PLAYOFF LINE · TOP ${P}`, h('div', { flex: 1, height: 2, background: C.accent }));
  return frame(`SEASON · THROUGH WEEK ${st.NF}`, 'Standings', null, panel(h('div', { flexDirection: 'column' }, head,
    ...rows.slice(0, P).map(line), cut, ...rows.slice(P).map(line)), 8));
}

// Playoff odds: every team's chance to make the playoffs (bar), the change since last week, a bye and last place.
function oddsOf(season, st, rosters = null) {
  // Once the seeds are set, the title odds (bracketOdds), as the Playoffs view shows them: the title in the
  // bar, the final and the Toilet Bowl crown in the columns (Matt, Dec 20, 2026).
  const BO = st.NF >= (season.regularSeasonWeeks || 14) ? bracketOdds(season, { rosters }) : null;
  if (BO) {
    const L = season.live, started = L?.week > (season.regularSeasonWeeks || 14) && (Object.keys(L.playerPoints || {}).length > 0 || Object.values(L.scores || {}).some(s => s[0] > 0));
    const prev = started ? bracketOdds(season, { kickoff: true }) : null, look = Object.fromEntries(st.rows.map(r => [r.m, r]));
    const cell = (o, k) => k == 'king' ? (o.king == 1 && o.kingOut === false && BO.king == o.m ? 'King' : o.kingOut ? '–' : oddsPct(o.king)) : o[k] == 1 ? 'In' : !o.alive ? 'Out' : oddsPct(o[k]);
    const rows = Object.entries(BO.teams).map(([m, t]) => ({ m, r: look[m], o: { ...t, playoffs: t.title }, ch: prev && t.alive ? Math.round(t.title * 100) - Math.round(prev.teams[m].title * 100) : null }))
      .sort((a, b) => b.o.title - a.o.title || b.o.final - a.o.final || a.o.king - b.o.king || BO.seeds[a.m] - BO.seeds[b.m]);
    return { NF: st.NF, live: BO.live, early: BO.live && !kickedOff(season), liveWeek: BO.liveWeek, title: true, heads: ['TITLE', 'FINAL', 'KING'], rows, pct: (o, k) => cell(o, { playoffs: 'title', bye: 'final', toilet: 'king' }[k]) };
  }
  const now = playoffOdds(season, { rosters }), base = oddsBase(season, st.NF), prev = base ? playoffOdds(season, base) : null;
  if (!now) return null;
  const done = now.weeksLeft == 0, look = Object.fromEntries(st.rows.map(r => [r.m, r]));
  const rows = season.managers.map(x => x.m).map(m => ({ m, r: look[m], o: now.teams[m], ch: prev ? Math.round(now.teams[m].playoffs * 100) - Math.round(prev.teams[m].playoffs * 100) : null }))
    .sort((a, b) => b.o.playoffs - a.o.playoffs || b.o.bye - a.o.bye || a.o.toilet - b.o.toilet);
  return { NF: st.NF, live: now.live, liveWeek: season.live?.week, done, rows, pct: (o, k) => raceText(o, k, done) };
}

function oddsCard(O) {
  const head = h('div', { marginTop: 10, paddingBottom: 6, fontFamily: F.mono, fontSize: 16, fontWeight: 600, letterSpacing: 2, color: C.muted },
    h('div', { flex: 1, marginLeft: 46 }, 'MANAGER'), h('div', { width: 400 }, O.heads?.[0] || 'PLAYOFFS'), mono(80, '±', C.muted, 16), mono(100, O.heads?.[1] || 'BYE', C.muted, 16), mono(100, O.heads?.[2] || 'TOILET', C.muted, 16));
  const line = ({ m, r, o, ch }) => h('div', { alignItems: 'center', height: 41, borderTop: `1px solid ${C.line}` },
    crest(r, 30), h('div', { flex: 1, marginLeft: 16, fontFamily: F.sans, fontSize: 25, fontWeight: 600, color: C.ink }, m),
    h('div', { width: 400, alignItems: 'center', gap: 14 },
      h('div', { width: 300, height: 14, borderRadius: 7, background: C.surface2, overflow: 'hidden' }, h('div', { width: Math.max(2, Math.round(o.playoffs * 300)), height: 14, borderRadius: 7, background: C.accent })),
      h('div', { fontFamily: F.mono, fontSize: 22, fontWeight: 600, color: C.ink }, O.pct(o, 'playoffs'))),
    mono(80, ch == null ? '' : ch > 0 ? '▲' + ch : ch < 0 ? '▼' + -ch : '–', ch > 0 ? C.pos : ch < 0 ? C.neg : C.muted, 20),
    mono(100, O.pct(o, 'bye'), C.ink), mono(100, O.pct(o, 'toilet')));
  return frame(O.title ? `PLAYOFFS · ${O.live ? 'WEEK ' + O.liveWeek + (O.early ? ' PREVIEW' : ' LIVE') : 'THE BRACKET PLAYED OUT'}` : `SEASON · THROUGH WEEK ${O.NF}${O.live ? ' + WEEK ' + O.liveWeek + ' PROJECTIONS' : ''}`, O.title ? 'Title odds' : 'Playoff odds', null, panel(h('div', { flexDirection: 'column' }, head, ...O.rows.map(line)), 6));
}

function powerCard(season, st) {
  const now = powerRanks(season, st.NF), prev = st.NF > 1 ? powerRanks(season, st.NF - 1).map(r => r.m) : [];
  const look = Object.fromEntries(st.rows.map(r => [r.m, r]));
  const line = (r, i) => {
    const mv = prev.length ? prev.indexOf(r.m) - i : 0;
    return h('div', { alignItems: 'center', height: 41, borderTop: `1px solid ${C.line}` },
      h('div', { width: 44, fontFamily: F.display, fontSize: 28, fontWeight: 900, color: C.muted }, String(i + 1)),
      h('div', { width: 54, fontFamily: F.mono, fontSize: 18, fontWeight: 600, color: mv > 0 ? C.pos : mv < 0 ? C.neg : C.muted }, mv > 0 ? '▲' + mv : mv < 0 ? '▼' + -mv : '–'),
      crest(look[r.m], 32), h('div', { flex: 1, marginLeft: 16, fontFamily: F.sans, fontSize: 26, fontWeight: 600, color: C.ink }, r.m),
      mono(110, r.wl), mono(150, 'AP ' + r.ap), mono(110, r.score.toFixed(1), C.ink, 24));
  };
  return frame(`SEASON · THROUGH WEEK ${st.NF}`, 'Power rankings', '50% all-play · 25% record · 25% recent', panel(h('div', { flexDirection: 'column', marginTop: 4 }, ...now.map(line)), 6));
}

function teamOf(season, st, slug, tx, yahoo = null) {
  const mg = season.managers.find(x => slugOf(x.m) == slug); if (!mg) return null;
  const m = mg.m, rows = [...st.rows].sort((a, b) => b.w - a.w || b.pf - a.pf), r = st.rows.find(x => x.m == m);
  const rank = (key, desc = true) => [...st.rows].sort((a, b) => desc ? b[key] - a[key] : a[key] - b[key]).findIndex(x => x.m == m) + 1;
  // Streak from the final weeks.
  const res = [];
  for (let w = 1; w <= st.NF; w++) { const p = (season.schedule[w] || []).find(p => p.includes(m)); if (!p) continue; const o = p[0] == m ? p[1] : p[0]; res.push(season.scores[m][w - 1] > season.scores[o][w - 1] ? 'W' : 'L'); }
  let k = 0; while (k < res.length && res[res.length - 1 - k] == res[res.length - 1]) k++;
  const LW = season.live?.week, pair = LW ? (season.schedule[LW] || []).find(p => p.includes(m)) : null, o = pair ? (pair[0] == m ? pair[1] : pair[0]) : null;
  // Like the matchup cards: once games start, the live score next to the projection.
  const sc = season.live?.scores || {}, f2 = n => (n ?? 0).toFixed(2);
  const started = o && ((sc[m]?.[0] || 0) > 0 || (sc[o]?.[0] || 0) > 0);
  const week = !o ? '' : `Week ${LW} vs ${o}: ` + (!started ? `${f2(sc[m]?.[1])}–${f2(sc[o]?.[1])} projected` : `${f2(sc[m]?.[0])}–${f2(sc[o]?.[0])} now` + (f2(sc[m]?.[0]) == f2(sc[m]?.[1]) && f2(sc[o]?.[0]) == f2(sc[o]?.[1]) ? ' · both done' : ` · ${f2(sc[m]?.[1])}–${f2(sc[o]?.[1])} projected`));
  // The bottom row: Max PF and points left on the bench (when every final week has a box score)
  // and FAAB left (when the transactions file loaded).
  const spent = tx ? season.faabBudget - faabOf(season, tx, yahoo)[m].left : null;
  const benchOf = x => x.max - x.pf, benchRank = [...st.rows].sort((a, b) => benchOf(b) - benchOf(a)).findIndex(x => x.m == m) + 1;
  const extras = [
    ...(r.max != null ? [['MAX PF', r.max.toFixed(1), ordinal(rank('max')) + ' in league'], ['BENCH', benchOf(r).toFixed(1), benchRank == st.rows.length ? 'fewest left' : benchRank == 1 ? 'most left' : ordinal(benchRank) + ' most left']] : []),
    ...(spent != null && season.faabBudget ? [['FAAB LEFT', '$' + (season.faabBudget - spent), '$' + season.faabBudget + ' to start']] : [])
  ];
  return { ...mg, slug, rec: `${r.w}–${r.l}`, place: rows.findIndex(x => x.m == m) + 1, streak: res.length ? res[res.length - 1] + k : '',
    pf: r.pf, pfRank: rank('pf'), pa: r.pa, paRank: rank('pa', false), teams: st.rows.length, luck: r.luck, roast: roastOf(season, m, st.NF), week, extras, NF: st.NF };
}

function teamCard(T) {
  const tile = (label, value, sub, color = C.ink) => h('div', { flexDirection: 'column', flex: 1, padding: '14px 18px', borderRadius: 16, background: '#FFFFFF', border: `1px solid ${C.line}` },
    h('div', { fontFamily: F.mono, fontSize: 16, fontWeight: 600, letterSpacing: 2, color: C.muted }, label),
    h('div', { fontFamily: F.display, fontSize: 50, fontWeight: 900, lineHeight: 1, marginTop: 6, color }, value),
    h('div', { fontFamily: F.mono, fontSize: 16, fontWeight: 600, color: C.muted, marginTop: 6 }, sub));
  return frame(`TEAM · THROUGH WEEK ${T.NF}`, null, null, h('div', { flexDirection: 'column', marginTop: 18 },
    h('div', { alignItems: 'center', gap: 26 }, crest(T, 110),
      h('div', { flexDirection: 'column' },
        h('div', { fontFamily: F.display, fontSize: 76, fontWeight: 900, lineHeight: 1, textTransform: 'uppercase', color: C.ink }, T.m),
        h('div', { fontFamily: F.mono, fontSize: 24, fontWeight: 600, color: C.muted, marginTop: 8 }, [T.rec, ordinal(T.place) + ' place', T.streak ? T.streak + ' streak' : ''].filter(Boolean).join(' · ')))),
    h('div', { gap: 12, marginTop: 24 },
      tile('PF', T.pf.toFixed(1), ordinal(T.pfRank) + ' in league'), tile('PA', T.pa.toFixed(1), paRankLabel(T.paRank, T.teams, ordinal)),
      tile('LUCK', signed(T.luck), 'W − xW', T.luck > 0 ? C.pos : T.luck < 0 ? C.neg : C.ink)),
    T.roast ? h('div', { marginTop: 18, maxHeight: 62, overflow: 'hidden', fontFamily: F.sans, fontSize: 24, fontWeight: 600, lineHeight: 1.3, color: C.ink }, T.roast) : null,
    T.week ? h('div', { marginTop: 10, fontFamily: F.mono, fontSize: 20, fontWeight: 600, color: C.accentInk }, T.week) : null,
    T.extras.length ? h('div', { gap: 12, marginTop: 16 }, ...T.extras.map(([label, value, sub]) => h('div', { flex: 1, alignItems: 'baseline', gap: 12, padding: '10px 18px', borderRadius: 14, background: '#FFFFFF', border: `1px solid ${C.line}` },
      h('div', { fontFamily: F.mono, fontSize: 15, fontWeight: 600, letterSpacing: 2, color: C.muted }, label),
      h('div', { fontFamily: F.display, fontSize: 32, fontWeight: 900, lineHeight: 1, color: C.ink }, value),
      h('div', { fontFamily: F.mono, fontSize: 14, fontWeight: 600, color: C.muted }, sub)))) : null));
}

// Before the live week's first kickoff the cards say Preview, not Live, and leave out the "now" scores
// (all 0.00), like the site does (LIVE_STARTED in src/logic.js; Matt, Nov 18, 2026).
const kickedOff = weekStarted;
// A Booth line cut to fit a card: whole sentences that fit, else whole words and an ellipsis.
const fitLine = (t, n) => { if (!t || t.length <= n) return t; let out = ''; for (const x of t.split(/(?<!\bMr\.)(?<=\.)\s+(?=[A-Z])/)) { if ((out + ' ' + x).trim().length > n) break; out += ' ' + x; }
  if (out.trim()) return out.trim(); const w = t.slice(0, n - 1); return w.slice(0, w.lastIndexOf(' ')).replace(/[,;:]$/, '') + '…'; };

function weekOf(season, st, wk) {
  const pairs = season.schedule?.[wk]; if (!pairs) return null;
  const live = season.live?.week == wk; if (!live && (!pairs.length || pairs.flat().some(m => finalOf(season, m, wk) == null))) return null;
  const look = Object.fromEntries(season.managers.map(x => [x.m, x]));
  const games = pairs.map(([a, b]) => {
    const s = m => live ? (season.live.scores?.[m]?.[1] ?? 0) : finalOf(season, m, wk);
    const n = m => live ? (season.live.scores?.[m]?.[0] ?? 0) : null;
    return { a: { ...look[a], score: s(a), now: n(a) }, b: { ...look[b], score: s(b), now: n(b) } };
  }).sort((x, y) => Math.abs(x.a.score - x.b.score) - Math.abs(y.a.score - y.b.score));
  const asOf = live && season.live.asOf ? new Date(season.live.asOf).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }).replace(',', '') : '';
  return { wk, live, early: live && !kickedOff(season), games, asOf };
}

function weekCard(W) {
  const side = (s, o, right) => h('div', { flex: 1, alignItems: 'center', justifyContent: right ? 'flex-end' : 'flex-start', gap: 14 },
    right ? null : crest(s, 40),
    h('div', { fontFamily: F.sans, fontSize: 28, fontWeight: 600, color: s.score >= o.score ? C.ink : C.muted }, s.m),
    right ? crest(s, 40) : null);
  const score = (s, o) => h('div', { flexDirection: 'column', alignItems: 'center', width: 150 },
    h('div', { fontFamily: F.display, fontSize: 44, fontWeight: 900, lineHeight: 1, color: s.score >= o.score ? C.ink : C.muted }, s.score.toFixed(2)),
    W.live && !W.early ? h('div', { fontFamily: F.mono, fontSize: 15, fontWeight: 600, color: C.muted, marginTop: 2 }, 'now ' + s.now.toFixed(2)) : null);
  const row = g => h('div', { alignItems: 'center', height: 82, borderTop: `1px solid ${C.line}` },
    side(g.a, g.b, false), score(g.a, g.b), h('div', { width: 24, justifyContent: 'center', fontFamily: F.mono, fontSize: 24, color: C.muted }, '–'), score(g.b, g.a), side(g.b, g.a, true));
  return frame(`WEEK ${W.wk} · ${W.live ? (W.early ? 'PREVIEW' : 'LIVE') + ' · PROJECTED' + (W.asOf ? ' · AS OF ' + W.asOf.toUpperCase() : '') : 'FINAL'}`, null, null,
    h('div', { flexDirection: 'column', marginTop: 22 }, ...W.games.map(row)));
}

// The Wire: the line at the top of the tab, then adds per manager (this fantasy week or the season)
// with each record, two columns of five.
function wireCard(Wd) {
  const max = Math.max(1, ...Wd.rows.map(r => r.n));
  const row = r => h('div', { alignItems: 'center', height: 46, borderTop: `1px solid ${C.line}` },
    crest(r, 30), h('div', { width: 110, marginLeft: 12, fontFamily: F.sans, fontSize: 23, fontWeight: 600, color: C.ink }, r.m),
    h('div', { flex: 1, height: 16, borderRadius: 4, background: C.surface2 },
      h('div', { width: `${Math.max(r.n ? 3 : 0, r.n / max * 100)}%`, height: 16, borderRadius: 4, background: mgrColor(r.hue) })),
    mono(44, String(r.n), C.ink, 22), mono(66, r.rec, C.muted, 18));
  const col = rs => h('div', { flexDirection: 'column', flex: 1 }, ...rs.map(row));
  return frame(Wd.mode == 'season' ? 'WIRE · SEASON' : `WIRE · WEEK ${Wd.wk}`, 'Wire', null, h('div', { flexDirection: 'column' },
    h('div', { marginTop: 18, padding: '16px 22px', borderRadius: 16, background: C.accent, maxHeight: 108, overflow: 'hidden', fontFamily: F.sans, fontSize: 26, fontWeight: 600, lineHeight: 1.3, color: C.onAccent }, Wd.line),
    h('div', { flexDirection: 'column', marginTop: 14, padding: '12px 20px 4px', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16 },
      h('div', { fontFamily: F.mono, fontSize: 15, fontWeight: 600, letterSpacing: 2, color: C.muted }, Wd.mode == 'season' ? 'ACTIVITY VS RECORD · ADDS THIS SEASON' : `ACTIVITY VS RECORD · ADDS IN WEEK ${Wd.wk}`),
      h('div', { gap: 36, marginTop: 6 }, col(Wd.rows.slice(0, 5)), col(Wd.rows.slice(5))))));
}

// The Booth: the newest set of lines for the live week (or the latest week with any), one per
// matchup in schedule order, with both crests: the Recap, else Post-SNF, else the Preview.
function boothOf(season) {
  const sets = w => [['Recap', season.booth?.[w]], ['Post-SNF', season.boothSnf?.[w]], ['Preview', season.boothPreview?.[w]]].filter(([, l]) => l?.length);
  const weeks = Object.keys(season.schedule || {}).map(Number).filter(w => sets(w).length).sort((a, b) => b - a);
  const wk = sets(season.live?.week).length ? season.live.week : weeks[0];
  if (!wk) return null;
  const [label, lines] = sets(wk)[0], look = Object.fromEntries(season.managers.map(x => [x.m, x]));
  const at = lines.map(l => l[2]).filter(Boolean).sort().at(-1) || (label == 'Preview' && season.boothPreviewAt?.[wk] ? season.boothPreviewAt[wk] + 'T12:00:00-05:00' : null);
  const o = { timeZone: 'America/Chicago' }, d = at ? new Date(at) : null;
  const when = !d ? '' : d.toLocaleDateString('en-US', { ...o, weekday: 'short' }) + (label == 'Post-SNF' ? ' ' + d.toLocaleTimeString('en-US', { ...o, hour: 'numeric', minute: '2-digit' }) : '');
  const rows = lines.map((l, i) => ({ pair: (season.schedule[wk]?.[i] || [l[0]]).map(m => look[m]).filter(Boolean), text: l[1] + (l[3] == 'claude' ? ' *' : '') })).filter(Boolean); // a week can leave some games without a line
  return { wk, label, when, rows };
}

// Season awards (/s/awards, Matt, Nov 15, 2026): six of the season's awards in a 3 × 2 grid, the headline
// ones first (seasonAwards in api/_shared.js).
const awSlug = g => g.toLowerCase().replace(/[^a-z]+/g, '-');
function awardsOf(season, box, sec, tx, st) {
  const A = seasonAwards(season, box, { tx }); if (!A) return null;
  const look = Object.fromEntries(season.managers.map(x => [x.m, x]));
  const group = sec && sec != 'trophy' ? A.awards.find(a => awSlug(a.group) == sec)?.group : null;
  if (sec && sec != 'trophy' && !group) return null;
  const section = sec == 'trophy' ? 'Trophy case' : group;
  const cards = group ? A.awards.filter(a => a.group == group).slice(0, 6)
    : awardHeadline(A.awards);
  // The trophy case, as on the page: most good awards first, then most awards, then the standings.
  const order = st ? [...st.rows].sort((x, y) => y.w - x.w || y.pf - x.pf).map(r => r.m) : season.managers.map(x => x.m);
  const trophy = group ? null : order.map(m => { const mine = A.awards.filter(a => a.m == m); return { mg: look[m], m, n: mine.length, good: mine.filter(a => a.tone == 'good').length, label: awardCount(mine, true) }; })
    .sort((x, y) => y.good - x.good || y.n - x.n || order.indexOf(x.m) - order.indexOf(y.m));
  return { through: A.through, section, trophy, awards: cards.map(a => ({ ...a, mg: look[a.m], nextMg: a.next && look[a.next.m] })) };
}
// The link preview matches the page (Matt, Nov 16, 2026): the trophy case across the top (the page link and the
// trophy case's own link), then six award cards: title, crest and name, the number in ink with its unit, the runner-up.
function awardsCard(A) {
  const W = '#FFFFFF', tall = !A.trophy;
  const card = a => h('div', { width: 348, height: tall ? 214 : 186, flexDirection: 'column', background: W, border: `1px solid ${C.line}`, borderRadius: 16, padding: '14px 16px' },
    h('div', { fontFamily: F.mono, fontSize: 14, fontWeight: 600, letterSpacing: 2, color: C.muted }, a.title.toUpperCase()),
    h('div', { alignItems: 'center', gap: 10, marginTop: tall ? 16 : 10 },
      a.mg ? crest(a.mg, 36) : h('div', {}),
      h('div', { fontFamily: F.sans, fontSize: 23, fontWeight: 600, color: C.ink, flexGrow: 1 }, a.m),
      h('div', { flexDirection: 'column', alignItems: 'flex-end' },
        h('div', { fontFamily: F.display, fontSize: 50, fontWeight: 900, lineHeight: 1, color: C.ink }, String(a.value)),
        h('div', { fontFamily: F.mono, fontSize: 13, fontWeight: 600, color: C.muted, marginTop: 2 }, a.unit || ''))),
    a.next ? h('div', { alignItems: 'center', gap: 7, marginTop: 'auto', paddingTop: 10, borderTop: `1px dashed ${C.line}`, fontFamily: F.mono, fontSize: 14, fontWeight: 600, color: C.muted },
      h('div', {}, 'Next'), a.nextMg ? crest(a.nextMg, 20) : null, h('div', { color: C.ink }, a.next.m),
      h('div', {}, ((v, p) => v + (a.next.w ? ' · Week ' + a.next.w : p ? ' · ' + p.replace(/s+(jr|sr|ii|iii|iv|v).?$/i, '').split(' ').slice(-1)[0] : ''))(...String(a.next.value).split(' · ')))) : null);
  const tile = t => h('div', { flexDirection: 'column', alignItems: 'center', width: 107 },
    crest(t.mg, 40),
    h('div', { fontFamily: F.mono, fontSize: 13, fontWeight: 600, marginTop: 4, color: t.good ? C.accentInk : C.muted }, t.n ? t.label : 'none yet'));
  const strip = A.trophy ? h('div', { flexDirection: 'column', marginTop: 14 },
    h('div', { fontFamily: F.display, fontSize: 24, fontWeight: 900, color: C.ink }, 'TROPHY CASE'),
    h('div', { marginTop: 8 }, ...A.trophy.map(tile))) : null;
  return frame(`SEASON AWARDS · ${A.section ? A.section.toUpperCase() + ' · ' : ''}THROUGH WEEK ${A.through}`, null, null,
    h('div', { flexDirection: 'column' }, strip,
      h('div', { flexWrap: 'wrap', gap: 12, marginTop: A.trophy ? 14 : 22 }, ...A.awards.map(card))));
}

function boothCard(B) {
  // Sized for a chat thumbnail (Matt, Nov 10, 2026): the crests stack so the line gets the width, and
  // three lines of 24px type hold a full Booth line.
  const row = (r, i) => h('div', { alignItems: 'center', gap: 18, height: 99, borderTop: i ? `1px solid ${C.line}` : 'none' },
    h('div', { flexDirection: 'column', gap: 4, width: 40, flexShrink: 0 }, ...r.pair.map(m => crest(m, 40))),
    h('div', { flex: 1, maxHeight: 90, overflow: 'hidden', fontFamily: F.sans, fontSize: 24, fontWeight: 600, lineHeight: 1.24, color: C.ink }, r.text));
  return frame(`THE BOOTH · WEEK ${B.wk} · ${B.label.toUpperCase()}${B.when ? ' · ' + B.when.toUpperCase() : ''}`, null, null,
    h('div', { flexDirection: 'column', marginTop: 14, padding: '0 18px', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16 }, ...B.rows.map(row)));
}

// Playoff picture (/s/bracket, Matt, Oct 31, 2026): the bracket if the season ended today, seeded by the
// standings, or once Yahoo has playoff games the latest playoff week's games with their rounds and
// scores (playoffBracket), and the champion and the Toilet Bowl King at the end.
function bracketOf(season, st, rosters = null) {
  const BR = playoffBracket(season), look = Object.fromEntries(season.managers.map(x => [x.m, x]));
  // Once the seeds are set, the whole bracket as the page shows it (bracketPlan, Matt, Dec 20, 2026): every
  // playoff week, placeholders for teams not known yet, and each game's favorite with its odds.
  const BO = st.NF >= (season.regularSeasonWeeks || 14) && BR ? bracketOdds(season, { rosters }) : null, MO = BO ? matchupOdds(season, rosters) || [] : [];
  const gameOdds = (w, a, b, live) => live ? (x => x ? (x.a == a ? x.pa : 1 - x.pa) : null)(MO.find(x => (x.a == a && x.b == b) || (x.a == b && x.b == a))) : pairOdds(BO, a, b);
  const plan = BO ? bracketPlan(season, BR, gameOdds) : null;
  const seeds = BR?.seeds || Object.fromEntries([...st.rows].sort(byStandings).map((r, i) => [r.m, i + 1]));
  const at = n => Object.keys(seeds).find(m => seeds[m] == n), rec = m => { const r = st.rows.find(x => x.m == m); return r ? `${r.w}–${r.l}` : ''; };
  const ws = Object.keys(BR?.weeks || {}).map(Number).sort((a, b) => a - b), wk = ws.at(-1);
  const pair = (a, b, label, sa, sb) => ({ a: { ...look[a], n: seeds[a], rec: rec(a), score: sa }, b: { ...look[b], n: seeds[b], rec: rec(b), score: sb }, label });
  const now = m => season.live?.week == wk && kickedOff(season) ? season.live.scores?.[m]?.[0] : null; // no 0.00s before kickoff
  const games = wk ? BR.weeks[wk].map(g => pair(g.a, g.b, g.label, g.sa ?? now(g.a), g.sb ?? now(g.b))) : null;
  return { NF: st.NF, wk, live: wk && season.live?.week == wk && kickedOff(season), games, champion: BR?.champion, king: BR?.king, plan, seeds, look,
    byes: [1, 2].map(n => ({ ...look[at(n)], n, rec: rec(at(n)) })),
    champ: [[3, 6], [4, 5]].map(([a, b]) => pair(at(a), at(b), 'Week 15')), toilet: [[7, 10], [8, 9]].map(([a, b]) => pair(at(a), at(b), 'Week 16')) };
}
function bracketCard(B) {
  const side = s => h('div', { alignItems: 'center', gap: 12, height: 44 }, h('div', { width: 30, fontFamily: F.display, fontSize: 26, fontWeight: 800, color: C.muted }, String(s.n)), crest(s, 32),
    h('div', { flex: 1, fontFamily: F.sans, fontSize: 25, fontWeight: 600, color: C.ink }, s.m), h('div', { fontFamily: F.mono, fontSize: 20, fontWeight: 600, color: C.muted }, s.score != null ? s.score.toFixed(2) : s.rec));
  const game = g => h('div', { flexDirection: 'column', padding: '4px 0', borderTop: `1px solid ${C.line}` },
    h('div', { fontFamily: F.mono, fontSize: 15, fontWeight: 600, letterSpacing: 2, color: C.accentInk, marginTop: 4 }, g.label.toUpperCase()), side(g.a), side(g.b));
  const col = (head, kids) => h('div', { flex: 1, flexDirection: 'column' }, h('div', { fontFamily: F.mono, fontSize: 16, fontWeight: 600, letterSpacing: 2, color: C.muted, marginBottom: 4 }, head), ...kids);
  // The whole bracket: a column a week, compact rows, a placeholder crest where a team isn't known yet. The
  // 3rd, 5th and 7th place games stay on the page only, so four games at most fit a column.
  const pSide = (m, sc, win) => typeof m == 'string'
    ? h('div', { alignItems: 'center', gap: 10, height: 31 }, h('div', { width: 22, fontFamily: F.display, fontSize: 20, fontWeight: 800, color: C.muted }, String(B.seeds[m])), crest(B.look[m], 25),
        h('div', { flex: 1, fontFamily: F.sans, fontSize: 20, fontWeight: win === false ? 500 : 600, color: win === false ? C.muted : C.ink }, m),
        h('div', { fontFamily: F.mono, fontSize: 17, fontWeight: 600, color: win === false ? C.muted : C.ink }, sc != null ? sc.toFixed(2) : ''))
    : h('div', { alignItems: 'center', gap: 10, height: 31 }, h('div', { width: 22 }, ''),
        h('div', { width: 25, height: 25, borderRadius: 6, background: C.surface2, alignItems: 'center', justifyContent: 'center', fontFamily: F.mono, fontSize: 15, color: C.muted }, '?'),
        h('div', { flex: 1, fontFamily: F.sans, fontSize: 18, color: C.muted }, m.ph));
  const pGame = g => h('div', { flexDirection: 'column', padding: '3px 0 2px', borderTop: `1px solid ${C.line}` },
    h('div', { fontFamily: F.mono, fontSize: 13, fontWeight: 600, letterSpacing: 2, color: C.accentInk, marginTop: 3 }, (g.label + (g.pa == null ? '' : ` · ${g.pa >= 0.5 ? g.a : g.b} ${oddsPct(Math.max(g.pa, 1 - g.pa))}`)).toUpperCase()),
    pSide(g.a, g.sa, g.winner ? g.winner == g.a : null), pSide(g.b, g.sb, g.winner ? g.winner == g.b : null));
  const pByes = r => r.byes.length ? [h('div', { flexDirection: 'column', paddingBottom: 3 }, ...r.byes.map(m => h('div', { alignItems: 'center', gap: 10, height: 31 },
    h('div', { width: 22, fontFamily: F.display, fontSize: 20, fontWeight: 800, color: C.muted }, String(B.seeds[m])), crest(B.look[m], 25),
    h('div', { flex: 1, fontFamily: F.sans, fontSize: 20, fontWeight: 600, color: C.ink }, m), h('div', { fontFamily: F.mono, fontSize: 15, color: C.muted }, 'BYE'))))] : [];
  // The bracket drawn as a bracket (Matt, Dec 20, 2026), like Gameday's: the quarterfinals with the byes
  // into the semifinals into the final, and the Toilet Bowl side's two games into the Toilet Bowl, joined
  // by lines. Fixed geometry: cards CH tall on a PITCH, connectors placed absolutely between columns.
  const tree = (() => { const P = B.plan, R = w => P.find(r => r.w == w), W0 = P[0]?.w, W1 = R(W0), W2 = R(W0 + 1), W3 = R(W0 + 2);
    if (!W1 || !W2 || !W3) return null;
    const qf = W1.games.filter(g => g.label == 'Quarterfinal'), sf = W2.games.filter(g => g.label == 'Semifinal'), fin = W3.games.find(g => g.label == 'Championship');
    const cons = W2.games.filter(g => g.label == 'Consolation'), tb = W3.games.find(g => g.label == 'Toilet Bowl');
    if (qf.length != 2 || sf.length != 2 || !fin) return null;
    const sd = B.seeds, topOf = g => [g.a, g.b].find(m => typeof m == 'string' && sd[m] <= 2), used = new Set();
    const src = sf.map(g => { const o = [g.a, g.b].find(m => typeof m == 'string' && sd[m] > 2), q = o ? qf.find(x => x.a == o || x.b == o) : null; if (q) used.add(q); return q; });
    sf.forEach((g, i) => { if (!src[i]) { const t = sd[topOf(g)], mn = x => Math.min(sd[x.a] ?? 99, sd[x.b] ?? 99), q = qf.filter(x => !used.has(x)).sort((x, y) => (t == 1 ? -1 : 1) * (mn(x) - mn(y)))[0]; src[i] = q; used.add(q); } });
    const lst = l => l.length < 3 ? l.join(' or ') : l.slice(0, -1).join(', ') + ' or ' + l.at(-1);
    const PH = { 'Semifinal winner': 'Winner', 'Consolation loser': 'Loser', 'Lowest seed left': 'Lowest seed', 'Other quarterfinal winner': 'QF winner' };
    const phTxt = ph => { const ns = ph.split(/, | or /).map(n => sd[n]).sort((a, b) => a - b); return !ns.every(Boolean) ? PH[ph] || ph : ns.length > 2 && ns.at(-1) - ns[0] == ns.length - 1 ? `#${ns[0]}–${ns.at(-1)}` : lst(ns.map(n => '#' + n)); };
    const CH = 84, PITCH = 98, RH = 41, CG = 18;
    const row = (m, sc, win, val, top, fs = 18) => h('div', { alignItems: 'center', gap: 5, height: RH, padding: '0 8px', borderTop: top ? 'none' : `1px solid ${C.line}` },
      typeof m == 'string' ? crest(B.look[m], 22) : m === null ? h('div', { width: 22 }, '') : h('div', { width: 22, height: 22, borderRadius: 6, background: C.surface2, alignItems: 'center', justifyContent: 'center', fontFamily: F.mono, fontSize: 14, color: C.muted }, '?'),
      typeof m == 'string' ? h('div', { fontFamily: F.mono, fontSize: 14, fontWeight: 600, color: C.muted, width: 18 }, String(sd[m] ?? '')) : null,
      h('div', { flex: 1, fontFamily: F.sans, fontSize: fs, fontWeight: typeof m != 'string' ? 500 : win === false ? 500 : win ? 700 : 600, color: typeof m != 'string' || win === false ? C.muted : C.ink, whiteSpace: 'nowrap', overflow: 'hidden' },
        typeof m == 'string' ? m : m === null ? 'Bye' : phTxt(m.ph)),
      h('div', { fontFamily: F.mono, fontSize: 14, fontWeight: 600, color: C.muted }, val || ''));
    const val = (g, isA, live) => { const sc = isA ? g.sa : g.sb, p = g.pa == null ? null : isA ? g.pa : 1 - g.pa; return sc != null && (g.winner || live) ? sc.toFixed(2) : p != null ? oddsPct(p) : ''; };
    const card = (g, live, x, y, w) => h('div', { position: 'absolute', left: x, top: y, width: w, height: CH, flexDirection: 'column', background: '#FFFFFF', border: `1.5px solid ${C.line}`, borderRadius: 12 },
      row(g.a, null, g.winner ? g.winner == g.a : null, val(g, true, live), true), row(g.b, null, g.winner ? g.winner == g.b : null, val(g, false, live), false));
    const bye = (m, x, y, w) => h('div', { position: 'absolute', left: x, top: y, width: w, height: CH, flexDirection: 'column', background: '#FFFFFF', border: `1.5px solid ${C.line}`, borderRadius: 12 },
      row(m, null, null, '', true), row(null, null, null, '', false));
    const conn = (x, y1, y2) => [h('div', { position: 'absolute', left: x, top: y1, width: CG / 2, height: y2 - y1, border: `2px solid ${C.line}`, borderLeft: 'none', borderRadius: '0 8px 8px 0' }, ''),
      h('div', { position: 'absolute', left: x + CG / 2, top: (y1 + y2) / 2, width: CG / 2, height: 2, background: C.line }, '')];
    const head = (t, w, x) => h('div', { position: 'absolute', left: x, top: 0, flexDirection: 'column', fontFamily: F.mono, fontSize: 15, fontWeight: 600, letterSpacing: 2 },
      h('div', { color: C.accentInk }, t.toUpperCase()), h('div', { color: C.muted }, `WEEK ${w.w}${w.on ? ' · LIVE' : ''}`));
    const HT = 46, W = 190, X = [0, W + CG, 2 * (W + CG)], mid = y => y + CH / 2;
    const kids = [head('Quarterfinals', W1, X[0]), head('Semifinals', W2, X[1]), head('Final', W3, X[2])];
    const sy = [0, 1].map(i => HT + (PITCH * (2 * i) + PITCH * (2 * i + 1)) / 2);
    sf.forEach((g, i) => { const y0 = HT + PITCH * 2 * i, y1 = y0 + PITCH, t = topOf(g);
      kids.push(t ? bye(t, X[0], y0, W) : h('div', {}, ''), card(src[i], W1.live, X[0], y1, W), ...conn(X[0] + W, mid(y0), mid(y1)), card(g, W2.live, X[1], sy[i], W)); });
    kids.push(...conn(X[1] + W, mid(sy[0]), mid(sy[1])), card(fin, W3.live, X[2], (sy[0] + sy[1]) / 2, W));
    // The Toilet Bowl side to the right, the same way: two games into one.
    if (cons.length == 2 && tb) { const TW = 188, TX = X[2] + W + 26, T0 = HT + PITCH * 0.5, T1 = HT + PITCH * 2.5;
      kids.push(h('div', { position: 'absolute', left: TX - 14, top: 0, bottom: 0, width: 1.5, background: C.line }, ''),
        head('Consolation', W2, TX), head('Toilet Bowl', W3, TX + TW + CG),
        card(cons[0], W2.live, TX, T0, TW), card(cons[1], W2.live, TX, T1, TW), ...conn(TX + TW, mid(T0), mid(T1)), card(tb, W3.live, TX + TW + CG, (T0 + T1) / 2, TW)); }
    return h('div', { position: 'relative', marginTop: 18, height: HT + PITCH * 3 + CH }, ...kids); })();
  const body = tree ? tree : B.plan
    ? h('div', { gap: 28, marginTop: 10 }, ...B.plan.map(r => h('div', { flex: 1, flexDirection: 'column' },
        h('div', { fontFamily: F.mono, fontSize: 15, fontWeight: 600, letterSpacing: 2, color: C.muted, marginBottom: 3 }, `WEEK ${r.w}${r.on ? ' · LIVE' : ''}`), ...pByes(r), ...r.games.filter(g => !['3rd place', '5th place', '7th place'].includes(g.label)).slice(0, 4).map(pGame))))
    : B.games
    ? h('div', { gap: 48, marginTop: 12 }, col(`WEEK ${B.wk}${B.live ? ' · LIVE' : ''}`, B.games.filter((g, i) => i % 2 == 0).map(game)), col(' ', B.games.filter((g, i) => i % 2 == 1).map(game)))
    : h('div', { gap: 48, marginTop: 12 },
        col('CHAMPIONSHIP · WEEKS 15–17', [h('div', { flexDirection: 'column', paddingBottom: 4 }, ...B.byes.map(s => side({ ...s, rec: 'Week 15 bye' }))), ...B.champ.map(game)]),
        col('TOILET BOWL SIDE · WEEKS 16–17', [...B.toilet.map(game), h('div', { fontFamily: F.sans, fontSize: 19, color: C.muted, marginTop: 10, lineHeight: 1.35 }, 'The Week 16 losers meet in the Toilet Bowl for 9th. Its loser is the Toilet Bowl King.')]));
  return frame(B.champion ? `CHAMPION: ${B.champion.toUpperCase()} · TOILET BOWL KING: ${String(B.king || '').toUpperCase()}` : B.plan ? 'THE PLAYOFFS · WEEKS 15–17' : B.games ? 'THE PLAYOFFS' : `IF THE SEASON ENDED TODAY · THROUGH WEEK ${B.NF}`, tree ? 'The bracket' : 'Playoff picture', null, panel(body, 10));
}

// Team page sections (/s/team-tony-awards, -weeks, -h2h; Matt, Nov 16, 2026): the team's awards, its
// week-by-week scores and its head-to-head records, as on the team page.
function teamSecOf(season, st, box, tx, slug, sec) {
  const mg = season.managers.find(x => slugOf(x.m) == slug); if (!mg || !st.NF) return null;
  const m = mg.m, look = Object.fromEntries(season.managers.map(x => [x.m, x])), r = st.rows.find(x => x.m == m);
  const finals = [...Array(st.NF).keys()].map(i => i + 1), sc = (x, w) => season.scores[x]?.[w - 1] ?? 0;
  const opp = w => { const p = (season.schedule[w] || []).find(p => p.includes(m)); return p ? (p[0] == m ? p[1] : p[0]) : null; };
  const base = { mg, m, slug, sec, rec: `${r.w}–${r.l}`, NF: st.NF };
  if (sec == 'awards') { const A = seasonAwards(season, box, { tx }); return A ? { ...base, through: A.through, awards: A.awards.filter(a => a.m == m) } : null; }
  if (sec == 'weeks') return { ...base, weeks: finals.filter(opp).map(w => { const o = opp(w), a = sc(m, w), b = sc(o, w);
    return { w, o, a, b, win: a > b, avg: season.managers.reduce((t, x) => t + sc(x.m, w), 0) / season.managers.length }; }) };
  const order = [...st.rows].sort((a, b) => b.w - a.w || b.pf - a.pf).map(x => x.m);
  return { ...base, rows: order.filter(x => x != m).map(x => { const met = finals.filter(w => opp(w) == x), hw = met.filter(w => sc(m, w) > sc(x, w)).length;
    return { mg: look[x], m: x, met, hw, hl: met.length - hw, apw: finals.filter(w => sc(m, w) > sc(x, w)).length, apl: finals.filter(w => sc(m, w) < sc(x, w)).length }; }) };
}
function teamSecCard(T) {
  const kick = `${T.m.toUpperCase()} · ${T.rec} · THROUGH WEEK ${T.NF}`, tone = (p, q) => p > q ? C.pos : p < q ? C.neg : C.muted;
  if (T.sec == 'awards') {
    const card = a => h('div', { width: 348, height: 200, flexDirection: 'column', background: '#FFFFFF', border: `${a.tone == 'good' ? 2 : 1}px solid ${a.tone == 'good' ? C.accentInk : C.line}`, borderRadius: 16, padding: '14px 16px' },
      h('div', { fontFamily: F.mono, fontSize: 14, fontWeight: 600, letterSpacing: 2, color: C.muted }, a.title.toUpperCase()),
      h('div', { alignItems: 'baseline', gap: 10, marginTop: 8 },
        h('div', { fontFamily: F.display, fontSize: 50, fontWeight: 900, lineHeight: 1, color: C.ink }, String(a.value)),
        h('div', { fontFamily: F.mono, fontSize: 14, fontWeight: 600, color: C.muted }, a.unit || '')),
      h('div', { marginTop: 10, maxHeight: 72, overflow: 'hidden', fontFamily: F.sans, fontSize: 18, lineHeight: 1.3, color: C.muted }, a.line || ''));
    const body = T.awards.length ? h('div', { flexWrap: 'wrap', gap: 12, marginTop: 18 }, ...T.awards.slice(0, 6).map(card))
      : panel(h('div', { height: 200, alignItems: 'center', justifyContent: 'center', fontFamily: F.sans, fontSize: 30, color: C.muted }, 'No awards yet.'));
    return frame(kick, 'Awards', T.awards.length > 6 ? `6 of ${T.awards.length} awards` : null, body);
  }
  if (T.sec == 'weeks') {
    const H = 290, top = Math.max(1, ...T.weeks.flatMap(x => [x.a, x.b, x.avg])) * 1.04, px = v => Math.round(v / top * H), small = T.weeks.length > 12;
    const col = x => h('div', { flex: 1, flexDirection: 'column', alignItems: 'center' },
      h('div', { position: 'relative', width: '100%', height: H },
        h('div', { position: 'absolute', left: '16%', width: '68%', bottom: 0, height: px(x.a), borderRadius: '8px 8px 3px 3px', background: x.win ? C.accent : '#D8D3CA' }),
        h('div', { position: 'absolute', left: 0, width: '100%', bottom: px(x.avg), height: 0, borderTop: `3px dashed ${C.muted}` }),
        h('div', { position: 'absolute', left: '6%', width: '88%', bottom: px(x.b) - 2, height: 4, background: C.ink })),
      h('div', { fontFamily: F.mono, fontSize: small ? 15 : 19, fontWeight: 600, color: C.ink, marginTop: 8 }, x.a.toFixed(1)),
      h('div', { fontFamily: F.mono, fontSize: 15, fontWeight: 600, color: C.muted, marginTop: 2 }, 'W' + x.w));
    const key = (sw, label) => h('div', { alignItems: 'center', gap: 8 }, sw, label);
    const legend = h('div', { gap: 26, marginTop: 12, fontFamily: F.mono, fontSize: 16, fontWeight: 600, color: C.muted },
      key(h('div', { width: 16, height: 16, borderRadius: 4, background: C.accent }), 'Win'), key(h('div', { width: 16, height: 16, borderRadius: 4, background: '#D8D3CA' }), 'Loss'),
      key(h('div', { width: 22, height: 4, background: C.ink }), 'Opponent'), key(h('div', { width: 22, height: 0, borderTop: `3px dashed ${C.muted}` }), 'League average'));
    const hi = T.weeks.reduce((p, q) => q.a > p.a ? q : p), lo = T.weeks.reduce((p, q) => q.a < p.a ? q : p), above = T.weeks.filter(x => x.a > x.avg).length;
    return frame(kick, 'Week by week', `High ${hi.a.toFixed(2)} · low ${lo.a.toFixed(2)} · ${above} of ${T.weeks.length} above avg`,
      panel(h('div', { flexDirection: 'column', paddingTop: 16 }, h('div', { gap: 6 }, ...T.weeks.map(col)), legend), 12));
  }
  const row = x => h('div', { alignItems: 'center', height: 74, borderTop: `1px solid ${C.line}` }, crest(x.mg, 36),
    h('div', { flexDirection: 'column', flex: 1, marginLeft: 14 },
      h('div', { fontFamily: F.sans, fontSize: 25, fontWeight: 600, color: C.ink }, x.m),
      h('div', { fontFamily: F.mono, fontSize: 15, fontWeight: 600, color: C.muted, marginTop: 2 }, x.met.length ? 'Met ' + x.met.map(w => 'W' + w).join(', ') : 'Not met yet')),
    mono(90, x.met.length ? `${x.hw}–${x.hl}` : '—', x.met.length ? tone(x.hw, x.hl) : C.muted, 25), mono(120, `${x.apw}–${x.apl}`, tone(x.apw, x.apl), 25));
  const head = h('div', { paddingTop: 10, paddingBottom: 6, fontFamily: F.mono, fontSize: 15, fontWeight: 600, letterSpacing: 2, color: C.muted },
    h('div', { flex: 1 }, 'VS'), mono(90, 'GAMES', C.muted, 15), mono(120, 'ALL-PLAY', C.muted, 15));
  const half = Math.ceil(T.rows.length / 2), colOf = rs => h('div', { flexDirection: 'column', flex: 1 }, head, ...rs.map(row));
  return frame(kick, 'Head-to-head', 'Real games · all-play every week', panel(h('div', { gap: 36 }, colOf(T.rows.slice(0, half)), colOf(T.rows.slice(half))), 6));
}

// ---- League history previews: /s/history, /s/history-careers (a record section), /s/history-2024 (a year) ----
// (Matt, Dec 19, 2026.) The same historyBook the History tab shows, from data/history.json and this season.
const HIST_SECS = { careers: 'Careers', trophies: 'Trophies', 'single-season': 'Single season', games: 'Games', players: 'Players', streaks: 'Streaks', 'front-office': 'Front office' };
// The section a link names: 'players' or 'players-best-bench-discipline' (the longest match, since some have dashes).
// The three subtabs (Matt, Dec 19, 2026) hold the groups under headings; a tab's image shows its groups' top records.
const HIST_TABS = { managers: ['Managers', ['Careers', 'Trophies', 'Streaks', 'Front office']], 'games-and-players': ['Games & players', ['Single season', 'Games', 'Players']] };
const histSec = part => Object.keys(HIST_SECS).filter(k => part == k || part.startsWith(k + '-')).sort((a, b) => b.length - a.length)[0] || null;
const hMg = (look, m) => look[m] || { init: String(m).replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase(), hue: null };
const hCrest = (mg, size) => mg.hue == null
  ? h('div', { position: 'relative', width: size, height: size, alignItems: 'center', justifyContent: 'center' },
    { type: 'svg', props: { width: size, height: size, viewBox: '0 0 48 48', style: { position: 'absolute', left: 0, top: 0 }, children: { type: 'path', props: { d: SHIELD, fill: C.muted } } } },
    h('div', { fontFamily: F.display, fontSize: Math.round(size * 0.38), fontWeight: 900, color: C.onAccent, marginTop: -Math.round(size * 0.04) }, mg.init))
  : crest(mg, size);

async function historyOf(url, season, part) {
  const [hist, box] = await Promise.all([
    fetch(new URL('/data/history.json', dataOrigin(url.origin))).then(r => r.ok ? r.json() : null).catch(() => null),
    loadBox(url.origin).catch(() => null)]);
  if (!hist) return null;
  const B = historyBook(hist, season, box); if (!B) return null;
  const look = Object.fromEntries(season.managers.map(x => [x.m, x])), mg = m => hMg(look, m);
  if (!part) return { kind: 'overview', B, mg };
  if (/^\d{4}$/.test(part)) { const S = B.seasons.find(s => s.y == +part); return S ? { kind: 'year', B, S, mg } : null; }
  if (HIST_TABS[part]) {
    // The leading records of each group, taken in turn, six in all.
    const gs = HIST_TABS[part][1].map(n => B.groups.find(g => g.group == n)).filter(Boolean), recs = [];
    for (let i = 0; recs.length < 6 && gs.some(g => g.records[i]); i++) for (const g of gs) if (g.records[i] && recs.length < 6) recs.push(g.records[i]);
    return { kind: 'group', B, G: { group: HIST_TABS[part][0], records: recs, total: gs.reduce((t, g) => t + g.records.length, 0) }, mg };
  }
  const sk = histSec(part); if (!sk) return null;
  const G = B.groups.find(g => g.group == HIST_SECS[sk]); if (!G) return null;
  if (part == sk) return { kind: 'group', B, G, mg };
  const R = G.records.find(r => r.id == part);
  return R ? { kind: 'record', B, G, R, mg } : { kind: 'group', B, G, mg };
}

function historyCard(X) {
  const { B, mg } = X, W = '#FFFFFF';
  const box = (body, extra = {}) => h('div', { flexDirection: 'column', background: W, border: `1px solid ${C.line}`, borderRadius: 16, padding: '4px 18px', ...extra }, body);
  const line = (cells, i) => h('div', { alignItems: 'center', height: 50, borderTop: i ? `1px solid ${C.line}` : 'none', gap: 12 }, ...cells);
  const txt = (s, size, color = C.ink, w = 600, extra = {}) => h('div', { fontFamily: F.sans, fontSize: size, fontWeight: w, color, ...extra }, s);
  const mon = (s, size, color = C.muted, extra = {}) => h('div', { fontFamily: F.mono, fontSize: size, fontWeight: 600, color, ...extra }, s);
  if (X.kind == 'overview') {
    const champs = B.champions.slice(0, 7).map((c, i) => line([mon(String(c.y), 20, C.ink, { width: 58 }), hCrest(mg(c.done ? c.champ : c.top || ''), 32),
      h('div', { flexDirection: 'column', flex: 1 }, txt(c.done ? c.champ : 'Under way', 22, C.ink, 700), mon(c.done ? `${c.score} over ${c.runner}` : (B.seasons.find(s => s.y == c.y)?.regFinal ? `${c.top} is the 1 seed` : `${c.top} leads`), 14))], i));
    const rows = B.standings.slice(0, 7).map((r, i) => line([mon(String(i + 1), 18, C.muted, { width: 22 }), hCrest(mg(r.m), 30), txt(r.m, 22, C.ink, 600, { flex: 1 }),
      mon(r.record, 19, C.ink, { width: 92, justifyContent: 'flex-end' }), mon(r.titles ? `${r.titles}×` : '–', 22, C.ink, { width: 44, justifyContent: 'flex-end' })], i));
    return frame(`LEAGUE HISTORY · ${B.from}–${B.to}`, null, null, h('div', { gap: 22, marginTop: 18 },
      h('div', { flexDirection: 'column', flex: 1 }, txt('CHAMPIONS', 26, C.ink, 900, { fontFamily: F.display }), box(champs, { marginTop: 8 })),
      h('div', { flexDirection: 'column', flex: 1 }, txt('ALL-TIME STANDINGS', 26, C.ink, 900, { fontFamily: F.display }), box(rows, { marginTop: 8 }))));
  }
  if (X.kind == 'year') {
    const S = X.S, head = S.done ? S.champ : 'Under way', hm = mg(S.done ? S.champ : S.top || '');
    const facts = [
      S.done && S.slot && ['DRAFT SLOT', `${ordinal(S.slot)} pick`],
      S.done && S.mvp && ['TOP PLAYER', `${S.mvp.name}, ${f2(S.mvp.pts)}`],
      S.regFinal && S.top && ['1 SEED', S.top],
      S.pointsLeader && ['MOST POINTS', `${S.pointsLeader.m}, ${f2(S.pointsLeader.pf)}`],
      S.done && S.last && ['LAST PLACE', S.last]].filter(Boolean);
    const left = box([
      h('div', { fontFamily: F.display, fontSize: 92, fontWeight: 900, lineHeight: 0.9, color: C.ink, marginTop: 14 }, String(S.y)),
      mon(S.done ? 'CHAMPION' : S.regFinal ? 'PLAYOFFS UNDER WAY' : 'REGULAR SEASON', 15, C.muted, { marginTop: 14, letterSpacing: 2 }),
      h('div', { alignItems: 'center', gap: 12, marginTop: 6 }, hCrest(hm, 44), txt(head.toUpperCase(), 40, C.ink, 900, { fontFamily: F.display })),
      S.done ? txt(`Beat ${S.runner} ${S.score} in the final.`, 20, C.ink, 500, { marginTop: 6 }) : null,
      h('div', { flexWrap: 'wrap', marginTop: 14, paddingTop: 10, paddingBottom: 12, borderTop: `1px solid ${C.line}` },
        ...facts.map(([k, v]) => h('div', { flexDirection: 'column', width: '50%', marginTop: 6 }, mon(k, 13, C.muted, { letterSpacing: 2 }), txt(v, 18, C.ink, 600))))], { width: 470 });
    const T = S.teams.slice(0, 10), tall = T.length > 8 ? 44 : 52;
    const right = box(T.map((t, i) => h('div', { alignItems: 'center', height: tall, borderTop: i ? `1px solid ${C.line}` : 'none', gap: 10 },
      mon(String(S.done ? t.place : t.rank), 16, C.muted, { width: 22 }), hCrest(mg(t.m), 28), txt(t.m, 21, C.ink, 600, { flex: 1 }),
      mon(t.record, 17, C.ink, { width: 74, justifyContent: 'flex-end' }), mon(f2(t.pf), 16, C.muted, { width: 92, justifyContent: 'flex-end' }))), { flex: 1 });
    return frame(`LEAGUE HISTORY · ${S.y} SEASON`, null, null, h('div', { gap: 20, marginTop: 18 }, left, right));
  }
  if (X.kind == 'record') {
    const R = X.R, rows = R.rows.slice(0, 10), big = String(R.value);
    const left = box([
      mon(R.title.toUpperCase(), 16, C.muted, { marginTop: 18, letterSpacing: 2 }),
      h('div', { alignItems: 'center', gap: 12, marginTop: 16 }, hCrest(mg(R.m), 50),
        h('div', { flexDirection: 'column', flex: 1, minWidth: 0 }, txt(R.who, R.who.length > 18 ? 26 : 34, C.ink, 700, { lineHeight: 1.1 }),
          R.rows[0]?.sub ? mon(R.rows[0].sub, 15, C.muted, { marginTop: 4, lineHeight: 1.3 }) : null)),
      h('div', { fontFamily: F.display, fontSize: big.length > 8 ? 76 : 96, fontWeight: 900, lineHeight: 1, color: C.ink, marginTop: 18 }, big),
      mon(R.unit, 15, C.muted, { marginTop: 6, lineHeight: 1.3 }),
      txt(R.line, R.line.length > 150 ? 18 : 21, C.ink, 500, { marginTop: 16, paddingTop: 14, paddingBottom: 18, borderTop: `1px solid ${C.line}`, lineHeight: 1.35 })], { width: 470 });
    const right = box(rows.map((r, i) => h('div', { alignItems: 'center', height: 47, borderTop: i ? `1px solid ${C.line}` : 'none', gap: 10 },
      mon(String(r.rank).padStart(2, '0'), 15, C.muted, { width: 24 }), hCrest(mg(r.m), 26),
      h('div', { flexDirection: 'column', flex: 1, minWidth: 0 }, txt(r.who.length > 24 ? r.who.slice(0, 23) + '…' : r.who, 19, C.ink, 600),
        r.sub ? mon(r.sub.length > 34 ? r.sub.slice(0, 33) + '…' : r.sub, 12, C.muted, { marginTop: 1 }) : null),
      mon(String(r.value), 18, C.ink, { justifyContent: 'flex-end' }))), { flex: 1 });
    return frame(`LEAGUE HISTORY · ${X.G.group.toUpperCase()} · ${B.from}–${B.to}`, null, null, h('div', { gap: 20, marginTop: 18 }, left, right));
  }
  const recs = X.G.records.slice(0, 6);
  const card = a => h('div', { width: 348, height: 214, flexDirection: 'column', background: W, border: `1px solid ${C.line}`, borderRadius: 16, padding: '14px 16px' },
    mon(a.title.toUpperCase(), 14, C.muted, { letterSpacing: 2 }),
    h('div', { alignItems: 'center', gap: 10, marginTop: 14 }, hCrest(mg(a.m), 36),
      h('div', { flexDirection: 'column', flexGrow: 1, flexShrink: 1, width: 120 }, txt(a.who, a.who.length > 16 ? 18 : 23, C.ink, 600),
        a.rows[0]?.sub ? mon(a.rows[0].sub, 13, C.muted, { marginTop: 3, lineHeight: 1.25 }) : null),
      h('div', { flexDirection: 'column', alignItems: 'flex-end' },
        h('div', { fontFamily: F.display, fontSize: String(a.value).length > 7 ? 40 : 50, fontWeight: 900, lineHeight: 1, color: C.ink }, String(a.value)),
        mon(a.unit, 13, C.muted, { marginTop: 3, maxWidth: 190, textAlign: 'right', justifyContent: 'flex-end', lineHeight: 1.25 }))),
    a.rows[1] ? h('div', { alignItems: 'center', gap: 7, marginTop: 'auto', paddingTop: 10, borderTop: `1px dashed ${C.line}`, fontFamily: F.mono, fontSize: 14, fontWeight: 600, color: C.muted },
      h('div', {}, 'Next'), hCrest(mg(a.rows[1].m), 20), h('div', { color: C.ink }, a.rows[1].who.length > 18 ? a.rows[1].who.slice(0, 17) + '…' : a.rows[1].who), h('div', {}, String(a.rows[1].value) + (a.rows[1].sub && a.rows[1].sub.length <= 8 ? ' · ' + a.rows[1].sub : ''))) : null);
  const total = X.G.total || X.G.records.length;
  return frame(`LEAGUE HISTORY · ${X.G.group.toUpperCase()}${total > 6 ? ` · 6 OF ${total}` : ''}`, null, null,
    h('div', { flexWrap: 'wrap', gap: 12, marginTop: 22 }, ...recs.map(card)));
}

function historyMeta(X) {
  const { B } = X;
  if (X.kind == 'overview') return {
    title: `League history · ${B.from}–${B.to} · 9FEAMG`,
    desc: 'Champions: ' + B.champions.filter(c => c.done).map(c => `${c.y} ${c.champ}`).join(', ') + '. ' + B.standings.slice(0, 3).map(r => `${r.m} ${r.record}${r.titles ? ', ' + r.titles + (r.titles == 1 ? ' title' : ' titles') : ''}`).join(' · ') + '.',
    ver: [B.champions.map(c => [c.y, c.champ, c.top]), B.standings.slice(0, 8).map(r => [r.m, r.record, r.titles])] };
  if (X.kind == 'record') { const R = X.R; return {
    title: `${R.title} · League history · 9FEAMG`,
    desc: R.line + (R.rows[1] ? ` Next: ${R.rows[1].who} ${R.rows[1].value}.` : ''),
    ver: [R.id, R.line, R.rows.slice(0, 10).map(r => [r.who, r.value, r.sub])] }; }
  if (X.kind == 'year') { const S = X.S; return {
    title: `${S.y} season · ${S.done ? 'Champion: ' + S.champ : 'under way'} · 9FEAMG`,
    desc: (S.done ? `${S.champ} beat ${S.runner} ${S.score} in the final. ` : '') + S.teams.slice(0, 4).map(t => `${S.done ? t.place : t.rank}. ${t.m} ${t.record}`).join(' · ') + '.',
    ver: [S.y, S.champ, S.teams.map(t => [t.m, t.record, t.pf, t.place])] }; }
  return {
    title: `League history · ${X.G.group} · ${B.from}–${B.to} · 9FEAMG`,
    desc: X.G.records.slice(0, 3).map(a => `${a.title}: ${a.who} ${a.value}`).join(' · ') + '.',
    ver: X.G.records.map(a => [a.title, a.who, a.value, a.rows[1]?.who, a.rows[1]?.value]) };
}

async function sectionRoute(url, request, name) {
  const tsec = name.match(/^team-([a-z0-9-]+?)-(awards|weeks|h2h)$/);
  const team = !tsec && name.match(/^team-([a-z0-9-]+)$/), wkm = name.match(/^w(\d+)$/), aws = name.match(/^awards-([a-z-]+)$/);
  const hx = name.match(/^history(?:-([a-z0-9-]+))?$/);
  if (hx) return historyRoute(url, request, name, hx[1] || null);
  const kind = name == 'standings' || name == 'power' || name == 'booth' || name == 'odds' || name == 'bracket' || name == 'awards' ? name : aws ? 'awards' : name == 'wire-week' || name == 'wire-season' ? 'wire' : tsec ? 'teamsec' : team ? 'team' : wkm ? 'week' : null;
  if (!kind) return null;
  const dest = new URL(kind == 'awards' ? (aws ? '/#awards-' + aws[1] : '/#awards') : kind == 'standings' ? '/#season' : kind == 'power' ? '/#power' : kind == 'odds' ? '/#odds' : kind == 'bracket' ? '/#bracket' : kind == 'booth' ? '/#booth' : kind == 'wire' ? (name == 'wire-season' ? '/#wire-season' : '/#wire') : kind == 'team' ? '/#team-' + team[1] : kind == 'teamsec' ? `/#team-${tsec[1]}-${tsec[2]}` : '/#w' + wkm[1], url.origin).href;
  const fallback = () => Response.redirect(new URL('/og.png', url.origin).href, 302), isImg = url.searchParams.has('img');
  const person = !isImg && !BOTS.test(request.headers.get('user-agent') || '');
  let season, st, data = null;
  try { season = await loadSeason(url.origin); st = seasonStats(season, null); } catch { return person ? Response.redirect(dest, 302) : fallback(); }
  if (kind == 'team') { const [box, tx, yahoo] = await Promise.all([loadBox(url.origin).catch(() => null), loadTx(url.origin), readData().catch(() => null)]); data = teamOf(season, seasonStats(season, box), team[1], tx, yahoo); }
  if (kind == 'teamsec') { const [box, tx] = await Promise.all([loadBox(url.origin).catch(() => null), loadTx(url.origin).catch(() => null)]); data = teamSecOf(season, seasonStats(season, box), box, tx, tsec[1], tsec[2]); }
  if (kind == 'week') data = weekOf(season, st, +wkm[1]);
  if (kind == 'booth') data = boothOf(season);
  if (kind == 'odds' || kind == 'bracket') {
    // The live week's rosters, as the site reads them, so the card's odds match the page's.
    let rosters = null;
    try { const r = await fetch(new URL('/uploads/9feamg-rosters.json', dataOrigin(url.origin)), { cache: 'no-store' }); rosters = r.ok ? await r.json() : null; } catch { /* Yahoo's projections alone then */ }
    if (rosters) try { rosters = liveRosters(rosters, await readData()); } catch { /* the file's lineups then */ }
    data = kind == 'odds' ? oddsOf(season, st, rosters) : bracketOf(season, st, rosters);
  }
  if (kind == 'awards') { const [box, tx] = await Promise.all([loadBox(url.origin).catch(() => null), loadTx(url.origin).catch(() => null)]); data = awardsOf(season, box, aws?.[1], tx, st); }
  if (kind == 'wire') { const tx = await loadTx(url.origin); if (!tx) return isImg ? fallback() : Response.redirect(dest, 302); data = wireOf(season, tx, await loadBox(url.origin), name == 'wire-season' ? 'season' : 'week'); }
  if ((kind == 'team' || kind == 'teamsec' || kind == 'week' || kind == 'booth' || kind == 'odds' || kind == 'awards') && !data) return isImg ? fallback() : Response.redirect(dest, 302);
  if (!st.NF && kind != 'week' && kind != 'booth') return isImg ? fallback() : Response.redirect(dest, 302);
  if (isImg) {
    const card = kind == 'awards' ? awardsCard(data) : kind == 'standings' ? standingsCard(season, st) : kind == 'power' ? powerCard(season, st) : kind == 'odds' ? oddsCard(data) : kind == 'bracket' ? bracketCard(data) : kind == 'wire' ? wireCard(data) : kind == 'team' ? teamCard(data) : kind == 'teamsec' ? teamSecCard(data) : kind == 'booth' ? boothCard(data) : weekCard(data);
    return new ImageResponse(card, { width: 1200, height: 630, fonts: await fonts(), headers: { 'cache-control': 'public, max-age=300, s-maxage=300' } });
  }
  let title, desc, ver;
  if (kind == 'awards') {
    title = `Season awards · ${data.section ? data.section + ' · ' : ''}through week ${data.through} · 9FEAMG`;
    desc = data.awards.slice(0, 3).map(a => `${a.title}: ${a.m} ${a.value}`).join(' · ') + '.';
    ver = [data.awards.map(a => [a.title, a.m, a.value, a.next?.m, a.next?.value]), (data.trophy || []).map(t => [t.m, t.n, t.good])];
  } else if (kind == 'standings') {
    const rows = [...st.rows].sort((a, b) => b.w - a.w || b.pf - a.pf);
    title = `Standings · through week ${st.NF} · 9FEAMG`;
    desc = rows.slice(0, 3).map((r, i) => `${i + 1}. ${r.m} ${r.w}–${r.l}`).join(' · ') + `. Top ${season.playoffTeams || 6} make the playoffs.`;
    ver = rows.map(r => [r.m, r.w, r.pf]);
  } else if (kind == 'odds') {
    if (data.title) { title = `Title odds${data.live ? ' · Week ' + data.liveWeek + (data.early ? ' preview' : ' live') : ''} · 9FEAMG`;
      desc = data.rows.slice(0, 3).map(x => `${x.m} ${data.pct(x.o, 'playoffs')}`).join(' · ') + ' to win the title. Toilet Bowl King: ' + data.rows.filter(x => !x.o.kingOut).sort((a, b) => b.o.king - a.o.king).map(x => `${x.m} ${data.pct(x.o, 'toilet')}`).join(', ') + '.'; } else {
    title = `Playoff odds · through week ${data.NF} · 9FEAMG`;
    desc = data.rows.slice(0, 3).map(x => `${x.m} ${data.pct(x.o, 'playoffs')}`).join(' · ') + ' to make the playoffs. On the bubble: ' + data.rows.slice(5, 7).map(x => `${x.m} ${data.pct(x.o, 'playoffs')}`).join(', ') + '.'; }
    ver = data.rows.map(x => [x.m, data.pct(x.o, 'playoffs'), data.pct(x.o, 'bye'), data.pct(x.o, 'toilet'), x.ch]);
  } else if (kind == 'bracket') {
    const v = (g, i) => `${g.a.n} ${g.a.m} v ${g.b.n} ${g.b.m}`;
    title = (data.champion ? `Champion: ${data.champion}` : data.games ? `Playoffs · Week ${data.wk}` : `Playoff picture · through week ${data.NF}`) + ' · 9FEAMG';
    desc = data.champion ? `Toilet Bowl King: ${data.king}.` : data.games ? data.games.map(g => `${g.label}: ${g.a.m}${g.a.score != null ? ' ' + g.a.score.toFixed(2) : ''} v ${g.b.m}${g.b.score != null ? ' ' + g.b.score.toFixed(2) : ''}`).join(' · ')
      : `If it ended today: ${data.byes.map(s => s.n + ' ' + s.m).join(' and ')} on byes; ${data.champ.map(v).join(', ')}. Toilet Bowl side: ${data.toilet.map(v).join(', ')}.`;
    ver = [data.wk, data.champion, data.king, (data.games || data.champ.concat(data.toilet)).map(g => [g.a.m, g.b.m, g.a.score, g.b.score]), (data.plan || []).map(r => r.games.map(g => g.pa == null ? null : oddsPct(g.pa)))];
  } else if (kind == 'power') {
    const pr = powerRanks(season, st.NF), note = season.powerNotes?.[st.NF]?.[pr[0].m];
    title = `Power rankings · through week ${st.NF} · 9FEAMG`;
    desc = pr.slice(0, 3).map((r, i) => `${i + 1}. ${r.m} ${r.score.toFixed(1)}`).join(' · ') + '.' + (note ? ` ${pr[0].m}: ${note}` : '');
    ver = pr.map(r => [r.m, r.score.toFixed(1)]);
  } else if (kind == 'wire') {
    title = (data.mode == 'season' ? 'Wire · season' : `Wire · Week ${data.wk}`) + ' · 9FEAMG';
    desc = data.line + ' ' + data.rows.filter(r => r.n).slice(0, 3).map(r => `${r.m} ${r.n} add${r.n == 1 ? '' : 's'} (${r.rec})`).join(' · ') + (data.total ? '.' : '');
    ver = [data.line, data.rows.map(r => [r.m, r.n, r.rec])];
  } else if (kind == 'booth') {
    title = `The Booth · Week ${data.wk} · ${data.label} · 9FEAMG`;
    desc = data.rows[0]?.text || '';
    ver = [data.wk, data.label, data.when, data.rows.map(r => r.text)];
  } else if (kind == 'teamsec') {
    const label = { awards: 'awards', weeks: 'week by week', h2h: 'head-to-head' }[data.sec];
    title = `${data.m} · ${label} · through week ${data.NF} · 9FEAMG`;
    if (data.sec == 'awards') { desc = data.awards.length ? data.awards.slice(0, 3).map(a => `${a.title}: ${a.value}${a.unit ? ' ' + a.unit : ''}`).join(' · ') + (data.awards.length > 3 ? ` · ${data.awards.length - 3} more` : '') + '.' : 'No awards yet.'; ver = data.awards.map(a => [a.title, a.value]); }
    else if (data.sec == 'weeks') { const W = data.weeks, hi = W.reduce((p, q) => q.a > p.a ? q : p), lo = W.reduce((p, q) => q.a < p.a ? q : p);
      desc = `${data.rec}. High ${hi.a.toFixed(2)} in Week ${hi.w}, low ${lo.a.toFixed(2)} in Week ${lo.w}. Above the league average in ${W.filter(x => x.a > x.avg).length} of ${W.length} weeks.`; ver = W.map(x => [x.w, x.a, x.b]); }
    else { const R = data.rows, best = R.reduce((p, q) => q.apw - q.apl > p.apw - p.apl ? q : p), worst = R.reduce((p, q) => q.apw - q.apl < p.apw - p.apl ? q : p);
      desc = `Real games ${data.rec}. All-play: best against ${best.m} (${best.apw}–${best.apl}), worst against ${worst.m} (${worst.apw}–${worst.apl}).`; ver = R.map(x => [x.m, x.hw, x.hl, x.apw, x.apl]); }
  } else if (kind == 'team') {
    title = `${data.m} · ${data.rec}, ${ordinal(data.place)} · 9FEAMG`;
    desc = [`PF ${data.pf.toFixed(1)} (${ordinal(data.pfRank)}), PA ${data.pa.toFixed(1)}, luck ${signed(data.luck)}.`, data.week ? data.week + '.' : '', data.roast].filter(Boolean).join(' ');
    ver = [data.rec, data.pf, data.pa, data.luck, data.week, data.roast];
  } else {
    title = `Week ${data.wk} · ${data.live ? (data.early ? 'preview' : 'live') : 'final'} · 9FEAMG`;
    desc = data.games.map(g => `${g.a.m} ${g.a.score.toFixed(2)}–${g.b.score.toFixed(2)} ${g.b.m}`).join(' · ') + (data.live ? ' (projected)' : '');
    ver = data.games.map(g => [g.a.score, g.a.now, g.b.score, g.b.now]).concat([data.asOf, data.early]);
  }
  const e = escapeHtml, img = new URL(`/api/section?name=${name}&img=1&v=${hash(JSON.stringify(ver))}`, url.origin).href;
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${e(title)}</title>
<meta name="description" content="${e(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="9FEAMG">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(desc)}">
<meta property="og:url" content="${e(new URL('/s/' + name, url.origin).href)}">
<meta property="og:image" content="${e(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
${person ? goTo(dest) : ''}</head><body><a href="${e(dest)}">${e(title)}</a></body></html>`, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', vary: 'User-Agent' } });
}


async function historyRoute(url, request, name, part) {
  const dest = new URL(part ? '/#history-' + part : '/#history', url.origin).href;
  const isImg = url.searchParams.has('img'), person = !isImg && !BOTS.test(request.headers.get('user-agent') || '');
  const fallback = () => Response.redirect(new URL('/og.png', url.origin).href, 302);
  if (part && !/^\d{4}$/.test(part) && !HIST_TABS[part] && !histSec(part)) return null;
  let X = null;
  try { X = await historyOf(url, await loadSeason(url.origin), part); } catch { /* sent on to the page */ }
  if (!X) return isImg ? fallback() : Response.redirect(dest, 302);
  if (isImg) return new ImageResponse(historyCard(X), { width: 1200, height: 630, fonts: await fonts(), headers: { 'cache-control': 'public, max-age=300, s-maxage=300' } });
  const { title, desc, ver } = historyMeta(X), e = escapeHtml;
  const img = new URL(`/api/section?name=${name}&img=1&v=${hash(JSON.stringify(ver))}`, url.origin).href;
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${e(title)}</title>
<meta name="description" content="${e(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="9FEAMG">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(desc)}">
<meta property="og:url" content="${e(new URL('/s/' + name, url.origin).href)}">
<meta property="og:image" content="${e(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
${person ? goTo(dest) : ''}</head><body><a href="${e(dest)}">${e(title)}</a></body></html>`, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', vary: 'User-Agent' } });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const name = url.searchParams.get('name') || '';
    const mm = name.match(/^w(\d+)-([a-z0-9-]+?)-vs-([a-z0-9-]+)$/);
    if (mm) return matchupRoute(url, request, mm);
    const sec = await sectionRoute(url, request, name);
    if (sec) return sec;
    if (!CHARTS[name]) return Response.redirect(new URL('/', url.origin).href, 302);
    const isImg = url.searchParams.has('img'), dest = new URL('/#' + name, url.origin).href;
    const person = !isImg && !BOTS.test(request.headers.get('user-agent') || '');
    let st, L = null, LW;
    try {
      const season = await loadSeason(url.origin);
      const box = await loadBox(url.origin);
      st = seasonStats(season, box);
      // The draft and the transactions say how each player arrived.
      if (name == 'src') { const [draft, tx] = await Promise.all([fetch(new URL('/uploads/9feamg-draft-rosters.json', dataOrigin(url.origin))).then(r => r.ok ? r.json() : null).catch(() => null), loadTx(url.origin)]); st.src = draft ? pointSources(season, box, draft, tx).filter(r => r.total > 0) : []; }
      LW = season.live?.week ?? st.NF;
      if (name == 'ledger') L = await ledgerOf(season);
    } catch { return Response.redirect(person ? dest : new URL('/og.png', url.origin).href, 302); }
    if ((name == 'bench' && !st.maxOk) || (name == 'src' && !st.src.length)) return isImg ? Response.redirect(new URL('/og.png', url.origin).href, 302) : Response.redirect(new URL('/#bench', url.origin).href, 302);
    if (isImg) return image(name, st, L, LW);

    const title = `${CHARTS[name]} · through week ${name == 'ledger' ? LW : st.NF} · 9FEAMG`, desc = summary(name, st, L), e = escapeHtml;
    const v = hash(JSON.stringify(name == 'ledger' ? L : [st.rows.map(r => [r.pf, r.pa, r.luck, r.max, r.xw, r.w]), st.src]));
    const img = new URL(`/api/section?name=${name}&img=1&v=${v}`, url.origin).href;
    return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${e(title)}</title>
<meta name="description" content="${e(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="9FEAMG">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(desc)}">
<meta property="og:url" content="${e(new URL('/s/' + name, url.origin).href)}">
<meta property="og:image" content="${e(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
${person ? goTo(dest) : ''}</head><body><a href="/#${name}">${e(title)}</a></body></html>`, {
      // Bots and people share this URL, so never let the CDN hand the bot page to a person.
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', vary: 'User-Agent' } });
  }
};
