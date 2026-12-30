// 9FEAMG season data. This is the file to edit each week; the site recalculates
// standings, luck, all-play records and charts from it.
//
// Weekly routine:
//   During a live week  -> update `live.scores` and `live.playerPoints`.
//   When a week goes final:
//     1. append each manager's final score to `scores` (one number per week)
//     2. add the week's Yahoo box scores to uploads/9feamg-boxscores.json
//        (Max PF and bench points are calculated from them)
//     3. set `live` to the new week (add its matchups to `schedule`), or null
//     4. add a caption / booth lines for the week if you want them
//   Then commit and push. Data changes don't need `node build.cjs`.
window.SEASON = {
  year: 2026,
  regularSeasonWeeks: 14,
  playoffTeams: 6,
  faabBudget: 100,
  draftInfo: 'Sep 5 · 10-team snake · 15 rounds · Half-PPR',
  // Draft tab "Open tool" button. Set to null to hide the button.
  draftToolUrl: '/draft',  // the old Grok tool, copied into draft/, assets/ and docs/

  // Display order and avatar color (hue 0-360) for each manager.
  managers: [
    { m: 'Tony', init: 'ASG', hue: 35 },
    { m: 'Tristan', init: 'TR', hue: 250 },
    { m: 'Andy', init: 'AN', hue: 150 },
    { m: 'Matt', init: 'MA', hue: 305 },
    { m: 'Kurt', init: 'KU', hue: 95 },
    { m: 'Jerger', init: 'JJ', hue: 205 },
    { m: 'Mr. G', init: 'MG', hue: 0 },
    { m: 'Colin', init: 'CG', hue: 125 },
    { m: 'DLin', init: 'DL', hue: 340 },
    { m: 'Pablo', init: 'PA', hue: 65 }
  ],

  // Matchups by week.
  schedule: {
    1: [['Pablo', 'Matt'], ['Tony', 'Colin'], ['Tristan', 'Kurt'], ['Andy', 'Jerger'], ['Mr. G', 'DLin']],
    2: [['DLin', 'Kurt'], ['Tony', 'Mr. G'], ['Tristan', 'Jerger'], ['Matt', 'Andy'], ['Colin', 'Pablo']],
    3: [['Andy', 'Colin'], ['Tony', 'Pablo'], ['Tristan', 'Matt'], ['DLin', 'Jerger'], ['Kurt', 'Mr. G']],
    4: [['Tony', 'Andy'], ['Tristan', 'Colin'], ['Matt', 'DLin'], ['Jerger', 'Kurt'], ['Mr. G', 'Pablo']],
    5: [['Matt', 'Kurt'], ['Tristan', 'Tony'], ['Jerger', 'Mr. G'], ['Colin', 'DLin'], ['Andy', 'Pablo']],
    6: [['Matt', 'Jerger'], ['Tristan', 'Pablo'], ['Tony', 'DLin'], ['Kurt', 'Colin'], ['Mr. G', 'Andy']],
    // The rest of the regular season, from Yahoo's matchup pages (Wed Oct 14), for the playoff odds.
    7: [['Matt', 'Mr. G'], ['Tristan', 'Andy'], ['Jerger', 'Colin'], ['Tony', 'Kurt'], ['DLin', 'Pablo']],
    8: [['Matt', 'Colin'], ['Tristan', 'Mr. G'], ['Jerger', 'Tony'], ['Kurt', 'Pablo'], ['Andy', 'DLin']],
    9: [['Matt', 'Tony'], ['Tristan', 'DLin'], ['Jerger', 'Pablo'], ['Kurt', 'Andy'], ['Colin', 'Mr. G']],
    10: [['Matt', 'Pablo'], ['Tristan', 'Kurt'], ['Jerger', 'Andy'], ['Tony', 'Colin'], ['Mr. G', 'DLin']],
    11: [['Matt', 'Andy'], ['Tristan', 'Jerger'], ['Tony', 'Mr. G'], ['Kurt', 'DLin'], ['Colin', 'Pablo']],
    12: [['Matt', 'Tristan'], ['Jerger', 'DLin'], ['Tony', 'Pablo'], ['Kurt', 'Mr. G'], ['Colin', 'Andy']],
    13: [['Matt', 'DLin'], ['Tristan', 'Colin'], ['Jerger', 'Kurt'], ['Tony', 'Andy'], ['Mr. G', 'Pablo']],
    14: [['Matt', 'Kurt'], ['Tristan', 'Tony'], ['Jerger', 'Mr. G'], ['Colin', 'DLin'], ['Andy', 'Pablo']]
  },

  // Starters hurt during a game (scripts/hurt-in-game.mjs, from ESPN's play-by-play): Biggest bust skips them.
  // Written by the script; don't edit.
  hurtInGame: {
    1: ['A.J. Brown', 'Ladd McConkey'],
    2: ['DJ Moore', 'Jaxson Dart', 'Jayden Daniels'],
    3: ['Breece Hall', 'De\'Von Achane', 'Mike Evans'],
    4: ['Ja\'Marr Chase', 'Saquon Barkley'],
    5: ['Deebo Samuel Sr.', 'T.J. Hockenson'],
    6: ['Mike Evans', 'Terry McLaurin'],
    9: ['Rhamondre Stevenson'],
    10: ['A.J. Brown', 'Drake Maye'],
    12: ['Christian Watson'],
    13: ['Rico Dowdle'],
    14: ['Sione Vaki']
  },

  // Roster strength (scripts/roster-strength.mjs): each team's best healthy lineup, projected, at the
  // start of each week. The playoff odds blend it with the season average. Written by the script; don't edit.
  rosterProj: {
    1: { Tony: 105.62, Tristan: 104.26, Andy: 111.7, Matt: 109.27, Kurt: 107.84, Jerger: 110.41, 'Mr. G': 110.56, Colin: 109.08, DLin: 116.27, Pablo: 107.57 },
    2: { Tony: 110.12, Tristan: 108.94, Andy: 111.84, Matt: 116.64, Kurt: 107.1, Jerger: 113.1, 'Mr. G': 106.09, Colin: 103.21, DLin: 111.9, Pablo: 100.77 },
    3: { Tony: 112.4, Tristan: 112.42, Andy: 114.79, Matt: 117.2, Kurt: 107.23, Jerger: 110.91, 'Mr. G': 109.03, Colin: 105.62, DLin: 109.3, Pablo: 103.61 },
    4: { Tony: 108.2, Tristan: 111.98, Andy: 117.37, Matt: 117.03, Kurt: 114.44, Jerger: 115.05, 'Mr. G': 119.97, Colin: 121.19, DLin: 117.91, Pablo: 107.2 },
    5: { Tony: 127.92, Tristan: 114.36, Andy: 115.69, Matt: 117.95, Kurt: 117.02, Jerger: 107.31, 'Mr. G': 117.31, Colin: 113.1, DLin: 117.46, Pablo: 104.91 },
    6: { Tony: 121.06, Tristan: 114.28, Andy: 121.08, Matt: 124.15, Kurt: 109.69, Jerger: 115.64, 'Mr. G': 113.52, Colin: 117.99, DLin: 106.46, Pablo: 108.63 },
    7: { Tony: 121.7, Tristan: 116.62, Andy: 123.4, Matt: 126.82, Kurt: 113.04, Jerger: 116.08, 'Mr. G': 119.45, Colin: 112.31, DLin: 99.49, Pablo: 116.21 },
    8: { Tony: 125.18, Tristan: 115.07, Andy: 121.03, Matt: 126.83, Kurt: 113.76, Jerger: 120.69, 'Mr. G': 117.03, Colin: 115.18, DLin: 101.06, Pablo: 111.12 },
    9: { Tony: 125.52, Tristan: 111.17, Andy: 123.81, Matt: 122.55, Kurt: 116.03, Jerger: 113.86, 'Mr. G': 117.83, Colin: 117.16, DLin: 102.26, Pablo: 108.12 },
    10: { Tony: 128.93, Tristan: 116.84, Andy: 123.25, Matt: 123.77, Kurt: 108.66, Jerger: 114.16, 'Mr. G': 113.09, Colin: 118.05, DLin: 105.83, Pablo: 99.15 },
    11: { Tony: 125.5, Tristan: 124.76, Andy: 120.21, Matt: 122.22, Kurt: 102.56, Jerger: 121.04, 'Mr. G': 120.88, Colin: 111.37, DLin: 113.27, Pablo: 107.1 },
    12: { Tony: 123.16, Tristan: 113.89, Andy: 115.01, Matt: 120.55, Kurt: 82.27, Jerger: 115.36, 'Mr. G': 114.51, Colin: 109.3, DLin: 106.19, Pablo: 104.32 },
    13: { Tony: 134.2, Tristan: 114.96, Andy: 115.87, Matt: 126.37, Kurt: 107.65, Jerger: 114.26, 'Mr. G': 109.5, Colin: 113.59, DLin: 99.66, Pablo: 100.07 },
    14: { Tony: 123.48, Tristan: 117.24, Andy: 97.94, Matt: 127.6, Kurt: 112.51, Jerger: 113.79, 'Mr. G': 113.2, Colin: 116.38, DLin: 104.12, Pablo: 110.3 },
    17: { Tony: 119.62, Tristan: 103.98, Andy: 121.58, Matt: 121.68, Kurt: 113.41, Jerger: 124.43, 'Mr. G': 105.59, Colin: 114.06, DLin: 98.83, Pablo: 108.92 }
  },

  // Final scores (Yahoo, two decimals), one per completed week.
  scores: {
    Tony: [123.06, 154.52, 95.42, 90.82, 142.40, 117.40, 122.70, 149.66, 127.86, 101.64, 109.26, 108.44, 138.18, 153.24],
    Tristan: [144.36, 104.10, 121.64, 125.88, 113.28, 86.92, 91.30, 90.90, 81.88, 134.12, 113.66, 147.06, 91.90, 108.82],
    Andy: [139.34, 75.96, 127.98, 96.38, 148.44, 119.72, 98.58, 71.20, 98.28, 153.38, 124.14, 121.62, 71.88, 99.48],
    Matt: [107.86, 105.64, 114.48, 92.08, 136.68, 106.14, 102.26, 121.38, 119.66, 145.66, 103.76, 128.90, 132.50, 119.38],
    Kurt: [100.60, 89.36, 135.88, 112.22, 116.54, 112.76, 100.42, 89.00, 112.28, 128.96, 108.50, 88.40, 106.62, 98.78],
    Jerger: [124.06, 92.60, 102.14, 113.66, 112.32, 119.54, 109.02, 115.96, 104.10, 134.62, 148.80, 155.14, 81.52, 135.14],
    'Mr. G': [135.22, 84.42, 75.06, 93.84, 109.76, 90.90, 96.14, 104.16, 118.76, 126.52, 87.90, 177.82, 101.50, 138.94],
    Colin: [65.66, 100.08, 124.14, 129.92, 133.20, 61.58, 94.08, 153.68, 125.24, 112.36, 56.10, 88.34, 103.94, 98.18],
    DLin: [99.82, 100.56, 82.52, 114.68, 92.62, 72.12, 108.22, 105.54, 79.40, 155.42, 83.76, 100.22, 73.32, 107.04],
    Pablo: [112.66, 70.92, 86.38, 133.78, 113.04, 66.50, 110.52, 120.58, 111.64, 106.00, 99.26, 97.44, 84.62, 108.58]
  },

  // The week in progress. Set to null between weeks.
  live: {
    week: 14,
    status: 'Final · Monday PIT 9, JAX 27 · playoffs start Week 15',
    // When these numbers were pulled from Yahoo (Central); shows as "Scores as of Thu 10:19 PM".
    asOf: '2026-12-30T09:24:00-06:00',
    // [current points, projected final]
    // Yahoo API (/api/league) as of Wed Dec 30, 9:24 AM CT.
    scores: {
      Matt: [119.38, 121.21], Kurt: [98.78, 112.51],
      Tristan: [108.82, 115.82], Tony: [153.24, 123.44],
      Jerger: [135.14, 108.38], 'Mr. G': [138.94, 109.44],
      Colin: [98.18, 116.38], DLin: [107.04, 99.79],
      Andy: [99.48, 97.94], Pablo: [108.58, 110.30]
    },
    // Points so far for every player whose game has started (starters and bench).
    // Players listed in inProgress are still playing; the rest are final.
    playerPoints: {
      'Josh Allen': 36.14, 'Bucky Irving': 7.80, 'Jonah Coleman': 10.40, 'Jaxon Smith-Njigba': 38.60,
      'Matthew Golden': 23.40, 'George Kittle': 9.50, 'Omarion Hampton': 12.40, 'Will Reichard': 6.00,
      'Jaguars': 9.00, 'Jakobi Meyers': 19.30, 'Tyler Warren': 4.90, 'Emanuel Wilson': 7.20,
      '49ers': 12.00, 'Ollie Gordon II': 0.00, 'Patrick Mahomes': 15.92, 'Bijan Robinson': 12.90,
      'Josh Jacobs': 16.60, 'Carnell Tate': 20.20, 'Mike Evans': 2.30, 'Sam LaPorta': 4.30,
      'Derrick Henry': 8.60, 'Evan McPherson': 16.00, 'Buccaneers': 12.00, 'Rome Odunze': 8.30,
      'Emmett Johnson': 0.40, 'Bhayshul Tuten': 13.90, 'Brenton Strange': 0.00, 'Packers': 0.00,
      'Steelers': 4.00, 'Bryce Young': 28.18, 'Sione Vaki': 5.40, 'Audric Estime': 0.80,
      'KC Concepcion Jr.': 12.40, 'DJ Moore': 16.50, 'Isaiah Likely': 16.10, 'Luther Burden III': 13.10,
      'Tyler Bass': 4.00, 'Panthers': 3.00, "D'Andre Swift": 0.00, 'Jahmyr Gibbs': 0.00,
      'Parker Washington': 0.00, 'Trevor Lawrence': 8.20, 'Bengals': 15.00, 'Bills': -4.00,
      'Jordan Love': 29.28, 'Chuba Hubbard': 38.50, 'Christian McCaffrey': 12.10, 'Justin Jefferson': 11.80,
      'Christian Watson': 13.80, 'Mark Andrews': 0.90, 'DeVonta Smith': 0.00, 'Jake Bates': 9.00,
      'Eagles': 4.00, 'Jayden Daniels': 14.66, 'Quinshon Judkins': 0.00, 'Garrett Wilson': 7.10,
      'Khalil Shakir': 16.80, 'Josh Downs': 2.70, 'Brock Purdy': 19.48, 'Jaylen Warren': 7.90,
      'Kenneth Walker III': 9.00, 'Jameson Williams': 28.50, 'Zay Flowers': 16.80, 'AJ Barner': 1.50,
      'Saquon Barkley': 5.60, 'Cam Little': 9.00, 'Broncos': 1.00, 'Emeka Egbuka': 6.40,
      'Jacory Croskey-Merritt': 13.90, 'Aaron Jones Sr.': 8.20, 'Deebo Samuel Sr.': 11.20, 'Justice Hill': 11.40,
      'Colston Loveland': 0.00, 'Kirk Cousins': 6.54, 'Blake Corum': 11.60, 'Dylan Sampson': 13.10,
      'Chris Olave': 24.10, 'Malik Nabers': 10.10, 'Travis Kelce': 19.50, 'James Cook III': 25.20,
      'Matt Gay': 14.00, 'Vikings': 11.00, 'Jalen Coker': 13.00, 'Braelon Allen': 7.80,
      'Giants': -2.00, 'David Montgomery': 0.00, 'Cam Ward': 21.54, 'Rhamondre Stevenson': 5.50,
      'Chase Brown': 19.00, 'Amon-Ra St. Brown': 20.20, 'Nico Collins': 11.80, 'T.J. Hockenson': 7.30,
      'Drake London': 22.60, "Ka'imi Fairbairn": 15.00, 'Seahawks': 16.00, 'DK Metcalf': 10.60,
      'Dalton Kincaid': 5.80, 'Woody Marks': 7.00, 'Jets': 5.00, 'Drake Maye': 0.00,
      'Joe Burrow': 14.68, 'Zach Charbonnet': 15.90, 'Kyle Monangai': 15.70, "Ja'Marr Chase": 11.50,
      'Rashee Rice': 4.00, 'Brock Bowers': 7.00, 'Travis Etienne Jr.': 13.40, 'Spencer Shrader': 9.00,
      'Browns': 7.00, 'Kyren Williams': 3.50, 'Kyle Pitts Sr.': 4.80, 'Jordyn Tyson': 10.10,
      'Jordan Mason': 10.50, 'Drew Stevens': 10.00, 'Raiders': 1.00, 'Davante Adams': 0.00,
      'Jared Goff': 25.84, 'Jonathan Taylor': 21.50, 'Cam Skattebo': 5.70, 'Stefon Diggs': 6.80,
      'Tee Higgins': 6.10, 'Harold Fannin Jr.': 13.50, 'RJ Harvey': 11.60, 'Eddy Pineiro': 12.00,
      'Chiefs': 4.00, 'Devin Singletary': 1.30, 'Rico Dowdle': 3.00, 'Dallas Goedert': 0.00,
      'Kenny Gainwell': 0.00, 'Tyler Loop': 0.00, 'Caleb Williams': 17.88, 'Tony Pollard': 22.30,
      'Ashton Jeanty': 10.50, 'Tetairoa McMillan': 15.60, 'Ladd McConkey': 15.00, 'Michael Mayer': 4.20,
      'Breece Hall': 7.10, 'Cairo Santos': 14.00, 'Bears': 2.00, 'Dalton Schultz': 4.60,
      'Konata Mumpfield': 7.20, 'Samaje Perine': 2.60, 'C.J. Stroud': 14.26, 'Rams': 1.00
    },
    inProgress: [],
    // Players Matt reported leaving their game before ESPN's play-by-play logged it (Yahoo name: when, Central).
    // e.g. { 'Brock Bowers': '2026-11-15T16:04-06:00' }. Counted at their points from
    // then, unless ESPN later says they returned (addLiveProj in api/yahoo/sync.js).
    leftGame: {},
    sheetNote: 'Yahoo as of Wed 9:24 AM CT. Orange = points so far; the rest are projections.'
  },

  // The NFL week: every game ('Sun 12:00 PM · CHI @ GB', kickoff Central, same form as parlay legs)
  // and the teams on bye. Lineups use it for kickoff times and bye/empty-slot alerts.
  // Weeks 1-6 from ESPN's scoreboard; Week 6 re-checked against it Wed Oct 14.
  nfl: {
    1: {
      games: ['Wed 7:20 PM · NE @ SEA', 'Thu 7:35 PM · SF @ LAR', 'Sun 12:00 PM · TB @ CIN', 'Sun 12:00 PM · NO @ DET',
        'Sun 12:00 PM · NYJ @ TEN', 'Sun 12:00 PM · BAL @ IND', 'Sun 12:00 PM · ATL @ PIT', 'Sun 12:00 PM · CHI @ CAR',
        'Sun 12:00 PM · CLE @ JAX', 'Sun 12:00 PM · BUF @ HOU', 'Sun 3:25 PM · MIA @ LV', 'Sun 3:25 PM · GB @ MIN',
        'Sun 3:25 PM · WSH @ PHI', 'Sun 3:25 PM · ARI @ LAC', 'Sun 7:20 PM · DAL @ NYG', 'Mon 7:15 PM · DEN @ KC'],
      byes: []
    },
    2: {
      games: ['Thu 7:15 PM · DET @ BUF', 'Sun 12:00 PM · CAR @ ATL', 'Sun 12:00 PM · MIN @ CHI', 'Sun 12:00 PM · PHI @ TEN',
        'Sun 12:00 PM · PIT @ NE', 'Sun 12:00 PM · GB @ NYJ', 'Sun 12:00 PM · CLE @ TB', 'Sun 12:00 PM · NO @ BAL',
        'Sun 12:00 PM · CIN @ HOU', 'Sun 3:05 PM · JAX @ DEN', 'Sun 3:05 PM · LV @ LAC', 'Sun 3:25 PM · WSH @ DAL',
        'Sun 3:25 PM · SEA @ ARI', 'Sun 3:25 PM · MIA @ SF', 'Sun 7:20 PM · IND @ KC', 'Mon 7:15 PM · NYG @ LAR'],
      byes: []
    },
    3: {
      games: ['Thu 7:15 PM · ATL @ GB', 'Sun 12:00 PM · LAC @ BUF', 'Sun 12:00 PM · CAR @ CLE', 'Sun 12:00 PM · NYJ @ DET',
        'Sun 12:00 PM · HOU @ IND', 'Sun 12:00 PM · KC @ MIA', 'Sun 12:00 PM · TEN @ NYG', 'Sun 12:00 PM · CIN @ PIT',
        'Sun 12:00 PM · SEA @ WSH', 'Sun 12:00 PM · NE @ JAX', 'Sun 3:05 PM · ARI @ SF', 'Sun 3:05 PM · MIN @ TB',
        'Sun 3:25 PM · BAL @ DAL', 'Sun 3:25 PM · LV @ NO', 'Sun 7:20 PM · LAR @ DEN', 'Mon 7:15 PM · PHI @ CHI'],
      byes: []
    },
    4: {
      games: ['Thu 7:15 PM · PIT @ CLE', 'Sun 8:30 AM · IND @ WSH', 'Sun 12:00 PM · NE @ BUF', 'Sun 12:00 PM · NYJ @ CHI',
        'Sun 12:00 PM · JAX @ CIN', 'Sun 12:00 PM · ARI @ NYG', 'Sun 12:00 PM · LAR @ PHI', 'Sun 12:00 PM · GB @ TB',
        'Sun 12:00 PM · TEN @ BAL', 'Sun 12:00 PM · DAL @ HOU', 'Sun 3:05 PM · MIA @ MIN', 'Sun 3:25 PM · KC @ LV',
        'Sun 3:25 PM · DEN @ SF', 'Sun 3:25 PM · LAC @ SEA', 'Sun 7:20 PM · DET @ CAR', 'Mon 7:15 PM · ATL @ NO'],
      byes: []
    },
    5: {
      games: ['Thu 7:15 PM · TB @ DAL', 'Sun 8:30 AM · PHI @ JAX', 'Sun 12:00 PM · CHI @ GB', 'Sun 12:00 PM · HOU @ TEN',
        'Sun 12:00 PM · CIN @ MIA', 'Sun 12:00 PM · LV @ NE', 'Sun 12:00 PM · MIN @ NO', 'Sun 12:00 PM · CLE @ NYJ',
        'Sun 12:00 PM · IND @ PIT', 'Sun 12:00 PM · NYG @ WAS', 'Sun 3:05 PM · DEN @ LAC', 'Sun 3:25 PM · DET @ ARI',
        'Sun 3:25 PM · SF @ SEA', 'Sun 7:20 PM · BAL @ ATL', 'Mon 7:15 PM · BUF @ LAR'],
      byes: ['CAR', 'KC']
    },
    6: {
      games: [
        'Thu 7:15 PM · SEA @ DEN', 'Sun 8:30 AM · HOU @ JAX', 'Sun 12:00 PM · CHI @ ATL', 'Sun 12:00 PM · BAL @ CLE',
        'Sun 12:00 PM · TEN @ IND', 'Sun 12:00 PM · NYJ @ NE', 'Sun 12:00 PM · NO @ NYG', 'Sun 12:00 PM · CAR @ PHI',
        'Sun 12:00 PM · PIT @ TB', 'Sun 3:05 PM · ARI @ LAR', 'Sun 3:25 PM · LAC @ KC', 'Sun 3:25 PM · BUF @ LV',
        'Sun 7:20 PM · DAL @ GB', 'Mon 7:15 PM · WAS @ SF'
      ],
      byes: ['CIN', 'DET', 'MIA', 'MIN']
    },
    7: {
      games: [
        'Thu 7:15 PM · NE @ CHI', 'Sun 8:30 AM · PIT @ NO', 'Sun 12:00 PM · SF @ ATL', 'Sun 12:00 PM · CLE @ TEN',
        'Sun 12:00 PM · IND @ MIN', 'Sun 12:00 PM · MIA @ NYJ', 'Sun 12:00 PM · TB @ CAR', 'Sun 12:00 PM · CIN @ BAL',
        'Sun 12:00 PM · NYG @ HOU', 'Sun 3:05 PM · DEN @ ARI', 'Sun 3:25 PM · GB @ DET', 'Sun 3:25 PM · LAR @ LV',
        'Sun 7:20 PM · KC @ SEA', 'Mon 7:15 PM · DAL @ PHI'
      ],
      byes: ['BUF', 'JAX', 'LAC', 'WAS']
    },
    8: {
      games: [
        'Thu 7:15 PM · CAR @ GB', 'Sun 12:00 PM · BAL @ BUF', 'Sun 12:00 PM · TEN @ CIN', 'Sun 12:00 PM · ARI @ DAL',
        'Sun 12:00 PM · MIN @ DET', 'Sun 12:00 PM · LV @ NYJ', 'Sun 12:00 PM · CLE @ PIT', 'Sun 12:00 PM · ATL @ TB',
        'Sun 12:00 PM · IND @ JAX', 'Sun 3:05 PM · LAC @ LAR', 'Sun 3:25 PM · KC @ DEN', 'Sun 3:25 PM · NE @ MIA',
        'Sun 7:20 PM · PHI @ WAS', 'Mon 7:15 PM · CHI @ SEA'
      ],
      byes: ['HOU', 'NO', 'NYG', 'SF']
    },
    9: {
      games: [
        'Thu 7:15 PM · JAX @ BAL', 'Sun 8:30 AM · CIN @ ATL', 'Sun 12:00 PM · DAL @ IND', 'Sun 12:00 PM · NYJ @ KC',
        'Sun 12:00 PM · DET @ MIA', 'Sun 12:00 PM · CLE @ NO', 'Sun 12:00 PM · NYG @ PHI', 'Sun 12:00 PM · LAR @ WAS',
        'Sun 12:00 PM · DEN @ CAR', 'Sun 3:05 PM · HOU @ LAC', 'Sun 3:25 PM · GB @ NE', 'Sun 3:25 PM · LV @ SF',
        'Sun 3:25 PM · ARI @ SEA', 'Sun 7:20 PM · TB @ CHI', 'Mon 7:15 PM · BUF @ MIN'
      ],
      byes: ['PIT', 'TEN']
    },
    10: {
      games: [
        'Thu 7:15 PM · WAS @ NYG', 'Sun 8:30 AM · NE @ DET', 'Sun 12:00 PM · KC @ ATL', 'Sun 12:00 PM · HOU @ CLE',
        'Sun 12:00 PM · MIN @ GB', 'Sun 12:00 PM · JAX @ TEN', 'Sun 12:00 PM · MIA @ IND', 'Sun 12:00 PM · CAR @ NO',
        'Sun 12:00 PM · BUF @ NYJ', 'Sun 3:05 PM · SEA @ LV', 'Sun 3:05 PM · LAR @ ARI', 'Sun 3:25 PM · SF @ DAL',
        'Sun 7:20 PM · PIT @ CIN', 'Mon 7:15 PM · LAC @ BAL'
      ],
      byes: ['CHI', 'DEN', 'PHI', 'TB']
    },
    11: {
      games: [
        'Thu 7:15 PM · IND @ HOU', 'Sun 12:00 PM · MIA @ BUF', 'Sun 12:00 PM · NO @ CHI', 'Sun 12:00 PM · TEN @ DAL',
        'Sun 12:00 PM · TB @ DET', 'Sun 12:00 PM · ARI @ KC', 'Sun 12:00 PM · PIT @ PHI', 'Sun 12:00 PM · BAL @ CAR',
        'Sun 3:05 PM · NYJ @ LAC', 'Sun 3:25 PM · LV @ DEN', 'Sun 3:25 PM · JAX @ NYG', 'Sun 7:20 PM · MIN @ SF',
        'Mon 7:15 PM · CIN @ WAS'
      ],
      byes: ['ATL', 'CLE', 'GB', 'LAR', 'NE', 'SEA']
    },
    12: {
      games: [
        'Wed 7:00 PM · GB @ LAR', 'Thu 12:00 PM · CHI @ DET', 'Thu 3:30 PM · PHI @ DAL', 'Thu 7:20 PM · KC @ BUF',
        'Fri 2:00 PM · DEN @ PIT', 'Sun 12:00 PM · NO @ CIN', 'Sun 12:00 PM · NYG @ IND', 'Sun 12:00 PM · NYJ @ MIA',
        'Sun 12:00 PM · ATL @ MIN', 'Sun 12:00 PM · TEN @ JAX', 'Sun 12:00 PM · BAL @ HOU', 'Sun 3:05 PM · NE @ LAC',
        'Sun 3:25 PM · WAS @ ARI', 'Sun 3:25 PM · SEA @ SF', 'Sun 7:20 PM · LV @ CLE', 'Mon 7:15 PM · CAR @ TB'
      ],
      byes: []
    },
    13: {
      games: [
        'Thu 7:15 PM · KC @ LAR', 'Sun 12:00 PM · DET @ ATL', 'Sun 12:00 PM · JAX @ CHI', 'Sun 12:00 PM · CIN @ CLE',
        'Sun 12:00 PM · WAS @ TEN', 'Sun 12:00 PM · GB @ NO', 'Sun 12:00 PM · SF @ NYG', 'Sun 12:00 PM · LAC @ TB',
        'Sun 3:05 PM · MIA @ DEN', 'Sun 3:05 PM · PHI @ ARI', 'Sun 3:25 PM · CAR @ MIN', 'Sun 3:25 PM · BUF @ NE',
        'Sun 7:20 PM · HOU @ PIT', 'Mon 7:15 PM · DAL @ SEA'
      ],
      byes: ['BAL', 'IND', 'LV', 'NYJ']
    },
    14: {
      games: [
        'Thu 7:15 PM · MIN @ NE', 'Sun 12:00 PM · KC @ CIN', 'Sun 12:00 PM · ATL @ CLE', 'Sun 12:00 PM · TEN @ DET',
        'Sun 12:00 PM · CHI @ MIA', 'Sun 12:00 PM · DEN @ NYJ', 'Sun 12:00 PM · IND @ PHI', 'Sun 12:00 PM · HOU @ WAS',
        'Sun 12:00 PM · NO @ CAR', 'Sun 12:00 PM · TB @ BAL', 'Sun 3:05 PM · LAC @ LV', 'Sun 3:25 PM · LAR @ SF',
        'Sun 3:25 PM · NYG @ SEA', 'Sun 7:20 PM · BUF @ GB', 'Mon 7:15 PM · PIT @ JAX'
      ],
      byes: ['ARI', 'DAL']
    },
    15: {
      games: [
        'Thu 7:15 PM · SF @ LAC', 'Sat 4:00 PM · SEA @ PHI', 'Sat 7:20 PM · CHI @ BUF', 'Sun 12:00 PM · MIA @ GB',
        'Sun 12:00 PM · IND @ TEN', 'Sun 12:00 PM · CLE @ NYG', 'Sun 12:00 PM · BAL @ PIT', 'Sun 12:00 PM · NO @ TB',
        'Sun 12:00 PM · ATL @ WAS', 'Sun 12:00 PM · CIN @ CAR', 'Sun 12:00 PM · JAX @ HOU', 'Sun 3:05 PM · NYJ @ ARI',
        'Sun 3:25 PM · DEN @ LV', 'Sun 3:25 PM · DAL @ LAR', 'Sun 7:20 PM · DET @ MIN', 'Mon 7:15 PM · NE @ KC'
      ],
      byes: []
    },
    16: {
      games: [
        'Thu 7:15 PM · HOU @ PHI', 'Fri 12:00 PM · GB @ CHI', 'Fri 3:30 PM · BUF @ DEN', 'Fri 7:15 PM · LAR @ SEA',
        'Sat 3:30 PM · CIN @ IND', 'Sat 7:00 PM · WAS @ MIN', 'Sun 12:00 PM · TB @ ATL', 'Sun 12:00 PM · LAC @ MIA',
        'Sun 12:00 PM · ARI @ NO', 'Sun 12:00 PM · NE @ NYJ', 'Sun 12:00 PM · CAR @ PIT', 'Sun 12:00 PM · CLE @ BAL',
        'Sun 3:05 PM · TEN @ LV', 'Sun 3:25 PM · SF @ KC', 'Sun 7:20 PM · JAX @ DAL', 'Mon 7:15 PM · NYG @ DET'
      ],
      byes: []
    },
    17: {
      games: [
        'Thu 7:15 PM · BAL @ CIN', 'Sat 3:30 PM · WAS @ JAX', 'Sat 7:00 PM · KC @ LAC', 'Sun 12:00 PM · NO @ ATL',
        'Sun 12:00 PM · IND @ CLE', 'Sun 12:00 PM · NYG @ DAL', 'Sun 12:00 PM · PIT @ TEN', 'Sun 12:00 PM · BUF @ MIA',
        'Sun 12:00 PM · MIN @ NYJ', 'Sun 12:00 PM · LAR @ TB', 'Sun 12:00 PM · SEA @ CAR', 'Sun 3:05 PM · LV @ ARI',
        'Sun 3:25 PM · DET @ CHI', 'Sun 3:25 PM · PHI @ SF', 'Sun 7:20 PM · DEN @ NE', 'Mon 7:15 PM · HOU @ GB'
      ],
      byes: []
    }
  },

  // Thursday of Week 1. Each leg's kickoff ('Thu 7:15 PM · TB @ DAL') counts from that week's
  // Thursday, which is how tails lock when a ticket's first game starts.
  week1Thursday: '2026-09-10',

  // Shown on the week after the live one.
  next: {
    week: 15,
    dates: 'Dec 17–21',
    note: 'Week 15 matchups post once Week 14 goes final.'
  },

  // Player projections for the live week, used when the roster file has none.
  // Fill in every manager's players or leave empty; a partial list makes one team look different.
  // Projected values show in gray with "proj" so they never read as live points.
  projections: {},

  // Wire tab: "This week" is the fantasy week (from the end of last week's Monday night game).
  wire: {},

  // ---- Trash talk (hidden when the trashTalk setting is off) ----

  // Caption under the featured matchup, by week. While a week is live the featured
  // matchup can change, so tie the caption to it: { pair: ['Matt', 'DLin'], text }.
  // If another matchup takes over, the site writes a plain caption from the scores.
  captions: {
    1: 'Pablo held off Matt by 4.80. Pablo would like this one framed, since it may be a while.',
    2: 'DLin beat Kurt 100.56–89.36. Neither fan base was reached for comment.',
    3: 'Andy beat Colin by 3.84. Colin is expected to blame the kicker, the refs and Yahoo.',
    4: 'Jerger beat Kurt 113.66–112.22. Chris Olave needed 14.17 on Monday night and scored 15.60.'
  },

  // "The Booth" lines by week: [manager, text].
  // Five per week: one per matchup, in the same order as schedule[week]. The manager
  // is whose crest shows next to the line (whoever the line is mostly about).
  // booth holds the recaps (after Monday night); boothPreview (below) holds the
  // previews (before Thursday kickoff), same order and format. A recap shows with its
  // preview tucked under it; a preview alone shows in the recap's spot, labeled.
  booth: {
    1: [
      ['Matt', 'Pablo beat Matt by 4.80 because Matt benched Watson’s 29.70 to start DeVonta’s 6.80. Unlucky is one word for it.', '2026-10-06T22:16-05:00'],
      ['Colin', 'Colin opened the season with 65.66, lowest of the week, and lost to Tony by 57.40. Tony thanks Colin for the service.', '2026-10-06T19:47-05:00'],
      ['Kurt', 'Tristan put up 144.36, the top score of the week, and beat Kurt by 43.76. Kurt started Loveland, who scored 0.00.', '2026-10-06T19:47-05:00'],
      ['Jerger', 'Jerger scored 124.06, fourth-best of the week, and lost to Andy anyway. Starting Dart over Herbert still comes up 2.94 short.', '2026-10-06T22:16-05:00'],
      ['Mr. G', 'Mr. G opened with 135.22, third-best of the week, and beat DLin by 35.40. Not bad for someone who’s definitely not a Boomer.', '2026-10-06T22:16-05:00']
    ],
    2: [
      ['Kurt', 'DLin beat Kurt by 11.20 with Goff’s 29.78 on the bench. Kurt’s first-round pick Saquon scored 2.50, and Kurt is 0–2.', '2026-10-06T22:16-05:00'],
      ['Mr. G', 'Tony dropped 154.52 on Mr. G, the top score of the season so far, and won by 70.10. Mr. G has asked that the tape not be shared.', '2026-10-06T19:47-05:00'],
      ['Jerger', 'Tristan beat Jerger by 11.50, and Jerger had Kelce’s 20.60 on the bench behind Nabers’ 0.60. Yahoo’s #1 fan, everybody.', '2026-10-06T22:16-05:00'],
      ['Andy', 'Andy scored 75.96 and lost to Matt by 29.68. DJ Moore started and finished at −0.10. The gibbing has paused.', '2026-10-06T19:47-05:00'],
      ['Pablo', 'Colin benched Davante’s 35.50 and still beat Pablo by 29.16. Pablo’s 70.92 was the lowest score of the week.', '2026-10-06T22:16-05:00']
    ],
    3: [
      ['Colin', 'Colin lost to Andy by 3.84 with Burrow’s 22.58 on the bench while Mahomes started for 16.94. That swap wins it.', '2026-10-06T22:16-05:00'],
      ['Tony', 'Tony went to 3–0 with 95.42, seventh-best of the week, because Pablo started Schultz (4.50) over Juwan Johnson (19.30). Fraud watch begins.', '2026-10-06T22:16-05:00'],
      ['Matt', 'Matt lost to Tristan by 7.16 with Watson’s 19.10 on the bench, again. Jefferson started and scored 4.20.', '2026-10-06T22:16-05:00'],
      ['DLin', 'DLin managed 82.52 and lost to Jerger by 19.62 with Fannin’s 20.60 on the bench. Toilet Bowl King is starting to look like a mission statement.', '2026-10-06T19:47-05:00'],
      ['Mr. G', 'Mr. G started Maye over Shough for the second straight week: Maye 5.76, Shough 24.80. Kurt won by 60.82 for a first win.', '2026-10-06T22:16-05:00']
    ],
    4: [
      ['Tony', 'Andy won by 5.56 because Tony benched Ollie Gordon II’s 17.00 for Bucky’s 6.10. Tony’s first loss was self-inflicted.', '2026-10-06T21:50-05:00'],
      ['Tristan', 'Tristan scored 125.88, third-best in the league, lost to Colin anyway, and declared the season over. Tristan is still in first.', '2026-10-06T21:50-05:00'],
      ['Matt', 'Matt lost by 22.60 to the reigning Toilet Bowl King. DLin’s JT and Higgins outscored Matt’s three starting receivers by 29.90.', '2026-10-06T22:16-05:00'],
      ['Kurt', 'Jerger left Nabers’ 20.20 on the bench and still won, because Kurt started Saquon (1.50) over JCM (6.00). Two bad lineups, one loser.', '2026-10-06T21:50-05:00'],
      ['Mr. G', 'Pablo was projected to lose to Mr. G by 30.35 and won by 39.94. Opponents keep saving their best for Mr. G.', '2026-10-06T21:50-05:00']
    ],
    5: [
      ['Matt', 'Kurt set a lineup 2.52 points from perfect and still lost to Matt by 20.14, with Daniels’ 32.26 sitting on Matt’s bench. Kurt did the homework, and Matt got the grade.', '2026-10-13T18:19-05:00'],
      ['Tony', 'The Booth put Tony on fraud watch Wednesday. Tony scored 142.40, beat Tristan by 29.12 and took first with the league’s best luck. The watch continues, from first place.', '2026-10-13T18:19-05:00'],
      ['Jerger', 'Jerger beat Mr. G by 2.56 because Mr. G started Jeremiyah Love (2.20) over Stevenson (16.00). Jerger has won the season’s two closest games, and both came gift-wrapped.', '2026-10-13T18:19-05:00'],
      ['DLin', 'DLin was projected to beat Colin and lost by 40.58 with 92.62, the week’s lowest, as Higgins and Fannin combined for 4.10. The projections lied, and DLin believed them.', '2026-10-13T18:19-05:00'],
      ['Pablo', 'Take Gibbs’ 35.20 out of Andy’s week-best 148.44 and Andy still beats Pablo by 0.20. The gibbing was optional.', '2026-10-13T18:19-05:00']
    ],
    6: [
      ['Jerger', 'The Booth said Jerger’s streak was living on credit. Jerger beat Matt 119.54–106.14, the projected loser, for four straight. The Booth would like to settle up.', '2026-10-19T23:50-05:00'],
      ['Pablo', 'Pablo lost to Tristan by 20.42 while Pitts scored 20.50 on the bench and Juwan Johnson started for 0.00. That swap wins it by 0.08.', '2026-10-19T23:50-05:00'],
      ['Tony', 'DLin got 0.00 from Skattebo, and Tony won by 45.28 to go 5–1. Tony’s luck is still +1.44, but the fraud watch is running out of evidence.', '2026-10-19T23:50-05:00'],
      ['Colin', 'Colin made a league-high 31 adds and posted the season’s lowest score, 61.58, as Kurt won by 51.18. Average Sports Enthusiast, above-average Sunday.', '2026-10-19T23:50-05:00'],
      ['Andy', 'Andy put up the week’s top score, 119.72, with Lawrence’s 28.34 on the bench, and handed Mr. G a fifth straight loss. It’s gibbing time, even with Gibbs on bye.', '2026-10-19T23:50-05:00']
    ],
    // Week 7: written by Claude at Matt's request (Mon Oct 26, after MNF), graded by three reviewers and revised.
    7: [
      ['Mr. G', 'Mr. G lost to Matt by 6.12 with Burden’s 21.70 on the bench and passed Matt for the league lead in bench points, 392.48. Mr. G now leads in points allowed and points ignored.', '2026-10-26T22:59-05:00'],
      ['Andy', 'Andy beat Tristan by 7.28 with Omar Cooper Jr.’s 20.00 on the bench and Douglas starting for 3.80. Tristan’s 91.30 was the week’s lowest, so Andy’s lineup was more of a suggestion.', '2026-10-26T22:59-05:00'],
      ['Colin', 'The Booth picked Colin to hold the bridge. Colin needed CeeDee under 6.96 on Monday night, CeeDee scored 21.90, and Jerger won by 14.94. The hate is earned.', '2026-10-26T22:59-05:00'],
      ['Tony', 'Tony put up the week’s top score, 122.70, with three byes and an Out on the bench, and beat Kurt by 22.28. Tony says luck isn’t real; this week Tony didn’t need any.', '2026-10-26T22:59-05:00'],
      ['DLin', 'DLin started Skattebo for 6.10 and then 0.00, benched Skattebo this week for 18.60, and lost to Pablo by 2.30. The timing is impeccable.', '2026-10-26T22:59-05:00']
    ],
    8: [
      ['Colin', 'The Booth picked Matt and called effort overrated. Colin’s 38 adds put four pickups in the lineup for 33.70, and Colin won by 32.30. Effort would like a word.', '2026-11-03T07:49-06:00'],
      ['Tristan', 'Lamar got hurt on Baltimore’s first snap and scored 0.00, Tristan added Darnold that afternoon, and Darnold’s 18.52 watched from the bench as Mr. G won by 13.26. That’s a bad beat with a receipt.', '2026-11-03T07:57-06:00'],
      ['Jerger', 'The experts picked against their own boss and were right: Tony scored 149.66, beat Jerger by 33.70 and ended the champ’s five-game win streak. The staff keeps its jobs.', '2026-11-03T07:41-06:00'],
      ['Pablo', 'The projection had Kurt. Then Flowers caught none of five targets, Kurt hit a season-low 89.00 and Pablo won by 31.58 to take the last playoff spot. He was #1; sixth will do.', '2026-11-03T07:49-06:00'],
      ['Andy', 'The Booth mocked DLin’s crown defense. Then Andy started Tucker and Cooper for 0.00 each, with DJ Moore’s 14.60 and Swift’s 26.90 on the bench, and lost by 34.34. Wrong manager.', '2026-11-03T07:49-06:00']
    ],
    9: [
      ['Matt', 'Matt lost to Tony by 8.20 with Love’s 36.18 on the bench while Daniels started for 14.56. Tony says luck isn’t real, and this week Tony has a point.', '2026-11-10T19:37-06:00'],
      ['Tristan', 'Tristan started McConkey and Mitchell for 0.00 each and still beat DLin, 81.88–79.40, the week’s two lowest scores and the lowest winning score of the season. Retirement can wait.', '2026-11-10T19:37-06:00'],
      ['Jerger', 'The Booth took the champ. Jerger started Kraft for 1.40 with Kelce’s 15.30 on the bench and lost to Pablo by 7.54. Three straight for Pablo. The rental on sixth has been renewed.', '2026-11-10T19:37-06:00'],
      ['Andy', 'Andy was the Booth’s surest pick of the week at 72%. Andy benched Swift’s 26.90 in Week 8, started Swift for 3.10 in Week 9 and lost to Kurt by 14.00. Kurt’s bad luck took the week off.', '2026-11-10T19:37-06:00'],
      ['Mr. G', 'Mr. G scored 118.76, the best Mr. G week since Week 1, and ran into Colin’s 125.24, second-best of the week. Opponents save their best for Mr. G: 1074.44 against, most in the league.', '2026-11-10T19:37-06:00']
    ],
    10: [
      ['Pablo', 'CMC scored 44.30 for Matt, more than Pablo’s top two starters combined, and Matt won by 39.66. Even a Malik Washington touchdown pass couldn’t keep up.', '2026-11-16T22:34-06:00'],
      ['Tristan', 'Kurt led into Monday night and left 0.00 on the bench. Then Henry scored in the fourth quarter, and Tristan won 134.12–128.96. A perfect lineup, one touchdown short.', '2026-11-16T22:43-06:00'],
      ['Andy', 'Corum scored 19.40 for Jerger, just as Jerger promised. Gibbs scored 40.70 for Andy, and Andy won by 18.76. It was, as advertised, gibbing time.', '2026-11-16T22:34-06:00'],
      ['Tony', 'Tony benched Hampton’s 17.00, started Allgeier for 1.40 and lost to Colin by 10.72 with the week’s lowest score. 11 Shots In, and the best one stayed on the bench.', '2026-11-16T22:34-06:00'],
      ['DLin', 'The Booth took Mr. G at 59%. DLin answered with 155.42, the highest score of the season, 0.90 past Tony’s Week 2. Toilet Bowl King, scoring like the other bowl.', '2026-11-16T22:34-06:00']
    ],
    11: [
      ['Andy', 'Andy’s kicker and defense scored 33.00 between them, more than Matt’s three starting receivers combined (22.20). Andy beat Matt with help from the two spots nobody drafts early.', '2026-11-25T15:45-06:00'],
      ['Jerger', 'Tristan posted the week’s third-best score and still lost, because Jerger picked this week for a season high and the week’s best. Kelce scored 22.40 for Jerger on a 9.92 projection. The projection owes Kelce an apology.', '2026-11-25T15:45-06:00'],
      ['Tony', 'Josh Allen managed 14.16 for Tony, and Jonah Coleman made up for it with 32.90 out of the flex, more by himself than Tony’s 21.36 margin over Mr. G. The league’s luckiest team didn’t need its quarterback this week.', '2026-11-25T15:45-06:00'],
      ['Kurt', 'Kurt landed within 1.18 of Kurt’s season average, as the league’s most consistent team does, and that was enough on a week DLin scored ninth of ten. Average Sports Enthusiast had an average week, and average was plenty.', '2026-11-25T15:45-06:00'],
      ['Pablo', 'Pablo benched Jeanty (25.40) and McConkey (18.20), 43.60 between them, and still beat Colin by 43.16. Colin’s score was the lowest of the season. One lineup was enough; Pablo had two.', '2026-11-25T15:45-06:00']
    ],
    12: [
      ['Matt', 'Tristan clinched a playoff spot by beating Matt, while DeVonta’s 37.50 sat on Matt’s bench behind Judkins’ 7.60. There is no 2nd best bench in the league, either.', '2026-12-01T21:30-06:00'],
      ['Jerger', 'Jerger beat DLin by 54.92 on a third straight personal best, with Blake Corum at 27.50. Jonathan Taylor’s 31.40 was the best DLin could do against that.', '2026-12-01T21:30-06:00'],
      ['Tony', 'Tony clinched a first-round bye by beating Pablo by 11.00 with Josh Allen at 5.54. 11 Shots In, and Bucky Irving’s 28.70 was the one that landed.', '2026-12-01T21:30-06:00'],
      ['Mr. G', 'Kurt won the first meeting by 60.82. Mr. G won this one by 89.42 with 177.82, the highest score of the season. Payback, with interest.', '2026-12-01T21:30-06:00'],
      ['Andy', 'Gibbs scored 45.70, more than half of Colin’s 88.34 by himself, and Andy won by 33.28 for a third straight win. It’s gibbing time, and Colin got the full experience.', '2026-12-01T21:30-06:00']
    ],
    13: [
      ['Matt', 'Matt started Daniels for 0.40 with Love’s 24.76 on the bench and still beat DLin by 59.18, with the week’s second-best score. There is a 2nd best, and it was Matt.', '2026-12-08T08:40-06:00'],
      ['Colin', 'Colin clinched a playoff spot by beating Tristan by 12.04, with Chase back up to 23.20 a week after scoring 2.00. The roller coaster picked a good week to climb.', '2026-12-08T08:40-06:00'],
      ['Jerger', 'Jerger followed three straight personal bests with a season low, 81.52, and Kurt won the rematch by 25.10. The Booth took Jerger at 64% and would like that one back.', '2026-12-08T08:40-06:00'],
      ['Andy', 'Tony beat Andy 138.18–71.88, the week’s top score against its lowest, and Andy clinched the other first-round bye anyway. Byes are earned over a season, not a Sunday.', '2026-12-08T08:40-06:00'],
      ['Pablo', 'Pablo lost to Mr. G by 16.88 with Caleb Williams (21.16) and the Bears defense (14.00) on the bench. Starting both wins it; the Bears were right there the whole time.', '2026-12-08T08:40-06:00']
    ],
    14: [
      ['Matt', 'Matt beat Kurt by 20.60, with Hubbard’s 38.50 covering for DeVonta. DeVonta scored 37.50 on Matt’s bench in Week 12 and 0.00 in Matt’s lineup this week. Matt has found the one spot DeVonta won’t score from.', '2026-12-15T08:50-06:00'],
      ['Tony', 'Tony beat Tristan by 44.42 with the week’s top score, 153.24, as Josh Allen and JSN put up 74.74 between them. The bye was locked two weeks ago, so this was a victory lap, at full speed.', '2026-12-15T08:50-06:00'],
      ['Mr. G', 'Mr. G evened the season series with Jerger, 138.94–135.14, for a third straight win. Jerger’s 135.14 beat seven of the other nine teams, the unluckiest loss of the season. Payback had a window, and Mr. G found it.', '2026-12-15T08:50-06:00'],
      ['DLin', 'DLin beat Colin by 8.86 behind Goff’s 25.84, and the Booth’s pick of Colin at 67% went down with it. Colin clinched in Week 13, so this was a 98.18-point scrimmage. DLin played it like a final.', '2026-12-15T08:50-06:00'],
      ['Andy', 'Pablo clinched the last playoff spot by beating Andy by 9.10, with the Bengals defense scoring 15.00 on Andy’s bench while the Panthers started for 3.00. That swap wins it. Pablo can send the thank-you note to Carolina.', '2026-12-15T08:50-06:00']
    ],
    15: [
      ['Colin', 'Colin added Waddle 26 minutes before kickoff Sunday, and Waddle’s 8.90 helped beat Tristan by 6.78. The only other receiver on Colin’s roster still to play was Rice, whose 1.70 would have lost it by 0.42. Add No. 57 of Colin’s season bought a semifinal.', '2026-12-21T22:43-06:00'],
      ['Pablo', 'Pablo knocked out the reigning champ by 0.90. Nine more Kelce yards on Monday night would have tied it, and a tie sends Jerger through as the higher seed. Pablo’s team is called “He was #1,” and now it’s about Jerger.', '2026-12-21T22:43-06:00']
    ],
    16: [
      ['Jerger', 'Jerger left Pat Bryant’s 22.10 and Braelon Allen’s 19.50 on the bench and still beat Tristan by 31.06 for fifth place. A week after losing by 0.90, Jerger had points to spare and nowhere to spend them.', '2026-12-29T08:38-06:00'],
      ['Pablo', 'Tony is in the final by 6.64, and Pablo’s bench could have flipped it twice. Stroud for Caleb wins it by 0.02. Samaje Perine’s 30.10 for Breece Hall’s 7.00 wins it by 16.46. Pablo had two ways into the title game and started neither.', '2026-12-29T08:38-06:00'],
      ['Kurt', 'Mr. G hung 177.82 on Kurt in Week 12, the best score anyone has had all season. This time Mr. G scored 60.40, a season low, lost to Kurt and landed in the Toilet Bowl. Kurt’s kicker, Cam Little, had 18.00, more than anyone Mr. G started.', '2026-12-29T08:38-06:00'],
      ['Andy', 'Andy trailed by 17.14 going into Monday night. Gibbs erased that alone with 22.40 for the Lions, and Likely added 19.10 for the Giants. Colin had already lost to Andy twice this season, came back for a third opinion, and got the same one.', '2026-12-29T08:38-06:00'],
      ['DLin', 'Matt has scored under 100 only twice this season, and DLin won both. The second, 73.16, sends Matt to the Toilet Bowl. DLin’s team is named Toilet Bowl King, and Matt is one loss from borrowing the name.', '2026-12-29T08:38-06:00']
    ]
  },
  // The day each week's previews were written; each line's own time (third field) wins when it has one.
  boothPreviewAt: { 5: '2026-10-07', 6: '2026-10-15', 7: '2026-10-21', 8: '2026-10-29', 9: '2026-11-04', 10: '2026-11-12', 11: '2026-11-18', 12: '2026-11-25', 13: '2026-12-02', 14: '2026-12-10', 16: '2026-12-23', 17: '2026-12-29' },
  // The Booth's picks, made with the previews: [pick, win % when picked], one per matchup in schedule
  // order. The win % is check.js's "Win odds" line before kickoff. The site grades them once the week is
  // final and keeps the season record.
  boothPicks: {
    6: [['Matt', 60], ['Tristan', 62], ['Tony', 68], ['Colin', 69], ['Mr. G', 62]],
    7: [['Matt', 51], ['Andy', 62], ['Colin', 51], ['Tony', 52], ['Pablo', 66]],
    8: [['Matt', 61], ['Mr. G', 52], ['Tony', 65], ['Kurt', 58], ['Andy', 73]],
    9: [['Tony', 63], ['Tristan', 57], ['Jerger', 57], ['Andy', 72], ['Colin', 60]],
    10: [['Matt', 85], ['Kurt', 55], ['Andy', 57], ['Tony', 54], ['Mr. G', 59]],
    11: [['Andy', 53], ['Jerger', 66], ['Mr. G', 53], ['Kurt', 56], ['Colin', 56]],
    12: [['Matt', 59], ['Jerger', 57], ['Tony', 75], ['Mr. G', 59], ['Andy', 57]],
    13: [['Matt', 89], ['Colin', 58], ['Jerger', 64], ['Tony', 72], ['Mr. G', 69]],
    14: [['Matt', 61], ['Tony', 64], ['Mr. G', 53], ['Colin', 67], ['Andy', 57]],
    16: [, ['Tony', 40], , ['Andy', 66]], // the semifinals only
    17: [['Andy', 55], ['Kurt', 66], ['Pablo', 69], ['Matt', 64]]
  },
  // Jerger's weekly preview picks ("the experts"): one name per matchup in schedule order, graded
  // like the Booth's (Matt, Oct 20, 2026; Jerger agreed). Only the pick goes here; the write-up stays private.
  expertPicks: {
    6: ['Matt', 'Pablo', 'Tony', 'Kurt', 'Mr. G'],
    8: ['Colin', 'Tristan', 'Tony', 'Kurt', 'Andy'],
    9: ['Matt', 'Tristan', 'Jerger', 'Andy', 'Colin'],
    10: ['Matt', 'Kurt', 'Jerger', 'Tony', 'DLin'],
    11: ['Matt', 'Jerger', 'Tony', 'Kurt', 'Colin'],
    12: ['Matt', 'Jerger', 'Pablo', 'Mr. G', 'Andy'],
    13: ['Matt', 'Tristan', 'Jerger', 'Tony', 'Mr. G'],
    14: ['Matt', 'Tony', 'Jerger', 'Colin', 'Andy'],
    16: ['Jerger', 'Pablo', 'Mr. G', 'Andy', 'Matt'] // posted Thu Dec 24, 3:20 PM, before kickoff; added Dec 29
  },
  // The group chat's power rankings, 1 to 10, one set a week: { by: who wrote them, order } (Matt, Oct 20,
  // 2026, Tristan; Nov 17, 2026, Colin too, never both in one week). Keyed by the last final week the
  // rankings cover (a post titled "Week 11" covers games through Week 10, so it goes under 10). Rank
  // order only; the Season tab shows it beside the site's own power rankings for the same week.
  chatRanks: {
    6: { by: 'Tristan', order: ['Tony', 'Kurt', 'Andy', 'Jerger', 'Matt', 'Colin', 'Pablo', 'DLin', 'Mr. G', 'Tristan'] },
    10: { by: 'Colin', order: ['Andy', 'Tony', 'Colin', 'Matt', 'Tristan', 'Jerger', 'DLin', 'Pablo', 'Kurt', 'Mr. G'] },
    11: { by: 'Colin', order: ['Tony', 'Andy', 'Jerger', 'Tristan', 'Colin', 'Pablo', 'Matt', 'Kurt', 'DLin', 'Mr. G'] }
  },
  // Post-SNF lines, one per matchup in the same order: written Sunday after the night game, with
  // what each matchup still needs on Monday. [manager, line, written at].
  boothSnf: {
    5: [
      ['Matt', 'Matt scored 136.68, second-best of the week so far, and Kurt needs 24.15 from a kicker. There is no 2nd best, apparently.', '2026-10-11T22:48-05:00'],
      ['Tristan', 'Tristan benched Evans’ 22.80 to start Doubs for 2.10, and now Tony needs 2.39 from Josh Allen. Bring back the tilt.', '2026-10-11T22:48-05:00'],
      ['Jerger', 'Opponents usually save their best for Mr. G. Jerger brought 90.02 and needs 19.75 from Cook, projected for 13.91, to keep the tradition alive.', '2026-10-11T22:48-05:00'],
      ['Colin', 'Colin leads DLin by 4.38, and CeeDee scored 1.90 for Jerger. C Lambs Biggest Hater wins twice.', '2026-10-11T22:48-05:00'],
      ['Pablo', 'Pablo had the top score in Week 4 at 133.78 and has the lowest so far in Week 5 at 83.84. Andy, sitting on 148.44, sends regards.', '2026-10-11T22:48-05:00']
    ]
  },
  boothPreview: {
    // Week 17: written by Claude at Matt's request (Tue Dec 29), league history from data/history.json.
    17: [
      ['Andy', 'Andy lost last season’s final by 29.06. Tony needed seven seasons to reach one. They split two games this season, so the tiebreaker comes with somebody’s first title.', '2026-12-29T08:47-06:00'],
      ['Kurt', 'Neither Kurt nor DLin has ever finished 7th, and one of them is about to. Kurt finished 9th the last two seasons, so even 8th is a step up. DLin has finished 8th or 9th in four of six seasons, so 8th would be tradition.', '2026-12-29T08:47-06:00'],
      ['Pablo', 'Last season’s 3rd-place game went to Colin by 1.94, and this is the rematch. Pablo won their last meeting by 43.16. Other rivalries play for the title. This one has a standing reservation for third.', '2026-12-29T08:47-06:00'],
      ['Mr. G', 'Mr. G won the league in 2021 and finished last in 2025, the only manager ever to do both. Matt won it in 2023 and has never finished last. The Toilet Bowl loser finishes last: Matt would be joining Mr. G’s club, and Mr. G would be renewing.', '2026-12-29T08:47-06:00']
    ],
    // Week 16: the two semifinals only, written by Claude at Matt's request (Wed Dec 23, after waivers) from a hand-built
    // fact sheet (Yahoo read Wed 7:57 AM), two graders. Line i is still matchup i: the empty slots are the other three games.
    16: [
      , ['Tony', 'Pablo just knocked out the reigning champ and now gets Tony, who went from 2–12 last season to 12–2 this season. That turnaround took Tony a whole year. Pablo needs one win to make it a footnote.', '2026-12-23T08:07-06:00'],
      , ['Andy', 'Andy beat Colin twice this season, and the third meeting is for a spot in the title game. Andy cut Waddle on December 12. Colin added Waddle on December 20, won a playoff game, and cut Waddle on December 23. They finally agree on something.', '2026-12-23T08:07-06:00']
    ],
    // Week 14: written by Claude at Matt's request (Thu Dec 10, before MIN @ NE) from the fact sheet (Yahoo read
    // Thu 3:01 PM, ESPN 3:03 PM, check.js win and playoff odds), one grader. Every pair met in Week 5.
    14: [
      ['Kurt', 'Matt and Kurt meet with the loser out of the playoff race. Kurt has set the best lineups in the league all season, and this is the week it has to show.', '2026-12-10T18:15-06:00'],
      ['Tony', 'Tony has the bye locked, plus the league’s kindest schedule: opponents average 94.14 a week. Tristan averages 111.31. The schedule picked a bad week to get honest.', '2026-12-10T18:15-06:00'],
      ['Jerger', 'Mr. G has won two straight, one of them with the season’s best score, 177.82. Jerger’s 81.52 last week was Jerger’s lowest of the season, and Jerger won the first meeting by only 2.56. Payback has a window.', '2026-12-10T18:15-06:00'],
      ['Colin', 'Colin led the league with 53 adds through Week 13 and still swings 28.88 points either way. DLin’s season high, 155.42, tops Colin’s 153.68. Both teams have a 150 in them.', '2026-12-10T18:15-06:00'],
      ['Andy', 'Pablo clinches a playoff spot with a win. A loss gives that spot to whoever wins Matt vs. Kurt, so Andy, with the bye already locked, decides three seasons at once.', '2026-12-10T18:15-06:00'],
    ],
    // Week 13: written by Claude at Matt's request (Wed Dec 2) from the fact sheet (Yahoo/ESPN and check.js
    // win and playoff odds as of Wed 7:41 PM), two graders a round. Every pair met in Week 4.
    13: [
      ['Matt', 'A loss eliminates Matt or DLin. Matt is 3rd in all-play with the league’s worst luck, 3.22 wins below expected, but DLin beat Matt by 22.60 in Week 4 with no luck required. DLin can end Matt’s season the same way.', '2026-12-02T21:59-06:00'],
      ['Colin', 'Colin has the league’s wildest swings, and the last two landed at the bottom of the week: 56.10 and 88.34. A win against Tristan still clinches Colin a playoff spot. Colin is due a swing the other way.', '2026-12-02T21:59-06:00'],
      ['Jerger', 'Jerger beat Kurt by 1.44 in Week 4, the closest finish of the season. Kurt sets the best lineups in the league, 92.2% of possible points, so Jerger shouldn’t count on Kurt’s bench for help. Last time Jerger needed every one of those 1.44 points.', '2026-12-02T21:59-06:00'],
      ['Andy', 'A win clinches Andy the other first-round bye. Andy already beat Tony once, 96.38–90.82 in Week 4, on Tony’s season low. A second win gives Andy a season sweep of the team in 1st, and the matching bye to prove it.', '2026-12-02T21:59-06:00'],
      ['Pablo', 'Pablo clinches a playoff spot with a win; a loss drops Pablo’s odds to 50%. Pablo won the Week 4 meeting by 39.94 when Mr. G scored 93.84, and Mr. G just scored nearly twice that. Pablo picked a bad week to need one.', '2026-12-02T21:59-06:00']
    ],
    // Week 12: written by Claude at Matt's request (Wed Nov 25, before the Wednesday GB @ LAR opener) from the fact
    // sheet (Yahoo read Wed 2:26 PM, ESPN 2:28 PM, check.js win and playoff odds), two graders a round.
    12: [
      ['Matt', 'Matt’s playoff odds are 66% with a win and 19% with a loss, the biggest swing riding on any Week 12 game. Tristan won the first meeting by 7.16 and can clinch with a second win, if DLin and Kurt also lose. Matt can’t afford a second.', '2026-11-25T15:20-06:00'],
      ['Jerger', 'Jerger comes in off a season-high 148.80 and can clinch a playoff spot before December with a win and some help. DLin needs this one more: a loss drops DLin’s playoff odds to 2%.', '2026-11-25T15:20-06:00'],
      ['Pablo', 'Geno scored 26.04 on Pablo’s bench in Week 3 while Stroud started for 11.68, and Tony won by 9.04. Tony clinches a bye with a win, so the rematch doubles as Pablo’s chance to make Tony wait.', '2026-11-25T15:20-06:00'],
      ['Mr. G', 'Kurt won the Week 3 meeting by 60.82. Mr. G gets a shot at payback, and Kurt’s playoff odds ride on it: 24% with a win, 5% with a loss.', '2026-11-25T15:20-06:00'],
      ['Colin', 'Colin lost to Andy by 3.84 in Week 3 with Burrow’s 22.58 on the bench while Mahomes started for 16.94, a swap that would have won it. Burrow is now the season’s best boom, and Andy has clinched: Colin is the one still playing for a playoff spot.', '2026-11-25T15:20-06:00']
    ],
    // Week 11: written by Claude at Matt's request (Wed Nov 18, after waivers) from the fact sheet
    // (.claude/booth-facts build, Yahoo read Wed 6:28 PM, check.js win and playoff odds), two graders a round.
    11: [
      ['Andy', 'Andy clinches a playoff spot with a win over Matt, as long as Jerger or DLin also loses. Matt won the Week 2 meeting by 29.68, when DJ Moore started for Andy and scored −0.10. Clinching goes easier with a receiver above zero.', '2026-11-18T22:42-06:00'],
      ['Jerger', 'Jerger is the league’s steadiest team and has still lost three straight, twice to opponents who topped 149. Tristan won last week with 134.12, half a point under the 134.62 Jerger lost with. Steady isn’t the same as safe.', '2026-11-18T22:42-06:00'],
      ['Tony', 'Tony beat Mr. G by 70.10 in Week 2, the biggest blowout of the season. Mr. G was a 23% shot Tuesday night, then traded with Andy for Drake London and Javonte Williams and picked up Bo Nix. Andy’s trade, Tony’s problem.', '2026-11-18T22:42-06:00'],
      ['DLin', 'DLin went from the week’s lowest score in Week 9, 79.40, to the season high, 155.42, a week later. Kurt gets 94.5% of possible points into the lineup, the best in the league. Kurt has a system; DLin has a range.', '2026-11-18T22:42-06:00'],
      ['Pablo', 'Pablo holds sixth, the last playoff spot, and nobody’s odds swing harder this week: 61% with a win, 23% with a loss. Colin has won three straight and would still be at 88% after a loss. Colin can afford this one; Pablo can’t.', '2026-11-18T22:42-06:00']
    ],
    // Week 10: rewritten by Claude at Matt's request (Sun Nov 15, during the late games) in the Booth's
    // lighter voice. Numbers are Yahoo's Thu 7:01 PM projections and records through Week 9; no results.
    // The picks in boothPicks[10] are unchanged (made Thursday before kickoff).
    10: [
      ['Pablo', 'Matt is projected 110.46–90.55, the widest gap of the week. Pablo went with a tight end at FLEX and Puka on IR. He was #1, and the past tense is putting in overtime.', '2026-11-15T15:47-06:00'],
      ['Kurt', 'Tristan is projected 114.12–106.70 but went into Thursday with three starters tagged Q. Kurt is 3–6 with the league’s second-worst luck, and the Booth thinks that turns here.', '2026-11-15T15:47-06:00'],
      ['Jerger', 'The reigning champ draws second place: Andy is 6–3 and projected 116.33–113.50 over Jerger. Belts don’t defend themselves, and the Booth leans Andy.', '2026-11-15T15:47-06:00'],
      ['Tony', 'Tony clinches a playoff spot with a win, and the projections call it 118.98–117.67, the closest game of the week. Colin gets a coin flip and the spoiler role.', '2026-11-15T15:47-06:00'],
      ['Mr. G', 'Mr. G and DLin have five wins between them, and the projections favor Mr. G 111.47–105.90. The basement has a door, and one of them finds it this week.', '2026-11-15T15:47-06:00']
    ],
    // Week 9: written by Claude at Matt's request (Wed Nov 4, before TNF) from Yahoo's Wed 3:49 PM
    // projections and check.js's win odds, graded by a reviewer and revised.
    9: [
      ['Tony', 'Tony’s luck is +1.56 and Matt’s is −1.56, exact opposites, and Tony still says luck isn’t real. Projected 124.17–119.63, Tony doesn’t need to be right.', '2026-11-04T16:03-06:00'],
      ['Tristan', 'Tristan vowed to retire if last, then nearly emptied the waiver budget. The site gives Tristan 1% to finish last and DLin, budget untouched, 25%. Only one of them is worried.', '2026-11-04T16:03-06:00'],
      ['Pablo', 'Jerger and Pablo are 2nd and 3rd in the power rankings, 2.90 apart in projection. The Booth takes the champ, and Pablo’s sixth place has a one-win cushion. Sixth isn’t a lead, it’s a rental.', '2026-11-04T16:03-06:00'],
      ['Kurt', 'The projection watched Andy score 71.20 and Kurt 89.00, the week’s two lowest, then made Andy an 18.46-point favorite. Kurt’s bad luck now comes with a forecast.', '2026-11-04T16:03-06:00'],
      ['Colin', 'Colin hit 153.68, then cut the Commanders’ 13.00 defense and made adds 39 and 40. Projected over Mr. G by 5.86. Nobody has told Colin it worked.', '2026-11-04T16:03-06:00']
    ],
    // Week 8: written by Claude at Matt's request (Thu Oct 29, before TNF) from Yahoo's Thu 6:11 PM
    // projections and check.js's win odds, graded by three reviewers and revised.
    8: [
      ['Colin', 'Fifth vs. sixth, both 3–4, and Colin holds the last playoff spot. Colin has made 36 adds to Matt’s 5, and Matt is still projected by 10.48. Effort is overrated.', '2026-10-29T18:25-05:00'],
      ['Mr. G', 'Mr. G is 1–6 with 858.30 points allowed, 78.38 more than anyone. The Booth picks Mr. G over Tristan this week. Opponents have to run out of good weeks eventually.', '2026-10-29T18:25-05:00'],
      ['Jerger', 'Jerger brings the belt and a five-game win streak, and Tony is projected to end it, 119.96–105.85. Jerger’s own experts picked Tony. The champ’s staff has jumped ship.', '2026-10-29T18:25-05:00'],
      ['Pablo', 'Kurt has the league’s worst luck (−1.67) and is projected 115.34–107.37 over Pablo. Pablo still has the full waiver budget in Week 8. He was #1; the budget is still waiting for the comeback.', '2026-10-29T18:25-05:00'],
      ['DLin', 'DLin, 2–5 and the reigning Toilet Bowl King, draws a 6–1 Andy. Projected 113.08–99.18, Andy. The crown defense is going great.', '2026-10-29T18:25-05:00']
    ],
    // Week 7: the Booth's lines (written by Claude at Matt's request, Wed Oct 21, before TNF) from Yahoo's
    // Wed 7:43 PM projections, check.js's win odds and the season math through Week 6.
    7: [
      ['Matt', 'Mr. G has allowed 756.04 points, 86.64 more than anyone, and Matt leads the league with 333.06 points left on the bench. Opponents bring their best to Mr. G; Matt keeps his on the bench.', '2026-10-21T19:55-05:00'],
      ['Tristan', 'Andy has beaten all nine teams two weeks running and is projected 120.23–112.22. Tristan’s luck is exactly 0.00, so whatever happens this week, Tristan earned it.', '2026-10-21T19:55-05:00'],
      ['Colin', 'Colin framed this one as Gandalf vs. the Balrog and renamed the team Vade retro Satana. The reigning champ is on a four-game streak, and Colin is projected 107.03–102.97. Hold the bridge.', '2026-10-21T19:55-05:00'],
      ['Tony', 'Tony insists luck isn’t real, from the league’s best luck at +1.44. Kurt sits at −1.22 and is projected to lose 113.57–109.47 anyway. Easy to doubt luck when you have it.', '2026-10-21T19:55-05:00'],
      ['DLin', 'Four 2–4 teams are fighting over 6th, and these are two of them. Pablo is projected 113.15–97.23 over DLin, whose 16–38 all-play is tied for the worst. Toilet Bowl King, defending the title early.', '2026-10-21T19:55-05:00']
    ],
    // Week 6: the Booth's pass (done by Claude agents at Matt's request, Thu Oct 15, before TNF) on
    // Claude's drafts, from Yahoo's Wed 11:23 PM projections and the season math through Week 5.
    6: [
      ['Jerger', 'Jerger has won three straight with a 21–24 all-play record. In 5th vs. 6th, Matt is projected to win 118.97–110.75. That streak has been living on credit.', '2026-10-15T00:35-05:00'],
      ['Tristan', 'Tristan cut backup QB Brissett on Wednesday for Germie Bernard, so a questionable Lamar is Squirtle Squad’s only QB. Projected 111.88–102.81 over Pablo, as long as Lamar plays.', '2026-10-15T00:35-05:00'],
      ['DLin', 'Pre-kickoff playoff odds give Tony 97% and DLin 24%, and Yahoo projects Tony 115.49–101.35. The projections lied about DLin last week. This time DLin needs them to.', '2026-10-15T00:35-05:00'],
      ['Kurt', 'Kurt sets the league’s most efficient lineups and is 1–4; Colin has made 29 adds and is 3–2. Projected 116.51–101.31, Colin. Tinkering keeps beating homework.', '2026-10-15T00:35-05:00'],
      ['Andy', 'Last-place Mr. G is projected to beat Andy 109.60–99.78, and Andy is helping by starting waiver pickup Winston (14.63) over Lawrence (17.88). Gibbs is on bye, and so is the gibbing.', '2026-10-15T00:35-05:00']
    ],
    5: [
      ['Matt', 'The 1–3 bowl, between the two unluckiest teams in the league: Kurt at −1.00 and Matt at −0.89. Projected 115.63–100.37, Matt. “There is no 2nd best” is 9th.', '2026-10-07T08:54-05:00'],
      ['Tony', 'First vs. second, both 3–1, projected 114.57–109.42 for Tristan. Tony has the league’s best luck at +1.11 and the 7th-best power ranking. Fraud watch is on.', '2026-10-07T08:54-05:00'],
      ['Mr. G', 'Mr. G is projected to beat Jerger 116.16–106.04. Mr. G has also allowed 524.00 points in four weeks, so Jerger knows the assignment.', '2026-10-07T08:54-05:00'],
      ['Colin', 'Both 2–2, Colin 5th and DLin 7th, with the playoff line between them. Colin has 28 adds this season and the worst lineup efficiency in the league, 79.1%.', '2026-10-07T08:54-05:00'],
      ['Pablo', 'Andy is 3–1. Pablo is 2–2 and 6th, right on the playoff line, a week after putting up the top score at 133.78. The team name is “He was #1,” and for one week, Pablo was.', '2026-10-10T10:10-05:00']
    ]
  },

  // The Booth Parlay, by week. Shows under All matchups, with a season ledger
  // ($10 flat stakes) underneath.
  //   legs[].text   what the bet is
  //   legs[].player Yahoo player name, or the team name for a defense/moneyline
  //                 ('Ravens'). The site tags whose fantasy roster it's on and
  //                 shows the player's fantasy points once they're in.
  //   legs[].type   'td' (anytime TD; count: 2 for 2+ TDs), 'over' (player stat;
  //                 needs stat + line), 'under' (player stat under, e.g. against a fantasy
  //                 opponent's starter; stat + line), 'ml' (moneyline), 'spread' (team + line,
  //                 e.g. team 'Bal', line -11.5) or 'total' (game points; needs
  //                 side + line); tells the weekly update how to grade the leg
  //   legs[].stat / legs[].line  for 'over' legs, e.g. stat 'Rec Yds', line 62.5
  //   legs[].side   'over' or 'under', for 'total' legs
  //   legs[].team   the team a moneyline is on, for game legs without a player
  //   legs[].teams  NFL teams in the game (['Jax', 'Cin']); the card lists the
  //                 managers starting someone in it
  //   owner         a manager, or anyone else (e.g. 'The Booth' with init 'TB')
  //   legs[].game   kickoff, e.g. 'Sun 12:00 PM vs TEN'
  //   legs[].result optional, replaces the kickoff once graded ('2 Rush TD')
  //   legs[].odds   American odds as text ('+120', '-150'); null until you have
  //                 real lines. Once every leg has odds, the combined parlay
  //                 odds and $10 payout calculate themselves.
  //   legs[].status 'open', 'hit' or 'miss'. Any miss = BUSTED, all hit = CASHED.
  //   legs[].vs     optional: the other side's price at the same book and time ('-112' for
  //                 Raiders +5.5 against Bills -5.5 at '-108'). With it the card shows the fair
  //                 (no-vig) price and the book's edge: "Parlay +603 · fair +707 · book edge 13%".
  //   legs[].fair   optional instead of vs: the leg's no-vig chance (0.4957). The fair price
  //                 shows only when every priced leg has one; anytime TDs usually can't (the
  //                 book only offers Yes) unless they carry a ladder, and book-priced or
  //                 same-game tickets never do.
  //   legs[].ladder TD legs only (they have no No side): the book's 1+, 2+ and 3+ TD prices
  //                 for that player from the same pull (['-190', '+285', '+1100']). The site
  //                 estimates the fair chance from them (the only estimate it makes) and shows
  //                 "fair ~+X (est.) · book edge ~Y%".
  //   placedBy      managers who actually bet it (a real slip). The ledger counts only
  //                 placed and tailed tickets, plus "I'm on it" taps on the site.
  //   tailers       managers riding along; tailing your own opponent shows HEDGE.
  //   odds          optional book price for the whole ticket ('+2350'). Use it for
  //                 same-game parlays, which the book prices as one bet; it
  //                 overrides the leg-by-leg math, and legs can stay odds: null.
  //   sgps          for a parlay of same-game parlays: each SGP's book price
  //                 (['+345', '+650']); legs[].sgp says which one a leg is in (1, 2…).
  //                 The ticket odds are the SGP prices multiplied together.
  //   booth         optional trash talk (hidden when trash talk is off).
  //   request       the manager whose site parlay request (api/requests.js) this fills, and
  //   requestAt     that request's `at`; the request on Gameday then shows Built and links here.
  //                 A newer request from the same manager shows as waiting until it's built too.
  parlays: {
    4: [
      {
        owner: 'Andy', title: 'Chalk Talk', id: 'andy', placedBy: ['Andy'], // id keeps the original link (#w4-andy)
        legs: [
          // Odds: DraftKings via ESPN odds/props pages, Fri Oct 2.
          { text: 'Jahmyr Gibbs anytime TD', player: 'Jahmyr Gibbs', type: 'td', game: 'Sun 7:20 PM @ CAR', result: '1 rush TD', odds: '-330', status: 'hit' },
          { text: 'Drake London over 79.5 receiving yards', player: 'Drake London', type: 'over', stat: 'Rec Yds', line: 79.5, game: 'Mon 7:15 PM @ NO', result: '5-96 rec yds', odds: '-110', status: 'hit' },
          // Andy bet the Ravens spread, not the moneyline, and it missed. His line and ticket
          // price are still to come; until then the ticket shows Lines TBD. Nobody tailed it.
          { text: 'Ravens spread vs Titans', player: 'Ravens', type: 'spread', team: 'Bal', line: null, teams: ['Ten', 'Bal'], game: 'Sun 12:00 PM vs TEN', result: 'Final 24–18 · won by 6', odds: null, status: 'miss' }
        ]
        // Booth line removed: it said the ticket cashed. A new one is still owed.
      },
      {
        owner: 'Andy & Tony', owners: ['Andy', 'Tony'], init: 'A&T', title: 'The Truce',
        // Odds: DraftKings via ESPN props pages, Fri Oct 2.
        legs: [
          { text: 'Josh Allen anytime TD', player: 'Josh Allen', type: 'td', game: 'Sun 12:00 PM vs NE', result: '1 rush TD', odds: '-130', status: 'hit' },
          { text: 'Jaxon Smith-Njigba over 91.5 receiving yards', player: 'Jaxon Smith-Njigba', type: 'over', stat: 'Rec Yds', line: 91.5, game: 'Sun 3:25 PM vs LAC', result: '5-76 rec yds', odds: '-112', status: 'miss' },
          { text: 'D’Andre Swift anytime TD', player: "D'Andre Swift", type: 'td', game: 'Sun 12:00 PM vs NYJ', result: '0 TD', odds: '-115', status: 'miss' },
          { text: 'Javonte Williams over 58.5 rushing yards', player: 'Javonte Williams', type: 'over', stat: 'Rush Yds', line: 58.5, game: 'Sun 12:00 PM @ HOU', result: '19-62 rush yds, 3 TD', odds: '-112', status: 'hit' }
        ],
        booth: 'Opponents on Sunday, partners on the ticket. If all four hit, whoever loses the matchup still gets paid.'
      },
      {
        owner: 'Tristan & Colin', owners: ['Tristan', 'Colin'], init: 'T&C', title: 'Rounding Error',
        // Odds: DraftKings via ESPN props pages, Fri Oct 2.
        legs: [
          { text: 'Lamar Jackson anytime TD', player: 'Lamar Jackson', type: 'td', game: 'Sun 12:00 PM vs TEN', result: '0 TD', odds: '+240', status: 'miss' },
          { text: 'Bijan Robinson over 88.5 rushing yards', player: 'Bijan Robinson', type: 'over', stat: 'Rush Yds', line: 88.5, game: 'Mon 7:15 PM @ NO', result: '19-145 rush yds', odds: '-111', status: 'hit' },
          { text: 'Ja’Marr Chase over 84.5 receiving yards', player: "Ja'Marr Chase", type: 'over', stat: 'Rec Yds', line: 84.5, game: 'Sun 12:00 PM vs JAX', result: '3-27, left with a concussion in Q2', odds: '-110', status: 'miss' },
          { text: 'Brock Bowers over 73.5 receiving yards', player: 'Brock Bowers', type: 'over', stat: 'Rec Yds', line: 73.5, game: 'Sun 3:25 PM vs KC', result: '6-86 rec yds, 1 TD', odds: '-111', status: 'hit' }
        ],
        booth: 'Projected 0.59 apart, so they split the ticket down the middle. Lamar’s +240 touchdown is doing most of the heavy lifting.'
      },
      {
        owner: 'The Booth', init: 'TB', title: 'Noon Special', id: 'the-booth', // id keeps the original link (#w4-the-booth)
        // Odds: ESPN odds page (DraftKings), Fri Oct 2. Noon CT kickoffs.
        legs: [
          { text: 'Jaguars–Bengals over 51.5', type: 'total', side: 'over', line: 51.5, teams: ['Jax', 'Cin'], game: 'Sun 12:00 PM · JAX @ CIN', result: 'Final 22–17 · 39 pts', odds: '-102', status: 'miss' },
          { text: 'Cowboys moneyline at Texans', type: 'ml', team: 'Dal', teams: ['Dal', 'Hou'], game: 'Sun 12:00 PM · DAL @ HOU', result: 'Final W 34–30', odds: '+136', status: 'hit' },
          { text: 'Packers moneyline at Buccaneers', type: 'ml', team: 'GB', teams: ['GB', 'TB'], game: 'Sun 12:00 PM · GB @ TB', result: 'Final W 17–14', odds: '-175', status: 'hit' }
        ],
        tailers: ['Tony'],
        booth: 'The Booth’s noon special: the highest total on the early slate, a Cowboys upset that runs straight through Pablo’s QB and defense, and Matt’s Jordan Love against an 0–3 Bucs team. For fun, not a lock.'
      }
    ],
    5: [
      {
        owner: 'Matt', title: 'The Whole Lineup', request: 'Matt', requestAt: '2026-10-07T04:04:28.169Z', placedBy: ['Matt'], odds: '+11291',
        // Built by Claude for Matt's Lottery request (+5000 and up, any legs): every leg is a team
        // Matt starts someone from winning outright. Steelers over Colts because Matt starts the
        // Steelers D/ST (and Josh Downs, so that leg cuts both ways); Hubbard's Panthers are on bye.
        // Odds: Matt placed it at DraftKings, Fri Oct 9, 7:54 PM CT (DK639271904910145642), $10 to pay
        // $1,139.12; legs and the +11291 ticket price are from his slip. Built from DraftKings
        // moneylines via ESPN, Tue Oct 6, 11:10 PM CT.
        legs: [
          { text: 'Packers moneyline vs Bears', type: 'ml', team: 'GB', teams: ['Chi', 'GB'], game: 'Sun 12:00 PM · CHI @ GB', odds: '+102', result: 'Final W 31–7', status: 'hit' },
          { text: '49ers moneyline at Seahawks', type: 'ml', team: 'SF', teams: ['SF', 'Sea'], game: 'Sun 3:25 PM · SF @ SEA', odds: '+136', result: 'Final W 32–29', status: 'hit' },
          { text: 'Jets moneyline vs Browns', type: 'ml', team: 'NYJ', teams: ['Cle', 'NYJ'], game: 'Sun 12:00 PM · CLE @ NYJ', odds: '-130', result: 'Final W 17–12', status: 'hit' },
          { text: 'Cardinals moneyline vs Lions', type: 'ml', team: 'Ari', teams: ['Det', 'Ari'], game: 'Sun 3:25 PM · DET @ ARI', odds: '+210', result: 'Final L 21–45', status: 'miss' },
          { text: 'Chargers moneyline vs Broncos', type: 'ml', team: 'LAC', teams: ['Den', 'LAC'], game: 'Sun 3:05 PM · DEN @ LAC', odds: '+160', result: 'Final L 17–23', status: 'miss' },
          { text: 'Steelers moneyline vs Colts', type: 'ml', team: 'Pit', teams: ['Ind', 'Pit'], game: 'Sun 12:00 PM · IND @ PIT', odds: '-148', result: 'Final W 34–22', status: 'hit' }
        ]
      },
      {
        owner: 'Tony', title: 'Starting Four', request: 'Tony', requestAt: '2026-10-06', // Tony's first request (Tue Oct 6), since replaced
        // Built by Claude for Tony's Long shot request (+1500 to +5000, 4 legs, with Josh Allen and
        // Jaxon Smith-Njigba): both players plus moneylines for two more Tony starters (Eagles D/ST,
        // Omarion Hampton). One leg per game, so the odds multiply as a regular parlay.
        // Odds: DraftKings. Allen and JSN props from Matt's DraftKings app screenshots, Tue Oct 6,
        // 11:54-11:56 PM CT; moneylines from DraftKings via ESPN, Tue Oct 6, 11:10 PM CT. Eagles +280
        // re-checked: DraftKings via The Odds API, Wed Oct 7, 6:06 PM CT (Jaguars -355, home in London).
        legs: [
          { text: 'Josh Allen 250+ passing yards', player: 'Josh Allen', type: 'over', stat: 'Pass Yds', line: 249.5, game: 'Mon 7:15 PM · BUF @ LAR', odds: '+101', result: '210 pass yds', status: 'miss' },
          { text: 'Jaxon Smith-Njigba anytime TD', player: 'Jaxon Smith-Njigba', type: 'td', count: 1, game: 'Sun 3:25 PM · SF @ SEA', odds: '-120', result: '16-yd rec TD (Q3)', status: 'hit' },
          { text: 'Eagles moneyline at Jaguars', player: 'Eagles', type: 'ml', team: 'Phi', teams: ['Phi', 'Jax'], game: 'Sun 8:30 AM · PHI @ JAX', odds: '+280', result: 'Final L 17–19', status: 'miss' },
          { text: 'Chargers moneyline vs Broncos', type: 'ml', team: 'LAC', teams: ['Den', 'LAC'], game: 'Sun 3:05 PM · DEN @ LAC', odds: '+154', result: 'Final L 17–23', status: 'miss' }
        ]
      },
      {
        owner: 'Tony', title: 'Home Dogs', request: 'Tony', requestAt: '2026-10-09T19:16:09.063Z',
        // Built by Claude for Tony's second request (Fri Oct 9, 2:16 PM CT: Lottery +5000 and up, 4 legs,
        // Josh Allen TD and Jaxon Smith-Njigba TD). Both picks plus moneylines for two home underdogs
        // Tony starts someone from (Ollie Gordon II's Dolphins, Carnell Tate's Titans). One leg per game.
        // Odds: DraftKings. Allen and JSN anytime TD from Matt's DraftKings app screenshots, Fri Oct 9,
        // ~8 PM CT; moneylines DraftKings via The Odds API, Fri Oct 9, 8:05 PM CT. Ticket ≈ +5154.
        legs: [
          { text: 'Josh Allen anytime TD', player: 'Josh Allen', type: 'td', count: 1, game: 'Mon 7:15 PM · BUF @ LAR', odds: '-120', result: '1 rush TD (10-121)', status: 'hit' },
          { text: 'Jaxon Smith-Njigba anytime TD', player: 'Jaxon Smith-Njigba', type: 'td', count: 1, game: 'Sun 3:25 PM · SF @ SEA', odds: '-110', result: '16-yd rec TD (Q3)', status: 'hit' },
          { text: 'Dolphins moneyline vs Bengals', player: 'Dolphins', type: 'ml', team: 'Mia', teams: ['Cin', 'Mia'], game: 'Sun 12:00 PM · CIN @ MIA', odds: '+280', result: 'Final L 24–31', status: 'miss' },
          { text: 'Titans moneyline vs Texans', player: 'Titans', type: 'ml', team: 'Ten', teams: ['Hou', 'Ten'], game: 'Sun 12:00 PM · HOU @ TEN', odds: '+295', result: 'Final L 3–26', status: 'miss' }
        ]
      },
      {
        owner: 'Colin', title: 'In-House Lottery', request: 'Colin', requestAt: '2026-10-10T05:16:10.650Z',
        // Built by Claude for Colin's request (Sat Oct 10, 12:16 AM CT: Lottery +5000 and up, any legs,
        // no picks). All four legs are Colin's own starters, one per game. Four anytime TDs came to
        // about +2255, so Kyren Williams goes for 2+ TDs. Chase is listed Q on Yahoo.
        // Odds: DraftKings via The Odds API, Sat Oct 10, 12:21 AM CT. Ticket ≈ +6276.
        legs: [
          { text: 'Kyren Williams 2+ TDs', player: 'Kyren Williams', type: 'td', count: 2, game: 'Mon 7:15 PM · BUF @ LAR', odds: '+340', result: '1 rush TD (16-49 rush, 6-27 rec)', status: 'miss' },
          { text: 'Ja’Marr Chase anytime TD', player: "Ja'Marr Chase", type: 'td', count: 1, game: 'Sun 12:00 PM · CIN @ MIA', odds: '-125', result: '1 rec TD (6-77)', status: 'hit' },
          { text: 'Brock Bowers anytime TD', player: 'Brock Bowers', type: 'td', count: 1, game: 'Sun 12:00 PM · LV @ NE', odds: '+130', result: '1 rec TD (8-110)', status: 'hit' },
          { text: 'Deebo Samuel anytime TD', player: 'Deebo Samuel Sr.', type: 'td', count: 1, game: 'Sun 3:25 PM · SF @ SEA', odds: '+250', result: 'No TD (2-4 rush, 2-21 rec), left injured', status: 'miss' }
        ]
      },
      {
        owner: 'Tristan', title: 'Late Window', request: 'Tristan', requestAt: '2026-10-10T16:04:31.265Z',
        // Built by Claude for Tristan's request (Sat Oct 10, 11:04 AM CT: Long shot +1500 to +5000,
        // 4 legs, Bijan Robinson TD, Bhayshul Tuten TD, Aaron Jones typed in). Tuten's London game
        // was already under way, so Matt swapped that leg for Jones yards (Sun). LaPorta and Evans
        // are Tristan's own players; one leg per game.
        // Odds: DraftKings. Jones 70+ rushing yards is a live price from Matt's DraftKings app
        // screenshot, Sun Oct 11, ~12:20 PM CT (1st quarter, 9:04 left, Jones 2-7). The rest
        // DraftKings via The Odds API, Sun Oct 11, 12:28 PM CT. Ticket ≈ +2136.
        legs: [
          { text: 'Aaron Jones Sr. 70+ rushing yards', player: 'Aaron Jones Sr.', type: 'over', stat: 'Rush Yds', line: 69.5, game: 'Sun 12:00 PM · MIN @ NO', odds: '+100', result: '25-113 rush yds, 1 TD', status: 'hit' },
          { text: 'Sam LaPorta anytime TD', player: 'Sam LaPorta', type: 'td', count: 1, game: 'Sun 3:25 PM · DET @ ARI', odds: '+165', result: '38-yd rec TD (Q2)', status: 'hit' },
          { text: 'Mike Evans anytime TD', player: 'Mike Evans', type: 'td', count: 1, game: 'Sun 3:25 PM · SF @ SEA', odds: '+190', result: '2-yd rec TD (Q1)', status: 'hit' },
          { text: 'Bijan Robinson anytime TD', player: 'Bijan Robinson', type: 'td', count: 1, game: 'Sun 7:20 PM · BAL @ ATL', odds: '-220', result: 'No TD (17-86 rush, 4-32 rec)', status: 'miss' }
        ]
      },
      {
        owner: 'The Booth', init: 'TB', title: 'Booth’s Parlay', id: 'booths-parlay',
        // Claude's own long shot for the games left after the 3:05 kickoff: four anytime TDs, one per
        // game, each team's main red-zone target. Graded against a 100-point rubric (rules, target
        // odds, hit chance per dollar, football case per leg, independence, price sense) by Claude
        // and by an independent agent; built until the two averaged 95 or better.
        // Odds: DraftKings via The Odds API, Sun Oct 11, 3:01 PM CT. Ticket ≈ +2540.
        legs: [
          { text: 'Trey McBride anytime TD', player: 'Trey McBride', type: 'td', count: 1, game: 'Sun 3:25 PM · DET @ ARI', odds: '+100', result: '9-yd rec TD (Q4, 2:11)', status: 'hit' },
          { text: 'Mike Evans anytime TD', player: 'Mike Evans', type: 'td', count: 1, game: 'Sun 3:25 PM · SF @ SEA', odds: '+200', result: '2-yd rec TD (Q1)', status: 'hit' },
          { text: 'Drake London anytime TD', player: 'Drake London', type: 'td', count: 1, game: 'Sun 7:20 PM · BAL @ ATL', odds: '+120', result: 'No TD (7-118 rec)', status: 'miss' },
          { text: 'Davante Adams anytime TD', player: 'Davante Adams', type: 'td', count: 1, game: 'Mon 7:15 PM · BUF @ LAR', odds: '+100', result: '2 rec TDs (5-51)', status: 'hit' }
        ],
        booth: 'The Booth’s long shot: four red-zone targets in four games. McBride in the highest total of the day, Evans with the 49ers chasing in Seattle, London at home, and Adams on Monday night. For fun, not a lock.'
      },
      {
        owner: 'Andy', title: 'Ground and Pound', request: 'Andy', requestAt: '2026-10-07T13:51:36.692Z',
        // Built by Claude for Andy's Balanced request (+250 to +600, any legs, Javonte Williams TD
        // and Jahmyr Gibbs TD). Both TDs come to +75, so a third leg: the Giants moneyline (Andy
        // starts Giants TE Isaiah Likely). One leg per game, so the odds multiply: +338.
        // Odds: DraftKings via The Odds API, Wed Oct 7, 9:24 AM CT.
        legs: [
          { text: 'Javonte Williams anytime TD', player: 'Javonte Williams', type: 'td', count: 1, game: 'Thu 7:15 PM · TB @ DAL', odds: '-230', result: '1 rush TD (12-45)', status: 'hit' },
          { text: 'Jahmyr Gibbs anytime TD', player: 'Jahmyr Gibbs', type: 'td', count: 1, game: 'Sun 3:25 PM · DET @ ARI', odds: '-450', result: '2 rush TDs (Q2, Q4)', status: 'hit' },
          { text: 'Giants moneyline at Commanders', player: 'Giants', type: 'ml', team: 'NYG', teams: ['NYG', 'Was'], game: 'Sun 12:00 PM · NYG @ WAS', odds: '+150', result: 'Final T 27–27 · tie, voided', status: 'push' }
        ]
      },
      {
        owner: 'Andy', title: 'Ground and Pound (Juiced)',
        // Andy's juiced take on Ground and Pound (his text, Wed Oct 7): Williams and Gibbs each
        // need two TDs instead of one; the Giants moneyline stays. Not marked placed.
        // Odds: DraftKings via The Odds API, Wed Oct 7, 3:32 PM CT.
        legs: [
          { text: 'Javonte Williams 2+ TDs', player: 'Javonte Williams', type: 'td', count: 2, game: 'Thu 7:15 PM · TB @ DAL', odds: '+245', result: '1 rush TD (12-45)', status: 'miss' },
          { text: 'Jahmyr Gibbs 2+ TDs', player: 'Jahmyr Gibbs', type: 'td', count: 2, game: 'Sun 3:25 PM · DET @ ARI', odds: '+115', result: '2 rush TDs (Q2, Q4)', status: 'hit' },
          { text: 'Giants moneyline at Commanders', player: 'Giants', type: 'ml', team: 'NYG', teams: ['NYG', 'Was'], game: 'Sun 12:00 PM · NYG @ WAS', odds: '+150', result: 'Final T 27–27 · tie, voided', status: 'push' }
        ]
      }
    ],
    6: [
      {
        owner: 'Colin', title: 'Four Doubles', placedBy: ['Colin'],
        // Colin's 4-leg 2+ TD parlay, from Matt (Sat Oct 17). Colin placed it (Matt, Sun Oct 18). Prices are DraftKings'
        // Over 1.5 TDs (2+), not the +250 to +300 the slip guessed; Taylor is the shortest leg, not Kyren.
        // Odds: DraftKings via The Odds API, Sun Oct 18, 1:16 AM CT. Ticket ≈ +19,700. Ladders (1+, 2+, 3+ TDs, for
        // the fair estimate): 2+ and 3+ from the 1:16 AM pull, 1+ from the 1:24 AM pull.
        legs: [
          { text: 'Kyren Williams 2+ TDs', player: 'Kyren Williams', type: 'td', count: 2, game: 'Sun 3:05 PM · ARI @ LAR', odds: '+285', ladder: ['-190', '+285', '+1100'], result: 'No TD (10-50 rush, 3-17 rec)', status: 'miss' },
          { text: 'Kenneth Walker III 2+ TDs', player: 'Kenneth Walker III', type: 'td', count: 2, game: 'Sun 3:25 PM · LAC @ KC', odds: '+330', ladder: ['-170', '+330', '+1500'], result: '2 rush TDs (19-128 rush, 2-11 rec)', status: 'hit' },
          { text: 'Jonathan Taylor 2+ TDs', player: 'Jonathan Taylor', type: 'td', count: 2, game: 'Sun 12:00 PM · TEN @ IND', odds: '+185', ladder: ['-290', '+185', '+750'], result: '1 rush TD (21-94 rush, 2-57 rec)', status: 'miss' },
          { text: 'James Cook 2+ TDs', player: 'James Cook III', type: 'td', count: 2, game: 'Sun 3:25 PM · BUF @ LV', odds: '+320', ladder: ['-170', '+320', '+1400'], result: '1 rush TD (22-95 rush, 3-58 rec)', status: 'miss' }
        ]
      },
      {
        owner: 'Matt', title: 'Three Favorites', request: 'Matt', requestAt: '2026-10-18T17:14:11.785Z',
        // Built by Claude for Matt's request from Sun Oct 18, 12:14 PM (Balanced +400 to +900, 3 legs, no
        // picked players, team bias off). The noon games had kicked off, so the legs come from the late
        // games: three favorites at near-even prices in three different games. The Packers leg is Matt's
        // own team (he starts Love, Watson and Lloyd). Ticket ≈ +600.
        // Odds: DraftKings via The Odds API, Sun Oct 18, 12:15 PM CT. Other sides (vs), same pull:
        // Raiders +5.5 -112, Chargers +7.5 -115, Cowboys ML -105.
        legs: [
          { text: 'Bills spread (-5.5) at Raiders', type: 'spread', team: 'Buf', line: -5.5, teams: ['Buf', 'LV'], game: 'Sun 3:25 PM · BUF @ LV', odds: '-108', vs: '-112', result: 'Final 33–30 · won by 3, needed 6', status: 'miss' },
          { text: 'Chiefs spread (-7.5) vs Chargers', type: 'spread', team: 'KC', line: -7.5, teams: ['LAC', 'KC'], game: 'Sun 3:25 PM · LAC @ KC', odds: '-105', vs: '-115', result: 'Final 22–6 · won by 16', status: 'hit' },
          { text: 'Packers moneyline vs Cowboys', type: 'ml', team: 'GB', teams: ['Dal', 'GB'], game: 'Sun 7:20 PM · DAL @ GB', odds: '-115', vs: '-105', result: 'Final W 23–13', status: 'hit' }
        ]
      },
      {
        owner: 'The Booth', init: 'TB', title: 'Four Singles and a Bear',
        // Built by Claude at Matt's ask (Sun Oct 18): the anytime-TD shadow of Colin's Four Doubles,
        // with Odunze's TD to get it past +1000. Not marked placed.
        // Odds: DraftKings via The Odds API, Sun Oct 18, 1:30 AM CT. Ticket ≈ +1190. Ladders on the four backs
        // (2+ and 3+ from 1:16 AM, 1+ from 1:30 AM); Odunze's 2+ wasn't pulled before kickoff, so this
        // ticket has no fair estimate.
        legs: [
          { text: 'Jonathan Taylor anytime TD', player: 'Jonathan Taylor', type: 'td', count: 1, game: 'Sun 12:00 PM · TEN @ IND', odds: '-290', ladder: ['-290', '+185', '+750'], result: '1 rush TD (21-94 rush, 2-57 rec)', status: 'hit' },
          { text: 'Rome Odunze anytime TD', player: 'Rome Odunze', type: 'td', count: 1, game: 'Sun 12:00 PM · CHI @ ATL', odds: '+150', result: 'No TD (3-39 rec)', status: 'miss' },
          { text: 'Kyren Williams anytime TD', player: 'Kyren Williams', type: 'td', count: 1, game: 'Sun 3:05 PM · ARI @ LAR', odds: '-190', ladder: ['-190', '+285', '+1100'], result: 'No TD (10-50 rush, 3-17 rec)', status: 'miss' },
          { text: 'Kenneth Walker III anytime TD', player: 'Kenneth Walker III', type: 'td', count: 1, game: 'Sun 3:25 PM · LAC @ KC', odds: '-170', ladder: ['-170', '+330', '+1500'], result: '2 rush TDs (19-128 rush, 2-11 rec)', status: 'hit' },
          { text: 'James Cook anytime TD', player: 'James Cook III', type: 'td', count: 1, game: 'Sun 3:25 PM · BUF @ LV', odds: '-170', ladder: ['-170', '+320', '+1400'], result: '1 rush TD (22-95 rush, 3-58 rec)', status: 'hit' }
        ]
      }
    ],
    8: [
      {
        owner: 'The Booth', init: 'TB', title: 'Lambeau Script',
        // Built by Claude at Matt's ask (Thu Oct 29, before TNF): the likeliest Packers-win script in one
        // same-game parlay, low-cut markets only. Asked for spicy (+900 to +1900); DraftKings' same-game price
        // for these four is +525, 375 short of the floor (Matt:
        // the closest he could get in the app). Not marked placed.
        // Ticket odds: DraftKings same-game parlay bet slip (Matt's screenshot), Thu Oct 29, 6:40 PM CT.
        // Leg prices and vs: DraftKings via The Odds API, Thu Oct 29, 6:33 PM CT (the slip showed Watson at -114).
        odds: '+525',
        legs: [
          { text: 'Packers moneyline vs Panthers', type: 'ml', team: 'GB', teams: ['GB', 'Car'], game: 'Thu 7:15 PM · CAR @ GB', odds: '-185', vs: '+154', result: 'Final W 27–19', status: 'hit' },
          { text: 'Jordan Love over 264.5 passing yards', player: 'Jordan Love', type: 'over', stat: 'Pass Yds', line: 264.5, game: 'Thu 7:15 PM · CAR @ GB', odds: '-111', vs: '-113', result: '288 pass yds', status: 'hit' },
          { text: 'Josh Jacobs over 61.5 rushing yards', player: 'Josh Jacobs', type: 'over', stat: 'Rush Yds', line: 61.5, game: 'Thu 7:15 PM · CAR @ GB', odds: '-111', vs: '-113', result: '21-39 rush yds, 1 TD', status: 'miss' },
          { text: 'Christian Watson over 71.5 receiving yards', player: 'Christian Watson', type: 'over', stat: 'Rec Yds', line: 71.5, game: 'Thu 7:15 PM · CAR @ GB', odds: '-113', vs: '-111', result: '8-113 rec yds', status: 'hit' }
        ]
      },
      {
        owner: 'The Booth', init: 'TB', title: 'Upset Script',
        // Built by Claude at Matt's ask (Thu Oct 29, before TNF): Lambeau Script's mirror, a Panthers road win
        // with a balanced offense, low-cut markets only. Asked for spicy (+900 to +1900); DraftKings' same-game
        // price for these four is +750, 150 short of the floor. Not marked placed.
        // Ticket odds: DraftKings same-game parlay bet slip (Matt's screenshot), Thu Oct 29, 6:44 PM CT.
        // Leg prices and vs: DraftKings via The Odds API, Thu Oct 29, 6:33 PM CT.
        odds: '+750',
        legs: [
          { text: 'Panthers moneyline at Packers', type: 'ml', team: 'Car', teams: ['Car', 'GB'], game: 'Thu 7:15 PM · CAR @ GB', odds: '+154', vs: '-185', result: 'Final L 19–27', status: 'miss' },
          { text: 'Bryce Young over 254.5 passing yards', player: 'Bryce Young', type: 'over', stat: 'Pass Yds', line: 254.5, game: 'Thu 7:15 PM · CAR @ GB', odds: '-111', vs: '-113', result: '209 pass yds', status: 'miss' },
          { text: 'Tetairoa McMillan over 72.5 receiving yards', player: 'Tetairoa McMillan', type: 'over', stat: 'Rec Yds', line: 72.5, game: 'Thu 7:15 PM · CAR @ GB', odds: '-110', vs: '-114', result: '6-58 rec yds', status: 'miss' },
          { text: 'Chuba Hubbard over 67.5 rushing yards', player: 'Chuba Hubbard', type: 'over', stat: 'Rush Yds', line: 67.5, game: 'Thu 7:15 PM · CAR @ GB', odds: '-113', vs: '-111', result: '22-81 rush yds, 1 TD', status: 'hit' }
        ]
      },
      {
        owner: 'The Booth', init: 'TB', title: 'Noon Window',
        // Built by Claude at Matt's ask (Sun Nov 1, before the noon games): one leg per noon game, the likeliest
        // scorers in the two 54.5-point games and Detroit, plus Pittsburgh at home. Not marked placed.
        // Odds and ladders: DraftKings via The Odds API, Sun Nov 1, 9:21 AM CT (Steelers vs is the Browns moneyline).
        legs: [
          { text: 'Javonte Williams anytime TD', player: 'Javonte Williams', type: 'td', count: 1, game: 'Sun 12:00 PM · ARI @ DAL', odds: '-240', ladder: ['-240', '+225', '+900'], result: 'No TD (24-56 rush, 1-1 rec)', status: 'miss' },
          { text: 'Jahmyr Gibbs anytime TD', player: 'Jahmyr Gibbs', type: 'td', count: 1, game: 'Sun 12:00 PM · MIN @ DET', odds: '-245', ladder: ['-245', '+225', '+900'], result: '1 rush TD (23-153 rush, 2-15 rec)', status: 'hit' },
          { text: 'James Cook anytime TD', player: 'James Cook III', type: 'td', count: 1, game: 'Sun 12:00 PM · BAL @ BUF', odds: '-150', ladder: ['-150', '+380', '+1700'], result: '1 rush TD (21-80 rush, 2-21 rec)', status: 'hit' },
          { text: 'Steelers moneyline vs Browns', type: 'ml', team: 'Pit', teams: ['Cle', 'Pit'], game: 'Sun 12:00 PM · CLE @ PIT', odds: '-185', vs: '+154', result: 'Final W 27–6', status: 'hit' }
        ]
      },
      {
        owner: 'The Booth', init: 'TB', title: 'Late Window',
        // Built by Claude at Matt's ask (Sun Nov 1, before the noon games): one anytime TD in each of the three
        // afternoon games, each on the favorite's main scorer. Not marked placed.
        // Odds and ladders: DraftKings via The Odds API, Sun Nov 1, 9:21 to 9:22 AM CT.
        legs: [
          { text: 'Puka Nacua anytime TD', player: 'Puka Nacua', type: 'td', count: 1, game: 'Sun 3:05 PM · LAC @ LAR', odds: '-120', ladder: ['-120', '+475', '+2200'], result: '1 rec TD (11-80 rec)', status: 'hit' },
          { text: 'Kenneth Walker III anytime TD', player: 'Kenneth Walker III', type: 'td', count: 1, game: 'Sun 3:25 PM · KC @ DEN', odds: '-160', ladder: ['-160', '+340', '+1400'], result: 'No TD (21-69 rush, 4-15 rec)', status: 'miss' },
          { text: 'Rhamondre Stevenson anytime TD', player: 'Rhamondre Stevenson', type: 'td', count: 1, game: 'Sun 3:25 PM · NE @ MIA', odds: '-125', ladder: ['-125', '+475', '+2200'], result: 'No TD (19-82 rush, 3-8 rec)', status: 'miss' }
        ]
      }
    ]
  },

  // Power rankings one-liners, by the last final week the rankings cover: { Manager: text }.
  // Written with the Booth skill; a team without a line just shows its numbers.
  powerNotes: {
    4: {
      Tristan: 'First in the standings, first here, and 29–7 against the whole league. The season Tristan declared over is going fine.',
      Andy: 'Up one to 2nd and 3–1, while being outscored 444.66–439.66 on the season. Andy would like you to stop checking.',
      Colin: 'Up three after the second-best score of Week 4. Twenty-three adds, and the 2:23 AM one scored 25.50.',
      Jerger: 'Up three on two straight wins, the second one by 1.44. Yahoo’s #1 fan is getting the hang of the app.',
      Kurt: '5th by the numbers, 8th in the standings, and the unluckiest team in the league. Average Sports Enthusiast, below-average luck.',
      Pablo: 'Up four, the biggest jump of the week, after beating all nine teams in Week 4 with 133.78. Pablo was projected 9th.',
      Tony: 'Down five, tied with Matt for the biggest drop, after the league’s lowest score (90.82). 2nd in the standings, 7th here. Fraud watch is open.',
      DLin: 'Holding at 8th after beating Matt by 22.60. The Toilet Bowl King’s title defense is a respectable 2–2.',
      Matt: 'Down five after scoring 92.08. There is no 2nd best, but there is a 9th.',
      'Mr. G': 'Last, but opponents have averaged 131.00 against Mr. G. The schedule owes Mr. G an apology.'
    },
    5: {
      Andy: 'Up one to first after the week’s top score, 148.44. Andy now outscores opponents 588.10–557.70 on the season, so Andy would like you to start checking.',
      Tristan: 'Two straight losses, and still the most points in the league (609.26) and the best all-play record, 33–12. Tristan’s toughest opponent is the schedule.',
      Colin: 'Holding at 3rd with the league’s best two-week form, 14–4 against the field. Kamara and Deebo have both been dropped since Sunday. The churn continues.',
      Tony: 'Up three, tied for the biggest jump, and first in the standings. Still 4th here, with the fewest points against in the league (446.12). The luck stat would like a word.',
      Jerger: 'Three straight wins and down one anyway, because the all-play record is 21–24. Two of those wins came by a combined 4.00.',
      Matt: 'Up three, tied for the biggest jump, after scoring 136.68. There is no 2nd best, but 6th is a playoff spot.',
      Pablo: 'Down one despite going 12–6 against the field over the last two weeks. Pablo’s luck is exactly 0.00, so the 2–3 is fully earned.',
      Kurt: 'Down three while going 23–22 against the whole league. Kurt is 1–4 anyway. The numbers and the standings disagree, and the standings are winning.',
      DLin: 'Down one after the week’s low score, 92.62. 14–31 against the field and still 2–3. The Toilet Bowl King is overachieving.',
      'Mr. G': 'Still last, and opponents have now put 636.32 on Mr. G, 56.32 more than anyone else has allowed. Mr. G is the league’s favorite opponent.'
    },
    6: {
      Andy: 'Still first, with the week’s top score (119.72) and the best all-play record in the league, 38–16. Gibbs was on bye. Nobody noticed.',
      Tony: 'Up two to 2nd and first in the standings at 5–1. Still the fewest points against (518.24) and the best luck, +1.44. The schedule sends its regards.',
      Tristan: 'Down one after 86.92, 7th of the week, and a 20.42 win anyway. Tristan’s luck is now exactly 0.00, and the bench scored just 5.40.',
      Jerger: 'Up one on four straight wins, the latest over Matt and the projections by 13.40, with the week’s second-best score, 119.54. The streak finally brought receipts.',
      Matt: 'Up one despite the loss, and tied with Kurt for the worst luck in the league at −1.22. There is no 2nd best, and 7th is where that gets you.',
      Kurt: 'Up two after a 51.18 win over Colin, and into the last playoff spot at 2–4. Still the league’s best lineup efficiency, 95.2%. The schedule finally blinked.',
      Colin: 'Down four, the week’s biggest drop, after 61.58, the season’s lowest score. 0–9 against the field this week, and 31 adds and counting.',
      Pablo: 'Down one after losing to Tristan by 20.42 with Pitts’ 20.50 on the bench. 19–35 against the field and the league’s worst lineup efficiency, 80.9%.',
      'Mr. G': 'Up one without winning, which says more about DLin. Five straight losses, and 756.04 points allowed, 86.64 more than anyone.',
      DLin: 'Down one to last after 72.12 and a 45.28 loss to Tony. 16–38 against the field. The Toilet Bowl King has found the throne.'
    },
    // Week 7: written by Claude at Matt's request (Mon Oct 26), graded by three reviewers and revised.
    7: {
      Tony: 'Up one to first after 122.70 beat all nine teams, and 16–2 against the field over two weeks. 11 Shots In, and this week every one went in.',
      Andy: 'Down one despite a fifth straight win, because 98.58 beat only three teams. Winning ugly counts; it just doesn’t count here.',
      Jerger: 'Five straight wins, up one, and 15–3 against the field over two weeks. The experts went on strike; the team did not.',
      Matt: 'Up one to 4th with a losing record, 3–4. The rankings believe in Matt more than the standings do.',
      Kurt: 'Kurt lost to the week’s top score, fell to 2–5 with the league’s worst luck (−1.67), and still moved up to 5th. Kurt sets the lineup right; the schedule sets the result.',
      Tristan: 'Down three, the week’s biggest drop, after 91.30 beat nobody. 3–15 against the field over two weeks. Squirtle Squad has stopped evolving.',
      Pablo: 'Pablo rode Pollard’s 35.00, the top score on any roster, to 110.52 and up one spot. 7th here, 7th in the standings: for once the numbers and the record agree.',
      DLin: 'Up two off the bottom after the week’s closest loss, 2.30. DLin’s 108.22 beat six teams, just not the one on the schedule.',
      Colin: 'Down two after 94.08 beat one team; 1–17 against the field over two weeks, the league’s worst. Rebuilt 34 times, and no 100 since Week 5.',
      'Mr. G': 'Last again after a sixth straight loss, this one by 6.12 with Maye’s 28.44, the week’s second-best QB score. None of this is Maye’s fault.'
    },
    8: {
      Tony: 'Still first at 7–1, with the league’s best luck (+1.56) and fewest points against (734.62). Also 17–1 against the field over two weeks. Fraud watch is closed.',
      Jerger: 'Up one to 2nd on the week the streak died by 33.70. Hard to lose your way up the rankings, but the reigning champ found a way.',
      Pablo: 'Up four to 3rd, the week’s biggest jump, with five adds all season, the league’s fewest. Colin made 38 and sits three spots back. The waiver wire was barely consulted.',
      Matt: 'Still 4th after 121.38 beat seven teams and lost to one of the two it couldn’t. 41–31 against the field, 3–5 where it counts. The rankings are running out of defenses.',
      Andy: 'Down three after 71.20 beat nobody, with 55.60 left on the bench. Still 2nd in the standings. Winning ugly counted; losing ugly counts everywhere.',
      Colin: 'Up three after 153.68 beat all nine, 0.84 off the season high. The season low, 61.58, is also Colin’s, from Week 6. Nobody knows which team shows up, Colin included.',
      Tristan: 'Down one and 2–16 against the field over two weeks, the league’s worst. Lamar’s 0.00 only explains one of them. The season has been declared over for less.',
      DLin: 'Holding 8th after a 34.34 win ended three straight losses. The fewest points in the league, 776.08, and still a win up on Kurt, who has 80.70 more. Points are optional.',
      Kurt: 'Down four, the week’s biggest drop, after 89.00, Kurt’s lowest of the year, beat one team. Still the league’s worst luck at −1.78, but this week the schedule has an alibi.',
      'Mr. G': 'Still last, but the six-game skid is over, and Tristan’s 90.90 was the fewest Mr. G has allowed all year. Opponents finally ran out of good weeks.'
    },
    9: {
      Tony: 'Still 1st on the week’s top score, 127.86. Tony averages 124.87 a week, 13.07 more than anyone. That’s not a race.',
      Colin: 'Up four to 2nd, the week’s biggest jump, after outscoring 17 of 18 opponents over two weeks. Forty-one adds, and the same team finally showed up twice.',
      Matt: 'Up one to 3rd at 3–6, four spots above the standings, after drawing the week’s top score two weeks running. The rankings grade on a curve.',
      Jerger: 'Down two to 4th on back-to-back losses after five straight wins. Same record as Colin, same xW, two spots lower. The belt doesn’t break ties.',
      Pablo: 'Down two to 5th in the middle of a three-game win streak. Pablo is 5–4; the scores say 4–5. Pablo keeps winning; the math keeps asking how.',
      Andy: 'Down one to 6th while 2nd in the standings. Three of the six wins came by under 8.00. Close counts in the standings; it doesn’t count here.',
      Tristan: 'Holding 7th after winning with 81.88, the fourth straight week under 92. Then two trades in one day. The rebuild started on a Tuesday.',
      Kurt: 'Up one to 8th. Kurt’s three wins came by 60.82, 51.18 and 14.00, and the one close game was a 1.44 loss. Right points, wrong weeks.',
      'Mr. G': 'Up one to 9th, out of last for the first time since Week 6. Three losses came by 2.56, 6.12 and 6.48. Mr. G is about 15 points from 5–4.',
      DLin: 'Down two to last after 79.40 beat nobody. The fewest points in the league, 855.48. The King is home.'
    },
    10: {
      Tony: 'Still 1st after the week’s lowest score, 101.64. A 58–32 all-play record, three wins clear of anyone. The worst week of the year cost Tony nothing here.',
      Matt: 'Up one to 2nd, five spots above the standings, after a third straight week with the league’s third-best score. The record says 4–6; the scoring keeps disagreeing.',
      Andy: 'Up three to 3rd, the week’s biggest climb, on 153.38, second-best of the week, with Gibbs at 40.70. When it’s gibbing time, it’s really gibbing time.',
      Colin: 'Down two to 4th on a third straight win: 112.36 was 8th of the week. Winning ugly still counts as winning, just not here.',
      Jerger: 'Down one to 5th after a third straight loss, this one with the week’s 4th-best score, 134.62. A 50–40 all-play record and a 5–5 record. Bad timing, not a bad team.',
      Tristan: 'Up one to 6th on a second straight win. 134.12 was Tristan’s best score since Week 1, with Mahomes at 35.42.',
      Kurt: 'Up one to 7th. The league’s best lineup efficiency, 94.5%, and Week 10 was another clean one: 0.00 left on the bench in a 5.16 loss.',
      DLin: 'Up two to 8th and off the bottom on the season high, 155.42, with Pickens at 38.00. One week can only do so much, and this one did plenty.',
      Pablo: 'Down four to 9th, the week’s biggest drop, after 106.00, 9th of the week. Still 6th in the standings, holding the last playoff spot.',
      'Mr. G': 'Down one to 10th, but Mr. G’s score has gone up four weeks in a row, to 126.52, the second-best Mr. G week of the season. It ran into the season high.'
    },
    11: {
      Andy: 'Andy’s first time on top since Week 6 came on back-to-back second-best scores of the week. This is the same team that scored 71.20 in Week 8. It’s gibbing time, for now.',
      Jerger: 'The week’s biggest climb ties Jerger’s best spot of the season. The last time Jerger got here, after Week 8, two straight losses followed. Jerger would prefer a different sequel.',
      Tony: 'Tony’s four weeks on top ended, though nobody has a better all-play mark (64–35). Recent form still remembers Week 10’s 101.64, the lowest score that week.',
      Tristan: 'Tristan’s best spot since Week 6 is built on two straight top-five scores of the week, 134.12 and 113.66. The rankings count the score, not the result.',
      Matt: 'Matt’s all-play record, 59–40, is tied for second in the league with Andy’s and Jerger’s. Andy is 8–3 with it; Matt is 4–7.',
      Kurt: 'Kurt has the league’s best lineup setting, 94.2% of possible points on the season. When Kurt’s players score, they’re almost always in the lineup.',
      DLin: 'DLin moved up a spot in a loss, because Colin fell five places past. Toilet Bowl King, climbing by standing still.',
      Pablo: 'Pablo holds 6th in the standings with the league’s worst lineup setting, 83.4% of possible points. The playoff spot is real; the lineups are a work in progress.',
      Colin: 'Colin is still 5th in the standings, four spots higher than here, the widest gap in the league. The standings are patient; the rankings aren’t.',
      'Mr. G': 'Javonte Williams scored 22.60 for Mr. G in the first week after the trade from Andy. Opponents are scoring 121.74 a week against Mr. G, and no trade fixes that.'
    },
    12: {
      Jerger: 'Jerger takes the top spot on a third straight personal best, 155.14 after 148.80. The ceiling keeps moving, and so did Jerger.',
      Andy: 'Andy won a third straight and still slid a spot, because Jerger outscored Andy by 33.52. It’s gibbing time, just with company at the top.',
      Tony: 'Tony is 10–2 with a first-round bye locked up, and still 3rd here. First in the standings, third in the math, and Tony will happily take the bye.',
      Tristan: 'Tristan scored 147.06, a season best and the week’s third-highest, and clinched a playoff spot. Squirtle Squad is in, with two weeks to spare.',
      Matt: 'Matt’s 65–43 all-play record is third-best in the league, and Matt is 4–8. The most dangerous sleeper needs two wins and a lot of help to wake up.',
      'Mr. G': 'Mr. G jumped four spots, the week’s biggest climb, on 177.82, the highest score of the season. Definitely not a Boomer, definitely a boom.',
      Kurt: 'Kurt still has the league’s best lineup setting, 92.2% of possible points on the season. This week was about who scored, not who started.',
      Pablo: 'Pablo is 6–6 and holding the last playoff spot with two weeks to go. 8th here, 6th where it counts.',
      Colin: 'Colin is 5th in the standings and 9th here, after Chase scored 2.00 on a 19.41 projection. The projection owes Colin one.',
      DLin: 'DLin slid three spots on a week Jonathan Taylor scored 31.40, which says more about Jerger’s 155.14 than DLin’s lineup. Toilet Bowl King drew the week’s toughest opponent.'
    },
    13: {
      Tony: 'Tony is back on top after two weeks away, on the week’s top score, 138.18. 11–2 with the league’s best all-play mark, 77–40. The math finally agrees with the standings.',
      Matt: 'Matt jumped three spots, the week’s biggest climb, to 2nd. 73–44 in all-play and 5–8 for real, the league’s worst luck. The sleeper is up; the record is still in bed.',
      Jerger: 'Jerger slid two spots on a season-low 81.52, one week after a season-high 155.14. A playoff spot is already locked, which takes some of the sting out.',
      Tristan: 'Tristan holds 4th, the same spot as last week, with a playoff spot locked since Week 12. Odunze’s 27.40 led the lineup.',
      Andy: 'Andy fell three spots, the week’s biggest drop, after 71.88 beat nobody. The bye was already locked, so this one only cost a ranking.',
      'Mr. G': 'Mr. G holds 6th on a second straight win. Opponents still score the most against Mr. G, 116.32 a week; the last two didn’t get the memo.',
      Kurt: 'Kurt holds 7th after the week’s third-best score, 106.62. Purdy, a 13th-round pick, scored 29.32 of it.',
      Colin: 'Colin climbed a spot and clinched a playoff spot with 103.94, fourth-best of the week. 5th in the standings, 8th here, and the standings are the ones that count.',
      Pablo: 'Pablo slid a spot to 9th after 84.62. Still holding the last playoff spot, and a Week 14 win clinches it.',
      DLin: 'DLin holds 10th, and the playoff race is over for DLin. The Toilet Bowl King’s title defense, though, is very much alive.'
    },
    14: {
      Tony: 'Tony finishes the regular season on top at 12–2, with the league’s most points, 1734.60, and its kindest schedule. The points say Tony would have been fine without the schedule.',
      Matt: 'Matt holds 2nd here on a 79–47 all-play record, second-best in the league, and went 6–8 with it. The league’s worst luck, 2.78 wins below expected, did the rest. There is no 2nd best, except here.',
      Jerger: 'Jerger finishes 7–7 with the league’s second-most points, 1648.62, and the second-most scored against, 1622.28. The champ is in the playoffs, and the playoffs don’t check the record.',
      Tristan: 'Tristan holds 4th and heads into the playoffs at 7–7, with 48 adds this season, second only to Colin. Squirtle Squad kept evolving all the way to December.',
      'Mr. G': 'Mr. G climbed a spot to 5th with the league’s most points against, 1647.28, and finishes 5–9 ahead of three playoff teams here. Opponents saved their best for Mr. G all season; the last three weeks, Mr. G returned the favor.',
      Andy: 'Andy slid a spot on a second straight loss, with Gibbs, Swift and Washington all Out. The first-round bye couldn’t come at a better time. Gibbing time resumes in Week 16, with Gibbs, ideally.',
      Kurt: 'Kurt holds 7th after Jameson Williams scored 28.50, more than double the projection. Kurt finishes with the league’s best lineup setting, 91.4% of possible points; the lineups were never the problem.',
      Pablo: 'Pablo climbed a spot on Pollard’s 22.30 and made the playoffs with the league’s lowest lineup setting, 84.4% of possible points. The best lineup Pablo never started is still out there.',
      Colin: 'Colin slid a spot and heads into the playoffs with 54 adds, 6 more than anyone. Colin rebuilt the roster all season; the playoffs are where the rebuild finally gets graded.',
      DLin: 'DLin holds 10th but closes the regular season with 107.04, DLin’s best score since the 155.42 season high in Week 10. The regular season ends on a win, which is how DLin would like it remembered.'
    }
  },

  // One-liner on each team page, by the week the set was written after. A set shows only while its
  // week is the latest final one (api/_shared.js roastOf), so old records never sit beside new ones.
  roasts: {
    6: {
      Tony: 'First at 5–1 with the fewest points against (518.24) and the league’s best luck, +1.44. 11 Shots In, and opponents keep missing.',
      Tristan: '4–2, the league’s second-best lineup efficiency (93.0%), and luck at exactly 0.00. The season Tristan declared over is right on schedule.',
      Andy: '5–1, first in the power rankings, and the week’s top score with Gibbs on bye. It’s gibbing time, even when Gibbs isn’t.',
      Matt: '7th at 2–4, with 121.28 points left on the bench and luck tied for worst at −1.22. There is no 2nd best, just 7th.',
      Kurt: '2–4 with the league’s best lineup efficiency (95.2%) and luck tied for worst at −1.22. Average Sports Enthusiast, above-average lineups.',
      Jerger: 'Four straight wins and 4–2, with a 29–25 record against the field. #1 Y! Fan, and Yahoo’s projections had Jerger losing Week 6.',
      'Mr. G': '1–5 with 756.04 points allowed, 86.64 more than anyone. Definitely not a Boomer, definitely everyone’s favorite opponent.',
      Colin: '31 adds, the most in the league by 9, and the season’s lowest score in Week 6, 61.58. C Lambs Biggest Hater, and Week 6 hated back.',
      DLin: 'Last in the power rankings, 16–38 against the field, and 2–4 anyway. The Toilet Bowl King is defending the title on schedule.',
      Pablo: '8th at 2–4, 19–35 against the field and the league’s worst lineup efficiency, 80.9%. He was #1, for one week: Week 4’s top score, 133.78.'
    },
    9: {
      Tony: '8–1 without once facing one of the week’s two best scores. The toughest draw was Week 9’s third-best. 11 Shots In, and the schedule keeps buying.',
      Tristan: '5–4 with 34 adds and 91% of the waiver budget spent. Squirtle Squad has evolved 34 times and is still a Squirtle.',
      Andy: '6–3 with the league’s worst lineup efficiency, 82.3%, and 209.80 points left on the table. It’s gibbing time; it’s rarely the right lineup.',
      Matt: '7th at 3–6 with the second-most points in the league and the worst luck, −2.33. There is no 2nd best, except in points for.',
      Kurt: '3–6, and all six losses came against one of the week’s five best scores, two of them the best. Average Sports Enthusiast, scheduled like a contender.',
      Jerger: '5–4 and the reigning champ, with the experts at 6–9 on the season. #1 Y! Fan. The belt is real; the expertise is under review.',
      'Mr. G': '2–7 after drawing the week’s top score four times in nine weeks. Nobody else has seen it more than twice. Definitely not a Boomer. Possibly cursed.',
      Colin: '5–4 with five weeks over 120, second only to Tony, and two weeks dead last. C Lambs Biggest Hater has no middle setting.',
      DLin: '3–6 without a 120-point week all season, the only team that can say so, and the full waiver budget still unspent. Toilet Bowl King is saving up for something.',
      Pablo: '6th at 5–4 despite three weeks under 90, thanks to a 3–1 record in games decided by under 10. He was #1. Sixth still gets in.'
    },
    10: {
      Tony: 'Both losses came in the two weeks Tony posted the league’s lowest score. Beating Tony takes Tony’s help.',
      Andy: '7–3 with five top-two weeks and five in the bottom four. Andy doesn’t do average; it’s gibbing time or it’s nap time.',
      Colin: '43 adds, the most in the league, and three straight wins. C Lambs Biggest Hater, finally getting a return on all that churn.',
      Tristan: 'Two straight wins, and Week 10’s 134.12 was the best Squirtle Squad score since Week 1. Back in the playoff spots at 6–4.',
      Jerger: '5–5 with the fourth-best all-play record, 50–40, and three straight losses anyway. The champ’s points are fine; the calendar isn’t.',
      Pablo: '6th at 5–5 with the 8th-best all-play record, 38–52. He was #1, and Pablo is still holding the last playoff spot.',
      Matt: '4–6 and 7th, with the league’s worst luck, −2.11, and 2nd in the power rankings. There is no 2nd best. The power rankings beg to differ.',
      DLin: '4–6 with the season’s highest score, 155.42, and the whole waiver budget still unspent. Toilet Bowl King, saving up and scoring big.',
      Kurt: 'Seven losses, all of them to one of the week’s five best scores. Average Sports Enthusiast keeps drawing the above-average ones.',
      'Mr. G': 'Drew the week’s top score five times in ten weeks; nobody else has drawn it more than twice. Definitely not a Boomer, definitely everyone’s favorite opponent.'
    },
    11: {
      Tony: 'Tony added Matthew Golden off waivers, and Golden has 134.40 points in nine starts since, the best pickup in the league. 11 Shots In, and the best one came off the waiver wire.',
      Andy: 'Gibbs has 258.70 points for Andy, the most by any player for one team, while Waddle has 17.00 on 53.70 projected, the league’s worst season-long bust. One of Andy’s stars is doing the work of two.',
      Jerger: 'Jerger lost Week 10 with 134.62, a score that beat six of the other nine teams, the unluckiest loss of the season. Andy picked that week for a season high; the champ picked the wrong week to be good.',
      Tristan: 'Tristan is 4th at 6–5 with three weeks left, and Week 1’s 144.36 is still Squirtle Squad’s best score. The season high is aging; the record is holding.',
      Matt: 'CMC’s 44.30 for Matt in Week 10 is the best start of the season; Jefferson is 30.47 under projection for the year, the second-biggest season bust. Matt’s roster has the season’s best day and one of its worst seasons.',
      Kurt: 'Zay Flowers scored 0.00 on a 15.49 projection for Kurt in Week 8, the worst single-week bust of the season. Average Sports Enthusiast; that week, Flowers wasn’t even average.',
      DLin: '4–7 on exactly 4.00 expected wins, the only team in the league with zero luck either way. Toilet Bowl King, no excuses and no gifts.',
      Pablo: 'Opponents have scored 1,135.64 against Pablo, the second-fewest in the league. He was #1, and the schedule still treats Pablo like a #1.',
      Colin: 'Joe Burrow has 219.44 points on 169.58 projected for Colin, the best season-long boom in the league. C Lambs Biggest Hater found a quarterback to love.',
      'Mr. G': 'Mr. G is 2–9 on 3.56 expected wins, the second-worst luck in the league. Definitely not a Boomer, and owed about a win and a half.'
    },
    12: {
      Tony: 'Josh Allen scored 5.54 in Week 12, and Tony still beat Pablo by 11.00. Opponents average 96.00 against Tony, the fewest in the league. When Allen takes a week off, the schedule covers.',
      Andy: 'Andy left 55.60 points on the bench in Week 8, the most by anyone in one week this season: 71.20 scored, 126.80 possible. Andy’s season low came with the answer key sitting on the bench.',
      Jerger: 'Jerger is 2nd in all-play at 67–41, 2nd in scoring at 119.33 a week and 3rd in the standings. The team name says #1 Y! Fan; the stat sheet keeps saying runner-up.',
      Tristan: 'Tristan has made 45 adds, second only to Colin, and sets lineups at 91.7% of possible points, second only to Kurt. Squirtle Squad churns the roster like Colin and sets it like Kurt.',
      Matt: 'Chuba has beaten the projection by 59.77 points for Matt this season, the second-most in the league, and 27.33 of that came in Week 12 alone. The projection keeps lowballing Chuba, and Matt keeps cashing it.',
      Kurt: 'Kurt averages 107.91 a week and usually lands within 14.59 of it, the steadiest team in the league. Average Sports Enthusiast is a team name that doubles as a scouting report.',
      DLin: 'DLin scored 155.42 in Week 10, the second-best score of the season, and has a 39–69 all-play record anyway. The ceiling is real; it just doesn’t visit often.',
      Pablo: 'Pablo has scored 1,228.72 of a possible 1,473.32, the worst lineup setting in the league. The 244.60 left out is more than two weeks of Pablo’s 102.39 average. Somewhere on that bench is a better record.',
      Colin: 'Colin has made 49 adds through Week 12, 4 more than anyone in the league and more than four a week. The waiver wire has Colin’s number saved.',
      'Mr. G': 'Stevenson scored 40.00 on a 12.45 projection for Mr. G in Week 12, the biggest boom of the season. Chase Brown is 40.42 under projection for the year, the biggest season bust. Mr. G’s backfield covers both ends of the chart.'
    },
    13: {
      Tony: 'Allen and JSN have scored 523.06 for Tony, the most by any team’s top two players. That’s how a team gets to 11–2.',
      Andy: 'Andy’s quarterbacks have scored 203.30, the fewest in the league, and Andy has a first-round bye anyway. Gibbs has 325.40, more than any other team’s top scorer. The quarterback is optional.',
      Jerger: 'Colin’s team is called C Lambs Biggest Hater. CeeDee has started all 13 weeks for Jerger and leads the team with 243.50; the hate hasn’t reached Jerger.',
      Tristan: 'Bijan leads Tristan’s team with 217.70, and kicker Evan McPherson is second at 108.00. Tristan’s defenses lead the league with 139.00. The kicker and the defense are carrying more than their share.',
      Colin: 'Colin owns the season’s two lowest scores, 56.10 and 61.58, and clinched a playoff spot with a week to spare. The playoffs don’t ask about Weeks 6 or 11.',
      Matt: 'Matt’s bench has scored 703.24 this season, 131.42 more than any other bench in the league. If benches made the playoffs, Matt’s would have clinched.',
      Kurt: 'Purdy has averaged 23.97 a start for Kurt, more than Josh Allen’s 22.66 for Tony. Start for start, Kurt has the better quarterback.',
      'Mr. G': 'Mr. G averages 107.85 a week, more than Colin and Pablo, who sit 5th and 6th. Mr. G sits 9th, 1.11 wins short of what those scores should have earned.',
      DLin: 'DLin’s defenses have scored 56.00 all season, the fewest in the league. Jonathan Taylor has outscored them more than three to one by himself.',
      Pablo: 'Pablo’s leading scorer, Pollard with 163.30, ranks last among the ten teams’ top scorers. Pablo is still holding 6th, by committee.'
    }
  }
};
