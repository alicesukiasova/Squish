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

  // ---------- Водяной: мягкий прозрачный сквиш с водичкой. Собери свой! ----------
  // Формы нарисованы в квадрате 200×200, потом растягиваются.
  const CLICKER_SHAPES = {
    square: { label: 'Квадрат',   d: 'M34 10 H166 Q190 10 190 34 V166 Q190 190 166 190 H34 Q10 190 10 166 V34 Q10 10 34 10 Z' },
    circle: { label: 'Кружок',    d: 'M100 8 A92 92 0 1 1 99.9 8 Z' },
    heart:  { label: 'Сердечко',  d: 'M100 188 C 15 128, 2 52, 52 24 C 78 10, 97 28, 100 44 C 103 28, 122 10, 148 24 C 198 52, 185 128, 100 188 Z' },
    star:   { label: 'Звёздочка', d: starPath(100, 108, 98, 54, 5) },
    cat:    { label: 'Котик',     d: 'M28 72 L34 8 L82 44 Q100 39 118 44 L166 8 L172 72 Q196 112 176 152 Q152 192 100 192 Q48 192 24 152 Q4 112 28 72 Z' },
    bear:   { label: 'Мишка',     d: 'M42 62 A30 30 0 1 1 82 30 Q100 26 118 30 A30 30 0 1 1 158 62 Q192 102 176 150 Q156 192 100 192 Q44 192 24 150 Q8 102 42 62 Z' },
    cloud:  { label: 'Облачко',   d: 'M50 172 Q8 172 10 130 Q12 92 50 90 Q56 40 100 38 Q144 40 150 90 Q188 92 190 130 Q192 172 150 172 Z' },
    drop:   { label: 'Капелька',  d: 'M100 6 C 132 60, 182 96, 182 132 C 182 172, 146 194, 100 194 C 54 194, 18 172, 18 132 C 18 96, 68 60, 100 6 Z' },
    fish:   { label: 'Рыбка',     d: 'M14 100 Q 60 28 132 54 L 190 22 L 172 100 L 190 178 L 132 146 Q 60 172 14 100 Z' },
    flower: { label: 'Цветок',    d: (() => {
      let d = '';
      for (let i = 0; i <= 120; i++) {
        const t = (Math.PI * 2 * i) / 120, r = 74 + 22 * Math.cos(6 * t);
        d += (i ? 'L' : 'M') + (100 + r * Math.cos(t)).toFixed(1) + ' ' + (100 + r * Math.sin(t)).toFixed(1) + ' ';
      }
      return d + 'Z'; })() },
  };

  const INSIDES = {
    glitter:  { label: 'Блёстки' },
    stars:    { label: 'Звёздочки' },
    hearts:   { label: 'Сердечки' },
    fish:     { label: 'Рыбки' },
    pearls:   { label: 'Жемчуг' },
    confetti: { label: 'Конфетти' },
    shells:   { label: 'Ракушки' },
    bubbles:  { label: 'Пузырьки' },
    fruit:    { label: 'Клубнички' },
  };

  const WATERS = {
    blue:    { label: 'Голубая',    c: 'rgba(90,190,255,.5)',  sw: '#7cc8ff' },
    pink:    { label: 'Розовая',    c: 'rgba(255,140,190,.5)', sw: '#ff9fc6' },
    lilac:   { label: 'Сиреневая',  c: 'rgba(170,130,255,.5)', sw: '#b99cff' },
    mint:    { label: 'Мятная',     c: 'rgba(90,215,165,.5)',  sw: '#7fe0bc' },
    lemon:   { label: 'Лимонная',   c: 'rgba(255,215,80,.55)', sw: '#ffdf6b' },
    orange:  { label: 'Апельсиновая', c: 'rgba(255,165,80,.5)', sw: '#ffb36b' },
    clear:   { label: 'Прозрачная', c: 'rgba(200,232,255,.35)', sw: '#e6f5ff' },
    rainbow: { label: 'Радужная',   rainbow: true, sw: 'linear-gradient(90deg,#ff9f9f,#ffd98a,#fff38a,#9fe8b0,#9fd0ff,#c9a8ff)' },
  };

  const FLOATERS = {
    none:   { label: 'Ничего' },
    duck:   { label: 'Уточка' },
    star:   { label: 'Звёздочка' },
    heart:  { label: 'Сердечко' },
    flower: { label: 'Цветочек' },
    boat:   { label: 'Кораблик' },
  };

  const BRIGHT = ['#ffd84d', '#ff8fbf', '#ffffff', '#b48cff', '#7fe0c0', '#6bd0ff', '#ff9f6b'];

  function drawStar(x, y, r, rot, fill, stroke) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r, a = (Math.PI / 5) * i - Math.PI / 2;
      ctx.lineTo(rr * Math.cos(a), rr * Math.sin(a));
    }
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.restore();
  }

  function drawHeart(x, y, s, rot, fill) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = fill;
    ctx.fill(new Path2D(heartPath(0, 0, s)));
    ctx.restore();
  }

  function drawFloater(kind, x, y, tilt) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
    ctx.lineWidth = 2;
    if (kind === 'duck') {
      ctx.fillStyle = '#ffd84d'; ctx.strokeStyle = '#e0a800';
      ctx.beginPath(); ctx.ellipse(0, -4, 17, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(9, -17, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff9f45'; ctx.beginPath(); ctx.moveTo(16, -18); ctx.lineTo(24, -15); ctx.lineTo(16, -13); ctx.fill();
      ctx.fillStyle = '#3b2a35'; ctx.beginPath(); ctx.arc(11, -19, 1.6, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'star') {
      drawStar(0, -4, 14, 0, '#ffd84d', '#e0a800');
    } else if (kind === 'heart') {
      drawHeart(0, -6, 13, 0, '#ff6b9a');
    } else if (kind === 'flower') {
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#f2a7c3';
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 / 5) * i;
        ctx.beginPath(); ctx.arc(9 * Math.cos(a), -4 + 9 * Math.sin(a), 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.arc(0, -4, 5, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'boat') {
      ctx.fillStyle = '#ff7f7f'; ctx.strokeStyle = '#d65a5a';
      ctx.beginPath(); ctx.moveTo(-18, -6); ctx.lineTo(18, -6); ctx.lineTo(11, 4); ctx.lineTo(-11, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#8a6a5a'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, -28); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#c9c9d9';
      ctx.beginPath(); ctx.moveTo(2, -27); ctx.lineTo(16, -10); ctx.lineTo(2, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function waterToy() {
    const settings = { shape: 'square', inside: 'glitter', water: 'blue', floater: 'star' };
    const s = { sx: sp(1), sy: sp(1), pressed: false, wave: sp(0), phase: 0, items: [], fish: [], dents: [], active: null };
    const CAP = { x: 196, y: 150, w: 248, h: 240 };
    const FACE = { x: 208, y: 162, w: 224, h: 216 };
    const BASE = CAP.y + CAP.h;
    const toBase = (x, y) => [CX + (x - CX) / s.sx.x, BASE + (y - BASE) / s.sy.x];
    let capPath, facePath;
    const level = () => FACE.y + FACE.h * 0.22;
    const surface = (x) => level() + Math.sin(x * 0.05 + s.phase) * (1.5 + s.wave.x);
    const insideFace = (x, y) => inPath(facePath, x, y);

    function shapePath(box) {
      const p = new Path2D();
      p.addPath(new Path2D(CLICKER_SHAPES[settings.shape].d), new DOMMatrix().translate(box.x, box.y).scale(box.w / 200, box.h / 200));
      return p;
    }

    function randomSpot() {
      for (let t = 0; t < 50; t++) {
        const x = FACE.x + 10 + Math.random() * (FACE.w - 20);
        const y = level() + 10 + Math.random() * (FACE.y + FACE.h - level() - 15);
        if (insideFace(x, y)) return [x, y];
      }
      return [CX, FACE.y + FACE.h * 0.7];
    }

    function rebuild() {
      capPath = shapePath(CAP);
      facePath = shapePath(FACE);
      const kind = settings.inside;
      const count = { glitter: 45, stars: 14, hearts: 14, pearls: 12, confetti: 30, shells: 9, bubbles: 22, fruit: 8, fish: 0 }[kind];
      s.items = Array.from({ length: count }, (_, i) => {
        const [x, y] = randomSpot();
        return { x, y, vx: 0, vy: 0, rot: Math.random() * 6, vr: 0, i,
                 r: kind === 'glitter' ? 1.6 + Math.random() * 2.2 : 5 + Math.random() * 3,
                 c: BRIGHT[i % BRIGHT.length] };
      });
      s.fish = kind === 'fish' ? Array.from({ length: 4 }, (_, i) => {
        const [x, y] = randomSpot();
        return { x, y, ty: y, dir: i % 2 ? 1 : -1, speed: 0.6, c: ['#ff9f45', '#ff6b9a', '#ffd84d', '#6bd0ff'][i] };
      }) : [];
    }

    // Насколько тяжёлое то, что плавает внутри.
    const WEIGHT = { glitter: 0.02, stars: 0.015, hearts: 0.015, pearls: 0.07, confetti: 0.01, shells: 0.05, bubbles: -0.03, fruit: 0.03 };

    function press(bx = CX, by = FACE.y + FACE.h * 0.6) {
      if (s.pressed) return;
      s.pressed = true;
      s.active = { x: bx, y: by, r: 60, depth: 0, held: true };
      s.dents.push(s.active);
      SOUND.squish();
      SOUND.slosh();
      s.wave.v += 5;
      for (const p of s.items) { p.vy -= 1.5 + Math.random() * 3; p.vx += (Math.random() - 0.5) * 3; p.vr += (Math.random() - 0.5) * 0.4; }
      for (const f of s.fish) { f.speed = 3; f.dir = Math.random() < 0.5 ? -1 : 1; f.ty = randomSpot()[1]; }
    }
    function release() {
      if (!s.pressed) return;
      s.pressed = false;
      if (s.active) s.active.held = false;
      s.active = null;
      s.wave.v -= 3;
      SOUND.slosh();
    }

    function drawItem(p) {
      switch (settings.inside) {
        case 'glitter':  ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); break;
        case 'stars':    drawStar(p.x, p.y, p.r + 1, p.rot, p.i % 3 ? '#ffd84d' : '#ffffff', '#e0a800'); break;
        case 'hearts':   drawHeart(p.x, p.y, p.r, p.rot * 0.3, p.i % 2 ? '#ff6b9a' : '#ffffff'); break;
        case 'confetti':
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = p.c; ctx.fillRect(-4, -2, 8, 4); ctx.restore(); break;
        case 'pearls': {
          const g = ctx.createRadialGradient(p.x - 2, p.y - 2, 0, p.x, p.y, p.r);
          g.addColorStop(0, '#ffffff'); g.addColorStop(1, p.i % 2 ? '#f5d9e6' : '#e6e0f5');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
          break;
        }
        case 'shells':
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot * 0.3);
          ctx.fillStyle = ['#ffc9a8', '#ffd1e3', '#fff3e6'][p.i % 3]; ctx.strokeStyle = '#d9967a'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(0, 6); ctx.arc(0, 6, 10, Math.PI * 1.1, Math.PI * 1.9); ctx.closePath(); ctx.fill(); ctx.stroke();
          for (const a of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(9 * Math.sin(a), 6 - 9 * Math.cos(a)); ctx.stroke(); }
          ctx.restore(); break;
        case 'bubbles':
          ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.7, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(p.x - 1.5, p.y - 1.5, 1.2, 0, Math.PI * 2); ctx.fill(); break;
        case 'fruit':
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot * 0.3);
          ctx.fillStyle = '#ff5c7a'; ctx.beginPath(); ctx.moveTo(0, 8); ctx.bezierCurveTo(-10, 2, -8, -7, 0, -6); ctx.bezierCurveTo(8, -7, 10, 2, 0, 8); ctx.fill();
          ctx.fillStyle = '#7fd18b'; ctx.fillRect(-4, -8, 8, 3);
          ctx.fillStyle = '#fff6b0'; for (const [a, b] of [[-3, -1], [3, -1], [0, 3]]) ctx.fillRect(a, b, 1.5, 1.5);
          ctx.restore(); break;
      }
    }

    function drawFish(f) {
      ctx.save(); ctx.translate(f.x, f.y); ctx.scale(f.dir, 1);
      ctx.fillStyle = f.c;
      ctx.beginPath(); ctx.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-18, -7); ctx.lineTo(-18, 7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3b2a35'; ctx.beginPath(); ctx.arc(5, -2, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    rebuild();

    return {
      settings,
      options: {
        shape:   { label: 'Форма',   list: CLICKER_SHAPES },
        inside:  { label: 'Внутри',  list: INSIDES },
        water:   { label: 'Вода',    list: WATERS, swatch: true },
        floater: { label: 'Сверху плавает', list: FLOATERS },
      },
      setOption(key, value) { settings[key] = value; if (key === 'shape' || key === 'inside') rebuild(); },
      load(saved) {
        for (const [k, g] of Object.entries(this.options)) if (saved[k] in g.list) settings[k] = saved[k];
        rebuild();
      },
      down(x, y) { const [bx, by] = toBase(x, y); if (inPath(capPath, bx, by)) press(bx, by); },
      move(x, y) {
        if (!s.pressed) return;
        const [bx, by] = toBase(x, y);
        if (s.active && Math.hypot(bx - s.active.x, by - s.active.y) > 20) {
          s.wave.v += (Math.random() - 0.5) * 3;
          for (const p of s.items) p.vx += (bx - s.active.x) * 0.02;
          s.active.held = false;
          s.active = { x: bx, y: by, r: 60, depth: 0.6, held: true };
          s.dents.push(s.active);
        }
      },
      up: release,
      key(e, isDown) { if (isDown) press(); else release(); },
      step() {
        spring(s.sx, s.pressed ? 1.13 : 1, 0.12, 0.8);
        spring(s.sy, s.pressed ? 0.84 : 1, 0.12, 0.8);
        spring(s.wave, 0, 0.05, 0.95);
        s.phase += 0.1;
        const w = WEIGHT[settings.inside] || 0.02;
        for (const p of s.items) {
          const inWater = p.y > surface(p.x);
          p.vy += inWater ? w : 0.22;
          p.vx *= inWater ? 0.96 : 0.99;
          p.vy *= inWater ? 0.96 : 0.99;
          p.vr *= 0.97;
          p.rot += p.vr;
          const nx = p.x + p.vx, ny = p.y + p.vy;
          if (insideFace(nx, ny)) { p.x = nx; p.y = ny; }
          else { p.vx *= -0.5; p.vy *= -0.4; }
          if (settings.inside === 'bubbles' && p.y < surface(p.x) + 4) { const [x, y] = randomSpot(); p.x = x; p.y = FACE.y + FACE.h - 10; if (!insideFace(p.x, p.y)) [p.x, p.y] = [x, y]; p.vy = 0; }
        }
        for (const f of s.fish) {
          f.speed += (0.6 - f.speed) * 0.02;
          const nx = f.x + f.dir * f.speed;
          if (!insideFace(nx + f.dir * 14, f.y) || !insideFace(nx - f.dir * 16, f.y)) f.dir *= -1;
          else f.x = nx;
          if (Math.random() < 0.005) f.ty = randomSpot()[1];
          const ny = f.y + (f.ty - f.y) * 0.03;
          if (insideFace(f.x, ny) && ny > surface(f.x) + 8) f.y = ny;
          else f.ty = randomSpot()[1];
        }
      },
      update(dt) { updateDents(s.dents, dt, 1.2); },
      draw(col) {
        shadow(150, s.sx.x);
        ctx.save();
        ctx.translate(CX, BASE); ctx.scale(s.sx.x, s.sy.x); ctx.translate(-CX, -BASE);
        ctx.fillStyle = rgba(col.fill, 0.55);
        ctx.fill(capPath);
        ctx.fillStyle = 'rgba(255,255,255,.45)';
        ctx.fill(facePath);
        ctx.save();
        ctx.clip(facePath);
        const wtr = WATERS[settings.water];
        ctx.beginPath();
        ctx.moveTo(FACE.x - 5, FACE.y + FACE.h + 5);
        for (let x = FACE.x - 5; x <= FACE.x + FACE.w + 5; x += 4) ctx.lineTo(x, surface(x));
        ctx.lineTo(FACE.x + FACE.w + 5, FACE.y + FACE.h + 5);
        ctx.closePath();
        if (wtr.rainbow) {
          const g = ctx.createLinearGradient(FACE.x, 0, FACE.x + FACE.w, 0);
          ['#ff9f9f', '#ffd98a', '#fff38a', '#9fe8b0', '#9fd0ff', '#c9a8ff'].forEach((c, i) => g.addColorStop(i / 5, rgba(c, 0.6)));
          ctx.fillStyle = g;
        } else ctx.fillStyle = wtr.c;
        ctx.fill();
        for (const p of s.items) drawItem(p);
        for (const f of s.fish) drawFish(f);
        if (settings.floater !== 'none') {
          const fx = CX + Math.sin(s.phase * 0.3) * 40;
          drawFloater(settings.floater, fx, surface(fx), Math.sin(s.phase * 0.7) * 0.2);
        }
        drawDents(s.dents, 0.35, col.dark);
        softBlob(FACE.x + FACE.w * 0.3, FACE.y + FACE.h * 0.14, 40, 12, 'rgba(255,255,255,.9)', 5);
        softBlob(FACE.x + FACE.w * 0.75, FACE.y + FACE.h * 0.8, 14, 22, 'rgba(255,255,255,.5)', 6);
        ctx.restore();
        ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = col.dark;
        ctx.stroke(capPath);
        ctx.restore();
      },
    };
  }

  // ---------- Кликер: клавиша, которая щёлкает. Собери свой! ----------
  const ICONS = {
    letter: { label: 'Буква' },
    heart:  { label: 'Сердечко' },
    star:   { label: 'Звёздочка' },
    smile:  { label: 'Смайлик' },
    paw:    { label: 'Лапка' },
    none:   { label: 'Пусто' },
  };
  const LIGHTS = {
    none:    { label: 'Без света' },
    pink:    { label: 'Розовый' },
    blue:    { label: 'Голубой' },
    rainbow: { label: 'Радуга' },
  };
  const CLICKS = {
    click: { label: 'Щёлк' },
    soft:  { label: 'Тихий тук' },
    clack: { label: 'Громкий клак' },
    pop:   { label: 'Пупс' },
  };
  const CLICK_SOUNDS = {
    click: [SOUND.click, SOUND.clack],
    soft:  [() => noise(0.04, 'lowpass', 700, 0.5, 1), () => noise(0.03, 'lowpass', 500, 0.3, 1)],
    clack: [() => { noise(0.04, 'highpass', 2000, 0.9); tone(900, 500, 0.04, 0.2, 'square'); },
            () => { noise(0.05, 'bandpass', 1200, 0.7, 2); tone(700, 400, 0.03, 0.15, 'square'); }],
    pop:   [() => tone(900, 300, 0.07, 0.3), () => tone(400, 700, 0.05, 0.15)],
  };

  function clickerToy() {
    const settings = { shape: 'square', icon: 'letter', light: 'none', click: 'click' };
    const s = { off: sp(0), pressed: false, letter: 'S', hue: 0 };
    const CAP = { x: 205, y: 188, w: 230, h: 192 };
    const FACE = { x: 230, y: 198, w: 180, h: 150 };
    let capPath, facePath;
    const shapeOf = (box) => {
      const p = new Path2D();
      p.addPath(new Path2D(CLICKER_SHAPES[settings.shape].d), new DOMMatrix().translate(box.x, box.y).scale(box.w / 200, box.h / 200));
      return p;
    };
    function rebuild() { capPath = shapeOf(CAP); facePath = shapeOf(FACE); }
    rebuild();

    function press() {
      if (s.pressed) return;
      s.pressed = true;
      CLICK_SOUNDS[settings.click][0]();
    }
    function release() {
      if (!s.pressed) return;
      s.pressed = false;
      CLICK_SOUNDS[settings.click][1]();
    }

    function drawIcon(col) {
      const x = CX, y = FACE.y + FACE.h / 2 + 4;
      ctx.fillStyle = col.dark;
      switch (settings.icon) {
        case 'letter':
          ctx.font = '800 80px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(s.letter, x, y); break;
        case 'heart': drawHeart(x, y - 4, 34, 0, col.dark); break;
        case 'star':  drawStar(x, y, 40, 0, col.dark); break;
        case 'smile':
          ctx.beginPath(); ctx.arc(x - 18, y - 12, 7, 0, Math.PI * 2); ctx.arc(x + 18, y - 12, 7, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = col.dark; ctx.lineWidth = 7; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(x, y, 26, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke(); break;
        case 'paw':
          ctx.beginPath(); ctx.ellipse(x, y + 12, 22, 17, 0, 0, Math.PI * 2); ctx.fill();
          for (const [dx, dy] of [[-26, -10], [-10, -26], [10, -26], [26, -10]]) {
            ctx.beginPath(); ctx.arc(x + dx, y + dy, 8, 0, Math.PI * 2); ctx.fill();
          }
          break;
      }
    }

    return {
      settings,
      options: {
        shape: { label: 'Форма',    list: CLICKER_SHAPES },
        icon:  { label: 'Значок',   list: ICONS },
        light: { label: 'Подсветка', list: LIGHTS },
        click: { label: 'Звук',     list: CLICKS },
      },
      setOption(key, value) { settings[key] = value; if (key === 'shape') rebuild(); },
      load(saved) {
        for (const [k, g] of Object.entries(this.options)) if (saved[k] in g.list) settings[k] = saved[k];
        rebuild();
      },
      down(x, y) { if (inPath(capPath, x, y - s.off.x)) press(); },
      move() {},
      up: release,
      key(e, isDown) {
        if (isDown) {
          if (e.key && e.key.length === 1) s.letter = e.key === ' ' ? '␣' : e.key.toUpperCase();
          press();
        } else release();
      },
      step() { spring(s.off, s.pressed ? 16 : 0, 0.45, 0.55); s.hue = (s.hue + 1.5) % 360; },
      update() {},
      draw(col) {
        shadow(150);
        if (settings.light !== 'none') {
          const glow = settings.light === 'pink' ? 'rgba(255,110,180,.75)'
                     : settings.light === 'blue' ? 'rgba(90,170,255,.75)'
                     : `hsla(${s.hue},95%,65%,.8)`;
          softBlob(CX, 372, 150, 38, glow, 16 + (s.pressed ? 8 : 0));
        }
        ctx.fillStyle = '#8a8496';
        ctx.fill(rrPath(205, 330, 230, 72, 16));
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        ctx.fill(rrPath(300, 330, 40, 50, 6));
        ctx.save();
        ctx.translate(0, s.off.x);
        const side = ctx.createLinearGradient(0, CAP.y, 0, CAP.y + CAP.h);
        side.addColorStop(0, mix(col.fill, '#ffffff', 0.2));
        side.addColorStop(1, mix(col.fill, col.dark, 0.55));
        ctx.fillStyle = side;
        ctx.fill(capPath);
        ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = col.dark;
        ctx.stroke(capPath);
        ctx.fillStyle = vertGrad(FACE.y, FACE.y + FACE.h, col, 0.55);
        ctx.fill(facePath);
        ctx.save(); ctx.clip(facePath);
        softBlob(CX, FACE.y + FACE.h / 2, 70, 55, 'rgba(90,40,70,.07)', 16);
        ctx.restore();
        drawIcon(col);
        ctx.lineWidth = 3; ctx.strokeStyle = rgba(col.dark, 0.5);
        ctx.stroke(facePath);
        ctx.restore();
      },
    };
  }

  // ---------- Список игрушек ----------
  const TOYS = {
    clicker: { label: '⌨️ Кликер',  color: 'lilac', toy: clickerToy(), hint: 'Щёлкай мышкой или любой клавишей на клавиатуре!' },
    water:   { label: '💧 Водяной', color: 'water', toy: waterToy(),   hint: 'Мни, и водичка внутри заплещется!' },
    smasher: { label: '💥 Смашер',         color: 'lilac',  toy: smasher,       hint: 'Жми и держи, чтобы расплющить!' },
    taba:    { label: '🍡 Таба',           color: 'pink',   toy: taba,          hint: 'Мни пальцем, води по нему!' },
    paw:     { label: '🐾 Таба-лапка',     color: 'milk',   toy: pawToy(),      hint: 'Жми на розовые подушечки!' },
    butter:  { label: '🧈 Масло',          color: 'butter', toy: butter,        hint: 'Продави и смотри, как оно медленно поднимается.' },
  };
  const TOY_COLORS = ['pink', 'coral', 'peach', 'butter', 'lemon', 'mint', 'sky', 'water', 'lilac', 'milk', 'grey', 'choco'];

  const saved = JSON.parse(localStorage.getItem('squish-touch') || '{}');
  let currentToy = TOYS[saved.toy] ? saved.toy : 'clicker';
  const colors = saved.colors || {};
  const colorOf = (key) => COLORS[colors[key]] || COLORS[TOYS[key].color];
  const settings = saved.settings || {};
  for (const [key, t] of Object.entries(TOYS)) if (t.toy.load && settings[key]) t.toy.load(settings[key]);
  const remember = () => {
    for (const [key, t] of Object.entries(TOYS)) if (t.toy.settings) settings[key] = t.toy.settings;
    localStorage.setItem('squish-touch', JSON.stringify({ toy: currentToy, colors, settings }));
  };

  const $ = (id) => document.getElementById(id);

  function drawToyList() {
    const box = $('toy-list');
    box.innerHTML = '';
    for (const [key, t] of Object.entries(TOYS)) {
      const b = document.createElement('button');
      b.className = 'toy-btn' + (key === currentToy ? ' selected' : '');
      b.textContent = t.label;
      b.onclick = () => { TOYS[currentToy].toy.up(); currentToy = key; remember(); drawToyList(); drawColors(); drawToyOptions(); };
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

  // Настройки игрушки (у водяного кликера: форма, что внутри, вода, что плавает).
  function drawToyOptions() {
    const box = $('toy-options');
    box.innerHTML = '';
    const toy = TOYS[currentToy].toy;
    if (!toy.options) return;
    for (const [key, group] of Object.entries(toy.options)) {
      const row = document.createElement('div');
      row.className = 'toy-option-row';
      const title = document.createElement('span');
      title.className = 'toy-option-title';
      title.textContent = group.label;
      const opts = document.createElement('div');
      opts.className = 'options';
      for (const [value, item] of Object.entries(group.list)) {
        const b = document.createElement('button');
        b.className = 'option small' + (toy.settings[key] === value ? ' selected' : '');
        if (group.swatch) { b.classList.add('swatch'); b.style.background = item.sw; b.title = item.label; }
        else b.textContent = item.label;
        b.onclick = () => { toy.setOption(key, value); remember(); drawToyOptions(); };
        opts.appendChild(b);
      }
      row.append(title, opts);
      box.appendChild(row);
    }
    const rnd = document.createElement('button');
    rnd.className = 'random-button';
    rnd.textContent = currentToy === 'water' ? '🎲 Случайный водяной' : '🎲 Случайный кликер';
    rnd.onclick = () => {
      const pick = (o) => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; };
      for (const [key, group] of Object.entries(toy.options)) toy.setOption(key, pick(group.list));
      colors[currentToy] = TOY_COLORS[Math.floor(Math.random() * TOY_COLORS.length)];
      remember(); drawToyOptions(); drawColors();
      toy.key({}, true); setTimeout(() => toy.key({}, false), 120);
    };
    box.appendChild(rnd);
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
  drawToyOptions();
  drawSound();
})();
