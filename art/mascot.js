// Maskot karakter: kodla çizilen, animasyonlu chibi imleç.
// drawFrame(state, t) -> 256x256 SVG metni. t saniye cinsinden zaman.

const C = {
  line: '#2d2140',
  skin: '#ffe6d6',
  skinShade: '#f7cdb8',
  hair: '#b79cff',
  hairDark: '#8f6fe8',
  hairLight: '#d9cbff',
  hoodie: '#7c5cff',
  hoodieDark: '#5b3fd6',
  hoodieLight: '#9d85ff',
  eye: '#3b2470',
  eyeIris: '#7c5cff',
  blush: '#ff8fb1',
  shoe: '#ffffff',
  sock: '#2d2140',
  arrow: '#ffffff',
  key: '#f4f1ff',
  keyLit: '#ffd84d',
  board: '#3a3352',
};

const S = 3; // çizgi kalınlığı

function blinkAmount(t, period = 3.2) {
  const p = t % period;
  if (p < 0.08) return p / 0.08;
  if (p < 0.16) return 1 - (p - 0.08) / 0.08;
  return 0;
}

function eye(cx, cy, blink, look = 0) {
  const ry = 13 * (1 - blink * 0.92);
  if (ry < 2.5) {
    return `<path d="M${cx - 9} ${cy + 1} Q${cx} ${cy + 6} ${cx + 9} ${cy + 1}" fill="none" stroke="${C.line}" stroke-width="${S}" stroke-linecap="round"/>`;
  }
  const k = ry / 13;
  return `
  <g>
    <ellipse cx="${cx}" cy="${cy}" rx="9.5" ry="${ry}" fill="${C.eye}"/>
    <ellipse cx="${cx + look}" cy="${cy + 3 * k}" rx="7" ry="${8.5 * k}" fill="url(#iris)"/>
    <circle cx="${cx - 3 + look}" cy="${cy - 5 * k}" r="${3.6 * k}" fill="#fff"/>
    <circle cx="${cx + 3.5 + look}" cy="${cy + 5 * k}" r="${1.7 * k}" fill="#fff" opacity=".9"/>
    <path d="M${cx - 9.5} ${cy - ry * 0.55} Q${cx - 6} ${cy - ry - 1.5} ${cx} ${cy - ry - 1.2} Q${cx + 6} ${cy - ry - 1.5} ${cx + 9.5} ${cy - ry * 0.55}" fill="none" stroke="${C.line}" stroke-width="3" stroke-linecap="round"/>
    <path d="M${cx + (cx < 100 ? -9 : 9)} ${cy - ry * 0.6} l${cx < 100 ? -4 : 4} -3" stroke="${C.line}" stroke-width="2.6" stroke-linecap="round"/>
  </g>`;
}

