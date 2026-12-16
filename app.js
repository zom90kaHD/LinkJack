/* =========================================================
   Halaman link-in-bio (ala Linktree)
   HTML + CSS + JavaScript murni, data lokal di browser.
   Pengunjung bisa lihat & klik link.
   Hanya pemilik (PIN) yang bisa menambah / mengedit / menghapus.
   ========================================================= */

const DB_NAME = 'tiktok-board';
const DB_VER  = 1;
const LS_ITEMS = 'tiktok_board_items_v1';
const LS_PROFILE = 'tiktok_board_profile_v1';

const state = { items: [], profile: {} };
const imageURLs = new Map();   // id item / 'avatar' -> objectURL atau dataURL

let db = null;
let useIDB = true;

/* ---------------- util ---------------- */
const $ = (s) => document.querySelector(s);
const uid = () => 'it_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 1900);
}

async function copyText(text) {
  if (!text) return toast('Tidak ada teks untuk disalin');
  try {
    await navigator.clipboard.writeText(text);
    toast('✓ Disalin ke clipboard');
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('✓ Disalin'); }
    catch (e2) { toast('Gagal menyalin'); }
    ta.remove();
  }
}

function blobToDataURL(blob) {
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.readAsDataURL(blob);
  });
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '★';
  return parts.map((w) => w.charAt(0)).join('').slice(0, 2).toUpperCase();
}

/* ---------------- personal ---------------- */
function ownerDefaults() {
  const body = document.body;
  return {
    name: body.dataset.ownerFull || body.dataset.owner || 'Saya',
    shortName: body.dataset.owner || 'Saya',
    handle: (body.dataset.owner || 'saya').toLowerCase()
  };
}

function applyOwner() {
  const d = ownerDefaults();

  /* migrasi nama bawaan lama ke nama baru */
  let changed = false;
  if (state.profile.name === 'Mariyo Marcellinus') { state.profile.name = d.name; changed = true; }
  if (state.profile.handle === 'mariyo' || state.profile.handle === '@mariyo') { state.profile.handle = d.handle; changed = true; }

  if (!state.profile.name) state.profile.name = d.name;
  if (!state.profile.handle) state.profile.handle = d.handle;
  document.title = (state.profile.name || d.shortName) + ' — Link';
  return changed;
}

/* ---------------- tema terang / gelap ---------------- */
const THEME_KEY = 'link_board_theme';

function currentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

function applyTheme(theme, remember) {
  document.documentElement.setAttribute('data-theme', theme);

  const b = $('#btnTheme');
  if (b) {
    b.textContent = theme === 'light' ? '🌙' : '☀️';
    b.title = theme === 'light' ? 'Ganti ke tema gelap' : 'Ganti ke tema terang';
  }

  if (remember) {
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
  }
}

/* ---------------- ikon sosial ---------------- */
const SVG_OPEN = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">';

const SOCIALS = [
  {
    key: 'tiktok', label: 'TikTok', field: 'socTiktok', base: 'https://www.tiktok.com/@',
    svg: SVG_OPEN + '<path d="M14 4v12.5a3.5 3.5 0 1 1-3.5-3.5c.5 0 1 .1 1.4.3"/><path d="M14 4c.4 2.4 2.3 4.1 4.8 4.3"/></svg>'
  },
  {
    key: 'instagram', label: 'Instagram', field: 'socInstagram', base: 'https://instagram.com/',
    svg: SVG_OPEN + '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r="1.1" fill="currentColor" stroke="none"/></svg>'
  },
  {
    key: 'youtube', label: 'YouTube', field: 'socYoutube', base: 'https://youtube.com/@',
    svg: SVG_OPEN + '<rect x="2.5" y="6" width="19" height="12" rx="4"/><path d="M10.5 9.5v5l4.5-2.5-4.5-2.5z" fill="currentColor" stroke="none"/></svg>'
  },
  {
    key: 'x', label: 'X', field: 'socX', base: 'https://x.com/',
    svg: SVG_OPEN + '<path d="M5 4l14 16M19 4L5 20"/></svg>'
  },
  {
    key: 'whatsapp', label: 'WhatsApp', field: 'socWhatsapp', base: 'https://wa.me/',
    svg: SVG_OPEN + '<path d="M20.5 11.9a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.2-4.3A8.5 8.5 0 1 1 20.5 11.9z"/><path d="M8.8 8.4c.4 2.9 2.6 5.1 5.5 5.5l.9-1.3-1.6-1-.6.6a5.2 5.2 0 0 1-1.7-1.7l.6-.6-1-1.6-1.1.1z"/></svg>'
  },
  {
    key: 'website', label: 'Website', field: 'socWebsite', base: '',
    svg: SVG_OPEN + '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.4 2.6 2.4 14.4 0 17"/><path d="M12 3.5c-2.4 2.6-2.4 14.4 0 17"/></svg>'
  }
];

