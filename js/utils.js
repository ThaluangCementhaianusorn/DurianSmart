/* ===== DurianSmart – utilities ===== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const num = (v) => (v === '' || v === null || v === undefined || isNaN(+v) ? null : +v);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function toDateStr(d) {
  const x = new Date(d);
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}
const todayStr = () => toDateStr(new Date());
function parseDate(s) {
  if (!s) return new Date(NaN);
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
function addDays(s, n) { const d = parseDate(s); d.setDate(d.getDate() + n); return toDateStr(d); }
function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 86400000); }
function monthEnd(y, m) { return toDateStr(new Date(y, m + 1, 0)); } // m: 0-11
function monthStart(y, m) { return toDateStr(new Date(y, m, 1)); }

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const TH_MONTHS_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

function fmtDate(s, long) {
  if (!s) return '-';
  const d = parseDate(s);
  if (isNaN(d)) return String(s);
  return d.getDate() + ' ' + (long ? TH_MONTHS_FULL : TH_MONTHS)[d.getMonth()] + ' ' + (d.getFullYear() + 543);
}
function fmtNum(n, dig = 0) {
  if (n === null || n === undefined || n === '' || isNaN(+n)) return '-';
  return Number(n).toLocaleString('th-TH', { maximumFractionDigits: dig });
}
const fmtMoney = (n) => fmtNum(n, 0) + ' บาท';
function relDays(d) {
  if (d === 0) return 'วันนี้';
  if (d === 1) return 'พรุ่งนี้';
  if (d === -1) return 'เมื่อวาน';
  return d > 0 ? `อีก ${d} วัน` : `เลยมา ${-d} วัน`;
}
function treeAge(plantDate) {
  if (!plantDate) return '-';
  const m = Math.max(0, Math.round(daysBetween(plantDate, todayStr()) / 30.44));
  const y = Math.floor(m / 12), mm = m % 12;
  return (y ? y + ' ปี ' : '') + (mm || !y ? mm + ' เดือน' : '');
}

const STATUS = {
  good: { label: 'สมบูรณ์ดี', short: 'ดี', color: '#16a34a', bg: '#dcfce7' },
  warn: { label: 'เฝ้าระวัง', short: 'ระวัง', color: '#ca8a04', bg: '#fef3c7' },
  bad: { label: 'ต้องดูแลด่วน', short: 'ด่วน', color: '#dc2626', bg: '#fee2e2' },
  none: { label: 'ยังไม่ประเมิน', short: '-', color: '#94a3b8', bg: '#f1f5f9' }
};
function statusOf(score) {
  const s = num(score);
  if (s === null) return 'none';
  return s >= 75 ? 'good' : s >= 50 ? 'warn' : 'bad';
}

const ACT_TYPES = {
  fertilizer: { label: 'ใส่ปุ๋ย', short: 'ใส่ปุ๋ย', hint: 'ปุ๋ยเคมี / อินทรีย์', icon: 'sprout', color: '#16a34a' },
  spray: { label: 'ฉีดพ่น / ไตรโคเดอร์มา', short: 'ฉีดพ่น', hint: 'ไตรโคฯ / ฮอร์โมน', icon: 'spray-can', color: '#0891b2' },
  water: { label: 'รดน้ำ', short: 'รดน้ำ', hint: 'ให้น้ำต้น', icon: 'droplets', color: '#2563eb' },
  prune: { label: 'ตัดแต่งกิ่ง', short: 'ตัดแต่งกิ่ง', hint: 'กิ่งแห้ง / จัดทรง', icon: 'scissors', color: '#7c3aed' },
  treat: { label: 'รักษาโรค / แมลง', short: 'รักษาโรค', hint: 'ยา / กำจัดแมลง', icon: 'stethoscope', color: '#dc2626' },
  other: { label: 'อื่นๆ', short: 'อื่นๆ', hint: 'งานอื่น', icon: 'clipboard-list', color: '#64748b' }
};
const PRODUCT_PRESETS = {
  fertilizer: ['ปุ๋ยสูตร 15-15-15', 'ปุ๋ยอินทรีย์', 'ปุ๋ยสูตร 8-24-24', 'ปุ๋ยสูตร 13-13-21', 'ปุ๋ยสูตร 46-0-0', 'ปุ๋ยคอก'],
  spray: ['ไตรโคเดอร์มา', 'บิวเวอร์เรีย', 'สารจับใบ', 'ฮอร์โมนไข่', 'ปุ๋ยทางใบ'],
  water: ['น้ำ'],
  prune: ['ตัดกิ่งแห้ง', 'ตัดกิ่งกระโดง', 'จัดทรงพุ่ม'],
  treat: ['ฟอสอีทิล-อะลูมิเนียม', 'เมทาแลกซิล', 'อิมิดาโคลพริด', 'ปูนแดงทาแผล'],
  other: []
};
const UNITS = ['กก.', 'กรัม', 'ลิตร', 'ซีซี', 'กระสอบ', 'ครั้ง'];

const icon = (name, cls = '') => `<i data-lucide="${name}" class="${cls}"></i>`;
const refreshIcons = () => { try { window.lucide && lucide.createIcons(); } catch (e) { } };

/* ---- Toast ---- */
function toast(msg, type = 'ok', ms = 3200) {
  const root = $('#toast-root');
  const t = document.createElement('div');
  const ic = { ok: 'circle-check', warn: 'triangle-alert', err: 'circle-x', info: 'info' }[type] || 'info';
  t.className = 'toast toast-' + type;
  t.innerHTML = icon(ic) + `<span>${esc(msg)}</span>`;
  root.appendChild(t);
  refreshIcons();
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, ms);
}