// Karakter: yerel koordinatlar, oturma çizgisi y=150, merkez x=100
function character({ t, mode }) {
  const bob = Math.sin(t * Math.PI * 2 * 0.5) * 1.6; // nefes
  const blink = blinkAmount(t + 0.7);
  const legA = Math.sin(t * Math.PI * 2 * 0.9) * 14;
  const legB = Math.sin(t * Math.PI * 2 * 0.9 + Math.PI) * 14;
  const typing = mode === 'typing';
  const tapL = typing ? Math.max(0, Math.sin(t * Math.PI * 2 * 4)) : 0;
  const tapR = typing ? Math.max(0, Math.sin(t * Math.PI * 2 * 4 + Math.PI)) : 0;
  const look = typing ? 1.5 : Math.sin(t * Math.PI * 2 * 0.25) * 1.2;
  const headTilt = typing ? 4 + Math.sin(t * Math.PI * 2 * 2) * 1.2 : Math.sin(t * Math.PI * 2 * 0.5) * 3;

  const leg = (x, ang) => `
    <g transform="rotate(${ang} ${x} 148)">
      <path d="M${x - 7} 146 L${x - 6} 176 L${x + 6} 176 L${x + 7} 146 Z" fill="${C.skin}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
      <path d="M${x - 6.5} 168 L${x + 6.5} 168 L${x + 6} 178 L${x - 6} 178 Z" fill="${C.sock}"/>
      <path d="M${x - 9} 176 Q${x - 10} 188 ${x + 1} 188 L${x + 10} 188 Q${x + 14} 182 ${x + 7} 176 Z" fill="${C.shoe}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    </g>`;

  // Kollar
  let arms;
  if (typing) {
    const hl = 150 - tapL * 7, hr = 150 - tapR * 7;
    arms = `
      <path d="M74 126 Q64 138 80 ${hl}" fill="none" stroke="${C.line}" stroke-width="17" stroke-linecap="round"/>
      <path d="M74 126 Q64 138 80 ${hl}" fill="none" stroke="${C.hoodie}" stroke-width="11" stroke-linecap="round"/>
      <ellipse cx="82" cy="${hl + 1}" rx="7.5" ry="6" fill="${C.skin}" stroke="${C.line}" stroke-width="${S}"/>
      <path d="M126 126 Q136 138 120 ${hr}" fill="none" stroke="${C.line}" stroke-width="17" stroke-linecap="round"/>
      <path d="M126 126 Q136 138 120 ${hr}" fill="none" stroke="${C.hoodie}" stroke-width="11" stroke-linecap="round"/>
      <ellipse cx="118" cy="${hr + 1}" rx="7.5" ry="6" fill="${C.skin}" stroke="${C.line}" stroke-width="${S}"/>
      ${tapL > 0.85 ? `<path d="M70 ${hl - 10} l-5 -5 M76 ${hl - 13} l-1 -7" stroke="${C.keyLit}" stroke-width="2.6" stroke-linecap="round"/>` : ''}
      ${tapR > 0.85 ? `<path d="M130 ${hr - 10} l5 -5 M124 ${hr - 13} l1 -7" stroke="${C.keyLit}" stroke-width="2.6" stroke-linecap="round"/>` : ''}`;
  } else {
    arms = `
      <path d="M72 126 Q62 138 64 150" fill="none" stroke="${C.line}" stroke-width="17" stroke-linecap="round"/><path d="M72 126 Q62 138 64 150" fill="none" stroke="${C.hoodie}" stroke-width="11" stroke-linecap="round"/>
      <circle cx="64" cy="151" r="7" fill="${C.skin}" stroke="${C.line}" stroke-width="${S}"/>
      <path d="M128 126 Q138 138 136 150" fill="none" stroke="${C.line}" stroke-width="17" stroke-linecap="round"/><path d="M128 126 Q138 138 136 150" fill="none" stroke="${C.hoodie}" stroke-width="11" stroke-linecap="round"/>
      <circle cx="136" cy="151" r="7" fill="${C.skin}" stroke="${C.line}" stroke-width="${S}"/>`;
  }

  // Klavye (kucakta)
  let keyboard = '';
  if (typing) {
    const lit = Math.floor(t * 8) % 10;
    let keys = '';
    for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) {
      const i = r * 5 + c;
      keys += `<rect x="${66 + c * 14}" y="${150 + r * 8}" width="11" height="6" rx="1.5" fill="${i === lit ? C.keyLit : C.key}"/>`;
    }
    keyboard = `
      <g>
        <rect x="61" y="146" width="78" height="22" rx="5" fill="${C.board}" stroke="${C.line}" stroke-width="${S}"/>
        ${keys}
      </g>`;
  }

  return `
  <g transform="translate(0 ${bob * 0.4})">
    ${leg(88, legA * (typing ? 0.35 : 1))}
    ${leg(112, legB * (typing ? 0.35 : 1))}
  </g>
  <g transform="translate(0 ${bob})">
    <!-- gövde / kapüşonlu -->
    <path d="M74 122 Q100 114 126 122 L134 152 Q100 158 66 152 Z" fill="${C.hoodie}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    <path d="M86 124 Q100 136 114 124" fill="none" stroke="${C.hoodieDark}" stroke-width="3" stroke-linecap="round"/>
    <path d="M93 129 L91 142 M107 129 L109 142" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="91" cy="143" r="2.4" fill="#fff"/><circle cx="109" cy="143" r="2.4" fill="#fff"/>
    <path d="M84 146 Q100 150 116 146" fill="none" stroke="${C.hoodieDark}" stroke-width="2.5" stroke-linecap="round"/>
    ${typing ? '' : arms}
  </g>
  ${keyboard ? `<g transform="translate(0 ${bob * 0.6})">${keyboard}</g>` : ''}
  ${typing ? `<g transform="translate(0 ${bob})">${arms}</g>` : ''}
  <g transform="translate(0 ${bob}) rotate(${headTilt} 100 118)">
    <!-- arka saç -->
    <path d="M52 88 Q48 40 100 34 Q152 40 148 88 Q150 112 140 124 Q132 116 128 106 L72 106 Q68 116 60 124 Q50 112 52 88 Z" fill="${C.hairDark}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    <!-- topuzlar -->
    <circle cx="60" cy="40" r="17" fill="${C.hair}" stroke="${C.line}" stroke-width="${S}"/>
    <path d="M52 34 Q58 28 66 32" fill="none" stroke="${C.hairLight}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="140" cy="40" r="17" fill="${C.hair}" stroke="${C.line}" stroke-width="${S}"/>
    <path d="M132 34 Q138 28 146 32" fill="none" stroke="${C.hairLight}" stroke-width="3" stroke-linecap="round"/>
    <!-- yüz -->
    <ellipse cx="100" cy="86" rx="42" ry="38" fill="${C.skin}" stroke="${C.line}" stroke-width="${S}"/>
    <!-- gözler -->
    ${eye(82, 92, blink, look)}
    ${eye(118, 92, blink, look)}
    <!-- yanaklar -->
    <ellipse cx="70" cy="106" rx="8" ry="4.5" fill="${C.blush}" opacity=".55"/>
    <ellipse cx="130" cy="106" rx="8" ry="4.5" fill="${C.blush}" opacity=".55"/>
    <!-- ağız -->
    ${typing
      ? `<path d="M96 108 Q100 112 104 108" fill="none" stroke="${C.line}" stroke-width="2.6" stroke-linecap="round"/>`
      : `<path d="M94 106 Q97 111 100 107 Q103 111 106 106" fill="none" stroke="${C.line}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`}
    <!-- kahkül -->
    <path d="M56 84 Q56 46 100 44 Q144 46 144 84 Q136 70 128 66 Q126 76 118 78 Q114 68 108 62 Q104 74 92 76 Q92 66 86 62 Q80 74 70 72 Q64 76 56 84 Z" fill="${C.hair}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    <path d="M78 52 Q92 46 106 48" fill="none" stroke="${C.hairLight}" stroke-width="4" stroke-linecap="round"/>
    <!-- yan tutamlar -->
    <path d="M58 80 Q54 100 62 116 Q66 104 66 90 Z" fill="${C.hair}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    <path d="M142 80 Q146 100 138 116 Q134 104 134 90 Z" fill="${C.hair}" stroke="${C.line}" stroke-width="${S}" stroke-linejoin="round"/>
    <!-- yıldız toka -->
    <path d="M132 56 l3 6 6.5 .8 -4.8 4.4 1.3 6.4 -6-3.2 -6 3.2 1.3-6.4 -4.8-4.4 6.5-.8z" fill="#ffd84d" stroke="${C.line}" stroke-width="2" stroke-linejoin="round"/>
  </g>`;
}

function defs() {
  return `
  <defs>
    <radialGradient id="iris" cx="50%" cy="70%" r="60%">
      <stop offset="0" stop-color="#c6b5ff"/>
      <stop offset="1" stop-color="${C.eyeIris}"/>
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

