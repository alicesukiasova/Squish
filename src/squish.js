// Здесь всё, из чего можно собрать сквиш, и как его нарисовать.
// Чтобы добавить новую форму, цвет, глазки, ротик, узор или украшение,
// просто допиши их в список.

const SHAPES = {
  round:      { label: 'Круглый',   top: 42,
                parts: ['<ellipse cx="100" cy="112" rx="80" ry="70"/>'] },
  heart:      { label: 'Сердечко',  top: 62,
                parts: ['<path d="M100 178 C 18 124, 14 52, 66 46 C 86 44, 98 58, 100 68 C 102 58, 114 44, 134 46 C 186 52, 182 124, 100 178 Z"/>'] },
  star:       { label: 'Звёздочка', top: 30,
                parts: () => [`<path d="${starPath(100, 112, 88, 46, 5)}"/>`] },
  cat:        { label: 'Котик',     top: 50,
                parts: ['<path d="M42 82 L48 28 L86 62 Z"/>', '<path d="M158 82 L152 28 L114 62 Z"/>',
                        '<ellipse cx="100" cy="112" rx="76" ry="64"/>'],
                details: (c) => `<path fill="${c.dark}" opacity=".35" d="M52 70 L55 42 L74 60 Z M148 70 L145 42 L126 60 Z"/>` },
  bear:       { label: 'Мишка',     top: 50,
                parts: ['<circle cx="48" cy="62" r="24"/>', '<circle cx="152" cy="62" r="24"/>',
                        '<ellipse cx="100" cy="114" rx="78" ry="66"/>'],
                details: (c) => `<g fill="${c.dark}" opacity=".35"><circle cx="48" cy="62" r="12"/><circle cx="152" cy="62" r="12"/></g>` },
  bunny:      { label: 'Зайчик',    top: 62,
                parts: ['<ellipse cx="72" cy="50" rx="15" ry="40"/>', '<ellipse cx="128" cy="50" rx="15" ry="40"/>',
                        '<ellipse cx="100" cy="120" rx="76" ry="60"/>'],
                details: (c) => `<g fill="#ff9fc0" opacity=".6"><ellipse cx="72" cy="48" rx="7" ry="28"/><ellipse cx="128" cy="48" rx="7" ry="28"/></g>` },
  frog:       { label: 'Лягушка',   top: 46,
                parts: ['<circle cx="64" cy="70" r="26"/>', '<circle cx="136" cy="70" r="26"/>',
                        '<ellipse cx="100" cy="122" rx="82" ry="58"/>'],
                details: () => `<g fill="#fff" opacity=".7"><circle cx="64" cy="66" r="11"/><circle cx="136" cy="66" r="11"/></g>` },
  cloud:      { label: 'Облачко',   top: 40,
                parts: ['<circle cx="62" cy="118" r="40"/>', '<circle cx="138" cy="118" r="40"/>',
                        '<circle cx="100" cy="88" r="48"/>', '<rect x="62" y="108" width="76" height="50"/>'] },
  drop:       { label: 'Капелька',  top: 30,
                parts: ['<path d="M100 22 C 130 62, 178 92, 178 124 C 178 166, 144 184, 100 184 C 56 184, 22 166, 22 124 C 22 92, 70 62, 100 22 Z"/>'] },
  strawberry: { label: 'Клубничка', top: 44,
                parts: ['<path d="M100 182 C 50 170, 20 120, 26 82 C 30 56, 60 48, 100 50 C 140 48, 170 56, 174 82 C 180 120, 150 170, 100 182 Z"/>'],
                details: () => `<path fill="#7fd18b" stroke="#4fa65e" stroke-width="3" stroke-linejoin="round"
                  d="M100 58 L80 40 L90 62 L62 56 L84 70 L100 64 L116 70 L138 56 L110 62 L120 40 Z"/>` },
  ghost:      { label: 'Привидение', top: 36,
                parts: ['<path d="M30 180 L30 100 C 30 52, 62 34, 100 34 C 138 34, 170 52, 170 100 L170 180 Q 156 166, 142 180 Q 128 166, 114 180 Q 100 166, 86 180 Q 72 166, 58 180 Q 44 166, 30 180 Z"/>'] },
  keycap:     { label: 'Клавиша', hidden: true,   top: 46,
                parts: ['<rect x="22" y="40" width="156" height="140" rx="26"/>'],
                details: (c) => keycapTop(c) },
  clicker:    { label: 'Водяной кликер', hidden: true, top: 46,
                parts: ['<rect x="22" y="40" width="156" height="140" rx="26"/>'],
                details: (c) => keycapTop(c) + waterInside() },
  smasher:    { label: 'Смашер', hidden: true,    top: 44,
                parts: ['<path d="M24 172 C 16 92, 58 42, 100 42 C 142 42, 184 92, 176 172 Q 100 188, 24 172 Z"/>'],
                details: (c) => `<path d="M30 160 Q 100 176 170 160" fill="none" stroke="${c.dark}" stroke-width="3" opacity=".4" stroke-linecap="round"/>` },
  taba:       { label: 'Таба', hidden: true,      top: 40,
                parts: ['<rect x="20" y="36" width="160" height="146" rx="44"/>'],
                details: (c) => `<rect x="34" y="150" width="132" height="20" rx="10" fill="${c.dark}" opacity=".15"/>` },
  paw:        { label: 'Таба-лапка', hidden: true, top: 46,
                parts: ['<circle cx="42" cy="82" r="22"/>', '<circle cx="78" cy="56" r="23"/>',
                        '<circle cx="122" cy="56" r="23"/>', '<circle cx="158" cy="82" r="22"/>',
                        '<ellipse cx="100" cy="134" rx="68" ry="52"/>'],
                details: () => `<g fill="#ff9fc0" opacity=".75"><ellipse cx="42" cy="80" rx="11" ry="12"/><ellipse cx="78" cy="53" rx="12" ry="13"/>
                                <ellipse cx="122" cy="53" rx="12" ry="13"/><ellipse cx="158" cy="80" rx="11" ry="12"/></g>` },
  butter:     { label: 'Масло', hidden: true,     top: 62,
                parts: ['<rect x="20" y="60" width="160" height="118" rx="16"/>'],
                details: (c) => `<rect x="20" y="60" width="160" height="30" rx="16" fill="#fff" opacity=".4"/>
                  <path d="M20 88 L180 88" stroke="${c.dark}" stroke-width="3" opacity=".5"/>
                  <path d="M150 88 L150 104 Q 150 112 156 112 Q 162 112 162 104 L162 88 Z" fill="#fff" opacity=".45"/>` },
};

