// «Потрогай»: антистресс-игрушки, которые можно мять, жать и щёлкать.
(() => {
  const W = 640, H = 480, CX = 320, BOTTOM = 400;
  const canvas = document.getElementById('touch-canvas');
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  canvas.width = W * dpr;
  canvas.height = H * dpr;

  // ---------- Звуки (делаются прямо в браузере) ----------
  let actx = null;
  let muted = localStorage.getItem('squish-muted') === '1';

  function audio() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }

  function noise(dur, type, freq, gain, q = 1, freqEnd) {
    if (muted) return;
    const a = audio(), t = a.currentTime;
    const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource();
    src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = a.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t);
    src.stop(t + dur);
  }

  function tone(f1, f2, dur, gain, type = 'sine') {
    if (muted) return;
    const a = audio(), t = a.currentTime;
    const o = a.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = a.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + dur);
  }

  const SOUND = {
    click:  () => { noise(0.025, 'highpass', 3000, 0.6); tone(2200, 1200, 0.02, 0.08, 'square'); },
    clack:  () => noise(0.035, 'bandpass', 1800, 0.45, 2),
    puff:   () => noise(0.2, 'lowpass', 600, 0.45, 1, 150),
    squish: () => noise(0.35, 'lowpass', 900, 0.55, 6, 160),
    smash:  () => { noise(0.3, 'lowpass', 800, 0.6, 8, 110); tone(170, 60, 0.2, 0.25); },
    pop:    () => tone(720, 180, 0.09, 0.3),
    slosh:  () => noise(0.45, 'bandpass', 520, 0.35, 4, 260),
  };

  // ---------- Помощники ----------
  const sp = (x) => ({ x, v: 0 });
  function spring(o, target, k, damp) { o.v += (target - o.x) * k; o.v *= damp; o.x += o.v; }

  function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) {
    const A = hexToRgb(a), B = hexToRgb(b);
    return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
  }
  function rgba(h, al) { const [r, g, b] = hexToRgb(h); return `rgba(${r},${g},${b},${al})`; }

  function inPath(path, x, y) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const r = ctx.isPointInPath(path, x, y);
    ctx.restore();
    return r;
  }
  function ellipsePath(x, y, rx, ry) { const p = new Path2D(); p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); return p; }
  function rrPath(x, y, w, h, r) { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; }
  function polyPath(pts) {
    const p = new Path2D();
    pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
    return p;
  }

  function vertGrad(y1, y2, col, light = 0.45) {
    const g = ctx.createLinearGradient(0, y1, 0, y2);
    g.addColorStop(0, mix(col.fill, '#ffffff', light));
    g.addColorStop(0.55, col.fill);
    g.addColorStop(1, mix(col.fill, col.dark, 0.35));
    return g;
  }

  function shadow(w, sx = 1) {
    ctx.fillStyle = 'rgba(80,40,60,.12)';
    ctx.beginPath();
    ctx.ellipse(CX, BOTTOM + 8, w * sx, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function softBlob(x, y, rx, ry, color, blur = 10) {
    ctx.save();
    ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Ямки от пальца: появляются, когда жмёшь, и потихоньку разглаживаются.
  function updateDents(list, dt, recover) {
    for (const d of list) d.depth = d.held ? Math.min(1, d.depth + dt * 5) : d.depth - dt / recover;
    for (let i = list.length - 1; i >= 0; i--) if (!list[i].held && list[i].depth <= 0) list.splice(i, 1);
  }

  function drawDents(list, gloss = 0.3, tint = '#b0708f') {
    for (const d of list) {
      const a = Math.max(0, Math.min(1, d.depth));
      if (!a) continue;
      let g = ctx.createRadialGradient(d.x, d.y - d.r * 0.2, d.r * 0.1, d.x, d.y, d.r);
      g.addColorStop(0, rgba(tint, 0.38 * a));
      g.addColorStop(0.7, rgba(tint, 0.14 * a));
      g.addColorStop(1, rgba(tint, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
      const hy = d.y + d.r * 0.45;
      g = ctx.createRadialGradient(d.x, hy, 0, d.x, hy, d.r * 0.55);
      g.addColorStop(0, `rgba(255,255,255,${gloss * a})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(d.x, hy, d.r * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }

  // ---------- Мягкая игрушка: таба, масло, смашер ----------
  function softToy(o) {
    const s = { sx: sp(1), sy: sp(1), pressed: false, dents: [], active: null };
    const toBase = (x, y) => [CX + (x - CX) / s.sx.x, BOTTOM + (y - BOTTOM) / s.sy.x];
    function newDent(x, y) {
      s.active = { x, y, r: o.dentR, depth: 0, held: true };
      s.dents.push(s.active);
      if (s.dents.length > 60) s.dents.shift();
    }
    return {
      down(x, y) {
        const [bx, by] = toBase(x, y);
        if (!inPath(o.path, bx, by)) return;
        s.pressed = true;
        newDent(bx, by);
        o.sound();
      },
      move(x, y) {
        if (!s.pressed) return;
        const [bx, by] = toBase(x, y);
        if (!inPath(o.path, bx, by)) { if (s.active) s.active.held = false; s.active = null; return; }
        if (!s.active || Math.hypot(bx - s.active.x, by - s.active.y) > o.dentR * 0.35) {
          if (s.active) s.active.held = false;
          newDent(bx, by);
        }
      },
      up() {
        if (!s.pressed) return;
        s.pressed = false;
        if (s.active) s.active.held = false;
        s.active = null;
        if (o.soundUp) o.soundUp();
      },
      step() {
        spring(s.sx, s.pressed ? o.squash[0] : 1, o.k, o.damp);
        spring(s.sy, s.pressed ? o.squash[1] : 1, o.k, o.damp);
      },
      update(dt) { updateDents(s.dents, dt, o.recover); },
      draw(col) {
        if (o.under) o.under(col);
        shadow(o.shadowW, s.sx.x);
        ctx.save();
        ctx.translate(CX, BOTTOM); ctx.scale(s.sx.x, s.sy.x); ctx.translate(-CX, -BOTTOM);
        ctx.fillStyle = vertGrad(o.top, BOTTOM, col);
        ctx.fill(o.path);
        ctx.save();
        ctx.clip(o.path);
        if (o.inside) o.inside(col);
        drawDents(s.dents, o.gloss, col.dark);
        ctx.restore();
        ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = col.dark;
        ctx.stroke(o.path);
        ctx.restore();
      },
    };
  }

  // Таба: большой мягкий кубик-моти. Пружинит и быстро поднимается.
  const tabaPath = rrPath(170, 150, 300, 250, 85);
  const taba = softToy({
    path: tabaPath, top: 150, shadowW: 150,
    squash: [1.09, 0.84], k: 0.14, damp: 0.75, recover: 1.6, dentR: 62, gloss: 0.25,
    sound: SOUND.puff,
    inside() {
      softBlob(265, 195, 80, 26, 'rgba(255,255,255,.6)', 12);
      softBlob(320, 405, 190, 45, 'rgba(90,40,70,.13)', 14);
    },
  });

  // Масло: брусочек на тарелочке. Мнётся медленно-медленно и долго поднимается.
  const butterPts = [[150, 250], [190, 205], [520, 205], [520, 355], [490, 400], [150, 400]];
  const butter = softToy({
    path: polyPath(butterPts), top: 205, shadowW: 190,
    squash: [1.03, 0.95], k: 0.045, damp: 0.82, recover: 7, dentR: 46, gloss: 0.55,
    sound: SOUND.squish,
    under() {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ecdde6';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(CX + 15, BOTTOM + 6, 250, 32, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    },
    inside(col) {
      ctx.fillStyle = mix(col.fill, '#ffffff', 0.45);
      ctx.fill(polyPath([[150, 250], [190, 205], [520, 205], [490, 250]]));
      ctx.fillStyle = mix(col.fill, col.dark, 0.4);
      ctx.fill(polyPath([[490, 250], [520, 205], [520, 355], [490, 400]]));
      ctx.strokeStyle = rgba(col.dark.startsWith('#') ? col.dark : '#dcae3c', 0.6);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(150, 250); ctx.lineTo(490, 250); ctx.lineTo(520, 205);
      ctx.moveTo(490, 250); ctx.lineTo(490, 400); ctx.stroke();
      softBlob(300, 226, 110, 10, 'rgba(255,255,255,.7)', 6);
      softBlob(220, 290, 40, 16, 'rgba(255,255,255,.45)', 8);
    },
  });

  // Смашер: мягкий купол. Его можно расплющить в лепёшку, а потом он медленно встаёт.
  const smasherPath = new Path2D('M160 400 C 150 255, 240 168, 320 168 C 400 168, 490 255, 480 400 Q 320 418 160 400 Z');
  const glitter = Array.from({ length: 26 }, (_, i) => [200 + ((i * 97) % 240), 200 + ((i * 61) % 190), 2 + (i % 3)]);
  const smasher = softToy({
    path: smasherPath, top: 168, shadowW: 165,
    squash: [1.42, 0.5], k: 0.028, damp: 0.88, recover: 2.6, dentR: 75, gloss: 0.4,
    sound: SOUND.smash,
    inside() {
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      for (const [x, y, r] of glitter) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
      softBlob(255, 230, 45, 24, 'rgba(255,255,255,.7)', 8);
    },
  });

  // ---------- Таба-лапка: у каждой подушечки свой «пум» ----------
  function pawToy() {
    const toes = [[185, 190, 52], [268, 132, 56], [372, 132, 56], [455, 190, 52]];
    const base = new Path2D();
    base.addPath(ellipsePath(320, 300, 155, 100));
    for (const [x, y, r] of toes) base.addPath(ellipsePath(x, y, r, r));
    const beans = toes.map(([x, y]) => ({ cx: x, cy: y + 4, path: ellipsePath(x, y + 4, 29, 32) }));
    beans.push({ cx: 320, cy: 315, path: new Path2D('M246 330 C 236 268, 292 258, 320 274 C 348 258, 404 268, 394 330 C 388 372, 252 372, 246 330 Z') });
    for (const b of beans) Object.assign(b, { sx: sp(1), sy: sp(1), pressed: false, dents: [] });
    const baseDents = [];
    let pressedBean = null, basePressed = null;

    return {
      down(x, y) {
        for (const b of beans) {
          if (inPath(b.path, x, y)) {
            pressedBean = b; b.pressed = true;
            b.dents.push({ x, y, r: 26, depth: 0, held: true });
            SOUND.pop();
            return;
          }
        }
        if (inPath(base, x, y)) {
          basePressed = { x, y, r: 50, depth: 0, held: true };
          baseDents.push(basePressed);
          SOUND.puff();
        }
      },
      move() {},
      up() {
        if (pressedBean) { pressedBean.pressed = false; pressedBean.dents.forEach((d) => (d.held = false)); pressedBean = null; }
        if (basePressed) { basePressed.held = false; basePressed = null; }
      },
      step() {
        for (const b of beans) {
          spring(b.sx, b.pressed ? 1.16 : 1, 0.2, 0.7);
          spring(b.sy, b.pressed ? 0.8 : 1, 0.2, 0.7);
        }
      },
      update(dt) {
        updateDents(baseDents, dt, 1.5);
        for (const b of beans) updateDents(b.dents, dt, 1);
      },
      draw(col) {
        shadow(170);
        ctx.lineWidth = 8; ctx.strokeStyle = col.dark; ctx.lineJoin = 'round';
        ctx.stroke(base);
        ctx.fillStyle = vertGrad(76, BOTTOM, col, 0.5);
        ctx.fill(base);
        ctx.save(); ctx.clip(base); drawDents(baseDents, 0.25, col.dark); ctx.restore();
        for (const b of beans) {
          ctx.save();
          ctx.translate(b.cx, b.cy); ctx.scale(b.sx.x, b.sy.x); ctx.translate(-b.cx, -b.cy);
          const g = ctx.createLinearGradient(0, b.cy - 40, 0, b.cy + 40);
          g.addColorStop(0, '#ffc4da'); g.addColorStop(1, '#ff8fb5');
          ctx.fillStyle = g;
          ctx.fill(b.path);
          ctx.save(); ctx.clip(b.path);
          softBlob(b.cx - 8, b.cy - 14, 12, 7, 'rgba(255,255,255,.75)', 3);
          drawDents(b.dents, 0.4, '#e66f9a');
          ctx.restore();
          ctx.lineWidth = 3; ctx.strokeStyle = '#e66f9a';
          ctx.stroke(b.path);
          ctx.restore();
        }
      },
    };
  }

  // ---------- Клавиша и водяной кликер ----------
  function keyToy(water) {
    const s = { off: sp(0), pressed: false, letter: 'S', wave: sp(0), phase: 0 };
    const FACE = { x: 232, y: 200, w: 176, h: 150 };
    const parts = water ? Array.from({ length: 36 }, (_, i) => ({
      x: FACE.x + 12 + Math.random() * (FACE.w - 24), y: FACE.y + 100 + Math.random() * 40,
      vx: 0, vy: 0, r: 1.6 + Math.random() * 2.2,
      c: ['#ffd84d', '#ff8fbf', '#ffffff', '#b48cff', '#7fe0c0'][i % 5],
    })) : [];
    const level = () => FACE.y + 82;
    const surface = (x) => level() + Math.sin(x * 0.05 + s.phase) * (1.5 + s.wave.x);

    function press() {
      if (s.pressed) return;
      s.pressed = true;
      SOUND.click();
      if (water) {
        s.wave.v += 5;
        for (const p of parts) { p.vy -= 1.5 + Math.random() * 3; p.vx += (Math.random() - 0.5) * 3; }
        SOUND.slosh();
      }
    }
    function release() {
      if (!s.pressed) return;
      s.pressed = false;
      SOUND.clack();
      if (water) s.wave.v -= 3;
    }

    return {
      down(x, y) { if (inPath(rrPath(205, 190 + s.off.x, 230, 190, 32), x, y)) press(); },
      move() {},
      up: release,
      key(e, isDown) {
        if (isDown) {
          if (e.key.length === 1) s.letter = e.key === ' ' ? '␣' : e.key.toUpperCase();
          press();
        } else release();
      },
      step() {
        spring(s.off, s.pressed ? 16 : 0, 0.45, 0.55);
        if (!water) return;
        spring(s.wave, 0, 0.05, 0.95);
        s.phase += 0.1;
        for (const p of parts) {
          const inWater = p.y > surface(p.x);
          p.vy += inWater ? 0.025 : 0.22;
          p.vx *= inWater ? 0.96 : 0.99;
          p.vy *= inWater ? 0.96 : 0.99;
          p.x += p.vx; p.y += p.vy;
          if (p.x < FACE.x + 8) { p.x = FACE.x + 8; p.vx *= -0.5; }
          if (p.x > FACE.x + FACE.w - 8) { p.x = FACE.x + FACE.w - 8; p.vx *= -0.5; }
          if (p.y > FACE.y + FACE.h - 8) { p.y = FACE.y + FACE.h - 8; p.vy *= -0.3; }
          if (p.y < FACE.y + 8) { p.y = FACE.y + 8; p.vy = Math.abs(p.vy); }
        }
      },
      update() {},
      draw(col) {
        shadow(150);
        ctx.fillStyle = '#8a8496';
        ctx.fill(rrPath(195, 330, 250, 72, 16));
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        ctx.fill(rrPath(300, 330, 40, 50, 6));

        ctx.save();
        ctx.translate(0, s.off.x);
        const cap = rrPath(205, 190, 230, 190, 32);
        const side = ctx.createLinearGradient(0, 190, 0, 380);
        side.addColorStop(0, mix(col.fill, '#ffffff', 0.2));
        side.addColorStop(1, mix(col.fill, col.dark, 0.55));
        ctx.fillStyle = side;
        ctx.fill(cap);
        ctx.lineWidth = 4; ctx.strokeStyle = col.dark;
        ctx.stroke(cap);

        const face = rrPath(FACE.x, FACE.y, FACE.w, FACE.h, 22);
        if (water) {
          ctx.fillStyle = 'rgba(255,255,255,.55)';
          ctx.fill(face);
          ctx.save();
          ctx.clip(face);
          ctx.beginPath();
          ctx.moveTo(FACE.x, FACE.y + FACE.h);
          for (let x = FACE.x; x <= FACE.x + FACE.w; x += 4) ctx.lineTo(x, surface(x));
          ctx.lineTo(FACE.x + FACE.w, FACE.y + FACE.h);
          ctx.closePath();
          ctx.fillStyle = 'rgba(90,190,255,.5)';
          ctx.fill();
          for (const p of parts) {
            ctx.fillStyle = p.c;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
          }
          const dx = CX + Math.sin(s.phase * 0.3) * 40;
          ctx.save();
          ctx.translate(dx, surface(dx) - 2);
          ctx.rotate(Math.sin(s.phase * 0.7) * 0.25);
          ctx.fillStyle = '#ffd84d'; ctx.strokeStyle = '#e0a800'; ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const r = i % 2 ? 6 : 14, a = (Math.PI / 5) * i - Math.PI / 2;
            ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
          }
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
          softBlob(270, 222, 40, 10, 'rgba(255,255,255,.85)', 4);
          ctx.restore();
        } else {
          ctx.fillStyle = vertGrad(FACE.y, FACE.y + FACE.h, col, 0.55);
          ctx.fill(face);
          ctx.save(); ctx.clip(face);
          softBlob(320, FACE.y + FACE.h / 2, 70, 55, 'rgba(90,40,70,.07)', 16);
          ctx.restore();
          ctx.fillStyle = col.dark;
          ctx.font = '800 84px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(s.letter, CX, FACE.y + FACE.h / 2 + 4);
        }
        ctx.lineWidth = 3; ctx.strokeStyle = rgba(col.dark.startsWith('#') ? col.dark : '#888888', 0.5);
        ctx.stroke(face);
        ctx.restore();
      },
    };
  }

  // ---------- Список игрушек ----------
  const TOYS = {
    keycap:  { label: '⌨️ Клавиша',        color: 'lilac',  toy: keyToy(false), hint: 'Жми мышкой или любой клавишей на клавиатуре!' },
    clicker: { label: '💧 Водяной кликер', color: 'water',  toy: keyToy(true),  hint: 'Щёлкай, и водичка с блёстками заплещется!' },
    smasher: { label: '💥 Смашер',         color: 'lilac',  toy: smasher,       hint: 'Жми и держи, чтобы расплющить!' },
    taba:    { label: '🍡 Таба',           color: 'pink',   toy: taba,          hint: 'Мни пальцем, води по нему!' },
    paw:     { label: '🐾 Таба-лапка',     color: 'milk',   toy: pawToy(),      hint: 'Жми на розовые подушечки!' },
    butter:  { label: '🧈 Масло',          color: 'butter', toy: butter,        hint: 'Продави и смотри, как оно медленно поднимается.' },
  };
  const TOY_COLORS = ['pink', 'coral', 'peach', 'butter', 'lemon', 'mint', 'sky', 'water', 'lilac', 'milk', 'grey', 'choco'];

  const saved = JSON.parse(localStorage.getItem('squish-touch') || '{}');
  let currentToy = TOYS[saved.toy] ? saved.toy : 'keycap';
  const colors = saved.colors || {};
  const colorOf = (key) => COLORS[colors[key]] || COLORS[TOYS[key].color];
  const remember = () => localStorage.setItem('squish-touch', JSON.stringify({ toy: currentToy, colors }));

  const $ = (id) => document.getElementById(id);

  function drawToyList() {
    const box = $('toy-list');
    box.innerHTML = '';
    for (const [key, t] of Object.entries(TOYS)) {
      const b = document.createElement('button');
      b.className = 'toy-btn' + (key === currentToy ? ' selected' : '');
      b.textContent = t.label;
      b.onclick = () => { TOYS[currentToy].toy.up(); currentToy = key; remember(); drawToyList(); drawColors(); };
      box.appendChild(b);
    }
    $('toy-hint').textContent = TOYS[currentToy].hint;
  }

  function drawColors() {
    const box = $('toy-colors');
    box.innerHTML = '';
    const chosen = colors[currentToy] || TOYS[currentToy].color;
    for (const key of TOY_COLORS) {
      const b = document.createElement('button');
      b.className = 'option swatch' + (key === chosen ? ' selected' : '');
      b.style.background = COLORS[key].fill;
      b.title = COLORS[key].label;
      b.onclick = () => { colors[currentToy] = key; remember(); drawColors(); };
      box.appendChild(b);
    }
  }

  function drawSound() {
    $('sound').textContent = muted ? '🔇 Звук выключен' : '🔊 Звук включён';
  }
  $('sound').onclick = () => { muted = !muted; localStorage.setItem('squish-muted', muted ? '1' : '0'); drawSound(); };

  // Канвас всегда 4:3 и помещается в окно.
  const wrap = $('canvas-wrap');
  new ResizeObserver(() => {
    const w = Math.min(wrap.clientWidth, (wrap.clientHeight * 4) / 3);
    canvas.style.width = w + 'px';
    canvas.style.height = (w * 3) / 4 + 'px';
  }).observe(wrap);

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    TOYS[currentToy].toy.down(...pos(e));
  });
  canvas.addEventListener('pointermove', (e) => { if (e.buttons) TOYS[currentToy].toy.move(...pos(e)); });
  canvas.addEventListener('pointerup', () => TOYS[currentToy].toy.up());
  canvas.addEventListener('pointercancel', () => TOYS[currentToy].toy.up());

  // Клавиатура: у клавиш любая буква, у остальных пробел жмёт посередине.
  function onKey(e, isDown) {
    if (e.target.tagName === 'INPUT' || e.ctrlKey || e.altKey || e.metaKey) return;
    const toy = TOYS[currentToy].toy;
    if (toy.key) {
      if (e.key.length !== 1 && e.code !== 'Space') return;
      e.preventDefault();
      if (isDown && e.repeat) return;
      toy.key(e, isDown);
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (isDown && !e.repeat) toy.down(CX, 300);
      if (!isDown) toy.up();
    }
  }

  let running = false, last = 0, acc = 0;
  function frame(t) {
    if (!running) return;
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0);
    last = t;
    acc += dt;
    const toy = TOYS[currentToy].toy;
    while (acc >= 1 / 60) { toy.step(); acc -= 1 / 60; }
    toy.update(dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    toy.draw(colorOf(currentToy));
    requestAnimationFrame(frame);
  }

  window.Touch = {
    show() {
      if (running) return;
      running = true; last = 0;
      requestAnimationFrame(frame);
    },
    hide() { running = false; TOYS[currentToy].toy.up(); },
    key: onKey,
  };

  drawToyList();
  drawColors();
  drawSound();
})();
