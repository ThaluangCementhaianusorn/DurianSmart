/* เปิดจาก LINE (เบราว์เซอร์ในแอปมักปิดกล้อง) → เปิดใน Chrome/Safari อัตโนมัติ */
if (/\bLine\//i.test(navigator.userAgent) &&!/openExternalBrowser=1/.test(location.search)) {
  location.replace(location.href.split("#")[0] + (location.search ? "&" : "?") + "openExternalBrowser=1" + location.hash);
}
/* ===== DurianSmart – App shell & router ===== */
const NAV = [
  { href: '#/', icon: 'house', label: 'หน้าหลัก', match: /^\/?$/ },
  { href: '#/trees', icon: 'trees', label: 'ต้นไม้', match: /^\/(trees|tree|qr)/ },
  { href: '#/camera', icon: 'camera', label: 'ถ่าย AI', match: /^\/camera/, cam: true },
  { href: '#/log', icon: 'notebook-pen', label: 'บันทึก', match: /^\/log/ },
  { href: '#/expenses', icon: 'wallet', label: 'รายจ่าย', match: /^\/expenses/ },
  { href: '#/reminders', icon: 'bell', label: 'แจ้งเตือน', match: /^\/reminders/, side: true },
  { href: '#/reports', icon: 'chart-column', label: 'รายงาน', match: /^\/reports/ },
  { href: '#/settings', icon: 'settings', label: 'ตั้งค่า', match: /^\/settings/, side: true }
];
const ROUTES = [
  [/^\/?$/, pageDashboard, true],
  [/^\/trees$/, pageTrees, true],
  [/^\/tree\/(.+)$/, pageTree, true],
  [/^\/camera(?:\/(.+))?$/, pageCamera, false],
  [/^\/log$/, pageLog, false],
  [/^\/reminders$/, pageReminders, true],
  [/^\/reports$/, pageReports, false],
  [/^\/expenses$/, pageExpenses, false],
  [/^\/settings$/, pageSettings, false],
  [/^\/qr$/, pageQR, true]
];