// Верхушка клавиши (как у кнопки на клавиатуре).
function keycapTop(c) {
  return `<rect x="38" y="46" width="124" height="112" rx="20" fill="#fff" opacity=".3" stroke="${c.dark}" stroke-width="3" stroke-opacity=".5"/>
          <path d="M22 160 L38 150 M178 160 L162 150" stroke="${c.dark}" stroke-width="3" opacity=".4"/>`;
}

// Водичка с пузырьками и блёстками внутри кликера.
function waterInside() {
  return `<path d="M38 112 Q 58 102 80 112 T 120 112 T 162 112 L162 138 Q 162 158 142 158 L58 158 Q 38 158 38 138 Z" fill="#6cc6ff" opacity=".45"/>
          <g fill="#fff" opacity=".85"><circle cx="58" cy="140" r="4"/><circle cx="70" cy="128" r="2.5"/>
            <circle cx="146" cy="134" r="5"/><circle cx="134" cy="146" r="2.5"/><circle cx="152" cy="120" r="2"/></g>
          <g fill="#ffd84d"><circle cx="90" cy="150" r="2"/><circle cx="114" cy="146" r="2"/><circle cx="124" cy="154" r="1.6"/><circle cx="50" cy="124" r="1.6"/></g>`;
}

const COLORS = {
  pink:    { label: 'Розовый',      fill: '#ffb3d1', dark: '#e57fa8' },
  coral:   { label: 'Коралловый',   fill: '#ffa8a0', dark: '#e0706a' },
  peach:   { label: 'Персик',       fill: '#ffcfa8', dark: '#e9a072' },
  orange:  { label: 'Апельсин',     fill: '#ffc36b', dark: '#e09a3a' },
  lemon:   { label: 'Лимонный',     fill: '#fff1a0', dark: '#e0c95a' },
  mint:    { label: 'Мятный',       fill: '#b8f0d2', dark: '#7cc9a0' },
  green:   { label: 'Травка',       fill: '#a8e08a', dark: '#6fb352' },
  sky:     { label: 'Небесный',     fill: '#b5dcff', dark: '#7fb0e0' },
  blue:    { label: 'Синий',        fill: '#8fb4ff', dark: '#5a82d8' },
  lilac:   { label: 'Сиреневый',    fill: '#d9c2ff', dark: '#a98bdf' },
  milk:    { label: 'Молочный',     fill: '#fffaf0', dark: '#d9cbb5' },
  choco:   { label: 'Шоколад',      fill: '#c9a080', dark: '#8f6247' },
  grey:    { label: 'Серенький',    fill: '#dcdce6', dark: '#a3a3b8' },
  butter:  { label: 'Масло',        fill: '#ffe38a', dark: '#dcae3c' },
  water:   { label: 'Прозрачный',   fill: '#e3f6ff', dark: '#93cbe8' },
  rainbow: { label: 'Радуга',       dark: '#c58fd8', stops: ['#ffb3b3', '#ffd9a0', '#fff3a0', '#b8f0c0', '#b5d8ff', '#d9c2ff'] },
  candy:   { label: 'Сахарная вата', dark: '#b39ae0', stops: ['#ffc2e0', '#c2e0ff'] },
  sunset:  { label: 'Закат',        dark: '#e58a8a', stops: ['#ffe08a', '#ffb08a', '#ff9ec4'] },
  galaxy:  { label: 'Космос',       dark: '#7a6ad0', stops: ['#c9b5ff', '#9fa8ff', '#e0a8ff'] },
};

