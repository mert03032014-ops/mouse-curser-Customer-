// Hatsune Miku imleç paketi (hayran işi, ticari değil — Piapro karakter lisansı).
// drawFrame(state, t) -> 256x256 SVG metni. t saniye cinsinden zaman.

const C = {
  line: '#1f2a33',
  skin: '#ffe9dc',
  hair: '#39c5bb',
  hairDark: '#1f9c93',
  hairLight: '#9ff2ea',
  top: '#cdd5da',
  topDark: '#a4b0b7',
  tie: '#39c5bb',
  black: '#2b3036',
  blackLight: '#454c55',
  teal: '#39c5bb',
  tieBand: '#ff4f7b',
  eye: '#0f4f4b',
  blush: '#ff9fb5',
  arrow: '#ffffff',
  key: '#f0fbfa',
  keyLit: '#39c5bb',
  board: '#2b3036',
  note: '#ff4f7b',
};
const S = 3;

function blinkAmount(t, period = 3.4) {
  const p = t % period;
  if (p < 0.08) return p / 0.08;
  if (p < 0.16) return 1 - (p - 0.08) / 0.08;
  return 0;
}

function eye(cx, cy, blink, look = 0) {
  const ry = 13.5 * (1 - blink * 0.92);
  const side = cx < 100 ? -1 : 1;
  if (ry < 2.5) {
    return `<path d="M${cx - 9} ${cy + 1} Q${cx} ${cy + 6} ${cx + 9} ${cy + 1}" fill="none" stroke="${C.line}" stroke-width="${S}" stroke-linecap="round"/>`;
  }
  const k = ry / 13.5;
  return `
  <g>
    <ellipse cx="${cx}" cy="${cy}" rx="9.5" ry="${ry}" fill="${C.eye}"/>
    <ellipse cx="${cx + look}" cy="${cy + 3 * k}" rx="7.2" ry="${9 * k}" fill="url(#iris)"/>
    <circle cx="${cx - 3 + look}" cy="${cy - 5 * k}" r="${3.6 * k}" fill="#fff"/>
    <circle cx="${cx + 3.5 + look}" cy="${cy + 5 * k}" r="${1.7 * k}" fill="#fff" opacity=".9"/>
    <path d="M${cx - 9.5} ${cy - ry * 0.55} Q${cx - 6} ${cy - ry - 1.5} ${cx} ${cy - ry - 1.2} Q${cx + 6} ${cy - ry - 1.5} ${cx + 9.5} ${cy - ry * 0.55}" fill="none" stroke="${C.line}" stroke-width="3" stroke-linecap="round"/>
    <path d="M${cx + side * 9} ${cy - ry * 0.6} l${side * 4} -3" stroke="${C.line}" stroke-width="2.6" stroke-linecap="round"/>
  </g>`;
}

// İkiz kuyruk: bağlama noktasından aşağı akan uzun tutam
function twinTail(side, sway) {
  const x0 = 100 + side * 46, y0 = 52;
  const o = side;
  const sw = sway * o;
  const d = `M${x0} ${y0 - 6}
    C${x0 + o * 34} ${y0 - 2} ${x0 + o * 44 + sw * 0.3} ${y0 + 50} ${x0 + o * 38 + sw * 0.6} ${y0 + 100}
    C${x0 + o * 34 + sw * 0.8} ${y0 + 130} ${x0 + o * 30 + sw} ${y0 + 148} ${x0 + o * 22 + sw * 1.2} ${y0 + 160}
    C${x0 + o * 18 + sw} ${y0 + 140} ${x0 + o * 14 + sw * 0.7} ${y0 + 110} ${x0 + o * 14 + sw * 0.5} ${y0 + 80}
    C${x0 + o * 12} ${y0 + 40} ${x0 + o * 4} ${y0 + 14} ${x0} ${y0 + 8} Z`;
  const shine = `M${x0 + o * 16} ${y0 + 6} C${x0 + o * 30} ${y0 + 30} ${x0 + o * 30 + sw * 0.4} ${y0 + 70} ${x0 + o * 27 + sw * 0.6} ${y0 + 100}`;
  return `<path d="${d}" fill="${C.hair}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    <path d="${shine}" fill="none" stroke="${C.hairLight}" stroke-width="3.5" stroke-linecap="round" opacity=".8"/>
    <path d="M${x0 + o * 10} ${y0 + 20} C${x0 + o * 20} ${y0 + 60} ${x0 + o * 22 + sw * 0.5} ${y0 + 100} ${x0 + o * 20 + sw * 0.9} ${y0 + 140}" fill="none" stroke="${C.hairDark}" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>`;
}

