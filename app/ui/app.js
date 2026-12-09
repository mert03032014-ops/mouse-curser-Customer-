// Cursor Studio UI. Talks to the Rust side through Tauri's invoke().
'use strict';

const ROLES = [
  ['normal', 'Normal'], ['working', 'Arka planda çalışıyor'], ['busy', 'Meşgul'],
  ['link', 'Bağlantı (el)'], ['text', 'Metin'], ['help', 'Yardım'],
  ['precision', 'Hassas seçim'], ['handwriting', 'El yazısı'], ['unavailable', 'Kullanılamaz'],
  ['move', 'Taşı'], ['resize_ns', 'Dikey boyut'], ['resize_we', 'Yatay boyut'],
  ['resize_nwse', 'Çapraz boyut ↘'], ['resize_nesw', 'Çapraz boyut ↙'], ['alternate', 'Alternatif'],
];
const ROLE_LABEL = Object.fromEntries(ROLES);
const DEFAULT_ROW_ROLES = [['normal'], ['working', 'busy'], ['link'], ['text']];

const $ = (id) => document.getElementById(id);
let invoke;

// ---------- small helpers ----------

function toast(msg, kind = '') {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'on ' + kind;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.className = ''), 3200);
}

function msg(e) {
  return typeof e === 'string' ? e : (e && e.message) || String(e);
}

function loadImage(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

/** Animated canvas from a state preview ({frames, sequence, fps, hotspot}). */
const players = new Set();
async function player(preview, displaySize, { marker = false } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = displaySize;
  const imgs = await Promise.all(preview.frames.map(loadImage));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const p = { c, step: 0, last: 0, dt: 1000 / preview.fps };
  p.draw = () => {
    ctx.clearRect(0, 0, displaySize, displaySize);
    const img = imgs[preview.sequence[p.step % preview.sequence.length]];
    ctx.drawImage(img, 0, 0, displaySize, displaySize);
    if (marker) {
      const k = displaySize / img.width;
      const [hx, hy] = preview.hotspot;
      ctx.strokeStyle = '#ff4d79';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx * k - 6, hy * k + 0.5); ctx.lineTo(hx * k + 6, hy * k + 0.5);
      ctx.moveTo(hx * k + 0.5, hy * k - 6); ctx.lineTo(hx * k + 0.5, hy * k + 6);
      ctx.stroke();
    }
  };
  p.draw();
  players.add(p);
  return c;
}
function stopPlayers(root) {
  for (const p of players) if (!p.c.isConnected || (root && root.contains(p.c))) players.delete(p);
}
(function tick(now) {
  for (const p of players) {
    if (!p.c.isConnected) { players.delete(p); continue; }
    if (now - p.last >= p.dt) { p.last = now; p.step++; p.draw(); }
  }
  requestAnimationFrame(tick);
})(0);

// ---------- tabs ----------

function show(view) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.view === view));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === view));
}
document.querySelectorAll('.tab').forEach((t) => (t.onclick = () => show(t.dataset.view)));

// ---------- gallery ----------

let settings = { size: 48, applied: null };

async function refreshGallery() {
  const box = $('cards');
  stopPlayers(box);
  box.innerHTML = '';
  let packs;
  try {
    packs = await invoke('list_packs');
  } catch (e) {
    box.innerHTML = `<div class="empty error">Paketler okunamadı: ${msg(e)}</div>`;
    return;
  }
  if (!packs.length) {
    box.innerHTML = '<div class="empty muted">Henüz paket yok. <b>Paket Oluştur</b> sekmesinden ilkini yap ya da bir <code>.cursorpack</code> içe aktar.</div>';
    return;
  }
  for (const p of packs) box.appendChild(card(p));
}