const EYES = {
  shiny:  { label: 'Блестящие' },
  dots:   { label: 'Точки' },
  happy:  { label: 'Довольные' },
  sleepy: { label: 'Сонные' },
  wink:   { label: 'Подмигивает' },
  stars:  { label: 'Звёздочки' },
  hearts: { label: 'Сердечки' },
  cry:    { label: 'Плачет' },
};

const MOUTHS = {
  smile:  { label: 'Улыбка' },
  grin:   { label: 'Хохочет' },
  oh:     { label: 'Ой!' },
  tongue: { label: 'Язычок' },
  cat:    { label: 'Котячий' },
  tooth:  { label: 'Зубик' },
  kiss:   { label: 'Чмок' },
  wavy:   { label: 'Стесняется' },
};

const PATTERNS = {
  none:      { label: 'Без узора' },
  dots:      { label: 'Горошек' },
  stripes:   { label: 'Полоски' },
  sprinkles: { label: 'Посыпка' },
  hearts:    { label: 'Сердечки' },
  seeds:     { label: 'Семечки' },
};

const ACCESSORIES = {
  none:    { label: 'Ничего' },
  bow:     { label: 'Бантик' },
  crown:   { label: 'Корона' },
  flower:  { label: 'Цветочек' },
  partyhat:{ label: 'Колпачок' },
  sprout:  { label: 'Росточек' },
  glasses: { label: 'Очки' },
};

// Если в будущем у сквиша появятся новые свойства, допиши их сюда.
// Старые сквиши просто получат значение по умолчанию и ничего не сломается.
const DEFAULT_SQUISH = {
  name: 'Сквиш',
  shape: 'round',
  color: 'pink',
  eyes: 'shiny',
  mouth: 'smile',
  pattern: 'none',
  accessory: 'none',
  cheeks: true,
  sparkles: false,
};