function normalizeSocial(key, raw) {
  let v = String(raw || '').trim();
  if (!v) return '';

  if (/^https?:\/\//i.test(v)) return v;

  if (key === 'whatsapp') {
    const num = v.replace(/[^\d]/g, '').replace(/^0/, '62');
    return num ? 'https://wa.me/' + num : '';
  }

  if (key === 'website') {
    return 'https://' + v.replace(/^\/+/, '');
  }

  const conf = SOCIALS.find(function (s) { return s.key === key; });
  if (!conf) return '';

  return conf.base + v.replace(/^@/, '').replace(/^\/+/, '');
}

function renderSocial() {
  const box = $('#social');
  const data = state.profile.social || {};

  const html = SOCIALS.map(function (s) {
    const url = data[s.key];
    if (!url) return '';
    return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" title="' + esc(s.label) + '" aria-label="' + esc(s.label) + '">' + s.svg + '</a>';
  }).join('');

  box.innerHTML = html;
  box.hidden = !html;
}

/* ---------------- PIN pemilik ----------------
   Catatan: PIN hanya penghalang di tampilan, bukan enkripsi data. */
const PIN_KEY = 'tiktok_board_pin_v1';
const UNLOCK_KEY = 'tiktok_board_unlocked_v1';
const TRY_KEY = 'tiktok_board_tries_v1';

let pinRecord = null;
let isOwner = false;
let pinMode = 'login';
let cooldownUntil = 0;

function loadPin() {
  try { return JSON.parse(localStorage.getItem(PIN_KEY) || 'null'); }
  catch (e) { return null; }
}

function savePinRecord(rec) {
  try { localStorage.setItem(PIN_KEY, JSON.stringify(rec)); } catch (e) {}
}

async function hashPin(pin, salt) {
  const text = salt + '::' + pin + '::board-pribadi';

  if (window.crypto && crypto.subtle && crypto.subtle.digest) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [].slice.call(new Uint8Array(buf))
      .map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return 'x' + (h >>> 0).toString(16);
}

function makeSalt() {
  const a = new Uint8Array(8);

  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
  else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);

  return [].slice.call(a).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
}

function unlockOwner() {
  isOwner = true;
  try { sessionStorage.setItem(UNLOCK_KEY, '1'); } catch (e) {}
  closePinModal();
  applyOwnerMode();
  toast('✓ Mode pemilik aktif');
}

function lockOwner() {
  isOwner = false;
  try { sessionStorage.removeItem(UNLOCK_KEY); } catch (e) {}
  applyOwnerMode();
  toast('🔒 Halaman dikunci — sekarang mode lihat');
}

function applyOwnerMode() {
  $('#ownerTools').hidden = !isOwner;
  $('#btnChangePin').hidden = !isOwner;

  const lock = $('#btnLock');
  lock.textContent = isOwner ? '🔓 Kunci' : '🔒 Masuk';
  lock.classList.toggle('on', isOwner);
  lock.title = isOwner ? 'Kunci halaman (kembali ke mode lihat)' : 'Masuk sebagai pemilik untuk mengubah';

  render();
}

function requireOwner() {
  if (isOwner) return true;
  toast('Hanya pemilik yang bisa mengubah halaman ini');
  openPinModal(pinRecord ? 'login' : 'setup');
  return false;
}

function pinError(msg) {
  const el = $('#pinError');
  el.textContent = msg;
  el.hidden = false;
}

function openPinModal(mode) {
  pinMode = mode || 'login';
  const setup = pinMode === 'setup' || pinMode === 'change';

  $('#pinOldField').hidden = pinMode !== 'change';
  $('#pinConfirmField').hidden = !setup;
  $('#pinNewLabel').textContent =
    pinMode === 'login' ? 'PIN' : (pinMode === 'change' ? 'PIN baru' : 'Buat PIN');

  $('#pinTitle').textContent =
    pinMode === 'login' ? 'Masuk sebagai pemilik' :
    pinMode === 'setup' ? 'Buat PIN pemilik' : 'Ganti PIN';

  $('#pinDesc').textContent =
    pinMode === 'login'
      ? 'Masukkan PIN untuk menambah, mengedit, dan menghapus link. Pengunjung tetap bisa melihat tanpa PIN.'
      : pinMode === 'setup'
        ? 'Buat PIN (minimal 4 digit). Ini bukan enkripsi — hanya penghalang agar orang lain tidak mengubah halaman lewat tampilan.'
        : 'Masukkan PIN baru untuk halaman ini.';

  $('#pinSubmit').textContent = pinMode === 'login' ? 'Masuk' : 'Simpan PIN';
  $('#pinError').hidden = true;

  ['#pinOld', '#pinNew', '#pinConfirm'].forEach(function (sel) {
    document.querySelector(sel).value = '';
  });

  $('#pinOverlay').classList.add('open');
  setTimeout(function () {
    (pinMode === 'change' ? $('#pinOld') : $('#pinNew')).focus();
  }, 60);
}

function closePinModal() {
  $('#pinOverlay').classList.remove('open');
}

function registerFail() {
  let n = 0;
  try {
    n = Number(sessionStorage.getItem(TRY_KEY) || 0) + 1;
    if (n >= 5) { cooldownUntil = Date.now() + 30000; sessionStorage.setItem(TRY_KEY, '0'); }
    else sessionStorage.setItem(TRY_KEY, String(n));
  } catch (e) {}
  return n;
}

async function submitPin() {
  const oldPin = $('#pinOld').value.trim();
  const newPin = $('#pinNew').value.trim();
  const confirmPin = $('#pinConfirm').value.trim();

  if (Date.now() < cooldownUntil) {
    return pinError('Terlalu banyak percobaan. Tunggu ' + Math.ceil((cooldownUntil - Date.now()) / 1000) + ' detik.');
  }

  /* masuk */
  if (pinMode === 'login') {
    if (!pinRecord) return pinError('PIN belum dibuat di perangkat ini.');
    if (!newPin) return pinError('Masukkan PIN dulu.');

    const h = await hashPin(newPin, pinRecord.salt);

    if (h !== pinRecord.hash) {
      const n = registerFail();
      if (Date.now() < cooldownUntil) {
        return pinError('PIN salah 5 kali. Tunggu ' + Math.ceil((cooldownUntil - Date.now()) / 1000) + ' detik.');
      }
      return pinError('PIN salah. Sisa percobaan: ' + Math.max(0, 5 - n) + '.');
    }

    try { sessionStorage.setItem(TRY_KEY, '0'); } catch (e) {}
    cooldownUntil = 0;
    unlockOwner();
    return;
  }

  /* ganti PIN */
  if (pinMode === 'change') {
    if (!oldPin) return pinError('Masukkan PIN sekarang.');
    const hOld = await hashPin(oldPin, pinRecord.salt);
    if (hOld !== pinRecord.hash) return pinError('PIN sekarang salah.');
  }

  if (newPin.length < 4) return pinError('PIN minimal 4 digit.');
  if (newPin !== confirmPin) return pinError('Ulangan PIN tidak sama.');

  const salt = makeSalt();
  pinRecord = { salt: salt, hash: await hashPin(newPin, salt) };
  savePinRecord(pinRecord);

  if (isOwner) {
    closePinModal();
    toast('✓ PIN diperbarui');
  } else {
    unlockOwner();
  }
}