function card(p) {
  const el = document.createElement('div');
  el.className = 'card' + (settings.applied === p.id ? ' active' : '');
  const roles = [...new Set(p.roles)];
  el.innerHTML = `
    <div class="stage">
      <span class="badge">${p.builtin ? 'Hazır paket' : 'Benim paketim'}</span>
      ${settings.applied === p.id ? '<span class="badge live">Kullanılıyor</span>' : ''}
    </div>
    <div class="card-body">
      <div><div class="card-title"></div><div class="muted small author"></div><div class="small desc"></div></div>
      <div class="chips">${roles.slice(0, 5).map((r) => `<span class="chip">${ROLE_LABEL[r] || r}</span>`).join('')}${roles.length > 5 ? `<span class="chip">+${roles.length - 5}</span>` : ''}</div>
      <div class="card-actions">
        <button class="btn apply">Uygula</button>
        <button class="btn ghost small edit" title="Düzenle">✏️</button>
        <button class="btn ghost small export" title="Dışa aktar">📤</button>
        ${p.builtin ? '' : '<button class="btn ghost small del" title="Sil">🗑️</button>'}
      </div>
    </div>`;
  el.querySelector('.card-title').textContent = p.name;
  el.querySelector('.author').textContent = (p.author ? p.author + ' · ' : '') + 'v' + p.version;
  const desc = el.querySelector('.desc');
  if (p.description) desc.textContent = p.description;
  else desc.remove();

  invoke('preview_pack', { id: p.id, size: 64 })
    .then(async (states) => {
      const stage = el.querySelector('.stage');
      for (const s of states.slice(0, 2)) stage.appendChild(await player(s, 112));
    })
    .catch((e) => (el.querySelector('.stage').innerHTML += `<span class="error small">${msg(e)}</span>`));

  el.querySelector('.apply').onclick = async (ev) => {
    const b = ev.currentTarget;
    b.disabled = true; b.textContent = 'Uygulanıyor…';
    try {
      const name = await invoke('apply_pack', { id: p.id });
      settings = await invoke('get_settings');
      toast(`"${name}" uygulandı. İmlecin değişti! 🎉`, 'ok');
      refreshGallery();
    } catch (e) {
      toast(msg(e), 'bad');
      b.disabled = false; b.textContent = 'Uygula';
    }
  };
  el.querySelector('.edit').onclick = () => openInEditor(p);
  el.querySelector('.export').onclick = async () => {
    try { toast('Kaydedildi: ' + (await invoke('export_pack', { id: p.id })), 'ok'); }
    catch (e) { toast(msg(e), 'bad'); }
  };
  const del = el.querySelector('.del');
  if (del) del.onclick = async () => {
    if (!confirm(`"${p.name}" silinsin mi?`)) return;
    try { await invoke('delete_pack', { id: p.id }); toast('Paket silindi'); refreshGallery(); }
    catch (e) { toast(msg(e), 'bad'); }
  };
  return el;
}

$('importFile').onchange = async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  try {
    await invoke('import_pack', { text: await f.text() });
    toast('Paket içe aktarıldı ✓', 'ok');
    show('gallery');
    refreshGallery();
  } catch (e) { toast(msg(e), 'bad'); }
};

async function restore() {
  if (!confirm('Windows varsayılan imleçlerine dönülsün mü?')) return;
  try {
    await invoke('restore_default');
    settings = await invoke('get_settings');
    toast('Varsayılan imleçlere dönüldü', 'ok');
    refreshGallery();
  } catch (e) { toast(msg(e), 'bad'); }
}
$('restoreTop').onclick = restore;
$('restoreBtn').onclick = restore;

// ---------- editor ----------

const draft = { sheet: null, img: null, states: [], editing: null, description: '' };

function newState(row = 0, roles = ['normal']) {
  const cols = +$('pCols').value || 1;
  return { roles, row, start: 0, frames: cols, fps: 12, pingpong: false, hotspot: 'auto' };
}

function usedRoles(except) {
  const s = new Set();
  draft.states.forEach((st, i) => i !== except && st.roles.forEach((r) => s.add(r)));
  return s;
}

