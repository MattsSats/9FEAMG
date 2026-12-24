// ESPN's public fantasy player feed (no key), read in pages of 100 (Matt, Dec 24, 2026): asked for every
// player at once it's about 12 MB, and ESPN started cutting that download off partway. Used by
// api/yahoo/sync.js, scripts/espn-proj.mjs and scripts/roster-strength.mjs.
// Returns every QB, RB, WR, TE, K and D/ST with week `w`'s stats and projections. scoring: 1 standard,
// 3 PPR. The pages load together; one that fails is tried twice more. If any page still fails it throws:
// a partial list would look like players ESPN doesn't project. `ms` is the limit for the whole read.
const SIZE = 100, PAGES = 12, TRIES = 3; // about 1,070 players in December 2026: 11 pages, and a spare
export async function espnPlayers(season, w, scoring, ms = 30000) {
  const signal = AbortSignal.timeout(ms);
  const page = async i => {
    const filter = { players: { filterSlotIds: { value: [0, 2, 4, 6, 16, 17] }, filterStatsForTopScoringPeriodIds: { value: 2, additionalValue: [`11${season}${w}`] }, sortPercOwned: { sortPriority: 1, sortAsc: false }, limit: SIZE, offset: i * SIZE } };
    for (let n = 1; ; n++) try {
      const r = await fetch(`https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${season}/segments/0/leaguedefaults/${scoring}?view=kona_player_info`,
        { headers: { 'x-fantasy-filter': JSON.stringify(filter), accept: 'application/json' }, signal });
      if (!r.ok) throw new Error(`ESPN ${r.status}`);
      return ((await r.json()).players || []).map(x => x.player);
    } catch (e) { if (n >= TRIES || signal.aborted) throw e; await new Promise(ok => setTimeout(ok, 250 * n)); }
  };
  const pages = await Promise.all(Array.from({ length: PAGES }, (_, i) => page(i)));
  while (pages.at(-1).length == SIZE) pages.push(await page(pages.length));
  // By id, so a player who moves between pages mid-read isn't counted twice.
  const all = [...new Map(pages.flat().map(p => [p.id, p])).values()];
  if (!all.length) throw new Error('ESPN sent no players');
  return all;
}