/* ---- Modal ---- */
function openModal(html, { wide = false, onClose } = {}) {
  const root = $('#modal-root');
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal ${wide ? 'modal-wide' : ''}" role="dialog">
      <button class="modal-close" aria-label="ปิด">${icon('x')}</button>${html}</div>`;
  root.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const close = () => {
    wrap.classList.remove('show');
    setTimeout(() => { wrap.remove(); if (!root.children.length) document.body.classList.remove('no-scroll'); }, 250);
    onClose && onClose();
  };
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  $('.modal-close', wrap).onclick = close;
  refreshIcons();
  requestAnimationFrame(() => wrap.classList.add('show'));
  return { el: $('.modal', wrap), close };
}
function confirmBox(message, okText = 'ยืนยัน', danger = true) {
  return new Promise((resolve) => {
    let done = false;
    const m = openModal(`<div class="confirm"><div class="confirm-icon ${danger ? 'danger' : ''}">${icon(danger ? 'triangle-alert' : 'circle-help')}</div>
      <h3>${esc(message)}</h3>
      <div class="btn-row"><button class="btn btn-ghost btn-lg" data-no>ยกเลิก</button>
      <button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-lg" data-yes>${esc(okText)}</button></div></div>`,
      { onClose: () => { if (!done) resolve(false); } });
    $('[data-no]', m.el).onclick = () => { done = true; resolve(false); m.close(); };
    $('[data-yes]', m.el).onclick = () => { done = true; resolve(true); m.close(); };
  });
}

/* ---- ถามรหัสสวน (ครั้งแรกที่บันทึกในเครื่องใหม่) ---- */
let _askTokenP = null;
function askToken() {
  if (_askTokenP) return _askTokenP;
  _askTokenP = new Promise((resolve) => {
    let done = false;
    const m = openModal(`<div class="confirm"><div class="confirm-icon">${icon('key-round')}</div>
      <h3>กรอกรหัสสวน เพื่อบันทึกข้อมูล</h3>
      <p class="muted mb">กรอกครั้งเดียว เครื่องนี้จะจำไว้ให้</p>
      <form id="tok-form"><input class="input input-xl" type="password" id="tok-in" autocomplete="current-password" placeholder="รหัสสวน" style="text-align:center">
      <div class="btn-row mt"><button type="button" class="btn btn-ghost btn-lg" data-no>ยกเลิก</button><button class="btn btn-primary btn-lg">${icon('check')} ตกลง</button></div></form></div>`,
      { onClose: () => { if (!done) resolve(''); _askTokenP = null; } });
    setTimeout(() => $('#tok-in', m.el)?.focus(), 300);
    $('[data-no]', m.el).onclick = () => { done = true; resolve(''); m.close(); };
    $('#tok-form', m.el).onsubmit = (e) => { e.preventDefault(); done = true; resolve($('#tok-in', m.el).value.trim()); m.close(); };
  });
  return _askTokenP;
}

/* ---- Lazy script loader ---- */
const _scripts = {};
function loadScript(src) {
  if (!_scripts[src]) {
    _scripts[src] = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => { delete _scripts[src]; rej(new Error('โหลดไลบรารีไม่สำเร็จ (ต้องต่ออินเทอร์เน็ต)')); };
      document.head.appendChild(s);
    });
  }
  return _scripts[src];
}
const LIBS = {
  qrScan: 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js',
  pdf: 'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js',
  xlsx: 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'
};

/* ---- Image helpers ---- */
function fileToImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = url;
  });
}
function drawToCanvas(src, maxSize = 1280) {
  const w = src.videoWidth || src.naturalWidth || src.width;
  const h = src.videoHeight || src.naturalHeight || src.height;
  const k = Math.min(1, maxSize / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}
function photoSrc(p, size = 800) {
  if (!p) return '';
  if (p.localUrl) return p.localUrl;
  if (p.fileId) return `https://lh3.googleusercontent.com/d/${p.fileId}=w${size}`;
  return p.url || '';
}
function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function parseJSON(s, def) {
  if (s && typeof s === 'object') return s;
  try { return JSON.parse(s); } catch (e) { return def; }
}