function withDefaults(squish) {
  return { ...DEFAULT_SQUISH, ...squish };
}

function starPath(cx, cy, outer, inner, points) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / points) * i - Math.PI / 2;
    d += (i === 0 ? 'M' : 'L') + (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a)).toFixed(1) + ' ';
  }
  return d + 'Z';
}

function heartPath(x, y, s) {
  return `M${x} ${y + s * 0.9} C ${x - s * 1.4} ${y}, ${x - s * 0.7} ${y - s}, ${x} ${y - s * 0.35} C ${x + s * 0.7} ${y - s}, ${x + s * 1.4} ${y}, ${x} ${y + s * 0.9} Z`;
}

const INK = '#3b2a35';

function eyesSvg(type) {
  const L = 76, R = 124, Y = 108;
  const shiny = (x) => `
    <ellipse cx="${x}" cy="${Y}" rx="11" ry="13" fill="${INK}"/>
    <circle cx="${x + 4}" cy="${Y - 5}" r="4.5" fill="#fff"/>
    <circle cx="${x - 4}" cy="${Y + 5}" r="2" fill="#fff"/>`;
  const arc = (x, up) => `<path d="M${x - 10} ${Y + (up ? 3 : -2)} Q ${x} ${Y + (up ? -9 : 8)} ${x + 10} ${Y + (up ? 3 : -2)}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`;
  switch (type) {
    case 'dots':   return `<circle cx="${L}" cy="${Y}" r="6" fill="${INK}"/><circle cx="${R}" cy="${Y}" r="6" fill="${INK}"/>`;
    case 'happy':  return arc(L, true) + arc(R, true);
    case 'sleepy': return arc(L, false) + arc(R, false);
    case 'wink':   return shiny(L) + arc(R, true);
    case 'stars':  return [L, R].map(x => `<path d="${starPath(x, Y, 13, 6, 5)}" fill="#ffd84d" stroke="#e0a800" stroke-width="2" stroke-linejoin="round"/>`).join('');
    case 'hearts': return [L, R].map(x => `<path d="${heartPath(x, Y, 11)}" fill="#ff4f7e"/>`).join('');
    case 'cry':    return shiny(L) + shiny(R) +
                     `<path d="M${L - 6} ${Y + 14} Q ${L - 12} ${Y + 26} ${L - 6} ${Y + 28} Q ${L} ${Y + 26} ${L - 6} ${Y + 14} Z" fill="#7fc8ff"/>`;
    case 'shiny':
    default:       return shiny(L) + shiny(R);
  }
}

function mouthSvg(type) {
  const line = (d) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  switch (type) {
    case 'oh':     return `<ellipse cx="100" cy="132" rx="7" ry="9" fill="#7a3550"/>`;
    case 'tongue': return line('M88 128 Q 100 140 112 128') + `<path d="M95 134 Q 100 146 105 134 Z" fill="#ff7fa3"/>`;
    case 'grin':   return `<path d="M86 126 L114 126 Q 112 146 100 146 Q 88 146 86 126 Z" fill="#7a3550"/>
                           <path d="M92 140 Q 100 134 108 140 Q 104 146 100 146 Q 96 146 92 140 Z" fill="#ff7fa3"/>`;
    case 'cat':    return line('M88 128 Q 94 136 100 128 Q 106 136 112 128');
    case 'tooth':  return line('M88 127 Q 100 137 112 127') + `<rect x="96" y="131" width="8" height="8" rx="2" fill="#fff" stroke="${INK}" stroke-width="1.5"/>`;
    case 'kiss':   return line('M97 124 Q 106 127 100 131 Q 106 135 97 138');
    case 'wavy':   return line('M86 132 Q 91 126 96 132 Q 101 138 106 132 Q 111 126 116 132');
    case 'smile':
    default:       return line('M90 128 Q 100 138 110 128');
  }
}

