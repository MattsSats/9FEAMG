// /api/yahoo/history : the league's full Yahoo history, 2022 to now (Matt, Dec 19, 2026), for checking
// other record books (fantasyhoff.com) against Yahoo with scripts/history-compare.mjs. Admin only, like
// /api/yahoo/sync: open it for the key form, or send Authorization: Bearer <ADMIN_KEY>. It walks Yahoo's
// renew chain back from this season's league, saves each season to the private Blob store
// (yahoo/history/<season>.json) and answers with all of them as one JSON download. Finished seasons are
// pulled once and then served from the store; ?season=2023 pulls just that one again, ?refresh=1 all.
// Nothing here is shown on the site.
// Season shape: { season, leagueKey, name, startWeek, endWeek, playoffStartWeek, numPlayoffTeams, settings,
//   teams: [{ teamKey, teamId, name, managers: [{ nickname, guid }], rank, seed, wins, losses, ties, pf, pa }],
//   weeks: { [w]: [{ kind: 'regular' | 'playoffs' | 'consolation', winner, tied, teams: [{ teamKey, pts, proj }] }] },
//   rosters: { [w]: { [teamKey]: [[slot, name, nfl, pos, pts, playerKey]] } },
//   draft: [{ pick, round, teamKey, playerKey, name, pos, cost }],
//   tx: [{ key, type, ts, faab, players: [{ playerKey, name, pos, type, from, to, fromType, toType }] }] }
import { accessToken, readJson, writeJson, yahoo, merge, list, num, isAdmin, keyForm } from '../_yahoo.js';
import { findLeague } from './sync.js';

const path = s => `yahoo/history/${s}.json`;

// Yahoo answers 999 ("Request denied") when it's asked too fast (Dec 19, 2026: ten roster reads at a time
// tripped it in 2022). Every read here waits and tries again, up to about a minute.
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function yget(p, token) {
  for (let i = 0; ; i++) {
    try { return await yahoo(p, token); }
    catch (e) { if (!/Yahoo (999|429|5\d\d)/.test(e.message) || i >= 6) throw e; await sleep(1000 * 2 ** i); }
  }
}

// Runs fn over items, n at a time.
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

const nameOf = x => {
  const pos = (x.primary_position || x.display_position || '').split(',')[0];
  return { pos, name: pos == 'DEF' ? (x.name?.full || x.name?.last) : x.name?.full };
};

async function teamsOf(token, key) {
  const lg = merge((await yget(`league/${key}/standings`, token)).league);
  return list(lg.standings?.['0']?.teams, 'team').map(t => {
    const x = merge(t[0]), s = t[2]?.team_standings || merge(t).team_standings || {};
    const pts = t[1]?.team_points || {};
    return {
      teamKey: x.team_key, teamId: +x.team_id, name: x.name,
      managers: list(x.managers, 'manager').map(m => ({ nickname: m.nickname, guid: m.guid })),
      rank: +s.rank || null, seed: +s.playoff_seed || null,
      wins: +s.outcome_totals?.wins || 0, losses: +s.outcome_totals?.losses || 0, ties: +s.outcome_totals?.ties || 0,
      pf: num(s.points_for ?? pts.total), pa: num(s.points_against)
    };
  });
}

async function weekOf(token, key, w) {
  const lg = merge((await yget(`league/${key}/scoreboard;week=${w}`, token)).league);
  return list(lg.scoreboard?.['0']?.matchups, 'matchup').map(mu => ({
    kind: mu.is_consolation == '1' ? 'consolation' : mu.is_playoffs == '1' ? 'playoffs' : 'regular',
    status: mu.status, winner: mu.winner_team_key || null, tied: mu.is_tied == '1',
    teams: list(mu['0']?.teams, 'team').map(t => merge(t)).map(t => ({ teamKey: t.team_key, pts: num(t.team_points?.total), proj: num(t.team_projected_points?.total) }))
  }));
}

async function rosterOf(token, teamKey, w) {
  const roster = merge((await yget(`team/${teamKey}/roster;week=${w}/players/stats;type=week;week=${w}`, token)).team).roster;
  return list(roster?.['0']?.players, 'player').map(p => {
    const x = merge(p), { pos, name } = nameOf(x);
    return [merge(x.selected_position).position || 'BN', name, x.editorial_team_abbr || '', pos, num(x.player_points?.total), x.player_key];
  });
}

async function draftOf(token, key) {
  const lg = merge((await yget(`league/${key}/draftresults`, token)).league);
  const picks = list(lg.draft_results, 'draft_result').map(d => ({ pick: +d.pick, round: +d.round, teamKey: d.team_key, playerKey: d.player_key, cost: d.cost != null ? +d.cost : null }));
  const keys = [...new Set(picks.map(p => p.playerKey).filter(Boolean))], names = {};
  const batches = [];
  for (let i = 0; i < keys.length; i += 25) batches.push(keys.slice(i, i + 25));
  await pool(batches, 2, async b => {
    const ps = list(merge((await yget(`league/${key}/players;player_keys=${b.join(',')}`, token)).league).players, 'player');
    for (const p of ps) { const x = merge(p); names[x.player_key] = nameOf(x); }
  });
  return picks.map(p => ({ ...p, ...(names[p.playerKey] || {}) }));
}

