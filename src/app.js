// Как работает окно программы: кнопки, превью и коллекция.

let data = { version: 1, squishes: [] };
let current = { ...DEFAULT_SQUISH, name: '' };

const $ = (id) => document.getElementById(id);

// Номер версии игры. При каждом обновлении увеличивай его здесь и в version.json.
const APP_VERSION = 11;

// Проверяем, нет ли новой версии на сайте. Если есть, загружаем её сами.
async function checkForUpdate() {
  if (location.protocol === 'file:') return;
  try {
    const res = await fetch('version.json', { cache: 'no-store' });
    const { version } = await res.json();
    if (version === APP_VERSION) return sessionStorage.removeItem('squish-updating');
    if (sessionStorage.getItem('squish-updating') === String(version)) return; // уже пробовали
    sessionStorage.setItem('squish-updating', String(version));
    await Promise.all(['index.html']
      .map((f) => fetch(f, { cache: 'reload' }))); // в нём новые ссылки ?v=…
    location.reload();
  } catch { /* нет интернета, играем в то, что есть */ }
}
checkForUpdate();

// В браузере (по ссылке) сквиши хранятся в памяти браузера.
// Обновления игры их не стирают.
if (!window.storage) {
  const KEY = 'squish-data';
  window.storage = {
    load: async () => {
      try { return JSON.parse(localStorage.getItem(KEY)) || { version: 1, squishes: [] }; }
      catch { return { version: 1, squishes: [] }; }
    },
    save: async (d) => { localStorage.setItem(KEY, JSON.stringify(d)); return true; },
  };
}

function makeOptions(containerId, list, key, swatch) {
  const box = $(containerId);
  box.innerHTML = '';
  for (const [value, item] of Object.entries(list)) {
    if (item.hidden) continue;
    const btn = document.createElement('button');
    btn.className = 'option' + (current[key] === value ? ' selected' : '');
    if (swatch) {
      btn.classList.add('swatch');
      btn.style.background = item.stops ? `linear-gradient(135deg, ${item.stops.join(', ')})` : item.fill;
      btn.title = item.label;
    } else {
      btn.textContent = item.label;
    }
    btn.onclick = () => {
      current[key] = value;
      makeOptions(containerId, list, key, swatch);
      drawPreview();
    };
    box.appendChild(btn);
  }
}

function squishAnimation(el) {
  el.classList.remove('squished');
  void el.offsetWidth; // перезапуск анимации
  el.classList.add('squished');
}

// Сквиш как кликер: пока держишь, он сплющен; отпустишь, и он пружинит обратно.
function press(el) {
  el.classList.remove('squished', 'bounce');
  el.classList.add('pressed');
}

function release(el) {
  if (!el.classList.contains('pressed')) return;
  el.classList.remove('pressed');
  void el.offsetWidth; // перезапуск анимации
  el.classList.add('bounce');
}

function makePressable(el) {
  el.onpointerdown = (e) => { e.preventDefault(); press(el); };
  el.onpointerup = () => release(el);
  el.onpointerleave = () => release(el);
}

function drawPreview() {
  $('preview').innerHTML = squishSvg(current);
}

function drawGallery() {
  const gallery = $('gallery');
  gallery.innerHTML = '';
  const list = data.squishes.map(withDefaults);
  $('count').textContent = list.length ? `(${list.length})` : '';
  $('empty').style.display = list.length ? 'none' : 'block';

  // Новые сквиши показываем первыми.
  for (const s of [...list].reverse()) {
    const card = document.createElement('div');
    card.className = 'card';

    const pic = document.createElement('div');
    pic.className = 'squish-holder small';
    pic.innerHTML = squishSvg(s);
    pic.title = 'Нажми, чтобы достать и помять';
    pic.onclick = () => openSquish(s);
    if (s.id === openedId) card.classList.add('opened');

    const name = document.createElement('div');
    name.className = 'card-name';
    name.textContent = s.name;

    const del = document.createElement('button');
    del.className = 'delete';
    del.textContent = '🗑';
    del.title = 'Удалить';
    del.onclick = () => {
      if (!del.classList.contains('sure')) {
        del.classList.add('sure');
        del.textContent = 'Точно?';
        setTimeout(() => { del.classList.remove('sure'); del.textContent = '🗑'; }, 2500);
        return;
      }
      data.squishes = data.squishes.filter((x) => x.id !== s.id);
      save();
      drawGallery();
    };

    card.append(pic, name, del);
    gallery.appendChild(card);
  }
}

