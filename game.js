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
    cam: { x: W / 2, y: H / 2, z: 1 }, // broadcast camera: focus point (screen px) and zoom
    confetti: [],
    cer: null, // trophy ceremony in progress
    pointWinner: null,
    challenges: [3, 3], // reviews left this game: you, CPU
    chKey: null,
    lastCall: null,     // the line call that ended the last ball, for a review
    review: null,       // review in progress
    matchTime: 0,       // seconds on the courtside clock
    lastServe: null,    // { kmh, who } for the speed board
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
  // A stadium crowd built from three layers, all sent through a shared arena reverb:
  //  - claps: dozens of individual clappers, each with their own hands (tone), rhythm,
  //    distance and seat (pan), who react a moment late and drop out one by one;
  //  - voices: many people shouting "yeah!", "hey!", "woo!" (sung through vowel
  //    formants, men and women, each with their own pitch, glide and vibrato);
  //  - a low murmur bed of breathy crowd noise underneath.
  // Big moments (sets, the match) bring screams and the cheering swells in waves.
  const VOWELS = {
    a: [800, 1150, 2500], e: [530, 1850, 2500], o: [500, 860, 2450],
    u: [350, 650, 2400], ee: [320, 2300, 3000], ae: [690, 1660, 2450],
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const Sound = {
    ctx: null,
    noise: null,
    pink: null,
    enabled: true,
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.init(new AC());
      }
      const offline = window.OfflineAudioContext && this.ctx instanceof window.OfflineAudioContext;
      if (this.ctx.state === 'suspended' && !offline) this.ctx.resume();
      return this.ctx;
    },
    init(ac) {
      this.ctx = ac;
      const sr = ac.sampleRate;
      // white noise (claps) and pink noise (breathy murmur)
      this.noise = ac.createBuffer(1, sr * 2, sr);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.pink = ac.createBuffer(1, sr * 4, sr);
      const pk = this.pink.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < pk.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        pk[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
      // mix: dry + arena reverb -> gentle compressor (glues the crowd, no clipping)
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 14; comp.ratio.value = 3.5;
      comp.attack.value = 0.015; comp.release.value = 0.3;
      const master = ac.createGain();
      master.gain.value = 0.95;
      comp.connect(master).connect(ac.destination);
      this.dry = ac.createGain();
      this.dry.connect(comp);
      const verb = ac.createConvolver();
      verb.buffer = this.impulse(ac, 2.8);
      this.wet = ac.createGain();
      this.wet.connect(verb);
      const wetOut = ac.createGain();
      wetOut.gain.value = 0.6;
      verb.connect(wetOut).connect(comp);
    },
    // Impulse response of a big open stadium: a few early reflections, then a long dark tail.
    impulse(ac, sec) {
      const sr = ac.sampleRate, len = Math.floor(sr * sec);
      const buf = ac.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const out = buf.getChannelData(ch);
        let y = 0;
        for (let i = 0; i < len; i++) {
          const t = i / sr;
          const env = Math.exp(-t * 2.2) * (1 - t / sec);
          const a = 0.55 - 0.45 * (t / sec); // the tail gets darker as it dies away
          y += a * ((Math.random() * 2 - 1) - y);
          out[i] = y * env * (t < 0.012 ? t / 0.012 : 1);
        }
        [0.019, 0.031, 0.047, 0.066, 0.089].forEach((rt, k) => {
          const i = Math.floor((rt + ch * 0.004) * sr);
          if (i < len) out[i] += (k % 2 ? -1 : 1) * (0.5 - k * 0.07);
        });
      }
      return buf;
    },
    // Route a layer to the speakers, with some of it into the reverb.
    send(node, wet) {
      node.connect(this.dry);
      const g = this.ctx.createGain();
      g.gain.value = wet;
      node.connect(g).connect(this.wet);
    },
    panner(v) {
      const ac = this.ctx;
      if (!ac.createStereoPanner) return ac.createGain();
      const pn = ac.createStereoPanner();
      pn.pan.value = v;
      return pn;
    },

    // Breathy murmur of thousands of people under the cheering.
    bed(t0, dur, level, swell = 0.25) {
      const ac = this.ctx;
      const src = ac.createBufferSource();
      src.buffer = this.pink; src.loop = true;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.55;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1700;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(level, t0 + swell);
      g.gain.setTargetAtTime(level * 0.55, t0 + dur * 0.45, dur * 0.2);
      g.gain.setTargetAtTime(0.0001, t0 + dur * 0.8, dur * 0.12);
      src.connect(bp).connect(lp).connect(g);
      this.send(g, 0.8);
      src.start(t0, Math.random() * 3);
      src.stop(t0 + dur * 1.3 + 0.5);
    },

    // Individual people clapping. Each clapper has a steady personal rhythm.
    claps(t0, dur, power, level) {
      const ac = this.ctx;
      const bus = ac.createGain();
      bus.gain.value = level;
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 280;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 4800; lp.Q.value = 0.5;
      bus.connect(hp).connect(lp);
      this.send(lp, 0.55);
      const n = Math.round(10 + 34 * Math.min(power, 2));
      for (let k = 0; k < n; k++) {
        // cupped hands sound low and hollow, flat hands brighter
        const f = ac.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = rnd(650, 1900); f.Q.value = rnd(0.6, 1.3);
        const pan = this.panner(rnd(-0.85, 0.85));
        f.connect(pan).connect(bus);
        const near = rnd(0.25, 1);
        const rate = rnd(3.3, 5.4);
        const start = t0 + rnd(0.04, 0.4) + (k > n * 0.7 ? rnd(0.2, 0.7) : 0); // some join late
        const stop = t0 + dur * rnd(0.4, 1.0);
        for (let t = start; t < stop; t += (1 / rate) * rnd(0.9, 1.1)) {
          const left = clamp((stop - t) / (stop - t0), 0, 1);
          const src = ac.createBufferSource();
          src.buffer = this.noise;
          const g = ac.createGain();
          const amp = near * rnd(0.6, 1) * (0.35 + 0.65 * left);
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(amp, t + 0.0012);
          g.gain.setTargetAtTime(0, t + 0.0012, rnd(0.006, 0.013));
          src.connect(g).connect(f);
          src.start(t, Math.random() * 1.9, 0.08);
        }
      }
    },

    // People's voices. mood: 'cheer' (yeah! / hey! / woo!), 'scream' (high, excited)
    // or 'groan' (a falling "ohhh").
    voices(t0, n, mood, level, len = 1) {
      const ac = this.ctx;
      const bus = ac.createGain();
      bus.gain.value = level;
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 110;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = mood === 'scream' ? 4200 : 3300;
      bus.connect(hp).connect(lp);
      this.send(lp, 0.75);
      for (let k = 0; k < n; k++) {
        const female = mood === 'scream' ? Math.random() < 0.85 : Math.random() < 0.42;
        let f0 = female ? rnd(195, 300) : rnd(98, 165);
        if (mood === 'scream') f0 = female ? rnd(420, 780) : rnd(260, 380);
        const vow = mood === 'groan' ? pick(['o', 'u', 'o'])
          : mood === 'scream' ? pick(['ee', 'a', 'ae', 'ee'])
          : pick(['a', 'e', 'ae', 'o', 'a']);
        const F = VOWELS[vow].map((x) => x * (female ? 1.12 : 1) * rnd(0.95, 1.05));
        const t = t0 + (mood === 'groan' ? rnd(0, 0.25) : rnd(0.05, 0.55));
        const L = (mood === 'groan' ? rnd(0.7, 1.2) : rnd(0.35, 0.9)) * len;

        const osc = ac.createOscillator();
        osc.type = 'sawtooth';
        const fr = osc.frequency;
        if (mood === 'groan') {
          fr.setValueAtTime(f0 * 1.3, t);
          fr.exponentialRampToValueAtTime(f0 * 0.78, t + L);
        } else {
          // a yell rises fast, peaks, and sags as the breath runs out
          const peak = f0 * rnd(1.2, mood === 'scream' ? 1.45 : 1.6);
          fr.setValueAtTime(f0 * 0.88, t);
          fr.exponentialRampToValueAtTime(peak, t + rnd(0.1, 0.25));
          fr.exponentialRampToValueAtTime(f0 * rnd(0.95, 1.15), t + L);
        }
        // vibrato and a bit of wobble in the voice
        const lfo = ac.createOscillator();
        lfo.frequency.value = rnd(4.5, 6.8);
        const lg = ac.createGain();
        lg.gain.value = f0 * rnd(0.015, mood === 'scream' ? 0.05 : 0.03);
        lfo.connect(lg).connect(fr);

        // vocal tract: three formants in parallel
        const env = ac.createGain();
        [1, 0.55, 0.22].forEach((gn, i) => {
          const bp = ac.createBiquadFilter();
          bp.type = 'bandpass'; bp.frequency.value = F[i]; bp.Q.value = F[i] / rnd(70, 120);
          const fg = ac.createGain();
          fg.gain.value = gn * 3.2;
          osc.connect(bp).connect(fg).connect(env);
        });
        const amp = rnd(0.35, 1);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(amp, t + rnd(0.04, 0.12));
        env.gain.setTargetAtTime(amp * 0.7, t + 0.15, L * 0.5);
        env.gain.setTargetAtTime(0.0001, t + L, 0.09);
        env.connect(this.panner(rnd(-0.9, 0.9))).connect(bus);
        const end = t + L + 0.6;
        osc.start(t); lfo.start(t);
        osc.stop(end); lfo.stop(end);
      }
    },

    // Applause for a point (power ~0.5-1), a set (~1.5) or the match (~2).
    // Bigger moments bring more voices, screams, and the cheering swells in waves.
    applause(power = 1, dur = 2.4) {
      if (!this.enabled) return;
      const ac = this.ensure();
      if (!ac) return;
      const t0 = ac.currentTime + 0.03;
      const p = Math.max(0.2, power);
      this.bed(t0, dur, 0.05 + 0.07 * Math.min(p, 2.2), p > 1.2 ? 0.5 : 0.25);
      this.claps(t0, dur, p, 0.07 + 0.02 * Math.min(p, 2));
      const waves = p >= 1.8 ? 3 : p >= 1.2 ? 2 : 1;
      for (let i = 0; i < waves; i++) {
        const at = t0 + i * Math.min(1.6, dur * 0.22);
        const grow = 1 + i * 0.35; // each wave louder than the last
        const n = Math.round((2 + 9 * p) * grow);
        this.voices(at, n, 'cheer', (0.016 + 0.01 * Math.min(p, 2)) * grow, p > 1.2 ? 1.6 : 1);
        if (p > 1.2) this.voices(at + 0.1, Math.round(4 + 6 * (p - 1.2) * grow), 'scream', 0.012 * grow, 1.3);
      }
    },
    // A disappointed "ohhh" from the crowd.
    groan() {
      if (!this.enabled) return;
      const ac = this.ensure();
      if (!ac) return;
      const t0 = ac.currentTime + 0.03;
      this.bed(t0, 1.3, 0.035, 0.12);
      this.voices(t0, 18, 'groan', 0.018);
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
    else if (inc.kind === 'lob') { txt = 'Lob, smash it!'; col = 'var(--good)'; }
    else if (inc.kind === 'smash') { txt = 'SMASH!'; col = 'var(--bad)'; }
    else if (inc.kind === 'deeplob') { txt = 'Lob over you!'; col = 'var(--warn)'; }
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
        enabled = shot === 'smash' ? !!d.high : shot === 'lob' ? !!d.oppNet && !d.high : shot === 'slice' || shot === 'drop' ||
          (shot === 'forehand' && d.side === 'fh') || (shot === 'backhand' && d.side === 'bh');
      }
      b.disabled = !enabled && !(d && d.choice === shot);
      b.classList.toggle('live', !!(d && !d.choice && enabled &&
        (d.high ? shot === 'smash' : shot === 'forehand' || shot === 'backhand')));
      b.classList.toggle('chosen', !!(d && d.choice === shot));
      if (shot === 'slice') {
        b.querySelector('.t').textContent = d ? (d.side === 'fh' ? 'Forehand slice' : 'Backhand slice') : 'Slice';
      }
    });
    $('#serve-row').classList.toggle('hidden', S.mode !== 'playerServe');
    const ch = $('#challenge-btn');
    if (ch) {
    ch.hidden = S.mode === 'menu' || S.mode === 'ceremony';
    ch.disabled = !canChallenge(0);
    ch.classList.toggle('live', canChallenge(0));
    $('#challenge-left').textContent = `${S.challenges[0]} left · ${S.names.short[1]} ${S.challenges[1]}`;
    }
    updateAimLabels();
    $('#serve-label').textContent = S.serveNum === 1 ? '1st serve' : '2nd serve';
    if (S.mode !== 'playerServe' && !d) timerFill.style.width = '0';
  }

  function setAim(a) {
    S.aim = a;
    $$('#aim button').forEach((b) => b.classList.toggle('on', b.dataset.aim === a));
  }

  // Button sub-labels explain where each arrow sends the ball right now.
  function updateAimLabels() {
    const serving = S.mode === 'playerServe';
    const sub = serving
      ? { left: cap(serveAimWord('left')), center: 'Middle of the box', right: cap(serveAimWord('right')) }
      : { left: 'Left side', center: 'Middle', right: 'Right side' };
    $$('#aim button').forEach((b) => { b.querySelector('small').textContent = sub[b.dataset.aim]; });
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
      S.isFinal = !!cfg.isFinal;
      S.isCareer = true;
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
      S.isFinal = false;
      S.isCareer = false;
    }
    const surfKey = Object.keys(SURFACES).find((k) => SURFACES[k] === S.surf);
    const tag = $('#surface-tag');
    tag.textContent = `${S.surf.name} · ${S.surf.label}`;
    tag.className = `surface-tag ${surfKey}`;
    $('#match-title').textContent = S.title;
    $('#quit-btn').hidden = false;
    umpireSay('Ready… play!', 2);
    S.score = newScore();
    S.matchTime = 0;
    S.lastServe = null;
    S.lastCall = null;
    S.review = null;
    S.chKey = null;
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
    P.serve = A.serve = null;
    P.cel = A.cel = null;
    S.handshake = false;
    S.cer = null;
    S.review = null;
    S.lastCall = null;
    S.confetti = [];
    $('#ceremony-btn').hidden = true;
    $('#quit-btn').hidden = true;
    updateButtons();
    $('#overlay').classList.remove('hidden');
    $$('#overlay > .panel').forEach((p) => p.classList.toggle('hidden', p.id !== id));
    $('#overlay').scrollTop = 0;
  }

  function startPoint() {
    S.lastCall = null;
    S.hitAt = null;
    const key = `${S.score.sets.length}:${S.score.games.join('-')}`;
    if (key !== S.chKey) { S.chKey = key; S.challenges = [3, 3]; } // 3 reviews each, every game
    S.pointWinner = null;
    S.handshake = false;
    S.co = null;
    P.cel = A.cel = null;
    S.segs = [];
    S.decision = null;
    S.incoming = null;
    S.rally = 0;
    S.aiOOP = S.playerOOP = false;
    S.serveNum = 1;
    setIncoming(null);
    setupServe();
  }

  // Where both players stand for the next serve.
  function servePlaces() {
    const deuce = isDeuceSide();
    return currentServer() === 0
      ? { p: [deuce ? 0.8 : -0.8, -0.5], a: [deuce ? -2.7 : 2.7, L + 0.9] }
      : { a: [deuce ? -0.8 : 0.8, L + 0.5], p: [deuce ? 2.7 : -2.7, -0.9] };
  }

  function setupServe() {
    S.segs = [];
    S.decision = null;
    const srv = currentServer();
    const deuce = isDeuceSide();
    const sp = servePlaces();
    place(P, ...sp.p);
    place(A, ...sp.a);
    const s = srv === 0 ? P : A;
    P.serve = A.serve = null;
    S.ball = { x: s.x - racketSide(s) * 0.22, y: s.y, z: SHOULDER_H - 0.44, visible: true };
    startServeIdle(s);
    updateRally();
    renderScore();
    const tag = S.score.tiebreak ? 'Tiebreak' : (deuce ? 'Deuce court' : 'Ad court');
    if (srv === 0) {
      S.mode = 'playerServe';
      say(`${S.serveNum === 1 ? 'Your serve' : 'Second serve'} (${tag}). Pick a serve.`);
    } else {
      S.mode = 'aiServe';
      say(`${OPP()} to serve${S.serveNum === 2 ? ' (second serve)' : ''}. Get ready to return. (${tag})`);
      later(1700, aiServe);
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

  // ---------- Service motion ----------
  // Where the toss goes, per serve: flat a little in front of the hitting shoulder,
  // slice out to the side, kick above and slightly behind the head.
  const TOSS = {
    flat:  { dx: 0.16, fwd: 0.32, peak: 0.42, ang: 0.08 },
    slice: { dx: 0.4,  fwd: 0.24, peak: 0.36, ang: 0.38 },
    kick:  { dx: -0.04, fwd: 0.02, peak: 0.55, ang: -0.18 },
  };
  const SHOULDER_H = 1.42; // standing shoulder height in the drawing (m)
  const T_RELEASE = 0.62, T_PEAK = 1.05;

  // Server's racket side on screen: you (seen from behind) +1, the CPU (facing you) -1.
  const racketSide = (e) => (e === P ? 1 : -1);

  // Ball contact point at full stretch: arm straight up, racket head above the hand.
  function serveContact(e, kind) {
    const tz = TOSS[kind];
    const sg = racketSide(e);
    const handH = SHOULDER_H + 0.07 + 0.5;
    return {
      x: e.x + sg * (tz.dx + Math.sin(tz.ang) * 0.49),
      y: e.y + (e === P ? 1 : -1) * tz.fwd,
      z: handH + Math.cos(tz.ang) * 0.49,
    };
  }

  // Waiting to serve: bounce the ball a couple of times like a real server.
  function startServeIdle(e) {
    e.serve = { idle: true, t: 0 };
    e.side = 'fh';
  }

  function serve(srv, kind) {
    const e = srv === 0 ? P : A;
    if (S.mode !== (srv === 0 ? 'playerServe' : 'aiServe')) return;
    S.mode = 'serving';
    S.lastCall = null;
    updateButtons();
    const tz = TOSS[kind];
    const c = serveContact(e, kind);
    const sg = racketSide(e);
    // toss released from the hand above the head, rises to its peak, drops into the strike zone
    const rel = { x: e.x + sg * tz.dx * 0.6, y: e.y, z: SHOULDER_H - 0.08 + 0.56 };
    const peakZ = c.z + tz.peak;
    const g = 2 * (peakZ - rel.z) / Math.pow(T_PEAK - T_RELEASE, 2);
    const tC = T_PEAK + Math.sqrt(2 * tz.peak / g);
    e.serve = { idle: false, t: 0, kind, srv, rel, c, g, peakZ, tC, hit: false };
    e.side = 'fh';
    if (srv === 0) say(`Tossing for the ${SERVES[kind].name}…`);
  }

  function stepServe(e, dt) {
    const sv = e.serve;
    sv.t += dt;
    if (sv.idle) {
      // dribble: hand at hip height, ball drops to the court and comes back up
      if (S.mode === 'playerServe' || S.mode === 'aiServe') {
        const u = (sv.t % 0.75) / 0.75;
        const hand = SHOULDER_H - 0.44;
        S.ball.x = e.x - racketSide(e) * 0.22;
        S.ball.y = e.y;
        S.ball.z = sv.t > 2.25 ? hand : hand * Math.pow(2 * u - 1, 2);
        S.ball.visible = true;
      }
      return;
    }
    const t = sv.t;
    if (!sv.hit) {
      if (t < T_RELEASE) {
        // ball rides up in the tossing hand
        const ps = servePose(e);
        const sh = SHOULDER_H - ps.crouch + ps.lift;
        S.ball.x = e.x + racketSide(e) * ps.th[0];
        S.ball.y = e.y;
        S.ball.z = sh + ps.th[1] + 0.04;
      } else {
        const tt = t - T_RELEASE;
        const span = sv.tC - T_RELEASE;
        S.ball.x = lerp(sv.rel.x, sv.c.x, tt / span);
        S.ball.y = lerp(sv.rel.y, sv.c.y, tt / span);
        const v0 = sv.g * (T_PEAK - T_RELEASE);
        S.ball.z = sv.rel.z + v0 * tt - 0.5 * sv.g * tt * tt;
      }
      S.ball.visible = true;
      if (t >= sv.tC) {
        sv.hit = true;
        S.ball = { ...sv.c, visible: true };
        hitServe(sv.srv, sv.kind, { ...sv.c });
      }
    } else if (t > sv.tC + 0.75 || e.swing > 0) {
      e.serve = null;
    }
  }

  const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

  // Arm/racket keyframes for the service motion. dx is toward the racket side (×racketSide),
  // h is relative to shoulder height. Returns the interpolated pose at time t.
  // ---------- Groundstrokes ----------
  // Keyframes around the moment of contact (t = 0, in seconds): take the racket back
  // as the ball comes, drop the head, swing through with the arm extended at contact,
  // then follow through. Hands are [toward the hitting side, height vs shoulders],
  // ang is the racket angle (0 = straight up, + = out to the hitting side).
  const SWING_BEFORE = 0.62, SWING_AFTER = 0.6;
  const READY = [[0.2, -0.45], [0.04, -0.42], 0.9, 0.04, 0, 0];
  const STROKES = {
    // topspin forehand: unit turn with the off hand pointing at the ball, racket loops
    // back and drops, meets the ball out in front, then wraps over the other shoulder
    fh: [
      [-SWING_BEFORE, ...READY],
      [-0.22, [0.5, -0.12], [0.2, -0.06], 1.9, 0.1, 0, 0.05],
      [-0.08, [0.5, -0.44], [0.05, -0.16], 2.75, 0.12, 0, 0.02],
      [0, [0.66, -0.26], [-0.12, -0.2], 1.55, 0.1, 0, -0.02],
      [0.16, [0.05, 0.1], [-0.3, -0.24], -0.9, 0.07, 0.02, -0.06],
      [0.32, [-0.3, 0.16], [-0.32, -0.2], -2.4, 0.05, 0, -0.06],
      [SWING_AFTER, ...READY],
    ],
    // two-handed backhand: both hands on the grip the whole way, finishing high
    bh: [
      [-SWING_BEFORE, ...READY],
      [-0.22, [0.46, -0.14], [0.37, -0.16], 1.9, 0.1, 0, 0.05],
      [-0.08, [0.48, -0.42], [0.4, -0.44], 2.75, 0.12, 0, 0.02],
      [0, [0.62, -0.27], [0.52, -0.29], 1.55, 0.1, 0, -0.02],
      [0.16, [0.06, 0.1], [0.0, 0.06], -0.8, 0.07, 0.02, -0.06],
      [0.32, [-0.22, 0.2], [-0.28, 0.14], -2.5, 0.05, 0, -0.06],
      [SWING_AFTER, ...READY],
    ],
    // slice: racket high and open behind, cuts down through the ball, finishes out in front
    slice: [
      [-SWING_BEFORE, ...READY],
      [-0.24, [0.46, 0.12], [0.12, -0.06], 0.55, 0.12, 0, 0.04],
      [0, [0.62, -0.22], [-0.24, -0.14], 1.45, 0.14, 0, 0],
      [0.2, [0.32, -0.3], [-0.46, -0.1], 0.35, 0.1, 0, -0.03],
      [0.34, [0.28, -0.32], [-0.44, -0.12], 0.3, 0.08, 0, -0.02],
      [SWING_AFTER, ...READY],
    ],
    // overhead smash: turn side-on with the off hand pointing up at the ball, racket
    // drops behind the head, then a leap up into a fully extended reach and a snap down
    smash: [
      [-SWING_BEFORE, ...READY],
      [-0.42, [0.32, 0.12], [-0.16, 0.5], 2.5, 0.08, 0, 0.04],
      [-0.13, [0.22, 0.14], [-0.12, 0.56], 3.0, 0.11, 0, 0.06],
      [0, [0.16, 0.56], [-0.12, -0.06], 0.12, 0, 0.09, -0.04],
      [0.16, [-0.08, -0.12], [-0.2, -0.28], -1.9, 0.07, 0.03, -0.09],
      [0.32, [-0.3, -0.52], [-0.22, -0.36], -2.5, 0.08, 0, -0.07],
      [SWING_AFTER, ...READY],
    ],
    // lob: racket low with an open face, then lifted up and over, finishing high
    lob: [
      [-SWING_BEFORE, ...READY],
      [-0.24, [0.46, -0.32], [0.15, -0.1], 2.25, 0.14, 0, 0.04],
      [0, [0.6, -0.32], [-0.15, -0.2], 1.8, 0.14, 0, 0],
      [0.22, [0.4, 0.34], [-0.3, -0.15], 0.6, 0.06, 0.02, -0.06],
      [0.36, [0.3, 0.42], [-0.3, -0.18], 0.4, 0.05, 0, -0.05],
      [SWING_AFTER, ...READY],
    ],
    // drop shot: a short, soft version of the slice
    drop: [
      [-SWING_BEFORE, ...READY],
      [-0.22, [0.4, 0.02], [0.1, -0.1], 0.7, 0.1, 0, 0.03],
      [0, [0.52, -0.24], [-0.2, -0.2], 1.35, 0.14, 0, 0],
      [0.2, [0.44, -0.3], [-0.3, -0.18], 0.75, 0.12, 0, 0],
      [SWING_AFTER, ...READY],
    ],
  };

  function strokePose(e) {
    const who = e === P ? 0 : 1;
    let t, key;
    if (e.swing > 0) {
      t = (1 - e.swing) * SWING_AFTER;
      key = e.stroke;
    } else if (S.hitAt && S.hitAt.who === who && !e.serve) {
      t = S.time - S.hitAt.at;
      if (t < -SWING_BEFORE || t >= 0) return null;
      // your racket goes back for the shot you picked; the CPU shapes up for a drive
      const ch = who === 0 && S.decision && S.decision.choice;
      key = ch ? { forehand: 'fh', backhand: 'bh', slice: 'slice', drop: 'drop', smash: 'smash', lob: 'lob' }[ch]
        : S.hitAt.key || e.side;
    } else return null;
    const K = STROKES[key] || STROKES[e.side] || STROKES.fh;
    // + is toward the hitting side on screen (mirrors for backhands and for the CPU)
    const sg = (e.side === 'fh') === (e === P) ? 1 : -1;
    let i = 0;
    while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1];
    const k = smooth((t - a[0]) / (b[0] - a[0]));
    const L2 = (p, q) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
    return {
      rh: L2(a[1], b[1]), th: L2(a[2], b[2]), ang: sg * lerp(a[3], b[3], k),
      crouch: lerp(a[4], b[4], k), lift: lerp(a[5], b[5], k), lean: sg * lerp(a[6], b[6], k),
    };
  }

  function servePose(e) {
    const sv = e.serve;
    const sg = racketSide(e);
    if (sv.idle) {
      const u = (sv.t % 0.75) / 0.75;
      const dip = sv.t > 2.25 ? 0 : Math.max(0, 1 - Math.abs(u - 0.5) * 4) * 0.06;
      return { rh: [0.24, -0.42], th: [-0.22, -0.44 - dip], ang: 0.55, crouch: 0.03, lift: 0 };
    }
    const tz = TOSS[sv.kind];
    const tC = sv.tC;
    const K = [
      // t, racket hand, toss hand, racket angle, knee bend, jump
      [0, [0.24, -0.42], [-0.22, -0.44], 0.55, 0.03, 0],
      [0.32, [0.34, -0.62], [-0.14, -0.6], 2.6, 0.04, 0],
      [T_RELEASE, [0.42, -0.18], [tz.dx * 0.6, 0.56], 1.95, 0.08, 0],
      [T_PEAK - 0.04, [0.33, 0.04], [tz.dx * 0.6, 0.58], 0.35, 0.14, 0],
      [tC - 0.13, [0.22, 0.1], [tz.dx * 0.5, 0.3], 2.95, 0.07, 0.03],
      [tC, [tz.dx, 0.5], [-0.12, -0.12], tz.ang, 0, 0.07],
      [tC + 0.28, [-0.26, -0.56], [-0.18, -0.3], -2.3, 0.05, 0.02],
      [tC + 0.75, [0.2, -0.45], [-0.27, -0.5], 0.9, 0, 0],
    ];
    let i = 0;
    while (i < K.length - 2 && sv.t > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1];
    const k = smooth((sv.t - a[0]) / (b[0] - a[0]));
    const L2 = (p, q) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
    return {
      rh: L2(a[1], b[1]), th: L2(a[2], b[2]), ang: sg * lerp(a[3], b[3], k),
      crouch: lerp(a[4], b[4], k), lift: lerp(a[5], b[5], k),
    };
  }

  // Which way each aim button sends a serve from the current court.
  function serveAimWord(aim) {
    const deuce = isDeuceSide();
    if (aim === 'center') return 'straight down the middle';
    // deuce court: box is on your left, so left = wide, right = the T
    return (aim === 'left') === deuce ? 'out wide' : 'down the T';
  }

  // Target spot for your serve or shot (used for the court arrow too).
  function aimTarget(kind) {
    if (kind === 'serve') {
      const sign = isDeuceSide() ? -1 : 1;
      const lo = Math.min(0, sign * SW), hi = Math.max(0, sign * SW);
      const x = { left: lo + 0.6, center: (lo + hi) / 2, right: hi - 0.6 }[S.aim];
      return { x, y: HALF + SVC - 1.0 };
    }
    return { x: { left: -2.95, center: 0, right: 2.95 }[S.aim], y: L - 3.2 };
  }

  function hitServe(srv, kind, from) {
    S.mode = 'rally';
    updateButtons();
    const sp = SERVES[kind];
    const deuce = isDeuceSide();
    S.ball = { ...from, visible: true };
    // speed gun: flat serves are fastest, second serves slower, better servers hit harder
    const base = { flat: 196, slice: 178, kick: 160 }[kind];
    const power = srv === 0 ? skillMod('serve') * 40 : (S.skill - 0.5) * 24;
    S.lastServe = { who: srv, kmh: Math.round(base + power - (S.serveNum === 2 ? 14 : 0) + rand(-7, 7)) };
    const sign = srv === 0 ? (deuce ? -1 : 1) : (deuce ? 1 : -1);
    const toward = srv === 0 ? 1 : -1;
    let bx;
    if (srv === 0) {
      // your aim: left / straight / right inside the service box
      const lo = Math.min(0, sign * SW), hi = Math.max(0, sign * SW);
      const curl = kind === 'slice' ? -0.3 : kind === 'kick' ? 0.2 : 0;
      bx = clamp(aimTarget('serve').x + curl + rand(-0.3, 0.3), lo + 0.2, hi - 0.2);
    } else {
      bx = sign * clamp(sp.x + rand(-0.35, 0.35), 0.25, SW - 0.2);
    }
    const by = HALF + toward * (SVC - rand(0.4, 1.6));
    const total = (1.35 - 0.45 * sp.pr) * sp.speed * S.ts;
    const edge = srv === 0 && S.aim !== 'center';

    let faultChance = sp.fault;
    if (srv === 1) faultChance = Math.max(0.03, faultChance - 0.08 * S.skill - (S.serveNum === 2 ? 0.03 : 0));
    else faultChance = Math.max(0.03, faultChance * (1 - 0.6 * skillMod('serve')) + (edge ? 0.03 : -0.03));
    
    if (Math.random() < faultChance) {
      const r = Math.random();
      const done = () => {
        S.mode = 'pointOver'; // the ball is dead: time to challenge before the next serve
        flash('FAULT', '#fbbf24');
        if (r < 0.45) umpireSay('Fault', 1.6);
        if (S.serveNum === 1) {
          S.serveNum = 2;
          say(`Fault on the ${sp.name}.`);
          const c = S.lastCall;
          if (c && c.challenger === srv) { c.fault1 = true; aiMaybeChallenge(); updateButtons(); }
          // a little longer to think about a challenge when the call went against you
          later(canChallenge(0) ? 2000 : 1100, () => { if (S.mode !== 'review') setupServe(); });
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
        const deep = r < 0.75;
        let fx = deep ? bx : sign * (SW + rand(0.2, 0.9));
        let fy = deep ? HALF + toward * (SVC + rand(0.3, 1.3)) : by;
        // sometimes it's tight: just past the line, or the judge has missed it touching
        if (Math.random() < 0.35) {
          const dd = Math.random() < 0.3 ? rand(0, 0.03) : rand(0.04, 0.1);
          if (deep) fy = HALF + toward * (SVC + dd); else fx = sign * (SW + dd);
        }
        const fault = makeCall(fx, fy, 'out', srv, 'serve',
          deep ? { axis: 'y', at: HALF + toward * SVC, out: toward, name: 'service line' }
            : { axis: 'x', at: sign * SW, out: sign, name: 'sideline' });
        addSeg(from, { x: fx, y: fy, z: 0 }, total * 0.7, sp.peak, () => {
          mark({ x: fx, y: fy });
          S.lastCall = fault;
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
    else pressure += 0.12 * skillMod('serve') + (edge ? 0.05 : -0.05);
    pressure = clamp(pressure, 0.05, 0.95);
    const aceChance = sp.ace * S.surf.ace * (srv === 1 ? 0.4 + S.skill * 0.6 : (1 + skillMod('serve')) * (edge ? 1.3 : 0.5));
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
    say(srv === 0 ? `You hit a ${sp.name} ${serveAimWord(S.aim)}…` : `${OPP()} serves: ${sp.name}. Pick your return!`);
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
      let call = null;
      if (o.kind !== 'drop' && o.kind !== 'smash') { // a smash lands mid-court: nothing to call
        const base = r === 0 ? 0 : L;
        if (Math.random() < 0.3) {
          // close to the line: called in, but it might have been just out
          const dd = Math.random() < 0.7 ? rand(-0.05, 0.03) : rand(0.04, 0.08);
          if (o.kind === 'serve') o.bounce.y = HALF + dir * (SVC + dd);
          else o.bounce.x = (Math.sign(o.bounce.x) || 1) * (SW + dd);
        }
        const bx = o.bounce.x, by = o.bounce.y;
        const sx = Math.sign(bx) || 1;
        const lineY = o.kind === 'serve'
          ? { axis: 'y', at: HALF + dir * SVC, out: dir, name: 'service line' }
          : { axis: 'y', at: base, out: dir, name: 'baseline' };
        const dY = (by - lineY.at) * dir, dX = Math.abs(bx) - SW;
        call = makeCall(bx, by, 'in', r, o.kind === 'serve' ? 'serve' : 'rally',
          dX > dY ? { axis: 'x', at: sx * SW, out: sx, name: 'sideline' } : lineY);
      }
      const finish = () => {
        S.stats[1 - r].winners++;
        if (o.kind === 'serve') S.stats[1 - r].aces++;
        pointTo(1 - r, o.winMsg || (r === 1 ? 'Clean winner!' : `${OPP()} hits a winner past you.`), true);
      };
      addSeg(o.from, { ...o.bounce, z: 0 }, d1, o.peak1, () => {
        mark(o.bounce);
        if (call) S.lastCall = call;
        flash(o.kind === 'serve' ? 'ACE!' : o.kind === 'smash' ? 'SMASH!' : 'WINNER!', r === 1 ? '#d9f24a' : '#f87171');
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

    const hit = () => (r === 0 ? playerContact() : aiContact());
    if (o.volley) {
      // taken out of the air at the net (a volley, or an overhead off a lob)
      o.total = o.total * S.surf.air;
      addSeg(o.from, o.contact, o.total, o.peak1, hit);
    } else {
      addSeg(o.from, { ...o.bounce, z: 0 }, d1, o.peak1, () => mark(o.bounce));
      addSeg(o.bounce, o.contact, d2, o.peak2, hit);
    }
    S.incoming = o.inc;
    S.hitAt = { who: r, at: S.time + o.total, key: o.kind === 'lob' ? 'smash' : null };

    const off = o.kind === 'lob' ? 0.22 : 0.75; // get right under an overhead
    if (r === 0) {
      const side = o.kind === 'lob' || o.contact.x >= P.x - 0.1 ? 'fh' : 'bh';
      P.side = side;
      moveTo(P, o.contact.x + (side === 'fh' ? -off : off), o.contact.y, o.total * 0.85);
      openDecision(side, o.total, o.inc);
    } else {
      const side = o.kind === 'lob' || o.contact.x <= A.x + 0.1 ? 'fh' : 'bh';
      A.side = side;
      moveTo(A, o.contact.x + (side === 'fh' ? off : -off), o.contact.y, o.total * 0.85);
    }
  }

  function openDecision(side, total, inc) {
    S.decision = { side, total, start: S.time, choice: null, prep: 0, high: inc.kind === 'lob', oppNet: atNet(A) };
    setIncoming(inc);
    const sideTxt = side === 'fh'
      ? '<span class="fh">FOREHAND</span>'
      : '<span class="bh">BACKHAND</span>';
    const extra = inc.kind === 'drop' ? ' Drop shot, so sprint forward!' : inc.kind === 'serve' ? ' Return of serve.' : '';
    if (inc.kind === 'lob') say(`${OPP()} throws up a lob over you at the net. <b>SMASH it!</b> (5 or M)`);
    else if (inc.kind === 'smash') say(`${OPP()} smashes it at you! React!`);
    else if (inc.kind === 'deeplob') say(`${OPP()}'s lob goes over your head! Run it down…`);
    else if (inc.kind === 'drop' && inc.perfect) say(`Superb drop shot from ${OPP()}! Sprint, you <i>might</i> get there…`);
    else if (atNet(A) && inc.kind !== 'drop') say(`Ball coming to your ${sideTxt}. ${OPP()} is at the net: pass them, <b>lob</b> it deep (6 or L) or drop it short!`);
    else say(`Ball coming to your ${sideTxt}.${extra} ${atNet(P) ? 'Volley it!' : 'Choose a shot!'}`);
    updateButtons();
  }

  function choose(shot) {
    const d = S.decision;
    if (!d || d.choice) return;
    if (shot === 'forehand' && d.side !== 'fh') return;
    if (shot === 'backhand' && d.side !== 'bh') return;
    if (shot === 'smash' && !d.high) return;
    if (shot === 'lob' && (!d.oppNet || d.high)) return;
    d.choice = shot;
    d.prep = clamp(1 - (S.time - d.start) / d.total, 0, 1);
    const q = d.prep > 0.7 ? 'Early prep, great.' : d.prep > 0.4 ? 'Decent prep.' : 'Rushed!';
    const names = { forehand: 'Forehand', backhand: 'Backhand', slice: 'Slice', drop: 'Drop shot', smash: 'Smash', lob: 'Lob' };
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
    P.stroke = { forehand: 'fh', backhand: 'bh', slice: 'slice', drop: 'drop', smash: 'smash', lob: 'lob' }[d.choice];
    const shot = d.choice, prep = d.prep, p = inc.pressure;
    const lateness = 1 - prep;
    const aimRisk = S.aim === 'center' ? 0 : 0.04;
    const fromDrop = inc.kind === 'drop';
    const wasAtNet = atNet(P);

    let kind, err, pr, dropWin = 0;
    if (shot === 'smash') {
      // a put-away: huge pace from up high, rarely comes back
      kind = 'smash';
      err = 0.05 + lateness * 0.14 + aimRisk * 0.5;
      pr = 0.97;
    } else if (shot === 'lob') {
      // over the net player's head; for a lob, pr is how likely it is to clear them
      kind = 'lob';
      err = 0.06 + p * 0.2 + lateness * 0.1 + aimRisk * 0.5;
      pr = 0.38 + prep * 0.32 - p * 0.15;
    } else if (shot === 'forehand') {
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
      dropWin = clamp(0.2 + prep * 0.3 - p * 0.3 - (S.aiOOP ? 0.25 : 0), 0.03, 0.5);
    }
    if (inc.kind === 'serve' && kind === 'drive') err += 0.03;
    // a lob over your head is awkward to play any other way than a smash
    if (inc.kind === 'lob' && kind !== 'smash') err += 0.14;
    // a CPU smash is very hard to get back at all
    if (inc.kind === 'smash') err += 0.25;
    // running back for a lob: hard to do much more than get it back
    if (inc.kind === 'deeplob') { err += 0.12; if (kind === 'drive') pr -= 0.2; }
    if (kind === 'lob') err -= 0.05 * skillMod('touch');

    // Career skills (no effect in quick matches)
    if (kind === 'drive') pr += 0.15 * skillMod('power');
    if (kind === 'smash') err -= 0.04 * skillMod('power');
    if (kind === 'slice') err -= 0.03 * skillMod('touch');
    if (kind === 'drop') {
      err -= 0.1 * skillMod('touch');
      dropWin = clamp(dropWin + 0.15 * skillMod('touch'), 0.02, 0.5);
    }
    err *= 1 - 0.6 * skillMod('control');

    // Aim: lines add pressure; hitting away from the CPU (open court) adds more.
    let aimX;
    if (S.aim === 'center') aimX = rand(-0.7, 0.7);
    else {
      const sgn = S.aim === 'left' ? -1 : 1;
      aimX = sgn * rand(2.5, 3.4);
      if (kind !== 'drop' && kind !== 'smash' && kind !== 'lob') {
        pr += 0.08;
        if (Math.abs(A.x) > 0.6 && Math.sign(A.x) !== sgn) pr += 0.12;
      }
    }
    if (S.aiOOP && kind !== 'drop' && kind !== 'lob') pr += 0.25;
    S.aiOOP = false;
    if (fromDrop || inc.kind === 'deeplob') S.playerOOP = true;
    pr = clamp(pr, 0.05, 0.97);
    err = clamp(err, 0.01, 0.85);

    // Net play: stay in after a volley or smash, and follow a big attacking drive in.
    let toNet = fromDrop || wasAtNet;
    if (!toNet && kind === 'drive' && pr > 0.68 && Math.random() < 0.55) {
      toNet = true;
      later(250, () => say('You follow it in to the net!'));
    }
    moveTo(P, P.x * 0.35, toNet ? HALF - (wasAtNet ? 2.6 : 3.2) : -0.6, 0.9 * S.ts);

    if (Math.random() < err) {
      S.stats[0].errors++;
      errorFlight(0, kind, (type) => pointTo(1, errorText(0, shot, type)));
      return;
    }
    S.rally++;
    updateRally();
    setIncoming(null);
    // a soft reply to a CPU waiting at the net sits up for an overhead
    if (atNet(A) && kind !== 'smash' && kind !== 'drop' && kind !== 'lob' && (kind === 'slice' || pr < 0.4) && Math.random() < 0.4) {
      say(`Your reply floats up and ${OPP()} is waiting at the net…`);
      shoot(0, 'lob', 0.2, rand(-1, 1), 0, 'lob');
      return;
    }
    shoot(0, kind, pr, aimX, dropWin, shot);
  }

  function errorText(who, shot, type) {
    const n = { forehand: 'forehand', backhand: 'backhand', slice: 'slice', drop: 'drop shot', drive: 'drive', smash: 'smash', lob: 'lob' }[shot] || 'shot';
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
    const type = kind === 'lob' ? (r < 0.12 ? 'net' : r < 0.8 ? 'long' : 'wide')
      : soft ? (r < 0.62 ? 'net' : r < 0.8 ? 'long' : 'wide') : (r < 0.4 ? 'net' : r < 0.72 ? 'long' : 'wide');
    const dur = (kind === 'smash' ? 0.7 : 1.2) * S.ts;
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
      // now and then it's tight: just out, or actually clipping the line
      if (Math.random() < 0.3) {
        const dd = Math.random() < 0.3 ? rand(0, 0.03) : rand(0.04, 0.11);
        if (Math.abs(bx) > SW) bx = Math.sign(bx) * (SW + dd);
        else by = farBase + dir * dd;
      }
      const dX = Math.abs(bx) - SW, dY = (by - farBase) * dir;
      const sx = Math.sign(bx) || 1;
      const outCall = makeCall(bx, by, 'out', hitter, 'rally', dX > dY
        ? { axis: 'x', at: sx * SW, out: sx, name: 'sideline' }
        : { axis: 'y', at: farBase, out: dir, name: 'baseline' });
      addSeg(from, { x: bx, y: by, z: 0 }, dur * (kind === 'lob' ? 1.5 : 0.75), kind === 'slice' ? 0.7 : kind === 'lob' ? 5 : 1.4, () => {
        mark({ x: bx, y: by });
        S.lastCall = outCall;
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
    const recv = r === 0 ? P : A;
    const recvAtNet = atNet(recv);
    // a lob either clears the net player (pr = chance) or sits up for their smash
    let deepLob = false;
    if (kind === 'lob') deepLob = Math.random() < clamp(pr, 0.1, 0.8);
    let by;
    if (kind === 'drive') by = farBase - dir * rand(1.6, 4.5);
    else if (kind === 'slice') by = farBase - dir * rand(2.8, 6);
    else if (kind === 'smash') by = HALF + dir * rand(3.6, 7.2);       // hammered down mid-court
    else if (kind === 'lob') by = farBase - dir * rand(0.8, 2.2);      // only lands if it clears them
    else by = HALF + dir * rand(1.0, 2.4);
    const bx = clamp(aimX, -SW + 0.3, SW - 0.3);

    let contact = kind === 'drop'
      ? { x: bx + rand(-0.3, 0.3), y: by + dir * 1.7, z: 0.35 }
      : { x: clamp(bx + (bx - from.x) * 0.22, -6, 6), y: farBase + dir * 0.7, z: 0.9 };
    let volley = false;
    if (kind === 'smash') {
      // it kicks up high off the court; a defender has to scramble well back for it
      contact = { x: clamp(bx * 1.25, -6.5, 6.5), y: farBase + dir * rand(1.6, 3), z: 1.5 };
    } else if (kind === 'lob' && deepLob) {
      // over their head: they have to turn and chase it back to the baseline
      contact = { x: clamp(bx * 1.1, -SW - 0.5, SW + 0.5), y: farBase + dir * rand(1.2, 2.2), z: 1.1 };
    } else if (kind === 'lob') {
      // floats over the net player: they meet it up high with an overhead
      volley = true;
      contact = { x: clamp(recv.tx + rand(-0.5, 0.5), -SW, SW), y: recv.ty + dir * rand(0.2, 0.9), z: 2.55 };
    } else if (recvAtNet && kind !== 'drop') {
      // a volley at the net, unless it's a passing shot (handled below)
      volley = true;
      contact = { x: clamp(lerp(bx, recv.tx, 0.55), -SW - 0.6, SW + 0.6), y: recv.ty, z: kind === 'slice' ? 0.6 : 1.05 };
    }

    // Surface effects on how hard the shot is to handle.
    const surf = S.surf;
    if (kind === 'drive') pr += surf.pace;
    else if (kind === 'slice') pr += surf.slice;
    else if (kind === 'drop') {
      // a drop to someone already at the net is easy to reach
      if (recvAtNet) dropWin *= 0.4;
      // even a perfect drop shot is only a 50-50 on whether they get there
      dropWin = clamp(dropWin + surf.drop, 0, 0.5);
    }
    pr = clamp(pr, 0.05, 0.97);

    let total = ({ drive: 1.6 - 0.6 * pr, slice: 1.85, smash: 0.72, lob: deepLob ? 2.3 : 2.05 }[kind] || 1.55) * S.ts;
    if (volley && kind !== 'lob') total *= 0.72;
    const peak1 = { drive: 1.0 + (1 - pr) * 0.9, slice: 0.6, smash: 0.12, lob: 5.2 }[kind] ?? 2.0;
    const peak2 = ({ drive: 0.8, slice: 0.35, smash: 2.1, lob: 0.9 }[kind] ?? 0.25) * surf.bounce;

    let unreachable;
    if (kind === 'drop') unreachable = Math.random() < dropWin;
    else if (kind === 'smash') unreachable = Math.random() < (hitter === 0 ? 0.8 : 0.84);
    else if (kind === 'lob') unreachable = deepLob && Math.random() < 0.45; // clears them and they can't catch it
    else {
      unreachable = pr > 0.78 && Math.random() < (pr - 0.78) * 2.2;
      if (recvAtNet && !unreachable) unreachable = Math.random() < 0.1 + pr * 0.25; // passing shot
    }
    if (unreachable) volley = false;

    if (kind === 'smash') {
      const power = hitter === 0 ? skillMod('power') * 18 : (S.skill - 0.5) * 16;
      S.lastServe = { who: hitter, kmh: Math.round(rand(168, 188) + power), label: 'SMASH' };
      if (!unreachable) flash('SMASH!', hitter === 0 ? '#d9f24a' : '#f87171');
    }

    const incPressure = kind === 'drop' ? 0.5 : kind === 'lob' ? (deepLob ? 0.72 : 0.2) : pr;
    const perfectDrop = kind === 'drop' && dropWin >= 0.45;
    if (perfectDrop) later(200, () => flash('WHAT A DROP!', '#fbbf24'));
    const names = { forehand: 'forehand', backhand: 'backhand', slice: 'slice', drop: 'drop shot', smash: 'smash' };
    const winMsg = hitter === 0
      ? (kind === 'drop' ? `Drop shot winner! ${OPP()} couldn't get there.`
        : kind === 'smash' ? `Smash winner! ${OPP()} had no chance.`
        : kind === 'lob' ? `Lob winner! Right over ${OPP()}'s head.`
        : recvAtNet ? `Passing shot! Right past ${OPP()} at the net.`
        : `${cap(names[shotName] || 'shot')} winner!`)
      : (kind === 'drop' ? `${OPP()} drop shot winner. Couldn't get there.`
        : kind === 'smash' ? `${OPP()} smashes it away. Unreturnable.`
        : kind === 'lob' ? `${OPP()}'s lob sails over you and lands in!`
        : recvAtNet ? `${OPP()} passes you at the net.`
        : `${OPP()} rips a winner past you.`);

    deliver(r, {
      from, bounce: { x: bx, y: by }, contact, total, peak1, peak2, volley,
      inc: { pressure: incPressure, kind: deepLob ? 'deeplob' : kind, perfect: perfectDrop },
      unreachable, kind: deepLob ? 'deeplob' : kind, winMsg,
    });
  }
  // inside the service line = up at the net
  function atNet(e) { return e === P ? e.ty > HALF - SVC : e.ty < HALF + SVC; }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ---------- CPU shot ----------
  function aiContact() {
    const inc = S.incoming || { pressure: 0.4, kind: 'drive' };
    const sk = S.skill;
    A.swing = 1;

    let miss = 0.02 + 0.07 * (1 - sk) + inc.pressure * inc.pressure * (0.55 - 0.28 * sk);
    if (inc.kind === 'drop') miss += 0.1;
    if (inc.kind === 'serve') miss += 0.03;
    if (inc.kind === 'smash') miss += 0.25;
    if (inc.kind === 'lob') miss = 0.06 + 0.08 * (1 - sk);
    if (inc.kind === 'deeplob') miss += 0.12;

    const kindGuess = inc.kind === 'lob' ? 'smash' : inc.pressure > 0.62 ? 'slice' : 'drive';
    if (Math.random() < miss) {
      A.stroke = kindGuess === 'drive' ? A.side : kindGuess;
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
    const aiAtNet = atNet(A);
    let kind, pr;
    if (inc.kind === 'lob') {
      kind = 'smash';
      pr = 0.97;
    } else if (atNet(P) && Math.random() < 0.45 - (inc.kind === 'smash' ? 0.2 : 0)) {
      // you're up at the net: throw up a lob over your head
      kind = 'lob';
      pr = 0.22 + sk * 0.25;
    } else if (inc.kind === 'deeplob') {
      // chased back for your lob: just get it back
      kind = Math.random() < 0.55 ? 'slice' : 'drive';
      pr = 0.12 + rand(0, 0.15);
      S.aiOOP = true;
    } else if (aiAtNet && !atNet(P) && Math.random() < 0.28) {
      // at the net with you back on the baseline: a soft drop volley
      kind = 'drop';
      pr = 0.5;
    } else if (inc.kind === 'drop') {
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
    if (kind === 'lob') aimX = rand(-1.2, 1.2);
    else if (Math.random() < 0.35 + sk * 0.45) {
      const away = P.x > 0.3 ? -1 : P.x < -0.3 ? 1 : pick([-1, 1]);
      aimX = away * rand(2.2, 3.4);
      if (kind !== 'drop' && kind !== 'smash') pr += 0.08;
    } else aimX = rand(-2.4, 2.4);

    if (S.playerOOP && kind !== 'drop' && kind !== 'lob') pr += 0.25;
    S.playerOOP = false;
    pr = clamp(pr, 0.05, kind === 'smash' ? 0.97 : 0.95);

    // the CPU stays in after volleys and smashes, and sometimes follows a big drive in
    const aiNet = inc.kind === 'drop' || aiAtNet || (kind === 'drive' && pr > 0.62 && Math.random() < 0.3);
    moveTo(A, A.x * 0.35, aiNet ? HALF + (aiAtNet ? 2.6 : 3.4) : L + 0.6, 0.9 * S.ts);

    // now and then the CPU finds a perfect drop: then it's a 50-50 whether you get there
    let dropWin = 0;
    if (kind === 'drop') {
      dropWin = Math.random() < 0.18 + 0.25 * sk ? 0.5 : (aiAtNet ? 0.25 : 0.12) + 0.2 * sk;
      say(aiAtNet ? `${OPP()} plays a drop volley!` : `${OPP()} tries a drop shot!`);
    }
    A.stroke = kind === 'drive' ? A.side : kind;
    shoot(1, kind, pr, aimX, dropWin, kind);
  }

  // ---------- End of point ----------
  // Crowd reaction: the home crowd backs you, but applauds good CPU winners too.
  function crowdReact(w, big, ev) {
    // the crowd gets more and more wound up as the match nears its end
    const late = matchProgress();
    let power, dur = 2.6;
    if (ev === 'match') { power = w === 0 ? 2.1 : 1.3; dur = 7; }
    else if (ev === 'set') { power = (w === 0 ? 1.5 : 1.0) + 0.35 * late; dur = 5; }
    else if (w === 0) power = clamp(0.55 + (big ? 0.3 : 0) + S.rally * 0.03 + (ev ? 0.15 : 0), 0, 1.1) * (1 + 0.35 * late);
    else if (big) power = 0.42 * (1 + 0.3 * late);
    else power = 0;
    if (power > 0) {
      S.cheer = { age: 0, dur, power: Math.min(1, power) };
      Sound.applause(power, dur);
    } else {
      Sound.groan();
    }
  }

  // 0 at the start of the match, close to 1 when someone is a game from winning it
  function matchProgress() {
    const need = Math.ceil(S.bestOf / 2);
    const sc = S.score;
    const lead = Math.max(...[0, 1].map((i) => sc.setsWon[i] + Math.min(1, sc.games[i] / S.setGames)));
    return clamp(lead / need, 0, 1);
  }

  function pointTo(w, msg, big = false) {
    const lc = S.lastCall;
    if (lc && !lc.orig) lc.orig = { w, msg, big };
    S.mode = 'pointOver';
    S.decision = null;
    updateButtons();
    setIncoming(null);
    if (S.rally > S.longest) S.longest = S.rally;
    S.pointWinner = w;
    const ev = awardPoint(w);
    celebrate(w, ev);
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
    if (lc && lc.challenger === 1 && !lc.reviewed) aiMaybeChallenge();
    if (ev === 'match') {
      S.mode = 'over';
      // celebrate first, then walk to the net to shake hands with the opponent
      const c = (w === 0 ? P : A).cel;
      later(c.round ? 2500 : S.isFinal ? 3900 : 4000, handshake);
    } else {
      // a bit longer to decide on a challenge when the call went against you
      later((ev && ev !== 'point' ? 2300 : 1700) + (canChallenge(0) ? 900 : 0),
        needsChangeover(ev) ? () => changeover(ev === 'set') : startPoint);
    }
  }

  // ---------- Changeovers ----------
  // As on the tour: players go to their benches after the 1st, 3rd, 5th... game
  // of a set (every two games), and after every set.
  function needsChangeover(ev) {
    if (ev === 'set') return true;
    if (ev !== 'game') return false;
    const [a, b] = S.score.games;
    return (a + b) % 2 === 1;
  }
  const seatOf = (who) => { const b = BENCHES[who]; return { x: b.x + 0.04, y: b.y + 0.5 }; };

  function changeover(afterSet) {
    const co = { afterSet, phase: 'walk' };
    S.co = co;
    S.mode = 'changeover';
    S.lastCall = null; S.pointWinner = null;
    S.segs = []; S.decision = null; S.incoming = null; S.hitAt = null;
    S.ball.visible = false;
    P.serve = A.serve = null;
    P.swing = A.swing = 0;
    P.side = A.side = 'fh';
    updateButtons();
    say(`${afterSet ? 'End of the set.' : 'Changeover.'} The players head to their benches… <span class="hint">(Space to skip)</span>`);
    const walk = 4.2 * (afterSet ? 1.05 : 1), rest = afterSet ? 5.2 : 3.4, back = 3.8;
    const live = () => S.co === co && S.mode === 'changeover';
    [P, A].forEach((e, who) => {
      const seat = seatOf(who);
      e.cel = { kind: 'benchWalk', t: 0 };
      moveTo(e, seat.x + 0.5, seat.y, walk - 0.5);   // up to the bench...
    });
    later((walk - 0.45) * 1000, () => {
      if (!live()) return;
      [P, A].forEach((e, who) => { const seat = seatOf(who); moveTo(e, seat.x, seat.y, 0.4); }); // ...and sit down
    });
    later(walk * 1000, () => {
      if (!live()) return;
      co.phase = 'sit';
      [P, A].forEach((e, who) => { const seat = seatOf(who); place(e, seat.x, seat.y); e.cel = { kind: 'sit', t: who * 0.9 }; });
    });
    later((walk + rest) * 1000, () => {
      if (!live()) return;
      co.phase = 'back';
      umpireSay('Time.', 1.6);
      const sp = servePlaces();
      [[P, sp.p], [A, sp.a]].forEach(([e, to]) => {
        e.cel = { kind: 'benchWalk', t: 0 };
        moveTo(e, to[0], to[1], back);
      });
    });
    later((walk + rest + back + 0.2) * 1000, () => { if (live()) endChangeover(); });
  }

  function endChangeover() {
    S.co = null;
    P.cel = A.cel = null;
    startPoint();
  }

  function skipChangeover() {
    if (S.mode !== 'changeover') return;
    S.timers = [];
    endChangeover();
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
      // short quick steps when adjusting, long strides when sprinting
      const stride = clamp(0.75 + e.v * 0.2, 0.9, 2.2);
      e.phase += step * (Math.PI * 2) / stride;
      e.dirX = lerp(e.dirX || 0, dx / d, 1 - Math.exp(-dt * 12));
      e.run = e.cel && e.cel.kind === 'benchWalk' ? 0 : clamp((e.v - 1.6) / 1.8, 0, 1); // 0 = shuffle, 1 = flat-out sprint
    } else {
      e.moving = Math.max(0, e.moving - dt * 5);
    }
    if (e.swing > 0) e.swing = Math.max(0, e.swing - dt / SWING_AFTER);
    if (e.cel) e.cel.t += dt;
  }

  // ---------- Challenges (electronic line review) ----------
  const BALL_R = 0.033; // a ball touching any part of the line is in

  // A line call on the ball that ended the rally. d = how far the ball's centre is
  // past the outside edge of the line (negative = inside the court).
  function makeCall(x, y, called, challenger, kind, line) {
    const d = line.axis === 'x' ? (x - line.at) * line.out : (y - line.at) * line.out;
    return {
      x, y, called, challenger, kind, line, d, truthIn: d <= BALL_R,
      snap: { score: JSON.parse(JSON.stringify(S.score)), stats: JSON.parse(JSON.stringify(S.stats)), server: S.server, serveNum: S.serveNum },
    };
  }

  function canChallenge(who) {
    const c = S.lastCall;
    return !!(c && c.challenger === who && !c.reviewed && (c.orig || c.fault1) &&
      S.challenges[who] > 0 && !S.handshake &&
      !['review', 'menu', 'ceremony', 'serving', 'rally', 'changeover'].includes(S.mode));
  }

  // The CPU challenges tight calls more often than obvious ones.
  function aiMaybeChallenge() {
    const c = S.lastCall;
    if (!canChallenge(1)) return;
    const gap = Math.abs(c.d - BALL_R);
    const chance = gap < 0.04 ? 0.6 : gap < 0.1 ? 0.3 : 0.03;
    if (Math.random() < chance) later(650, () => { if (S.lastCall === c) challenge(1); });
  }

  function challenge(who) {
    if (!canChallenge(who)) return;
    const c = S.lastCall;
    c.reviewed = true;
    S.timers = []; S.segs = []; S.decision = null;
    P.serve = A.serve = null;
    P.cel = A.cel = null;
    S.pointWinner = null;
    S.confetti = [];
    S.flash = null;
    S.mode = 'review';
    S.review = { t: 0, c, who };
    S.cheer = { age: 0, dur: 3.2, power: 0.35 }; // the crowd claps the ball in
    umpireSay(`${S.names.call[who]} is challenging the call on the ${c.line.name}.`, 3.4);
    say(who === 0 ? `You challenge the ${c.called === 'out' ? 'OUT' : 'IN'} call. Checking the replay…`
      : `${OPP()} challenges the call. Checking the replay…`);
    updateButtons();
    later(4300, finishReview);
  }

  function finishReview() {
    const r = S.review;
    if (!r) return;
    S.review = null;
    const { c, who } = r;
    const overturned = c.called === 'out' ? c.truthIn : !c.truthIn;
    if (!overturned) S.challenges[who]--; // a correct challenge isn't used up
    // wind the score back to before the call, then play it out properly
    S.score = c.snap.score; S.stats = c.snap.stats; S.server = c.snap.server;
    renderScore();
    const nm = who === 0 ? 'You' : OPP();
    if (overturned) {
      flash('CALL OVERTURNED', '#38bdf8');
      if (c.called === 'out') {
        S.stats[who].winners++;
        if (c.kind === 'serve') S.stats[who].aces++;
        pointTo(who, c.kind === 'serve'
          ? `Overturned! The serve clipped the ${c.line.name}. Ace${who === 0 ? ' for you' : ` for ${OPP()}`}.`
          : `Overturned! The ball caught the ${c.line.name}. Point to ${who === 0 ? 'you' : OPP()}.`, true);
      } else if (c.kind === 'serve' && c.snap.serveNum === 1) {
        // a first serve that was actually out is just a fault: on to the second serve
        S.serveNum = 2;
        say(`Overturned! The serve was out. Fault: second serve.`);
        later(1200, setupServe);
      } else {
        if (c.kind === 'serve') S.stats[1 - who].df++;
        pointTo(who, c.kind === 'serve'
          ? `Overturned! The second serve was out. Double fault, point to ${who === 0 ? 'you' : OPP()}.`
          : `Overturned! The ball was out. Point to ${who === 0 ? 'you' : OPP()}.`, true);
      }
    } else {
      flash('CALL STANDS', '#fbbf24');
      Sound.groan();
      const left = S.challenges[who];
      const tail = ` ${nm} ${who === 0 ? 'have' : 'has'} ${left} challenge${left === 1 ? '' : 's'} left this game.`;
      if (c.orig) {
        pointTo(c.orig.w, `The call stands.${tail}`, c.orig.big);
      } else {
        // a first-serve fault that stands: on to the second serve
        S.serveNum = 2;
        say(`The call stands.${tail}`);
        later(900, setupServe);
      }
    }
    updateButtons();
  }

  // Close-up replay of where the ball landed, on a panel like the broadcast one.
  function drawReview() {
    const r = S.review;
    if (!r) return;
    const c = r.c, t = r.t;
    const pw = 340, ph = 236, x0 = W - pw - 22, y0 = 22;
    const a = clamp(t / 0.3, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(8,15,28,.92)';
    roundRect(x0, y0, pw, ph, 12);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`CHALLENGE · ${S.names.short[r.who].toUpperCase()}`, x0 + 14, y0 + 18);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText(`Called ${c.called.toUpperCase()} · ${c.line.name}`, x0 + pw - 14, y0 + 18);
    // the court close-up: 1 m = 900 px, the outside of the court to the right
    const vx = x0 + 12, vy = y0 + 34, vw = pw - 24, vh = ph - 46;
    ctx.save();
    ctx.beginPath(); ctx.rect(vx, vy, vw, vh); ctx.clip();
    ctx.fillStyle = S.surf.inner;
    ctx.fillRect(vx, vy, vw, vh);
    const K = 900, lx = vx + vw * 0.55; // outer edge of the line
    ctx.fillStyle = S.surf.surround;
    ctx.fillRect(lx, vy, vx + vw - lx, vh);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(lx - 0.05 * K, vy, 0.05 * K, vh); // the line, 5 cm wide
    // ball path comes in from the hitter's side, then the mark
    const bx = lx + clamp(c.d, -0.16, 0.16) * K, by = vy + vh * 0.55;
    const k = clamp((t - 0.5) / 1.4, 0, 1);
    if (k > 0) {
      const sx = bx - 160, sy = vy - 20;
      ctx.strokeStyle = 'rgba(217,242,74,.55)';
      ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(lerp(sx, bx, k), lerp(sy, by, k)); ctx.stroke();
      const rr = BALL_R * K * (1 + (1 - k) * 0.9);
      ctx.fillStyle = k < 1 ? '#d9f24a' : 'rgba(217,242,74,.9)';
      ctx.beginPath(); ctx.ellipse(lerp(sx, bx, k), lerp(sy, by, k), rr * (k < 1 ? 1 : 1.25), rr, 0, 0, Math.PI * 2); ctx.fill();
      if (k >= 1) { ctx.strokeStyle = '#3f4a10'; ctx.lineWidth = 2; ctx.stroke(); }
    }
    ctx.restore();
    // verdict
    if (t > 2.5) {
      const isIn = c.truthIn;
      const mm = Math.max(1, Math.round(Math.abs(c.d - BALL_R) * 1000));
      ctx.globalAlpha = a * clamp((t - 2.5) / 0.25, 0, 1);
      ctx.fillStyle = isIn ? '#22c55e' : '#ef4444';
      roundRect(x0 + pw / 2 - 70, y0 + ph - 74, 140, 52, 10);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = '900 30px system-ui, sans-serif';
      ctx.fillText(isIn ? 'IN' : 'OUT', x0 + pw / 2, y0 + ph - 54);
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText(isIn ? `${mm} mm on the line` : `out by ${mm} mm`, x0 + pw / 2, y0 + ph - 32);
    }
    ctx.restore();
  }

  // ---------- Courtside clock and serve-speed board ----------
  const BOARD = { x: DW + 1.75, y: 5.2 };
  function drawBoard() {
    const { x, y } = BOARD;
    const g = proj(x, y, 0), s = g.s;
    const w = 1.5, z0 = 0.62, z1 = 1.62;
    const tl = proj(x - w / 2, y, z1), br = proj(x + w / 2, y, z0);
    // shadow and two posts
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.ellipse(g.x, g.y, 0.85 * s, 0.12 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = Math.max(1.5, 0.07 * s);
    [-0.5, 0.5].forEach((o) => {
      const a = proj(x + o, y, 0), b = proj(x + o, y, z0);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    });
    // the case
    ctx.fillStyle = '#0b1220';
    roundRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y, 0.06 * s);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1, 0.03 * s);
    ctx.stroke();
    const cx = (tl.x + br.x) / 2, hgt = br.y - tl.y;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // match clock
    const secs = Math.floor(S.matchTime);
    const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 ${Math.max(5, 0.1 * s)}px system-ui, sans-serif`;
    ctx.fillText('MATCH TIME', cx, tl.y + hgt * 0.13);
    ctx.fillStyle = '#fbbf24';
    ctx.font = `800 ${Math.max(7, 0.27 * s)}px ui-monospace, Menlo, monospace`;
    ctx.fillText(clock, cx, tl.y + hgt * 0.33);
    // divider
    ctx.fillStyle = '#334155';
    ctx.fillRect(tl.x + 0.1 * s, tl.y + hgt * 0.5, (br.x - tl.x) - 0.2 * s, Math.max(1, 0.015 * s));
    // serve speed
    const sv = S.lastServe;
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 ${Math.max(5, 0.1 * s)}px system-ui, sans-serif`;
    ctx.fillText(sv ? `${sv.label || 'SERVE'} SPEED · ${S.names.short[sv.who].toUpperCase()}` : 'SERVE SPEED', cx, tl.y + hgt * 0.62);
    ctx.fillStyle = '#4ade80';
    ctx.font = `800 ${Math.max(7, 0.22 * s)}px ui-monospace, Menlo, monospace`;
    ctx.fillText(sv ? `${sv.kmh} km/h` : '--- km/h', cx, tl.y + hgt * 0.8);
    ctx.fillStyle = '#64748b';
    ctx.font = `600 ${Math.max(4, 0.085 * s)}px system-ui, sans-serif`;
    ctx.fillText(sv ? `${Math.round(sv.kmh * 0.621)} mph` : '', cx, tl.y + hgt * 0.94);
  }

  // ---------- Faces ----------
  // You normally have your back to the camera; you turn round to celebrate,
  // so the close-up shows your face like a TV shot would.
  function facesCamera(e) {
    const k = e.cel && e.cel.kind;
    if (k === 'sit') return true;
    if (k === 'benchWalk') return e.ty < e.y - 0.3; // walking back toward the camera
    return !!k && !(e.swing > 0) && ['point', 'game', 'set', 'match'].includes(k) && !((k === 'point' || k === 'game') && e.cel.t > 1.6);
  }

  // Expression for the face: roaring after big points, smiling with silverware.
  function faceExpr(e) {
    const c = e.cel;
    if (!c) return 'neutral';
    switch (c.kind) {
      case 'point': return c.t < 1.3 ? 'shout' : 'neutral';
      case 'game': return c.t < 1.0 ? 'shout' : 'neutral';
      case 'set': return 'shout';
      case 'match': return c.t < 2.4 ? 'shout' : 'smile';
      case 'sad': return 'sad';
      case 'trophy': case 'medal': case 'clap': case 'shake': return 'smile';
      case 'plate': return 'neutral';
      default: return 'neutral';
    }
  }

  // ---------- Celebrations ----------
  const SHOUTS = ['COME ON!', 'VAMOS!', "LET'S GO!", 'ALLEZ!', 'YESSS!', 'C’MON!'];
  const CONFETTI_COLS = ['#facc15', '#f8fafc', '#ef4444', '#3b82f6', '#22c55e', '#ec4899', '#f97316'];

  function celebrate(w, ev) {
    const win = w === 0 ? P : A, lose = w === 0 ? A : P;
    const kind = ev === 'match' ? 'match' : ev === 'set' ? 'set'
      : (ev === 'game' || ev === 'tiebreak') ? 'game' : 'point';
    win.cel = { kind, t: 0, shout: pick(SHOUTS) };
    lose.cel = kind === 'point' ? null : { kind: 'sad', t: 0 };
    if (kind === 'match') {
      P.serve = A.serve = null; // nobody is holding a ball any more
      win.side = 'fh';
      flash('GAME, SET & MATCH', '#facc15');
      win.cel.final = S.isFinal;
      win.cel.round = S.isCareer && !S.isFinal; // an early round on the way to the final
      if (S.isFinal) {
        later(1300, () => burstConfetti(220));
        later(2400, () => burstConfetti(140));
      }
    }
  }

  // Both players meet at the net and shake hands, then the match ends.
  function handshake() {
    S.handshake = true;
    P.side = A.side = 'fh'; // right hands
    const walk = 2.1;
    P.cel = { kind: 'walk', t: 0 };
    A.cel = { kind: 'walk', t: 0 };
    moveTo(P, -0.42, HALF - 0.42, walk);
    moveTo(A, 0.42, HALF + 0.42, walk);
    later(walk * 1000 + 100, () => {
      P.cel = { kind: 'shake', t: 0 };
      A.cel = { kind: 'shake', t: 0 };
      if (S.cheer === null) S.cheer = { age: 0, dur: 3, power: 0.5 };
    });
    later(walk * 1000 + 2300, endMatch);
  }

  function burstConfetti(n) {
    for (let i = 0; i < n; i++) {
      S.confetti.push({
        x: rand(0, W), y: rand(-160, -10), vx: rand(-40, 40), vy: rand(60, 170),
        r: rand(0, 6.3), vr: rand(-8, 8), w: rand(5, 9), h: rand(3, 6),
        col: pick(CONFETTI_COLS), sway: rand(0, 6.3),
      });
    }
  }

  function updateConfetti(dt) {
    S.confetti.forEach((c) => {
      c.sway += dt * 3;
      c.x += (c.vx + Math.sin(c.sway) * 30) * dt;
      c.y += c.vy * dt;
      c.r += c.vr * dt;
    });
    S.confetti = S.confetti.filter((c) => c.y < H + 20);
  }

  function drawConfetti() {
    S.confetti.forEach((c) => {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.r);
      ctx.scale(1, Math.abs(Math.cos(c.r * 1.7)) * 0.8 + 0.2);
      ctx.fillStyle = c.col;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    });
  }

  // Poses for celebrations and the trophy ceremony, in the same format as servePose:
  // rh / th = racket hand / other hand [toward racket side, height vs shoulders], ang = racket angle.
  function celebPose(e) {
    const c = e.cel, t = c.t, sg = racketSide(e);
    const pump = (f) => Math.abs(Math.sin(t * f));
    switch (c.kind) {
      case 'point':
        if (t > 1.6) return null;
        // a clenched fist pulled in at chest height ("come on!"), not raised in the air
        return { rh: [0.22, -0.45], th: [-0.1, -0.12 - pump(8) * 0.1], ang: sg * 0.9, crouch: 0.07, lift: 0 };
      case 'game':
        // a game is just a quiet clenched fist and a nod, then back to business
        if (t > 1.8) return null;
        return { rh: [0.22, -0.45], th: [-0.12, -0.14 - pump(6) * 0.07], ang: sg * 0.9, crouch: 0.05, lift: 0 };
      case 'set': {
        const big = 1.4;
        if (t < 1.1) {
          // jumping, racket and fist thrust to the sky
          return { rh: [0.3, 0.52 + pump(7) * 0.06], th: [-0.3, 0.42 + pump(7) * 0.14], ang: sg * 0.25,
            crouch: 0.04, lift: pump(6) * 0.12 * big };
        }
        // crouched roar: both fists clenched at the chest, flexing
        const f = Math.sin(t * 10) * 0.04;
        return { rh: [0.32, -0.02 + f], th: [-0.3, -0.04 - f], ang: sg * 0.35, crouch: 0.13, lift: 0, roar: true };
      }
      case 'match':
        if (c.round) {
          // a win on the way to the final: one big "YESSS!", then arms out to the crowd
          if (t < 1.0) {
            return { rh: [0.3, 0.02 + Math.sin(t * 10) * 0.04], th: [-0.3, 0.42 + pump(6) * 0.1], ang: sg * 0.4,
              crouch: 0.09, lift: 0 };
          }
          const o = smooth(clamp((t - 1.0) / 0.4, 0, 1));
          return { rh: [lerp(0.3, 0.7, o), lerp(0.02, 0.06, o)], th: [lerp(-0.3, -0.7, o), lerp(0.42, 0.06, o)], ang: sg * 0.6,
            crouch: 0, lift: 0 };
        }
        if (t < 1.4) {
          return { rh: [0.36, 0.56 + pump(6) * 0.05], th: [-0.36, 0.56 + pump(6) * 0.05], ang: sg * 0.15,
            crouch: 0.03, lift: pump(5) * 0.26 };
        }
        if (!c.final) {
          // big, happy celebration on the feet: fist pumps, a skip, then arms wide to the crowd
          if (t < 3.0) {
            const f = Math.sin(t * 9) * 0.06;
            return { rh: [0.34, 0.1 + f], th: [-0.32, 0.34 + pump(8) * 0.14], ang: sg * 0.3,
              crouch: 0.06, lift: pump(4) * 0.1 };
          }
          return { rh: [0.45, 0.32 + Math.sin(t * 3) * 0.04], th: [-0.45, 0.32 + Math.sin(t * 3 + 1) * 0.04], ang: sg * 0.5,
            crouch: 0, lift: 0, headBack: true };
        }
        // a final: down on the knees, arms to the sky, racket dropped on the court
        return { rh: [0.42, 0.55 + Math.sin(t * 3) * 0.03], th: [-0.42, 0.55 + Math.sin(t * 3 + 1) * 0.03], ang: 0,
          crouch: 0, lift: 0, kneel: true, noRacket: true, racketDown: true, headBack: true };
      case 'walk':
      case 'benchWalk':
        return null; // normal walking stride
      case 'sit': {
        // sat on the bench, racket down, elbows on the knees; every few seconds a drink
        const u = t % 3.4;
        const sip = u > 1.2 && u < 2.4 ? smooth(Math.min(u - 1.2, 2.4 - u) / 0.3) : 0;
        return { rh: [lerp(0.2, 0.07, sip), lerp(-0.4, 0.1, sip)], th: [-0.2, -0.42], ang: 0,
          crouch: 0, lift: 0, sit: true, noRacket: true, racketDown: true, bottle: true, headBack: sip > 0.6 };
      }
      case 'shake': {
        // right hands meet over the net, racket switched to the other hand
        const b = Math.sin(t * 9) * 0.025 * (t < 1.2 ? 1 : 0);
        const reach = e === P ? -0.16 : -0.44; // the far player's hand sits lower on screen to meet over the net
        return { rh: [0.44, reach + b], th: [-0.24, -0.48], ang: 0, crouch: 0, lift: 0,
          noRacket: true, offRacket: true };
      }
      case 'sad':
        return { rh: [0.2, -0.56], th: [-0.2, -0.55], ang: sg * 2.75, crouch: 0, lift: 0, headDrop: true };
      case 'trophy': {
        // lifting the trophy above the head, again and again
        const up = 0.5 + Math.max(0, Math.sin(t * 2.2)) * 0.12;
        return { rh: [0.13, up], th: [-0.13, up], ang: 0, crouch: 0, lift: 0, noRacket: true, trophy: true };
      }
      case 'clap': {
        const o = 0.05 + pump(9) * 0.07;
        return { rh: [o, -0.12], th: [-o, -0.12], ang: 0, crouch: 0, lift: 0, noRacket: true };
      }
      case 'plate':
        return { rh: [0.13, -0.18], th: [-0.13, -0.18], ang: 0, crouch: 0, lift: 0, noRacket: true, plate: true };
      case 'medal':
        return { rh: [0.38, 0.55 + pump(3) * 0.06], th: [-0.2, -0.5], ang: 0, crouch: 0, lift: 0, noRacket: true };
      default:
        return null;
    }
  }

  // Silverware: big cup for Slams, smaller cup elsewhere, tall trophy for the Finals.
  function drawTrophy(x, y, s, tr) {
    const col = tr.color || '#d7dde5';
    const hi = Looks.shade(col.startsWith('#') ? col : '#d7dde5', 0.45);
    const lo = Looks.shade(col.startsWith('#') ? col : '#d7dde5', -0.35);
    const k = (tr.size || 1) * s;
    const g = ctx.createLinearGradient(x - 0.2 * k, 0, x + 0.2 * k, 0);
    g.addColorStop(0, lo); g.addColorStop(0.35, hi); g.addColorStop(0.6, col); g.addColorStop(1, lo);
    ctx.save();
    ctx.fillStyle = g;
    ctx.strokeStyle = lo;
    ctx.lineWidth = Math.max(1, 0.012 * k);
    if (tr.shape === 'finals') {
      // tall tapered trophy on a base
      ctx.beginPath();
      ctx.moveTo(x - 0.1 * k, y); ctx.lineTo(x + 0.1 * k, y);
      ctx.lineTo(x + 0.06 * k, y - 0.45 * k); ctx.lineTo(x + 0.13 * k, y - 0.55 * k);
      ctx.lineTo(x, y - 0.75 * k); ctx.lineTo(x - 0.13 * k, y - 0.55 * k); ctx.lineTo(x - 0.06 * k, y - 0.45 * k);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      // base, stem, bowl and two handles
      ctx.fillRect(x - 0.11 * k, y - 0.05 * k, 0.22 * k, 0.05 * k);
      ctx.fillRect(x - 0.03 * k, y - 0.16 * k, 0.06 * k, 0.12 * k);
      ctx.beginPath();
      ctx.moveTo(x - 0.2 * k, y - 0.46 * k);
      ctx.quadraticCurveTo(x - 0.2 * k, y - 0.17 * k, x, y - 0.15 * k);
      ctx.quadraticCurveTo(x + 0.2 * k, y - 0.17 * k, x + 0.2 * k, y - 0.46 * k);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y - 0.46 * k, 0.2 * k, 0.045 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = lo; ctx.fill();
      ctx.lineWidth = Math.max(1.2, 0.03 * k);
      ctx.strokeStyle = col;
      ctx.beginPath(); ctx.ellipse(x - 0.23 * k, y - 0.34 * k, 0.06 * k, 0.09 * k, 0, Math.PI * 0.4, Math.PI * 1.6); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x + 0.23 * k, y - 0.34 * k, 0.06 * k, 0.09 * k, 0, -Math.PI * 0.6, Math.PI * 0.6); ctx.stroke();
      if (tr.lid) {
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(x, y - 0.5 * k, 0.15 * k, 0.05 * k, 0, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.arc(x, y - 0.58 * k, 0.03 * k, 0, Math.PI * 2); ctx.fill();
      }
    }
    // sparkle
    const tw = 0.5 + Math.sin(S.time * 6) * 0.5;
    ctx.fillStyle = `rgba(255,255,255,${0.5 + tw * 0.5})`;
    ctx.beginPath(); ctx.arc(x - 0.08 * k, y - 0.35 * k, 0.018 * k * (1 + tw), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---------- Trophy ceremony (career) ----------
  // cfg: { surface, champ: {look, name}, runner: {look, name} | null, trophy: {shape, color, size, lid},
  //        medals: [champColor, runnerColor] | null, title, sub, onDone }
  function ceremony(cfg) {
    S.mode = 'ceremony';
    S.timers = []; S.segs = []; S.decision = null; S.marks = [];
    S.surf = SURFACES[cfg.surface] || S.surf;
    S.ball.visible = false;
    P.serve = A.serve = null;
    P.swing = A.swing = 0;
    P.look = cfg.champ.look;
    place(P, -0.55, HALF - 2.4);
    P.cel = { kind: cfg.medals ? 'medal' : 'trophy', t: 0 };
    if (cfg.runner) {
      A.look = cfg.runner.look;
      place(A, 1.25, HALF - 1.9);
      A.cel = { kind: cfg.medals ? 'clap' : 'plate', t: 0 };
    } else {
      place(A, 30, L + 30); // out of shot
      A.cel = null;
    }
    S.cer = { ...cfg, champLine: cfg.champLine || cfg.champ.name, t: 0 };
    $('#overlay').classList.add('hidden');
    $('#quit-btn').hidden = true;
    say(cfg.sub || '');
    updateButtons();
    S.cheer = { age: 0, dur: 6, power: 1 };
    Sound.applause(2, 7);
    burstConfetti(260);
    later(1800, () => burstConfetti(160));
    later(3600, () => burstConfetti(160));
    const btn = $('#ceremony-btn');
    btn.hidden = false;
    btn.onclick = () => {
      btn.hidden = true;
      S.cer = null;
      P.cel = A.cel = null;
      S.confetti = [];
      cfg.onDone && cfg.onDone();
    };
  }

  function drawCeremonyGround() {
    // red carpet and a small stage in front of the net
    poly([[-2.6, HALF - 4.2, 0], [2.6, HALF - 4.2, 0], [2.6, HALF - 0.7, 0], [-2.6, HALF - 0.7, 0]], '#9f1239');
    poly([[-2.4, HALF - 4.0, 0], [2.4, HALF - 4.0, 0], [2.4, HALF - 0.9, 0], [-2.4, HALF - 0.9, 0]], '#be123c');
  }

  function drawCeremonyBanner() {
    const c = S.cer;
    if (!c) return;
    const a = clamp(c.t / 0.6, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    const g = ctx.createLinearGradient(0, 18, 0, 108);
    g.addColorStop(0, 'rgba(10,15,25,.85)'); g.addColorStop(1, 'rgba(10,15,25,.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 18, W, 92);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 18, W, 3); ctx.fillRect(0, 107, W, 3);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText(c.title.toUpperCase(), CX, 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillText(c.champLine, CX, 80);
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(c.sub || '', CX, 100);
    ctx.restore();
  }

  function drawShouts() {
    [P, A].forEach((e) => {
      const c = e.cel;
      if (!c || !c.shout) return;
      if (c.kind === 'match' && c.round) {
        if (c.t < 1.5) { const h = proj(e.x, e.y, 2.35); bubble(h.x, h.y, 'YESSS!!', true); }
        return;
      }
      const show = c.kind === 'match' ? c.t < 2.2 : c.kind === 'set' ? c.t < 1.7 : false;
      if (!show) return;
      const h = proj(e.x, e.y, 2.35);
      bubble(h.x, h.y, c.kind === 'match' ? 'YESSSS!!!' : c.shout, true);
    });
  }

  // ---------- Broadcast camera ----------
  // Close-up on the server through the toss, wide for the rally,
  // then a close-up on whoever won the point.
  function camShot() {
    let e = null, tight = 1, lift = 1.0;
    if (S.mode === 'playerServe') { e = P; tight = 0.62; lift = 1.6; }
    else if (S.mode === 'aiServe') { e = A; }
    else if (S.mode === 'serving') {
      const sv = P.serve && !P.serve.idle ? P.serve : A.serve;
      if (sv && !sv.hit) { e = sv === P.serve ? P : A; tight = 0.85; lift = 1.4; }
    } else if (S.mode === 'review' && S.review) {
      e = { x: S.review.c.x, y: S.review.c.y }; tight = 0.55; lift = 0.3;
    } else if (S.mode === 'over' && S.handshake) {
      // two-shot of the handshake at the net
      e = { x: (P.x + A.x) / 2, y: (P.y + A.y) / 2 }; tight = 1.15; lift = 1.1;
    } else if ((S.mode === 'pointOver' || S.mode === 'over') && S.pointWinner !== null) {
      e = S.pointWinner === 0 ? P : A;
      const k = e.cel && e.cel.kind;
      tight = k === 'match' ? 1.0 : k === 'set' ? 0.95 : 0.85;
    } else if (S.mode === 'changeover') {
      // keep both players in the picture: frame the box around them
      const pts = [P, A].flatMap((q) => [proj(q.x, q.y, 0), proj(q.x, q.y, 2.0)]);
      const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const z = clamp(Math.min((W * 0.8) / Math.max(1, x1 - x0), (H * 0.75) / Math.max(1, y1 - y0)), 1, 2.6);
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z };
    } else if (S.mode === 'ceremony') {
      const f = proj(S.cer && S.cer.runner ? 0.3 : -0.55, HALF - 2.2, 1.25);
      const g = proj(0, HALF - 2.2, 0);
      return { x: f.x, y: f.y - 20, z: clamp((H * 0.62) / (1.9 * g.s), 1, 3) };
    }
    if (!e) return { x: W / 2, y: H / 2, z: 1 };
    const g = proj(e.x, e.y, 0);
    const f = proj(e.x, e.y, lift);
    // the far player is small on screen, so their close-ups can go in further to show the face
    const maxZ = e === A && (S.mode === 'pointOver' || S.mode === 'over') ? 3.6 : 2.8;
    const z = clamp((H * 0.5 * tight) / (1.9 * g.s), 1, maxZ);
    return { x: f.x, y: f.y, z };
  }

  function updateCamera(dt) {
    const t = camShot();
    const c = S.cam;
    // cut back out quickly when the ball is in play, ease in for close-ups
    const rate = t.z < c.z ? 5.5 : 2.6;
    const k = 1 - Math.exp(-rate * dt);
    c.z += (t.z - c.z) * k;
    c.x += (t.x - c.x) * k;
    c.y += (t.y - c.y) * k;
  }

  // Keep the zoomed view inside the picture.
  function applyCamera() {
    const c = S.cam;
    const z = Math.max(1, c.z);
    const hw = W / (2 * z), hh = H / (2 * z);
    const cx = clamp(c.x, hw, W - hw), cy = clamp(c.y, hh, H - hh);
    ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (W / 2 - cx * z), DPR * (H / 2 - cy * z));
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

    // the clock runs during play, but not during reviews, ceremonies or after the match
    if (!['menu', 'ceremony', 'over', 'review'].includes(S.mode)) S.matchTime += dt;
    if (S.review) S.review.t += dt;
    updateEntity(P, dt);
    updateEntity(A, dt);
    if (P.serve) stepServe(P, dt);
    if (A.serve) stepServe(A, dt);
    if (S.cer) {
      S.cer.t += dt;
      if (S.cheer === null && S.cer.t % 6 < dt) { S.cheer = { age: 0, dur: 5, power: 0.8 }; }
    }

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

  // Dashed arrow on the court from you to where your aim is sending the ball.
  function drawAimGuide() {
    const serving = S.mode === 'playerServe' || (S.mode === 'serving' && P.serve && !P.serve.hit);
    const deciding = S.decision && !S.decision.choice;
    if (!serving && !deciding) return;
    const tg = aimTarget(serving ? 'serve' : 'rally');
    const a = proj(P.x, P.y + 0.6, 0);
    const b = proj(tg.x, tg.y, 0);
    const pulse = 0.75 + Math.sin(S.time * 5) * 0.25;
    ctx.save();
    // target zone
    ctx.fillStyle = `rgba(217,242,74,${0.18 * pulse})`;
    ctx.strokeStyle = `rgba(217,242,74,${0.85 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y, 0.75 * b.s, 0.3 * b.s, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // curved dashed path, bowed upward like a ball flight
    const mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - (a.y - b.y) * 0.35;
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -S.time * 30;
    ctx.lineWidth = 3;
    ctx.strokeStyle = `rgba(217,242,74,${0.7 * pulse})`;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my, b.x, b.y - 4);
    ctx.stroke();
    ctx.setLineDash([]);
    // arrowhead along the end tangent
    const ang = Math.atan2(b.y - 4 - my, b.x - mx);
    ctx.fillStyle = `rgba(217,242,74,${0.9 * pulse})`;
    ctx.beginPath();
    ctx.moveTo(b.x + Math.cos(ang) * 4, b.y - 4 + Math.sin(ang) * 4);
    ctx.lineTo(b.x - Math.cos(ang - 0.45) * 13, b.y - 4 - Math.sin(ang - 0.45) * 13);
    ctx.lineTo(b.x - Math.cos(ang + 0.45) * 13, b.y - 4 - Math.sin(ang + 0.45) * 13);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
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

  // ---------- Players ----------
  // Tapered limb segment: a quad between two joints with round caps.
  function limb(a, b, wa, wb, col) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * wa / 2, a.y + ny * wa / 2);
    ctx.lineTo(b.x + nx * wb / 2, b.y + ny * wb / 2);
    ctx.lineTo(b.x - nx * wb / 2, b.y - ny * wb / 2);
    ctx.lineTo(a.x - nx * wa / 2, a.y - ny * wa / 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath(); ctx.arc(a.x, a.y, wa / 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(b.x, b.y, wb / 2, 0, Math.PI * 2); ctx.fill();
  }

  // Two-bone IK: where the elbow/knee sits between a and c. Picks the lower bend.
  function joint(a, c, l1, l2, out) {
    let dx = c.x - a.x, dy = c.y - a.y;
    const d0 = Math.hypot(dx, dy) || 1;
    const d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(d0, (l1 + l2) * 0.995));
    const ux = dx / d0, uy = dy / d0;
    const t = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - t * t));
    const e1 = { x: a.x + ux * t - uy * h, y: a.y + uy * t + ux * h };
    const e2 = { x: a.x + ux * t + uy * h, y: a.y + uy * t - ux * h };
    const score = (e) => e.y * 0.5 + (e.x - a.x) * out;
    return { j: score(e1) >= score(e2) ? e1 : e2, end: { x: a.x + ux * d, y: a.y + uy * d } };
  }

  function drawPlayer(e, isAI) {
    const p = proj(e.x, e.y, 0);
    const s = p.s;
    const lk = e.look;
    const shade = Looks.shade;
    // the upper body leans into the direction of the run
    let lean = 0;
    const P = (dx, h) => ({ x: p.x + (dx + lean * Math.max(0, h - 0.9)) * s, y: p.y - h * s });
    const outline = 'rgba(0,0,0,.28)';
    const skinDark = shade(lk.skin, -0.14);

    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 0.42 * s, 0.12 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    const mv = e.moving;
    const run = (e.run || 0) * mv;           // how hard they are running
    const lat = (e.dirX || 0) * mv;          // sideways part of the run (screen x)
    const bob = Math.abs(Math.cos(e.phase)) * (0.02 + 0.045 * run) * mv;
    // athletic ready stance: knees bent, a little lower when standing still
    const pose = e.serve && !(e.swing > 0) ? servePose(e)
      : strokePose(e) || (e.cel && !(e.swing > 0) ? celebPose(e) : null);
    const kneel = !!(pose && pose.kneel);
    const sit = !!(pose && pose.sit);
    const crouch = pose ? pose.crouch : 0.04 * (1 - mv) + (e.swing > 0 ? 0.03 : 0);
    const jump = pose ? pose.lift : 0;
    const hipH = sit ? 0.52 : kneel ? 0.56 : 0.95 - crouch + bob + jump;
    if (!pose) lean = lat * (0.1 + 0.12 * run);
    else if (pose.lean) lean = pose.lean + lat * 0.08; // weight shifts through the stroke

    // ----- legs -----
    const legs = [-1, 1].map((side) => {
      const hip = P(side * 0.1, hipH);
      if (kneel) {
        // kneeling: knees on the court, shins hidden behind
        const knee = P(side * 0.15, 0.06);
        return { side, hip, knee, ankle: P(side * 0.17, 0.1) };
      }
      if (sit) {
        // seated: thighs come forward (toward the camera), shins down to the court
        const kx = P(side * 0.17, 0).x;
        const knee = { x: kx, y: hip.y + 0.1 * s };
        return { side, hip, knee, ankle: { x: kx + side * 0.02 * s, y: p.y + 0.12 * s } };
      }
      // running gait: one foot pushes off the court while the other swings through,
      // heel kicking up behind and the knee driving forward
      const ph = e.phase + (side === -1 ? 0 : Math.PI);
      const air = Math.max(0, Math.sin(ph)) * mv;       // this leg is off the ground
      const reach = Math.cos(ph) * mv;                   // where the foot is in the stride
      const ax = side * (0.15 + 0.03 * mv) + reach * lat * (0.12 + 0.12 * run);
      const ankle = P(ax, 0.07 + jump + air * (0.1 + 0.2 * run));
      // knees flex forward/outward in the ready stance, and bend hard on the swinging leg
      const flex = 0.02 + crouch * 0.6;
      const kneeUp = air * (0.05 + 0.1 * run);
      const knee = {
        x: lerp(hip.x, ankle.x, 0.5) + (side * flex + lat * air * 0.08) * s,
        y: lerp(hip.y, ankle.y, 0.5) - kneeUp * s,
      };
      return { side, hip, knee, ankle };
    });
    legs.forEach(({ hip, knee, ankle }) => {
      const calf = { x: lerp(knee.x, ankle.x, 0.35), y: lerp(knee.y, ankle.y, 0.35) };
      limb(hip, knee, 0.17 * s, 0.115 * s, lk.skin);
      limb(knee, calf, 0.115 * s, 0.125 * s, lk.skin);
      limb(calf, ankle, 0.125 * s, 0.07 * s, lk.skin);
      // knee crease
      ctx.strokeStyle = skinDark;
      ctx.lineWidth = Math.max(0.6, 0.012 * s);
      ctx.beginPath(); ctx.arc(knee.x, knee.y, 0.035 * s, 0.2, Math.PI - 0.2); ctx.stroke();
      if (kneel) return; // feet tucked behind when kneeling
      // sock
      const sockTop = { x: lerp(ankle.x, knee.x, 0.3), y: lerp(ankle.y, knee.y, 0.3) };
      limb(sockTop, ankle, 0.1 * s, 0.08 * s, '#f4f5f7');
      ctx.fillStyle = lk.wristColor || '#e5e7eb';
      ctx.fillRect(sockTop.x - 0.05 * s, sockTop.y - 0.004 * s, 0.1 * s, 0.018 * s);
      // shoe: heel toward camera for you, toes toward camera for the CPU
      const sx = ankle.x, sy = ankle.y + 0.04 * s;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      if (isAI) ctx.ellipse(sx, sy + 0.01 * s, 0.075 * s, 0.06 * s, 0, 0, Math.PI * 2);
      else ctx.roundRect(sx - 0.065 * s, sy - 0.045 * s, 0.13 * s, 0.085 * s, 0.035 * s);
      ctx.fill();
      ctx.strokeStyle = outline; ctx.lineWidth = Math.max(0.6, 0.01 * s); ctx.stroke();
      ctx.fillStyle = '#9ca3af';
      ctx.fillRect(sx - 0.07 * s, sy + 0.035 * s, 0.14 * s, 0.025 * s); // sole
      // stripe in the shoe sponsor's colour
      ctx.fillStyle = (lk.sponsor && lk.sponsor.shoes && lk.sponsor.shoes.col) || lk.racket;
      ctx.fillRect(sx - 0.05 * s, sy - 0.005 * s, 0.1 * s, 0.018 * s);
    });

    // ----- shorts -----
    const waistH = hipH + 0.07;
    const hem = legs.map(({ hip, knee, side }) => {
      const t = 0.5;
      const c = { x: lerp(hip.x, knee.x, t), y: lerp(hip.y, knee.y, t) };
      return { o: { x: c.x + side * 0.1 * s, y: c.y }, i: { x: c.x - side * 0.075 * s, y: c.y + 0.01 * s } };
    });
    ctx.fillStyle = lk.shorts;
    ctx.beginPath();
    ctx.moveTo(P(-0.165, waistH).x, P(-0.165, waistH).y);
    ctx.lineTo(P(0.165, waistH).x, P(0.165, waistH).y);
    ctx.quadraticCurveTo(P(0.2, hipH - 0.05).x, P(0.2, hipH - 0.05).y, hem[1].o.x, hem[1].o.y);
    ctx.lineTo(hem[1].i.x, hem[1].i.y);
    ctx.lineTo(P(0, hipH - 0.13).x, P(0, hipH - 0.13).y);
    ctx.lineTo(hem[0].i.x, hem[0].i.y);
    ctx.lineTo(hem[0].o.x, hem[0].o.y);
    ctx.quadraticCurveTo(P(-0.2, hipH - 0.05).x, P(-0.2, hipH - 0.05).y, P(-0.165, waistH).x, P(-0.165, waistH).y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = outline; ctx.lineWidth = Math.max(0.6, 0.01 * s); ctx.stroke();
    ctx.strokeStyle = shade(lk.shorts, -0.3);
    ctx.beginPath(); ctx.moveTo(P(0, waistH - 0.03).x, P(0, waistH - 0.03).y); ctx.lineTo(P(0, hipH - 0.12).x, P(0, hipH - 0.12).y); ctx.stroke();

    if (pose && pose.racketDown) {
      // racket dropped on the court beside the player
      const rm = Looks.racketModel(lk);
      const r0 = P(racketSide(e) * 0.45, 0), r1 = P(racketSide(e) * 0.95, 0.0);
      ctx.strokeStyle = rm.grip;
      ctx.lineWidth = Math.max(1.5, 0.035 * s);
      ctx.beginPath(); ctx.moveTo(r0.x, r0.y); ctx.lineTo(lerp(r0.x, r1.x, 0.3), r0.y); ctx.stroke();
      ctx.strokeStyle = rm.frame;
      ctx.beginPath(); ctx.moveTo(lerp(r0.x, r1.x, 0.3), r0.y); ctx.lineTo(lerp(r0.x, r1.x, 0.5), r0.y); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.2)';
      ctx.beginPath(); ctx.ellipse(lerp(r0.x, r1.x, 0.75), r0.y, 0.17 * s, 0.06 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // ----- arms (computed now, drawn around the torso) -----
    // You are seen from behind (forehand = screen right); the CPU faces the camera (forehand = screen left).
    const fhRight = !isAI;
    const sgn = (e.side === 'fh') === fhRight ? 1 : -1;
    const shH = hipH + 0.47;
    const shoulder = P(sgn * 0.2, shH - 0.03);
    const offShoulder = P(-sgn * 0.2, shH - 0.03);
    let hand, ang;
    if (pose) {
      hand = P(sgn * pose.rh[0], shH + pose.rh[1]);
      ang = pose.ang;
    } else if (e.swing > 0) {
      const t = 1 - e.swing; // backswing -> contact -> follow-through across the body
      hand = P(sgn * (0.5 - 0.66 * t), shH - 0.42 + 0.48 * t * t);
      ang = sgn * lerp(-1.3, 2.1, e.swing);
    } else {
      // racket arm pumps a little with the stride, racket kept up
      hand = P(sgn * 0.2, shH - 0.45 - Math.sin(e.phase) * 0.08 * mv * (0.4 + run));
      ang = sgn * (0.9 + Math.sin(S.time * 2) * 0.05);
    }
    const offHand = pose ? P(sgn * pose.th[0], shH + pose.th[1])
      : e.swing > 0
      ? P(-sgn * (0.36 + 0.08 * e.swing), shH - 0.2 - 0.12 * (1 - e.swing))
      : (mv > 0.3 || !isAI) ? P(-sgn * (0.25 + 0.03 * run), shH - 0.5 + Math.sin(e.phase) * (0.05 + 0.08 * run) * mv)
        : P(sgn * 0.04, shH - 0.42); // ready position: off hand on the racket throat
    const arm = (sh, hd, out) => {
      const { j: elbow, end } = joint(sh, hd, 0.3 * s, 0.28 * s, out);
      return { sh, elbow, hand: end };
    };
    const A1 = arm(shoulder, hand, sgn);
    const A2 = arm(offShoulder, offHand, -sgn);
    const drawArm = (A, band) => {
      limb(A.sh, A.elbow, 0.1 * s, 0.078 * s, lk.skin);
      limb(A.elbow, A.hand, 0.08 * s, 0.058 * s, lk.skin);
      // sleeve over the upper arm
      const sl = { x: lerp(A.sh.x, A.elbow.x, 0.42), y: lerp(A.sh.y, A.elbow.y, 0.42) };
      limb(A.sh, sl, 0.118 * s, 0.105 * s, lk.shirt);
      if (band) {
        const w0 = { x: lerp(A.hand.x, A.elbow.x, 0.12), y: lerp(A.hand.y, A.elbow.y, 0.12) };
        const w1 = { x: lerp(A.hand.x, A.elbow.x, 0.3), y: lerp(A.hand.y, A.elbow.y, 0.3) };
        limb(w0, w1, 0.075 * s, 0.08 * s, lk.wristColor);
      }
      // hand
      ctx.fillStyle = lk.skin;
      ctx.beginPath(); ctx.ellipse(A.hand.x, A.hand.y, 0.045 * s, 0.05 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = skinDark; ctx.lineWidth = Math.max(0.5, 0.008 * s); ctx.stroke();
    };

    // ----- torso -----
    const T = (dx, h) => P(dx, h);
    const neckL = T(-0.065, shH + 0.04), neckR = T(0.065, shH + 0.04);
    const shL = T(-0.215, shH - 0.02), shR = T(0.215, shH - 0.02);
    const armL = T(-0.19, shH - 0.17), armR = T(0.19, shH - 0.17);
    const wL = T(-0.155, waistH - 0.04), wR = T(0.155, waistH - 0.04);
    const torsoPath = () => {
      ctx.beginPath();
      ctx.moveTo(neckL.x, neckL.y);
      ctx.quadraticCurveTo(T(-0.17, shH + 0.03).x, T(-0.17, shH + 0.03).y, shL.x, shL.y);
      ctx.quadraticCurveTo(T(-0.235, shH - 0.08).x, T(-0.235, shH - 0.08).y, armL.x, armL.y);
      ctx.quadraticCurveTo(T(-0.15, shH - 0.3).x, T(-0.15, shH - 0.3).y, wL.x, wL.y);
      ctx.lineTo(wR.x, wR.y);
      ctx.quadraticCurveTo(T(0.15, shH - 0.3).x, T(0.15, shH - 0.3).y, armR.x, armR.y);
      ctx.quadraticCurveTo(T(0.235, shH - 0.08).x, T(0.235, shH - 0.08).y, shR.x, shR.y);
      ctx.quadraticCurveTo(T(0.17, shH + 0.03).x, T(0.17, shH + 0.03).y, neckR.x, neckR.y);
      ctx.closePath();
    };

    // the off arm hangs behind the body when it crosses it
    const offBehind = Math.sign(A2.hand.x - p.x) === sgn;
    if (offBehind) drawArm(A2, lk.wrist === 'both');

    // neck
    limb(T(0, shH - 0.02), T(0, shH + 0.12), 0.095 * s, 0.085 * s, skinDark);

    const g = ctx.createLinearGradient(shL.x, 0, shR.x, 0);
    g.addColorStop(0, shade(lk.shirt, 0.12));
    g.addColorStop(0.55, lk.shirt);
    g.addColorStop(1, shade(lk.shirt, -0.22));
    ctx.fillStyle = g;
    torsoPath();
    ctx.fill();
    ctx.strokeStyle = outline; ctx.lineWidth = Math.max(0.6, 0.012 * s); ctx.stroke();
    // fabric folds / anatomy hints
    ctx.strokeStyle = shade(lk.shirt, -0.25);
    ctx.lineWidth = Math.max(0.5, 0.01 * s);
    ctx.beginPath();
    if (isAI) {
      // V-neck collar and chest line
      ctx.fillStyle = lk.skin;
      ctx.moveTo(neckL.x, neckL.y); ctx.lineTo(T(0, shH - 0.07).x, T(0, shH - 0.07).y); ctx.lineTo(neckR.x, neckR.y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(T(-0.11, shH - 0.2).x, T(-0.11, shH - 0.2).y);
      ctx.quadraticCurveTo(T(0, shH - 0.24).x, T(0, shH - 0.24).y, T(0.11, shH - 0.2).x, T(0.11, shH - 0.2).y);
      ctx.stroke();
    } else {
      // collar, spine and shoulder blades
      ctx.moveTo(neckL.x, neckL.y);
      ctx.quadraticCurveTo(T(0, shH + 0.0).x, T(0, shH + 0.0).y, neckR.x, neckR.y);
      ctx.moveTo(T(0, shH - 0.04).x, T(0, shH - 0.04).y); ctx.lineTo(T(0, waistH + 0.04).x, T(0, waistH + 0.04).y);
      ctx.moveTo(T(-0.13, shH - 0.08).x, T(-0.13, shH - 0.08).y);
      ctx.quadraticCurveTo(T(-0.07, shH - 0.2).x, T(-0.07, shH - 0.2).y, T(-0.1, shH - 0.27).x, T(-0.1, shH - 0.27).y);
      ctx.moveTo(T(0.13, shH - 0.08).x, T(0.13, shH - 0.08).y);
      ctx.quadraticCurveTo(T(0.07, shH - 0.2).x, T(0.07, shH - 0.2).y, T(0.1, shH - 0.27).x, T(0.1, shH - 0.27).y);
      ctx.stroke();
    }
    // clothing sponsor: name on the chest, or small across the upper back
    const ap = lk.sponsor && lk.sponsor.apparel;
    if (ap && s > 28) {
      const at = isAI ? T(-sgn * 0.09, shH - 0.12) : T(0, shH - 0.1);
      ctx.save();
      ctx.font = `800 ${(isAI ? 0.05 : 0.045) * s}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = Looks.textOn(lk.shirt, ap.col);
      ctx.fillText(ap.name.toUpperCase(), at.x, at.y);
      ctx.restore();
    }

    if (!offBehind) drawArm(A2, lk.wrist === 'both');

    // head: you are seen from behind, the opponent faces the camera
    const head = pose && pose.headDrop ? T(0, shH + 0.15) : pose && pose.headBack ? T(0, shH + 0.23) : T(0, shH + 0.21);
    if (isAI) Looks.drawHeadFrontSmall(ctx, lk, head.x, head.y, 0.125 * s, faceExpr(e));
    else Looks.drawHeadBack(ctx, lk, head.x, head.y, 0.125 * s);

    if (pose && pose.noRacket) {
      if (pose.offRacket) {
        // racket held loosely in the other hand, head pointing down
        // pointing down: angle π turns the racket head toward the court
        drawRacket(A2.hand, Math.PI + sgn * 0.25, 0.68 * s, s, Looks.racketModel(lk));
        drawArm(A2, lk.wrist === 'both');
      }
      drawArm(A1, lk.wrist !== 'none');
      if (pose.trophy && S.cer) {
        const mid = { x: (A1.hand.x + A2.hand.x) / 2, y: Math.min(A1.hand.y, A2.hand.y) + 0.02 * s };
        drawTrophy(mid.x, mid.y, s, S.cer.trophy);
      }
      if (pose.bottle) {
        // a drinks bottle (in the drinks sponsor's colour, if there is one)
        const col = (lk.sponsor && lk.sponsor.drinks && lk.sponsor.drinks.col) || '#38bdf8';
        const h = A1.hand;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.roundRect(h.x - 0.035 * s, h.y - 0.13 * s, 0.07 * s, 0.17 * s, 0.02 * s); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = Math.max(0.5, 0.008 * s); ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(h.x - 0.02 * s, h.y - 0.16 * s, 0.04 * s, 0.03 * s);
        drawArm(A1, lk.wrist !== 'none'); // fingers round the bottle
      }
      if (pose.plate) {
        const mid = { x: (A1.hand.x + A2.hand.x) / 2, y: (A1.hand.y + A2.hand.y) / 2 - 0.02 * s };
        const g = ctx.createRadialGradient(mid.x - 0.05 * s, mid.y - 0.05 * s, 0, mid.x, mid.y, 0.2 * s);
        g.addColorStop(0, '#f8fafc'); g.addColorStop(1, '#94a3b8');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(mid.x, mid.y, 0.19 * s, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = Math.max(1, 0.015 * s);
        ctx.beginPath(); ctx.arc(mid.x, mid.y, 0.14 * s, 0, Math.PI * 2); ctx.stroke();
      }
      const medal = S.cer && S.cer.medals && S.cer.medals[e === P ? 0 : 1];
      if (medal) {
        // medal on a ribbon round the neck
        const nk = T(0, shH + 0.05), md = T(0, shH - 0.22);
        ctx.strokeStyle = '#2563eb'; ctx.lineWidth = Math.max(1, 0.03 * s);
        ctx.beginPath(); ctx.moveTo(nk.x - 0.07 * s, nk.y); ctx.lineTo(md.x, md.y); ctx.lineTo(nk.x + 0.07 * s, nk.y); ctx.stroke();
        ctx.fillStyle = medal;
        ctx.beginPath(); ctx.arc(md.x, md.y + 0.05 * s, 0.085 * s, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = Looks.shade(medal, -0.35); ctx.lineWidth = Math.max(1, 0.015 * s); ctx.stroke();
        ctx.fillStyle = Looks.shade(medal, 0.4);
        ctx.beginPath(); ctx.arc(md.x - 0.025 * s, md.y + 0.025 * s, 0.022 * s, 0, Math.PI * 2); ctx.fill();
      }
      return;
    }

    // racket arm and racket on top
    const len = 0.68 * s;
    const rh = A1.hand;
    const neck = { x: rh.x + Math.sin(ang) * len * 0.45, y: rh.y - Math.cos(ang) * len * 0.45 };
    const tip = { x: rh.x + Math.sin(ang) * len, y: rh.y - Math.cos(ang) * len };
    drawRacket(rh, ang, len, s, Looks.racketModel(lk));
    drawArm(A1, lk.wrist !== 'none');
  }

  // A racket held at hand position h, pointing along angle ang (0 = straight up), len = full length in px.
  // Grip with butt cap, open throat, painted frame with trim and bumper, strings and stencil.
  function drawRacket(h, ang, len, s, m) {
    const ux = Math.sin(ang), uy = -Math.cos(ang);  // along the racket, toward the tip
    const at = (k, side = 0) => ({ x: h.x + ux * len * k - uy * side, y: h.y + uy * len * k + ux * side });
    const lw = (v) => Math.max(1, v * s);
    ctx.save();
    ctx.lineCap = 'round';
    // handle: grip wrap, then the frame colour up the shaft
    const butt = at(-0.1), gripTop = at(0.12), shaft = at(0.3);
    ctx.strokeStyle = m.grip;
    ctx.lineWidth = lw(0.042);
    ctx.beginPath(); ctx.moveTo(butt.x, butt.y); ctx.lineTo(gripTop.x, gripTop.y); ctx.stroke();
    if (s > 40) {
      // grip tape spiral
      ctx.strokeStyle = 'rgba(255,255,255,.18)';
      ctx.lineWidth = lw(0.008);
      ctx.beginPath();
      for (let k = -0.08; k < 0.1; k += 0.035) {
        const a = at(k, -0.02 * s), b = at(k + 0.025, 0.02 * s);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = m.accent;
    ctx.lineWidth = lw(0.05);
    ctx.beginPath(); const bc = at(-0.11); ctx.moveTo(bc.x, bc.y); ctx.lineTo(butt.x, butt.y); ctx.stroke(); // butt cap
    ctx.strokeStyle = m.frame;
    ctx.lineWidth = lw(0.036);
    ctx.beginPath(); ctx.moveTo(gripTop.x, gripTop.y); ctx.lineTo(shaft.x, shaft.y); ctx.stroke();
    // open throat: two arms from the shaft out to the head
    const hc = at(0.7);                          // centre of the head
    const hw = 0.13 * s, hl = len * 0.3;         // head half-width and half-length
    const armL = at(0.47, -hw * 0.82), armR = at(0.47, hw * 0.82);
    ctx.lineWidth = lw(0.03);
    ctx.beginPath();
    ctx.moveTo(shaft.x, shaft.y); ctx.lineTo(armL.x, armL.y);
    ctx.moveTo(shaft.x, shaft.y); ctx.lineTo(armR.x, armR.y);
    ctx.stroke();
    // throat bridge in the trim colour
    const brL = at(0.43, -hw * 0.55), brR = at(0.43, hw * 0.55);
    ctx.strokeStyle = m.accent;
    ctx.lineWidth = lw(0.022);
    ctx.beginPath(); ctx.moveTo(brL.x, brL.y); ctx.lineTo(brR.x, brR.y); ctx.stroke();

    ctx.translate(hc.x, hc.y);
    ctx.rotate(ang);
    // string bed
    ctx.beginPath();
    ctx.ellipse(0, 0, hw, hl, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    ctx.fill();
    if (s > 26) {
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = m.strings;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = Math.max(0.5, 0.006 * s);
      ctx.beginPath();
      const mains = s > 70 ? 16 : 8, crosses = s > 70 ? 19 : 10;
      for (let i = 0; i < mains; i++) { const x = -hw + (i + 0.5) * (2 * hw / mains); ctx.moveTo(x, -hl); ctx.lineTo(x, hl); }
      for (let i = 0; i < crosses; i++) { const y = -hl + (i + 0.5) * (2 * hl / crosses); ctx.moveTo(-hw, y); ctx.lineTo(hw, y); }
      ctx.stroke();
      // the brand's stencil letter painted on the strings
      if (s > 45) {
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = m.markCol;
        ctx.font = `900 ${hl * 0.85}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(m.mark, 0, hl * 0.02);
      }
      ctx.restore();
    }
    // frame hoop: main colour, trim on the shoulders, darker bumper guard at the tip
    ctx.lineWidth = lw(0.034);
    ctx.strokeStyle = m.frame;
    ctx.beginPath(); ctx.ellipse(0, 0, hw, hl, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = m.accent;
    ctx.lineWidth = lw(0.02);
    ctx.beginPath(); ctx.ellipse(0, 0, hw, hl, 0, Math.PI * 0.12, Math.PI * 0.36); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0, hw, hl, 0, Math.PI * 0.64, Math.PI * 0.88); ctx.stroke();
    ctx.strokeStyle = Looks.shade(m.accent === '#f8fafc' ? m.frame : m.accent, -0.2);
    ctx.lineWidth = lw(0.04);
    ctx.beginPath(); ctx.ellipse(0, 0, hw, hl, 0, Math.PI * 1.36, Math.PI * 1.64); ctx.stroke();
    // a thin highlight along the frame
    if (s > 35) {
      ctx.strokeStyle = 'rgba(255,255,255,.35)';
      ctx.lineWidth = lw(0.006);
      ctx.beginPath(); ctx.ellipse(0, 0, hw * 1.02, hl * 1.01, 0, Math.PI * 0.95, Math.PI * 1.3); ctx.stroke();
    }
    ctx.restore();
    // brand name on the shaft in close-ups
    if (s > 90) {
      const mid = at(0.215);
      ctx.save();
      ctx.translate(mid.x, mid.y);
      ctx.rotate(ang - Math.PI / 2);
      ctx.fillStyle = m.accent === m.frame ? '#fff' : m.accent;
      ctx.font = `800 ${0.024 * s}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(m.brand.toUpperCase(), 0, 0);
      ctx.restore();
    }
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

  // Player benches either side of the umpire's chair: yours nearer the camera.
  const BENCHES = [
    { who: 0, x: -(DW + 1.75), y: HALF - 2.7 },
    { who: 1, x: -(DW + 1.75), y: HALF + 2.7 },
  ];

  // Axis-aligned box in court metres (x0..x1, y0..y1, z0..z1), visible faces only.
  function box(x0, x1, y0, y1, z0, z1, top, side, end) {
    // side facing the court (+x), the end facing the camera (y0), and the top
    poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], side);
    poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], end);
    poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top);
  }

  function drawBench(b) {
    const len = 2.2, d = 0.5, sh = Looks.shade;
    const y0 = b.y - len / 2, y1 = b.y + len / 2;
    const x0 = b.x - d / 2, x1 = b.x + d / 2;
    const wood = '#8a5a34';
    // legs
    [[y0 + 0.15], [y1 - 0.15]].forEach(([y]) => box(x0 + 0.1, x1 - 0.1, y - 0.025, y + 0.025, 0, 0.42, '#6b7280', '#9ca3af', '#4b5563'));
    // seat + backrest (backrest on the side away from the court)
    box(x0, x1, y0, y1, 0.42, 0.48, sh(wood, 0.15), sh(wood, -0.15), sh(wood, -0.3));
    box(x0 - 0.06, x0, y0, y1, 0.48, 1.0, sh(wood, 0.1), sh(wood, 0.0), sh(wood, -0.25));
    // the player's racket bag on the seat, in their colours
    const lk = (b.who === 0 ? P : A).look;
    const bagCol = lk.shirt, trim = lk.shorts;
    const by0 = b.y - 0.95, by1 = b.y - 0.05;
    box(x0 + 0.06, x1 - 0.08, by0, by1, 0.48, 0.8, sh(bagCol, 0.15), bagCol, sh(bagCol, -0.2));
    // trim stripe and zip along the bag
    poly([[x1 - 0.08, by0, 0.6], [x1 - 0.08, by1, 0.6], [x1 - 0.08, by1, 0.66], [x1 - 0.08, by0, 0.66]], trim);
    const z1 = proj(x1 - 0.08, by0 + 0.05, 0.76), z2 = proj(x1 - 0.08, by1 - 0.05, 0.76);
    ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.lineWidth = Math.max(1, 0.012 * z1.s);
    ctx.beginPath(); ctx.moveTo(z1.x, z1.y); ctx.lineTo(z2.x, z2.y); ctx.stroke();
    // a racket handle poking out of the bag
    const h0 = proj(b.x, by1 - 0.1, 0.8), h1 = proj(b.x + 0.05, by1 + 0.25, 0.9);
    ctx.strokeStyle = lk.racket;
    ctx.lineWidth = Math.max(1.5, 0.035 * h0.s);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(h0.x, h0.y); ctx.lineTo(h1.x, h1.y); ctx.stroke();
    // a second, smaller kit bag at the other end
    box(x0 + 0.08, x1 - 0.1, b.y + 0.35, b.y + 0.85, 0.48, 0.7, sh(trim, 0.2), trim, sh(trim, -0.2));
    // folded towel and water bottles
    box(x0 + 0.1, x1 - 0.1, b.y + 0.05, b.y + 0.3, 0.48, 0.53, '#f8fafc', '#e2e8f0', '#cbd5e1');
    [b.y + 0.95, b.y + 1.03].forEach((y, i) => {
      const bt = proj(x1 + 0.08, y, 0), tp = proj(x1 + 0.08, y, 0.24);
      ctx.fillStyle = i ? '#38bdf8' : '#e0f2fe';
      ctx.fillRect(bt.x - 0.035 * bt.s, tp.y, 0.07 * bt.s, bt.y - tp.y);
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(bt.x - 0.025 * bt.s, tp.y - 0.03 * bt.s, 0.05 * bt.s, 0.03 * bt.s);
    });
  }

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
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    applyCamera();
    drawBackground();
    drawMarks();
    if (S.mode === 'ceremony') drawCeremonyGround();
    drawAimGuide();
    // painter's order: far → near
    const items = [
      { y: A.y - (A.cel && A.cel.kind === 'sit' ? 0.8 : 0), fn: () => drawPlayer(A, true) },
      { y: P.y - (P.cel && P.cel.kind === 'sit' ? 0.8 : 0), fn: () => drawPlayer(P, S.mode === 'ceremony' || facesCamera(P)) },
      { y: HALF, fn: drawNet },
      { y: S.ball.y + 0.01, fn: drawBall },
      { y: HALF - 0.01, fn: drawUmpire },
      ...BENCHES.map((b) => ({ y: b.y, fn: () => drawBench(b) })),
      ...(S.mode === 'ceremony' ? [] : [{ y: BOARD.y, fn: drawBoard }]),
      ...S.judges.map((j) => ({ y: j.y, fn: () => drawJudge(j) })),
    ];
    items.sort((a, b) => b.y - a.y).forEach((it) => it.fn());
    drawCalls();
    drawShouts();
    if (S.mode !== 'menu' && S.mode !== 'ceremony' && S.cam.z < 1.3) drawLabels();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawConfetti();
    drawCeremonyBanner();
    drawReview();
    drawFlash();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (S.mode !== 'menu') update(dt);
    else { updateEntity(P, dt); updateEntity(A, dt); }
    updateCamera(dt);
    updateConfetti(dt);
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
  const chBtn = $('#challenge-btn');
  if (chBtn) chBtn.addEventListener('click', () => challenge(0));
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
    ceremony,
  };

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // don't steal keys while typing (e.g. your player's name)
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (S.mode === 'menu') return;
    const k = e.key;
    if (k.toLowerCase() === 'c') { challenge(0); return; }
    if (S.mode === 'changeover' && (k === ' ' || k === 'Enter')) { skipChangeover(); e.preventDefault(); return; }
    if (k === 'ArrowLeft') { setAim('left'); e.preventDefault(); return; }
    if (k === 'ArrowRight') { setAim('right'); e.preventDefault(); return; }
    if (k === 'ArrowUp' || k === 'ArrowDown') { setAim('center'); e.preventDefault(); return; }
    if (S.mode === 'playerServe') {
      const m = { 1: 'flat', 2: 'slice', 3: 'kick' }[k];
      if (m) serve(0, m);
      return;
    }
    const m = { 1: 'forehand', 2: 'backhand', 3: 'slice', 4: 'drop', 5: 'smash', 6: 'lob', f: 'forehand', b: 'backhand', s: 'slice', d: 'drop', m: 'smash', l: 'lob' }[k.toLowerCase()];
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
