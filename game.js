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
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

  const SERVES = {
    flat:  { fault: 0.34, pr: 0.74, x: 0.45, peak: 0.25, speed: 1.0,  ace: 0.11, name: 'flat serve' },
    slice: { fault: 0.22, pr: 0.6,  x: 3.45, peak: 0.45, speed: 1.12, ace: 0.07, name: 'slice serve' },
    kick:  { fault: 0.08, pr: 0.36, x: 2.0,  peak: 1.0,  speed: 1.3,  ace: 0.01, name: 'kick serve' },
  };

  // ---------- State ----------
  const mkPlayer = (color, shorts) => ({
    x: 0, y: 0, tx: 0, ty: 0, v: 4, swing: 0, side: 'fh', phase: 0, moving: 0, color, shorts,
  });

  const S = {
    mode: 'menu',
    settings: { diff: 'medium', length: 'quick' },
    ts: 1.15, skill: 0.6, setGames: 4, bestOf: 1,
    time: 0,
    P: mkPlayer('#3b82f6', '#1e3a8a'),
    A: mkPlayer('#ef5b4c', '#7f1d1d'),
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

  const crowd = Array.from({ length: 420 }, () => ({
    x: Math.random() * W,
    y: 8 + Math.random() * 150,
    r: 2 + Math.random() * 2.2,
    c: pick(['#f4d8c0', '#d9a77f', '#8d5b3c', '#e8c39e', '#5b3a29', '#f2b8a0']),
    shirt: pick(['#e74c3c', '#3498db', '#f1c40f', '#ecf0f1', '#2ecc71', '#9b59b6', '#34495e', '#e67e22']),
  })).sort((a, b) => a.y - b.y);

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
    const need = S.bestOf === 3 ? 2 : 1;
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
  function startMatch() {
    const d = DIFFS[S.settings.diff], l = LENGTHS[S.settings.length];
    S.ts = d.ts; S.skill = d.skill; S.setGames = l.setGames; S.bestOf = l.bestOf;
    S.score = newScore();
    S.stats = newStats();
    S.longest = 0;
    S.server = 0;
    S.timers = []; S.segs = []; S.marks = [];
    $('#overlay').classList.add('hidden');
    startPoint();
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
      say(`CPU to serve${S.serveNum === 2 ? ' (second serve)' : ''}. Get ready to return. (${tag})`);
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
    const who = srv === 0 ? 'You' : 'CPU';

    if (Math.random() < faultChance) {
      const r = Math.random();
      const done = () => {
        flash('FAULT', '#fbbf24');
        if (S.serveNum === 1) {
          S.serveNum = 2;
          say(`Fault on the ${sp.name}.`);
          later(1100, setupServe);
        } else {
          S.stats[srv].df++;
          pointTo(1 - srv, `Double fault by ${who === 'You' ? 'you' : 'the CPU'}.`);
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
    let pressure = sp.pr + rand(-0.08, 0.08);
    if (srv === 1) pressure += (S.skill - 0.5) * 0.15;
    pressure = clamp(pressure, 0.05, 0.95);
    const aceChance = sp.ace * (srv === 1 ? 0.4 + S.skill * 0.6 : 1);
    const unreachable = Math.random() < aceChance;
    const contact = {
      x: clamp(bx + (bx - from.x) * 0.25, -6, 6),
      y: receiver === 0 ? -0.7 : L + 0.7,
      z: kind === 'kick' ? 1.3 : 0.9,
    };
    deliver(receiver, {
      from, bounce: { x: bx, y: by }, contact, total,
      peak1: sp.peak, peak2: kind === 'kick' ? 1.0 : 0.6,
      inc: { pressure, kind: 'serve' }, unreachable, kind: 'serve',
      winMsg: srv === 0 ? `Ace! Your ${sp.name} was untouchable.` : `Ace from the CPU.`,
    });
    say(srv === 0 ? `You hit a ${sp.name}…` : `CPU serves: ${sp.name}. Pick your return!`);
  }

  // Send the ball toward the receiver (0 = you, 1 = CPU).
  function deliver(r, o) {
    const recv = r === 0 ? P : A;
    const dir = r === 0 ? -1 : 1; // direction of travel in y
    S.segs = [];
    const d1 = o.total * (o.kind === 'drop' ? 0.78 : 0.7);
    const d2 = o.total - d1;

    if (o.unreachable) {
      const finish = () => {
        S.stats[1 - r].winners++;
        if (o.kind === 'serve') S.stats[1 - r].aces++;
        pointTo(1 - r, o.winMsg || (r === 1 ? 'Clean winner!' : 'CPU hits a winner past you.'));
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
    return who === 0 ? `Your ${n} goes ${where}.` : `CPU ${n} goes ${where}. Point to you!`;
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

    const total = (kind === 'drive' ? 1.6 - 0.6 * pr : kind === 'slice' ? 1.85 : 1.55) * S.ts;
    const peak1 = kind === 'drive' ? 1.0 + (1 - pr) * 0.9 : kind === 'slice' ? 0.6 : 2.0;
    const peak2 = kind === 'drive' ? 0.8 : kind === 'slice' ? 0.35 : 0.25;

    let unreachable;
    if (kind === 'drop') unreachable = Math.random() < dropWin;
    else unreachable = pr > 0.78 && Math.random() < (pr - 0.78) * 2.2;

    const incPressure = kind === 'drop' ? 0.5 : pr;
    const names = { forehand: 'forehand', backhand: 'backhand', slice: 'slice', drop: 'drop shot' };
    const winMsg = hitter === 0
      ? (kind === 'drop' ? 'Drop shot winner! The CPU couldn\'t get there.' : `${cap(names[shotName] || 'shot')} winner!`)
      : (kind === 'drop' ? 'CPU drop shot winner. Couldn\'t get there.' : 'CPU rips a winner past you.');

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
          ? 'The CPU can\'t return your serve!'
          : inc.pressure > 0.6 ? `Forced error. The CPU's reply goes ${type === 'net' ? 'into the net' : type}!`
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
    if (kind === 'drop') say('CPU tries a drop shot!');
    shoot(1, kind, pr, aimX, dropWin, kind);
  }

  // ---------- End of point ----------
  function pointTo(w, msg) {
    S.mode = 'pointOver';
    S.decision = null;
    updateButtons();
    setIncoming(null);
    if (S.rally > S.longest) S.longest = S.rally;
    const ev = awardPoint(w);
    let suffix = '';
    if (ev === 'game') suffix = w === 0 ? ' <b>Game, you.</b>' : ' <b>Game, CPU.</b>';
    else if (ev === 'tiebreak') suffix = ` <b>Game. ${S.setGames}-all: tiebreak!</b>`;
    else if (ev === 'set') suffix = w === 0 ? ' <b>Set to you!</b>' : ' <b>Set to the CPU.</b>';
    else if (ev === 'match') suffix = w === 0 ? ' <b>Game, set and match. You win!</b>' : ' <b>Game, set and match to the CPU.</b>';
    else if (!S.score.tiebreak) {
      const [a, b] = S.score.points;
      if (a >= 3 && b >= 3) suffix = a === b ? ' Deuce.' : (a > b ? ' Advantage you.' : ' Advantage CPU.');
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

  function endMatch() {
    renderScore();
    const won = S.score.setsWon[0] > S.score.setsWon[1];
    const setLine = S.score.sets.map((s) => `${s[0]}–${s[1]}`).join(', ');
    const st = S.stats;
    const row = (label, k) => `<tr><td>${label}</td><td>${st[0][k]}</td><td>${st[1][k]}</td></tr>`;
    $('#overlay').innerHTML = `
      <div class="panel">
        <h2>${won ? '🏆 You win!' : 'The CPU wins this one'}</h2>
        <p class="lead">Final score: ${setLine}. Longest rally: ${S.longest} shots.</p>
        <table class="stats">
          <thead><tr><th></th><th>You</th><th>CPU</th></tr></thead>
          <tbody>
            ${row('Points won', 'points')}
            ${row('Winners (incl. aces)', 'winners')}
            ${row('Aces', 'aces')}
            ${row('Errors', 'errors')}
            ${row('Double faults', 'df')}
          </tbody>
        </table>
        <button class="primary" id="again-btn">Play again</button>
      </div>`;
    $('#overlay').classList.remove('hidden');
    $('#again-btn').addEventListener('click', () => location.reload());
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
    S.marks = S.marks.filter((m) => m.age < 2.5);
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
    const g = ctx.createLinearGradient(0, 0, 0, 200);
    g.addColorStop(0, '#0b1724');
    g.addColorStop(1, '#16283a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // crowd
    crowd.forEach((c) => {
      ctx.fillStyle = c.shirt;
      ctx.fillRect(c.x - c.r, c.y + c.r * 0.6, c.r * 2, c.r * 1.6);
      ctx.fillStyle = c.c;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r * 0.75, 0, Math.PI * 2);
      ctx.fill();
    });
    // back wall
    const wallTop = proj(0, L + 7, 1.2).y;
    ctx.fillStyle = '#123a5a';
    ctx.fillRect(0, wallTop - 4, W, proj(0, L + 7, 0).y - wallTop + 4);
    ctx.fillStyle = 'rgba(255,255,255,.08)';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('C O U R T S I D E', CX, wallTop + 11);
    // surround
    ctx.fillStyle = '#2b6a5c';
    ctx.fillRect(0, proj(0, L + 7, 0).y, W, H);
    poly([[-DW - 3.6, -6], [DW + 3.6, -6], [DW + 3.6, L + 6.4], [-DW - 3.6, L + 6.4]], '#337a6a');
    // court
    poly([[-DW, 0], [DW, 0], [DW, L], [-DW, L]], '#2f5f9e');
    poly([[-SW, 0], [SW, 0], [SW, L], [-SW, L]], '#3168ad');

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
      const a = 1 - m.age / 2.5;
      ctx.fillStyle = `rgba(20,30,45,${0.45 * a})`;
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

    // legs
    ctx.strokeStyle = '#e9c7a6';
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
    ctx.fillStyle = e.shorts;
    roundRect(p.x - 0.2 * s, hipY - 0.1 * s, 0.4 * s, 0.26 * s, 0.05 * s);
    // torso
    ctx.fillStyle = e.color;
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
    ctx.strokeStyle = '#e9c7a6';
    ctx.lineWidth = Math.max(2, 0.09 * s);
    ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(hand.x, hand.y); ctx.stroke();
    // other arm
    ctx.beginPath(); ctx.moveTo(p.x - sgn * 0.2 * s, shY + 0.06 * s); ctx.lineTo(p.x - sgn * 0.28 * s, shY + 0.45 * s); ctx.stroke();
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
    ctx.strokeStyle = isAI ? '#facc15' : '#111827';
    ctx.lineWidth = Math.max(1.5, 0.035 * s);
    ctx.stroke();
    ctx.restore();

    // head
    ctx.fillStyle = '#e9c7a6';
    ctx.beginPath(); ctx.arc(p.x, headY, 0.13 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = isAI ? '#3b2416' : '#1f1f1f';
    ctx.beginPath();
    if (isAI) ctx.arc(p.x, headY - 0.03 * s, 0.135 * s, Math.PI, 0); // hair on top, face visible
    else ctx.arc(p.x, headY, 0.135 * s, 0, Math.PI * 2); // back of head
    ctx.fill();
    // headband
    ctx.fillStyle = e.color;
    ctx.fillRect(p.x - 0.135 * s, headY - 0.05 * s, 0.27 * s, 0.04 * s);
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

  function drawLabels() {
    // small tag above the far player so it's easy to spot
    const p = proj(A.x, A.y, 2.15);
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    roundRect(p.x - 16, p.y - 12, 32, 15, 4);
    ctx.fillStyle = '#fff';
    ctx.fillText('CPU', p.x, p.y);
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
    ];
    items.sort((a, b) => b.y - a.y).forEach((it) => it.fn());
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

  $$('.overlay .seg').forEach((seg) => {
    seg.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      S.settings[seg.dataset.name] = b.dataset.value;
    }));
  });
  $('#start-btn').addEventListener('click', startMatch);

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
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