async function txOf(token, key) {
  const out = [];
  for (let start = 0; start < 3000; start += 25) {
    const page = list(merge((await yget(`league/${key}/transactions;start=${start};count=25`, token)).league).transactions, 'transaction');
    for (const tr of page) {
      const m = merge(tr[0]);
      if (m.status != 'successful') continue;
      out.push({
        key: m.transaction_key, type: m.type, ts: +m.timestamp, faab: m.faab_bid != null ? +m.faab_bid : null,
        trader: m.trader_team_key || null, tradee: m.tradee_team_key || null,
        players: list(merge(tr[1]).players, 'player').map(p => {
          const x = merge(p[0]), d = merge(p[1]?.transaction_data), { pos, name } = nameOf(x);
          return { playerKey: x.player_key, name, pos, type: d.type, from: d.source_team_key || null, to: d.destination_team_key || null, fromType: d.source_type, toType: d.destination_type };
        })
      });
    }
    if (page.length < 25) break;
  }
  return out;
}

async function pullSeason(token, key) {
  const fc = await yget(`league/${key}/settings`, token);
  const lg = merge(fc.league), st = merge(lg.settings);
  const current = +lg.current_week || +lg.end_week, finished = lg.is_finished == 1 || lg.is_finished == '1';
  const last = finished ? +lg.end_week : Math.min(+lg.end_week, current);
  const teams = await teamsOf(token, key);
  const ws = []; for (let w = +lg.start_week; w <= last; w++) ws.push(w);
  const weekList = await pool(ws, 3, w => weekOf(token, key, w));
  const weeks = {}, rosters = {};
  ws.forEach((w, i) => { weeks[w] = weekList[i]; });
  // Rosters only for weeks that have started.
  const jobs = ws.filter(w => weeks[w].some(m => m.status != 'preevent')).flatMap(w => teams.map(t => [w, t.teamKey]));
  const rs = await pool(jobs, 3, ([w, tk]) => rosterOf(token, tk, w));
  jobs.forEach(([w, tk], i) => { (rosters[w] ||= {})[tk] = rs[i]; });
  const [draft, tx] = await Promise.all([draftOf(token, key).catch(e => ({ error: e.message })), txOf(token, key).catch(e => ({ error: e.message }))]);
  return {
    pulledAt: new Date().toISOString(), finished, season: +lg.season, leagueKey: key, name: lg.name, renew: lg.renew || null,
    startWeek: +lg.start_week, endWeek: +lg.end_week, currentWeek: current,
    playoffStartWeek: +st.playoff_start_week || null, numPlayoffTeams: +st.num_playoff_teams || null,
    settings: { usesPlayoff: st.uses_playoff, consolation: st.has_playoff_consolation_games, playoffReseeding: st.uses_playoff_reseeding, waiverType: st.waiver_type, usesFaab: st.uses_faab, tradeEnd: st.trade_end_date, rosterPositions: list(st.roster_positions, 'roster_position').map(r => [r.position, +r.count]) },
    teams, weeks, rosters, draft, tx
  };
}

export async function history(origin, { only, refresh } = {}) {
  const auth = await accessToken(origin), token = auth.access_token;
  let key = auth.league_key || await findLeague(token, auth);
  const seasons = [], log = [];
  for (let guard = 0; key && guard < 15; guard++) {
    const lg = merge((await yget(`league/${key}`, token)).league);
    const s = +lg.season;
    // A finished season comes from the store unless it's asked for again; the live one (and a season
    // asked for by ?season) is pulled fresh.
    const stored = refresh || only == s ? null : await readJson(path(s)).catch(() => null);
    let data;
    // The season in progress is reused for 6 hours, so a run that stopped partway doesn't redo it.
    const recent = stored && Date.now() - Date.parse(stored.pulledAt) < 6 * 3600e3;
    if ((stored?.finished || recent) && stored.leagueKey == key) { data = stored; log.push(`${s}: from store${stored.finished ? '' : ' (pulled ' + stored.pulledAt + ')'}`); }
    else if (only && only != s && stored) { data = stored; log.push(`${s}: from store (not re-pulled)`); }
    else { data = await pullSeason(token, key); await writeJson(path(s), data); log.push(`${s}: pulled from Yahoo`); }
    seasons.push(data);
    // renew is "<game id>_<league id>" of last season's league.
    key = lg.renew ? lg.renew.replace('_', '.l.') : null;
  }
  return { pulledAt: new Date().toISOString(), log, seasons: seasons.sort((a, b) => a.season - b.season) };
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (!(await isAdmin(request))) {
      if (request.method == 'POST') return new Response('Not allowed.', { status: 403 });
      return keyForm('9FEAMG Yahoo history', url.pathname + url.search, 'Pull history',
        '<p>Pulls every season from Yahoo and downloads it as one JSON file. Takes a minute or two the first time.</p>');
    }
    try {
      const only = +url.searchParams.get('season') || null, refresh = url.searchParams.get('refresh') == '1';
      const r = await history(url.origin, { only, refresh });
      return new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="9feamg-yahoo-history.json"', 'cache-control': 'no-store' } });
    } catch (e) {
      return Response.json({ ok: false, error: e.message }, { status: 502, headers: { 'cache-control': 'no-store' } });
    }
  }
};