function patternSvg(type) {
  let out = '';
  switch (type) {
    case 'dots':
      for (let y = 20; y < 200; y += 30)
        for (let x = (y / 30) % 2 ? 15 : 30; x < 200; x += 30)
          out += `<circle cx="${x}" cy="${y}" r="6"/>`;
      return `<g fill="#fff" opacity=".55">${out}</g>`;
    case 'stripes':
      for (let i = -200; i < 200; i += 28)
        out += `<line x1="${i}" y1="200" x2="${i + 200}" y2="0"/>`;
      return `<g stroke="#fff" stroke-width="10" opacity=".4">${out}</g>`;
    case 'sprinkles': {
      const cols = ['#ff6b9a', '#ffd84d', '#6bd0ff', '#8be08a', '#b48cff', '#fff'];
      let n = 7;
      for (let y = 25; y < 200; y += 22)
        for (let x = 20; x < 200; x += 26) {
          n = (n * 37 + 11) % 101;
          const a = (n * 7) % 180, dx = (n % 9) - 4;
          out += `<line x1="${x + dx - 4}" y1="${y}" x2="${x + dx + 4}" y2="${y}" stroke="${cols[n % cols.length]}" transform="rotate(${a} ${x + dx} ${y})"/>`;
        }
      return `<g stroke-width="4" stroke-linecap="round">${out}</g>`;
    }
    case 'hearts':
      for (let y = 25; y < 200; y += 34)
        for (let x = (y / 34) % 2 > 1 ? 20 : 37; x < 200; x += 34)
          out += `<path d="${heartPath(x, y, 7)}"/>`;
      return `<g fill="#fff" opacity=".6">${out}</g>`;
    case 'seeds':
      for (let y = 20; y < 200; y += 22)
        for (let x = (y / 22) % 2 > 1 ? 14 : 25; x < 200; x += 22)
          out += `<ellipse cx="${x}" cy="${y}" rx="2.5" ry="4"/>`;
      return `<g fill="#fff6b0" opacity=".9">${out}</g>`;
    default:
      return '';
  }
}

function accessorySvg(type, top) {
  switch (type) {
    case 'bow': {
      const x = 130, y = top + 10;
      return `<g stroke="#d6336c" stroke-width="3" stroke-linejoin="round">
        <path d="M${x} ${y} L${x - 24} ${y - 14} L${x - 24} ${y + 14} Z" fill="#ff6b9a"/>
        <path d="M${x} ${y} L${x + 24} ${y - 14} L${x + 24} ${y + 14} Z" fill="#ff6b9a"/>
        <circle cx="${x}" cy="${y}" r="7" fill="#ff8fb3"/></g>`;
    }
    case 'crown': {
      const y = Math.max(top + 6, 42);
      return `<path d="M72 ${y} L68 ${y - 30} L84 ${y - 16} L100 ${y - 36} L116 ${y - 16} L132 ${y - 30} L128 ${y} Z"
                fill="#ffd84d" stroke="#d9a400" stroke-width="3" stroke-linejoin="round"/>
              <circle cx="100" cy="${y - 10}" r="4" fill="#ff6b9a"/>
              <circle cx="84" cy="${y - 8}" r="3" fill="#6bd0ff"/><circle cx="116" cy="${y - 8}" r="3" fill="#6bd0ff"/>`;
    }
    case 'flower': {
      const x = 134, y = top + 10;
      let petals = '';
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 / 5) * i;
        petals += `<circle cx="${(x + 11 * Math.cos(a)).toFixed(1)}" cy="${(y + 11 * Math.sin(a)).toFixed(1)}" r="8"/>`;
      }
      return `<g fill="#fff" stroke="#f2a7c3" stroke-width="2">${petals}</g><circle cx="${x}" cy="${y}" r="7" fill="#ffd84d"/>`;
    }
    case 'partyhat': {
      const y = Math.max(top + 8, 66);
      return `<path d="M76 ${y} L100 ${y - 52} L124 ${y} Z" fill="#8fb4ff" stroke="#5a82d8" stroke-width="3" stroke-linejoin="round"/>
              <path d="M86 ${y - 20} L114 ${y - 20} M93 ${y - 36} L107 ${y - 36}" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
              <circle cx="100" cy="${y - 54}" r="8" fill="#ff6b9a"/>`;
    }
    case 'sprout': {
      const y = top + 4;
      return `<path d="M100 ${y} Q 98 ${y - 14} 100 ${y - 24}" fill="none" stroke="#4fa65e" stroke-width="4" stroke-linecap="round"/>
              <path d="M100 ${y - 22} Q 82 ${y - 40} 70 ${y - 26} Q 84 ${y - 14} 100 ${y - 22} Z" fill="#8be08a" stroke="#4fa65e" stroke-width="3"/>
              <path d="M100 ${y - 22} Q 118 ${y - 40} 130 ${y - 26} Q 116 ${y - 14} 100 ${y - 22} Z" fill="#8be08a" stroke="#4fa65e" stroke-width="3"/>`;
    }
    case 'glasses':
      return `<g fill="#fff" fill-opacity=".2" stroke="${INK}" stroke-width="4">
                <circle cx="76" cy="108" r="19"/><circle cx="124" cy="108" r="19"/></g>
              <path d="M95 106 Q 100 101 105 106" fill="none" stroke="${INK}" stroke-width="4"/>`;
    default:
      return '';
  }
}