function renderStates() {
  const box = $('states');
  box.innerHTML = '';
  const rows = +$('pRows').value || 1;
  const cols = +$('pCols').value || 1;
  draft.states.forEach((st, i) => {
    const taken = usedRoles(i);
    const el = document.createElement('div');
    el.className = 'state';
    el.innerHTML = `
      <div class="state-top"><span>Durum ${i + 1}</span><button class="btn ghost small rm">Kaldır</button></div>
      <div class="roles">${ROLES.map(([k, l]) => `<span class="role ${st.roles.includes(k) ? 'on' : ''} ${taken.has(k) ? 'taken' : ''}" data-k="${k}">${l}</span>`).join('')}</div>
      <div class="row4">
        <label class="field">Satır<select class="row">${Array.from({ length: rows }, (_, r) => `<option value="${r}" ${r === st.row ? 'selected' : ''}>${r + 1}</option>`).join('')}</select></label>
        <label class="field">İlk kare<input class="start" type="number" min="1" max="${cols}" value="${st.start + 1}"></label>
        <label class="field">Kare sayısı<input class="frames" type="number" min="1" max="${cols}" value="${st.frames}"></label>
        <label class="field">İmleç ucu<select class="hs"><option value="auto">Otomatik</option><option value="manual" ${st.hotspot !== 'auto' ? 'selected' : ''}>Elle</option></select></label>
      </div>
      <div class="row2 hsxy" style="${st.hotspot === 'auto' ? 'display:none' : ''}">
        <label class="field">Uç X (kare içinde px)<input class="hx" type="number" min="0" value="${st.hotspot === 'auto' ? 0 : st.hotspot[0]}"></label>
        <label class="field">Uç Y<input class="hy" type="number" min="0" value="${st.hotspot === 'auto' ? 0 : st.hotspot[1]}"></label>
      </div>
      <label class="field"><span class="lbl">Hız: <b class="fpsv">${st.fps}</b> FPS <span class="warn fpsw">${st.fps > 60 ? '· Windows en fazla 60 FPS oynatır' : ''}</span></span>
        <input class="fps" type="range" min="12" max="120" value="${st.fps}"></label>
      <label class="check"><input type="checkbox" class="pp" ${st.pingpong ? 'checked' : ''}> İleri-geri oynat (1→${st.frames}→1, az kareyle daha akıcı)</label>`;
    el.querySelectorAll('.role').forEach((r) => (r.onclick = () => {
      const k = r.dataset.k;
      if (taken.has(k)) return toast('Bu durum başka bir satırda kullanılıyor');
      st.roles = st.roles.includes(k) ? st.roles.filter((x) => x !== k) : [...st.roles, k];
      renderStates(); schedulePreview();
    }));
    el.querySelector('.rm').onclick = () => { draft.states.splice(i, 1); renderStates(); schedulePreview(); };
    el.querySelector('.row').onchange = (e) => { st.row = +e.target.value; schedulePreview(); };
    el.querySelector('.start').oninput = (e) => { st.start = Math.max(0, (+e.target.value || 1) - 1); schedulePreview(); };
    el.querySelector('.frames').oninput = (e) => { st.frames = Math.max(1, +e.target.value || 1); schedulePreview(); };
    el.querySelector('.hs').onchange = (e) => {
      st.hotspot = e.target.value === 'auto' ? 'auto' : [0, 0];
      renderStates(); schedulePreview();
    };
    const hx = el.querySelector('.hx'), hy = el.querySelector('.hy');
    const setHs = () => { st.hotspot = [Math.max(0, +hx.value || 0), Math.max(0, +hy.value || 0)]; schedulePreview(); };
    hx.oninput = setHs; hy.oninput = setHs;
    el.querySelector('.fps').oninput = (e) => {
      st.fps = +e.target.value;
      el.querySelector('.fpsv').textContent = st.fps;
      el.querySelector('.fpsw').textContent = st.fps > 60 ? '· Windows en fazla 60 FPS oynatır' : '';
      schedulePreview();
    };
    el.querySelector('.pp').onchange = (e) => { st.pingpong = e.target.checked; schedulePreview(); };
    box.appendChild(el);
  });
}

function drawSheet() {
  const c = $('sheetCanvas');
  if (!draft.img) { c.width = c.height = 10; $('sheetEmpty').style.display = ''; return; }
  $('sheetEmpty').style.display = 'none';
  const img = draft.img;
  const k = Math.max(1, Math.floor(560 / img.width));
  c.width = img.width * k; c.height = img.height * k;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const cols = +$('pCols').value || 1, rows = +$('pRows').value || 1;
  ctx.strokeStyle = 'rgba(124,92,255,.85)';
  ctx.lineWidth = 1;
  for (let i = 1; i < cols; i++) { const x = Math.round(c.width * i / cols) + 0.5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, c.height); ctx.stroke(); }
  for (let j = 1; j < rows; j++) { const y = Math.round(c.height * j / rows) + 0.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(c.width, y); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.font = '11px sans-serif';
  for (let j = 0; j < rows; j++) ctx.fillText('Satır ' + (j + 1), 4, Math.round(c.height * j / rows) + 13);
}

