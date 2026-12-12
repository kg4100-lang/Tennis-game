// Career mode: create a player and play through a real-world style ATP
// season: Grand Slams, Masters 1000s, ATP 500s and 250s, Challengers, the
// ATP Finals for the top 8 and the Olympics every four years.
// Opponents are fictional players. Progress is saved in this browser.
window.CourtsideCareer = (() => {
  'use strict';

  const Looks = window.CourtsideLooks;
  const Game = window.Courtside;
  const KEY = 'courtside-career-v1';
  const FIRST_YEAR = 2027;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const panel = () => $('#career-panel');

  // ---------- Fictional rivals ----------
  const FIRST = ['Alex', 'Mateo', 'Luca', 'Noah', 'Kai', 'Ilya', 'Tomas', 'Andre', 'Felix', 'Hugo', 'Jonas', 'Emil', 'Sami',
    'Diego', 'Marco', 'Leon', 'Oskar', 'Theo', 'Arjun', 'Kenji', 'Yusuf', 'Nikolai', 'Pablo', 'Ravi', 'Sven', 'Bruno',
    'Callum', 'Dario', 'Elias', 'Farid', 'Gabriel', 'Henrik', 'Ivan', 'Jasper', 'Kofi', 'Lars', 'Milan', 'Nico', 'Omar',
    'Pedro', 'Quentin', 'Rowan', 'Stefan', 'Tariq', 'Ugo', 'Viktor', 'Wes', 'Xavier', 'Yann', 'Zane'];
  const LAST = ['Moreau', 'Lindqvist', 'Okafor', 'Petrov', 'Castellano', 'Ferreira', 'Kowalski', 'Haddad', 'Tanaka', 'Brandt',
    'Delacroix', 'Sorensen', 'Marchetti', 'Varga', 'Ibrahim', 'Duarte', 'Kovac', 'Laurent', 'Mendes', 'Nakamura',
    'Oliveira', 'Rossi', 'Schneider', 'Takahashi', 'Valdez', 'Weber', 'Yilmaz', 'Zielinski', 'Almeida', 'Bakker', 'Costa',
    'Dumont', 'Eriksen', 'Fischer', 'Gallo', 'Horvat', 'Iversen', 'Jansen', 'Kimura', 'Lopez', 'Moretti', 'Nilsson',
    'Ortega', 'Pavlov', 'Quiroga', 'Reyes', 'Silva', 'Toth', 'Ueda', 'Vidal', 'Wolff', 'Achterberg', 'Brennan', 'Cruz'];

  // ---------- Event categories (real ATP points; prize money roughly real) ----------
  // pts / cash are indexed by matches won in the event (last entry = champion).
  const TIERS = {
    challenger: { label: 'Challenger 125', rounds: 4, pts: [8, 16, 35, 64, 125], cash: [2000, 4000, 7500, 13000, 23000], field: [90, 420], minRank: Infinity },
    atp250: { label: 'ATP 250', rounds: 5, pts: [0, 25, 50, 100, 165, 250], cash: [6000, 12000, 22000, 42000, 85000, 160000], field: [20, 140], minRank: 150 },
    atp500: { label: 'ATP 500', rounds: 5, pts: [0, 50, 100, 200, 330, 500], cash: [12000, 25000, 50000, 100000, 200000, 420000], field: [6, 75], minRank: 75 },
    m1000: { label: 'Masters 1000', rounds: 6, pts: [10, 50, 100, 200, 400, 650, 1000], cash: [25000, 45000, 80000, 150000, 280000, 520000, 1000000], field: [1, 96], minRank: 70 },
    gs: { label: 'Grand Slam', rounds: 7, pts: [10, 50, 100, 200, 400, 800, 1300, 2000], cash: [100000, 150000, 230000, 350000, 550000, 1000000, 1800000, 3500000], field: [1, 128], minRank: 120, slam: true },
    finals: { label: 'ATP Finals', kind: 'finals', minRank: 8, field: [1, 8] },
    olympics: { label: 'Olympics', kind: 'olympics', rounds: 6, field: [1, 70], minRank: 70 },
  };
  // ATP Finals: 200 points per round-robin win, 400 for the semifinal, 500 for the final.
  const FINALS = { rrPts: 200, sfPts: 400, fPts: 500, entryCash: 330000, rrCash: 400000, sfCash: 1200000, fCash: 2500000 };

  // ---------- Sponsors ----------
  // Your status grows with your best ranking and your titles; each status level
  // unlocks bigger brands. Deals last two seasons and pay out every week.
  const SLOTS = [['racket', 'Racket'], ['apparel', 'Clothing'], ['shoes', 'Shoes'], ['watch', 'Watch'], ['drink', 'Drinks'], ['car', 'Car']];
  // min = status level needed, base = yearly fee at that level, col = brand colour
  const BRANDS = [
    { id: 'head', name: 'Head', slot: 'racket', min: 1, base: 40000, col: '#111827', racket: 'Head' },
    { id: 'yonex', name: 'Yonex', slot: 'racket', min: 1, base: 40000, col: '#1a8fd6', racket: 'Yonex' },
    { id: 'babolat', name: 'Babolat', slot: 'racket', min: 1, base: 45000, col: '#f6d31a', racket: 'Babolat' },
    { id: 'wilson', name: 'Wilson', slot: 'racket', min: 1, base: 45000, col: '#d6203a', racket: 'Wilson' },
    { id: 'lotto', name: 'Lotto', slot: 'apparel', min: 1, base: 60000, col: '#1d4ed8' },
    { id: 'fila', name: 'Fila', slot: 'apparel', min: 1, base: 80000, col: '#1e3a8a' },
    { id: 'lacoste', name: 'Lacoste', slot: 'apparel', min: 2, base: 300000, col: '#15803d' },
    { id: 'asics-a', name: 'Asics', slot: 'apparel', min: 2, base: 260000, col: '#1e40af' },
    { id: 'adidas-a', name: 'Adidas', slot: 'apparel', min: 3, base: 900000, col: '#111827' },
    { id: 'nike-a', name: 'Nike', slot: 'apparel', min: 4, base: 2600000, col: '#111827' },
    { id: 'uniqlo', name: 'Uniqlo', slot: 'apparel', min: 5, base: 6000000, col: '#dc2626' },
    { id: 'kswiss', name: 'K-Swiss', slot: 'shoes', min: 1, base: 40000, col: '#1e3a8a' },
    { id: 'asics-s', name: 'Asics', slot: 'shoes', min: 2, base: 150000, col: '#1e40af' },
    { id: 'nb', name: 'New Balance', slot: 'shoes', min: 2, base: 200000, col: '#b91c1c' },
    { id: 'adidas-s', name: 'Adidas', slot: 'shoes', min: 3, base: 500000, col: '#111827' },
    { id: 'on', name: 'On', slot: 'shoes', min: 4, base: 1300000, col: '#111827' },
    { id: 'nike-s', name: 'Nike', slot: 'shoes', min: 5, base: 2200000, col: '#f97316' },
    { id: 'tissot', name: 'Tissot', slot: 'watch', min: 2, base: 120000, col: '#64748b' },
    { id: 'longines', name: 'Longines', slot: 'watch', min: 3, base: 400000, col: '#1e3a8a' },
    { id: 'tag', name: 'TAG Heuer', slot: 'watch', min: 4, base: 1100000, col: '#b91c1c' },
    { id: 'rolex', name: 'Rolex', slot: 'watch', min: 5, base: 3500000, col: '#15803d' },
    { id: 'evian', name: 'Evian', slot: 'drink', min: 2, base: 100000, col: '#ec4899' },
    { id: 'lavazza', name: 'Lavazza', slot: 'drink', min: 3, base: 300000, col: '#1e3a8a' },
    { id: 'redbull', name: 'Red Bull', slot: 'drink', min: 4, base: 900000, col: '#dc2626' },
    { id: 'kia', name: 'Kia', slot: 'car', min: 2, base: 150000, col: '#111827' },
    { id: 'peugeot', name: 'Peugeot', slot: 'car', min: 3, base: 350000, col: '#1e3a8a' },
    { id: 'mercedes', name: 'Mercedes-Benz', slot: 'car', min: 4, base: 1100000, col: '#64748b' },
    { id: 'lexus', name: 'Lexus', slot: 'car', min: 5, base: 2200000, col: '#111827' },
  ];
  // next = how to reach the following level
  const LEVELS = [
    { name: 'Newcomer', next: 'Reach the top 300 or win any title.' },
    { name: 'Rising player', next: 'Reach the top 100, win an ATP 250 or win 3 titles.' },
    { name: 'Tour regular', next: 'Reach the top 30, win an ATP 500 or win 5 titles.' },
    { name: 'Contender', next: 'Reach the top 10, win a Masters 1000 or an Olympic medal.' },
    { name: 'Star', next: 'Win a Grand Slam, the ATP Finals or Olympic gold, or reach world #1.' },
    { name: 'Superstar', next: '' },
  ];
  const DEAL_SEASONS = 2;
  const brand = (id) => BRANDS.find((b) => b.id === id);

  function starLevel() {
    const pl = save.player, best = pl.bestRank;
    const has = (tier) => pl.titles.some((x) => x.tier === tier);
    const n = pl.titles.length, medals = pl.medals || [];
    if (has('gs') || has('finals') || best <= 1 || medals.some((m) => m.medal === 'gold')) return 5;
    if (best <= 10 || has('m1000') || medals.length) return 4;
    if (best <= 30 || has('atp500') || n >= 5) return 3;
    if (best <= 100 || has('atp250') || n >= 3) return 2;
    if (best <= 300 || n >= 1) return 1;
    return 0;
  }
  // A brand pays more the further above its entry level you are.
  const dealValue = (b, L) => Math.round((b.base * Math.pow(1.6, Math.max(0, L - b.min))) / 1000) * 1000;
  function sponsors() {
    if (!save.sponsors) save.sponsors = { deals: {}, earned: 0, notes: [] };
    return save.sponsors;
  }
  const yearlySponsorIncome = () => Object.values(sponsors().deals).reduce((a, d) => a + d.value, 0);

  function signDeal(id) {
    const b = brand(id), L = starLevel(), sp = sponsors();
    if (!b || L < b.min) return;
    sp.deals[b.slot] = { brand: b.id, value: dealValue(b, L), weeksLeft: DEAL_SEASONS * WEEKS };
    // a racket deal means playing that brand's frame
    if (b.racket) {
      const pl = save.player;
      if (Looks.racketModel(pl.look).brand !== b.racket) {
        const m = Looks.RACKET_MODELS.find((x) => x.brand === b.racket);
        pl.look.racketModel = m.id;
        pl.look.racket = m.frame;
      }
    }
    sp.notes = [`You signed with ${b.name}: ${money(sp.deals[b.slot].value)} a season for ${DEAL_SEASONS} seasons.`];
    persist();
    renderHub();
  }

  // Weekly payments; deals run out after two seasons.
  function payDeals() {
    const sp = sponsors(), pl = save.player;
    Object.entries(sp.deals).forEach(([slot, d]) => {
      const pay = Math.round(d.value / WEEKS);
      pl.money += pay;
      sp.earned += pay;
      d.weeksLeft -= 1;
      if (d.weeksLeft <= 0) {
        delete sp.deals[slot];
        sp.notes.push(`Your ${brand(d.brand).name} deal has ended. Sign a new one below.`);
      }
    });
  }

  // Your look with your clothing and shoe sponsors on it, for matches and portraits.
  function myLook() {
    const pl = save.player, d = sponsors().deals;
    const sponsor = {};
    if (d.apparel) { const b = brand(d.apparel.brand); sponsor.apparel = { name: b.name, col: b.col }; }
    if (d.shoes) { const b = brand(d.shoes.brand); sponsor.shoes = { name: b.name, col: b.col }; }
    if (d.drink) { const b = brand(d.drink.brand); sponsor.drinks = { name: b.name, col: b.col }; } // bottle at changeovers
    return { ...pl.look, sponsor };
  }
  // Good players on the tour are sponsored too.
  function oppSponsor(oppId, oppRank) {
    const L = oppRank <= 3 ? 5 : oppRank <= 10 ? 4 : oppRank <= 30 ? 3 : oppRank <= 100 ? 2 : oppRank <= 300 ? 1 : 0;
    if (!L) return {};
    const rng = Looks.seeded(oppId * 7 + 3);
    const pickB = (slot) => { const opts = BRANDS.filter((b) => b.slot === slot && b.min <= L); return opts[Math.floor(rng() * opts.length)]; };
    const a = pickB('apparel'), sh = pickB('shoes');
    return { apparel: a && { name: a.name, col: a.col }, shoes: sh && { name: sh.name, col: sh.col } };
  }

  // ---------- The season, week by week ----------
  // [name, category, surface, city]
  const CAL = [
    { m: 'January', ev: [['Brisbane International', 'atp250', 'hard', 'Brisbane'], ['Hong Kong Open', 'atp250', 'hard', 'Hong Kong']] },
    { m: 'January', ev: [['Adelaide International', 'atp250', 'hard', 'Adelaide'], ['Auckland Open', 'atp250', 'hard', 'Auckland']] },
    { m: 'January', ev: [['Australian Open', 'gs', 'hard', 'Melbourne']] },
    { m: 'February', ev: [['Open Sud de France', 'atp250', 'hard', 'Montpellier'], ['Córdoba Open', 'atp250', 'clay', 'Córdoba']] },
    { m: 'February', ev: [['Rotterdam Open', 'atp500', 'hard', 'Rotterdam'], ['Dallas Open', 'atp500', 'hard', 'Dallas'], ['Argentina Open', 'atp250', 'clay', 'Buenos Aires']] },
    { m: 'February', ev: [['Qatar Open', 'atp500', 'hard', 'Doha'], ['Rio Open', 'atp500', 'clay', 'Rio de Janeiro'], ['Delray Beach Open', 'atp250', 'hard', 'Delray Beach']] },
    { m: 'February', ev: [['Dubai Tennis Championships', 'atp500', 'hard', 'Dubai'], ['Mexican Open', 'atp500', 'hard', 'Acapulco'], ['Chile Open', 'atp250', 'clay', 'Santiago']] },
    { m: 'March', ev: [['Indian Wells Masters', 'm1000', 'hard', 'Indian Wells']] },
    { m: 'March', ev: [['Miami Open', 'm1000', 'hard', 'Miami']] },
    { m: 'April', ev: [["U.S. Men's Clay Court Championship", 'atp250', 'clay', 'Houston'], ['Grand Prix Hassan II', 'atp250', 'clay', 'Marrakech'], ['Țiriac Open', 'atp250', 'clay', 'Bucharest']] },
    { m: 'April', ev: [['Monte-Carlo Masters', 'm1000', 'clay', 'Monte Carlo']] },
    { m: 'April', ev: [['Barcelona Open', 'atp500', 'clay', 'Barcelona'], ['BMW Open', 'atp500', 'clay', 'Munich']] },
    { m: 'April', ev: [['Madrid Open', 'm1000', 'clay', 'Madrid']] },
    { m: 'May', ev: [['Italian Open', 'm1000', 'clay', 'Rome']] },
    { m: 'May', ev: [['Hamburg Open', 'atp500', 'clay', 'Hamburg'], ['Geneva Open', 'atp250', 'clay', 'Geneva']] },
    { m: 'May', ev: [['Roland Garros', 'gs', 'clay', 'Paris']] },
    { m: 'June', ev: [['Stuttgart Open', 'atp250', 'grass', 'Stuttgart'], ['Libéma Open', 'atp250', 'grass', "'s-Hertogenbosch"]] },
    { m: 'June', ev: [['Halle Open', 'atp500', 'grass', 'Halle'], ["Queen's Club Championships", 'atp500', 'grass', 'London']] },
    { m: 'June', ev: [['Mallorca Championships', 'atp250', 'grass', 'Mallorca'], ['Eastbourne International', 'atp250', 'grass', 'Eastbourne']] },
    { m: 'July', ev: [['Wimbledon', 'gs', 'grass', 'London']] },
    { m: 'July', ev: [['Swedish Open', 'atp250', 'clay', 'Båstad'], ['Swiss Open Gstaad', 'atp250', 'clay', 'Gstaad'], ['Hall of Fame Open', 'atp250', 'grass', 'Newport']] },
    { m: 'July', ev: [['Washington Open', 'atp500', 'hard', 'Washington'], ['Croatia Open', 'atp250', 'clay', 'Umag'], ['Austrian Open', 'atp250', 'clay', 'Kitzbühel']], olympics: true },
    { m: 'August', ev: [['Canadian Open', 'm1000', 'hard', 'canada']] },
    { m: 'August', ev: [['Cincinnati Open', 'm1000', 'hard', 'Cincinnati']] },
    { m: 'August', ev: [['Winston-Salem Open', 'atp250', 'hard', 'Winston-Salem']] },
    { m: 'September', ev: [['US Open', 'gs', 'hard', 'New York']] },
    { m: 'September', ev: [['Chengdu Open', 'atp250', 'hard', 'Chengdu'], ['Hangzhou Open', 'atp250', 'hard', 'Hangzhou']] },
    { m: 'September', ev: [['China Open', 'atp500', 'hard', 'Beijing'], ['Japan Open', 'atp500', 'hard', 'Tokyo']] },
    { m: 'October', ev: [['Shanghai Masters', 'm1000', 'hard', 'Shanghai']] },
    { m: 'October', ev: [['Stockholm Open', 'atp250', 'hard', 'Stockholm'], ['European Open', 'atp250', 'hard', 'Antwerp'], ['Almaty Open', 'atp250', 'hard', 'Almaty']] },
    { m: 'October', ev: [['Swiss Indoors', 'atp500', 'hard', 'Basel'], ['Vienna Open', 'atp500', 'hard', 'Vienna']] },
    { m: 'October', ev: [['Paris Masters', 'm1000', 'hard', 'Paris']] },
    { m: 'November', ev: [['Moselle Open', 'atp250', 'hard', 'Metz'], ['Hellenic Championship', 'atp250', 'hard', 'Athens']] },
    { m: 'November', ev: [['ATP Finals', 'finals', 'hard', 'Turin']] },
  ];
  const WEEKS = CAL.length;
  const OLYMPIC_HOSTS = { 2028: 'Los Angeles', 2032: 'Brisbane' };
  const CHALLENGER_CITIES = {
    hard: ['Canberra', 'Phoenix', 'Lille', 'Bengaluru', 'Cary', 'Bratislava', 'Helsinki', 'Champaign', 'Yokohama', 'Charlottesville'],
    clay: ['Aix-en-Provence', 'Bordeaux', 'Prague', 'Heilbronn', 'Braunschweig', 'Genoa', 'Sopot', 'Mauthausen', 'Santiago', 'Florianópolis'],
    grass: ['Surbiton', 'Nottingham', 'Ilkley', 'Birmingham'],
  };

  const STYLES = {
    allround: { name: 'All-rounder', desc: 'Solid at everything.', attr: { power: 50, control: 50, speed: 50, touch: 50, serve: 50 } },
    bigserver: { name: 'Big server', desc: 'Huge serve and power, weaker defence.', attr: { power: 58, control: 44, speed: 42, touch: 44, serve: 62 } },
    baseliner: { name: 'Aggressive baseliner', desc: 'Heavy groundstrokes from the back of the court.', attr: { power: 62, control: 52, speed: 46, touch: 40, serve: 50 } },
    counter: { name: 'Counter-puncher', desc: 'Fast and steady. Gets everything back.', attr: { power: 42, control: 60, speed: 62, touch: 46, serve: 40 } },
    touch: { name: 'Touch artist', desc: 'Slices, drop shots and clever angles.', attr: { power: 44, control: 54, speed: 50, touch: 64, serve: 38 } },
  };
  const ATTRS = [
    ['power', 'Power', 'Harder forehands and backhands put more pressure on your opponent.'],
    ['control', 'Control', 'Fewer errors on every shot.'],
    ['speed', 'Speed', 'Better footwork, so you get more time to choose each shot.'],
    ['touch', 'Touch', 'Better slices and drop shots.'],
    ['serve', 'Serve', 'Fewer faults, more aces and more pressure on serve.'],
  ];
  const SURF_NAME = { hard: 'Hard', clay: 'Clay', grass: 'Grass' };
  const MEDAL = { gold: '🥇 Gold', silver: '🥈 Silver', bronze: '🥉 Bronze' };

  // ---------- Save / load ----------
  let save = null;
  let storageOk = true;
  let migratedNote = false;
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      save = raw ? JSON.parse(raw) : null;
    } catch (e) {
      storageOk = false;
      save = null;
    }
    if (save && save.v === 1) migrateV1();
    if (save && save.v !== 2) save = null;
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(save)); storageOk = true; } catch (e) { storageOk = false; }
  }
  function wipe() {
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    save = null;
  }
  // Careers from the first version move onto the real calendar. You keep
  // your player, skills, money, record and titles; your ranking restarts.
  function migrateV1() {
    const old = save, op = old.player;
    const tierMap = { challenger: 'challenger', t250: 'atp250', t500: 'atp500', masters: 'm1000', major: 'gs' };
    save = newSave({ ...op, setGames: (old.settings && old.settings.setGames) || 4, slamBestOf: 5 });
    Object.assign(save.player, {
      sp: op.sp || 0, money: op.money || 0, wins: op.wins || 0, losses: op.losses || 0,
      titles: (op.titles || []).map((t) => ({ name: t.name, tier: tierMap[t.tier] || 'challenger', year: FIRST_YEAR - 1, surface: t.surface })),
      history: [], attr: op.attr,
    });
    migratedNote = true;
    persist();
  }

  const year = () => FIRST_YEAR + save.season - 1;
  const absWeek = () => (save.season - 1) * WEEKS + save.week;

  // ---------- Rankings (rolling 52 weeks, like the real ATP ranking) ----------
  function makeLadder(seedBase) {
    const rng = Looks.seeded(seedBase);
    const surfaces = ['hard', 'clay', 'grass', 'hard'];
    return Array.from({ length: 500 }, (_, i) => ({
      id: i + 1,
      pts: Math.max(20, Math.round(12000 * Math.pow(i + 1, -0.75) * (0.92 + rng() * 0.16))),
      pref: surfaces[Math.floor(rng() * surfaces.length)],
    }));
  }
  function profile(id) {
    const rng = Looks.seeded(save.seedBase * 31 + id * 7919);
    const first = FIRST[Math.floor(rng() * FIRST.length)];
    const last = LAST[Math.floor(rng() * LAST.length)];
    return { first, last, name: `${first} ${last}`, look: Looks.randomLook(Looks.seeded(save.seedBase + id * 104729)) };
  }
  const sortedLadder = () => save.ladder.slice().sort((a, b) => b.pts - a.pts);
  const rankOfPoints = (pts) => 1 + save.ladder.filter((p) => p.pts > pts).length;
  function rankOfId(id) {
    const me = save.ladder.find((p) => p.id === id);
    return 1 + save.ladder.filter((p) => p.pts > me.pts).length + (save.player.points > me.pts ? 1 : 0);
  }
  const myRank = () => rankOfPoints(save.player.points);
  // Points earned more than a year ago drop off.
  function recomputePoints() {
    const now = absWeek();
    save.player.pointsLog = save.player.pointsLog.filter((e) => now - e.abs < WEEKS);
    save.player.points = save.player.pointsLog.reduce((s, e) => s + e.pts, 0);
  }
  const rankSkill = (rank) => clamp(0.95 - 0.12 * Math.log(rank), 0.22, 0.93);
  // Rivals ranked ahead of you (for the ATP Finals field).
  function topIds(n) {
    const lad = sortedLadder(), mine = save.player.points, out = [];
    for (const p of lad) { if (out.length >= n) break; out.push(p.id); }
    // you take one of the top-n places if your points are high enough
    return lad.filter((p) => p.pts > mine).length < n ? out.slice(0, n - 1) : out;
  }

  // ---------- Events ----------
  function cityOf(e) {
    if (e[3] === 'canada') return year() % 2 ? 'Toronto' : 'Montréal';
    return e[3];
  }
  function weekEvents() {
    const wk = CAL[save.week];
    const list = wk.ev.map((e) => ({ name: e[0], tier: e[1], surface: e[2], city: cityOf(e) }));
    if (wk.olympics && year() % 4 === 0) {
      const host = OLYMPIC_HOSTS[year()] || 'Olympic Games';
      list.unshift({ name: `${year()} Olympic Games`, tier: 'olympics', surface: 'hard', city: host });
    }
    const surf = wk.ev[0][2]; // Challengers that week use the main event's surface
    const cities = CHALLENGER_CITIES[surf];
    const city = cities[(save.week + save.season * 3) % cities.length];
    list.push({ name: `${city} Challenger`, tier: 'challenger', surface: surf, city });
    return list;
  }
  const canEnter = (ev) => myRank() <= TIERS[ev.tier].minRank;
  const lockText = (ev) => (ev.tier === 'finals' ? 'Only the top 8 in the rankings qualify'
    : ev.tier === 'olympics' ? 'Needs a top-70 ranking to be selected'
      : `Needs a top-${TIERS[ev.tier].minRank} ranking`);
  function roundName(roundsLeft) {
    return ['Final', 'Semifinal', 'Quarterfinal', 'Round of 16', 'Round of 32', 'Round of 64', 'Round of 128'][roundsLeft - 1] || 'First round';
  }
  function matchLabel(cur) {
    const t = TIERS[cur.tier];
    if (t.kind === 'finals') {
      if (cur.stage === 'rr') return `Round robin · match ${cur.rrPlayed + 1} of 3`;
      return cur.stage === 'sf' ? 'Semifinal' : 'Final';
    }
    if (cur.stage === 'bronze') return 'Bronze medal match';
    const left = t.rounds - cur.round;
    if (t.kind === 'olympics' && left === 1) return 'Gold medal match';
    return roundName(left);
  }
  const bestOfFor = (cur) => (TIERS[cur.tier].slam ? save.settings.slamBestOf : (cur.tier === 'finals' || cur.tier === 'olympics') ? 3 : 1);

  function pickFromRange(lo, hi, frac, used) {
    const ladder = sortedLadder();
    const target = Math.round(hi + (lo - hi) * Math.pow(frac, 1.3));
    for (let tries = 0; tries < 40; tries++) {
      const r = clamp(Math.round(target * (0.68 + Math.random() * 0.34)) + Math.floor(Math.random() * 5) - 2, 1, ladder.length);
      if (!used.has(ladder[r - 1].id)) return ladder[r - 1].id;
    }
    return ladder.find((p) => !used.has(p.id)).id;
  }
  function currentOpponent() {
    const cur = save.current, t = TIERS[cur.tier];
    if (cur.oppId) return cur.oppId;
    const used = new Set(cur.opps);
    if (t.kind === 'finals') {
      if (cur.stage === 'rr') cur.oppId = cur.group[cur.rrPlayed];
      else {
        const pool = topIds(8).filter((id) => !used.has(id) && !cur.group.includes(id));
        cur.oppId = pool.length ? pool[Math.floor(Math.random() * pool.length)] : topIds(8).find((id) => !used.has(id)) || cur.group[0];
      }
    } else if (cur.stage === 'bronze') {
      cur.oppId = pickFromRange(1, 30, 0.6, used);
    } else {
      const [lo, hi] = t.field;
      cur.oppId = pickFromRange(lo, hi, t.rounds > 1 ? cur.round / (t.rounds - 1) : 1, used);
    }
    cur.opps.push(cur.oppId);
    return cur.oppId;
  }

  function enterEvent(ev) {
    save.current = { ...ev, round: 0, opps: [], oppId: null, stage: null };
    if (ev.tier === 'finals') {
      const others = topIds(8);
      for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
      Object.assign(save.current, { stage: 'rr', group: others.slice(0, 3), rrPlayed: 0, rrWins: 0, earnedPts: 0, earnedCash: FINALS.entryCash });
    }
    persist();
    renderHub();
  }

  function advanceWeek() {
    payDeals();
    save.week += 1;
    save.ladder.forEach((p) => { p.pts = Math.max(20, Math.round(p.pts * (0.975 + Math.random() * 0.05))); });
    if (save.week >= WEEKS) {
      save.week = 0;
      save.season += 1;
      save.player.age += 1;
      if (save.player.age > 31) save.player.attr.speed = Math.max(20, save.player.attr.speed - 2);
    }
    recomputePoints();
    save.player.bestRank = Math.min(save.player.bestRank, myRank());
  }

  // ---------- Playing a match ----------
  function opponentInfo() {
    const cur = save.current;
    const oppId = currentOpponent();
    const opp = profile(oppId);
    const lad = save.ladder.find((p) => p.id === oppId);
    const oppRank = rankOfId(oppId);
    const skill = clamp(rankSkill(oppRank) + (lad.pref === cur.surface ? 0.05 : 0), 0.22, 0.93);
    return { oppId, opp, lad, oppRank, skill };
  }

  function playMatch() {
    const cur = save.current, pl = save.player;
    const { opp, oppRank, skill } = opponentInfo();
    const oppLook = { ...opp.look, sponsor: oppSponsor(currentOpponent(), oppRank) };
    if (oppLook.shirt === pl.look.shirt) oppLook.shirt = pl.look.shirt === '#ef4444' ? '#f8fafc' : '#ef4444';
    const myShort = pl.name.length <= 12 ? pl.name : pl.name.split(' ').slice(-1)[0];
    const myCall = pl.name.split(' ').slice(-1)[0];
    persist();
    Game.start({
      surface: cur.surface,
      skill,
      ts: 1.0 + (pl.attr.speed / 100) * 0.35,
      setGames: save.settings.setGames,
      bestOf: bestOfFor(cur),
      names: { short: [myShort, opp.last], call: [myCall, opp.last] },
      looks: [myLook(), oppLook],
      attr: pl.attr,
      title: `${cur.name} · ${matchLabel(cur)}`,
      isFinal: ['Final', 'Gold medal match'].includes(matchLabel(cur)),
      onEnd: (res) => afterMatch(res, opp, oppRank),
    });
  }

  // Quick result without playing, from your skills against the opponent's.
  function simulateMatch() {
    const cur = save.current, pl = save.player;
    const { opp, oppRank, skill } = opponentInfo();
    const avg = ATTRS.reduce((s, [k]) => s + pl.attr[k], 0) / ATTRS.length;
    const mine = 0.42 + (avg - 50) * 0.0094;
    const pSet = 1 / (1 + Math.exp(-(mine - skill) * 10));
    const bo = bestOfFor(cur), need = Math.ceil(bo / 2), G = save.settings.setGames;
    const sets = [];
    let a = 0, b = 0;
    while (a < need && b < need) {
      const iWin = Math.random() < pSet;
      const loser = Math.random() < 0.2 ? G : Math.floor(Math.random() * (G - 1));
      const w = loser === G ? G + 1 : G;
      sets.push(iWin ? `${w}–${loser}` : `${loser}–${w}`);
      if (iWin) a++; else b++;
    }
    afterMatch({ won: a > b, retired: false, setLine: sets.join(', '), longest: null, statsHtml: '', simulated: true }, opp, oppRank);
  }

  function afterMatch(res, opp, oppRank) {
    const cur = save.current, t = TIERS[cur.tier], pl = save.player;
    const label = matchLabel(cur);
    const rankBefore = myRank();
    const levelBefore = starLevel();
    pl.history.unshift({ event: cur.name, round: label, opp: opp.name, oppRank, score: res.setLine, won: res.won, retired: res.retired, sim: !!res.simulated, year: year() });
    pl.history = pl.history.slice(0, 12);
    if (res.won) { pl.wins += 1; pl.sp += 2; } else { pl.losses += 1; pl.sp += 1; }
    const lines = [res.won ? '+2 skill points' : '+1 skill point'];
    cur.oppId = null;

    let headline, finish = null; // finish: { pts, cash, title, medal }
    if (t.kind === 'finals') {
      if (cur.stage === 'rr') {
        cur.rrPlayed += 1;
        if (res.won) { cur.rrWins += 1; cur.earnedPts += FINALS.rrPts; cur.earnedCash += FINALS.rrCash; }
        if (cur.rrPlayed < 3) headline = res.won ? `Round-robin win over ${opp.name}! (${cur.rrWins}–${cur.rrPlayed - cur.rrWins})` : `${opp.name} beats you in the round robin. (${cur.rrWins}–${cur.rrPlayed - cur.rrWins})`;
        else if (cur.rrWins >= 2) { cur.stage = 'sf'; headline = `You finish the group ${cur.rrWins}–${3 - cur.rrWins} and reach the semifinals!`; }
        else { headline = `You go ${cur.rrWins}–${3 - cur.rrWins} in the group and are out of the ATP Finals.`; finish = { pts: cur.earnedPts, cash: cur.earnedCash }; }
      } else if (cur.stage === 'sf') {
        if (res.won) { cur.stage = 'f'; cur.earnedPts += FINALS.sfPts; cur.earnedCash += FINALS.sfCash; headline = `You beat ${opp.name}. You're in the ATP Finals final!`; }
        else { headline = `${opp.name} beats you in the ATP Finals semifinal.`; finish = { pts: cur.earnedPts, cash: cur.earnedCash }; }
      } else {
        if (res.won) { cur.earnedPts += FINALS.fPts; cur.earnedCash += FINALS.fCash; headline = '🏆 You are the ATP Finals champion!'; finish = { pts: cur.earnedPts, cash: cur.earnedCash, title: true }; }
        else { headline = `${opp.name} wins the ATP Finals. Runner-up for you.`; finish = { pts: cur.earnedPts, cash: cur.earnedCash }; }
      }
    } else if (t.kind === 'olympics') {
      if (cur.stage === 'bronze') {
        headline = res.won ? `🥉 Olympic bronze medal! You beat ${opp.name}.` : `${opp.name} takes the bronze. You finish fourth.`;
        finish = { pts: 0, cash: 0, medal: res.won ? 'bronze' : null };
      } else if (res.won) {
        cur.round += 1;
        if (cur.round >= t.rounds) { headline = `🥇 Olympic champion! Gold medal in ${cur.city}!`; finish = { pts: 0, cash: 0, medal: 'gold' }; }
        else headline = `You beat ${opp.name}. On to the ${matchLabel(cur)}!`;
      } else if (t.rounds - cur.round === 1) {
        headline = `🥈 ${opp.name} wins gold. You take the silver medal!`;
        finish = { pts: 0, cash: 0, medal: 'silver' };
      } else if (t.rounds - cur.round === 2) {
        cur.stage = 'bronze';
        headline = `${opp.name} wins the semifinal. You'll play for the bronze medal.`;
      } else {
        headline = `${opp.name} knocks you out of the Olympics in the ${label}.`;
        finish = { pts: 0, cash: 0 };
      }
    } else if (res.won) {
      cur.round += 1;
      if (cur.round >= t.rounds) {
        headline = `🏆 ${cur.name} champion!`;
        finish = { pts: t.pts[cur.round], cash: t.cash[cur.round], title: true };
      } else headline = `You beat ${opp.name}. You're into the ${matchLabel(cur)}!`;
    } else {
      headline = res.retired ? `You retired against ${opp.name} in the ${label}.` : `${opp.name} knocks you out in the ${label}.`;
      finish = { pts: t.pts[cur.round], cash: t.cash[cur.round] };
    }

    const cer = finish ? ceremonyFor(cur, t, res, opp, finish) : null;
    if (finish) {
      if (finish.pts) pl.pointsLog.push({ abs: absWeek(), pts: finish.pts });
      pl.money += finish.cash;
      if (finish.pts) lines.unshift(`+${finish.pts} ranking points`);
      if (finish.cash) lines.unshift(`+${money(finish.cash)} prize money`);
      if (finish.title) {
        pl.titles.unshift({ name: cur.name, tier: cur.tier, year: year(), surface: cur.surface });
        pl.sp += 3;
        lines.push('+3 bonus skill points for the title');
        // sponsors pay a bonus when you win a title: 10% of each deal's yearly fee
        const bonus = Math.round(yearlySponsorIncome() * 0.1);
        if (bonus) { pl.money += bonus; sponsors().earned += bonus; lines.push(`+${money(bonus)} sponsor title bonuses`); }
      }
      if (finish.medal) pl.medals.unshift({ medal: finish.medal, year: year(), city: cur.city });
      save.current = null;
      advanceWeek();
    }
    recomputePoints();
    const rankAfter = myRank();
    pl.bestRank = Math.min(pl.bestRank, rankAfter);
    const levelAfter = starLevel();
    if (levelAfter > levelBefore) {
      const fresh = BRANDS.filter((b) => b.min > levelBefore && b.min <= levelAfter).map((b) => b.name);
      const uniq = [...new Set(fresh)];
      lines.push(`⭐ New status: ${LEVELS[levelAfter].name}!${uniq.length ? ` New sponsors want to sign you: ${uniq.join(', ')}.` : ' Your sponsors will pay you more.'}`);
      sponsors().notes = [`Your status went up to ${LEVELS[levelAfter].name}. Check out the new offers.`];
    }
    persist();
    const rankLine = finish ? `ATP ranking: #${rankBefore} → <b>#${rankAfter}</b>${rankAfter < rankBefore ? ' ▲' : rankAfter > rankBefore ? ' ▼' : ''}` : '';
    const showResult = () => renderResult(res, headline, lines, rankLine);
    if (cer) Game.ceremony({ ...cer, onDone: showResult });
    else showResult();
  }

  // Who lifts the trophy when your tournament ends: you, the player who beat you in
  // the final, or (if you went out earlier) whoever goes on to win it.
  const MEDAL_COL = { gold: '#f5c542', silver: '#cbd5e1', bronze: '#c47a3d' };
  function ceremonyFor(cur, t, res, opp, finish) {
    const pl = save.player;
    const me = { look: myLook(), name: pl.name };
    const them = { look: opp.look, name: opp.name };
    const used = new Set(cur.opps);
    const someoneElse = (lo, hi) => {
      if (Math.random() < 0.4) return them; // the player who beat you goes all the way
      const p = profile(pickFromRange(lo, hi, 1, used));
      return { look: p.look, name: p.name };
    };
    const title = `${cur.name}${cur.name.includes(String(year())) ? '' : ` ${year()}`}`;
    if (t.kind === 'olympics') {
      const where = `Olympic tennis · ${cur.city}`;
      if (finish.medal === 'gold') return { surface: cur.surface, champ: me, runner: them, medals: [MEDAL_COL.gold, MEDAL_COL.silver], title: where, champLine: `GOLD: ${me.name}`, sub: `Silver: ${them.name}` };
      if (finish.medal === 'silver') return { surface: cur.surface, champ: them, runner: me, medals: [MEDAL_COL.gold, MEDAL_COL.silver], title: where, champLine: `GOLD: ${them.name}`, sub: `Silver: ${me.name}` };
      if (finish.medal === 'bronze') return { surface: cur.surface, champ: me, runner: null, medals: [MEDAL_COL.bronze], title: where, champLine: `BRONZE: ${me.name}`, sub: 'Olympic medallist' };
      const g = someoneElse(1, 12);
      return { surface: cur.surface, champ: g, runner: null, medals: [MEDAL_COL.gold], title: where, champLine: `GOLD: ${g.name}`, sub: 'Olympic champion' };
    }
    const trophy = t.kind === 'finals' ? { shape: 'finals', size: 1.3, color: '#d7dde5' }
      : cur.tier === 'gs' ? (cur.name.includes('Wimbledon')
        ? { shape: 'cup', size: 1.45, color: '#e9c46a', lid: true }
        : { shape: 'cup', size: 1.45, color: '#d7dde5' })
        : { shape: 'cup', size: cur.tier === 'm1000' ? 1.2 : cur.tier === 'atp500' ? 1.1 : 0.95, color: cur.tier === 'challenger' ? '#cfa76a' : '#d7dde5' };
    const base = { surface: cur.surface, trophy, title };
    const lostFinal = !res.won && (t.kind === 'finals' ? cur.stage === 'f' : cur.round === t.rounds - 1);
    if (finish.title) return { ...base, champ: me, runner: them, champLine: `CHAMPION: ${me.name}`, sub: `Runner-up: ${them.name}` };
    if (lostFinal) return { ...base, champ: them, runner: me, champLine: `CHAMPION: ${them.name}`, sub: `Runner-up: ${me.name}` };
    const lo = t.kind === 'finals' ? 1 : t.field[0];
    const c = someoneElse(lo, lo + (t.kind === 'finals' ? 7 : 12));
    return { ...base, champ: c, runner: null, champLine: `CHAMPION: ${c.name}`, sub: `${cur.name} winner` };
  }

  // ---------- Screens ----------
  function show() { Game.showPanel('career-panel'); }

  function open() {
    load();
    if (save) renderHub();
    else renderCreator();
  }

  function portraitCanvas(canvas, look) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = c.createRadialGradient(w / 2, h * 0.35, 4, w / 2, h * 0.5, h * 0.8);
    g.addColorStop(0, '#2a4566');
    g.addColorStop(1, '#13202f');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    Looks.drawPortrait(c, look, w / 2, h * 0.42, h * 0.92);
  }

  // ----- Player creator -----
  let draft = null;
  function renderCreator() {
    draft = draft || {
      name: '', age: 19, style: 'allround', setGames: 4, slamBestOf: 5,
      look: { ...Looks.defaultLook(), shirt: Looks.SHIRTS[Math.floor(Math.random() * 6)] },
    };
    const sw = (key, colors) => `<div class="swatches" data-key="${key}">${colors.map((col) =>
      `<button class="swatch-btn${draft.look[key] === col ? ' on' : ''}" data-val="${col}" style="background:${col}" aria-label="${col}"></button>`).join('')}</div>`;
    const seg = (key, opts, val, target = 'look') => `<div class="seg" data-key="${key}" data-target="${target}">${opts.map(([v, label]) =>
      `<button data-val="${v}" class="${String(val) === String(v) ? 'on' : ''}">${label}</button>`).join('')}</div>`;
    const row = (label, inner) => `<div class="cr-row"><span class="opt-label">${label}</span><div class="cr-ctrl">${inner}</div></div>`;

    panel().innerHTML = `
      <button class="back-link" data-home>← Main menu</button>
      <h2>Create your player</h2>
      <p class="lead">Design your player, choose a playing style, and start at the bottom of the ATP rankings.</p>
      <div class="creator">
        <div class="creator-preview">
          <canvas id="cr-portrait" class="portrait big"></canvas>
          <div class="cr-preview-name" id="cr-preview-name">Your name</div>
          <button class="ghost small" id="cr-random">🎲 Randomise look</button>
        </div>
        <div class="creator-form">
          <div class="cr-section">Player</div>
          ${row('Name', `<input id="cr-name" type="text" maxlength="20" placeholder="e.g. Sam Rivera" value="${esc(draft.name)}" autocomplete="off">`)}
          ${row('Age', `<input id="cr-age" type="range" min="16" max="35" value="${draft.age}"><b id="cr-age-val">${draft.age}</b>`)}
          ${row('Style', seg('style', Object.entries(STYLES).map(([k, s]) => [k, s.name]), draft.style, 'draft'))}
          <p class="cr-hint" id="cr-style-desc"></p>

          <div class="cr-section">Face</div>
          ${row('Skin tone', sw('skin', Looks.SKINS))}
          ${row('Hair', seg('hair', Looks.HAIR_STYLES, draft.look.hair))}
          ${row('Hair colour', sw('hairColor', Looks.HAIR_COLORS))}
          ${row('Eyes', sw('eyes', Looks.EYES))}
          ${row('Facial hair', seg('facial', Looks.FACIAL, draft.look.facial))}

          <div class="cr-section">Accessories</div>
          ${row('Headwear', seg('headwear', Looks.HEADWEAR, draft.look.headwear))}
          ${row('Headwear colour', sw('headColor', Looks.ACCENTS))}
          ${row('Wristbands', seg('wrist', Looks.WRIST, draft.look.wrist))}
          ${row('Wristband colour', sw('wristColor', Looks.ACCENTS))}
          ${row('Sunglasses', seg('glasses', [['false', 'Off'], ['true', 'On']], draft.look.glasses))}

          <div class="cr-section">Kit</div>
          ${row('Shirt', sw('shirt', Looks.SHIRTS))}
          ${row('Shorts', sw('shorts', Looks.SHORTS))}
          ${row('Racket', `<div class="racket-pick" id="cr-racket">${Looks.RACKET_MODELS.map((m) =>
            `<button class="racket-opt${Looks.racketModel(draft.look).id === m.id ? ' on' : ''}" data-id="${m.id}">` +
            `<i style="background:${m.frame};box-shadow:inset 0 0 0 3px ${m.accent}"></i><span><b>${m.brand}</b> ${m.model}</span></button>`).join('')}</div>`)}

          <div class="cr-section">Matches</div>
          ${row('Set length', seg('setGames', [[4, 'Quick sets (to 4)'], [6, 'Full sets (to 6)']], draft.setGames, 'draft'))}
          ${row('Grand Slams', seg('slamBestOf', [[5, 'Best of 5 (like the real thing)'], [3, 'Best of 3']], draft.slamBestOf, 'draft'))}
          <p class="cr-hint">Other events are one set. The ATP Finals and Olympics are best of 3.</p>
        </div>
      </div>
      <p class="cr-error" id="cr-error"></p>
      <button class="primary" id="cr-start">Start career</button>`;
    show();
    wireHome();

    const redraw = () => {
      if (!$('#cr-portrait')) return; // creator already closed
      portraitCanvas($('#cr-portrait'), draft.look);
      $('#cr-preview-name').textContent = draft.name.trim() || 'Your name';
      $('#cr-style-desc').textContent = STYLES[draft.style].desc + ' ' + attrSummary(styleAttrs(draft.style, draft.age));
      Game.setIdleLooks(draft.look, Looks.randomLook(Looks.seeded(7)));
    };
    requestAnimationFrame(redraw);

    $('#cr-name').addEventListener('input', (e) => { draft.name = e.target.value; redraw(); });
    $('#cr-age').addEventListener('input', (e) => { draft.age = +e.target.value; $('#cr-age-val').textContent = draft.age; redraw(); });
    $$('.swatches', panel()).forEach((box) => box.addEventListener('click', (e) => {
      const b = e.target.closest('.swatch-btn');
      if (!b) return;
      draft.look[box.dataset.key] = b.dataset.val;
      $$('.swatch-btn', box).forEach((x) => x.classList.toggle('on', x === b));
      redraw();
    }));
    $$('.seg', panel()).forEach((box) => box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      let v = b.dataset.val;
      if (v === 'true' || v === 'false') v = v === 'true';
      if (box.dataset.key === 'setGames' || box.dataset.key === 'slamBestOf') v = +v;
      if (box.dataset.target === 'draft') draft[box.dataset.key] = v;
      else draft.look[box.dataset.key] = v;
      $$('button', box).forEach((x) => x.classList.toggle('on', x === b));
      redraw();
    }));
    $('#cr-racket').addEventListener('click', (e) => {
      const b = e.target.closest('.racket-opt');
      if (!b) return;
      const m = Looks.RACKET_MODELS.find((x) => x.id === b.dataset.id);
      draft.look.racketModel = m.id;
      draft.look.racket = m.frame;
      $$('.racket-opt').forEach((x) => x.classList.toggle('on', x === b));
      redraw();
    });
    $('#cr-random').addEventListener('click', () => {
      draft.look = Looks.randomLook();
      renderCreator();
    });
    $('#cr-start').addEventListener('click', () => {
      const name = draft.name.trim().replace(/\s+/g, ' ');
      if (name.length < 2) {
        $('#cr-error').textContent = 'Give your player a name (at least 2 letters).';
        $('#cr-name').focus();
        return;
      }
      createCareer({ ...draft, name });
    });
  }

  // Older players start a little more polished.
  function styleAttrs(style, age) {
    const base = STYLES[style].attr, bonus = clamp(Math.round((age - 18) * 0.6), -1, 6);
    const out = {};
    Object.keys(base).forEach((k) => { out[k] = clamp(base[k] + bonus, 20, 99); });
    return out;
  }
  const attrSummary = (a) => ATTRS.map(([k, n]) => `${n} ${a[k]}`).join(' · ');

  function newSave(d) {
    const seedBase = Math.floor(Math.random() * 1e9);
    return {
      v: 2,
      seedBase,
      season: 1,
      week: 0,
      settings: { setGames: d.setGames, slamBestOf: d.slamBestOf },
      ladder: makeLadder(seedBase),
      current: null,
      player: {
        name: d.name, age: d.age, style: d.style, look: d.look,
        attr: styleAttrs(d.style, d.age),
        sp: 0, money: 0, points: 0, pointsLog: [], wins: 0, losses: 0,
        titles: [], medals: [], history: [], bestRank: 9999,
      },
    };
  }
  function createCareer(d) {
    save = newSave(d);
    save.player.bestRank = myRank();
    draft = null;
    persist();
    renderHub(true);
  }

  // ----- Career hub -----
  let retireArmed = false;
  function tierTag(tier) { return `<span class="tier-tag ${tier}">${TIERS[tier].label}</span>`; }

  function renderHub(fresh = false) {
    const pl = save.player, rank = myRank(), cur = save.current;
    retireArmed = false;

    let main;
    if (cur) {
      const t = TIERS[cur.tier];
      const { opp, oppRank, lad } = opponentInfo();
      let progress;
      if (t.kind === 'finals') {
        const steps = ['Group match 1', 'Group match 2', 'Group match 3', 'Semifinal', 'Final'];
        const at = cur.stage === 'rr' ? cur.rrPlayed : cur.stage === 'sf' ? 3 : 4;
        progress = steps.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}">${i < at ? '✓ ' : ''}${s}</li>`).join('')
          + `<li class="muted-li">Group record ${cur.rrWins}–${cur.rrPlayed - cur.rrWins}</li>`;
      } else {
        progress = Array.from({ length: t.rounds }, (_, i) => {
          let name = roundName(t.rounds - i);
          if (t.kind === 'olympics' && i === t.rounds - 1) name = 'Gold medal match';
          const done = i < cur.round, now = i === cur.round && cur.stage !== 'bronze';
          return `<li class="${done ? 'done' : now ? 'now' : ''}">${done ? '✓ ' : ''}${name}</li>`;
        }).join('') + (cur.stage === 'bronze' ? '<li class="now">Bronze medal match</li>' : '');
      }
      const secs = Game.decisionTime(1.0 + (pl.attr.speed / 100) * 0.35, cur.surface);
      const bo = bestOfFor(cur);
      main = `
        <h3>${esc(cur.name)}</h3>
        <div class="ev-tags"><span class="surface-tag ${cur.surface}">${SURF_NAME[cur.surface]}</span>${tierTag(cur.tier)}<span class="muted city">${esc(cur.city)}</span></div>
        <ol class="bracket">${progress}</ol>
        <div class="opp-card">
          <canvas class="portrait small" id="opp-portrait"></canvas>
          <div>
            <div class="muted">${matchLabel(cur)}</div>
            <div class="opp-name">${esc(opp.name)}</div>
            <div class="muted">ATP #${oppRank}${lad.pref === cur.surface ? ` · loves ${SURF_NAME[cur.surface].toLowerCase()} courts` : ''}</div>
          </div>
        </div>
        <p class="muted small-print">About ${secs.toFixed(1)}s to choose each shot here. ${bo === 1 ? 'One set.' : `Best of ${bo} sets.`}</p>
        <div class="btn-row">
          <button class="primary" id="play-btn">Play ${matchLabel(cur)}</button>
          <button class="ghost" id="sim-btn" title="Get a quick result based on your skills">Simulate</button>
        </div>`;
    } else {
      const evs = weekEvents();
      const cards = evs.map((ev, i) => {
        const t = TIERS[ev.tier], ok = canEnter(ev);
        let info;
        if (ev.tier === 'finals') info = 'The top 8 players of the season · round robin, then semifinals and final · up to 1,500 pts';
        else if (ev.tier === 'olympics') info = `${t.rounds} rounds · best of 3 sets · gold, silver and bronze medals (no ranking points)`;
        else info = `${t.rounds} rounds${t.slam ? ` · best of ${save.settings.slamBestOf} sets` : ''} · winner gets ${t.pts[t.rounds].toLocaleString('en-US')} pts and ${money(t.cash[t.rounds])}`;
        return `
          <div class="ev-card ${ev.tier}${ok ? '' : ' locked'}">
            <div class="ev-name">${esc(ev.name)}</div>
            <div class="ev-tags"><span class="surface-tag ${ev.surface}">${SURF_NAME[ev.surface]}</span>${tierTag(ev.tier)}<span class="muted city">${esc(ev.city)}</span></div>
            <div class="muted">${info}</div>
            ${ok ? `<button class="primary small" data-enter="${i}">Enter</button>` : `<div class="lock-note">${lockText(ev)}</div>`}
          </div>`;
      }).join('');
      main = `
        <h3>This week</h3>
        <div class="ev-list">${cards}</div>
        <button class="ghost small" id="rest-btn">Rest this week</button>`;
    }

    // Upcoming big events
    const upcoming = [];
    for (let i = 1; i <= 6; i++) {
      const w = (save.week + i) % WEEKS;
      const yr = year() + Math.floor((save.week + i) / WEEKS);
      const main1 = CAL[w].ev[0];
      const oly = CAL[w].olympics && yr % 4 === 0 ? ` + ${yr} Olympics` : '';
      upcoming.push(`<li><span class="muted">${CAL[w].m.slice(0, 3)}</span> ${esc(main1[0])}${CAL[w].ev.length > 1 ? ` <span class="muted">+${CAL[w].ev.length - 1} more</span>` : ''}${oly} ${tierTag(main1[1])}</li>`);
    }

    const attrRows = ATTRS.map(([k, n, d]) => `
      <div class="attr-row" title="${esc(d)}">
        <span class="attr-name">${n}</span>
        <span class="attr-bar"><i style="width:${pl.attr[k]}%"></i></span>
        <b class="attr-val">${pl.attr[k]}</b>
        <button class="plus" data-train="${k}" ${pl.sp > 0 && pl.attr[k] < 99 ? '' : 'disabled'} aria-label="Train ${n}">+</button>
      </div>`).join('');

    const hist = pl.history.length
      ? pl.history.map((h) => `<li><span class="${h.won ? 'w' : 'l'}">${h.won ? 'W' : 'L'}</span> ${esc(h.round)}, ${esc(h.event)} vs ${esc(h.opp)} (#${h.oppRank}) <span class="muted">${esc(h.score)}${h.retired ? ' ret.' : ''}${h.sim ? ' · sim' : ''}</span></li>`).join('')
      : '<li class="muted">No matches yet.</li>';
    const titles = pl.titles.length
      ? pl.titles.map((x) => `<li>🏆 ${esc(x.name)} <span class="muted">${x.year}</span> ${tierTag(x.tier)}</li>`).join('')
      : '<li class="muted">No titles yet.</li>';
    const medals = pl.medals.map((m) => `<li>${MEDAL[m.medal]} · ${m.year} Olympics, ${esc(m.city)}</li>`).join('');
    const count = (tier) => pl.titles.filter((x) => x.tier === tier).length;

    panel().innerHTML = `
      <div class="career-top">
        <button class="back-link" data-home>← Main menu</button>
        <span class="muted">${year()} season · ${CAL[save.week].m} · week ${save.week + 1} of ${WEEKS}</span>
      </div>
      ${fresh ? `<div class="welcome">Welcome to the tour, <b>${esc(pl.name)}</b>! You start outside the top 500. Win Challengers to earn ranking points, then work your way into ATP events, the Masters 1000s and the Grand Slams.</div>` : ''}
      ${migratedNote ? '<div class="welcome">Your career has moved onto the real ATP calendar. You kept your player, skills, money and titles, and your ranking starts again in the new system.</div>' : ''}
      ${storageOk ? '' : '<div class="welcome warn">This browser is blocking storage, so your career won\'t be saved when you close the page.</div>'}
      <div class="career-grid">
        <section class="card player-card">
          <canvas class="portrait" id="me-portrait"></canvas>
          <h2>${esc(pl.name)}</h2>
          <div class="muted">Age ${pl.age} · ${STYLES[pl.style].name}</div>
          <div class="stat-grid">
            <div><span>ATP rank</span><b>#${rank}</b></div>
            <div><span>Best rank</span><b>#${pl.bestRank}</b></div>
            <div><span>Points (52 wks)</span><b>${pl.points.toLocaleString('en-US')}</b></div>
            <div><span>Earnings</span><b>${money(pl.money)}</b></div>
            <div><span>Sponsors / season</span><b>${money(yearlySponsorIncome())}</b></div>
            <div><span>Status</span><b>${LEVELS[starLevel()].name}</b></div>
            <div><span>Win–loss</span><b>${pl.wins}–${pl.losses}</b></div>
            <div><span>Titles</span><b>${pl.titles.length}</b></div>
            <div><span>Grand Slams</span><b>${count('gs')}</b></div>
            <div><span>Masters 1000</span><b>${count('m1000')}</b></div>
          </div>
        </section>
        <section class="card">${main}</section>
      </div>
      ${sponsorCard()}
      <section class="card">
        <div class="card-head"><h3>Training</h3><span class="sp">${pl.sp} skill point${pl.sp === 1 ? '' : 's'} to spend</span></div>
        <p class="muted small-print">Each point adds +2. You earn points by playing: 2 per win, 1 per loss, 3 extra per title.</p>
        <div class="attrs">${attrRows}</div>
      </section>
      <div class="career-grid">
        <section class="card"><h3>Coming up</h3><ul class="hist upcoming">${upcoming.join('')}</ul></section>
        <section class="card"><h3>Titles &amp; medals</h3><ul class="hist">${medals}${titles}</ul></section>
      </div>
      <section class="card"><h3>Recent results</h3><ul class="hist">${hist}</ul></section>
      <div class="career-foot">
        <button class="ghost danger small" id="retire-btn">Retire and delete career</button>
      </div>`;
    migratedNote = false;
    sponsors().notes = []; // shown once
    show();
    wireHome();

    requestAnimationFrame(() => {
      // the hub may already have been replaced (e.g. by a simulated result)
      if (!$('#me-portrait')) return;
      portraitCanvas($('#me-portrait'), myLook());
      if (save.current && $('#opp-portrait')) {
        const opp = profile(currentOpponent());
        portraitCanvas($('#opp-portrait'), opp.look);
        Game.setIdleLooks(myLook(), opp.look);
      } else {
        Game.setIdleLooks(myLook(), Looks.randomLook(Looks.seeded(save.week + 99)));
      }
    });

    const play = $('#play-btn');
    if (play) play.addEventListener('click', playMatch);
    const sim = $('#sim-btn');
    if (sim) sim.addEventListener('click', simulateMatch);
    $$('[data-enter]', panel()).forEach((b) => b.addEventListener('click', () => enterEvent(weekEvents()[+b.dataset.enter])));
    $$('[data-sign]', panel()).forEach((b) => b.addEventListener('click', () => signDeal(b.dataset.sign)));
    $$('#hub-racket .racket-opt', panel()).forEach((b) => b.addEventListener('click', () => {
      if (b.disabled) return;
      const m = Looks.RACKET_MODELS.find((x) => x.id === b.dataset.id);
      pl.look.racketModel = m.id;
      pl.look.racket = m.frame;
      persist();
      renderHub();
    }));
    const rest = $('#rest-btn');
    if (rest) rest.addEventListener('click', () => { advanceWeek(); persist(); renderHub(); });
    $$('[data-train]', panel()).forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.train;
      if (pl.sp <= 0 || pl.attr[k] >= 99) return;
      pl.sp -= 1;
      pl.attr[k] = Math.min(99, pl.attr[k] + 2);
      persist();
      renderHub();
    }));
    $('#retire-btn').addEventListener('click', (e) => {
      if (!retireArmed) {
        retireArmed = true;
        e.target.textContent = 'Click again to permanently delete this career';
        return;
      }
      wipe();
      updateHomeButton();
      Game.showPanel('home-panel');
    });
  }

  // Sponsors: your status, your deals, offers you can sign, and your racket.
  function sponsorCard() {
    const L = starLevel(), sp = sponsors(), pl = save.player;
    const slots = SLOTS.map(([slot, label]) => {
      const d = sp.deals[slot];
      const cur = d
        ? `<div class="deal-now"><i style="background:${brand(d.brand).col}"></i><b>${esc(brand(d.brand).name)}</b>
            <span>${money(d.value)}/season · ${Math.ceil(d.weeksLeft / WEEKS * 10) / 10} seasons left</span></div>`
        : '<div class="deal-now none">No deal</div>';
      const offers = BRANDS.filter((b) => b.slot === slot && (!d || d.brand !== b.id)).map((b) => (L >= b.min
        ? `<button class="offer" data-sign="${b.id}" title="Sign a ${DEAL_SEASONS}-season deal${d ? ` (ends your ${esc(brand(d.brand).name)} deal)` : ''}"><i style="background:${b.col}"></i>${esc(b.name)} <span>${money(dealValue(b, L))}/season</span></button>`
        : `<span class="offer locked" title="Needs status: ${LEVELS[b.min].name}">🔒 ${esc(b.name)} <span>${LEVELS[b.min].name}</span></span>`)).join('');
      return `<div class="spon-slot"><div class="spon-label">${label}</div>${cur}<div class="offers">${offers}</div></div>`;
    }).join('');
    const rd = sp.deals.racket && brand(sp.deals.racket.brand);
    const cur = Looks.racketModel(pl.look);
    const rackets = Looks.RACKET_MODELS.map((m) => {
      const off = rd && m.brand !== rd.racket;
      return `<button class="racket-opt${m.id === cur.id ? ' on' : ''}" data-id="${m.id}" ${off ? `disabled title="You're signed with ${esc(rd.name)}"` : ''}>` +
        `<i style="background:${m.frame};box-shadow:inset 0 0 0 3px ${m.accent}"></i><span><b>${m.brand}</b> ${m.model}</span></button>`;
    }).join('');
    return `
      <section class="card sponsors">
        <div class="card-head"><h3>Sponsors</h3><span class="star-badge">${'★'.repeat(L)}${'☆'.repeat(5 - L)} ${LEVELS[L].name}</span></div>
        <p class="muted small-print">${L < 5 ? `Next status: <b>${LEVELS[L + 1].name}</b>. ${LEVELS[L].next}` : 'You are a superstar: every brand wants you.'}
          Deals last ${DEAL_SEASONS} seasons and pay every week, plus a bonus of 10% of their yearly fee when you win a title. Sponsors have paid you ${money(sp.earned)} so far.</p>
        ${sp.notes.length ? `<div class="welcome">${sp.notes.map(esc).join('<br>')}</div>` : ''}
        <div class="spon-grid">${slots}</div>
        <div class="cr-section">Your racket${rd ? ` <span class="muted">(${esc(rd.name)} deal)</span>` : ''}</div>
        <div class="racket-pick" id="hub-racket">${rackets}</div>
      </section>`;
  }

  function renderResult(res, headline, lines, rankLine) {
    panel().innerHTML = `
      <h2>${headline}</h2>
      <p class="lead">Score: ${esc(res.setLine)}${res.simulated ? ' · simulated' : ` · Longest rally: ${res.longest} shots`}</p>
      ${res.statsHtml || ''}
      <div class="rewards">${lines.map((l) => `<div>${l}</div>`).join('')}${rankLine ? `<div>${rankLine}</div>` : ''}</div>
      <button class="primary" id="continue-btn">Continue</button>`;
    show();
    $('#continue-btn').addEventListener('click', () => renderHub());
  }

  function wireHome() {
    $$('[data-home]', panel()).forEach((b) => b.addEventListener('click', () => {
      updateHomeButton();
      Game.showPanel('home-panel');
    }));
  }

  function updateHomeButton() {
    load();
    const d = $('#career-btn-desc');
    if (!d) return;
    d.textContent = save
      ? `Continue as ${save.player.name} · ATP #${myRank()} · ${year()} season`
      : 'Create your own player and play the real ATP calendar: Grand Slams, Masters 1000s, the ATP Finals and the Olympics.';
  }
  updateHomeButton();

  return { open };
})();
