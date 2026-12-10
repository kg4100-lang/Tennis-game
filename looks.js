// Player appearance: the options, random looks, and the drawing code shared
// by the player creator, career screens and the match itself.
window.CourtsideLooks = (() => {
  'use strict';

  const SKINS = ['#f6d9c3', '#efc6a2', '#ddaa80', '#c08a5f', '#94603d', '#62402b'];
  const HAIR_COLORS = ['#1c1a19', '#4a2f1d', '#7a4b28', '#c9a14f', '#e3c98a', '#9a3a21', '#8d8f94', '#ece8df'];
  const EYES = ['#3b2a1a', '#2f5d8a', '#3f6b3a', '#6b4a2a', '#5a6470'];
  const HAIR_STYLES = [['short', 'Short'], ['buzz', 'Buzz cut'], ['curly', 'Curly'], ['long', 'Ponytail'], ['bun', 'Bun'], ['bald', 'Bald']];
  const FACIAL = [['none', 'None'], ['stubble', 'Stubble'], ['moustache', 'Moustache'], ['beard', 'Beard']];
  const HEADWEAR = [['none', 'None'], ['headband', 'Headband'], ['cap', 'Cap'], ['visor', 'Visor'], ['bandana', 'Bandana']];
  const WRIST = [['none', 'None'], ['one', 'One'], ['both', 'Both']];
  const SHIRTS = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#111827', '#f8fafc', '#0ea5e9', '#f97316', '#84cc16', '#14b8a6'];
  const SHORTS = ['#1e3a8a', '#111827', '#f8fafc', '#7f1d1d', '#064e3b', '#374151', '#9ca3af', '#0c4a6e'];
  const ACCENTS = ['#f8fafc', '#111827', '#ef4444', '#3b82f6', '#facc15', '#10b981', '#ec4899', '#f97316'];
  const RACKETS = ['#111827', '#dc2626', '#2563eb', '#facc15', '#16a34a', '#f97316', '#e5e7eb', '#7c3aed'];

  // Racket models in the paint jobs of the frames the pros use.
  // frame = main colour, accent = trim, strings = string colour, grip = grip colour.
  const RACKET_MODELS = [
    { id: 'wilson-ps97', brand: 'Wilson', model: 'Pro Staff 97', frame: '#161616', accent: '#b91c1c', strings: '#e7e5e4', grip: '#111111', mark: 'W', markCol: '#111111' },
    { id: 'wilson-blade', brand: 'Wilson', model: 'Blade 98', frame: '#1f4d2b', accent: '#c2763a', strings: '#e7e5e4', grip: '#1c1c1c', mark: 'W', markCol: '#111111' },
    { id: 'wilson-clash', brand: 'Wilson', model: 'Clash 100', frame: '#d6203a', accent: '#111827', strings: '#f1f5f9', grip: '#111111', mark: 'W', markCol: '#111111' },
    { id: 'babolat-aero', brand: 'Babolat', model: 'Pure Aero', frame: '#f6d31a', accent: '#111111', strings: '#f6e05e', grip: '#111111', mark: 'B', markCol: '#111111' },
    { id: 'babolat-drive', brand: 'Babolat', model: 'Pure Drive', frame: '#1f5fbf', accent: '#f8fafc', strings: '#f1f5f9', grip: '#f8fafc', mark: 'B', markCol: '#1e3a8a' },
    { id: 'babolat-strike', brand: 'Babolat', model: 'Pure Strike', frame: '#f4f4f5', accent: '#d91f26', strings: '#f1f5f9', grip: '#111111', mark: 'B', markCol: '#d91f26' },
    { id: 'head-speed', brand: 'Head', model: 'Speed Pro', frame: '#f4f4f5', accent: '#111111', strings: '#e2e8f0', grip: '#111111', mark: 'H', markCol: '#111111' },
    { id: 'head-radical', brand: 'Head', model: 'Radical MP', frame: '#f37321', accent: '#1e2a4a', strings: '#f1f5f9', grip: '#111111', mark: 'H', markCol: '#1e2a4a' },
    { id: 'head-gravity', brand: 'Head', model: 'Gravity Pro', frame: '#2b59c3', accent: '#e23b3b', strings: '#f1f5f9', grip: '#f8fafc', mark: 'H', markCol: '#1e2a4a' },
    { id: 'head-extreme', brand: 'Head', model: 'Extreme MP', frame: '#b5e61d', accent: '#1a1a1a', strings: '#f1f5f9', grip: '#1a1a1a', mark: 'H', markCol: '#1a1a1a' },
    { id: 'yonex-ezone', brand: 'Yonex', model: 'EZONE 98', frame: '#1a8fd6', accent: '#0b2f6b', strings: '#f1f5f9', grip: '#f8fafc', mark: 'Y', markCol: '#0b2f6b' },
    { id: 'yonex-vcore', brand: 'Yonex', model: 'VCORE 98', frame: '#c2142f', accent: '#1a1a1a', strings: '#f1f5f9', grip: '#1a1a1a', mark: 'Y', markCol: '#1a1a1a' },
    { id: 'yonex-percept', brand: 'Yonex', model: 'Percept 97', frame: '#1e4d3a', accent: '#9bd13b', strings: '#e2e8f0', grip: '#1a1a1a', mark: 'Y', markCol: '#1a1a1a' },
  ];
  // The racket model for a look; older saves only stored a colour, so match on that.
  function racketModel(L) {
    const byId = RACKET_MODELS.find((m) => m.id === L.racketModel);
    if (byId) return byId;
    return RACKET_MODELS.find((m) => m.frame.toLowerCase() === String(L.racket).toLowerCase()) || RACKET_MODELS[0];
  }

  const pickWith = (rng, arr) => arr[Math.floor(rng() * arr.length)];

  // Readable text colour on a shirt: the brand colour if it stands out, else black or white.
  function lum(hex) {
    const h = String(hex).replace('#', '');
    const v = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
    return h.length === 6 ? 0.2126 * v(0) + 0.7152 * v(2) + 0.0722 * v(4) : 0.5;
  }
  function textOn(bg, pref) {
    if (pref && Math.abs(lum(pref) - lum(bg)) > 0.35) return pref;
    return lum(bg) > 0.55 ? '#111827' : '#f8fafc';
  }

  function defaultLook() {
    return {
      skin: SKINS[1], hair: 'short', hairColor: HAIR_COLORS[1], eyes: EYES[0], facial: 'none',
      headwear: 'headband', headColor: '#f8fafc', wrist: 'both', wristColor: '#f8fafc', glasses: false,
      shirt: '#3b82f6', shorts: '#1e3a8a', racket: RACKET_MODELS[0].frame, racketModel: RACKET_MODELS[0].id,
    };
  }

  function randomLook(rng = Math.random) {
    const hair = pickWith(rng, HAIR_STYLES)[0];
    return {
      skin: pickWith(rng, SKINS),
      hair,
      hairColor: pickWith(rng, HAIR_COLORS),
      eyes: pickWith(rng, EYES),
      facial: rng() < 0.6 ? 'none' : pickWith(rng, FACIAL)[0],
      headwear: rng() < 0.35 ? 'none' : pickWith(rng, HEADWEAR)[0],
      headColor: pickWith(rng, ACCENTS),
      wrist: pickWith(rng, WRIST)[0],
      wristColor: pickWith(rng, ACCENTS),
      glasses: rng() < 0.12,
      shirt: pickWith(rng, SHIRTS),
      shorts: pickWith(rng, SHORTS),
      ...(() => { const m = pickWith(rng, RACKET_MODELS); return { racket: m.frame, racketModel: m.id }; })(),
    };
  }

  // Small seeded random generator so a given player id always looks the same.
  function seeded(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const ch = (v) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
    const r = ch(n >> 16), g = ch((n >> 8) & 255), b = ch(n & 255);
    return `rgb(${r},${g},${b})`;
  }

  function ellipse(c, x, y, rx, ry, a0 = 0, a1 = Math.PI * 2) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, a0, a1);
    c.closePath();
    c.fill();
  }

  // ---------- Big front-facing portrait ----------
  // (cx, cy) is the centre of the face; size is the height of the head + shoulders area.
  function drawPortrait(c, L, cx, cy, size) {
    const r = size * 0.24, rx = r * 0.82;
    c.save();
    c.lineCap = 'round';

    // shoulders + shirt
    c.fillStyle = L.shirt;
    ellipse(c, cx, cy + size * 0.62, size * 0.43, size * 0.3);
    c.fillStyle = shade(L.shirt, -0.25);
    c.beginPath();
    c.moveTo(cx - r * 0.45, cy + r * 1.25);
    c.lineTo(cx, cy + r * 1.75);
    c.lineTo(cx + r * 0.45, cy + r * 1.25);
    c.closePath();
    c.fill();

    // clothing sponsor on the chest
    const ap = L.sponsor && L.sponsor.apparel;
    if (ap) {
      c.font = `800 ${Math.max(7, size * 0.055)}px system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = textOn(L.shirt, ap.col);
      c.fillText(ap.name.toUpperCase(), cx - size * 0.2, cy + size * 0.5);
    }

    // long hair falls behind the head
    if (L.hair === 'long') {
      c.fillStyle = L.hairColor;
      c.beginPath();
      c.ellipse(cx, cy + r * 0.2, rx * 1.18, r * 1.2, 0, 0, Math.PI * 2);
      c.fill();
    }

    // neck, ears, face
    c.fillStyle = shade(L.skin, -0.08);
    c.fillRect(cx - r * 0.3, cy + r * 0.6, r * 0.6, r * 0.75);
    c.fillStyle = L.skin;
    ellipse(c, cx - rx, cy + r * 0.05, r * 0.17, r * 0.24);
    ellipse(c, cx + rx, cy + r * 0.05, r * 0.17, r * 0.24);
    ellipse(c, cx, cy, rx, r);

    // facial hair under the features
    if (L.facial === 'stubble') {
      c.save();
      c.globalAlpha = 0.28;
      c.fillStyle = L.hairColor;
      ellipse(c, cx, cy + r * 0.45, rx * 0.92, r * 0.55, 0, Math.PI);
      c.restore();
    } else if (L.facial === 'beard') {
      c.fillStyle = L.hairColor;
      c.beginPath();
      c.moveTo(cx - rx * 0.98, cy + r * 0.05);
      c.quadraticCurveTo(cx - rx * 0.9, cy + r * 1.15, cx, cy + r * 1.12);
      c.quadraticCurveTo(cx + rx * 0.9, cy + r * 1.15, cx + rx * 0.98, cy + r * 0.05);
      c.lineTo(cx + rx * 0.7, cy + r * 0.25);
      c.quadraticCurveTo(cx, cy + r * 0.2, cx - rx * 0.7, cy + r * 0.25);
      c.closePath();
      c.fill();
    }

    // hair on top
    drawHairFront(c, L, cx, cy, rx, r, true);

    // eyebrows
    const browCol = L.hair === 'bald' ? shade(L.skin, -0.5) : L.hairColor;
    c.strokeStyle = browCol;
    c.lineWidth = Math.max(1.5, r * 0.07);
    c.beginPath();
    c.moveTo(cx - rx * 0.55, cy - r * 0.22); c.lineTo(cx - rx * 0.18, cy - r * 0.26);
    c.moveTo(cx + rx * 0.18, cy - r * 0.26); c.lineTo(cx + rx * 0.55, cy - r * 0.22);
    c.stroke();

    // eyes or sunglasses
    if (L.glasses) {
      c.fillStyle = '#111827';
      c.beginPath();
      c.roundRect(cx - rx * 0.72, cy - r * 0.15, rx * 0.62, r * 0.26, r * 0.08);
      c.roundRect(cx + rx * 0.1, cy - r * 0.15, rx * 0.62, r * 0.26, r * 0.08);
      c.fill();
      c.strokeStyle = '#111827';
      c.lineWidth = Math.max(1, r * 0.05);
      c.beginPath(); c.moveTo(cx - rx * 0.12, cy - r * 0.07); c.lineTo(cx + rx * 0.12, cy - r * 0.07); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.25)';
      c.fillRect(cx - rx * 0.62, cy - r * 0.11, rx * 0.15, r * 0.06);
      c.fillRect(cx + rx * 0.2, cy - r * 0.11, rx * 0.15, r * 0.06);
    } else {
      [-1, 1].forEach((sgn) => drawEye(c, L, cx + sgn * rx * 0.4, cy - r * 0.03, r, sgn, 'neutral'));
    }

    // nose + mouth
    // cheeks, nose bridge shadow, tip and nostrils
    c.fillStyle = 'rgba(214,90,80,.13)';
    ellipse(c, cx - r * 0.42, cy + r * 0.26, r * 0.17, r * 0.1);
    ellipse(c, cx + r * 0.42, cy + r * 0.26, r * 0.17, r * 0.1);
    c.strokeStyle = shade(L.skin, -0.28);
    c.lineWidth = Math.max(1, r * 0.035);
    c.beginPath();
    c.moveTo(cx - r * 0.08, cy - r * 0.04);
    c.quadraticCurveTo(cx - r * 0.1, cy + r * 0.12, cx - r * 0.12, cy + r * 0.24);
    c.stroke();
    c.fillStyle = shade(L.skin, 0.08);
    ellipse(c, cx, cy + r * 0.25, r * 0.1, r * 0.07);
    c.fillStyle = shade(L.skin, -0.42);
    ellipse(c, cx - r * 0.065, cy + r * 0.305, r * 0.04, r * 0.022);
    ellipse(c, cx + r * 0.065, cy + r * 0.305, r * 0.04, r * 0.022);
    if (L.facial === 'moustache' || L.facial === 'beard') {
      c.fillStyle = L.hairColor;
      c.beginPath();
      c.ellipse(cx, cy + r * 0.45, rx * 0.34, r * 0.08, 0, 0, Math.PI * 2);
      c.fill();
    }
    drawMouth(c, L, cx, cy - r * 0.1, r, 'smile');

    drawHeadwearFront(c, L, cx, cy, rx, r);
    c.restore();
  }

  function drawHairFront(c, L, cx, cy, rx, r, detailed) {
    if (L.hair === 'bald') return;
    c.save();
    c.fillStyle = L.hairColor;
    if (L.hair === 'buzz') c.globalAlpha = 0.6;
    const top = cy - r * 0.28;
    c.beginPath();
    c.ellipse(cx, top, rx * 1.05, r * (L.hair === 'buzz' ? 0.72 : 0.8), 0, Math.PI, Math.PI * 2);
    c.closePath();
    c.fill();
    if (L.hair !== 'buzz') {
      // fringe + sides
      c.beginPath();
      c.moveTo(cx - rx * 1.02, top);
      c.quadraticCurveTo(cx - rx * 0.4, top + r * 0.22, cx + rx * 0.15, top + r * 0.05);
      c.quadraticCurveTo(cx + rx * 0.6, top + r * 0.18, cx + rx * 1.02, top);
      c.closePath();
      c.fill();
      c.fillRect(cx - rx * 1.03, top - r * 0.05, rx * 0.16, r * 0.35);
      c.fillRect(cx + rx * 0.87, top - r * 0.05, rx * 0.16, r * 0.35);
    }
    if (L.hair === 'curly') {
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI + (i / 8) * Math.PI;
        ellipse(c, cx + Math.cos(a) * rx * 1.0, top + Math.sin(a) * r * 0.78, r * 0.2, r * 0.2);
      }
    }
    if (L.hair === 'bun') ellipse(c, cx, top - r * 0.85, r * 0.3, r * 0.26);
    if (L.hair === 'long' && detailed) {
      c.fillRect(cx - rx * 1.12, top, rx * 0.22, r * 1.25);
      c.fillRect(cx + rx * 0.9, top, rx * 0.22, r * 1.25);
    }
    c.restore();
  }

  function drawHeadwearFront(c, L, cx, cy, rx, r) {
    const col = L.headColor;
    if (L.headwear === 'headband') {
      c.fillStyle = col;
      c.beginPath();
      c.roundRect(cx - rx * 1.02, cy - r * 0.5, rx * 2.04, r * 0.18, r * 0.06);
      c.fill();
    } else if (L.headwear === 'cap' || L.headwear === 'bandana') {
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(cx, cy - r * 0.36, rx * 1.08, r * 0.78, 0, Math.PI, Math.PI * 2);
      c.closePath();
      c.fill();
      if (L.headwear === 'cap') {
        c.fillStyle = shade(col, -0.25);
        ellipse(c, cx, cy - r * 0.36, rx * 1.2, r * 0.13);
        c.fillStyle = shade(col, -0.35);
        ellipse(c, cx, cy - r * 1.12, r * 0.07, r * 0.05);
      } else {
        c.fillStyle = shade(col, -0.2);
        c.fillRect(cx - rx * 1.06, cy - r * 0.42, rx * 2.12, r * 0.09);
      }
    } else if (L.headwear === 'visor') {
      c.fillStyle = col;
      c.beginPath();
      c.roundRect(cx - rx * 1.04, cy - r * 0.58, rx * 2.08, r * 0.2, r * 0.06);
      c.fill();
      c.fillStyle = shade(col, -0.25);
      ellipse(c, cx, cy - r * 0.4, rx * 1.15, r * 0.12);
    }
  }

  // ---------- Small heads for the match view ----------
  // Head outline: rounded skull narrowing to a jaw and chin.
  function headPath(c, x, y, rx, r) {
    c.beginPath();
    c.moveTo(x - rx, y - r * 0.1);
    c.bezierCurveTo(x - rx, y - r * 1.32, x + rx, y - r * 1.32, x + rx, y - r * 0.1);
    c.bezierCurveTo(x + rx, y + r * 0.55, x + r * 0.38, y + r * 1.0, x, y + r * 1.0);
    c.bezierCurveTo(x - r * 0.38, y + r * 1.0, x - rx, y + r * 0.55, x - rx, y - r * 0.1);
    c.closePath();
  }

  function skinFill(c, L, x, y, r) {
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r * 1.25);
    g.addColorStop(0, shade(L.skin, 0.1));
    g.addColorStop(0.6, L.skin);
    g.addColorStop(1, shade(L.skin, -0.18));
    return g;
  }

  function ears(c, L, x, y, rx, r) {
    c.fillStyle = shade(L.skin, -0.06);
    ellipse(c, x - rx * 0.98, y + r * 0.08, r * 0.15, r * 0.24);
    ellipse(c, x + rx * 0.98, y + r * 0.08, r * 0.15, r * 0.24);
    if (r > 6) {
      c.fillStyle = shade(L.skin, -0.25);
      ellipse(c, x - rx * 0.98, y + r * 0.08, r * 0.06, r * 0.12);
      ellipse(c, x + rx * 0.98, y + r * 0.08, r * 0.06, r * 0.12);
    }
  }

  // Back of the head (your player, seen from behind).
  function drawHeadBack(c, L, x, y, r) {
    const rx = r * 0.86;
    c.save();
    ears(c, L, x, y, rx, r);
    c.fillStyle = skinFill(c, L, x, y, r);
    headPath(c, x, y, rx, r);
    c.fill();
    if (L.hair !== 'bald') {
      c.fillStyle = L.hairColor;
      if (L.hair === 'buzz') c.globalAlpha = 0.65;
      // hair covers the back of the skull down to the nape
      c.beginPath();
      c.moveTo(x - rx * 1.03, y + r * 0.05);
      c.bezierCurveTo(x - rx * 1.05, y - r * 1.38, x + rx * 1.05, y - r * 1.38, x + rx * 1.03, y + r * 0.05);
      c.quadraticCurveTo(x + rx * 0.8, y + r * 0.6, x + rx * 0.45, y + r * 0.72);
      c.quadraticCurveTo(x, y + r * 0.62, x - rx * 0.45, y + r * 0.72);
      c.quadraticCurveTo(x - rx * 0.8, y + r * 0.6, x - rx * 1.03, y + r * 0.05);
      c.closePath();
      c.fill();
      c.globalAlpha = 1;
      // a little shine so it reads as hair, not a helmet
      if (r > 6 && L.hair !== 'buzz') {
        c.strokeStyle = shade(L.hairColor, 0.25);
        c.lineWidth = Math.max(0.5, r * 0.06);
        c.beginPath();
        c.moveTo(x - rx * 0.5, y - r * 0.6); c.quadraticCurveTo(x - rx * 0.1, y - r * 0.85, x + rx * 0.35, y - r * 0.7);
        c.moveTo(x - rx * 0.3, y - r * 0.2); c.quadraticCurveTo(x, y - r * 0.32, x + rx * 0.3, y - r * 0.15);
        c.stroke();
      }
      if (L.hair === 'curly') {
        for (let i = 0; i < 9; i++) {
          const a = Math.PI * 0.95 + (i / 8) * Math.PI * 1.1;
          ellipse(c, x + Math.cos(a) * rx * 1.0, y - r * 0.1 + Math.sin(a) * r * 0.95, r * 0.24, r * 0.24);
        }
      }
      if (L.hair === 'bun') ellipse(c, x, y - r * 0.95, r * 0.36, r * 0.32);
      if (L.hair === 'long') {
        c.strokeStyle = L.hairColor;
        c.lineCap = 'round';
        c.lineWidth = r * 0.4;
        c.beginPath(); c.moveTo(x, y + r * 0.4); c.quadraticCurveTo(x + r * 0.25, y + r * 1.1, x + r * 0.05, y + r * 1.7); c.stroke();
        c.fillStyle = L.headColor;
        c.fillRect(x - r * 0.16, y + r * 0.45, r * 0.32, r * 0.14);
      }
    }
    const col = L.headColor;
    if (L.headwear === 'headband') {
      c.fillStyle = col;
      c.fillRect(x - rx * 1.04, y - r * 0.45, rx * 2.08, r * 0.28);
      c.beginPath(); c.moveTo(x - r * 0.05, y - r * 0.25); c.lineTo(x - r * 0.2, y + r * 0.15); c.lineTo(x - r * 0.06, y + r * 0.12); c.lineTo(x + r * 0.05, y - r * 0.25); c.closePath(); c.fill();
    } else if (L.headwear === 'cap' || L.headwear === 'bandana') {
      c.fillStyle = col;
      ellipse(c, x, y - r * 0.12, rx * 1.1, r * 0.98, Math.PI, Math.PI * 2);
      if (L.headwear === 'cap') {
        c.fillStyle = shade(col, -0.3);
        c.fillRect(x - r * 0.32, y - r * 0.2, r * 0.64, r * 0.12);
      } else {
        c.beginPath(); c.moveTo(x, y - r * 0.1); c.lineTo(x - r * 0.25, y + r * 0.7); c.lineTo(x + r * 0.2, y + r * 0.6); c.closePath(); c.fill();
      }
    } else if (L.headwear === 'visor') {
      c.fillStyle = col;
      c.fillRect(x - rx * 1.06, y - r * 0.5, rx * 2.12, r * 0.28);
    }
    c.restore();
  }

  // Front of the head at small size (the opponent, facing the camera).
  // One eye: almond-shaped white, iris, pupil, catch-light, lid and lashes.
  function drawEye(c, L, ex, ey, r, d, expr) {
    const w = r * 0.19, h = r * (expr === 'shout' ? 0.06 : expr === 'smile' ? 0.075 : 0.095);
    const dark = shade(L.skin, -0.45);
    // soft shadow in the eye socket
    c.fillStyle = shade(L.skin, -0.12);
    ellipse(c, ex, ey - r * 0.02, w * 1.25, h * 1.9);
    const almond = () => {
      c.beginPath();
      c.moveTo(ex - w, ey);
      c.quadraticCurveTo(ex - w * 0.1, ey - h * 2.1, ex + w, ey - h * 0.15);
      c.quadraticCurveTo(ex + w * 0.1, ey + h * 1.5, ex - w, ey);
      c.closePath();
    };
    c.save();
    almond();
    c.fillStyle = '#f7f3ee';
    c.fill();
    c.clip();
    const ix = ex + d * r * 0.01;
    c.fillStyle = L.eyes;
    ellipse(c, ix, ey - h * 0.2, r * 0.085, r * 0.085);
    c.fillStyle = shade(L.eyes, -0.45);
    ellipse(c, ix, ey - h * 0.2, r * 0.042, r * 0.042);
    c.fillStyle = 'rgba(255,255,255,.9)';
    ellipse(c, ix - r * 0.03, ey - h * 0.2 - r * 0.03, r * 0.022, r * 0.022);
    c.restore();
    // upper lid and lashes
    c.strokeStyle = '#1c1512';
    c.lineWidth = Math.max(0.6, r * 0.045);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(ex - w * 1.05, ey + h * 0.05);
    c.quadraticCurveTo(ex - w * 0.1, ey - h * 2.15, ex + w * 1.05, ey - h * 0.2);
    c.stroke();
    // crease above the lid and a faint lower lid
    c.strokeStyle = dark;
    c.globalAlpha = 0.45;
    c.lineWidth = Math.max(0.4, r * 0.022);
    c.beginPath();
    c.moveTo(ex - w * 0.8, ey - h * 1.7);
    c.quadraticCurveTo(ex, ey - h * 3.0, ex + w * 0.85, ey - h * 1.4);
    c.moveTo(ex - w * 0.7, ey + h * 1.1);
    c.quadraticCurveTo(ex, ey + h * 1.7, ex + w * 0.8, ey + h * 0.7);
    c.stroke();
    c.globalAlpha = 1;
  }

  // Mouth by expression: neutral, smile, shout (open, roaring), sad.
  function drawMouth(c, L, x, y, r, expr) {
    const my = y + r * 0.6;
    const lip = shade(L.skin, -0.32);
    const lipLo = shade(L.skin, -0.18);
    c.lineCap = 'round';
    if (expr === 'shout') {
      // wide open: dark inside, top teeth, tongue
      c.save();
      c.beginPath();
      c.moveTo(x - r * 0.24, my - r * 0.05);
      c.quadraticCurveTo(x, my - r * 0.16, x + r * 0.24, my - r * 0.05);
      c.quadraticCurveTo(x + r * 0.2, my + r * 0.3, x, my + r * 0.32);
      c.quadraticCurveTo(x - r * 0.2, my + r * 0.3, x - r * 0.24, my - r * 0.05);
      c.closePath();
      c.fillStyle = '#3a1414';
      c.fill();
      c.clip();
      c.fillStyle = '#f5f1ea';
      c.fillRect(x - r * 0.22, my - r * 0.14, r * 0.44, r * 0.09);
      c.fillStyle = '#c2525a';
      ellipse(c, x, my + r * 0.3, r * 0.15, r * 0.1);
      c.restore();
      c.strokeStyle = lip;
      c.lineWidth = Math.max(0.6, r * 0.045);
      c.beginPath();
      c.moveTo(x - r * 0.24, my - r * 0.05);
      c.quadraticCurveTo(x, my - r * 0.16, x + r * 0.24, my - r * 0.05);
      c.quadraticCurveTo(x + r * 0.2, my + r * 0.3, x, my + r * 0.32);
      c.quadraticCurveTo(x - r * 0.2, my + r * 0.3, x - r * 0.24, my - r * 0.05);
      c.stroke();
      return;
    }
    if (expr === 'smile') {
      // broad grin showing the top teeth
      c.beginPath();
      c.moveTo(x - r * 0.27, my - r * 0.04);
      c.quadraticCurveTo(x, my + r * 0.02, x + r * 0.27, my - r * 0.04);
      c.quadraticCurveTo(x, my + r * 0.24, x - r * 0.27, my - r * 0.04);
      c.closePath();
      c.fillStyle = '#4a1d1d';
      c.fill();
      c.save(); c.clip();
      c.fillStyle = '#f7f3ec';
      c.fillRect(x - r * 0.26, my - r * 0.04, r * 0.52, r * 0.08);
      c.restore();
      c.strokeStyle = lip;
      c.lineWidth = Math.max(0.6, r * 0.04);
      c.stroke();
      // smile lines at the cheeks
      c.strokeStyle = shade(L.skin, -0.2);
      c.lineWidth = Math.max(0.4, r * 0.025);
      c.beginPath();
      c.moveTo(x - r * 0.36, my - r * 0.18); c.quadraticCurveTo(x - r * 0.4, my, x - r * 0.32, my + r * 0.08);
      c.moveTo(x + r * 0.36, my - r * 0.18); c.quadraticCurveTo(x + r * 0.4, my, x + r * 0.32, my + r * 0.08);
      c.stroke();
      return;
    }
    const bend = expr === 'sad' ? -0.06 : 0.025;
    // upper lip, lower lip, and the line between them
    c.fillStyle = lip;
    c.beginPath();
    c.moveTo(x - r * 0.2, my + bend * r * -1);
    c.quadraticCurveTo(x - r * 0.08, my - r * 0.07, x, my - r * 0.04);
    c.quadraticCurveTo(x + r * 0.08, my - r * 0.07, x + r * 0.2, my + bend * r * -1);
    c.quadraticCurveTo(x, my + r * 0.02, x - r * 0.2, my + bend * r * -1);
    c.fill();
    c.fillStyle = lipLo;
    c.beginPath();
    c.moveTo(x - r * 0.18, my + bend * r * -1);
    c.quadraticCurveTo(x, my + r * 0.13, x + r * 0.18, my + bend * r * -1);
    c.quadraticCurveTo(x, my + r * 0.03, x - r * 0.18, my + bend * r * -1);
    c.fill();
    c.strokeStyle = shade(L.skin, -0.5);
    c.lineWidth = Math.max(0.5, r * 0.03);
    c.beginPath();
    c.moveTo(x - r * 0.2, my - bend * r);
    c.quadraticCurveTo(x, my + bend * r * 2, x + r * 0.2, my - bend * r);
    c.stroke();
  }

  // Head seen from the front, at match size. expr: 'neutral' | 'smile' | 'shout' | 'sad'.
  function drawHeadFrontSmall(c, L, x, y, r, expr = 'neutral') {
    const rx = r * 0.86;
    c.save();
    if (L.hair === 'long') {
      c.fillStyle = L.hairColor;
      ellipse(c, x, y + r * 0.1, rx * 1.15, r * 1.08);
    }
    ears(c, L, x, y, rx, r);
    c.fillStyle = skinFill(c, L, x, y, r);
    headPath(c, x, y, rx, r);
    c.fill();

    const dark = shade(L.skin, -0.35);
    const browCol = L.hair === 'bald' ? shade(L.skin, -0.5) : L.hairColor === '#ece8df' ? '#8d8f94' : L.hairColor;
    if (r > 7) {
      const detailed = r > 11;
      // shading: under the cheekbones, along the jaw, warm cheeks
      c.save();
      headPath(c, x, y, rx, r);
      c.clip();
      const jaw = c.createLinearGradient(0, y + r * 0.35, 0, y + r * 1.0);
      jaw.addColorStop(0, 'rgba(0,0,0,0)');
      jaw.addColorStop(1, 'rgba(60,30,20,.18)');
      c.fillStyle = jaw;
      c.fillRect(x - rx, y + r * 0.35, rx * 2, r * 0.7);
      c.fillStyle = 'rgba(214,90,80,.14)';
      ellipse(c, x - r * 0.42, y + r * 0.28, r * 0.17, r * 0.11);
      ellipse(c, x + r * 0.42, y + r * 0.28, r * 0.17, r * 0.11);
      // facial hair under the features
      if (L.facial === 'stubble' || L.facial === 'beard') {
        c.fillStyle = L.hairColor;
        c.globalAlpha = L.facial === 'beard' ? 0.92 : 0.28;
        c.beginPath();
        c.moveTo(x - rx * 1.05, y + r * 0.1);
        c.quadraticCurveTo(x - rx * 0.6, y + r * 0.4, x - r * 0.3, y + r * 0.42);
        c.quadraticCurveTo(x, y + r * 0.38, x + r * 0.3, y + r * 0.42);
        c.quadraticCurveTo(x + rx * 0.6, y + r * 0.4, x + rx * 1.05, y + r * 0.1);
        c.lineTo(x + rx, y + r * 1.2); c.lineTo(x - rx, y + r * 1.2);
        c.closePath(); c.fill();
        c.globalAlpha = 1;
      }
      c.restore();
      // eyebrows: tapered, lifted when shouting, knitted when sad
      const lift = expr === 'shout' ? -0.05 : expr === 'sad' ? 0.02 : 0;
      c.fillStyle = browCol;
      [-1, 1].forEach((d) => {
        const inner = expr === 'sad' ? -0.06 : expr === 'shout' ? 0.04 : 0;
        c.beginPath();
        c.moveTo(x + d * r * 0.13, y - r * (0.22 + inner) + lift * r);
        c.quadraticCurveTo(x + d * r * 0.36, y - r * 0.36 + lift * r, x + d * r * 0.58, y - r * 0.22 + lift * r);
        c.quadraticCurveTo(x + d * r * 0.36, y - r * 0.29 + lift * r, x + d * r * 0.13, y - r * (0.16 + inner) + lift * r);
        c.closePath();
        c.fill();
      });
      // eyes
      if (!L.glasses) [-1, 1].forEach((d) => drawEye(c, L, x + d * r * 0.34, y - r * 0.03, r, d, expr));
      // nose: bridge shadow, tip, nostrils
      c.strokeStyle = dark;
      c.globalAlpha = 0.55;
      c.lineWidth = Math.max(0.5, r * 0.035);
      c.beginPath();
      c.moveTo(x - r * 0.08, y - r * 0.06);
      c.quadraticCurveTo(x - r * 0.1, y + r * 0.15, x - r * 0.12, y + r * 0.27);
      c.stroke();
      c.globalAlpha = 1;
      c.fillStyle = shade(L.skin, 0.08);
      ellipse(c, x, y + r * 0.28, r * 0.1, r * 0.07);
      c.fillStyle = shade(L.skin, -0.42);
      ellipse(c, x - r * 0.065, y + r * 0.335, r * 0.04, r * 0.022);
      ellipse(c, x + r * 0.065, y + r * 0.335, r * 0.04, r * 0.022);
      c.strokeStyle = shade(L.skin, -0.3);
      c.lineWidth = Math.max(0.5, r * 0.03);
      c.beginPath();
      c.moveTo(x - r * 0.14, y + r * 0.3); c.quadraticCurveTo(x - r * 0.16, y + r * 0.37, x - r * 0.09, y + r * 0.37);
      c.moveTo(x + r * 0.14, y + r * 0.3); c.quadraticCurveTo(x + r * 0.16, y + r * 0.37, x + r * 0.09, y + r * 0.37);
      c.stroke();
      // philtrum, mouth, chin
      if (detailed) {
        c.globalAlpha = 0.35;
        c.beginPath();
        c.moveTo(x - r * 0.035, y + r * 0.42); c.lineTo(x - r * 0.03, y + r * 0.52);
        c.moveTo(x + r * 0.035, y + r * 0.42); c.lineTo(x + r * 0.03, y + r * 0.52);
        c.stroke();
        c.globalAlpha = 1;
      }
      if (L.facial === 'moustache' || L.facial === 'beard') {
        c.fillStyle = L.hairColor;
        c.beginPath();
        c.moveTo(x - r * 0.27, y + r * 0.58);
        c.quadraticCurveTo(x - r * 0.15, y + r * 0.42, x, y + r * 0.47);
        c.quadraticCurveTo(x + r * 0.15, y + r * 0.42, x + r * 0.27, y + r * 0.58);
        c.quadraticCurveTo(x, y + r * 0.53, x - r * 0.27, y + r * 0.58);
        c.fill();
      }
      drawMouth(c, L, x, y, r, expr);
      if (expr !== 'shout') {
        c.strokeStyle = shade(L.skin, -0.25);
        c.globalAlpha = 0.5;
        c.lineWidth = Math.max(0.4, r * 0.025);
        c.beginPath();
        c.moveTo(x - r * 0.1, y + r * 0.83); c.quadraticCurveTo(x, y + r * 0.87, x + r * 0.1, y + r * 0.83);
        c.stroke();
        c.globalAlpha = 1;
      }
    } else if (r > 3.5) {
      // small: just enough to read a face
      if (L.facial === 'beard') {
        c.save(); headPath(c, x, y, rx, r); c.clip();
        c.fillStyle = L.hairColor;
        c.fillRect(x - rx, y + r * 0.35, rx * 2, r);
        c.restore();
      }
      c.strokeStyle = browCol;
      c.lineCap = 'round';
      c.lineWidth = Math.max(0.6, r * 0.09);
      c.beginPath();
      c.moveTo(x - r * 0.52, y - r * 0.22); c.lineTo(x - r * 0.16, y - r * 0.26);
      c.moveTo(x + r * 0.52, y - r * 0.22); c.lineTo(x + r * 0.16, y - r * 0.26);
      c.stroke();
      if (!L.glasses) {
        c.fillStyle = '#1f1a17';
        ellipse(c, x - r * 0.34, y - r * 0.04, r * 0.09, r * 0.07);
        ellipse(c, x + r * 0.34, y - r * 0.04, r * 0.09, r * 0.07);
      }
      c.strokeStyle = dark;
      c.lineWidth = Math.max(0.5, r * 0.06);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + r * 0.04, y + r * 0.3); c.stroke();
      c.strokeStyle = shade(L.skin, -0.45);
      c.lineWidth = Math.max(0.6, r * 0.08);
      c.beginPath();
      if (expr === 'shout') { c.fillStyle = '#3a1414'; ellipse(c, x, y + r * 0.62, r * 0.18, r * 0.16); }
      else if (expr === 'sad') { c.moveTo(x - r * 0.18, y + r * 0.66); c.quadraticCurveTo(x, y + r * 0.56, x + r * 0.18, y + r * 0.66); }
      else { c.moveTo(x - r * 0.2, y + r * 0.58); c.quadraticCurveTo(x, y + r * (expr === 'smile' ? 0.74 : 0.66), x + r * 0.2, y + r * 0.58); }
      c.stroke();
    }
    if (L.glasses && r > 3.5) {
      c.strokeStyle = '#111827';
      c.lineWidth = Math.max(0.7, r * 0.06);
      c.fillStyle = 'rgba(17,24,39,.85)';
      c.beginPath();
      c.roundRect(x - r * 0.6, y - r * 0.16, r * 0.48, r * 0.27, r * 0.08);
      c.roundRect(x + r * 0.12, y - r * 0.16, r * 0.48, r * 0.27, r * 0.08);
      c.fill();
      c.beginPath();
      c.moveTo(x - r * 0.12, y - r * 0.05); c.lineTo(x + r * 0.12, y - r * 0.05);
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,.3)';
      c.fillRect(x - r * 0.52, y - r * 0.12, r * 0.12, r * 0.05);
      c.fillRect(x + r * 0.2, y - r * 0.12, r * 0.12, r * 0.05);
    }
    drawHairFront(c, L, x, y + r * 0.1, rx * 1.02, r, false);
    drawHeadwearFront(c, L, x, y + r * 0.1, rx * 1.02, r);
    c.restore();
  }

  return {
    SKINS, HAIR_COLORS, EYES, HAIR_STYLES, FACIAL, HEADWEAR, WRIST, SHIRTS, SHORTS, ACCENTS, RACKETS,
    RACKET_MODELS, racketModel, textOn,
    defaultLook, randomLook, seeded, shade,
    drawPortrait, drawHeadBack, drawHeadFrontSmall,
  };
})();