function currentPack() {
  return {
    name: $('pName').value.trim() || 'Adsız paket',
    author: $('pAuthor').value.trim(),
    version: '1.0',
    description: draft.description || '',
    sheet: 'sheet.png',
    grid: { cols: +$('pCols').value || 1, rows: +$('pRows').value || 1 },
    states: draft.states.map((s) => ({ ...s })),
    alpha_threshold: +$('pAlpha').value,
    min_island: +$('pIsland').value,
  };
}

let previewTimer = 0, previewSeq = 0;
function schedulePreview() {
  drawSheet();
  clearTimeout(previewTimer);
  previewTimer = setTimeout(runPreview, 350);
}

async function runPreview() {
  const box = $('draftPreview');
  $('previewSize').textContent = `(${settings.size} px)`;
  if (!draft.sheet) { box.innerHTML = '<p class="muted">Resim seçince burada görünecek.</p>'; return; }
  if (!draft.states.length) { box.innerHTML = '<p class="muted">En az bir durum ekle.</p>'; return; }
  const seq = ++previewSeq;
  let states;
  try {
    states = await invoke('preview_draft', { pack: currentPack(), sheet: draft.sheet, size: settings.size });
  } catch (e) {
    if (seq === previewSeq) box.innerHTML = `<p class="error">⚠️ ${msg(e)}</p>`;
    return;
  }
  if (seq !== previewSeq) return;
  stopPlayers(box);
  box.innerHTML = '';
  for (const s of states) {
    const el = document.createElement('div');
    el.className = 'dp';
    const r = s.report;
    const notes = [
      `<span class="ok">✓</span> ${r.frames} kare · ${Math.round(r.effective_fps)} FPS · kare ${r.cell_size[0]}×${r.cell_size[1]}`,
      r.max_jitter ? `<span class="ok">✓</span> ${r.max_jitter} px titreme düzeltildi` : '<span class="ok">✓</span> Titreme yok',
      r.removed_islands ? `<span class="ok">✓</span> ${r.removed_islands} kırıntı silindi` : '',
      r.cleaned_pixels ? `<span class="ok">✓</span> ${r.cleaned_pixels} yarı saydam piksel temizlendi` : '',
      r.empty_frames.length ? `<span class="warn">⚠ Boş kare: ${r.empty_frames.map((x) => x + 1).join(', ')}</span>` : '',
      ...r.warnings.filter((w) => w.code !== 'jitter').map((w) => `<span class="warn">⚠ ${warnText(w)}</span>`),
    ].filter(Boolean);
    el.innerHTML = `<div class="stage"></div><div class="dp-body"><b>${s.roles.map((x) => ROLE_LABEL[x] || x).join(', ')}</b><br>${notes.join('<br>')}<br><span class="muted">Pembe artı = tıklama noktası</span></div>`;
    el.querySelector('.stage').appendChild(await player(s, 128, { marker: true }));
    box.appendChild(el);
  }
}

function warnText(w) {
  switch (w.code) {
    case 'fps_capped': return `Windows imleçleri en fazla 60 FPS oynatır; ${w.requested} FPS, 60 FPS olarak oynar.`;
    case 'shrunk': return `Çizim ${w.from} px, ${w.to} px'e küçültüldü; detay kaybolabilir. Ayarlar'dan daha büyük imleç boyutu seçebilirsin.`;
    default: return w.code;
  }
}

async function setSheet(dataUrl, { keepStates = false } = {}) {
  draft.sheet = dataUrl;
  draft.img = await loadImage(dataUrl);
  $('dropText').textContent = `✅ ${draft.img.width}×${draft.img.height} px resim yüklendi (değiştirmek için tıkla)`;
  if (!keepStates) {
    const rows = +$('pRows').value || 1;
    draft.states = Array.from({ length: rows }, (_, r) => newState(r, DEFAULT_ROW_ROLES[r] || []));
    renderStates();
  }
  schedulePreview();
}

function readFile(f) {
  if (!f || !/png/i.test(f.type || f.name)) return toast('Lütfen bir PNG dosyası seç', 'bad');
  const r = new FileReader();
  r.onload = () => setSheet(r.result);
  r.readAsDataURL(f);
}
$('sheetFile').onchange = (e) => readFile(e.target.files[0]);
const drop = $('drop');
drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); readFile(e.dataTransfer.files[0]); };