/* ---------------- IndexedDB ---------------- */
function openDB() {
  return new Promise((res, rej) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('state'))  d.createObjectStore('state');
      if (!d.objectStoreNames.contains('images')) d.createObjectStore('images');
    };
    req.onsuccess = () => res(req.result);
    req.onerror   = () => rej(req.error);
    req.onblocked = () => rej(new Error('blocked'));
  });
}
function idbGet(store, key) {
  return new Promise((res, rej) => {
    const r = db.transaction(store, 'readonly').objectStore(store).get(key);
    r.onsuccess = () => res(r.result);
    r.onerror   = () => rej(r.error);
  });
}
function idbPut(store, key, val) {
  return new Promise((res, rej) => {
    const r = db.transaction(store, 'readwrite').objectStore(store).put(val, key);
    r.onsuccess = () => res();
    r.onerror   = () => rej(r.error);
  });
}
function idbDel(store, key) {
  return new Promise((res, rej) => {
    const r = db.transaction(store, 'readwrite').objectStore(store).delete(key);
    r.onsuccess = () => res();
    r.onerror   = () => rej(r.error);
  });
}
function idbAll(store) {
  return new Promise((res, rej) => {
    const out = [];
    const r = db.transaction(store, 'readonly').objectStore(store).openCursor();
    r.onsuccess = () => {
      const c = r.result;
      if (c) { out.push([c.key, c.value]); c.continue(); }
      else res(out);
    };
    r.onerror = () => rej(r.error);
  });
}

/* ---------------- init ---------------- */
async function init() {
  try {
    db = await openDB();

    const rec = await idbGet('state', 'items');
    state.items = (rec && Array.isArray(rec.value)) ? rec.value : [];

    const prof = await idbGet('state', 'profile');
    state.profile = (prof && prof.value) ? prof.value : {};

    const blobs = new Map(await idbAll('images'));
    for (const it of state.items) {
      const b = it.imageKey && blobs.get(it.imageKey);
      if (b) imageURLs.set(it.id, URL.createObjectURL(b));
    }
    if (state.profile.avatarKey && blobs.get(state.profile.avatarKey)) {
      imageURLs.set('avatar', URL.createObjectURL(blobs.get(state.profile.avatarKey)));
    }
  } catch (e) {
    console.warn('IndexedDB tidak tersedia, pakai localStorage.', e);
    useIDB = false;
    try {
      state.items = JSON.parse(localStorage.getItem(LS_ITEMS) || '[]');
      state.profile = JSON.parse(localStorage.getItem(LS_PROFILE) || '{}');
      for (const it of state.items) if (it.imageData) imageURLs.set(it.id, it.imageData);
      if (state.profile.avatarData) imageURLs.set('avatar', state.profile.avatarData);
    } catch (e2) { state.items = []; state.profile = {}; }
  }

  const renamed = applyOwner();
  render();
  if (renamed) await save();
}

/* ---------------- simpan ---------------- */
async function save() {
  if (useIDB) {
    const items = state.items.map(function (it) {
      const c = Object.assign({}, it);
      delete c.imageData;
      return c;
    });
    const prof = Object.assign({}, state.profile);
    delete prof.avatarData;

    await idbPut('state', 'items', { value: items });
    await idbPut('state', 'profile', { value: prof });
  } else {
    try {
      localStorage.setItem(LS_ITEMS, JSON.stringify(state.items));
      localStorage.setItem(LS_PROFILE, JSON.stringify(state.profile));
    } catch (e) { toast('Penyimpanan penuh — hapus beberapa gambar'); }
  }
}

/* ---------------- gambar ---------------- */
async function compressImage(file) {
  if (!file || !file.type || file.type.indexOf('image/') !== 0) throw new Error('File bukan gambar');

  let bmp;
  try { bmp = await createImageBitmap(file); }
  catch (e) { throw new Error('Gambar tidak bisa dibaca'); }

  const MAX = 1440;
  const scale = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));

  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0a0f18';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);

  let blob = await new Promise((r) => cv.toBlob(r, 'image/webp', 0.85));
  if (!blob) blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.85));
  if (!blob) throw new Error('Gagal memproses gambar');
  return blob;
}

function imageSrcOf(item) {
  return imageURLs.get(item.id) || item.imageData || '';
}

function avatarSrc() {
  return imageURLs.get('avatar') || state.profile.avatarData || '';
}