let svgCounter = 0;

function squishSvg(raw) {
  const s = withDefaults(raw);
  const shape = SHAPES[s.shape] || SHAPES.round;
  const c = COLORS[s.color] || COLORS.pink;
  const id = 'sq' + (++svgCounter);
  const parts = (typeof shape.parts === 'function' ? shape.parts() : shape.parts).join('');

  let defs = `<clipPath id="${id}-clip">${parts}</clipPath>`;
  let fill = c.fill;
  if (c.stops) {
    defs += `<linearGradient id="${id}-grad" x1="0" y1="0" x2="0.4" y2="1">` +
      c.stops.map((col, i) => `<stop offset="${i / (c.stops.length - 1)}" stop-color="${col}"/>`).join('') +
      `</linearGradient>`;
    fill = `url(#${id}-grad)`;
  }

  return `
  <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
    <defs>${defs}</defs>
    <ellipse cx="100" cy="190" rx="62" ry="7" fill="#000" opacity=".08"/>
    <g fill="${c.dark}" stroke="${c.dark}" stroke-width="8" stroke-linejoin="round">${parts}</g>
    <g fill="${fill}">${parts}</g>
    <g clip-path="url(#${id}-clip)">
      ${patternSvg(s.pattern)}
      <ellipse cx="68" cy="76" rx="16" ry="9" fill="#fff" opacity=".45" transform="rotate(-25 68 76)"/>
    </g>
    ${shape.details ? shape.details(c) : ''}
    ${s.cheeks ? `<ellipse cx="62" cy="126" rx="10" ry="6" fill="#ff7fa3" opacity=".45"/><ellipse cx="138" cy="126" rx="10" ry="6" fill="#ff7fa3" opacity=".45"/>` : ''}
    ${eyesSvg(s.eyes)}
    ${mouthSvg(s.mouth)}
    ${accessorySvg(s.accessory, shape.top)}
    ${s.sparkles ? sparklesSvg() : ''}
  </svg>`;
}

function sparklesSvg() {
  const spark = (x, y, s) =>
    `<path d="M${x} ${y - s} L${x + s * 0.3} ${y - s * 0.3} L${x + s} ${y} L${x + s * 0.3} ${y + s * 0.3} L${x} ${y + s} L${x - s * 0.3} ${y + s * 0.3} L${x - s} ${y} L${x - s * 0.3} ${y - s * 0.3} Z" fill="#fff" opacity=".9"/>`;
  return spark(56, 70, 9) + spark(150, 152, 7) + spark(146, 80, 5) + spark(50, 152, 5);
}
