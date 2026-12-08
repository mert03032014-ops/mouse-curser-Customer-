// Renders the original mascot into packs/maskot/sheet.png (24 frames x 2 rows, 128px cells).
// Usage: node art/render-pack.js
const path = require('path');
const { chromium } = require('playwright');
const { drawFrame } = require('./mascot.js');
const N = 24, CELL = 128, LOOP = 2; // 2 s seamless loop
(async () => {
  const rows = ['normal', 'text'];
  let html = '<body style="margin:0;background:transparent">';
  rows.forEach((st, r) => {
    for (let i = 0; i < N; i++) {
      const svg = drawFrame(st, (i / N) * LOOP).replace('width="256" height="256"', `width="${CELL}" height="${CELL}"`);
      html += `<div style="position:absolute;left:${i * CELL}px;top:${r * CELL}px">${svg}</div>`;
    }
  });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: N * CELL, height: rows.length * CELL } });
  await p.setContent(html);
  await p.screenshot({ path: path.join(__dirname, '..', 'packs', 'maskot', 'sheet.png'), omitBackground: true });
  await b.close();
})();