async function attachImage(item, blob) {
  if (useIDB) {
    const key = 'img_' + item.id + '_' + Date.now().toString(36);
    await idbPut('images', key, blob);
    if (item.imageKey) await idbDel('images', item.imageKey).catch(function () {});
    item.imageKey = key;
    delete item.imageData;

    const old = imageURLs.get(item.id);
    if (old && old.indexOf('blob:') === 0) URL.revokeObjectURL(old);
    imageURLs.set(item.id, URL.createObjectURL(blob));
  } else {
    item.imageData = await blobToDataURL(blob);
    delete item.imageKey;
    imageURLs.set(item.id, item.imageData);
  }
}

async function removeImage(item) {
  if (useIDB && item.imageKey) {
    await idbDel('images', item.imageKey).catch(function () {});
    delete item.imageKey;
  }
  delete item.imageData;

  const old = imageURLs.get(item.id);
  if (old && old.indexOf('blob:') === 0) URL.revokeObjectURL(old);
  imageURLs.delete(item.id);
}

async function attachAvatar(blob) {
  const prof = state.profile;

  if (useIDB) {
    const key = 'avatar_' + Date.now().toString(36);
    await idbPut('images', key, blob);
    if (prof.avatarKey) await idbDel('images', prof.avatarKey).catch(function () {});
    prof.avatarKey = key;
    delete prof.avatarData;

    const old = imageURLs.get('avatar');
    if (old && old.indexOf('blob:') === 0) URL.revokeObjectURL(old);
    imageURLs.set('avatar', URL.createObjectURL(blob));
  } else {
    prof.avatarData = await blobToDataURL(blob);
    delete prof.avatarKey;
    imageURLs.set('avatar', prof.avatarData);
  }
}

async function removeAvatar() {
  const prof = state.profile;

  if (useIDB && prof.avatarKey) {
    await idbDel('images', prof.avatarKey).catch(function () {});
    delete prof.avatarKey;
  }
  delete prof.avatarData;

  const old = imageURLs.get('avatar');
  if (old && old.indexOf('blob:') === 0) URL.revokeObjectURL(old);
  imageURLs.delete('avatar');
}

/* =========================================================
   RENDER
   ========================================================= */
function firstUrl(it) {
  const l = (it.links || []).filter(function (x) { return x && x.url; });
  return l.length ? l[0].url : '';
}

/* ---------------- tipe konten ---------------- */
const CONTENT_TYPES = {
  link:  { label: 'Link',   icon: '🔗', media: 'image' },
  image: { label: 'Gambar', icon: '🖼️', media: 'image' },
  video: { label: 'Video',  icon: '🎬', media: 'video' },
  text:  { label: 'Teks',   icon: '📝', media: '' },
  audio: { label: 'Audio',  icon: '🎵', media: 'audio' }
};

function typeOf(it) {
  return it && CONTENT_TYPES[it.type] ? it.type : 'link';
}

function mediaKindOf(it) {
  if (!it) return '';
  const m = it.mediaMime || '';
  if (m) return m.split('/')[0];
  return (it.imageKey || it.imageData) ? 'image' : '';
}

/* apakah item benar-benar punya isi untuk ditampilkan ke pengunjung */
function itemHasContent(it) {
  const t = typeOf(it);
  if (t === 'text') return !!(it.text && it.text.trim());
  if (t === 'image' || t === 'video' || t === 'audio') return !!imageSrcOf(it);
  return (it.links || []).some(function (l) { return l && l.url; });
}

function renderProfile() {
  const p = state.profile;
  const name = p.name || ownerDefaults().name;
  const handle = (p.handle || '').replace(/^@/, '');

  $('#pName').textContent = name;

  const h = $('#pHandle');
  h.textContent = handle ? '@' + handle : '';
  h.hidden = !handle;

  const bio = $('#pBio');
  bio.textContent = p.bio || '';
  bio.hidden = !p.bio;

  const av = $('#avatar');
  const src = avatarSrc();
  if (src) {
    av.innerHTML = '<img src="' + src + '" alt="">';
  } else {
    av.textContent = initials(name);
  }

  $('#footName').textContent = name;
  document.title = name + ' — Link';

  renderSocial();
}

