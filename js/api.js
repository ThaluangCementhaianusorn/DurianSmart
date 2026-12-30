/* ===== DurianSmart – Data store + Google Sheets sync (realtime polling) ===== */
const CFG_KEY = 'ds_config', CACHE_KEY = 'ds_cache', QUEUE_KEY = 'ds_queue', DEMO_KEY = 'ds_demo';
const SHEET_KEYS = { Trees: 'trees', Activities: 'activities', Photos: 'photos', Reminders: 'reminders', Expenses: 'expenses' };

const DS = {
  cfg: {},
  data: { trees: [], activities: [], photos: [], reminders: [], expenses: [] },
  version: null,
  mode: 'demo',          // demo | live
  net: 'idle',           // idle | syncing | online | offline | error
  lastSync: null,
  listeners: new Set(),
  _timer: null,

  /* ---------- config ---------- */
  loadConfig() {
    const def = window.DS_CONFIG || {};
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (e) { }
    this.cfg = Object.assign({
      apiUrl: def.API_URL || '', token: '', pollSec: def.POLL_SECONDS || 15,
      gardenName: def.GARDEN_NAME || 'สวนทุเรียน', gardenAddress: def.GARDEN_ADDRESS || '', notify: false
    }, saved);
    // เครื่องที่เคยเปิดก่อนเชื่อม Sheet: ใช้ URL กลางอัตโนมัติ (ยกเว้นผู้ใช้ตั้งเองในหน้าตั้งค่า)
    if (!this.cfg.apiUrl && def.API_URL && !saved.apiExplicit) this.cfg.apiUrl = def.API_URL;
    this.mode = this.cfg.apiUrl ? 'live' : 'demo';
  },
  saveConfig(patch) {
    Object.assign(this.cfg, patch);
    localStorage.setItem(CFG_KEY, JSON.stringify(this.cfg));
    this.mode = this.cfg.apiUrl ? 'live' : 'demo';
  },

  /* ---------- events ---------- */
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  emit(type) { this.listeners.forEach((fn) => { try { fn(type); } catch (e) { console.error(e); } }); },
  setNet(s) { if (this.net !== s) { this.net = s; this.emit('net'); } },

  /* ---------- lifecycle ---------- */
  async init() {
    this.loadConfig();
    if (this.mode === 'demo') {
      let d = null;
      try { d = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null'); } catch (e) { }
      if (!d || !d.trees) { d = generateDemoData(); this._saveDemo(d); }
      if (!d.expenses) { d.expenses = demoExpenses(); this._saveDemo(d); }
      this.data = d;
      this.setNet('idle');
      this.emit('data');
      return;
    }
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && c.url === this.cfg.apiUrl) { this.data = Object.assign({ expenses: [] }, c.data); this.version = c.version; this.lastSync = c.lastSync; }
    } catch (e) { }
    this.emit('data');
    await this.fetchAll();
    this.startPolling();
    window.addEventListener('online', () => { this.flushQueue(); this.poll(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.poll(); });
  },
  async reinit() {
    this.stopPolling();
    this.data = { trees: [], activities: [], photos: [], reminders: [], expenses: [] };
    this.version = null;
    await this.init();
  },
  startPolling() {
    this.stopPolling();
    const sec = Math.max(5, +this.cfg.pollSec || 15);
    this._timer = setInterval(() => this.poll(), sec * 1000);
  },
  stopPolling() { clearInterval(this._timer); this._timer = null; },

  /* ---------- network ---------- */
  async apiGet(params) {
    const u = new URL(this.cfg.apiUrl);
    Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
    u.searchParams.set('_', Date.now());
    const r = await fetch(u.toString(), { redirect: 'follow' });
    const j = await r.json();
    if (!j.ok) { const e = new Error(j.error); e.server = true; throw e; }
    return j;
  },
  async apiPost(action, payload = {}, url) {
    const r = await fetch(url || this.cfg.apiUrl, {
      method: 'POST', redirect: 'follow',
      body: JSON.stringify(Object.assign({ action, token: this.cfg.token }, payload))
    });
    const j = await r.json();
    if (!j.ok) { const e = new Error(j.error); e.server = true; throw e; }
    return j;
  },
  async fetchAll() {
    if (this.mode !== 'live') return;
    this.setNet('syncing');
    try {
      const j = await this.apiGet({ action: 'all' });
      this.data = {
        trees: j.trees || [], activities: j.activities || [], photos: j.photos || [], reminders: j.reminders || [], expenses: j.expenses || []
      };
      this._reapplyQueue();
      this.version = j.version;
      this.lastSync = new Date().toISOString();
      this._saveCache();
      this.setNet('online');
      this.emit('data');
      this.emit('remote');
    } catch (e) {
      console.warn(e);
      this.setNet(e.server ? 'error' : 'offline');
      if (e.server) toast('เชื่อมต่อ Google Sheet ไม่ได้: ' + e.message, 'err', 5000);
    }
  },
  async poll() {
    if (this.mode !== 'live' || document.hidden || this._polling) return;
    this._polling = true;
    try {
      if (this.queue().length) await this.flushQueue();
      const j = await this.apiGet({ action: 'version' });
      this.lastSync = new Date().toISOString();
      if (String(j.version) !== String(this.version)) await this.fetchAll();
      else { this.setNet('online'); this.emit('tick'); }
    } catch (e) {
      this.setNet(e.server ? 'error' : 'offline');
    } finally { this._polling = false; }
  },

  /* ---------- offline queue ---------- */
  queue() { try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch (e) { return []; } },
  _setQueue(q) {
    try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); }
    catch (e) { toast('พื้นที่ในเครื่องเต็ม ไม่สามารถเก็บข้อมูลรอส่งได้', 'err'); }
    this.emit('net');
  },
  enqueue(item) { const q = this.queue(); q.push(item); this._setQueue(q); },
  async flushQueue() {
    if (this._flushing || this.mode !== 'live') return;
    this._flushing = true;
    try {
      let q = this.queue();
      while (q.length) {
        const it = q[0];
        try {
          const res = await this.apiPost(it.action, it.payload);
          this._applyServer(it.action, it.payload, res);
        } catch (e) {
          if (!e.server) throw e;               // ยังออฟไลน์ หยุดก่อน
          toast('ส่งข้อมูลค้างไม่สำเร็จ: ' + e.message, 'err', 5000);
        }
        q = this.queue(); q.shift(); this._setQueue(q);
      }
      if (!this.queue().length) toast('ส่งข้อมูลที่ค้างขึ้น Google Sheet แล้ว', 'ok');
      this.setNet('online');
    } catch (e) {
      this.setNet('offline');
    } finally { this._flushing = false; }
  },
  _reapplyQueue() { this.queue().forEach((it) => this._applyLocal(it.action, it.payload, true)); },

  /* ---------- mutations ---------- */
  _applyLocal(action, p, fromQueue) {
    const up = (sheet, rec, image) => {
      const arr = this.data[SHEET_KEYS[sheet]];
      if (image) { rec = Object.assign({}, rec); if (this.mode === 'demo') rec.photoUrl = image; else rec.photoLocal = image; }
      const i = arr.findIndex((x) => String(x.id) === String(rec.id));
      if (i >= 0) arr[i] = Object.assign({}, arr[i], rec); else arr.push(Object.assign({}, rec));
    };
    if (action === 'upsert') up(p.sheet, p.record, p.image);
    else if (action === 'upsertMany') p.items.forEach((it) => up(it.sheet, it.record, it.image));
    else if (action === 'delete') {
      const k = SHEET_KEYS[p.sheet];
      this.data[k] = this.data[k].filter((x) => String(x.id) !== String(p.id));
    } else if (action === 'savePhoto') {
      const rec = Object.assign({}, p.record);
      if (p.image) {
        if (this.mode === 'demo') rec.url = p.image; else rec.localUrl = p.image;
      }
      up('Photos', rec);
    }
  },
  _applyServer(action, p, res) {
    if (res.record && action === 'savePhoto') {
      const arr = this.data.photos;
      const i = arr.findIndex((x) => x.id === res.record.id);
      const keepLocal = i >= 0 ? arr[i].localUrl : null;
      const rec = Object.assign({}, res.record);
      if (keepLocal) rec.localUrl = keepLocal; // แสดงรูปในเครื่องต่อจนกว่าจะรีเฟรช
      if (i >= 0) arr[i] = rec; else arr.push(rec);
    }
    // รูปแนบของกิจกรรม: รับ photoUrl จากเซิร์ฟเวอร์
    const items = action === 'upsert' ? [{ sheet: p.sheet, record: res.record }] : action === 'upsertMany' ? (p.items || []).map((it, k) => ({ sheet: it.sheet, record: (res.records || [])[k] })) : [];
    items.forEach(({ sheet, record }) => {
      if (!record || !record.photoUrl || !SHEET_KEYS[sheet]) return;
      const x = this.data[SHEET_KEYS[sheet]].find((r) => String(r.id) === String(record.id));
      if (x) { x.photoId = record.photoId; x.photoUrl = record.photoUrl; }
    });
    if (res.version) this.version = res.version;
    this._saveCache();
    this.emit('data');
  },
  async mutate(action, payload) {
    this._applyLocal(action, payload);
    if (this.mode === 'demo') { this._saveDemo(this.data); this.emit('data'); return { ok: true }; }
    this._saveCache();
    this.emit('data');
    try {
      this.setNet('syncing');
      const res = await this.apiPost(action, payload);
      this._applyServer(action, payload, res);
      this.setNet('online');
      return res;
    } catch (e0) {
      const e = e0;
      if (e.server) {
        this.setNet('error');
        toast(/ไม่มีชีต/.test(e.message) ? 'ต้องอัปเดตโค้ด Apps Script (Code.gs) เป็นเวอร์ชันใหม่ก่อน แล้ว Deploy เวอร์ชันใหม่' : e.message, 'err', 8000);
        await this.fetchAll();
        throw e;
      }
      this.enqueue({ action, payload });
      this.setNet('offline');
      toast('ไม่มีสัญญาณ: บันทึกไว้ในเครื่องแล้ว จะส่งขึ้นอัตโนมัติเมื่อออนไลน์', 'warn', 5000);
      return { queued: true };
    }
  },
  upsert(sheet, record, image) { return this.mutate('upsert', image ? { sheet, record, image } : { sheet, record }); },
  upsertMany(items) { return this.mutate('upsertMany', { items }); },
  remove(sheet, id) { return this.mutate('delete', { sheet, id }); },
  savePhoto(record, image) { return this.mutate('savePhoto', { record, image }); },

  async analyzeRemote(image, context) {
    if (this.mode !== 'live') throw new Error('NO_REMOTE');
    // AI ช้าเกิน 75 วินาที (ลองหลายคีย์แล้ว) → ใช้การวิเคราะห์ในเครื่องแทน ไม่ให้ค้าง
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('TIMEOUT')), 75000));
    const res = await Promise.race([this.apiPost('analyze', { image, context }), timeout]);
    return Object.assign({}, res.result, { _model: res.model, _keyNo: res.keyNo, _keyCount: res.keyCount });
  },
  /* ภาพใบระยะใกล้ → AI เลือกอาการจากรายการ */
  async analyzeLeafRemote(image, symptoms) {
    if (this.mode !== 'live') throw new Error('NO_REMOTE');
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('TIMEOUT')), 60000));
    const res = await Promise.race([this.apiPost('analyzeLeaf', { image, symptoms }), timeout]);
    return Object.assign({}, res.result, { _model: res.model, _keyNo: res.keyNo });
  },
  aiStatus() { return this.apiGet({ action: 'aiStatus' }); },

  _saveCache() {
    const strip = Object.assign({}, this.data, { photos: this.data.photos.map((p) => { const { localUrl, ...r } = p; return r; }) });
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ url: this.cfg.apiUrl, data: strip, version: this.version, lastSync: this.lastSync })); } catch (e) { }
  },
  _saveDemo(d) {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(d)); }
    catch (e) { toast('พื้นที่ในเครื่องเต็ม (โหมดตัวอย่างเก็บรูปได้จำกัด) กรุณาเชื่อมต่อ Google Sheet', 'err', 6000); }
  },
  resetDemo() { localStorage.removeItem(DEMO_KEY); }
};

