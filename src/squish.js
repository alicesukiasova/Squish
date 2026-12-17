// Здесь всё, из чего можно собрать сквиш, и как его нарисовать.
// Чтобы добавить новую форму, цвет, глазки или ротик, просто допиши их в список.

const SHAPES = {
  round:  { label: 'Круглый' },
  heart:  { label: 'Сердечко' },
  star:   { label: 'Звёздочка' },
  cat:    { label: 'Котик' },
  cloud:  { label: 'Облачко' },
};

const COLORS = {
  pink:   { label: 'Розовый',   fill: '#ffb3d1', dark: '#e57fa8' },
  peach:  { label: 'Персик',    fill: '#ffcfa8', dark: '#e9a072' },
  lemon:  { label: 'Лимонный',  fill: '#fff1a0', dark: '#e0c95a' },
  mint:   { label: 'Мятный',    fill: '#b8f0d2', dark: '#7cc9a0' },
  sky:    { label: 'Небесный',  fill: '#b5dcff', dark: '#7fb0e0' },
  lilac:  { label: 'Сиреневый', fill: '#d9c2ff', dark: '#a98bdf' },
};

const EYES = {
  dots:    { label: 'Точки' },
  shiny:   { label: 'Блестящие' },
  happy:   { label: 'Довольные' },
};

const MOUTHS = {
  smile:  { label: 'Улыбка' },
  oh:     { label: 'Ой!' },
  tongue: { label: 'Язычок' },
};

// Если в будущем у сквиша появятся новые свойства, допиши их сюда.
// Старые сквиши просто получат значение по умолчанию и ничего не сломается.
const DEFAULT_SQUISH = {
  name: 'Сквиш',
  shape: 'round',
  color: 'pink',
  eyes: 'shiny',
  mouth: 'smile',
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

function bodySvg(shape, c) {
  const style = `fill="${c.fill}" stroke="${c.dark}" stroke-width="4" stroke-linejoin="round"`;
  switch (shape) {
    case 'heart':
      return `<path ${style} d="M100 178 C 18 124, 14 52, 66 46 C 86 44, 98 58, 100 68 C 102 58, 114 44, 134 46 C 186 52, 182 124, 100 178 Z"/>`;
    case 'star':
      return `<path ${style} d="${starPath(100, 112, 88, 46, 5)}"/>`;
    case 'cat':
      return `<path ${style} d="M42 82 L48 28 L86 62 Z"/>
              <path ${style} d="M158 82 L152 28 L114 62 Z"/>
              <ellipse ${style} cx="100" cy="112" rx="76" ry="64"/>
              <path fill="${c.dark}" opacity=".35" d="M52 70 L55 42 L74 60 Z M148 70 L145 42 L126 60 Z"/>`;
    case 'cloud':
      return `<g ${style}>
                <circle cx="62" cy="118" r="40"/><circle cx="138" cy="118" r="40"/>
                <circle cx="100" cy="88" r="48"/><rect x="62" y="108" width="76" height="50"/>
              </g>
              <g fill="${c.fill}"><circle cx="62" cy="118" r="38"/><circle cx="138" cy="118" r="38"/>
                <circle cx="100" cy="88" r="46"/><rect x="60" y="100" width="80" height="56"/></g>`;
    case 'round':
    default:
      return `<ellipse ${style} cx="100" cy="112" rx="80" ry="70"/>`;
  }
}

function eyesSvg(type) {
  const L = 76, R = 124, Y = 108;
  switch (type) {
    case 'dots':
      return `<circle cx="${L}" cy="${Y}" r="6" fill="#3b2a35"/><circle cx="${R}" cy="${Y}" r="6" fill="#3b2a35"/>`;
    case 'happy':
      return `<path d="M${L - 10} ${Y + 3} Q ${L} ${Y - 9} ${L + 10} ${Y + 3}" fill="none" stroke="#3b2a35" stroke-width="5" stroke-linecap="round"/>
              <path d="M${R - 10} ${Y + 3} Q ${R} ${Y - 9} ${R + 10} ${Y + 3}" fill="none" stroke="#3b2a35" stroke-width="5" stroke-linecap="round"/>`;
    case 'shiny':
    default:
      return [L, R].map(x => `
        <ellipse cx="${x}" cy="${Y}" rx="11" ry="13" fill="#3b2a35"/>
        <circle cx="${x + 4}" cy="${Y - 5}" r="4.5" fill="#fff"/>
        <circle cx="${x - 4}" cy="${Y + 5}" r="2" fill="#fff"/>`).join('');
  }
}

function mouthSvg(type) {
  switch (type) {
    case 'oh':
      return `<ellipse cx="100" cy="132" rx="7" ry="9" fill="#7a3550"/>`;
    case 'tongue':
      return `<path d="M88 128 Q 100 140 112 128" fill="none" stroke="#3b2a35" stroke-width="4" stroke-linecap="round"/>
              <path d="M95 134 Q 100 146 105 134 Z" fill="#ff7fa3"/>`;
    case 'smile':
    default:
      return `<path d="M90 128 Q 100 138 110 128" fill="none" stroke="#3b2a35" stroke-width="4" stroke-linecap="round"/>`;
  }
}

function sparklesSvg() {
  const spark = (x, y, s) =>
    `<path d="M${x} ${y - s} L${x + s * 0.3} ${y - s * 0.3} L${x + s} ${y} L${x + s * 0.3} ${y + s * 0.3} L${x} ${y + s} L${x - s * 0.3} ${y + s * 0.3} L${x - s} ${y} L${x - s * 0.3} ${y - s * 0.3} Z" fill="#fff" opacity=".9"/>`;
  return spark(60, 70, 9) + spark(150, 150, 7) + spark(140, 78, 5) + spark(52, 150, 5);
}

function squishSvg(raw) {
  const s = withDefaults(raw);
  const c = COLORS[s.color] || COLORS.pink;
  return `
  <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="100" cy="188" rx="62" ry="8" fill="#000" opacity=".08"/>
    ${bodySvg(s.shape, c)}
    <ellipse cx="68" cy="76" rx="16" ry="9" fill="#fff" opacity=".45" transform="rotate(-25 68 76)"/>
    ${s.cheeks ? `<ellipse cx="62" cy="124" rx="10" ry="6" fill="#ff7fa3" opacity=".45"/><ellipse cx="138" cy="124" rx="10" ry="6" fill="#ff7fa3" opacity=".45"/>` : ''}
    ${eyesSvg(s.eyes)}
    ${mouthSvg(s.mouth)}
    ${s.sparkles ? sparklesSvg() : ''}
  </svg>`;
}