function hairTie(side) {
  const x = 100 + side * 46, y = 50;
  return `<g transform="rotate(${side * 20} ${x} ${y})">
    <rect x="${x - 8}" y="${y - 10}" width="16" height="18" rx="3" fill="${C.black}" stroke="${C.line}" stroke-width="2.5"/>
    <rect x="${x - 8}" y="${y - 10}" width="16" height="4" rx="1.5" fill="${C.tieBand}"/>
    <rect x="${x - 8}" y="${y + 4}" width="16" height="4" rx="1.5" fill="${C.tieBand}"/>
  </g>`;
}

function character({ t, mode, part = 'all' }) {
  const typing = mode === 'typing';
  const bob = Math.sin(t * Math.PI * 2 * 0.5) * 1.6;
  const blink = blinkAmount(t + 0.7);
  const legA = Math.sin(t * Math.PI * 2 * 0.9) * 14;
  const legB = Math.sin(t * Math.PI * 2 * 0.9 + Math.PI) * 14;
  const tapL = typing ? Math.max(0, Math.sin(t * Math.PI * 2 * 4)) : 0;
  const tapR = typing ? Math.max(0, Math.sin(t * Math.PI * 2 * 4 + Math.PI)) : 0;
  const look = typing ? 1.5 : Math.sin(t * Math.PI * 2 * 0.25) * 1.2;
  const headTilt = typing ? 4 + Math.sin(t * Math.PI * 2 * 2) * 1.2 : Math.sin(t * Math.PI * 2 * 0.5) * 3;
  const sway = Math.sin(t * Math.PI * 2 * 0.5 - 0.8) * 7;

  const leg = (x, ang) => `
    <g transform="rotate(${ang} ${x} 148)">
      <path d="M${x - 7} 146 L${x - 6.5} 160 L${x + 6.5} 160 L${x + 7} 146 Z" fill="${C.skin}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
      <path d="M${x - 7.5} 158 L${x - 6.5} 184 L${x + 6.5} 184 L${x + 7.5} 158 Z" fill="${C.black}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
      <path d="M${x - 7} 160.5 L${x + 7} 160.5" stroke="${C.teal}" stroke-width="3"/>
      <path d="M${x - 9} 182 Q${x - 10} 192 ${x + 1} 192 L${x + 10} 192 Q${x + 14} 186 ${x + 7} 182 Z" fill="${C.black}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
      <path d="M${x - 8} 190 L${x + 11} 190" stroke="${C.teal}" stroke-width="2.4" stroke-linecap="round"/>
    </g>`;

  // Kol: omuz -> dirsek ten, dirsek -> bilek çan şeklinde siyah kol (turkuaz kenar)
  const arm = (sx, sy, ex, ey, wx, wy) => {
    const dx = wx - ex, dy = wy - ey, L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L;
    const p = (x, y, w) => [x + nx * w, y + ny * w, x - nx * w, y - ny * w];
    const [a1, a2, a3, a4] = p(ex - dx / L * 2, ey - dy / L * 2, 5);
    const [b1, b2, b3, b4] = p(wx, wy, 10);
    const [c1, c2, c3, c4] = p(wx - dx / L * 3, wy - dy / L * 3, 9.2);
    return `
      <path d="M${sx} ${sy} L${ex} ${ey}" stroke="${C.line}" stroke-width="13" stroke-linecap="round"/>
      <path d="M${sx} ${sy} L${ex} ${ey}" stroke="${C.skin}" stroke-width="7" stroke-linecap="round"/>
      <path d="M${a1} ${a2} L${b1} ${b2} L${b3} ${b4} L${a3} ${a4} Z" fill="${C.black}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
      <path d="M${c1} ${c2} L${c3} ${c4}" stroke="${C.teal}" stroke-width="2.6" stroke-linecap="round"/>`;
  };
  const hand = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="6" fill="${C.skin}" stroke="${C.line}" stroke-width="${S}"/>`;

  let arms;
  if (typing) {
    const hl = 150 - tapL * 7, hr = 150 - tapR * 7;
    arms = `${arm(80, 124, 68, 134, 78, hl - 3)}${hand(82, hl + 1)}
      ${arm(120, 124, 132, 134, 122, hr - 3)}${hand(118, hr + 1)}
      ${tapL > 0.85 ? `<path d="M70 ${hl - 10} l-5 -5 M76 ${hl - 13} l-1 -7" stroke="${C.note}" stroke-width="2.6" stroke-linecap="round"/>` : ''}
      ${tapR > 0.85 ? `<path d="M130 ${hr - 10} l5 -5 M124 ${hr - 13} l1 -7" stroke="${C.note}" stroke-width="2.6" stroke-linecap="round"/>` : ''}`;
  } else {
    arms = `${arm(80, 124, 70, 134, 66, 148)}${hand(65, 153)}
      ${arm(120, 124, 130, 134, 134, 148)}${hand(135, 153)}`;
  }

  let keyboard = '';
  if (typing) {
    const lit = Math.floor(t * 8) % 10;
    let keys = '';
    for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) {
      const i = r * 5 + c;
      keys += `<rect x="${66 + c * 14}" y="${150 + r * 8}" width="11" height="6" rx="1.5" fill="${i === lit ? C.keyLit : C.key}"/>`;
    }
    keyboard = `<rect x="61" y="146" width="78" height="22" rx="5" fill="${C.board}" stroke="${C.line}" stroke-width="${S}"/>${keys}`;
  }

  const tails = `
  <g transform="translate(0 ${bob}) rotate(${headTilt * 0.5} 100 118)">
    ${twinTail(-1, sway)}
    ${twinTail(1, -sway)}
  </g>`;
  if (part === 'tails') return tails;
  return `${part === 'all' ? tails : ''}
  <g transform="translate(0 ${bob * 0.4})">
    ${leg(88, legA * (typing ? 0.35 : 1))}
    ${leg(112, legB * (typing ? 0.35 : 1))}
  </g>
  <g transform="translate(0 ${bob})">
    <!-- etek -->
    <path d="M70 140 L130 140 L138 160 Q100 166 62 160 Z" fill="${C.black}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    <path d="M64 157 Q100 163 136 157" fill="none" stroke="${C.teal}" stroke-width="2.6"/>
    <path d="M84 142 L80 161 M100 142 L100 163 M116 142 L120 161" stroke="${C.blackLight}" stroke-width="2"/>
    <!-- gri kolsuz üst -->
    <path d="M78 120 Q100 114 122 120 L126 144 Q100 148 74 144 Z" fill="${C.top}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    <path d="M86 118 L100 128 L114 118" fill="none" stroke="${C.topDark}" stroke-width="3" stroke-linejoin="round"/>
    <!-- kravat -->
    <path d="M96 125 L104 125 L106 141 L100 147 L94 141 Z" fill="${C.tie}" stroke="${C.line}" stroke-width="2.4" stroke-linejoin="round"/>
    <!-- 01 -->
    <text x="74" y="128" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="7" fill="${C.note}" transform="rotate(-12 74 128)">01</text>
    ${typing ? '' : arms}
  </g>
  ${keyboard ? `<g transform="translate(0 ${bob * 0.6})">${keyboard}</g>` : ''}
  ${typing ? `<g transform="translate(0 ${bob})">${arms}</g>` : ''}
  <g transform="translate(0 ${bob}) rotate(${headTilt} 100 118)">
    <!-- arka saç -->
    <path d="M54 88 Q50 40 100 34 Q150 40 146 88 Q148 112 138 124 Q130 116 128 106 L72 106 Q70 116 62 124 Q52 112 54 88 Z" fill="${C.hairDark}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    <!-- kulaklık bandı -->
    <path d="M58 70 Q60 30 100 30 Q140 30 142 70" fill="none" stroke="${C.line}" stroke-width="7"/>
    <path d="M58 70 Q60 30 100 30 Q140 30 142 70" fill="none" stroke="${C.blackLight}" stroke-width="3"/>
    <!-- yüz -->
    <ellipse cx="100" cy="86" rx="42" ry="38" fill="${C.skin}" stroke="${C.line}" stroke-width="${S}"/>
    ${eye(82, 92, blink, look)}
    ${eye(118, 92, blink, look)}
    <ellipse cx="70" cy="106" rx="8" ry="4.5" fill="${C.blush}" opacity=".55"/>
    <ellipse cx="130" cy="106" rx="8" ry="4.5" fill="${C.blush}" opacity=".55"/>
    ${typing
      ? `<path d="M96 108 Q100 112 104 108" fill="none" stroke="${C.line}" stroke-width="2.6" stroke-linecap="round"/>`
      : `<path d="M94 106 Q100 114 106 106 Z" fill="#ff7f9c" stroke="${C.line}" stroke-width="2.4" stroke-linejoin="round"/>`}
    <!-- kahkül: ortadan ayrık, sivri tutamlar -->
    <path d="M56 86 Q54 44 100 42 Q146 44 144 86
             Q138 72 134 66 Q130 80 122 84 Q120 70 114 62 Q110 76 102 80
             L100 58 L98 80 Q90 76 86 62 Q80 70 78 84 Q70 80 66 66 Q62 72 56 86 Z"
          fill="${C.hair}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    <path d="M74 52 Q86 46 96 47" fill="none" stroke="${C.hairLight}" stroke-width="4" stroke-linecap="round"/>
    <path d="M106 47 Q116 46 126 52" fill="none" stroke="${C.hairLight}" stroke-width="4" stroke-linecap="round"/>
    <!-- uzun yan tutamlar -->
    <path d="M58 76 Q50 104 58 130 Q64 112 66 92 Z" fill="${C.hair}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    <path d="M142 76 Q150 104 142 130 Q136 112 134 92 Z" fill="${C.hair}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    <!-- kulaklıklar -->
    <ellipse cx="55" cy="84" rx="8" ry="12" fill="${C.black}" stroke="${C.line}" stroke-width="2.6"/>
    <ellipse cx="55" cy="84" rx="3" ry="6" fill="${C.teal}"/>
    <ellipse cx="145" cy="84" rx="8" ry="12" fill="${C.black}" stroke="${C.line}" stroke-width="2.6"/>
    <ellipse cx="145" cy="84" rx="3" ry="6" fill="${C.teal}"/>
    <!-- mikrofon -->
    <path d="M52 94 Q56 114 82 112" fill="none" stroke="${C.line}" stroke-width="4" stroke-linecap="round"/>
    <path d="M52 94 Q56 114 82 112" fill="none" stroke="${C.blackLight}" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="84" cy="112" r="3.6" fill="${C.black}" stroke="${C.line}" stroke-width="2"/>
    <!-- tokalar -->
    ${hairTie(-1)}
    ${hairTie(1)}
  </g>`;
}

function defs() {
  return `
  <defs>
    <radialGradient id="iris" cx="50%" cy="70%" r="60%">
      <stop offset="0" stop-color="#a6fff5"/>
      <stop offset="1" stop-color="#1fb5a8"/>
    </radialGradient>
    <filter id="outline" x="-10%" y="-10%" width="120%" height="120%">
      <feMorphology in="SourceAlpha" operator="dilate" radius="4" result="d"/>
      <feFlood flood-color="#ffffff"/>
      <feComposite in2="d" operator="in" result="o"/>
      <feGaussianBlur in="SourceAlpha" stdDeviation="3" result="b"/>
      <feOffset in="b" dy="3" result="sb"/>
      <feFlood flood-color="#000" flood-opacity=".35"/>
      <feComposite in2="sb" operator="in" result="sh"/>
      <feMerge><feMergeNode in="sh"/><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>`;
}

function arrow() {
  return `<path d="M10 10 L10 150 L44 118 L66 166 L88 156 L66 110 L112 110 Z" fill="${C.arrow}" stroke="${C.line}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M22 34 L22 120" stroke="#d6f7f4" stroke-width="5" stroke-linecap="round"/>`;
}

function ibeam(t) {
  const on = (t % 1) < 0.6;
  return `<g opacity="${on ? 1 : 0.35}">
    <path d="M12 70 Q24 74 36 70 M24 72 L24 186 M12 188 Q24 184 36 188" fill="none" stroke="${C.line}" stroke-width="11" stroke-linecap="round"/>
    <path d="M12 70 Q24 74 36 70 M24 72 L24 186 M12 188 Q24 184 36 188" fill="none" stroke="${C.teal}" stroke-width="5" stroke-linecap="round"/>
  </g>`;
}

function drawFrame(state, t) {
  let body;
  if (state === 'normal') {
    // Hotspot: (14,14)
    const tr = 'translate(34 4) scale(0.72)';
    body = `<g transform="scale(1.4)">
      <g transform="${tr}">${character({ t, mode: 'idle', part: 'tails' })}</g>
      ${arrow()}
      <g transform="${tr}">${character({ t, mode: 'idle', part: 'body' })}</g></g>`;
  } else if (state === 'text') {
    const tr = 'translate(34 24) scale(0.95)';
    body = `<g transform="${tr}">${character({ t, mode: 'typing', part: 'tails' })}</g>
      ${ibeam(t)}
      <g transform="${tr}">${character({ t, mode: 'typing', part: 'body' })}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">${defs()}<g filter="url(#outline)">${body}</g></svg>`;
}

if (typeof module !== 'undefined') module.exports = { drawFrame };
