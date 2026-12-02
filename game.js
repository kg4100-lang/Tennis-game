(() => {
  'use strict';

  // ---------- Court geometry (metres) ----------
  // y = 0 is your baseline (near camera), y = L is the CPU's baseline.
  const L = 23.77, HALF = L / 2, SW = 4.115, DW = 5.485, SVC = 6.40;

  // ---------- Camera / projection ----------
  const W = 900, H = 580, F = 1000, D0 = 16, CAMH = 8, HZ = 18, CX = W / 2;
  const proj = (x, y, z = 0) => {
    const s = F / (y + D0);
    return { x: CX + x * s, y: HZ + (CAMH - z) * s, s };
  };

  const canvas = document.getElementById('court');
  const ctx = canvas.getContext('2d');
  let DPR = 1;
  let standsCache = null;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const changed = dpr !== DPR;
    DPR = dpr;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (changed) standsCache = null;
  }
  resize();
  window.addEventListener('resize', resize);

  // ---------- Helpers ----------
  const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const DIFFS = {
    easy:   { ts: 1.45, skill: 0.3 },
    medium: { ts: 1.15, skill: 0.6 },
    hard:   { ts: 0.95, skill: 0.88 },
  };
  const LENGTHS = {
    quick: { setGames: 4, bestOf: 1 },
    set:   { setGames: 6, bestOf: 1 },
    bo3:   { setGames: 6, bestOf: 3 },
  };

  // Court surfaces: look + how the ball behaves.
  // Real courts differ mostly in what happens at the bounce. Clay grips the
  // ball, so it loses a lot of speed and sits up. Grass is slick, so the ball
  // skids through low and keeps its pace. Hard courts sit in between. The
  // ball's time in the air changes a little (heavier, fluffed-up balls on
  // clay), but after the bounce it changes a lot.
  //  air    – multiplies flight time from the hit to the bounce
  //  after  – multiplies flight time from the bounce to the hitter
  //  bounce – multiplies bounce height
  //  pace   – pressure added to drives and serves
  //  slice / drop – pressure / winner chance added to those shots
  //  ace    – multiplies ace chance
  //  label  – court pace name shown on the menu
  const SURFACES = {
    hard: {
      name: 'Hard court', label: 'Medium pace', air: 1.0, after: 1.0, bounce: 1.0, pace: 0, slice: 0, drop: 0, ace: 1,
      desc: 'True, predictable bounce in the middle of the speed range. No style is favoured.',
      surround: '#2b6a5c', runoff: '#337a6a', outer: '#2f5f9e', inner: '#3168ad', wall: '#123a5a',
      mark: [20, 30, 45], markLife: 2.5,
    },
    clay: {
      name: 'Clay court', label: 'Slow', air: 1.08, after: 1.95, bounce: 1.4, pace: -0.08, slice: -0.04, drop: 0.09, ace: 0.45,
      desc: 'The ball grips, slows right down and kicks up high. Long rallies, few aces, and drop shots work well. Ball marks stay on the court.',
      surround: '#7e4426', runoff: '#b2603b', outer: '#b2603b', inner: '#bb6741', wall: '#1f4d33',
      mark: [110, 50, 25], markLife: 7,
    },
    grass: {
      name: 'Grass court', label: 'Fast', air: 0.94, after: 0.45, bounce: 0.6, pace: 0.07, slice: 0.09, drop: 0.02, ace: 1.8,
      desc: 'The ball skids through low and fast. Big serves and low slices are deadly, and rallies are short.',
      surround: '#2c5e2f', runoff: '#4a8a3b', outer: '#4a8a3b', inner: '#4a8a3b', wall: '#1d3b2a',
      stripe: '#58993f', mark: [35, 70, 25], markLife: 3,
    },
  };

  const SERVES = {
    flat:  { fault: 0.34, pr: 0.74, x: 0.45, peak: 0.25, speed: 1.0,  ace: 0.11, name: 'flat serve' },
    slice: { fault: 0.22, pr: 0.6,  x: 3.45, peak: 0.45, speed: 1.12, ace: 0.07, name: 'slice serve' },
    kick:  { fault: 0.08, pr: 0.36, x: 2.0,  peak: 1.0,  speed: 1.3,  ace: 0.01, name: 'kick serve' },
  };

  // ---------- State ----------
  const Looks = window.CourtsideLooks;
  const mkPlayer = (look) => ({
    x: 0, y: 0, tx: 0, ty: 0, v: 4, swing: 0, side: 'fh', phase: 0, moving: 0, look,
  });
  const quickCpuLook = () => ({ ...Looks.randomLook(), shirt: '#ef5b4c', shorts: '#7f1d1d' });
  const QUICK_NAMES = { short: ['You', 'CPU'], call: ['You', 'CPU'] };

  const S = {
    mode: 'menu',
    settings: { diff: 'medium', length: 'quick', surface: 'hard' },
    ts: 1.15, skill: 0.6, setGames: 4, bestOf: 1,
    surf: SURFACES.hard,
    umpire: { x: -(DW + 1.5), y: HALF, say: null },
    judges: [
      { x: -6.5, y: 1.6 }, { x: 6.5, y: 1.6 },
      { x: -6.6, y: L - 1.6 }, { x: 6.6, y: L - 1.6 },
      { x: -2.6, y: L + 3.4 }, { x: 2.6, y: L + 3.4 },
    ].map((j) => ({ ...j, call: null })),
    time: 0,
    P: mkPlayer(Looks.defaultLook()),
    A: mkPlayer(quickCpuLook()),
    names: QUICK_NAMES,
    attr: null,      // your skills in career mode (null in quick matches)
    onEnd: null,     // career callback when a match finishes
    title: '',
    ball: { x: 0, y: 0, z: 1, visible: false },
    segs: [], marks: [], timers: [], flash: null,
    score: null,
    server: 0,
    serveNum: 1,
    decision: null,
    incoming: null,
    aim: 'center',
    aiOOP: false, playerOOP: false,
    rally: 0,
    stats: null,
  };
  const P = S.P, A = S.A;
  window.__courtside = S; // handy for debugging in the console

  // ---------- Stadium bowl ----------
  // The stands follow a rounded-rectangle ring around the court and rise
  // row by row. Only the part in front of the camera is built; the stands
  // behind the camera wrap off the bottom-left and bottom-right edges.
  const ROWS = 15, ROW_DEPTH = 0.85, ROW_RISE = 0.62, WALL_H = 1.0, NEAR_CUT = -6;
  const ringPt = (r, th, z) => {
    const a = 10.6 + r, b = HALF + 7.6 + r;
    const c = Math.cos(th), s = Math.sin(th);
    return { x: a * Math.sign(c) * Math.sqrt(Math.abs(c)), y: HALF + b * Math.sign(s) * Math.sqrt(Math.abs(s)), z };
  };
  // Angles from the near side, round the far end, back to the near side.
  const RING_STEPS = 260;
  const ringAngles = Array.from({ length: RING_STEPS + 1 }, (_, i) => -Math.PI / 2 + (i / RING_STEPS) * Math.PI * 2);
  const rowZ = (k) => WALL_H + k * ROW_RISE;

  function quadPath(path, pts) {
    const p = pts.map((q) => proj(q.x, q.y, q.z));
    path.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length; i++) path.lineTo(p[i].x, p[i].y);
    path.closePath();
  }

  const stadium = (() => {
    const rows = [];
    for (let k = 0; k < ROWS; k++) {
      const riser = new Path2D(), seatA = new Path2D(), seatB = new Path2D();
      const r0 = k * ROW_DEPTH, r1 = r0 + ROW_DEPTH, z = rowZ(k), zPrev = k ? rowZ(k - 1) : WALL_H;
      for (let i = 0; i < RING_STEPS; i++) {
        const t0 = ringAngles[i], t1 = ringAngles[i + 1];
        const a0 = ringPt(r0, t0, z), a1 = ringPt(r0, t1, z);
        if (a0.y < NEAR_CUT || a1.y < NEAR_CUT) continue;
        if (k) quadPath(riser, [ringPt(r0, t0, zPrev), ringPt(r0, t1, zPrev), a1, a0]);
        const section = Math.floor(((t0 + Math.PI / 2) / (Math.PI * 2)) * 22) % 2;
        quadPath(section ? seatA : seatB, [a0, a1, ringPt(r1, t1, z), ringPt(r1, t0, z)]);
      }
      // fans on this row
      const fans = [];
      const rm = r0 + ROW_DEPTH * 0.45;
      let prev = ringPt(rm, ringAngles[0], z), acc = 0;
      for (let i = 1; i <= RING_STEPS * 4; i++) {
        const th = -Math.PI / 2 + (i / (RING_STEPS * 4)) * Math.PI * 2;
        const q = ringPt(rm, th, z);
        acc += Math.hypot(q.x - prev.x, q.y - prev.y);
        prev = q;
        if (acc < 0.62) continue;
        acc = 0;
        if (q.y < NEAR_CUT + 1 || Math.random() > 0.87) continue;
        const p = proj(q.x, q.y, q.z);
        if (p.x < -40 || p.x > W + 40 || p.y < -20) continue;
        fans.push({
          x: p.x, y: p.y, s: p.s,
          ph: Math.random() * Math.PI * 2,
          ex: Math.random(),
          shirt: pick(['#d94b3d', '#2f7fc1', '#e2b53a', '#e9edf1', '#3bb273', '#8e5cb5', '#3b4a5c', '#e07b39', '#f2f2f2', '#1f2937', '#c2410c', '#0f766e']),
          skin: pick(['#f1d3b8', '#d9a77f', '#8d5b3c', '#e8c39e', '#5b3a29', '#c68863']),
          hat: Math.random() < 0.15 ? pick(['#f5f5f5', '#1f2937', '#dc2626', '#facc15']) : null,
        });
      }
      rows.push({ riser, seatA, seatB, fans });
    }
    const wall = new Path2D(), wallTop = new Path2D(), floor = new Path2D();
    const floorPts = [];
    for (let i = 0; i < RING_STEPS; i++) {
      const t0 = ringAngles[i], t1 = ringAngles[i + 1];
      const b0 = ringPt(0, t0, 0), b1 = ringPt(0, t1, 0);
      if (b0.y < NEAR_CUT || b1.y < NEAR_CUT) continue;
      quadPath(wall, [b0, b1, ringPt(0, t1, WALL_H), ringPt(0, t0, WALL_H)]);
      const p0 = proj(b0.x, b0.y, WALL_H), p1 = proj(b1.x, b1.y, WALL_H);
      wallTop.moveTo(p0.x, p0.y); wallTop.lineTo(p1.x, p1.y);
      floorPts.push(proj(b0.x, b0.y, 0));
    }
    floorPts.forEach((p, i) => (i ? floor.lineTo(p.x, p.y) : floor.moveTo(p.x, p.y)));
    floor.lineTo(W + 200, H + 200);
    floor.lineTo(-200, H + 200);
    floor.closePath();
    return { rows, wall, wallTop, floor };
  })();

  function drawFan(c, f, jump) {
    const s = f.s;
    const bob = jump > 0 && f.ex < 0.35 + jump * 0.65 ? jump * Math.abs(Math.sin(S.time * 9 + f.ph)) : 0;
    const y = f.y - bob * s * 0.25;
    c.fillStyle = f.shirt;
    c.fillRect(f.x - 0.19 * s, y - 0.56 * s, 0.38 * s, 0.56 * s);
    c.fillStyle = f.skin;
    if (s < 9) { c.fillRect(f.x - 0.1 * s, y - 0.8 * s, 0.2 * s, 0.2 * s); return; }
    c.beginPath(); c.arc(f.x, y - 0.7 * s, 0.12 * s, 0, Math.PI * 2); c.fill();
    if (f.hat) { c.fillStyle = f.hat; c.fillRect(f.x - 0.13 * s, y - 0.84 * s, 0.26 * s, 0.07 * s); }
    if (bob > 0.15) {
      // arms up while cheering
      c.strokeStyle = f.skin;
      c.lineWidth = Math.max(1, 0.06 * s);
      c.beginPath();
      c.moveTo(f.x - 0.17 * s, y - 0.5 * s); c.lineTo(f.x - 0.28 * s, y - 0.95 * s);
      c.moveTo(f.x + 0.17 * s, y - 0.5 * s); c.lineTo(f.x + 0.28 * s, y - 0.95 * s);
      c.stroke();
    }
  }

  function drawStands(c, jump) {
    for (let k = ROWS - 1; k >= 0; k--) {
      const row = stadium.rows[k];
      const shade = 1 - k / (ROWS * 2.2);
      c.fillStyle = `rgb(${Math.round(22 * shade)},${Math.round(30 * shade)},${Math.round(42 * shade)})`;
      c.fill(row.riser);
      c.fillStyle = `rgb(${Math.round(38 * shade)},${Math.round(56 * shade)},${Math.round(82 * shade)})`;
      c.fill(row.seatA);
      c.fillStyle = `rgb(${Math.round(46 * shade)},${Math.round(66 * shade)},${Math.round(96 * shade)})`;
      c.fill(row.seatB);
      row.fans.forEach((f) => drawFan(c, f, jump));
    }
  }

  // The resting crowd is drawn once into an offscreen canvas; while fans
  // are cheering it is drawn live so they can jump.
  function getStandsCache() {
    if (standsCache) return standsCache;
    const c = document.createElement('canvas');
    c.width = W * DPR;
    c.height = H * DPR;
    const cx = c.getContext('2d');
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawStands(cx, 0);
    standsCache = c;
    return c;
  }

  function cheerLevel() {
    const ch = S.cheer;
    if (!ch) return 0;
    const t = ch.age / ch.dur;
    if (t >= 1) return 0;
    return ch.power * (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9);
  }

  // ---------- Crowd sound (synthesised with Web Audio, no files needed) ----------
  const Sound = {
    ctx: null,
    noise: null,
    enabled: true,
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        const len = this.ctx.sampleRate * 2;
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    // Crowd roar plus lots of individual claps.
    applause(power = 1, dur = 2.4) {
      if (!this.enabled) return;
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const master = ac.createGain();
      master.gain.value = 0.55;
      master.connect(ac.destination);

      const roar = ac.createBufferSource();
      roar.buffer = this.noise;
      roar.loop = true;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 650; bp.Q.value = 0.7;
      const rg = ac.createGain();
      rg.gain.setValueAtTime(0.0001, now);
      rg.gain.exponentialRampToValueAtTime(0.25 * power + 0.02, now + 0.2);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      roar.connect(bp).connect(rg).connect(master);
      roar.start(now);
      roar.stop(now + dur + 0.05);

      const claps = Math.round(45 * power * dur);
      for (let i = 0; i < claps; i++) {
        const t = now + Math.pow(Math.random(), 1.4) * dur * 0.9;
        const src = ac.createBufferSource();
        src.buffer = this.noise;
        const f = ac.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 1800; f.Q.value = 1.2;
        const g = ac.createGain();
        const fade = 1 - (t - now) / dur;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.06 + 0.12 * fade * Math.random(), t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        src.connect(f).connect(g).connect(master);
        src.start(t, Math.random() * 1.8, 0.06);
      }
    },
    // A disappointed "ohh" for a missed shot.
    groan() {
      if (!this.enabled) return;
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const src = ac.createBufferSource();
      src.buffer = this.noise; src.loop = true;
      const f = ac.createBiquadFilter();
      f.type = 'bandpass'; f.Q.value = 2.5;
      f.frequency.setValueAtTime(520, now);
      f.frequency.exponentialRampToValueAtTime(260, now + 0.9);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.22, now + 0.15);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
      src.connect(f).connect(g).connect(ac.destination);
      src.start(now);
      src.stop(now + 1.05);
    },
  };
  try {
    const saved = localStorage.getItem('courtside-sound');
    if (saved === 'off') Sound.enabled = false;
  } catch (e) { /* storage unavailable: keep default */ }

  // ---------- Timers ----------
  function later(ms, fn) { S.timers.push({ t: S.time + ms / 1000, fn }); }

  // ---------- Ball flight ----------
  function addSeg(from, to, dur, peak, cb) {
    S.segs.push({
      from: { x: from.x, y: from.y, z: from.z || 0 },
      to: { x: to.x, y: to.y, z: to.z || 0 },
      dur: Math.max(0.05, dur), peak, t: 0, cb,
    });
  }
  function mark(p) { S.marks.push({ x: p.x, y: p.y, age: 0 }); }

  function moveTo(e, x, y, t) {
    e.tx = x; e.ty = y;
    const d = Math.hypot(x - e.x, y - e.y);
    e.v = Math.max(2.2, d / Math.max(t, 0.08));
  }
  function place(e, x, y) { e.x = e.tx = x; e.y = e.ty = y; e.v = 4; }

  function flash(text, color = '#ffffff') { S.flash = { text, color, age: 0 }; }

  // ---------- Officials ----------
  function umpireSay(text, dur = 2.4) { S.umpire.say = { text, age: 0, dur }; }
  function callLine(x, y, text) {
    let best = null, bd = Infinity;
    S.judges.forEach((j) => {
      const d = Math.hypot(j.x - x, j.y - y);
      if (d < bd) { bd = d; best = j; }
    });
    if (best) best.call = { text, age: 0, dur: 1.6 };
  }

  function scoreCall(w, ev) {
    const name = (i) => S.names.call[i];
    const sc = S.score;
    if (ev === 'match') return `Game, set and match: ${name(w)}`;
    if (ev === 'set') return `Game and set: ${name(w)}`;
    if (ev === 'tiebreak') return `Game ${name(w)}. ${S.setGames} games all, tiebreak`;
    if (ev === 'game') {
      const g = sc.games;
      const lead = g[0] === g[1] ? `${g[0]} games all`
        : g[0] > g[1] ? `${name(0)} ${name(0) === 'You' ? 'lead' : 'leads'} ${g[0]}–${g[1]}` : `${name(1)} leads ${g[1]}–${g[0]}`;
      return `Game ${name(w)}. ${lead}`;
    }
    const [a, b] = sc.points;
    if (sc.tiebreak) return a === b ? `${a} all` : `${Math.max(a, b)}–${Math.min(a, b)} ${name(a > b ? 0 : 1)}`;
    const words = ['Love', 'Fifteen', 'Thirty', 'Forty'];
    if (a >= 3 && b >= 3) return a === b ? 'Deuce' : `Advantage ${name(a > b ? 0 : 1)}`;
    if (a === b) return `${words[a]} all`;
    const srv = currentServer();
    return `${words[sc.points[srv]]}–${words[sc.points[1 - srv]]}`;
  }

  // ---------- Score ----------
  function newScore() {
    return { points: [0, 0], games: [0, 0], sets: [], setsWon: [0, 0], tiebreak: false, tbStart: 0 };
  }
  const newStats = () => [0, 1].map(() => ({ winners: 0, errors: 0, aces: 0, df: 0, points: 0 }));

  function currentServer() {
    const sc = S.score;
    if (!sc.tiebreak) return S.server;
    const n = sc.points[0] + sc.points[1];
    return Math.floor((n + 1) / 2) % 2 === 0 ? sc.tbStart : 1 - sc.tbStart;
  }
  const isDeuceSide = () => (S.score.points[0] + S.score.points[1]) % 2 === 0;

  function awardPoint(w) {
    const sc = S.score, o = 1 - w;
    sc.points[w]++;
    S.stats[w].points++;
    const target = sc.tiebreak ? 7 : 4;
    if (sc.points[w] >= target && sc.points[w] - sc.points[o] >= 2) return winGame(w);
    return null;
  }
  function winGame(w) {
    const sc = S.score, G = S.setGames;
    const wasTB = sc.tiebreak;
    sc.games[w]++;
    sc.points = [0, 0];
    if (wasTB) {
      S.server = 1 - sc.tbStart;
      sc.tiebreak = false;
      return winSet(w);
    }
    S.server = 1 - S.server;
    const g = sc.games;
    if (g[w] >= G && g[w] - g[1 - w] >= 2) return winSet(w);
    if (g[0] === G && g[1] === G) { sc.tiebreak = true; sc.tbStart = S.server; return 'tiebreak'; }
    return 'game';
  }
  function winSet(w) {
    const sc = S.score;
    sc.sets.push([...sc.games]);
    sc.setsWon[w]++;
    sc.games = [0, 0];
    const need = Math.ceil(S.bestOf / 2); // best of 1, 3 or 5 sets
    return sc.setsWon[w] >= need ? 'match' : 'set';
  }

  function pointLabel(i) {
    const sc = S.score;
    if (sc.tiebreak) return String(sc.points[i]);
    const [a, b] = sc.points;
    if (a >= 3 && b >= 3) {
      if (a === b) return '40';
      const leader = a > b ? 0 : 1;
      return leader === i ? 'AD' : '40';
    }
    return ['0', '15', '30', '40'][sc.points[i]];
  }

  function renderScore() {
    const sc = S.score;
    const srv = S.mode === 'menu' || !sc ? -1 : currentServer();
    [['#row-player', 0], ['#row-ai', 1]].forEach(([sel, i]) => {
      const row = $(sel);
      row.querySelectorAll('td:not(.srv):not(.name)').forEach((td) => td.remove());
      row.querySelector('.srv').classList.toggle('on', srv === i);
      const nameCell = row.querySelector('.name');
      nameCell.innerHTML = '';
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = (i === 0 ? P : A).look.shirt;
      nameCell.append(sw, S.names.short[i]);
      if (!sc) return;
      sc.sets.forEach((set) => {
        const td = document.createElement('td');
        td.className = 'set';
        td.textContent = set[i];
        if (set[i] > set[1 - i]) td.style.color = 'var(--text)';
        row.appendChild(td);
      });
      if (S.mode !== 'over') {
        const g = document.createElement('td');
        g.className = 'games';
        g.textContent = sc.games[i];
        row.appendChild(g);
        const p = document.createElement('td');
        p.className = 'pts';
        p.textContent = pointLabel(i);
        row.appendChild(p);
      }
    });
  }

  // ---------- UI ----------
  const msgEl = $('#message');
  const timerFill = $('#timer-fill');
  function say(html) { msgEl.innerHTML = html; }

  function setIncoming(inc) {
    const fill = $('#incoming-fill'), label = $('#incoming-label');
    if (!inc) { fill.style.width = '0'; label.textContent = '—'; return; }
    const p = inc.pressure;
    fill.style.width = `${Math.round(p * 100)}%`;
    let txt, col;
    if (inc.kind === 'drop') { txt = 'Drop!'; col = 'var(--warn)'; }
    else if (p < 0.38) { txt = 'Soft'; col = 'var(--good)'; }
    else if (p < 0.62) { txt = 'Medium'; col = 'var(--warn)'; }
    else { txt = 'Heavy'; col = 'var(--bad)'; }
    fill.style.background = col;
    label.textContent = txt;
  }

  function updateButtons() {
    const d = S.decision;
    $$('.shot-row .shot').forEach((b) => {
      const shot = b.dataset.shot;
      let enabled = false;
      if (d && !d.choice) {
        enabled = shot === 'slice' || shot === 'drop' ||
          (shot === 'forehand' && d.side === 'fh') || (shot === 'backhand' && d.side === 'bh');
      }
      b.disabled = !enabled && !(d && d.choice === shot);
      b.classList.toggle('live', !!(d && !d.choice && enabled && (shot === 'forehand' || shot === 'backhand')));
      b.classList.toggle('chosen', !!(d && d.choice === shot));
      if (shot === 'slice') {
        b.querySelector('.t').textContent = d ? (d.side === 'fh' ? 'Forehand slice' : 'Backhand slice') : 'Slice';
      }
    });
    $('#serve-row').classList.toggle('hidden', S.mode !== 'playerServe');
    $('#serve-label').textContent = S.serveNum === 1 ? '1st serve' : '2nd serve';
    if (S.mode !== 'playerServe' && !d) timerFill.style.width = '0';
  }

  function setAim(a) {
    S.aim = a;
    $$('#aim button').forEach((b) => b.classList.toggle('on', b.dataset.aim === a));
  }

  function updateRally() {
    $('#rally').textContent = S.rally > 1 ? `Rally: ${S.rally} shots` : '';
  }

  // ---------- Point flow ----------
  // Opponent's short name, for commentary.
  const OPP = () => S.names.short[1];
  // Your career skill in one area as -0.5 … +0.5 (0 in quick matches).
  const skillMod = (k) => (S.attr ? (S.attr[k] - 50) / 100 : 0);

  // cfg (career mode): { surface, skill, ts, setGames, bestOf, names, looks, attr, title, onEnd }
  function startMatch(cfg) {
    if (cfg) {
      S.surf = SURFACES[cfg.surface];
      S.ts = cfg.ts; S.skill = cfg.skill; S.setGames = cfg.setGames; S.bestOf = cfg.bestOf;
      S.names = cfg.names;
      P.look = cfg.looks[0];
      A.look = cfg.looks[1];
      S.attr = cfg.attr;
      S.onEnd = cfg.onEnd;
      S.title = cfg.title || '';
    } else {
      const d = DIFFS[S.settings.diff], l = LENGTHS[S.settings.length];
      S.surf = SURFACES[S.settings.surface];
      S.ts = d.ts; S.skill = d.skill; S.setGames = l.setGames; S.bestOf = l.bestOf;
      S.names = QUICK_NAMES;
      P.look = Looks.defaultLook();
      A.look = quickCpuLook();
      S.attr = null;
      S.onEnd = null;
      S.title = '';
    }
    const surfKey = Object.keys(SURFACES).find((k) => SURFACES[k] === S.surf);
    const tag = $('#surface-tag');
    tag.textContent = `${S.surf.name} · ${S.surf.label}`;
    tag.className = `surface-tag ${surfKey}`;
    $('#match-title').textContent = S.title;
    $('#quit-btn').hidden = false;
    umpireSay('Ready… play!', 2);
    S.score = newScore();
    S.stats = newStats();
    S.longest = 0;
    S.server = 0;
    S.timers = []; S.segs = []; S.marks = [];
    S.cheer = null;
    $('#overlay').classList.add('hidden');
    startPoint();
  }

  // ---------- Menus ----------
  function showPanel(id) {
    S.mode = 'menu';
    S.timers = []; S.segs = []; S.decision = null;
    $('#quit-btn').hidden = true;
    updateButtons();
    $('#overlay').classList.remove('hidden');
    $$('#overlay > .panel').forEach((p) => p.classList.toggle('hidden', p.id !== id));
    $('#overlay').scrollTop = 0;
  }

  function startPoint() {
    S.segs = [];
    S.decision = null;
    S.incoming = null;
    S.rally = 0;
    S.aiOOP = S.playerOOP = false;
    S.serveNum = 1;
    setIncoming(null);
    setupServe();
  }

  function setupServe() {
    S.segs = [];
    S.decision = null;
    const srv = currentServer();
    const deuce = isDeuceSide();
    if (srv === 0) {
      place(P, deuce ? 0.8 : -0.8, -0.5);
      place(A, deuce ? -2.7 : 2.7, L + 0.9);
    } else {
      place(A, deuce ? -0.8 : 0.8, L + 0.5);
      place(P, deuce ? 2.7 : -2.7, -0.9);
    }
    const s = srv === 0 ? P : A;
    S.ball = { x: s.x + (srv === 0 ? 0.35 : -0.35), y: s.y, z: 1.0, visible: true };
    updateRally();
    renderScore();
    const tag = S.score.tiebreak ? 'Tiebreak' : (deuce ? 'Deuce court' : 'Ad court');
    if (srv === 0) {
      S.mode = 'playerServe';
      say(`${S.serveNum === 1 ? 'Your serve' : 'Second serve'} (${tag}). Pick a serve.`);
    } else {
      S.mode = 'aiServe';
      say(`${OPP()} to serve${S.serveNum === 2 ? ' (second serve)' : ''}. Get ready to return. (${tag})`);
      later(950, aiServe);
    }
    updateButtons();
  }

  function aiServe() {
    if (S.mode !== 'aiServe') return;
    let kind;
    if (S.serveNum === 1) { const r = Math.random(); kind = r < 0.45 ? 'flat' : r < 0.8 ? 'slice' : 'kick'; }
    else kind = Math.random() < 0.8 ? 'kick' : 'slice';
    serve(1, kind);
  }

  function serve(srv, kind) {
    S.mode = 'rally';
    updateButtons();
    const sp = SERVES[kind];
    const deuce = isDeuceSide();
    const hitter = srv === 0 ? P : A;
    hitter.swing = 1;
    hitter.side = 'fh';
    const from = { x: hitter.x + (srv === 0 ? 0.3 : -0.3), y: hitter.y, z: 2.75 };
    S.ball = { ...from, visible: true };
    const sign = srv === 0 ? (deuce ? -1 : 1) : (deuce ? 1 : -1);
    const toward = srv === 0 ? 1 : -1;
    const bx = sign * clamp(sp.x + rand(-0.35, 0.35), 0.25, SW - 0.2);
    const by = HALF + toward * (SVC - rand(0.4, 1.6));
    const total = (1.35 - 0.45 * sp.pr) * sp.speed * S.ts;

    let faultChance = sp.fault;
    if (srv === 1) faultChance = Math.max(0.03, faultChance - 0.08 * S.skill - (S.serveNum === 2 ? 0.03 : 0));
    else faultChance *= 1 - 0.6 * skillMod('serve');
    
    if (Math.random() < faultChance) {
      const r = Math.random();
      const done = () => {
        flash('FAULT', '#fbbf24');
        if (r < 0.45) umpireSay('Fault', 1.6);
        if (S.serveNum === 1) {
          S.serveNum = 2;
          say(`Fault on the ${sp.name}.`);
          later(1100, setupServe);
        } else {
          S.stats[srv].df++;
          pointTo(1 - srv, `Double fault by ${srv === 0 ? 'you' : OPP()}.`);
        }
      };
      if (r < 0.45) {
        addSeg(from, { x: bx * 0.5, y: HALF - toward * 0.12, z: rand(0.45, 0.8) }, total * 0.55, sp.peak, () => {
          addSeg(S.ball, { x: S.ball.x, y: HALF - toward * 0.8, z: 0 }, 0.3, 0.05, done);
        });
      } else {
        const fx = r < 0.75 ? bx : sign * (SW + rand(0.2, 0.9));
        const fy = r < 0.75 ? HALF + toward * (SVC + rand(0.3, 1.3)) : by;
        addSeg(from, { x: fx, y: fy, z: 0 }, total * 0.7, sp.peak, () => {
          mark({ x: fx, y: fy });
          callLine(fx, fy, 'FAULT!');
          done();
          addSeg(S.ball, { x: fx * 1.3, y: fy + toward * 5, z: 0.3 }, total * 0.6, 0.5);
        });
      }
      return;
    }

    // Serve is in
    S.rally = 1;
    updateRally();
    const receiver = 1 - srv;
    let pressure = sp.pr + rand(-0.08, 0.08) + S.surf.pace;
    if (srv === 1) pressure += (S.skill - 0.5) * 0.15;
    else pressure += 0.12 * skillMod('serve');
    pressure = clamp(pressure, 0.05, 0.95);
    const aceChance = sp.ace * S.surf.ace * (srv === 1 ? 0.4 + S.skill * 0.6 : 1 + skillMod('serve'));
    const unreachable = Math.random() < aceChance;
    const contact = {
      x: clamp(bx + (bx - from.x) * 0.25, -6, 6),
      y: receiver === 0 ? -0.7 : L + 0.7,
      z: kind === 'kick' ? 1.3 : 0.9,
    };
    deliver(receiver, {
      from, bounce: { x: bx, y: by }, contact, total,
      peak1: sp.peak, peak2: (kind === 'kick' ? 1.0 : 0.6) * S.surf.bounce,
      inc: { pressure, kind: 'serve' }, unreachable, kind: 'serve',
      winMsg: srv === 0 ? `Ace! Your ${sp.name} was untouchable.` : `Ace from ${OPP()}.`,
    });
    say(srv === 0 ? `You hit a ${sp.name}…` : `${OPP()} serves: ${sp.name}. Pick your return!`);
  }

  // Send the ball toward the receiver (0 = you, 1 = CPU).
  function deliver(r, o) {
    const recv = r === 0 ? P : A;
    const dir = r === 0 ? -1 : 1; // direction of travel in y
    S.segs = [];
    // Split the flight at the bounce and apply the surface to each part.
    const airFrac = o.kind === 'drop' ? 0.78 : 0.7;
    const d1 = o.total * airFrac * S.surf.air;
    const d2 = o.total * (1 - airFrac) * S.surf.after;
    o.total = d1 + d2; // this is the time you get to choose your shot

    if (o.unreachable) {
      const finish = () => {
        S.stats[1 - r].winners++;
        if (o.kind === 'serve') S.stats[1 - r].aces++;
        pointTo(1 - r, o.winMsg || (r === 1 ? 'Clean winner!' : `${OPP()} hits a winner past you.`), true);
      };
      addSeg(o.from, { ...o.bounce, z: 0 }, d1, o.peak1, () => {
        mark(o.bounce);
        flash(o.kind === 'serve' ? 'ACE!' : 'WINNER!', r === 1 ? '#d9f24a' : '#f87171');
        if (o.kind === 'drop') {
          const b2 = { x: o.bounce.x * 1.05, y: o.bounce.y + dir * 1.3 };
          addSeg(S.ball, { ...b2, z: 0 }, d2 * 0.9, 0.35, () => {
            mark(b2);
            addSeg(S.ball, { x: b2.x, y: b2.y + dir * 0.8, z: 0 }, 0.35, 0.12, finish);
          });
        } else {
          const past = {
            x: o.contact.x + (o.contact.x - o.bounce.x) * 0.6,
            y: r === 0 ? -5 : L + 5,
            z: 0.5,
          };
          addSeg(S.ball, past, d2 * 1.7, o.peak2, finish);
        }
      });
      const reach = o.kind === 'drop' ? 0.55 : 0.5;
      moveTo(recv, lerp(recv.x, o.contact.x, reach), lerp(recv.y, o.contact.y, o.kind === 'drop' ? 0.55 : 0.2), o.total);
      if (r === 0) say(o.kind === 'serve' ? 'Too fast to reach!' : 'Out of reach…');
      return;
    }

    addSeg(o.from, { ...o.bounce, z: 0 }, d1, o.peak1, () => mark(o.bounce));
    addSeg(o.bounce, o.contact, d2, o.peak2, () => (r === 0 ? playerContact() : aiContact()));
    S.incoming = o.inc;

    if (r === 0) {
      const side = o.contact.x >= P.x - 0.1 ? 'fh' : 'bh';
      P.side = side;
      moveTo(P, o.contact.x + (side === 'fh' ? -0.75 : 0.75), o.contact.y, o.total * 0.85);
      openDecision(side, o.total, o.inc);
    } else {
      const side = o.contact.x <= A.x + 0.1 ? 'fh' : 'bh';
      A.side = side;
      moveTo(A, o.contact.x + (side === 'fh' ? 0.75 : -0.75), o.contact.y, o.total * 0.85);
    }
  }

  function openDecision(side, total, inc) {
    S.decision = { side, total, start: S.time, choice: null, prep: 0 };
    setIncoming(inc);
    const sideTxt = side === 'fh'
      ? '<span class="fh">FOREHAND</span>'
      : '<span class="bh">BACKHAND</span>';
    const extra = inc.kind === 'drop' ? ' Drop shot, so sprint forward!' : inc.kind === 'serve' ? ' Return of serve.' : '';
    say(`Ball coming to your ${sideTxt}.${extra} Choose a shot!`);
    updateButtons();
  }

  function choose(shot) {
    const d = S.decision;
    if (!d || d.choice) return;
    if (shot === 'forehand' && d.side !== 'fh') return;
    if (shot === 'backhand' && d.side !== 'bh') return;
    d.choice = shot;
    d.prep = clamp(1 - (S.time - d.start) / d.total, 0, 1);
    const q = d.prep > 0.7 ? 'Early prep, great.' : d.prep > 0.4 ? 'Decent prep.' : 'Rushed!';
    const names = { forehand: 'Forehand', backhand: 'Backhand', slice: 'Slice', drop: 'Drop shot' };
    say(`${names[shot]} ${S.aim === 'center' ? 'through the middle' : `aimed ${S.aim}`}. ${q}`);
    updateButtons();
  }

  // ---------- Your shot ----------
  function playerContact() {
    const d = S.decision;
    const inc = S.incoming || { pressure: 0.4, kind: 'drive' };
    S.decision = null;
    updateButtons();

    if (!d || !d.choice) {
      flash('TOO LATE', '#f87171');
      S.stats[0].errors++;
      addSeg(S.ball, { x: S.ball.x + rand(-1, 1), y: -5, z: 0.3 }, 0.45 * S.ts, 0.1,
        () => pointTo(1, 'You never picked a shot. Decide faster!'));
      return;
    }

    P.swing = 1;
    P.side = d.side;
    const shot = d.choice, prep = d.prep, p = inc.pressure;
    const lateness = 1 - prep;
    const aimRisk = S.aim === 'center' ? 0 : 0.04;
    const fromDrop = inc.kind === 'drop';

    let kind, err, pr, dropWin = 0;
    if (shot === 'forehand') {
      kind = 'drive';
      err = 0.05 + p * 0.3 + lateness * 0.12 + aimRisk;
      pr = 0.42 + prep * 0.33;
    } else if (shot === 'backhand') {
      kind = 'drive';
      err = 0.06 + p * 0.33 + lateness * 0.14 + aimRisk;
      pr = 0.38 + prep * 0.3;
    } else if (shot === 'slice') {
      kind = 'slice';
      err = 0.025 + p * 0.1 + lateness * 0.06 + aimRisk * 0.5;
      pr = 0.18 + prep * 0.12;
    } else {
      kind = 'drop';
      err = 0.1 + p * 0.45 + lateness * 0.15 + (fromDrop ? -0.05 : 0);
      pr = 0.5;
      dropWin = clamp(0.2 + prep * 0.3 - p * 0.3 - (S.aiOOP ? 0.25 : 0), 0.03, 0.6);
    }
    if (inc.kind === 'serve' && kind === 'drive') err += 0.03;

    // Career skills (no effect in quick matches)
    if (kind === 'drive') pr += 0.15 * skillMod('power');
    if (kind === 'slice') err -= 0.03 * skillMod('touch');
    if (kind === 'drop') {
      err -= 0.1 * skillMod('touch');
      dropWin = clamp(dropWin + 0.15 * skillMod('touch'), 0.02, 0.7);
    }
    err *= 1 - 0.6 * skillMod('control');

    // Aim: lines add pressure; hitting away from the CPU (open court) adds more.
    let aimX;
    if (S.aim === 'center') aimX = rand(-1.2, 1.2);
    else {
      const sgn = S.aim === 'left' ? -1 : 1;
      aimX = sgn * rand(2.5, 3.4);
      if (kind !== 'drop') {
        pr += 0.08;
        if (Math.abs(A.x) > 0.6 && Math.sign(A.x) !== sgn) pr += 0.12;
      }
    }
    if (S.aiOOP && kind !== 'drop') pr += 0.25;
    S.aiOOP = false;
    if (fromDrop) S.playerOOP = true;
    pr = clamp(pr, 0.05, 0.97);
    err = clamp(err, 0.01, 0.85);

    moveTo(P, P.x * 0.35, fromDrop ? HALF - 4 : -0.6, 0.9 * S.ts);

    if (Math.random() < err) {
      S.stats[0].errors++;
      errorFlight(0, kind, (type) => pointTo(1, errorText(0, shot, type)));
      return;
    }
    S.rally++;
    updateRally();
    setIncoming(null);
    shoot(0, kind, pr, aimX, dropWin, shot);
  }

  function errorText(who, shot, type) {
    const n = { forehand: 'forehand', backhand: 'backhand', slice: 'slice', drop: 'drop shot', drive: 'drive' }[shot] || 'shot';
    const where = type === 'net' ? 'into the net' : type === 'long' ? 'long' : 'wide';
    return who === 0 ? `Your ${n} goes ${where}.` : `${OPP()}'s ${n} goes ${where}. Point to you!`;
  }

  // Ball misses: net, long or wide.
  function errorFlight(hitter, kind, cb) {
    const dir = hitter === 0 ? 1 : -1;
    const farBase = hitter === 0 ? L : 0;
    const from = { ...S.ball };
    const r = Math.random();
    const soft = kind === 'drop' || kind === 'slice';
    const type = soft ? (r < 0.62 ? 'net' : r < 0.8 ? 'long' : 'wide') : (r < 0.4 ? 'net' : r < 0.72 ? 'long' : 'wide');
    const dur = 1.2 * S.ts;
    const done = () => { flash(type === 'net' ? 'NET' : 'OUT', '#fbbf24'); cb(type); };
    S.segs = [];
    if (type === 'net') {
      addSeg(from, { x: from.x * 0.6 + rand(-1, 1), y: HALF - dir * 0.12, z: rand(0.35, 0.8) }, dur * 0.55,
        kind === 'drop' ? 1.2 : 0.5, () => {
          addSeg(S.ball, { x: S.ball.x, y: HALF - dir * 0.7, z: 0 }, 0.3, 0.05, done);
        });
    } else {
      let bx, by;
      if (type === 'long') {
        bx = rand(-3, 3);
        by = kind === 'drop' ? farBase - dir * rand(2, 5) : farBase + dir * rand(0.35, 1.8);
        if (kind === 'drop') bx = pick([-1, 1]) * (SW + rand(0.3, 1)); // drop errors land wide instead
      } else {
        bx = pick([-1, 1]) * (SW + rand(0.25, 1.3));
        by = HALF + dir * rand(kind === 'drop' ? 1.5 : 5, kind === 'drop' ? 3 : 10);
      }
      addSeg(from, { x: bx, y: by, z: 0 }, dur * 0.75, kind === 'slice' ? 0.7 : 1.4, () => {
        mark({ x: bx, y: by });
        callLine(bx, by, 'OUT!');
        done();
        addSeg(S.ball, { x: bx * 1.2, y: by + dir * 4, z: 0.3 }, dur * 0.5, 0.4);
      });
    }
  }

  // A successful shot by hitter (0 = you, 1 = CPU).
  function shoot(hitter, kind, pr, aimX, dropWin, shotName) {
    const r = 1 - hitter;
    const dir = hitter === 0 ? 1 : -1;
    const farBase = hitter === 0 ? L : 0;
    const from = { ...S.ball };
    let by;
    if (kind === 'drive') by = farBase - dir * rand(1.6, 4.5);
    else if (kind === 'slice') by = farBase - dir * rand(2.8, 6);
    else by = HALF + dir * rand(1.0, 2.4);
    const bx = clamp(aimX, -SW + 0.3, SW - 0.3);

    const contact = kind === 'drop'
      ? { x: bx + rand(-0.3, 0.3), y: by + dir * 1.7, z: 0.35 }
      : { x: clamp(bx + (bx - from.x) * 0.22, -6, 6), y: farBase + dir * 0.7, z: 0.9 };

    // Surface effects on how hard the shot is to handle.
    const surf = S.surf;
    if (kind === 'drive') pr += surf.pace;
    else if (kind === 'slice') pr += surf.slice;
    else dropWin = clamp(dropWin + surf.drop, 0, 0.75);
    pr = clamp(pr, 0.05, 0.97);

    const total = (kind === 'drive' ? 1.6 - 0.6 * pr : kind === 'slice' ? 1.85 : 1.55) * S.ts;
    const peak1 = kind === 'drive' ? 1.0 + (1 - pr) * 0.9 : kind === 'slice' ? 0.6 : 2.0;
    const peak2 = (kind === 'drive' ? 0.8 : kind === 'slice' ? 0.35 : 0.25) * surf.bounce;

    let unreachable;
    if (kind === 'drop') unreachable = Math.random() < dropWin;
    else unreachable = pr > 0.78 && Math.random() < (pr - 0.78) * 2.2;

    const incPressure = kind === 'drop' ? 0.5 : pr;
    const names = { forehand: 'forehand', backhand: 'backhand', slice: 'slice', drop: 'drop shot' };
    const winMsg = hitter === 0
      ? (kind === 'drop' ? `Drop shot winner! ${OPP()} couldn't get there.` : `${cap(names[shotName] || 'shot')} winner!`)
      : (kind === 'drop' ? `${OPP()} drop shot winner. Couldn't get there.` : `${OPP()} rips a winner past you.`);

    deliver(r, {
      from, bounce: { x: bx, y: by }, contact, total, peak1, peak2,
      inc: { pressure: incPressure, kind }, unreachable, kind, winMsg,
    });
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ---------- CPU shot ----------
  function aiContact() {
    const inc = S.incoming || { pressure: 0.4, kind: 'drive' };
    const sk = S.skill;
    A.swing = 1;

    let miss = 0.02 + 0.07 * (1 - sk) + inc.pressure * inc.pressure * (0.55 - 0.28 * sk);
    if (inc.kind === 'drop') miss += 0.1;
    if (inc.kind === 'serve') miss += 0.03;

    const kindGuess = inc.pressure > 0.62 ? 'slice' : 'drive';
    if (Math.random() < miss) {
      S.stats[1].errors++;
      errorFlight(1, kindGuess, (type) => {
        const msg = inc.kind === 'serve'
          ? `${OPP()} can't return your serve!`
          : inc.pressure > 0.6 ? `Forced error. ${OPP()}'s reply goes ${type === 'net' ? 'into the net' : type}!`
          : errorText(1, 'shot', type);
        pointTo(0, msg);
      });
      return;
    }

    S.rally++;
    updateRally();
    const p = inc.pressure;
    let kind, pr;
    if (inc.kind === 'drop') {
      kind = Math.random() < 0.5 ? 'slice' : 'drive';
      pr = 0.2 + rand(0, 0.2);
      S.aiOOP = true;
    } else if (p > 0.62) {
      kind = Math.random() < 0.6 ? 'slice' : 'drive';
      pr = 0.15 + rand(0, 0.2);
    } else if (Math.random() < 0.06 + sk * 0.05 && P.y < 1) {
      kind = 'drop';
      pr = 0.5;
    } else if (inc.kind === 'slice') {
      kind = Math.random() < 0.3 ? 'slice' : 'drive';
      pr = kind === 'slice' ? 0.25 + rand(0, 0.1) : 0.25 + rand(0, 0.25) + sk * 0.15;
    } else {
      kind = Math.random() < 0.15 ? 'slice' : 'drive';
      pr = kind === 'slice' ? 0.25 + rand(0, 0.12) : 0.3 + rand(0, 0.3) + sk * 0.2 - p * 0.2;
    }

    // Placement: aim for the open court more often at higher skill.
    let aimX;
    if (Math.random() < 0.35 + sk * 0.45) {
      const away = P.x > 0.3 ? -1 : P.x < -0.3 ? 1 : pick([-1, 1]);
      aimX = away * rand(2.2, 3.4);
      if (kind !== 'drop') pr += 0.08;
    } else aimX = rand(-2.4, 2.4);

    if (S.playerOOP && kind !== 'drop') pr += 0.25;
    S.playerOOP = false;
    pr = clamp(pr, 0.05, 0.95);

    moveTo(A, A.x * 0.35, inc.kind === 'drop' ? HALF + 4 : L + 0.6, 0.9 * S.ts);

    const dropWin = kind === 'drop' ? 0.12 + 0.2 * sk : 0;
    if (kind === 'drop') say(`${OPP()} tries a drop shot!`);
    shoot(1, kind, pr, aimX, dropWin, kind);
  }

  // ---------- End of point ----------
  // Crowd reaction: the home crowd backs you, but applauds good CPU winners too.
  function crowdReact(w, big, ev) {
    let power, dur = 2.6;
    if (ev === 'match') { power = w === 0 ? 1.4 : 0.8; dur = 4.5; }
    else if (w === 0) power = clamp(0.65 + (big ? 0.35 : 0) + S.rally * 0.03 + (ev ? 0.2 : 0), 0, 1.3);
    else if (big) power = 0.45;
    else power = 0;
    if (power > 0) {
      S.cheer = { age: 0, dur, power: Math.min(1, power) };
      Sound.applause(power, dur);
    } else {
      Sound.groan();
    }
  }

  function pointTo(w, msg, big = false) {
    S.mode = 'pointOver';
    S.decision = null;
    updateButtons();
    setIncoming(null);
    if (S.rally > S.longest) S.longest = S.rally;
    const ev = awardPoint(w);
    later(350, () => umpireSay(scoreCall(w, ev), ev ? 2.8 : 2.2));
    crowdReact(w, big, ev);
    let suffix = '';
    if (ev === 'game') suffix = w === 0 ? ' <b>Game, you.</b>' : ` <b>Game, ${OPP()}.</b>`;
    else if (ev === 'tiebreak') suffix = ` <b>Game. ${S.setGames}-all: tiebreak!</b>`;
    else if (ev === 'set') suffix = w === 0 ? ' <b>Set to you!</b>' : ` <b>Set to ${OPP()}.</b>`;
    else if (ev === 'match') suffix = w === 0 ? ' <b>Game, set and match. You win!</b>' : ` <b>Game, set and match to ${OPP()}.</b>`;
    else if (!S.score.tiebreak) {
      const [a, b] = S.score.points;
      if (a >= 3 && b >= 3) suffix = a === b ? ' Deuce.' : (a > b ? ' Advantage you.' : ` Advantage ${OPP()}.`);
    }
    say(msg + suffix);
    renderScore();
    if (ev === 'match') {
      S.mode = 'over';
      later(1800, endMatch);
    } else {
      later(ev && ev !== 'point' ? 2300 : 1700, startPoint);
    }
  }

  function statsTable(names) {
    const st = S.stats;
    const row = (label, k) => `<tr><td>${label}</td><td>${st[0][k]}</td><td>${st[1][k]}</td></tr>`;
    return `
      <table class="stats">
        <thead><tr><th></th><th>${esc(names[0])}</th><th>${esc(names[1])}</th></tr></thead>
        <tbody>
          ${row('Points won', 'points')}
          ${row('Winners (incl. aces)', 'winners')}
          ${row('Aces', 'aces')}
          ${row('Errors', 'errors')}
          ${row('Double faults', 'df')}
        </tbody>
      </table>`;
  }
  const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  function endMatch(retired = false) {
    renderScore();
    const won = !retired && S.score.setsWon[0] > S.score.setsWon[1];
    const setLine = S.score.sets.map((s) => `${s[0]}–${s[1]}`).join(', ') || '—';
    if (S.onEnd) {
      const cb = S.onEnd;
      S.onEnd = null;
      cb({
        won, retired, setLine, longest: S.longest,
        stats: S.stats.map((x) => ({ ...x })),
        statsHtml: statsTable(S.names.short),
      });
      return;
    }
    const res = $('#result-panel');
    res.innerHTML = `
      <h2>${retired ? 'Match abandoned' : won ? '🏆 You win!' : 'The CPU wins this one'}</h2>
      <p class="lead">Final score: ${setLine}. Longest rally: ${S.longest} shots.</p>
      ${statsTable(['You', 'CPU'])}
      <div class="btn-row">
        <button class="primary" id="again-btn">Play again</button>
        <button class="ghost" id="home-btn-2">Main menu</button>
      </div>`;
    showPanel('result-panel');
    $('#again-btn').addEventListener('click', () => showPanel('quick-panel'));
    $('#home-btn-2').addEventListener('click', () => showPanel('home-panel'));
  }

  // Quit the current match (counts as a retirement in career mode).
  let quitArmed = -10;
  function quitMatch() {
    if (S.mode === 'menu') return;
    if (S.time - quitArmed > 2.5) {
      quitArmed = S.time;
      $('#quit-btn').textContent = 'Click again to quit';
      later(2500, () => { $('#quit-btn').textContent = 'Quit match'; });
      return;
    }
    $('#quit-btn').textContent = 'Quit match';
    S.timers = []; S.segs = []; S.decision = null;
    endMatch(true);
  }

  // ---------- Update ----------
  function updateEntity(e, dt) {
    const dx = e.tx - e.x, dy = e.ty - e.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.01) {
      const step = Math.min(d, e.v * dt);
      e.x += (dx / d) * step;
      e.y += (dy / d) * step;
      e.moving = Math.min(1, e.moving + dt * 6);
      e.phase += step * 3.2;
    } else {
      e.moving = Math.max(0, e.moving - dt * 5);
    }
    if (e.swing > 0) e.swing = Math.max(0, e.swing - dt / 0.38);
  }

  function update(dt) {
    S.time += dt;
    // timers
    const due = S.timers.filter((t) => t.t <= S.time);
    S.timers = S.timers.filter((t) => t.t > S.time);
    due.forEach((t) => t.fn());

    // ball
    if (S.segs.length) {
      const sg = S.segs[0];
      sg.t += dt;
      const k = Math.min(1, sg.t / sg.dur);
      S.ball.x = lerp(sg.from.x, sg.to.x, k);
      S.ball.y = lerp(sg.from.y, sg.to.y, k);
      S.ball.z = Math.max(0, lerp(sg.from.z, sg.to.z, k) + 4 * sg.peak * k * (1 - k));
      if (k >= 1) {
        S.segs.shift();
        if (sg.cb) sg.cb();
      }
    }

    updateEntity(P, dt);
    updateEntity(A, dt);

    S.marks.forEach((m) => (m.age += dt));
    S.marks = S.marks.filter((m) => m.age < S.surf.markLife);
    if (S.cheer) { S.cheer.age += dt; if (S.cheer.age > S.cheer.dur) S.cheer = null; }
    const u = S.umpire;
    if (u.say) { u.say.age += dt; if (u.say.age > u.say.dur) u.say = null; }
    S.judges.forEach((j) => {
      if (j.call) { j.call.age += dt; if (j.call.age > j.call.dur) j.call = null; }
    });
    if (S.flash) { S.flash.age += dt; if (S.flash.age > 1.3) S.flash = null; }

    // decision timer
    const d = S.decision;
    if (d && !d.choice) {
      const rem = clamp(1 - (S.time - d.start) / d.total, 0, 1);
      timerFill.style.width = `${rem * 100}%`;
      timerFill.style.background = rem > 0.5 ? 'var(--accent)' : rem > 0.25 ? 'var(--warn)' : 'var(--bad)';
    } else if (d && d.choice) {
      timerFill.style.width = `${d.prep * 100}%`;
      timerFill.style.background = 'var(--good)';
    }
  }

  // ---------- Drawing ----------
  function poly(pts, fill) {
    ctx.beginPath();
    pts.forEach(([x, y, z], i) => {
      const p = proj(x, y, z || 0);
      if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function line(x1, y1, x2, y2, w = 2) {
    const a = proj(x1, y1), b = proj(x2, y2);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineWidth = w;
    ctx.stroke();
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a1420');
    g.addColorStop(1, '#101c2a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // stands all the way round
    const jump = cheerLevel();
    if (jump > 0.01) drawStands(ctx, jump);
    else ctx.drawImage(getStandsCache(), 0, 0, W, H);
    // floodlight haze
    [[60, 0], [W - 60, 0]].forEach(([x, y]) => {
      const lg = ctx.createRadialGradient(x, y, 0, x, y, 260);
      lg.addColorStop(0, 'rgba(255,250,220,.22)');
      lg.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(x - 260, 0, 520, 260);
    });
    // courtside wall + floor
    const sf = S.surf;
    ctx.fillStyle = sf.wall;
    ctx.fill(stadium.wall);
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke(stadium.wallTop);
    ctx.fillStyle = sf.surround;
    ctx.fill(stadium.floor);
    const wallMid = proj(0, L + 7.6, WALL_H * 0.45);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.font = `800 ${Math.round(wallMid.s * 0.55)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('C O U R T S I D E', CX, wallMid.y);
    ctx.textBaseline = 'alphabetic';
    const RX = DW + 3.6;
    poly([[-RX, -6], [RX, -6], [RX, L + 6.4], [-RX, L + 6.4]], sf.runoff);
    if (sf.stripe) {
      // mowing stripes across the whole lawn
      for (let y = -6, i = 0; y < L + 6.4; y += 2.2, i++) {
        if (i % 2) poly([[-RX, y], [RX, y], [RX, Math.min(y + 2.2, L + 6.4)], [-RX, Math.min(y + 2.2, L + 6.4)]], sf.stripe);
      }
      // worn baseline areas
      [[0, -1.4, 1.2], [L, L - 1.2, L + 1.4]].forEach(([, y0, y1]) => {
        poly([[-2.6, y0], [2.6, y0], [2.6, y1], [-2.6, y1]], 'rgba(170,150,90,.35)');
      });
    } else {
      poly([[-DW, 0], [DW, 0], [DW, L], [-DW, L]], sf.outer);
      poly([[-SW, 0], [SW, 0], [SW, L], [-SW, L]], sf.inner);
    }

    ctx.strokeStyle = 'rgba(255,255,255,.92)';
    line(-DW, 0, DW, 0, 2.5);
    line(-DW, L, DW, L, 2);
    line(-DW, 0, -DW, L);
    line(DW, 0, DW, L);
    line(-SW, 0, -SW, L);
    line(SW, 0, SW, L);
    line(-SW, HALF - SVC, SW, HALF - SVC);
    line(-SW, HALF + SVC, SW, HALF + SVC);
    line(0, HALF - SVC, 0, HALF + SVC);
    line(0, 0, 0, 0.3);
    line(0, L, 0, L - 0.3);
  }

  function drawMarks() {
    S.marks.forEach((m) => {
      const p = proj(m.x, m.y);
      const a = 1 - m.age / S.surf.markLife;
      const [r, g, b] = S.surf.mark;
      ctx.fillStyle = `rgba(${r},${g},${b},${0.5 * a})`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 0.16 * p.s, 0.07 * p.s, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawNet() {
    const px = DW + 0.6;
    const bl = proj(-px, HALF, 0), br = proj(px, HALF, 0);
    const tl = proj(-px, HALF, 1.07), tr = proj(px, HALF, 1.07), tc = proj(0, HALF, 0.914);
    ctx.beginPath();
    ctx.moveTo(bl.x, bl.y); ctx.lineTo(br.x, br.y); ctx.lineTo(tr.x, tr.y); ctx.lineTo(tc.x, tc.y); ctx.lineTo(tl.x, tl.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(15,20,28,.45)';
    ctx.fill();
    // mesh
    ctx.strokeStyle = 'rgba(0,0,0,.25)';
    ctx.lineWidth = 1;
    for (let x = -px; x <= px; x += 0.35) {
      const h = 0.914 + (Math.abs(x) / px) * (1.07 - 0.914);
      const a = proj(x, HALF, 0), b = proj(x, HALF, h);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (let z = 0.15; z < 0.9; z += 0.15) {
      const a = proj(-px, HALF, z), b = proj(px, HALF, z);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // tape
    ctx.strokeStyle = '#f5f7fa';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(tl.x, tl.y); ctx.lineTo(tc.x, tc.y); ctx.lineTo(tr.x, tr.y); ctx.stroke();
    // posts
    ctx.strokeStyle = '#1b2633';
    ctx.lineWidth = 4;
    [[bl, tl], [br, tr]].forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y - 3); ctx.stroke(); });
  }

  function drawPlayer(e, isAI) {
    const p = proj(e.x, e.y, 0);
    const s = p.s;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 0.42 * s, 0.12 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    const hipY = p.y - 0.92 * s;
    const shY = p.y - 1.45 * s;
    const headY = p.y - 1.66 * s;
    const stride = Math.sin(e.phase) * 0.18 * s * e.moving;

    const lk = e.look;
    // legs
    ctx.strokeStyle = lk.skin;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, 0.11 * s);
    ctx.beginPath();
    ctx.moveTo(p.x - 0.1 * s, hipY); ctx.lineTo(p.x - 0.14 * s + stride, p.y - 0.05 * s);
    ctx.moveTo(p.x + 0.1 * s, hipY); ctx.lineTo(p.x + 0.14 * s - stride, p.y - 0.05 * s);
    ctx.stroke();
    // shoes
    ctx.fillStyle = '#f3f4f6';
    [[-0.14 * s + stride], [0.14 * s - stride]].forEach(([dx]) => {
      ctx.beginPath(); ctx.ellipse(p.x + dx, p.y - 0.03 * s, 0.07 * s, 0.035 * s, 0, 0, Math.PI * 2); ctx.fill();
    });
    // shorts
    ctx.fillStyle = lk.shorts;
    roundRect(p.x - 0.2 * s, hipY - 0.1 * s, 0.4 * s, 0.26 * s, 0.05 * s);
    // torso
    ctx.fillStyle = lk.shirt;
    roundRect(p.x - 0.22 * s, shY, 0.44 * s, hipY - shY, 0.08 * s);

    // racket arm: player has their back to camera (forehand = screen right),
    // the CPU faces the camera (its forehand = screen left).
    const fhRight = !isAI;
    const sgn = (e.side === 'fh') === fhRight ? 1 : -1;
    const hand = { x: p.x + sgn * 0.32 * s, y: shY + 0.38 * s };
    const sh = { x: p.x + sgn * 0.2 * s, y: shY + 0.06 * s };
    let ang; // 0 = straight up
    if (e.swing > 0) ang = sgn * lerp(-1.3, 2.1, e.swing);
    else ang = sgn * (0.9 + Math.sin(S.time * 2) * 0.05);
    const len = 0.68 * s;
    const tip = { x: hand.x + Math.sin(ang) * len, y: hand.y - Math.cos(ang) * len };
    ctx.strokeStyle = lk.skin;
    ctx.lineWidth = Math.max(2, 0.09 * s);
    ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(hand.x, hand.y); ctx.stroke();
    // other arm
    const offHand = { x: p.x - sgn * 0.28 * s, y: shY + 0.45 * s };
    ctx.beginPath(); ctx.moveTo(p.x - sgn * 0.2 * s, shY + 0.06 * s); ctx.lineTo(offHand.x, offHand.y); ctx.stroke();
    // wristbands
    if (lk.wrist !== 'none') {
      ctx.fillStyle = lk.wristColor;
      const wb = (h) => ctx.fillRect(h.x - 0.06 * s, h.y - 0.1 * s, 0.12 * s, 0.08 * s);
      wb(hand);
      if (lk.wrist === 'both') wb(offHand);
    }
    // racket
    ctx.strokeStyle = '#222';
    ctx.lineWidth = Math.max(1.5, 0.04 * s);
    const neck = { x: hand.x + Math.sin(ang) * len * 0.45, y: hand.y - Math.cos(ang) * len * 0.45 };
    ctx.beginPath(); ctx.moveTo(hand.x, hand.y); ctx.lineTo(neck.x, neck.y); ctx.stroke();
    ctx.save();
    ctx.translate((neck.x + tip.x) / 2, (neck.y + tip.y) / 2);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.13 * s, len * 0.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.fill();
    ctx.strokeStyle = lk.racket;
    ctx.lineWidth = Math.max(1.5, 0.035 * s);
    ctx.stroke();
    ctx.restore();

    // head: you are seen from behind, the opponent faces the camera
    if (isAI) Looks.drawHeadFrontSmall(ctx, lk, p.x, headY, 0.13 * s);
    else Looks.drawHeadBack(ctx, lk, p.x, headY, 0.13 * s);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
  }

  function drawBall() {
    const b = S.ball;
    if (!b.visible) return;
    const sh = proj(b.x, b.y, 0);
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath();
    ctx.ellipse(sh.x, sh.y, Math.max(2, 0.12 * sh.s), Math.max(1, 0.05 * sh.s), 0, 0, Math.PI * 2);
    ctx.fill();
    const p = proj(b.x, b.y, b.z);
    const r = Math.max(3, 0.11 * p.s);
    const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.1, p.x, p.y, r);
    g.addColorStop(0, '#f8ffc2');
    g.addColorStop(1, '#c3dc1f');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  }

  function drawFlash() {
    const f = S.flash;
    if (!f) return;
    const a = f.age < 0.15 ? f.age / 0.15 : Math.max(0, 1 - (f.age - 0.6) / 0.7);
    const sc = 1 + Math.max(0, 0.15 - f.age) * 2;
    ctx.save();
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.translate(CX, 255);
    ctx.scale(sc, sc);
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(0,0,0,.55)';
    ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }

  // ---------- Officials drawing ----------
  const SKIN = '#e2b893';

  function drawUmpire() {
    const u = S.umpire;
    const g = proj(u.x, u.y, 0), seat = proj(u.x, u.y, 2.1), s = g.s;
    // ladder chair
    ctx.strokeStyle = '#1c2836';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, 0.07 * s);
    ctx.beginPath();
    ctx.moveTo(g.x - 0.35 * s, g.y); ctx.lineTo(seat.x - 0.25 * s, seat.y);
    ctx.moveTo(g.x + 0.35 * s, g.y); ctx.lineTo(seat.x + 0.25 * s, seat.y);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, 0.035 * s);
    for (let z = 0.45; z < 2.0; z += 0.45) {
      const a = proj(u.x, u.y, z);
      const half = lerp(0.35, 0.25, z / 2.1) * s;
      ctx.beginPath(); ctx.moveTo(a.x - half, a.y); ctx.lineTo(a.x + half, a.y); ctx.stroke();
    }
    // seat + canopy
    ctx.fillStyle = '#26384d';
    ctx.fillRect(seat.x - 0.4 * s, seat.y - 0.06 * s, 0.8 * s, 0.12 * s);
    const can = proj(u.x, u.y, 3.25);
    ctx.fillStyle = '#e8ecf1';
    ctx.beginPath();
    ctx.moveTo(can.x - 0.55 * s, can.y + 0.1 * s);
    ctx.lineTo(can.x + 0.55 * s, can.y + 0.1 * s);
    ctx.lineTo(can.x + 0.42 * s, can.y - 0.08 * s);
    ctx.lineTo(can.x - 0.42 * s, can.y - 0.08 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1c2836';
    ctx.lineWidth = Math.max(1, 0.04 * s);
    ctx.beginPath(); ctx.moveTo(seat.x - 0.38 * s, seat.y); ctx.lineTo(can.x - 0.5 * s, can.y + 0.1 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(seat.x + 0.38 * s, seat.y); ctx.lineTo(can.x + 0.5 * s, can.y + 0.1 * s); ctx.stroke();
    // umpire: blazer, shirt, head
    const sh = proj(u.x, u.y, 2.75);
    ctx.fillStyle = '#1e3a5f';
    roundRect(seat.x - 0.2 * s, sh.y, 0.4 * s, seat.y - sh.y, 0.06 * s);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(seat.x - 0.05 * s, sh.y + 0.02 * s, 0.1 * s, 0.25 * s);
    const head = proj(u.x, u.y, 2.92);
    ctx.fillStyle = SKIN;
    ctx.beginPath(); ctx.arc(head.x, head.y, 0.12 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4b3621';
    ctx.beginPath(); ctx.arc(head.x, head.y - 0.03 * s, 0.125 * s, Math.PI, 0); ctx.fill();
    // microphone
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(1, 0.03 * s);
    ctx.beginPath(); ctx.moveTo(seat.x + 0.25 * s, seat.y - 0.1 * s); ctx.lineTo(head.x + 0.12 * s, head.y + 0.1 * s); ctx.stroke();
  }

  function drawJudge(j) {
    const g = proj(j.x, j.y, 0), s = g.s;
    const seat = proj(j.x, j.y, 0.5);
    // shadow + chair
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.ellipse(g.x, g.y, 0.35 * s, 0.1 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1c2836';
    ctx.lineWidth = Math.max(1.5, 0.05 * s);
    ctx.beginPath();
    ctx.moveTo(g.x - 0.2 * s, g.y); ctx.lineTo(seat.x - 0.2 * s, seat.y);
    ctx.moveTo(g.x + 0.2 * s, g.y); ctx.lineTo(seat.x + 0.2 * s, seat.y);
    ctx.stroke();
    // legs
    ctx.strokeStyle = '#2a2f3a';
    ctx.lineWidth = Math.max(2, 0.09 * s);
    ctx.beginPath();
    ctx.moveTo(seat.x - 0.08 * s, seat.y); ctx.lineTo(g.x - 0.1 * s, g.y - 0.02 * s);
    ctx.moveTo(seat.x + 0.08 * s, seat.y); ctx.lineTo(g.x + 0.1 * s, g.y - 0.02 * s);
    ctx.stroke();
    // torso
    const sh = proj(j.x, j.y, 1.1);
    ctx.fillStyle = '#1e3a5f';
    roundRect(seat.x - 0.18 * s, sh.y, 0.36 * s, seat.y - sh.y, 0.05 * s);
    // arm: points out sideways when making a call
    const out = j.x < 0 ? -1 : 1;
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = Math.max(2, 0.08 * s);
    ctx.beginPath();
    ctx.moveTo(sh.x + out * 0.16 * s, sh.y + 0.06 * s);
    if (j.call) ctx.lineTo(sh.x + out * 0.62 * s, sh.y - 0.04 * s);
    else ctx.lineTo(sh.x + out * 0.22 * s, seat.y - 0.05 * s);
    ctx.stroke();
    // head + cap
    const head = proj(j.x, j.y, 1.25);
    ctx.fillStyle = SKIN;
    ctx.beginPath(); ctx.arc(head.x, head.y, 0.11 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8ecf1';
    ctx.beginPath(); ctx.arc(head.x, head.y - 0.03 * s, 0.115 * s, Math.PI, 0); ctx.fill();
  }

  function bubble(x, y, text, strong) {
    ctx.font = `${strong ? 800 : 700} 13px system-ui, sans-serif`;
    const w = ctx.measureText(text).width + 16, h = 24;
    const bx = clamp(x - w / 2, 4, W - w - 4), by = Math.max(4, y - h - 8);
    ctx.fillStyle = strong ? '#fde047' : '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx + 6, by);
    ctx.arcTo(bx + w, by, bx + w, by + h, 6);
    ctx.arcTo(bx + w, by + h, bx, by + h, 6);
    ctx.lineTo(clamp(x + 6, bx + 10, bx + w - 4), by + h);
    ctx.lineTo(clamp(x, bx + 6, bx + w - 6), by + h + 7);
    ctx.lineTo(clamp(x - 4, bx + 4, bx + w - 10), by + h);
    ctx.arcTo(bx, by + h, bx, by, 6);
    ctx.arcTo(bx, by, bx + w, by, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + w / 2, by + h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }

  function drawCalls() {
    const u = S.umpire;
    if (u.say) {
      const h = proj(u.x, u.y, 3.3);
      bubble(h.x, h.y, u.say.text, false);
    }
    S.judges.forEach((j) => {
      if (!j.call) return;
      const h = proj(j.x, j.y, 1.5);
      bubble(h.x, h.y, j.call.text, true);
    });
  }

  function drawLabels() {
    // small tag above the far player so it's easy to spot
    const p = proj(A.x, A.y, 2.15);
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    const tw = ctx.measureText(OPP()).width + 12;
    roundRect(p.x - tw / 2, p.y - 12, tw, 15, 4);
    ctx.fillStyle = '#fff';
    ctx.fillText(OPP(), p.x, p.y);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    drawBackground();
    drawMarks();
    // painter's order: far → near
    const items = [
      { y: A.y, fn: () => drawPlayer(A, true) },
      { y: HALF, fn: drawNet },
      { y: P.y, fn: () => drawPlayer(P, false) },
      { y: S.ball.y + 0.01, fn: drawBall },
      { y: HALF - 0.01, fn: drawUmpire },
      ...S.judges.map((j) => ({ y: j.y, fn: () => drawJudge(j) })),
    ];
    items.sort((a, b) => b.y - a.y).forEach((it) => it.fn());
    drawCalls();
    if (S.mode !== 'menu') drawLabels();
    drawFlash();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (S.mode !== 'menu') update(dt);
    else { updateEntity(P, dt); updateEntity(A, dt); }
    draw();
    requestAnimationFrame(frame);
  }

  // ---------- Input ----------
  $$('.shot-row .shot').forEach((b) => b.addEventListener('click', () => choose(b.dataset.shot)));
  $$('.serve-row .shot').forEach((b) => b.addEventListener('click', () => {
    if (S.mode === 'playerServe') serve(0, b.dataset.serve);
  }));
  $$('#aim button').forEach((b) => b.addEventListener('click', () => setAim(b.dataset.aim)));

  $$('#quick-panel .seg').forEach((seg) => {
    seg.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      S.settings[seg.dataset.name] = b.dataset.value;
      if (seg.dataset.name === 'surface' || seg.dataset.name === 'diff') previewSurface();
      if (seg.dataset.name === 'sound') setSound(b.dataset.value === 'on');
    }));
  });
  // Show the chosen surface behind the menu straight away.
  function previewSurface() {
    S.surf = SURFACES[S.settings.surface];
    const sf = S.surf, ts = DIFFS[S.settings.diff].ts;
    // Average time to decide on a rally ball (calibrated against simulated
    // matches, which mix drives, slices and drop shots).
    const secs = 1.5 * ts * (0.7 * sf.air + 0.3 * sf.after);
    const diffName = S.settings.diff[0].toUpperCase() + S.settings.diff.slice(1);
    $('#surface-desc').innerHTML =
      `<b>${sf.label}</b>: about <b>${secs.toFixed(1)}s</b> to choose each shot on ${diffName}. ${sf.desc}`;
  }
  previewSurface();

  function setSound(on) {
    Sound.enabled = on;
    try { localStorage.setItem('courtside-sound', on ? 'on' : 'off'); } catch (e) { /* ignore */ }
    const t = $('#sound-toggle');
    t.textContent = `Crowd sound: ${on ? 'On' : 'Off'}`;
    t.setAttribute('aria-pressed', String(on));
    $$('.seg[data-name="sound"] button').forEach((b) => b.classList.toggle('on', (b.dataset.value === 'on') === on));
    if (on) Sound.ensure();
  }
  // reflect the saved choice without creating audio before a click
  (() => {
    const on = Sound.enabled;
    const t = $('#sound-toggle');
    t.textContent = `Crowd sound: ${on ? 'On' : 'Off'}`;
    t.setAttribute('aria-pressed', String(on));
    $$('.seg[data-name="sound"] button').forEach((b) => b.classList.toggle('on', (b.dataset.value === 'on') === on));
  })();
  $('#sound-toggle').addEventListener('click', () => setSound(!Sound.enabled));
  $('#start-btn').addEventListener('click', () => {
    if (Sound.enabled) Sound.ensure(); // browsers only allow audio after a click
    startMatch();
  });
  $('#quick-btn').addEventListener('click', () => showPanel('quick-panel'));
  $('#career-btn').addEventListener('click', () => {
    if (Sound.enabled) Sound.ensure();
    window.CourtsideCareer.open();
  });
  $$('[data-home]').forEach((b) => b.addEventListener('click', () => showPanel('home-panel')));
  $('#quit-btn').addEventListener('click', quitMatch);

  // What career mode needs from the match engine.
  window.Courtside = {
    start(cfg) {
      if (Sound.enabled) Sound.ensure();
      startMatch(cfg);
    },
    showPanel,
    surfaces: SURFACES,
    // Average seconds to choose a rally shot, for a given time scale and surface.
    decisionTime: (ts, surface) => 1.5 * ts * (0.7 * SURFACES[surface].air + 0.3 * SURFACES[surface].after),
    setIdleLooks(you, opp) { P.look = you; A.look = opp; },
  };

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // don't steal keys while typing (e.g. your player's name)
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (S.mode === 'menu') return;
    const k = e.key;
    if (k === 'ArrowLeft') { setAim('left'); e.preventDefault(); return; }
    if (k === 'ArrowRight') { setAim('right'); e.preventDefault(); return; }
    if (k === 'ArrowUp' || k === 'ArrowDown') { setAim('center'); e.preventDefault(); return; }
    if (S.mode === 'playerServe') {
      const m = { 1: 'flat', 2: 'slice', 3: 'kick' }[k];
      if (m) serve(0, m);
      return;
    }
    const m = { 1: 'forehand', 2: 'backhand', 3: 'slice', 4: 'drop', f: 'forehand', b: 'backhand', s: 'slice', d: 'drop' }[k.toLowerCase()];
    if (m) choose(m);
  });

  // Idle scene behind the menu
  place(P, 0.8, -0.5);
  place(A, -2.7, L + 0.9);
  S.ball = { x: 1.15, y: -0.5, z: 1, visible: true };
  renderScore();
  updateButtons();
  requestAnimationFrame(frame);
})();
