// Career mode: create a player, enter tournaments, climb the rankings.
// Progress is saved in this browser (localStorage).
window.CourtsideCareer = (() => {
  'use strict';

  const Looks = window.CourtsideLooks;
  const Game = window.Courtside;
  const KEY = 'courtside-career-v1';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const panel = () => $('#career-panel');

  // ---------- World data (all fictional) ----------
  const FIRST = ['Alex', 'Mateo', 'Luca', 'Noah', 'Kai', 'Ilya', 'Tomas', 'Andre', 'Felix', 'Hugo', 'Jonas', 'Emil', 'Sami',
    'Diego', 'Marco', 'Leon', 'Oskar', 'Theo', 'Arjun', 'Kenji', 'Yusuf', 'Nikolai', 'Pablo', 'Ravi', 'Sven', 'Bruno',
    'Callum', 'Dario', 'Elias', 'Farid', 'Gabriel', 'Henrik', 'Ivan', 'Jasper', 'Kofi', 'Lars', 'Milan', 'Nico', 'Omar',
    'Pedro', 'Quentin', 'Rowan', 'Stefan', 'Tariq', 'Ugo', 'Viktor', 'Wes', 'Xavier', 'Yann', 'Zane'];
  const LAST = ['Moreau', 'Lindqvist', 'Okafor', 'Petrov', 'Castellano', 'Ferreira', 'Kowalski', 'Haddad', 'Tanaka', 'Brandt',
    'Delacroix', 'Sorensen', 'Marchetti', 'Varga', 'Ibrahim', 'Duarte', 'Kovac', 'Laurent', 'Mendes', 'Nakamura',
    'Oliveira', 'Rossi', 'Schneider', 'Takahashi', 'Valdez', 'Weber', 'Yilmaz', 'Zielinski', 'Almeida', 'Bakker', 'Costa',
    'Dumont', 'Eriksen', 'Fischer', 'Gallo', 'Horvat', 'Iversen', 'Jansen', 'Kimura', 'Lopez', 'Moretti', 'Nilsson',
    'Ortega', 'Pavlov', 'Quiroga', 'Reyes', 'Silva', 'Toth', 'Ueda', 'Vidal', 'Wolff', 'Achterberg', 'Brennan', 'Cruz'];
  const CITIES = ['Porto Vela', 'Kingsbridge', 'Alder Bay', 'San Corvo', 'Northhaven', 'Bellmont', 'Eastvale', 'Riverton',
    'Calder', 'Westmoor', 'Pinecrest', 'Saltmarsh'];

  const TIERS = {
    challenger: { name: 'Challenger', rounds: 3, pts: [3, 8, 18, 40], cash: [600, 1200, 2400, 4500], minRank: Infinity, field: [110, 300] },
    t250: { name: 'Tour 250', rounds: 4, pts: [10, 25, 50, 100, 250], cash: [5000, 9000, 16000, 30000, 60000], minRank: 150, field: [30, 160] },
    t500: { name: 'Tour 500', rounds: 4, pts: [20, 45, 90, 180, 500], cash: [9000, 16000, 30000, 60000, 120000], minRank: 80, field: [12, 90] },
    masters: { name: 'Masters', rounds: 5, pts: [10, 45, 90, 180, 360, 1000], cash: [12000, 25000, 45000, 90000, 180000, 400000], minRank: 50, field: [1, 60] },
    major: { name: 'Major', rounds: 5, pts: [10, 70, 180, 360, 720, 2000], cash: [40000, 70000, 120000, 250000, 500000, 1500000], minRank: 100, field: [1, 110], bestOf: 3 },
  };

  // One season: a tour event each week (plus a Challenger every week).
  const SEASON = [
    { name: 'Harbour City Open', tier: 't250', surface: 'hard' },
    { name: 'Southern Cross Championships', tier: 'major', surface: 'hard' },
    { name: 'Desert Springs Masters', tier: 'masters', surface: 'hard' },
    { name: 'Bayview Open', tier: 't500', surface: 'hard' },
    { name: 'Red Valley Open', tier: 't250', surface: 'clay' },
    { name: 'Terracotta Masters', tier: 'masters', surface: 'clay' },
    { name: 'Terre Rouge Championships', tier: 'major', surface: 'clay' },
    { name: 'Meadowbank Grass Open', tier: 't250', surface: 'grass' },
    { name: 'Crown Lawn Championships', tier: 'major', surface: 'grass' },
    { name: 'Lakeside Open', tier: 't500', surface: 'hard' },
    { name: 'Northern Lights Masters', tier: 'masters', surface: 'hard' },
    { name: 'Metropolitan Championships', tier: 'major', surface: 'hard' },
  ];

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

  // ---------- Save / load ----------
  let save = null;
  let storageOk = true;
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      save = raw ? JSON.parse(raw) : null;
      if (save && save.v !== 1) save = null;
    } catch (e) {
      storageOk = false;
      save = null;
    }
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(save)); storageOk = true; } catch (e) { storageOk = false; }
  }
  function wipe() {
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    save = null;
  }

  // ---------- Rankings ----------
  function makeLadder(seedBase) {
    const rng = Looks.seeded(seedBase);
    const surfaces = ['hard', 'clay', 'grass', 'hard'];
    return Array.from({ length: 300 }, (_, i) => ({
      id: i + 1,
      pts: Math.max(4, Math.round(6000 * Math.pow(i + 1, -0.95) * (0.9 + rng() * 0.2))),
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
  function rankOfPoints(pts) { return 1 + save.ladder.filter((p) => p.pts > pts).length; }
  function rankOfId(id) {
    const me = save.ladder.find((p) => p.id === id);
    return 1 + save.ladder.filter((p) => p.pts > me.pts).length;
  }
  const myRank = () => rankOfPoints(save.player.points);
  // How strong an opponent plays, from their ranking.
  const rankSkill = (rank) => clamp(0.95 - 0.12 * Math.log(rank), 0.25, 0.92);

  // ---------- Events ----------
  function weekEvents() {
    const wk = SEASON[save.week];
    return [
      { ...wk },
      { name: `${CITIES[(save.week + save.season * 5) % CITIES.length]} Challenger`, tier: 'challenger', surface: wk.surface },
    ];
  }
  const canEnter = (ev) => myRank() <= TIERS[ev.tier].minRank;
  function roundName(roundsLeft) {
    return ['Final', 'Semifinal', 'Quarterfinal', 'Round of 16', 'Round of 32', 'Round of 64'][roundsLeft - 1] || 'First round';
  }

  function pickOpponent() {
    const cur = save.current, tier = TIERS[cur.tier];
    const [lo, hi] = tier.field;
    const t = tier.rounds > 1 ? cur.round / (tier.rounds - 1) : 1;
    const target = Math.round(hi + (lo - hi) * Math.pow(t, 1.3));
    const ladder = sortedLadder();
    const used = new Set(cur.opps);
    let best = null;
    for (let tries = 0; tries < 40 && !best; tries++) {
      // anyone from roughly 30% better-ranked than the target down to the target
      const r = clamp(Math.round(target * (0.68 + Math.random() * 0.34)) + Math.floor(Math.random() * 5) - 2, 1, ladder.length);
      const cand = ladder[r - 1];
      if (!used.has(cand.id)) best = cand;
    }
    if (!best) best = ladder.find((p) => !used.has(p.id));
    cur.opps.push(best.id);
    return best.id;
  }
  function currentOpponent() {
    const cur = save.current;
    if (cur.opps.length <= cur.round) pickOpponent();
    return cur.opps[cur.round];
  }

  function enterEvent(ev) {
    save.current = { ...ev, round: 0, opps: [], results: [] };
    persist();
    renderHub();
  }

  function advanceWeek() {
    save.week += 1;
    // Rival players' points drift a little each week.
    save.ladder.forEach((p) => { p.pts = Math.max(4, Math.round(p.pts * (0.97 + Math.random() * 0.065))); });
    if (save.week >= SEASON.length) {
      save.week = 0;
      save.season += 1;
      save.player.age += 1;
      if (save.player.age > 31) save.player.attr.speed = Math.max(20, save.player.attr.speed - 2);
    }
  }

  // ---------- Playing a match ----------
  function playMatch() {
    const cur = save.current, tier = TIERS[cur.tier], pl = save.player;
    const oppId = currentOpponent();
    const opp = profile(oppId);
    const lad = save.ladder.find((p) => p.id === oppId);
    const oppRank = rankOfId(oppId);
    let skill = rankSkill(oppRank) + (lad.pref === cur.surface ? 0.05 : 0);
    skill = clamp(skill, 0.22, 0.93);
    const oppLook = { ...opp.look };
    if (oppLook.shirt === pl.look.shirt) oppLook.shirt = pl.look.shirt === '#ef4444' ? '#f8fafc' : '#ef4444';
    const myShort = pl.name.length <= 12 ? pl.name : pl.name.split(' ').slice(-1)[0];
    const myCall = pl.name.split(' ').slice(-1)[0];
    persist();
    Game.start({
      surface: cur.surface,
      skill,
      ts: 1.0 + (pl.attr.speed / 100) * 0.35,
      setGames: save.settings.setGames,
      bestOf: tier.bestOf || 1,
      names: { short: [myShort, opp.last], call: [myCall, opp.last] },
      looks: [pl.look, oppLook],
      attr: pl.attr,
      title: `${cur.name} · ${roundName(tier.rounds - cur.round)}`,
      onEnd: (res) => afterMatch(res, opp, oppRank),
    });
  }

  function afterMatch(res, opp, oppRank) {
    const cur = save.current, tier = TIERS[cur.tier], pl = save.player;
    const rName = roundName(tier.rounds - cur.round);
    const rankBefore = myRank();
    pl.history.unshift({
      event: cur.name, round: rName, opp: opp.name, oppRank, score: res.setLine, won: res.won, retired: res.retired,
      season: save.season,
    });
    pl.history = pl.history.slice(0, 10);

    let headline, lines = [], eventOver = false, roundsWon;
    if (res.won) {
      pl.wins += 1;
      pl.sp += 2;
      lines.push('+2 skill points');
      cur.round += 1;
      if (cur.round >= tier.rounds) {
        eventOver = true;
        roundsWon = tier.rounds;
        headline = `🏆 Champion of the ${cur.name}!`;
        pl.titles.unshift({ name: cur.name, tier: cur.tier, season: save.season, surface: cur.surface });
        pl.sp += 3;
        lines.push('+3 bonus skill points for the title');
      } else {
        headline = `You beat ${opp.name}. You're into the ${roundName(tier.rounds - cur.round)}!`;
      }
    } else {
      pl.losses += 1;
      pl.sp += 1;
      lines.push('+1 skill point');
      eventOver = true;
      roundsWon = cur.round;
      headline = res.retired ? `You retired against ${opp.name} in the ${rName}.` : `${opp.name} knocks you out in the ${rName}.`;
    }

    if (eventOver) {
      const pts = tier.pts[roundsWon], cash = tier.cash[roundsWon];
      pl.points += pts;
      pl.money += cash;
      lines.unshift(`+${pts} ranking points`, `+${money(cash)} prize money`);
      save.current = null;
      advanceWeek();
    }
    const rankAfter = myRank();
    pl.bestRank = Math.min(pl.bestRank || 9999, rankAfter);
    persist();

    const rankLine = eventOver
      ? `Ranking: #${rankBefore} → <b>#${rankAfter}</b>${rankAfter < rankBefore ? ' ▲' : ''}`
      : '';
    renderResult(res, headline, lines, rankLine, !res.won || eventOver);
  }

  // ---------- Screens ----------
  function show() { Game.showPanel('career-panel'); }

  function open() {
    load();
    if (save) renderHub();
    else renderCreator();
  }

  function portraitCanvas(canvas, look, bg = true) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    if (bg) {
      const g = c.createRadialGradient(w / 2, h * 0.35, 4, w / 2, h * 0.5, h * 0.8);
      g.addColorStop(0, '#2a4566');
      g.addColorStop(1, '#13202f');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    Looks.drawPortrait(c, look, w / 2, h * 0.42, h * 0.92);
  }

  // ----- Player creator -----
  let draft = null;
  function renderCreator() {
    draft = draft || {
      name: '', age: 19, style: 'allround', setGames: 4,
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
      <p class="lead">Design your player, choose a playing style, and start at the bottom of the rankings.</p>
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
          ${row('Racket', sw('racket', Looks.RACKETS))}

          <div class="cr-section">Matches</div>
          ${row('Match length', seg('setGames', [[4, 'Quick sets (to 4)'], [6, 'Full sets (to 6)']], draft.setGames, 'draft'))}
          <p class="cr-hint">Majors are best of 3 sets.</p>
        </div>
      </div>
      <p class="cr-error" id="cr-error"></p>
      <button class="primary" id="cr-start">Start career</button>`;
    show();
    wireHome();

    const redraw = () => {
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
      if (box.dataset.key === 'setGames') v = +v;
      if (box.dataset.target === 'draft') draft[box.dataset.key] = v;
      else draft.look[box.dataset.key] = v;
      $$('button', box).forEach((x) => x.classList.toggle('on', x === b));
      redraw();
    }));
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

  function createCareer(d) {
    const seedBase = Math.floor(Math.random() * 1e9);
    save = {
      v: 1,
      seedBase,
      season: 1,
      week: 0,
      settings: { setGames: d.setGames },
      ladder: makeLadder(seedBase),
      current: null,
      player: {
        name: d.name, age: d.age, style: d.style, look: d.look,
        attr: styleAttrs(d.style, d.age),
        sp: 0, money: 0, points: 15, wins: 0, losses: 0, titles: [], history: [], bestRank: 9999,
      },
    };
    save.player.bestRank = myRank();
    draft = null;
    persist();
    renderHub(true);
  }

  // ----- Career hub -----
  let retireArmed = false;
  function renderHub(fresh = false) {
    const pl = save.player, rank = myRank(), cur = save.current;
    retireArmed = false;

    let main;
    if (cur) {
      const tier = TIERS[cur.tier];
      const oppId = currentOpponent();
      const opp = profile(oppId), oppRank = rankOfId(oppId);
      const lad = save.ladder.find((p) => p.id === oppId);
      const roundsLeft = tier.rounds - cur.round;
      const bracket = Array.from({ length: tier.rounds }, (_, i) => {
        const name = roundName(tier.rounds - i);
        const state = i < cur.round ? 'done' : i === cur.round ? 'now' : '';
        return `<li class="${state}">${i < cur.round ? '✓ ' : ''}${name}</li>`;
      }).join('');
      const secs = Game.decisionTime(1.0 + (pl.attr.speed / 100) * 0.35, cur.surface);
      main = `
        <div class="ev-head">
          <div>
            <h3>${esc(cur.name)}</h3>
            <div class="ev-tags"><span class="surface-tag ${cur.surface}">${SURF_NAME[cur.surface]}</span><span class="tier-tag">${tier.name}</span></div>
          </div>
        </div>
        <ol class="bracket">${bracket}</ol>
        <div class="opp-card">
          <canvas class="portrait small" id="opp-portrait"></canvas>
          <div>
            <div class="muted">${roundName(roundsLeft)} opponent</div>
            <div class="opp-name">${esc(opp.name)}</div>
            <div class="muted">World #${oppRank}${lad.pref === cur.surface ? ` · loves ${SURF_NAME[cur.surface].toLowerCase()} courts` : ''}</div>
          </div>
        </div>
        <p class="muted small-print">About ${secs.toFixed(1)}s to choose each shot here. ${tier.bestOf === 3 ? 'Best of 3 sets.' : 'One set.'}</p>
        <button class="primary" id="play-btn">Play ${roundName(roundsLeft)}</button>`;
    } else {
      const evs = weekEvents();
      const cards = evs.map((ev, i) => {
        const tier = TIERS[ev.tier], ok = canEnter(ev);
        return `
          <div class="ev-card${ok ? '' : ' locked'}">
            <div class="ev-name">${esc(ev.name)}</div>
            <div class="ev-tags"><span class="surface-tag ${ev.surface}">${SURF_NAME[ev.surface]}</span><span class="tier-tag">${tier.name}</span></div>
            <div class="muted">${tier.rounds} rounds · winner gets ${tier.pts[tier.rounds]} pts and ${money(tier.cash[tier.rounds])}</div>
            ${ok ? `<button class="primary small" data-enter="${i}">Enter</button>`
              : `<div class="lock-note">Needs a top-${tier.minRank} ranking</div>`}
          </div>`;
      }).join('');
      main = `
        <h3>This week</h3>
        <div class="ev-list">${cards}</div>
        <button class="ghost small" id="rest-btn">Rest this week</button>`;
    }

    const attrRows = ATTRS.map(([k, n, d]) => `
      <div class="attr-row" title="${esc(d)}">
        <span class="attr-name">${n}</span>
        <span class="attr-bar"><i style="width:${pl.attr[k]}%"></i></span>
        <b class="attr-val">${pl.attr[k]}</b>
        <button class="plus" data-train="${k}" ${pl.sp > 0 && pl.attr[k] < 99 ? '' : 'disabled'} aria-label="Train ${n}">+</button>
      </div>`).join('');

    const hist = pl.history.length
      ? pl.history.map((h) => `<li><span class="${h.won ? 'w' : 'l'}">${h.won ? 'W' : 'L'}</span> ${esc(h.round)}, ${esc(h.event)} vs ${esc(h.opp)} (#${h.oppRank}) <span class="muted">${esc(h.score)}${h.retired ? ' ret.' : ''}</span></li>`).join('')
      : '<li class="muted">No matches yet.</li>';
    const titles = pl.titles.length
      ? pl.titles.map((t) => `<li>🏆 ${esc(t.name)} <span class="muted">(${TIERS[t.tier].name}, season ${t.season})</span></li>`).join('')
      : '<li class="muted">No titles yet.</li>';

    panel().innerHTML = `
      <div class="career-top">
        <button class="back-link" data-home>← Main menu</button>
        <span class="muted">Season ${save.season} · Week ${save.week + 1} of ${SEASON.length}</span>
      </div>
      ${fresh ? `<div class="welcome">Welcome to the tour, <b>${esc(pl.name)}</b>! You start at world #${rank}. Win Challengers to earn ranking points and unlock bigger events.</div>` : ''}
      ${storageOk ? '' : '<div class="welcome warn">This browser is blocking storage, so your career won\'t be saved when you close the page.</div>'}
      <div class="career-grid">
        <section class="card player-card">
          <canvas class="portrait" id="me-portrait"></canvas>
          <h2>${esc(pl.name)}</h2>
          <div class="muted">Age ${pl.age} · ${STYLES[pl.style].name}</div>
          <div class="stat-grid">
            <div><span>World rank</span><b>#${rank}</b></div>
            <div><span>Best rank</span><b>#${pl.bestRank}</b></div>
            <div><span>Points</span><b>${pl.points.toLocaleString('en-US')}</b></div>
            <div><span>Prize money</span><b>${money(pl.money)}</b></div>
            <div><span>Win–loss</span><b>${pl.wins}–${pl.losses}</b></div>
            <div><span>Titles</span><b>${pl.titles.length}</b></div>
          </div>
        </section>
        <section class="card">${main}</section>
      </div>
      <section class="card">
        <div class="card-head"><h3>Training</h3><span class="sp">${pl.sp} skill point${pl.sp === 1 ? '' : 's'} to spend</span></div>
        <p class="muted small-print">Each point adds +2. You earn points by playing: 2 per win, 1 per loss, 3 extra per title.</p>
        <div class="attrs">${attrRows}</div>
      </section>
      <div class="career-grid">
        <section class="card"><h3>Recent results</h3><ul class="hist">${hist}</ul></section>
        <section class="card"><h3>Titles</h3><ul class="hist">${titles}</ul></section>
      </div>
      <div class="career-foot">
        <button class="ghost danger small" id="retire-btn">Retire and delete career</button>
      </div>`;
    show();
    wireHome();

    requestAnimationFrame(() => {
      portraitCanvas($('#me-portrait'), pl.look);
      if (cur) {
        const opp = profile(currentOpponent());
        portraitCanvas($('#opp-portrait'), opp.look);
        Game.setIdleLooks(pl.look, opp.look);
      } else {
        Game.setIdleLooks(pl.look, Looks.randomLook(Looks.seeded(save.week + 99)));
      }
    });

    const play = $('#play-btn');
    if (play) play.addEventListener('click', playMatch);
    $$('[data-enter]', panel()).forEach((b) => b.addEventListener('click', () => enterEvent(weekEvents()[+b.dataset.enter])));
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

  function renderResult(res, headline, lines, rankLine) {
    panel().innerHTML = `
      <h2>${res.won ? '' : ''}${headline}</h2>
      <p class="lead">Score: ${esc(res.setLine)} · Longest rally: ${res.longest} shots</p>
      ${res.statsHtml}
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
      ? `Continue as ${save.player.name} · World #${myRank()} · Season ${save.season}`
      : 'Create your own player and climb the pro rankings, one tournament at a time.';
  }
  updateHomeButton();

  return { open };
})();