/* ===== Calculations / derived data ===== */
const Calc = {
  trees() { return [...DS.data.trees].sort((a, b) => String(a.id).localeCompare(String(b.id), 'th', { numeric: true })); },
  tree(id) { return DS.data.trees.find((t) => String(t.id) === String(id)); },
  photosOf(id) {
    return DS.data.photos.filter((p) => String(p.treeId) === String(id))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.createdAt).localeCompare(String(b.createdAt)));
  },
  latest(id) { const ps = this.photosOf(id); return ps[ps.length - 1] || null; },
  latestPhotoWithImage(id) { return this.photosOf(id).filter((p) => photoSrc(p)).pop() || null; },
  latestAsOf(id, date) {
    const ps = this.photosOf(id).filter((p) => String(p.date) <= date);
    return ps[ps.length - 1] || null;
  },
  statusOfTree(id, date) {
    const p = date ? this.latestAsOf(id, date) : this.latest(id);
    return statusOf(p && p.healthScore);
  },
  statusCounts(date) {
    const c = { good: 0, warn: 0, bad: 0, none: 0 };
    this.trees().forEach((t) => c[this.statusOfTree(t.id, date)]++);
    return c;
  },
  avgAsOf(field, date, ids) {
    const vals = (ids || this.trees().map((t) => t.id))
      .map((id) => this.latestAsOf(id, date)).filter(Boolean)
      .map((p) => num(p[field])).filter((v) => v !== null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  },
  actTreeIds(a) {
    if (a.scope === 'all') return this.trees().map((t) => t.id);
    return String(a.treeIds || '').split(',').map((s) => s.trim()).filter(Boolean);
  },
  activities() { return [...DS.data.activities].sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt))); },
  activitiesOf(id) { return this.activities().filter((a) => a.scope === 'all' || this.actTreeIds(a).includes(id)); },
  costOfTree(id, from = '0000', to = '9999') {
    const t = this.tree(id);
    let care = 0;
    DS.data.activities.forEach((a) => {
      if (String(a.date) < from || String(a.date) > to) return;
      const ids = this.actTreeIds(a);
      if (ids.includes(id) && ids.length) care += (num(a.cost) || 0) / ids.length;
    });
    const nT = this.trees().length || 1;
    let general = 0;
    (DS.data.expenses || []).forEach((x) => { if (String(x.date) >= from && String(x.date) <= to) general += (num(x.cost) || 0) / nT; });
    const seedling = t && (!t.plantDate || (String(t.plantDate) >= from && String(t.plantDate) <= to) || from === '0000') ? (num(t.price) || 0) : 0;
    return { seedling, care: care + general, careOnly: care, general, total: seedling + care + general };
  },
  reminders() {
    return DS.data.reminders.filter((r) => r.active !== false && String(r.active).toUpperCase() !== 'FALSE').map((r) => {
      const next = r.lastDone ? addDays(r.lastDone, +r.intervalDays || 30) : todayStr();
      const daysLeft = daysBetween(todayStr(), next);
      const n = r.scope === 'all' ? this.trees().length : String(r.treeIds || '').split(',').filter(Boolean).length;
      return Object.assign({}, r, { next, daysLeft, nTrees: n, totalNeed: (num(r.amountPerTree) || 0) * n });
    }).sort((a, b) => a.daysLeft - b.daysLeft);
  },
  dueReminders(withinDays = 3) { return this.reminders().filter((r) => r.daysLeft <= withinDays); },
  issuesOf(p) { return parseJSON(p && p.issues, []) || []; },
  expenses() { return [...(DS.data.expenses || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt))); },
  /* ค่าใช้จ่ายรวมในช่วง: รายจ่ายเพิ่มเติม + ค่าใช้จ่ายจากบันทึกการดูแล */
  spend(from, to) {
    const inR = (d) => String(d) >= from && String(d) <= to;
    const exp = (DS.data.expenses || []).filter((x) => inR(x.date)).reduce((s, x) => s + (num(x.cost) || 0), 0);
    const care = DS.data.activities.filter((a) => inR(a.date)).reduce((s, a) => s + (num(a.cost) || 0), 0);
    return { exp, care, total: exp + care };
  }
};