// Ok imleci: uç noktası (hotspot) sol üstte (10,10)
function arrow() {
  return `<path d="M10 10 L10 150 L44 118 L66 166 L88 156 L66 110 L112 110 Z" fill="${C.arrow}" stroke="${C.line}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M22 34 L22 120" stroke="#e6e0ff" stroke-width="5" stroke-linecap="round"/>`;
}

// Metin imleci (I-beam): hotspot (24,128)
function ibeam(t) {
  const on = (t % 1) < 0.6;
  return `<g opacity="${on ? 1 : 0.35}">
    <path d="M12 70 Q24 74 36 70 M24 72 L24 186 M12 188 Q24 184 36 188" fill="none" stroke="${C.line}" stroke-width="11" stroke-linecap="round"/>
    <path d="M12 70 Q24 74 36 70 M24 72 L24 186 M12 188 Q24 184 36 188" fill="none" stroke="${C.hoodie}" stroke-width="5" stroke-linecap="round"/>
  </g>`;
}

function drawFrame(state, t) {
  let body;
  if (state === 'normal') {
    // Hotspot: (10,10) * 1.4 = (14,14)
    body = `<g transform="scale(1.4)">${arrow()}
      <g transform="translate(34 4) scale(0.72)">${character({ t, mode: 'idle' })}</g></g>`;
  } else if (state === 'text') {
    body = `${ibeam(t)}
      <g transform="translate(20 34) scale(1.0)">${character({ t, mode: 'typing' })}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">${defs()}<g filter="url(#outline)">${body}</g></svg>`;
}

if (typeof module !== 'undefined') module.exports = { drawFrame };
