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

  function drawDents(list, gloss = 0.3, tint = '#b0708f', deep = 1) {
    for (const d of list) {
      const a = Math.max(0, Math.min(1, d.depth)) * deep;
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

  // ---------- Мягкие игрушки: таба, масло, смашер. У каждой можно выбрать всё! ----------
  const SOFT_PATTERNS = {
    none:      { label: 'Без узора' },
    glitter:   { label: 'Блёстки' },
    stars:     { label: 'Звёздочки' },
    hearts:    { label: 'Сердечки' },
    polka:     { label: 'Горошек' },
    stripes:   { label: 'Полоски' },
    sprinkles: { label: 'Посыпка' },
  };
  const SOFTNESS = {
    normal: { label: 'Обычный' },
    soft:   { label: 'Очень мягкий' },
    bouncy: { label: 'Упругий' },
  };
  const SHINES = {
    normal: { label: 'Обычный' },
    matte:  { label: 'Матовый' },
    glossy: { label: 'Блестящий' },
    pearl:  { label: 'Перламутровый' },
  };

  function shapeIn(d, box) {
    const p = new Path2D();
    p.addPath(new Path2D(d), new DOMMatrix().translate(box.x, box.y).scale(box.w / 200, box.h / 200));
    return p;
  }

  function drawPattern(kind, box) {
    if (kind === 'none') return;
    const { x, y, w, h } = box;
    ctx.save();
    if (kind === 'stripes') {
      ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 14;
      for (let i = -h; i < w; i += 40) { ctx.beginPath(); ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + h, y); ctx.stroke(); }
      ctx.restore();
      return;
    }
    let n = 7, row = 0;
    for (let yy = y + 14; yy < y + h; yy += 32, row++) {
      for (let xx = x + 14 + (row % 2) * 16; xx < x + w; xx += 32) {
        n = (n * 37 + 11) % 101;
        const c = BRIGHT[n % BRIGHT.length], jx = (n % 7) - 3, jy = (n % 5) - 2;
        switch (kind) {
          case 'glitter':
            ctx.fillStyle = n % 3 ? 'rgba(255,255,255,.85)' : c;
            ctx.beginPath(); ctx.arc(xx + jx * 3, yy + jy * 3, 1.8 + (n % 3), 0, Math.PI * 2); ctx.fill(); break;
          case 'stars':  drawStar(xx + jx, yy + jy, 8, n, 'rgba(255,255,255,.85)'); break;
          case 'hearts': drawHeart(xx + jx, yy + jy, 7, 0, 'rgba(255,255,255,.8)'); break;
          case 'polka':
            ctx.fillStyle = 'rgba(255,255,255,.6)';
            ctx.beginPath(); ctx.arc(xx, yy, 7, 0, Math.PI * 2); ctx.fill(); break;
          case 'sprinkles':
            ctx.save(); ctx.translate(xx + jx * 2, yy + jy * 2); ctx.rotate(n);
            ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.stroke(); ctx.restore(); break;
        }
      }
    }
    ctx.restore();
  }

  function softToy(o) {
    const settings = { shape: 'base', pattern: o.pattern || 'none', soft: 'normal', shine: 'normal' };
    const s = { sx: sp(1), sy: sp(1), pressed: false, dents: [], active: null };
    const BOX = { x: 180, y: 160, w: 280, h: 240 };
    let path = o.path, box = o.box;
    function rebuild() {
      if (settings.shape === 'base') { path = o.path; box = o.box; }
      else { box = BOX; path = shapeIn(CLICKER_SHAPES[settings.shape].d, BOX); }
    }
    function phys() {
      const p = { squash: [...o.squash], k: o.k, damp: o.damp, recover: o.recover };
      if (settings.soft === 'soft') {
        p.squash = [1 + (p.squash[0] - 1) * 1.5, 1 - (1 - p.squash[1]) * 1.4];
        p.k *= 0.6; p.recover *= 1.7;
      } else if (settings.soft === 'bouncy') {
        p.squash = [1 + (p.squash[0] - 1) * 0.6, 1 - (1 - p.squash[1]) * 0.6];
        p.k = Math.min(0.3, p.k * 2.5); p.damp = 0.72; p.recover *= 0.5;
      }
      return p;
    }
    const toBase = (x, y) => [CX + (x - CX) / s.sx.x, BOTTOM + (y - BOTTOM) / s.sy.x];
    function newDent(x, y) {
      s.active = { x, y, r: o.dentR, depth: 0, held: true };
      s.dents.push(s.active);
      if (s.dents.length > 60) s.dents.shift();
    }
    return {
      settings,
      options: {
        shape:   { label: 'Форма',    list: { base: { label: o.baseLabel }, ...CLICKER_SHAPES } },
        pattern: { label: 'Узор',     list: SOFT_PATTERNS },
        soft:    { label: 'Мягкость', list: SOFTNESS },
        shine:   { label: 'Блеск',    list: SHINES },
      },
      setOption(key, value) { settings[key] = value; if (key === 'shape') { rebuild(); s.dents.length = 0; } },
      load(saved) {
        for (const [k, g] of Object.entries(this.options)) if (saved[k] in g.list) settings[k] = saved[k];
        rebuild();
      },
      down(x, y) {
        const [bx, by] = toBase(x, y);
        if (!inPath(path, bx, by)) return;
        s.pressed = true;
        newDent(bx, by);
        o.sound();
      },
      move(x, y) {
        if (!s.pressed) return;
        const [bx, by] = toBase(x, y);
        if (!inPath(path, bx, by)) { if (s.active) s.active.held = false; s.active = null; return; }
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
      },
      step() {
        const p = phys();
        spring(s.sx, s.pressed ? p.squash[0] : 1, p.k, p.damp);
        spring(s.sy, s.pressed ? p.squash[1] : 1, p.k, p.damp);
      },
      update(dt) { updateDents(s.dents, dt, phys().recover); },
      draw(col) {
        shadow(box.w * 0.52, s.sx.x);
        ctx.save();
        ctx.translate(CX, BOTTOM); ctx.scale(s.sx.x, s.sy.x); ctx.translate(-CX, -BOTTOM);
        ctx.fillStyle = vertGrad(box.y, box.y + box.h, col, settings.shine === 'matte' ? 0.25 : 0.45);
        ctx.fill(path);
        ctx.save();
        ctx.clip(path);
        if (settings.shine === 'pearl') {
          const g = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
          ['#ffd6f0', '#d6ecff', '#fff6c9', '#e6d6ff'].forEach((c, i) => g.addColorStop(i / 3, rgba(c, 0.45)));
          ctx.fillStyle = g;
          ctx.fillRect(box.x - 20, box.y - 20, box.w + 40, box.h + 40);
        }
        drawPattern(settings.pattern, box);
        softBlob(CX, box.y + box.h, box.w * 0.62, box.h * 0.18, rgba(col.dark, settings.shine === 'matte' ? 0.12 : 0.2), 14);
        if (settings.shine !== 'matte') {
          const a = settings.shine === 'glossy' ? 0.9 : 0.6;
          softBlob(box.x + box.w * 0.33, box.y + box.h * 0.17, box.w * 0.27, box.h * 0.09, `rgba(255,255,255,${a})`, 12);
          if (settings.shine === 'glossy') {
            softBlob(box.x + box.w * 0.25, box.y + box.h * 0.17, box.w * 0.08, box.h * 0.04, 'rgba(255,255,255,1)', 2);
            softBlob(box.x + box.w * 0.8, box.y + box.h * 0.6, box.w * 0.05, box.h * 0.12, 'rgba(255,255,255,.55)', 6);
          }
        }
        const gloss = settings.shine === 'matte' ? 0.1 : settings.shine === 'glossy' ? o.gloss + 0.3 : o.gloss;
        drawDents(s.dents, gloss, col.dark, o.deep || 1);
        ctx.restore();
        ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = col.dark;
        ctx.stroke(path);
        ctx.restore();
      },
    };
  }

  // Таба: большой мягкий кубик-моти. Пружинит и быстро поднимается.
  const taba = softToy({
    baseLabel: 'Кубик', path: rrPath(170, 150, 300, 250, 85), box: { x: 170, y: 150, w: 300, h: 250 },
    squash: [1.09, 0.84], k: 0.14, damp: 0.75, recover: 1.6, dentR: 62, gloss: 0.25,
    sound: SOUND.puff,
  });

  // Масло: очень мягкий таба-кубик. Продавливается глубоко и поднимается медленно-медленно.
  const butter = softToy({
    baseLabel: 'Кубик', path: rrPath(165, 160, 310, 240, 70), box: { x: 165, y: 160, w: 310, h: 240 },
    squash: [1.12, 0.74], k: 0.012, damp: 0.82, recover: 6, dentR: 72, gloss: 0.6, deep: 1.7,
    sound: SOUND.squish,
  });

  // Смашер: как водяной, только внутри тяжёлая начинка. Нажмёшь, и она выдавливается наружу.
  const FILLINGS = {
    white: { label: 'Белая',     c: ['#ffffff', '#e2dae6'] },
    milk:  { label: 'Молочная',  c: ['#fff7e8', '#e6d5b8'] },
    pink:  { label: 'Розовая',   c: ['#ffe0ee', '#f0a6c6'] },
    blue:  { label: 'Голубая',   c: ['#e0f0ff', '#9cc6f0'] },
    yolk:  { label: 'Желток',    c: ['#ffe98a', '#f0b43a'] },
    mint:  { label: 'Мятная',    c: ['#e0faee', '#94dcbc'] },
    lilac: { label: 'Сиреневая', c: ['#efe4ff', '#bba0ee'] },
  };
  for (const v of Object.values(FILLINGS)) v.sw = `radial-gradient(${v.c[0]}, ${v.c[1]})`;
  const MESHES = {
    none: { label: 'Без сетки' },
    mesh: { label: 'С сеткой' },
  };
  const SKINS = {
    clear: { label: 'Прозрачный' },
    half:  { label: 'Полупрозрачный' },
  };

  function smasherToy() {
    const settings = { shape: 'base', filling: 'white', mesh: 'none', skin: 'clear', soft: 'normal' };
    const BASE_PATH = new Path2D('M160 400 C 150 255, 240 168, 320 168 C 400 168, 490 255, 480 400 Q 320 418 160 400 Z');
    const BASE_BOX = { x: 160, y: 168, w: 320, h: 232 };
    const BOX = { x: 180, y: 160, w: 280, h: 240 };
    let path = BASE_PATH, box = BASE_BOX;
    const N = 60;
    const pts = Array.from({ length: N }, () => sp(1));
    const shift = { x: sp(0), y: sp(0) };
    const s = { sx: sp(1), sy: sp(1), pressed: false, fx: CX, fy: 300, dents: [], active: null };
    const toBase = (x, y) => [CX + (x - CX) / s.sx.x, BOTTOM + (y - BOTTOM) / s.sy.x];
    const center = () => [CX, box.y + box.h * 0.6];
    const radius = () => Math.min(box.w, box.h) * 0.34;
    const softK = () => (settings.soft === 'soft' ? 0.6 : settings.soft === 'bouncy' ? 1.8 : 1);
    const amount = () => (settings.soft === 'soft' ? 1.25 : settings.soft === 'bouncy' ? 0.7 : 1);

    function rebuild() {
      if (settings.shape === 'base') { path = BASE_PATH; box = BASE_BOX; }
      else { box = BOX; path = shapeIn(CLICKER_SHAPES[settings.shape].d, BOX); }
      s.dents.length = 0;
    }

    function newDent(x, y) {
      s.active = { x, y, r: 70, depth: 0, held: true };
      s.dents.push(s.active);
      if (s.dents.length > 40) s.dents.shift();
    }

    function blobPath() {
      const [cx, cy] = center(), R = radius();
      const mesh = settings.mesh === 'mesh';
      const P = pts.map((p, i) => {
        const t = (Math.PI * 2 * i) / N;
        let r = R * p.x;
        if (mesh && p.x > 1.03) r *= 1 + 0.09 * Math.max(0, Math.sin(t * 16)) * Math.min(1, (p.x - 1.03) * 4);
        return [cx + shift.x.x + r * Math.cos(t), cy + shift.y.x + r * Math.sin(t) * 0.88];
      });
      const path2 = new Path2D();
      for (let i = 0; i <= N; i++) {
        const a = P[i % N], b = P[(i + 1) % N];
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        if (i === 0) path2.moveTo(mx, my); else path2.quadraticCurveTo(a[0], a[1], mx, my);
      }
      path2.closePath();
      return path2;
    }

    return {
      settings,
      options: {
        shape:   { label: 'Форма',    list: { base: { label: 'Купол' }, ...CLICKER_SHAPES } },
        filling: { label: 'Начинка',  list: FILLINGS, swatch: true },
        mesh:    { label: 'Сетка',    list: MESHES },
        skin:    { label: 'Какой',    list: SKINS },
        soft:    { label: 'Мягкость', list: SOFTNESS },
      },
      setOption(key, value) { settings[key] = value; if (key === 'shape') rebuild(); },
      load(saved) {
        for (const [k, g] of Object.entries(this.options)) if (saved[k] in g.list) settings[k] = saved[k];
        rebuild();
      },
      down(x, y) {
        const [bx, by] = toBase(x, y);
        if (!inPath(path, bx, by)) return;
        s.pressed = true; s.fx = bx; s.fy = by;
        newDent(bx, by);
        SOUND.smash();
      },
      move(x, y) {
        if (!s.pressed) return;
        const [bx, by] = toBase(x, y);
        if (!inPath(path, bx, by)) return;
        s.fx = bx; s.fy = by;
        if (!s.active || Math.hypot(bx - s.active.x, by - s.active.y) > 25) {
          if (s.active) s.active.held = false;
          newDent(bx, by);
        }
      },
      up() {
        if (!s.pressed) return;
        s.pressed = false;
        if (s.active) s.active.held = false;
        s.active = null;
        noise(0.4, 'lowpass', 400, 0.35, 4, 120);
      },
      step() {
        const k = softK(), a = amount();
        spring(s.sx, s.pressed ? 1 + 0.22 * a : 1, 0.06 * k, 0.88);
        spring(s.sy, s.pressed ? 1 - 0.3 * a : 1, 0.06 * k, 0.88);
        // Начинка тяжёлая: двигается медленно и выдавливается в сторону от пальца.
        const [cx, cy] = center();
        const ang = Math.atan2(s.fy - cy, s.fx - cx);
        const out = settings.mesh === 'mesh' ? 1.35 : 1;
        for (let i = 0; i < N; i++) {
          const t = (Math.PI * 2 * i) / N, d = Math.cos(t - ang);
          let target = 1;
          if (s.pressed) {
            const floor = Math.max(0, Math.sin(t)); // вниз, в пол, не выдавливается
            const side = Math.abs(Math.cos(t));      // в стороны выдавливается сильнее
            target = 1 - 0.4 * a * Math.max(0, d)
              + (0.35 * Math.max(0, -d) + 0.35 * side) * a * out * (1 - 0.85 * floor);
          }
          spring(pts[i], target, 0.03 * k, 0.86);
        }
        const R = radius();
        spring(shift.x, s.pressed ? -Math.cos(ang) * R * 0.22 * a : 0, 0.03 * k, 0.88);
        spring(shift.y, s.pressed ? Math.min(0, -Math.sin(ang)) * R * 0.15 * a : 0, 0.03 * k, 0.88);
      },
      update(dt) { updateDents(s.dents, dt, settings.soft === 'soft' ? 3 : settings.soft === 'bouncy' ? 0.8 : 1.6); },
      draw(col) {
        const fc = FILLINGS[settings.filling].c;
        shadow(box.w * 0.52, s.sx.x);
        ctx.save();
        ctx.translate(CX, BOTTOM); ctx.scale(s.sx.x, s.sy.x); ctx.translate(-CX, -BOTTOM);
        // Кожица сзади
        ctx.fillStyle = rgba(col.fill, settings.skin === 'half' ? 0.75 : 0.5);
        ctx.fill(path);
        // Начинка: рисуем без обрезки, чтобы она могла вылезти наружу
        const blob = blobPath();
        const [cx, cy] = center();
        const g = ctx.createRadialGradient(cx - 20, cy - 30, 10, cx, cy, radius() * 1.4);
        g.addColorStop(0, fc[0]); g.addColorStop(0.6, fc[0]); g.addColorStop(1, fc[1]);
        ctx.fillStyle = g;
        ctx.fill(blob);
        ctx.lineWidth = 3; ctx.strokeStyle = mix(fc[1], '#8a7a90', 0.35);
        ctx.stroke(blob);
        // Кожица спереди
        ctx.save();
        ctx.clip(path);
        ctx.fillStyle = rgba(col.fill, settings.skin === 'half' ? 0.45 : 0.15);
        ctx.fill(path);
        if (settings.mesh === 'mesh') {
          ctx.strokeStyle = rgba(col.dark, 0.6); ctx.lineWidth = 2.5;
          for (let i = -box.h; i < box.w + box.h; i += 22) {
            ctx.beginPath(); ctx.moveTo(box.x + i, box.y - 10); ctx.lineTo(box.x + i - box.h - 20, box.y + box.h + 10); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(box.x + i, box.y - 10); ctx.lineTo(box.x + i + box.h + 20, box.y + box.h + 10); ctx.stroke();
          }
        }
        drawDents(s.dents, 0.35, col.dark);
        softBlob(box.x + box.w * 0.32, box.y + box.h * 0.17, box.w * 0.2, box.h * 0.07, 'rgba(255,255,255,.9)', 6);
        ctx.restore();
        ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = col.dark;
        ctx.stroke(path);
        ctx.restore();
      },
    };
  }
  const smasher = smasherToy();

  // ---------- Таба-лапка: у каждой подушечки свой «пум» ----------
  const PAW_TYPES = {
    cat:  { label: 'Котик',
            body: [320, 300, 155, 100], toes: [[185, 190, 52], [268, 132, 56], [372, 132, 56], [455, 190, 52]],
            main: 'M246 330 C 236 268, 292 258, 320 274 C 348 258, 404 268, 394 330 C 388 372, 252 372, 246 330 Z' },
    bear: { label: 'Мишка',
            body: [320, 305, 165, 98], toes: [[168, 218, 40], [226, 150, 42], [320, 124, 44], [414, 150, 42], [472, 218, 40]],
            main: 'M232 320 C 232 270, 408 270, 408 320 C 408 368, 232 368, 232 320 Z' },
    dog:  { label: 'Собачка',
            body: [320, 305, 150, 98], toes: [[178, 200, 48], [262, 126, 52], [378, 126, 52], [462, 200, 48]],
            main: 'M320 262 C 380 262, 410 330, 390 355 C 370 375, 270 375, 250 355 C 230 330, 260 262, 320 262 Z' },
    bunny:{ label: 'Зайчик',
            body: [320, 312, 120, 92], toes: [[230, 196, 44], [290, 138, 46], [350, 138, 46], [410, 196, 44]],
            main: 'M268 322 C 268 284, 372 284, 372 322 C 372 362, 268 362, 268 322 Z' },
  };
  const BEAN_SHAPES = {
    round: { label: 'Круглые' },
    heart: { label: 'Сердечки' },
    star:  { label: 'Звёздочки' },
  };
  const BEAN_COLORS = {
    pink:  { label: 'Розовые',    c: ['#ffc4da', '#ff8fb5', '#e66f9a'] },
    lilac: { label: 'Сиреневые',  c: ['#e3d1ff', '#b99cff', '#9a7ae0'] },
    blue:  { label: 'Голубые',    c: ['#cfe8ff', '#8fc4ff', '#5a9ae0'] },
    mint:  { label: 'Мятные',     c: ['#cff5e3', '#86e0b8', '#4fb88a'] },
    peach: { label: 'Персиковые', c: ['#ffe0c9', '#ffb68a', '#e08a5a'] },
    choco: { label: 'Шоколадные', c: ['#d9b8a0', '#a87a5a', '#7a5238'] },
    dark:  { label: 'Тёмные',     c: ['#8a8095', '#5a5262', '#3a3442'] },
  };
  for (const v of Object.values(BEAN_COLORS)) v.sw = `linear-gradient(${v.c[0]}, ${v.c[1]})`;

  function pawToy() {
    const settings = { paw: 'cat', beans: 'round', beanColor: 'pink', soft: 'normal' };
    let base, beans, top;
    const baseDents = [];
    let pressedBean = null, basePressed = null;

    function rebuild() {
      const t = PAW_TYPES[settings.paw];
      base = new Path2D();
      base.addPath(ellipsePath(...t.body));
      for (const [x, y, r] of t.toes) base.addPath(ellipsePath(x, y, r, r));
      top = Math.min(...t.toes.map(([, y, r]) => y - r));
      const beanPath = (x, y, r) =>
        settings.beans === 'heart' ? new Path2D(heartPath(x, y, r * 0.55))
        : settings.beans === 'star' ? new Path2D(starPath(x, y, r * 0.66, r * 0.36, 5))
        : ellipsePath(x, y, r * 0.56, r * 0.62);
      beans = t.toes.map(([x, y, r]) => ({ cx: x, cy: y + 4, r, path: beanPath(x, y + 4, r) }));
      const my = t.body[1] + 18;
      beans.push({ cx: CX, cy: my, r: 70,
        path: settings.beans === 'round' ? new Path2D(t.main) : beanPath(CX, my, 92) });
      for (const b of beans) Object.assign(b, { sx: sp(1), sy: sp(1), pressed: false, dents: [] });
      baseDents.length = 0;
    }
    rebuild();

    const amount = () => (settings.soft === 'soft' ? 1.6 : settings.soft === 'bouncy' ? 0.6 : 1);

    return {
      settings,
      options: {
        paw:       { label: 'Чья лапка',  list: PAW_TYPES },
        beans:     { label: 'Подушечки',  list: BEAN_SHAPES },
        beanColor: { label: 'Цвет подушечек', list: BEAN_COLORS, swatch: true },
        soft:      { label: 'Мягкость',   list: SOFTNESS },
      },
      setOption(key, value) { settings[key] = value; if (key !== 'soft' && key !== 'beanColor') rebuild(); },
      load(saved) {
        for (const [k, g] of Object.entries(this.options)) if (saved[k] in g.list) settings[k] = saved[k];
        rebuild();
      },
      down(x, y) {
        for (const b of beans) {
          if (inPath(b.path, x, y)) {
            pressedBean = b; b.pressed = true;
            b.dents.push({ x, y, r: Math.max(20, b.r * 0.5), depth: 0, held: true });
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
        const a = amount(), k = settings.soft === 'bouncy' ? 0.3 : settings.soft === 'soft' ? 0.12 : 0.2;
        for (const b of beans) {
          spring(b.sx, b.pressed ? 1 + 0.16 * a : 1, k, 0.7);
          spring(b.sy, b.pressed ? 1 - 0.2 * a : 1, k, 0.7);
        }
      },
      update(dt) {
        const r = settings.soft === 'soft' ? 2.5 : settings.soft === 'bouncy' ? 0.6 : 1.2;
        updateDents(baseDents, dt, r * 1.3);
        for (const b of beans) updateDents(b.dents, dt, r);
      },
      draw(col) {
        const bc = BEAN_COLORS[settings.beanColor].c;
        shadow(170);
        ctx.lineWidth = 8; ctx.strokeStyle = col.dark; ctx.lineJoin = 'round';
        ctx.stroke(base);
        ctx.fillStyle = vertGrad(top, BOTTOM, col, 0.5);
        ctx.fill(base);
        ctx.save(); ctx.clip(base); drawDents(baseDents, 0.25, col.dark); ctx.restore();
        for (const b of beans) {
          ctx.save();
          ctx.translate(b.cx, b.cy); ctx.scale(b.sx.x, b.sy.x); ctx.translate(-b.cx, -b.cy);
          const g = ctx.createLinearGradient(0, b.cy - b.r * 0.7, 0, b.cy + b.r * 0.7);
          g.addColorStop(0, bc[0]); g.addColorStop(1, bc[1]);
          ctx.fillStyle = g;
          ctx.fill(b.path);
          ctx.save(); ctx.clip(b.path);
          softBlob(b.cx - b.r * 0.15, b.cy - b.r * 0.25, b.r * 0.22, b.r * 0.13, 'rgba(255,255,255,.75)', 3);
          drawDents(b.dents, 0.4, bc[2]);
          ctx.restore();
          ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = bc[2];
          ctx.stroke(b.path);
          ctx.restore();
        }
      },
    };
  }

  // ---------- Водяной: мягкий прозрачный сквиш с водичкой. Собери свой! ----------
  const WATER_CLEAR = {
    clear: { label: 'Прозрачный' },
    half:  { label: 'Полупрозрачный' },
    solid: { label: 'Непрозрачный' },
  };

  const INSIDES = {
    none:     { label: 'Ничего' },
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
    const settings = { shape: 'square', inside: 'glitter', water: 'blue', floater: 'star', clear: 'clear' };
    const s = { sx: sp(1), sy: sp(1), skew: sp(0), lastX: 0, pressed: false, wave: sp(0), phase: 0, items: [], fish: [], dents: [], active: null };
    const CAP = { x: 196, y: 150, w: 248, h: 240 };
    const FACE = { x: 208, y: 162, w: 224, h: 216 };
    const BASE = CAP.y + CAP.h;
    const toBase = (x, y) => [CX + (x - CX) / s.sx.x, BASE + (y - BASE) / s.sy.x];
    let capPath, facePath;
    const level = () => FACE.y + FACE.h * 0.05; // водяной полный воды
    const surface = (x) => level() + Math.sin(x * 0.05 + s.phase) * (1 + s.wave.x * 0.5);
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
      const count = { none: 0, glitter: 45, stars: 14, hearts: 14, pearls: 12, confetti: 30, shells: 9, bubbles: 22, fruit: 8, fish: 0 }[kind];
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
      s.lastX = bx;
      s.skew.v += (CX - bx) * 0.0007;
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
      s.sy.v += 0.05;
      s.skew.v += (Math.random() - 0.5) * 0.04;
      tone(260, 180, 0.12, 0.15);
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
        clear:   { label: 'Какой',   list: WATER_CLEAR },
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
        s.skew.v += (bx - s.lastX) * 0.0012;
        s.lastX = bx;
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
        // Как вода: долго дрожит и колышется, как желе.
        spring(s.sx, s.pressed ? 1.14 : 1, 0.09, 0.9);
        spring(s.sy, s.pressed ? 0.83 : 1, 0.09, 0.9);
        spring(s.skew, 0, 0.07, 0.93);
        s.wave.v += s.skew.v * 2;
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
        ctx.translate(CX, BASE); ctx.transform(1, 0, s.skew.x, 1, 0, 0); ctx.scale(s.sx.x, s.sy.x); ctx.translate(-CX, -BASE);
        if (settings.clear === 'solid') {
          // Непрозрачный: просто мягкий водяной без окошка.
          ctx.fillStyle = vertGrad(CAP.y, CAP.y + CAP.h, col, 0.45);
          ctx.fill(capPath);
          ctx.save(); ctx.clip(capPath);
          softBlob(CX, CAP.y + CAP.h, CAP.w * 0.6, 40, rgba(col.dark, 0.22), 14);
          drawDents(s.dents, 0.45, col.dark);
          softBlob(CAP.x + CAP.w * 0.32, CAP.y + CAP.h * 0.16, 46, 14, 'rgba(255,255,255,.9)', 6);
          softBlob(CAP.x + CAP.w * 0.78, CAP.y + CAP.h * 0.7, 12, 26, 'rgba(255,255,255,.5)', 6);
          ctx.restore();
          ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = col.dark;
          ctx.stroke(capPath);
          ctx.restore();
          return;
        }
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
        if (settings.clear === 'half') { ctx.fillStyle = rgba(col.fill, 0.6); ctx.fill(facePath); }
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

  // ---------- Орбизы: круглый сквиш с шариками внутри ----------
  const BEAD_SETS = {
    mix:    { label: 'Разноцветные', c: ['#ff8fbf', '#ffd84d', '#7fd0ff', '#b48cff', '#7fe0b0', '#ff9f6b'] },
    pink:   { label: 'Розовые',      c: ['#ff9fc6', '#ffc2dc', '#ff7fae'] },
    blue:   { label: 'Голубые',      c: ['#8fd0ff', '#b8e2ff', '#6bb8f0'] },
    purple: { label: 'Фиолетовые',   c: ['#c9a8ff', '#b48cff', '#e0ccff'] },
    mint:   { label: 'Мятные',       c: ['#9fe8c8', '#c4f3de', '#6fd6a8'] },
    sunny:  { label: 'Солнечные',    c: ['#ffd84d', '#ffb36b', '#fff08a'] },
    clear:  { label: 'Прозрачные',   c: ['#e8f6ff', '#ffffff', '#d6eeff'] },
  };
  for (const v of Object.values(BEAD_SETS)) v.sw = `linear-gradient(135deg, ${v.c.join(', ')})`;
  const BEAD_GROUPS = {
    one:   { label: 'По одной' },
    two:   { label: 'По две' },
    three: { label: 'По три' },
    mixed: { label: 'Разными группами' },
  };
  const BEAD_CRUSH = {
    whole:   { label: 'Не раздавленные' },
    little:  { label: 'Немножко раздавленные' },
    crushed: { label: 'Раздавленные' },
  };

  function orbeezToy() {
    const settings = { shape: 'circle', beads: 'mix', mesh: 'mesh', groups: 'mixed', crush: 'whole' };
    const BOX = { x: 195, y: 150, w: 250, h: 250 };
    const BASE = BOX.y + BOX.h;
    const s = { sx: sp(1), sy: sp(1), pressed: false, fx: CX, fy: 270, beads: [], holes: [], bulges: [] };
    let path, inner;
    const toBase = (x, y) => [CX + (x - CX) / s.sx.x, BASE + (y - BASE) / s.sy.x];
    const R = 11;

    function rebuild() {
      path = shapeIn(CLICKER_SHAPES[settings.shape].d, BOX);
      inner = shapeIn(CLICKER_SHAPES[settings.shape].d, { x: BOX.x + 8, y: BOX.y + 8, w: BOX.w - 16, h: BOX.h - 16 });
      // Шарики плотно уложены внутри.
      s.beads = [];
      let n = 3, row = 0;
      for (let y = BOX.y + 12; y < BASE; y += R * 1.75, row++) {
        for (let x = BOX.x + 12 + (row % 2) * R; x < BOX.x + BOX.w; x += R * 2) {
          n = (n * 37 + 11) % 101;
          const jx = ((n % 5) - 2) * 1.2, jy = ((n % 7) - 3) * 0.8;
          if (!inPath(inner, x + jx, y + jy)) continue;
          s.beads.push({ hx: x + jx, hy: y + jy, x: x + jx, y: y + jy, r: R - 1 + (n % 3), ci: n, rot: n * 0.7,
                         squish: 0.66 + (n % 4) * 0.05, shape: Array.from({ length: 7 }, (_, i) => 0.55 + (((n * (i + 3)) % 9) / 9) * 0.45) });
        }
      }
      // Дырочки в сетке по краю (снизу нет: там стол).
      s.holes = [];
      const cy = BOX.y + BOX.h / 2;
      for (let i = 0; i < 16; i++) {
        const t = (Math.PI * 2 * i) / 16 - Math.PI / 2;
        if (Math.sin(t) > 0.55) continue;
        let r = 0;
        while (r < 200 && inPath(path, CX + (r + 2) * Math.cos(t), cy + (r + 2) * Math.sin(t))) r += 2;
        s.holes.push({ x: CX + (r - 4) * Math.cos(t), y: cy + (r - 4) * Math.sin(t), t });
      }
      s.bulges = [];
    }
    rebuild();

    function groupSize() {
      if (settings.groups === 'one') return 1;
      if (settings.groups === 'two') return 2;
      if (settings.groups === 'three') return 3;
      return 1 + Math.floor(Math.random() * 3);
    }

    function press(bx, by) {
      if (s.pressed) return;
      s.pressed = true; s.fx = bx; s.fy = by;
      SOUND.squish();
      if (settings.mesh === 'mesh') {
        const ang = Math.atan2(by - (BOX.y + BOX.h / 2), bx - CX);
        s.bulges = s.holes
          .filter((h) => Math.cos(h.t - ang) < 0.4)
          .sort(() => Math.random() - 0.5)
          .slice(0, 5 + Math.floor(Math.random() * 3))
          .map((h, i) => ({ ...h, n: groupSize(), prog: sp(0), delay: i * 4, ci: Math.floor(Math.random() * 6) }));
        s.bulges.forEach((b, i) => setTimeout(() => s.pressed && tone(500 + Math.random() * 300, 200, 0.06, 0.12), 60 + i * 60));
      } else if (settings.crush !== 'whole') {
        for (let i = 0; i < 6; i++) setTimeout(() => noise(0.03, 'highpass', 2500, 0.15), i * 35);
      }
    }
    function release() {
      if (!s.pressed) return;
      s.pressed = false;
      noise(0.3, 'lowpass', 500, 0.3, 3, 150);
    }

    function drawBead(b, scaleX = 1, scaleY = 1) {
      const set = BEAD_SETS[settings.beads].c;
      const c = set[b.ci % set.length];
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      const crush = settings.crush;
      if (crush === 'crushed') {
        // Раздавленный шарик: плоская лепёшечка с неровным краем.
        ctx.scale(scaleX * 1.25, scaleY * 0.8);
        ctx.beginPath();
        b.shape.forEach((k, i) => {
          const a = (Math.PI * 2 * i) / b.shape.length;
          ctx.lineTo(b.r * 1.4 * k * Math.cos(a), b.r * 1.4 * k * Math.sin(a));
        });
        ctx.closePath();
        const gc = ctx.createRadialGradient(0, 0, 1, 0, 0, b.r * 1.2);
        gc.addColorStop(0, mix(c, '#ffffff', 0.5)); gc.addColorStop(1, c);
        ctx.fillStyle = gc;
        ctx.fill();
        ctx.strokeStyle = mix(c, '#6a5a7a', 0.3); ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        ctx.beginPath(); ctx.ellipse(-b.r * 0.3, -b.r * 0.2, b.r * 0.3, b.r * 0.15, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        return;
      }
      if (crush === 'little') ctx.scale(scaleX * 1.12, scaleY * b.squish);
      else ctx.scale(scaleX, scaleY);
      const g = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, 1, 0, 0, b.r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, c); g.addColorStop(1, mix(c, '#6a5a7a', 0.25));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath(); ctx.ellipse(-b.r * 0.35, -b.r * 0.4, b.r * 0.28, b.r * 0.18, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    return {
      settings,
      options: {
        shape:  { label: 'Форма',   list: CLICKER_SHAPES },
        beads:  { label: 'Шарики',  list: BEAD_SETS, swatch: true },
        mesh:   { label: 'Сетка',   list: MESHES },
        groups: { label: 'Из сетки вылезают', list: BEAD_GROUPS },
        crush:  { label: 'Шарики внутри', list: BEAD_CRUSH },
      },
      setOption(key, value) { settings[key] = value; if (key === 'shape') rebuild(); if (key === 'mesh') s.bulges = []; },
      load(saved) {
        for (const [k, g] of Object.entries(this.options)) if (saved[k] in g.list) settings[k] = saved[k];
        rebuild();
      },
      down(x, y) { const [bx, by] = toBase(x, y); if (inPath(path, bx, by)) press(bx, by); },
      move(x, y) { if (s.pressed) { const [bx, by] = toBase(x, y); s.fx = bx; s.fy = by; } },
      up: release,
      key(e, isDown) { if (isDown) press(CX, BOX.y + BOX.h * 0.4); else release(); },
      step() {
        spring(s.sx, s.pressed ? 1.1 : 1, 0.12, 0.8);
        spring(s.sy, s.pressed ? 0.87 : 1, 0.12, 0.8);
        for (const b of s.beads) {
          let tx = b.hx, ty = b.hy;
          if (s.pressed) {
            const dx = b.hx - s.fx, dy = b.hy - s.fy, d = Math.hypot(dx, dy) || 1;
            if (d < 75) { const push = (75 - d) * 0.22; tx += (dx / d) * push; ty += (dy / d) * push; }
          }
          b.x += (tx - b.x) * 0.18;
          b.y += (ty - b.y) * 0.18;
        }
        for (const bl of s.bulges) {
          if (bl.delay > 0) { bl.delay--; continue; }
          spring(bl.prog, s.pressed ? 1 : 0, 0.15, 0.7);
        }
        if (!s.pressed && s.bulges.every((b) => Math.abs(b.prog.x) < 0.01 && Math.abs(b.prog.v) < 0.01)) s.bulges = [];
      },
      update() {},
      draw(col) {
        shadow(BOX.w * 0.48, s.sx.x);
        ctx.save();
        ctx.translate(CX, BASE); ctx.scale(s.sx.x, s.sy.x); ctx.translate(-CX, -BASE);
        ctx.fillStyle = rgba(col.fill, 0.45);
        ctx.fill(path);
        ctx.save();
        ctx.clip(path);
        for (const b of s.beads) {
          const d = Math.hypot(b.x - b.hx, b.y - b.hy);
          const sq = Math.min(0.35, d / 40);
          drawBead(b, 1 + sq, 1 - sq);
        }
        ctx.fillStyle = rgba(col.fill, 0.18);
        ctx.fill(path);
        if (settings.mesh === 'mesh') {
          ctx.strokeStyle = rgba(col.dark, 0.55); ctx.lineWidth = 2;
          for (let i = -BOX.h; i < BOX.w + BOX.h; i += 20) {
            ctx.beginPath(); ctx.moveTo(BOX.x + i, BOX.y - 10); ctx.lineTo(BOX.x + i - BOX.h - 20, BASE + 10); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(BOX.x + i, BOX.y - 10); ctx.lineTo(BOX.x + i + BOX.h + 20, BASE + 10); ctx.stroke();
          }
        }
        softBlob(BOX.x + BOX.w * 0.32, BOX.y + BOX.h * 0.15, 46, 14, 'rgba(255,255,255,.85)', 6);
        ctx.restore();
        ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = col.dark;
        ctx.stroke(path);
        // Шарики, которые вылезли из сетки.
        for (const bl of s.bulges) {
          const p = Math.max(0, bl.prog.x);
          if (p < 0.02) continue;
          const ox = Math.cos(bl.t), oy = Math.sin(bl.t), px = -oy, py = ox;
          const spots = bl.n === 1 ? [[1, 0]] : bl.n === 2 ? [[1, -0.55], [1, 0.55]] : [[0.8, -0.6], [0.8, 0.6], [1.75, 0]];
          for (const [out, side] of spots) {
            const bead = { x: bl.x + ox * R * out * 1.6 * p + px * R * side * 1.8 * p,
                           y: bl.y + oy * R * out * 1.6 * p + py * R * side * 1.8 * p,
                           r: R * (0.75 + 0.35 * p), ci: bl.ci + Math.round(side * 2 + out), rot: 0, squish: 0.8, shape: [1, 1, 1, 1, 1, 1, 1] };
            const keep = settings.crush; settings.crush = 'whole';
            drawBead(bead, 1.05, 0.95);
            settings.crush = keep;
          }
          ctx.strokeStyle = rgba(col.dark, 0.8); ctx.lineWidth = 3;
          ctx.beginPath(); ctx.ellipse(bl.x, bl.y, R * 0.9 * (bl.n > 1 ? 1.6 : 1), R * 0.5, bl.t + Math.PI / 2, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      },
    };
  }

  // ---------- Список игрушек ----------
  const TOYS = {
    clicker: { label: '⌨️ Кликер',  color: 'lilac', toy: clickerToy(), hint: 'Щёлкай мышкой или любой клавишей на клавиатуре!' },
    water:   { label: '💧 Водяной', color: 'water', toy: waterToy(),   hint: 'Мни, и водичка внутри заплещется!' },
    orbeez:  { label: '🫧 Орбизы',        color: 'water',  toy: orbeezToy(),   hint: 'Жми! С сеткой шарики вылезают наружу.' },
    smasher: { label: '💥 Смашер',         color: 'lilac',  toy: smasher,       hint: 'Жми и держи: начинка внутри выдавливается!' },
    taba:    { label: '🍡 Таба',           color: 'pink',   toy: taba,          hint: 'Мни пальцем, води по нему!' },
    paw:     { label: '🐾 Таба-лапка',     color: 'milk',   toy: pawToy(),      hint: 'Жми на подушечки!' },
    butter:  { label: '🧈 Масло',          color: 'butter', toy: butter,        hint: 'Продави поглубже и смотри, как оно медленно-медленно поднимается.' },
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
      b.onclick = () => { TOYS[currentToy].toy.up(); currentToy = key; openedToyId = null; remember(); drawToyList(); drawColors(); drawToyOptions(); drawToyCollection(); };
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
    rnd.textContent = { water: '🎲 Случайный водяной', clicker: '🎲 Случайный кликер', paw: '🎲 Случайная лапка', orbeez: '🎲 Случайные орбизы', butter: '🎲 Случайное масло' }[currentToy] || '🎲 Случайная игрушка';
    rnd.onclick = () => {
      const pick = (o) => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; };
      for (const [key, group] of Object.entries(toy.options)) toy.setOption(key, pick(group.list));
      colors[currentToy] = TOY_COLORS[Math.floor(Math.random() * TOY_COLORS.length)];
      remember(); drawToyOptions(); drawColors();
      if (toy.key) { toy.key({}, true); setTimeout(() => toy.key({}, false), 120); }
      else { toy.down(CX, 300); setTimeout(() => toy.up(), 200); }
    };
    box.appendChild(rnd);

    const keep = document.createElement('button');
    keep.className = 'big-button';
    keep.textContent = '💾 Сохранить в коллекцию';
    keep.onclick = saveToy;
    box.appendChild(keep);
  }

  // ---------- Моя коллекция игрушек ----------
  let openedToyId = null;

  function snapshot() {
    // Маленькая картинка игрушки для коллекции.
    const c = document.createElement('canvas');
    c.width = 160; c.height = 140;
    c.getContext('2d').drawImage(canvas, 130 * dpr, 70 * dpr, 380 * dpr, 345 * dpr, 0, 0, 160, 140);
    return c.toDataURL('image/png');
  }

  async function saveToy() {
    const app = window.squishApp;
    if (!app) return;
    const toy = TOYS[currentToy].toy;
    const item = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      toy: currentToy,
      color: colors[currentToy] || TOYS[currentToy].color,
      settings: toy.settings ? { ...toy.settings } : {},
      thumb: snapshot(),
      created: new Date().toISOString(),
    };
    app.data().toys.push(item);
    openedToyId = item.id;
    await app.save();
    drawToyCollection();
  }

  function openToy(item) {
    if (!TOYS[item.toy]) return;
    TOYS[currentToy].toy.up();
    currentToy = item.toy;
    colors[currentToy] = item.color;
    const toy = TOYS[currentToy].toy;
    if (toy.load) toy.load(item.settings || {});
    openedToyId = item.id;
    remember();
    drawToyList(); drawColors(); drawToyOptions(); drawToyCollection();
    if (toy.key) { toy.key({}, true); setTimeout(() => toy.key({}, false), 120); }
    else { toy.down(CX, 300); setTimeout(() => toy.up(), 200); }
  }

  function drawToyCollection() {
    const app = window.squishApp;
    const list = app ? app.data().toys : [];
    const box = $('toy-gallery');
    box.innerHTML = '';
    $('toy-count').textContent = list.length ? `(${list.length})` : '';
    $('toy-empty').style.display = list.length ? 'none' : 'block';
    for (const item of [...list].reverse()) {
      const card = document.createElement('div');
      card.className = 'toy-card' + (item.id === openedToyId ? ' opened' : '');
      card.title = TOYS[item.toy] ? TOYS[item.toy].label : '';
      const img = document.createElement('img');
      img.src = item.thumb;
      img.alt = card.title;
      img.onclick = () => openToy(item);
      const del = document.createElement('button');
      del.className = 'delete';
      del.textContent = '🗑';
      del.title = 'Удалить';
      del.onclick = async () => {
        if (!del.classList.contains('sure')) {
          del.classList.add('sure');
          del.textContent = 'Точно?';
          setTimeout(() => { del.classList.remove('sure'); del.textContent = '🗑'; }, 2500);
          return;
        }
        app.data().toys = app.data().toys.filter((x) => x.id !== item.id);
        await app.save();
        drawToyCollection();
      };
      card.append(img, del);
      box.appendChild(card);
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

  window.SquishTouch = {
    dataReady: drawToyCollection,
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
  if (window.squishApp) drawToyCollection(); // если коллекция уже загрузилась
})();