// Достаём сквиш из коллекции: он появляется большим, и его можно мять.
let openedId = null;
function openSquish(s) {
  const { id, created, ...look } = s;
  current = { ...DEFAULT_SQUISH, ...look };
  openedId = id;
  $('name').value = s.name;
  drawAllOptions();
  drawPreview();
  drawGallery();
  press($('preview'));
  setTimeout(() => release($('preview')), 150);
}

async function save() {
  await window.storage.save(data);
}

async function createSquish() {
  const squish = {
    ...current,
    name: $('name').value.trim() || 'Сквиш',
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    created: new Date().toISOString(),
  };
  data.squishes.push(squish);
  await save();
  drawGallery();
  $('name').value = '';
  squishAnimation($('preview'));
}

const OPTION_GROUPS = [
  ['shapes', SHAPES, 'shape'],
  ['colors', COLORS, 'color', true],
  ['eyes', EYES, 'eyes'],
  ['mouths', MOUTHS, 'mouth'],
  ['patterns', PATTERNS, 'pattern'],
  ['accessories', ACCESSORIES, 'accessory'],
];

function drawAllOptions() {
  for (const [id, list, key, swatch] of OPTION_GROUPS) makeOptions(id, list, key, swatch);
  $('cheeks').checked = current.cheeks;
  $('sparkles').checked = current.sparkles;
}

function randomSquish() {
  const pick = (list) => {
    const keys = Object.keys(list).filter((k) => !list[k].hidden);
    return keys[Math.floor(Math.random() * keys.length)];
  };
  for (const [, list, key] of OPTION_GROUPS) current[key] = pick(list);
  current.cheeks = Math.random() < 0.7;
  current.sparkles = Math.random() < 0.4;
  drawAllOptions();
  drawPreview();
  squishAnimation($('preview'));
}

// Вкладки: Мастерская и Потрогай.
window.currentView = 'workshop';
function showView(view) {
  window.currentView = view;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === view));
  $('workshop-view').classList.toggle('hidden', view !== 'workshop');
  $('touch-view').classList.toggle('hidden', view !== 'touch');
  if (view === 'touch') window.SquishTouch.show(); else window.SquishTouch.hide();
}

async function start() {
  document.querySelectorAll('.tab').forEach((t) => (t.onclick = () => { t.blur(); showView(t.dataset.view); }));
  const loaded = await window.storage.load();
  data = { version: 1, squishes: [], toys: [], ...loaded };
  if (!Array.isArray(data.toys)) data.toys = [];
  window.squishApp = { data: () => data, save };

  drawAllOptions();
  $('cheeks').onchange = (e) => { current.cheeks = e.target.checked; drawPreview(); };
  $('sparkles').onchange = (e) => { current.sparkles = e.target.checked; drawPreview(); };

  makePressable($('preview'));

  // Пробел жмёт сквиш, как клавиша (если не пишешь имя).
  document.addEventListener('keydown', (e) => {
    if (window.currentView === 'touch') return window.SquishTouch.key(e, true);
    if (e.code !== 'Space' || e.target.tagName === 'INPUT') return;
    e.preventDefault();
    if (!e.repeat) press($('preview'));
  });
  document.addEventListener('keyup', (e) => {
    if (window.currentView === 'touch') return window.SquishTouch.key(e, false);
    if (e.code === 'Space' && e.target.tagName !== 'INPUT') { e.preventDefault(); release($('preview')); }
  });
  $('create').onclick = createSquish;
  $('random').onclick = randomSquish;
  $('name').onkeydown = (e) => { if (e.key === 'Enter') createSquish(); };

  drawPreview();
  drawGallery();
  if (window.SquishTouch) window.SquishTouch.dataReady();
}

start();