const App = {
  path: '/', liveSafe: true, _tl: null,

  installEvt: null,
  isStandalone() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; },
  isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },
  installCardHTML() {
    if (this.isStandalone() || localStorage.getItem('ds_install_hide') === todayStr()) return '';
    return `<div class="install-card mt fade-in"><img src="assets/icon-192.png" alt="">
      <div class="grow"><b>ติดตั้งแอปลงมือถือ</b><div>เปิดใช้ได้จากหน้าจอโทรศัพท์ เหมือนแอปทั่วไป</div></div>
      <button class="btn btn-gold btn-lg" onclick="App.install()">${icon('download')} ติดตั้ง</button>
      <button class="icon-btn install-x" style="background:transparent;color:inherit" title="ซ่อน" onclick="localStorage.setItem('ds_install_hide','${todayStr()}');this.parentElement.remove()">${icon('x')}</button></div>`;
  },
  async install() {
    if (this.installEvt) {
      this.installEvt.prompt();
      const r = await this.installEvt.userChoice;
      if (r.outcome === 'accepted') { toast('กำลังติดตั้งแอป...'); this.installEvt = null; }
      return;
    }
    const ios = this.isIOS();
    openModal(`<h2>วิธีติดตั้งแอปลงมือถือ</h2>
      ${ios ? `<ol class="steps big-steps"><li>เปิดเว็บนี้ด้วย <b>Safari</b></li><li>แตะปุ่ม <b>แชร์</b> ${icon('share')} ด้านล่างจอ</li><li>เลื่อนแล้วแตะ <b>"เพิ่มไปยังหน้าจอโฮม"</b> ${icon('square-plus')}</li><li>แตะ <b>"เพิ่ม"</b> มุมขวาบน</li></ol>`
      : `<ol class="steps big-steps"><li>เปิดเว็บนี้ด้วย <b>Google Chrome</b></li><li>แตะปุ่ม <b>⋮</b> (สามจุด) มุมขวาบน</li><li>แตะ <b>"ติดตั้งแอป"</b> หรือ <b>"เพิ่มลงในหน้าจอหลัก"</b></li><li>แตะ <b>"ติดตั้ง"</b></li></ol>`}
      <div class="alert green mt">${icon('smartphone')}<div>เสร็จแล้วจะมีไอคอน <b>ทุเรียนสมาร์ท</b> บนหน้าจอโทรศัพท์</div></div>`);
  },
  applyFont() { document.documentElement.dataset.fs = DS.cfg.fontSize || 'l'; },

  init() {
    DS.loadConfig();
    this.applyFont();
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.installEvt = e; });
    window.addEventListener('appinstalled', () => { toast('ติดตั้งแอปเรียบร้อย'); $$('.install-card').forEach((x) => x.remove()); });
    $('#side-nav').innerHTML = NAV.map((n) => `<a href="${n.href}" data-nav="${n.href}">${icon(n.icon)}<span>${n.label}</span></a>`).join('');
    $('#bottom-nav').innerHTML = NAV.filter((n) => !n.side).map((n) => n.cam
      ? `<a href="${n.href}" class="cam" data-nav="${n.href}"><span class="fab">${icon(n.icon)}</span>${n.label}</a>`
      : `<a href="${n.href}" data-nav="${n.href}">${icon(n.icon)}<span>${n.label}</span></a>`).join('');
    $('#scan-btn').onclick = () => this.scan();
    $('#sync-pill').onclick = () => { if (DS.mode === 'live') { DS.poll(); toast('กำลังซิงก์ข้อมูล...', 'info', 1500); } else location.hash = '#/settings'; };
    window.addEventListener('hashchange', () => this.render());
    DS.on((type) => {
      if (type === 'net' || type === 'tick' || type === 'data') this.updateSync();
      if (type === 'remote' && this.liveSafe && !$('.modal-backdrop')) this.render(true);
    });
    this.updateSync();
    this.render();
    DS.init().then(() => { this.render(true); this.notifyDue(); });
    setInterval(() => this.updateSync(), 15000);
  },

  parse() {
    const h = location.hash.replace(/^#/, '') || '/';
    const [path, qs] = h.split('?');
    return { path, query: Object.fromEntries(new URLSearchParams(qs || '')) };
  },

  render(soft = false) {
    const { path, query } = this.parse();
    const view = $('#view');
    const keepScroll = soft && path === this.path ? window.scrollY : 0;
    if (!soft || path !== this.path) { Cam.stop(); }
    this.stopTimelapse();
    Charts.clear();
    this.path = path;
    let found = false;
    for (const [re, fn, safe] of ROUTES) {
      const m = path.match(re);
      if (m) {
        found = true; this.liveSafe = safe;
        try { fn(view, m.slice(1).filter((x) => x !== undefined), query); }
        catch (e) { console.error(e); view.innerHTML = `<div class="card">${emptyHTML('bug', 'เกิดข้อผิดพลาด', e.message)}</div>`; }
        break;
      }
    }
    if (!found) view.innerHTML = emptyHTML('map-pin-off', 'ไม่พบหน้านี้') + `<div style="text-align:center"><a class="btn btn-primary" href="#/">กลับหน้าหลัก</a></div>`;
    $$('[data-nav]').forEach((a) => { const n = NAV.find((x) => x.href === a.dataset.nav); a.classList.toggle('active', n.match.test(path)); });
    $('#garden-name').textContent = DS.cfg.gardenName || 'DurianSmart';
    const tt = $('#top-title'); if (tt) { const nv = NAV.find((n) => n.match.test(location.hash.slice(1) || '/')); tt.innerHTML = `<b>${esc(nv ? nv.label : '')}</b><span>${esc(DS.cfg.gardenName || '')} · ${fmtDate(todayStr(), true)}</span>`; }
    refreshIcons();
    if (soft) window.scrollTo(0, keepScroll); else window.scrollTo(0, 0);
  },

  stopTimelapse() {
    if (this._tl) { clearInterval(this._tl); this._tl = null; }
    const b = $('#tl-play'); if (b) { b.innerHTML = icon('play'); refreshIcons(); }
  },

  updateSync() {
    const pill = $('#sync-pill');
    const q = DS.queue().length;
    let cls = DS.net, text;
    if (DS.mode === 'demo') { cls = 'demo'; text = 'โหมดตัวอย่าง'; }
    else if (DS.net === 'online') text = 'เรียลไทม์' + (DS.lastSync ? ' · ' + new Date(DS.lastSync).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) : '');
    else if (DS.net === 'syncing') text = 'กำลังซิงก์...';
    else if (DS.net === 'offline') text = 'ออฟไลน์' + (q ? ` · รอส่ง ${q}` : '');
    else if (DS.net === 'error') text = 'เชื่อมต่อผิดพลาด';
    else text = 'กำลังเชื่อมต่อ...';
    pill.className = 'sync-pill ' + cls;
    pill.innerHTML = `<span class="dot"></span><span>${text}</span>`;
    const sf = $('#side-foot');
    if (sf) sf.innerHTML = DS.mode === 'live' ? `ฐานข้อมูล: Google Sheet<br>${DS.data.trees.length} ต้น · ${DS.data.photos.length} ผลตรวจ` : 'โหมดตัวอย่าง<br><a href="#/settings" style="color:var(--gold)">เชื่อมต่อ Google Sheet</a>';
  },

  async scan() {
    const m = openModal(`<h2>สแกน QR Code ประจำต้น</h2><div id="qr-reader" style="border-radius:18px;overflow:hidden;background:#000;min-height:280px"></div>
      <p class="muted mt" style="text-align:center">หันกล้องไปที่ QR ที่ติดเสาหรือสแลนของต้น</p>
      <div class="field mt"><label>หรือพิมพ์รหัสต้น</label><div class="input-group"><input class="input" id="qr-manual" placeholder="เช่น T-07"><button class="btn btn-primary" id="qr-go">ไป</button></div></div>`,
      { onClose: () => { if (scanner) scanner.stop().catch(() => { }); } });
    let scanner = null;
    const go = (txt) => {
      const mm = String(txt).match(/#\/tree\/([^?#]+)/);
      const id = mm ? decodeURIComponent(mm[1]) : String(txt).trim().toUpperCase();
      if (!Calc.tree(id)) { toast('ไม่พบต้น ' + id, 'warn'); return false; }
      m.close(); location.hash = '#/tree/' + encodeURIComponent(id); return true;
    };
    $('#qr-go', m.el).onclick = () => go($('#qr-manual', m.el).value);
    $('#qr-manual', m.el).onkeydown = (e) => { if (e.key === 'Enter') go(e.target.value); };
    try {
      await loadScript(LIBS.qrScan);
      if (!$('#qr-reader')) return;
      scanner = new Html5Qrcode('qr-reader');
      let done = false;
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 240 } }, (txt) => {
        if (done) return; if (go(txt)) { done = true; }
      });
    } catch (e) {
      const r = $('#qr-reader'); if (r) r.innerHTML = `<div class="empty" style="color:#fff">${icon('camera-off')}<b style="color:#fff">เปิดกล้องไม่ได้</b>${esc(e.message || e)}</div>`;
      refreshIcons();
    }
  },

  async notifyDue(force) {
    const due = Calc.dueReminders(0);
    if (!due.length || !('Notification' in window) || Notification.permission !== 'granted') return;
    const key = 'ds_notified_' + todayStr();
    if (!force && localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
    const body = due.map((r) => `• ${r.title} (${relDays(r.daysLeft)}) ใช้ ${fmtNum(r.totalNeed, 2)} ${r.unit}`).join('\n');
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) reg.showNotification('DurianSmart: ถึงรอบดูแลสวน', { body, icon: 'assets/icon-192.png', badge: 'assets/icon-192.png', tag: 'ds-due' });
      else new Notification('DurianSmart: ถึงรอบดูแลสวน', { body, icon: 'assets/icon-192.png' });
    } catch (e) { }
  }
};

document.addEventListener('DOMContentLoaded', () => {
  App.init();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
});

/* ใส่ชื่อหัวคอลัมน์ให้ทุกช่องตาราง (data-label) → บนมือถือแสดงเป็นการ์ด "หัวข้อ : ค่า" */
(function () {
  const label = () => {
    document.querySelectorAll('table.tbl').forEach((t) => {
      const hs = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
      t.querySelectorAll('tbody tr, tfoot tr').forEach((tr) => {
        let i = 0;
        [...tr.children].forEach((td) => {
          const span = +(td.getAttribute('colspan') || 1);
          if (!td.hasAttribute('data-label')) td.setAttribute('data-label', span > 1 ? '' : (hs[i] || ''));
          i += span;
        });
      });
    });
  };
  let raf = 0;
  new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; label(); }); })
    .observe(document.documentElement, { childList: true, subtree: true });
})();