function render() {
  renderProfile();

  const box = $('#links');
  const list = state.items.filter(function (it) {
    if (it.hidden && !isOwner) return false;
    if (!isOwner && !itemHasContent(it)) return false;
    return true;
  });

  const empty = $('#empty');
  if (!list.length) {
    box.innerHTML = '';
    empty.hidden = true;
    return;
  }
  empty.hidden = true;

  box.innerHTML = list.map(function (it) {
    const type = typeOf(it);
    const conf = CONTENT_TYPES[type];
    const src = imageSrcOf(it);

    const label =
      '<span class="lbl">' +
        '<span class="name">' + esc(it.title || conf.label) + '</span>' +
        (it.desc ? '<span class="desc">' + esc(it.desc) + '</span>' : '') +
        (it.hidden ? '<span class="state-chip">disembunyikan</span>' : '') +
      '</span>';

    const tools = isOwner
      ? '<div class="tools">' +
          '<button class="tool" data-tool="up" data-id="' + it.id + '" title="Naikkan">↑</button>' +
          '<button class="tool" data-tool="down" data-id="' + it.id + '" title="Turunkan">↓</button>' +
          '<button class="tool" data-tool="hide" data-id="' + it.id + '" title="' + (it.hidden ? 'Tampilkan' : 'Sembunyikan') + '">' + (it.hidden ? '🙈' : '👁') + '</button>' +
          '<button class="tool" data-tool="copy" data-id="' + it.id + '" title="Copy isi">⧉</button>' +
          '<button class="tool" data-tool="edit" data-id="' + it.id + '" title="Edit">✎</button>' +
          '<button class="tool danger" data-tool="del" data-id="' + it.id + '" title="Hapus">🗑</button>' +
        '</div>'
      : '';

    let main = '';

    if (type === 'image') {
      main = '<button type="button" class="linkmain media-card" data-act="view" data-id="' + it.id + '">' +
        label +
        (src
          ? '<img class="media-img" src="' + esc(src) + '" alt="" loading="lazy">'
          : '<span class="thumb-sm">🖼️</span>') +
        '</button>';
    } else if (type === 'video' || type === 'audio') {
      const player = src
        ? (type === 'video'
            ? '<video class="media-player" controls preload="metadata" src="' + esc(src) + '"></video>'
            : '<audio class="media-player" controls preload="metadata" src="' + esc(src) + '"></audio>')
        : '<span class="desc">Media tidak tersedia.</span>';

      main = '<div class="linkmain media-card static">' + label + player + '</div>';
    } else if (type === 'text') {
      main = '<div class="linkmain media-card static text-card">' + label +
        (it.text ? '<p class="text-body">' + esc(it.text) + '</p>' : '') +
        '</div>';
    } else {
      const thumb = src
        ? '<img src="' + esc(src) + '" alt="" loading="lazy">'
        : '<span>🔗</span>';

      const url = firstUrl(it);
      const subs = (it.links || []).slice(1).filter(function (l) { return l && l.url; });

      const subHTML = subs.length
        ? '<div class="sub-links">' + subs.map(function (l) {
            return '<a class="sub-link" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' +
              esc(l.label || l.url) + '</a>';
          }).join('') + '</div>'
        : '';

      main = '<a class="linkmain" href="' + esc(url || '#') + '"' + (url ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' +
        '<span class="thumb-sm" data-act="view" data-id="' + it.id + '">' + thumb + '</span>' +
        label +
        '<span class="arrow">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
            '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>' +
          '</svg>' +
        '</span>' +
      '</a>' + subHTML;
    }

    return '<div class="linkcard' + (it.hidden ? ' is-hidden' : '') + '" data-id="' + it.id + '">' + main + tools + '</div>';
  }).join('');
}

/* =========================================================
   EDITOR LINK
   ========================================================= */
let editingId = null;
let pendingBlob = null;
let pendingURL = null;
let keepImage = true;
let editorType = 'link';

function clearPending() {
  pendingBlob = null;
  if (pendingURL) { URL.revokeObjectURL(pendingURL); pendingURL = null; }
}

function showMediaPreview() {
  const img = $('#dzPreview');
  const vd = $('#dzVideo');
  const au = $('#dzAudio');

  img.hidden = true; img.removeAttribute('src');
  vd.hidden = true; vd.removeAttribute('src');
  au.hidden = true; au.removeAttribute('src');

  const accepted = CONTENT_TYPES[editorType].media;
  let src = '';
  let kind = '';

  if (pendingURL && pendingBlob) {
    src = pendingURL;
    kind = pendingBlob.type.split('/')[0];
  } else {
    const it = editingId ? state.items.find(function (x) { return x.id === editingId; }) : null;
    if (it && keepImage) {
      src = imageSrcOf(it);
      kind = mediaKindOf(it);
    }
  }

  if (src && kind === accepted) {
    if (kind === 'video') { vd.src = src; vd.hidden = false; }
    else if (kind === 'audio') { au.src = src; au.hidden = false; }
    else { img.src = src; img.hidden = false; }
    $('#dzHint').hidden = true;
    $('#dzClear').hidden = false;
  } else {
    $('#dzHint').hidden = false;
    $('#dzClear').hidden = true;
  }
}

function setEditorType(type) {
  editorType = CONTENT_TYPES[type] ? type : 'link';
  const conf = CONTENT_TYPES[editorType];

  [].slice.call(document.querySelectorAll('#typeGrid .type-btn')).forEach(function (b) {
    b.classList.toggle('active', b.dataset.type === editorType);
  });

  $('#linkField').hidden = editorType !== 'link';
  $('#textField').hidden = editorType !== 'text';
  $('#mediaField').hidden = editorType === 'text';
  $('#mediaLabel').textContent =
    editorType === 'link' ? 'Thumbnail (opsional)' : 'File ' + conf.label.toLowerCase();

  $('#fileInput').accept =
    conf.media === 'image' ? 'image/*' :
    conf.media === 'video' ? 'video/*' :
    conf.media === 'audio' ? 'audio/*' : '';

  $('#dzHint').innerHTML =
    '<div class="dz-icon">' + conf.icon + '</div>' +
    '<b>Klik</b> untuk pilih ' + (editorType === 'link' ? 'gambar thumbnail' : 'file ' + conf.label.toLowerCase()) +
    ', atau drag &amp; drop' + (conf.media === 'image' ? ' / paste' : '') + ' di sini';

  if (pendingBlob && pendingBlob.type.split('/')[0] !== conf.media) clearPending();
  showMediaPreview();
}

function openEditor(id) {
  if (!requireOwner()) return;

  editingId = id || null;
  clearPending();
  keepImage = true;

  const it = id ? state.items.find(function (x) { return x.id === id; }) : null;
  const type = it ? typeOf(it) : 'link';

  $('#dlgTitle').textContent = it ? 'Edit konten' : 'Tambah konten';
  $('#fTitle').value = it ? it.title || '' : '';
  $('#fDesc').value = it ? it.desc || '' : '';
  $('#fText').value = it ? it.text || '' : '';
  $('#fHidden').checked = it ? !!it.hidden : false;

  const linkList = $('#linkList');
  linkList.innerHTML = '';
  const links = (it && it.links && it.links.length) ? it.links : [{ label: '', url: '' }];
  links.forEach(function (l) { addLinkRow(l.label || '', l.url || ''); });

  setEditorType(type);

  $('#overlay').classList.add('open');
  setTimeout(function () { $('#fTitle').focus(); }, 60);
}

function closeEditor() {
  $('#overlay').classList.remove('open');
  editingId = null;
  pendingBlob = null;
  if (pendingURL) { URL.revokeObjectURL(pendingURL); pendingURL = null; }
}

function addLinkRow(label, url) {
  const row = document.createElement('div');
  row.className = 'linkedit';
  row.innerHTML =
    '<input class="lbl" type="text" placeholder="Label (opsional)">' +
    '<input class="url" type="text" placeholder="https://...">' +
    '<button type="button" class="iconbtn" title="Hapus link">✕</button>';

  row.querySelector('.lbl').value = label || '';
  row.querySelector('.url').value = url || '';
  row.querySelector('button').addEventListener('click', function () { row.remove(); });

  $('#linkList').appendChild(row);
}

async function setPendingMedia(file) {
  try {
    const conf = CONTENT_TYPES[editorType];
    const kind = (file.type || '').split('/')[0];

    if (!conf.media) throw new Error('Tipe konten ini tidak memakai media');
    if (kind !== conf.media) throw new Error('File harus ' + conf.label.toLowerCase());

    const blob = kind === 'image' ? await compressImage(file) : file;

    pendingBlob = blob;
    if (pendingURL) URL.revokeObjectURL(pendingURL);
    pendingURL = URL.createObjectURL(blob);
    keepImage = true;

    showMediaPreview();
  } catch (e) {
    toast(e.message || 'Gagal memuat file');
  }
}

function collectLinks() {
  const rows = [].slice.call(document.querySelectorAll('#linkList .linkedit'));
  return rows
    .map(function (r) {
      return {
        label: r.querySelector('.lbl').value.trim(),
        url: r.querySelector('.url').value.trim()
      };
    })
    .filter(function (l) { return l.url; });
}

async function saveItem() {
  if (!isOwner) return;

  const type = editorType;
  const conf = CONTENT_TYPES[type];
  const title = $('#fTitle').value.trim();
  const desc = $('#fDesc').value.trim();
  const hidden = $('#fHidden').checked;
  const text = $('#fText').value.trim();
  const links = type === 'link' ? collectLinks() : [];

  if (type === 'link' && !links.length) return toast('Isi minimal satu link (https://...)');
  if (type === 'text' && !text) return toast('Tulis teks dulu');

  const current = editingId ? state.items.find(function (x) { return x.id === editingId; }) : null;
  const keptMedia = keepImage && mediaKindOf(current) === conf.media;

  if (type !== 'link' && conf.media && !pendingBlob && !keptMedia) {
    return toast('Pilih file ' + conf.label.toLowerCase() + ' dulu');
  }

  let item = current;
  const isNew = !item;

  if (isNew) {
    item = {
      id: uid(), type: type, title: '', desc: '', text: '', links: [], hidden: false,
      createdAt: Date.now(), updatedAt: Date.now()
    };
    state.items.push(item);
  }

  const fallbackTitle =
    type === 'link' ? (links[0].label || 'Link') :
    type === 'text' ? (text.slice(0, 28) || 'Teks') : conf.label;

  item.type = type;
  item.title = title || fallbackTitle;
  item.desc = desc;
  item.text = type === 'text' ? text : '';
  item.hidden = hidden;
  item.links = links;
  item.updatedAt = Date.now();

  if (pendingBlob) {
    await attachImage(item, pendingBlob);
    item.mediaMime = pendingBlob.type;
    clearPending();
  } else if (!keptMedia) {
    await removeImage(item);
    delete item.mediaMime;
  }

  await save();
  closeEditor();
  render();
  toast(isNew ? '✓ Konten ditambahkan' : '✓ Perubahan disimpan');
}

async function deleteItem(id) {
  if (!requireOwner()) return;

  const it = state.items.find(function (x) { return x.id === id; });
  if (!it) return;
  if (!confirm('Hapus "' + (it.title || 'link ini') + '"?')) return;

  await removeImage(it);
  state.items = state.items.filter(function (x) { return x.id !== id; });

  await save();
  render();
  toast('Link dihapus');
}

function moveItem(id, dir) {
  if (!isOwner) return;
  const i = state.items.findIndex(function (x) { return x.id === id; });
  const j = i + dir;
  if (i < 0 || j < 0 || j >= state.items.length) return;

  const tmp = state.items[i];
  state.items[i] = state.items[j];
  state.items[j] = tmp;

  save();
  render();
}

/* =========================================================
   PROFIL
   ========================================================= */
let profBlob = null;
let profURL = null;
let profKeep = true;

function openProfile() {
  if (!requireOwner()) return;

  profBlob = null;
  if (profURL) { URL.revokeObjectURL(profURL); profURL = null; }
  profKeep = true;

  const p = state.profile;
  $('#profName').value = p.name || '';
  $('#profHandle').value = (p.handle || '').replace(/^@/, '');
  $('#profBio').value = p.bio || '';

  SOCIALS.forEach(function (s) {
    document.getElementById(s.field).value = (p.social && p.social[s.key]) || '';
  });

  const av = $('#profAvatar');
  const src = avatarSrc();
  if (src) av.innerHTML = '<img src="' + src + '" alt="">';
  else av.textContent = initials(p.name || ownerDefaults().name);

  $('#profOverlay').classList.add('open');
  setTimeout(function () { $('#profName').focus(); }, 60);
}

function closeProfile() {
  $('#profOverlay').classList.remove('open');
  profBlob = null;
  if (profURL) { URL.revokeObjectURL(profURL); profURL = null; }
}

async function saveProfile() {
  if (!isOwner) return;

  const name = $('#profName').value.trim();
  const handle = $('#profHandle').value.trim().replace(/^@/, '').replace(/\s+/g, '');
  const bio = $('#profBio').value.trim();

  state.profile.name = name || ownerDefaults().name;
  state.profile.handle = handle;
  state.profile.bio = bio;

  const social = {};
  SOCIALS.forEach(function (s) {
    const url = normalizeSocial(s.key, document.getElementById(s.field).value);
    if (url) social[s.key] = url;
  });
  state.profile.social = social;

  if (profBlob) {
    await attachAvatar(profBlob);
    profBlob = null;
    if (profURL) { URL.revokeObjectURL(profURL); profURL = null; }
  } else if (!profKeep) {
    await removeAvatar();
  }

  await save();
  closeProfile();
  render();
  toast('✓ Profil disimpan');
}

/* =========================================================
   EXPORT / IMPORT
   ========================================================= */
async function exportData() {
  if (!requireOwner()) return;

  const items = [];
  for (const it of state.items) {
    const copy = Object.assign({}, it);
    if (it.imageKey && useIDB) {
      try {
        const blob = await idbGet('images', it.imageKey);
        if (blob) {
          copy.image = await blobToDataURL(blob);
          copy.mediaMime = copy.mediaMime || blob.type;
        }
      } catch (e) {}
    } else if (it.imageData) {
      copy.image = it.imageData;
    }
    items.push(copy);
  }

  const profile = Object.assign({}, state.profile);
  if (state.profile.avatarKey && useIDB) {
    try {
      const blob = await idbGet('images', state.profile.avatarKey);
      if (blob) profile.avatar = await blobToDataURL(blob);
    } catch (e) {}
  } else if (state.profile.avatarData) {
    profile.avatar = state.profile.avatarData;
  }

  const payload = { app: 'link-board', version: 3, exportedAt: new Date().toISOString(), profile: profile, items: items };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');

  a.href = URL.createObjectURL(blob);
  a.download = 'link-board-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();

  setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  toast('✓ Backup diunduh');
}

function dataURLtoBlob(dataURL) {
  const parts = dataURL.split(',');
  const mime = (parts[0].match(/data:([^;]+)/) || [])[1] || 'image/webp';
  const bin = atob(parts[1]);
  const arr = new Uint8Array(bin.length);

  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

async function importData(file) {
  if (!requireOwner()) return;

  try {
    const data = JSON.parse(await file.text());
    const incoming = Array.isArray(data) ? data : data.items;
    if (!Array.isArray(incoming)) throw new Error('Format file tidak dikenali');

    let added = 0;
    for (const raw of incoming) {
      const item = {
        id: uid(),
        type: CONTENT_TYPES[raw.type] ? raw.type : 'link',
        title: raw.title || '',
        desc: raw.desc || raw.caption || '',
        text: raw.text || '',
        links: Array.isArray(raw.links) ? raw.links.filter(function (l) { return l && l.url; }) : [],
        mediaMime: raw.mediaMime || '',
        hidden: !!raw.hidden,
        createdAt: raw.createdAt || Date.now(),
        updatedAt: raw.updatedAt || Date.now()
      };
      state.items.push(item);

      if (raw.image) {
        try {
          const blob = dataURLtoBlob(raw.image);
          await attachImage(item, blob);
          item.mediaMime = raw.mediaMime || blob.type;
        } catch (e) { /* lewati media rusak */ }
      }
      added++;
    }

    if (data.profile) {
      if (data.profile.name) state.profile.name = data.profile.name;
      if (typeof data.profile.handle === 'string') state.profile.handle = data.profile.handle;
      if (typeof data.profile.bio === 'string') state.profile.bio = data.profile.bio;
      if (data.profile.social && typeof data.profile.social === 'object') {
        state.profile.social = data.profile.social;
      }
      if (data.profile.avatar) {
        try { await attachAvatar(dataURLtoBlob(data.profile.avatar)); } catch (e) {}
      }
    }

    await save();
    render();
    toast('✓ ' + added + ' konten diimpor');
  } catch (e) {
    toast('Gagal import: ' + (e.message || 'file tidak valid'));
  }
}

/* =========================================================
   EVENT
   ========================================================= */
function wire() {
  /* tema */
  $('#btnTheme').addEventListener('click', function () {
    applyTheme(currentTheme() === 'light' ? 'dark' : 'light', true);
  });

  /* mode pemilik */
  $('#btnLock').addEventListener('click', function () {
    if (isOwner) return lockOwner();
    openPinModal(pinRecord ? 'login' : 'setup');
  });

  $('#pinSubmit').addEventListener('click', submitPin);
  $('#pinCancel').addEventListener('click', closePinModal);
  $('#btnChangePin').addEventListener('click', function () { openPinModal('change'); });

  $('#pinOverlay').addEventListener('mousedown', function (e) {
    if (e.target.id === 'pinOverlay') closePinModal();
  });

  ['#pinOld', '#pinNew', '#pinConfirm'].forEach(function (sel) {
    document.querySelector(sel).addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); submitPin(); }
    });
  });

  /* aksi link */
  $('#btnAdd').addEventListener('click', function () { openEditor(); });
  $('#btnEmptyAdd').addEventListener('click', function () { openEditor(); });
  $('#btnProfile').addEventListener('click', openProfile);
  $('#btnExport').addEventListener('click', exportData);
  $('#btnImport').addEventListener('click', function () { $('#importInput').click(); });

  /* daftar link */
  $('#links').addEventListener('click', function (e) {
    const tool = e.target.closest('[data-tool]');
    if (tool) {
      const id = tool.dataset.id;
      const it = state.items.find(function (x) { return x.id === id; });
      if (!it) return;

      switch (tool.dataset.tool) {
        case 'up': moveItem(id, -1); break;
        case 'down': moveItem(id, 1); break;
        case 'hide':
          it.hidden = !it.hidden;
          it.updatedAt = Date.now();
          save();
          render();
          toast(it.hidden ? 'Link disembunyikan dari pengunjung' : 'Link ditampilkan');
          break;
        case 'copy': copyText(firstUrl(it) || it.text || it.title); break;
        case 'edit': openEditor(id); break;
        case 'del': deleteItem(id); break;
      }
      return;
    }

    const thumb = e.target.closest('[data-act="view"]');
    if (thumb) {
      e.preventDefault();
      const id = thumb.dataset.id;
      const it = state.items.find(function (x) { return x.id === id; });
      const src = it ? imageSrcOf(it) : '';
      if (!src) return;
      $('#viewerImg').src = src;
      $('#viewer').classList.add('open');
    }
  });

  /* editor link */
  $('#btnCancel').addEventListener('click', closeEditor);
  $('#btnSave').addEventListener('click', saveItem);

  $('#btnAddLink').addEventListener('click', function () {
    addLinkRow('', '');
    const rows = document.querySelectorAll('#linkList .linkedit');
    rows[rows.length - 1].querySelector('.url').focus();
  });

  $('#typeGrid').addEventListener('click', function (e) {
    const b = e.target.closest('.type-btn');
    if (b) setEditorType(b.dataset.type);
  });

  $('#overlay').addEventListener('mousedown', function (e) {
    if (e.target.id === 'overlay') closeEditor();
  });

  /* profil */
  $('#profSave').addEventListener('click', saveProfile);
  $('#profCancel').addEventListener('click', closeProfile);
  $('#profOverlay').addEventListener('mousedown', function (e) {
    if (e.target.id === 'profOverlay') closeProfile();
  });

  $('#profPick').addEventListener('click', function () { $('#profFile').click(); });

  $('#profFile').addEventListener('change', async function (e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;

    try {
      const blob = await compressImage(f);
      profBlob = blob;
      profKeep = true;
      if (profURL) URL.revokeObjectURL(profURL);
      profURL = URL.createObjectURL(blob);
      const av = $('#profAvatar');
      av.innerHTML = '<img src="' + profURL + '" alt="">';
    } catch (err) {
      toast(err.message || 'Gagal memuat gambar');
    }
  });

  $('#profClear').addEventListener('click', function () {
    profBlob = null;
    profKeep = false;
    if (profURL) { URL.revokeObjectURL(profURL); profURL = null; }
    const av = $('#profAvatar');
    av.textContent = initials($('#profName').value || state.profile.name || ownerDefaults().name);
  });

  /* gambar di editor */
  const dz = $('#dropzone');

  dz.addEventListener('click', function (e) {
    if (e.target.id === 'dzClear' || e.target.closest('video,audio')) return;
    $('#fileInput').click();
  });

  $('#fileInput').addEventListener('change', function (e) {
    if (e.target.files && e.target.files[0]) setPendingMedia(e.target.files[0]);
    e.target.value = '';
  });

  $('#dzClear').addEventListener('click', function (e) {
    e.stopPropagation();
    clearPending();
    keepImage = false;
    showMediaPreview();
  });

  ['dragenter', 'dragover'].forEach(function (ev) {
    dz.addEventListener(ev, function (e) {
      e.preventDefault();
      dz.classList.add('drag');
    });
  });

  ['dragleave', 'drop'].forEach(function (ev) {
    dz.addEventListener(ev, function (e) {
      e.preventDefault();
      dz.classList.remove('drag');
    });
  });

  dz.addEventListener('drop', function (e) {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) setPendingMedia(f);
  });

  document.addEventListener('paste', function (e) {
    if (!$('#overlay').classList.contains('open')) return;

    const items = [].slice.call(e.clipboardData ? e.clipboardData.items : []);
    const media = items.find(function (i) { return i.type && /^(image|video|audio)\//.test(i.type); });

    if (media) {
      const file = media.getAsFile();
      if (file) { setPendingMedia(file); e.preventDefault(); }
    }
  });

  /* viewer */
  $('#viewer').addEventListener('click', function () {
    $('#viewer').classList.remove('open');
    $('#viewerImg').src = '';
  });

  /* keyboard */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if ($('#viewer').classList.contains('open')) {
        $('#viewer').classList.remove('open');
        $('#viewerImg').src = '';
      } else if ($('#pinOverlay').classList.contains('open')) {
        closePinModal();
      } else if ($('#profOverlay').classList.contains('open')) {
        closeProfile();
      } else if ($('#overlay').classList.contains('open')) {
        closeEditor();
      }
    }

    if ($('#overlay').classList.contains('open') && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      saveItem();
    }
  });

  /* input file import */
  const imp = document.createElement('input');
  imp.type = 'file';
  imp.id = 'importInput';
  imp.accept = 'application/json,.json';
  imp.hidden = true;
  document.body.appendChild(imp);

  imp.addEventListener('change', function (e) {
    const f = e.target.files && e.target.files[0];
    if (f) importData(f);
    e.target.value = '';
  });
}

/* =========================================================
   START
   ========================================================= */
pinRecord = loadPin();
isOwner = (function () {
  try { return !!pinRecord && sessionStorage.getItem(UNLOCK_KEY) === '1'; }
  catch (e) { return false; }
})();

applyTheme(currentTheme(), false);
applyOwner();
wire();

init().then(function () {
  applyOwnerMode();
});