$('pCols').oninput = () => { draft.states.forEach((s) => { s.frames = Math.min(s.frames, +$('pCols').value || 1); }); renderStates(); schedulePreview(); };
$('pRows').oninput = () => {
  const rows = +$('pRows').value || 1;
  draft.states = draft.states.filter((s) => s.row < rows);
  if (draft.sheet) for (let r = 0; r < rows; r++) if (!draft.states.some((s) => s.row === r)) draft.states.push(newState(r, (DEFAULT_ROW_ROLES[r] || []).filter((k) => !usedRoles(-1).has(k))));
  renderStates(); schedulePreview();
};
$('pAlpha').oninput = (e) => { $('alphaV').textContent = e.target.value; schedulePreview(); };
$('pIsland').oninput = (e) => { $('islandV').textContent = e.target.value; schedulePreview(); };
$('addState').onclick = () => { draft.states.push(newState(0, [])); renderStates(); };

function resetEditor() {
  draft.sheet = draft.img = null; draft.states = []; draft.editing = null; draft.description = '';
  $('pName').value = ''; $('pAuthor').value = ''; $('pCols').value = 6; $('pRows').value = 1;
  $('pAlpha').value = 96; $('alphaV').textContent = 96; $('pIsland').value = 6; $('islandV').textContent = 6;
  $('dropText').textContent = '📁 Sprite sheet PNG seç veya buraya sürükle';
  $('createTitle').textContent = 'Yeni paket';
  renderStates(); drawSheet(); runPreview();
}
$('resetBtn').onclick = resetEditor;

async function openInEditor(p) {
  try {
    const d = await invoke('load_draft', { id: p.id });
    resetEditor();
    draft.editing = p.builtin ? null : p.id;
    $('createTitle').textContent = p.builtin ? `"${p.name}" kopyası` : `"${p.name}" düzenleniyor`;
    $('pName').value = p.builtin ? d.pack.name + ' (kopya)' : d.pack.name;
    $('pAuthor').value = d.pack.author || '';
    draft.description = d.pack.description || '';
    $('pCols').value = d.pack.grid.cols; $('pRows').value = d.pack.grid.rows;
    $('pAlpha').value = d.pack.alpha_threshold; $('alphaV').textContent = d.pack.alpha_threshold;
    $('pIsland').value = d.pack.min_island; $('islandV').textContent = d.pack.min_island;
    draft.states = d.pack.states.map((s) => ({ start: 0, pingpong: false, hotspot: 'auto', ...s }));
    renderStates();
    show('create');
    await setSheet(d.sheet, { keepStates: true });
  } catch (e) { toast(msg(e), 'bad'); }
}

$('saveBtn').onclick = async () => {
  if (!draft.sheet) return toast('Önce bir sprite sheet seç', 'bad');
  if (!$('pName').value.trim()) { $('pName').focus(); return toast('Pakete bir ad ver', 'bad'); }
  if (draft.states.some((s) => !s.roles.length)) return toast('Her durumda en az bir imleç türü seçili olmalı', 'bad');
  const b = $('saveBtn');
  b.disabled = true;
  try {
    await invoke('save_draft', { pack: currentPack(), sheet: draft.sheet, replace: draft.editing });
    toast('Paket kaydedildi ✓', 'ok');
    resetEditor();
    show('gallery');
    refreshGallery();
  } catch (e) { toast(msg(e), 'bad'); }
  b.disabled = false;
};

// ---------- settings ----------

$('sizeSel').onchange = async (e) => {
  try {
    settings = await invoke('set_size', { size: +e.target.value });
    toast(`İmleç boyutu ${settings.size} px. Görmek için paketi yeniden uygula.`, 'ok');
    schedulePreview();
  } catch (err) { toast(msg(err), 'bad'); }
};

// ---------- start ----------

async function start() {
  if (!(window.__TAURI__ && window.__TAURI__.core)) {
    document.querySelector('main').innerHTML = '<div class="empty">Bu sayfa Cursor Studio uygulamasının içinde çalışır.</div>';
    return;
  }
  invoke = window.__TAURI__.core.invoke;
  settings = await invoke('get_settings');
  $('sizeSel').value = String(settings.size);
  renderStates();
  drawSheet();
  refreshGallery();
}
start();
