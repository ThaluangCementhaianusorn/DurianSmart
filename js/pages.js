/* ===== DurianSmart – pages ===== */
const Charts = {
  list: [],
  make(canvas, cfg) { if (!canvas || !window.Chart) return null; const c = new Chart(canvas, cfg); this.list.push(c); return c; },
  clear() { this.list.forEach((c) => { try { c.destroy(); } catch (e) { } }); this.list = []; }
};
if (window.Chart) {
  Chart.defaults.font.family = 'Sarabun, sans-serif';
  Chart.defaults.font.size = 15;
  Chart.defaults.color = '#3d5246';
  Chart.defaults.plugins.legend.labels.boxWidth = 16;
  Chart.defaults.maintainAspectRatio = false;
}

/* ---------- shared bits ---------- */
function badge(st) {
  const s = STATUS[st] || STATUS.none;
  return `<span class="badge" style="background:${s.bg};color:${s.color}"><span class="dot" style="background:${s.color}"></span>${s.label}</span>`;
}
function thumbHTML(p, alt = '') {
  const src = photoSrc(p, 600);
  return src ? `<img class="ph-img" loading="lazy" src="${esc(src)}" alt="${esc(alt)}" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'ph',innerHTML:'ไม่สามารถโหลดรูป'}))">`
    : `<div class="ph"><div>${icon('tree-deciduous')}<div>ยังไม่มีรูป</div></div></div>`;
}
function last12Months(endDate = todayStr()) {
  const d = parseDate(endDate), out = [];
  for (let i = 11; i >= 0; i--) {
    const y = d.getFullYear(), m = d.getMonth() - i;
    const dt = new Date(y, m, 1);
    out.push({ y: dt.getFullYear(), m: dt.getMonth(), end: monthEnd(dt.getFullYear(), dt.getMonth()), label: TH_MONTHS[dt.getMonth()] });
  }
  out[out.length - 1].end = endDate < out[out.length - 1].end ? endDate : out[out.length - 1].end;
  return out;
}
function emptyHTML(ic, title, sub = '') { return `<div class="empty">${icon(ic)}<b>${esc(title)}</b>${esc(sub)}</div>`; }
function actPhotoSrc(a, size = 800) {
  if (!a) return '';
  if (a.photoLocal) return a.photoLocal;
  if (a.photoId) return `https://lh3.googleusercontent.com/d/${a.photoId}=w${size}`;
  return a.photoUrl || '';
}
// แตะรูปย่อในรายการ → เปิดรูปใหญ่
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-view-photo]');
  if (!b) return;
  e.preventDefault();
  openModal(`<img src="${esc(b.dataset.viewPhoto)}" alt="รูปแนบ" style="width:100%;border-radius:14px;display:block;margin-top:34px">`, { wide: true });
});
function actRow(a, showDelete = false) {
  const t = ACT_TYPES[a.type] || ACT_TYPES.other;
  const who = a.scope === 'all' ? 'ทั้งแปลง' : String(a.treeIds || '').split(',').join(', ');
  const amt = num(a.amountPerTree) ? `${fmtNum(a.amountPerTree, 2)} ${esc(a.unit)}/ต้น` : '';
  return `<div class="row-item">
    <div class="ic" style="background:${t.color}1a;color:${t.color}">${icon(t.icon)}</div>
    <div class="body"><b>${esc(a.product || t.label)}</b>
      <small>${fmtDate(a.date)} · ${esc(who)} ${amt ? '· ' + amt : ''}</small>
      ${a.note ? `<small>📝 ${esc(a.note)}</small>` : ''}</div>
    ${actPhotoSrc(a) ? `<button type="button" class="act-thumb" data-view-photo="${esc(actPhotoSrc(a, 1600))}" aria-label="ดูรูป"><img src="${esc(actPhotoSrc(a, 200))}" alt="" loading="lazy"></button>` : ''}
    <div class="end">${num(a.cost) ? `<b>${fmtNum(a.cost)}</b><small class="muted">บาท</small>` : ''}
      ${showDelete ? `<a class="btn btn-sm btn-soft" href="#/log?edit=${encodeURIComponent(a.id)}" aria-label="แก้ไข">${icon("pencil")}</a> <button class="btn btn-sm btn-ghost" data-del-act="${esc(a.id)}" aria-label="ลบ">${icon('trash-2')}</button>` : ''}</div>
  </div>`;
}
function bindDeleteActivity(root, after) {
  $$('[data-del-act]', root).forEach((b) => b.onclick = async (e) => {
    e.preventDefault();
    if (await confirmBox('ลบรายการกิจกรรมนี้?', 'ลบ')) { await DS.remove('Activities', b.dataset.delAct).catch(() => { }); toast('ลบแล้ว'); after && after(); }
  });
}
/* ===== แผนผังสวน =====
 * จัดต้นเป็นแถวตาม "แถว" ในทะเบียน · ในแถวเรียงตาม "ลำดับ" แล้วตามรหัสต้น
 * ถ้าเลขลำดับในแถวต่อเนื่องดี จะคงช่องว่าง (ต้นตาย/ยังไม่ปลูก) ไว้ · ถ้าเลขกระจัดกระจาย/ซ้ำ จะเรียงชิดกันให้อัตโนมัติ */
const idNum = (id) => parseInt(String(id).replace(/\D/g, '')) || 0;
const byId = (a, b) => idNum(a.id) - idNum(b.id) || String(a.id).localeCompare(String(b.id));
const Garden = {
  rows(trees) {
    const groups = {};
    trees.filter((t) => num(t.row) > 0).forEach((t) => (groups[+t.row] = groups[+t.row] || []).push(t));
    return Object.keys(groups).map(Number).sort((a, b) => a - b).map((r) => {
      const ts = groups[r].sort((a, b) => (num(a.col) ?? 1e9) - (num(b.col) ?? 1e9) || byId(a, b));
      const cols = ts.map((t) => num(t.col)).filter((c) => c !== null);
      const uniq = new Set(cols).size === cols.length && cols.length === ts.length;
      const min = Math.min(...cols), span = Math.max(...cols) - min + 1;
      let slots;
      if (uniq && span <= ts.length + 3) { slots = Array(span).fill(null); ts.forEach((t) => slots[+t.col - min] = t); }
      else slots = ts; // เลขลำดับไม่ต่อเนื่อง/ซ้ำ → เรียงชิดกัน
      return { row: r, slots, messy: !uniq || span > ts.length + 3 || min !== 1 };
    });
  },
  /* จำนวนต้นต่อแถวที่พบบ่อยที่สุด (ใช้เป็นค่าเริ่มต้นตอนเพิ่มต้น/จัดผังใหม่) */
  perRow() {
    const saved = num(localStorage.getItem('ds_per_row'));
    if (saved) return saved;
    const c = {}; this.rows(Calc.trees()).forEach((r) => { const n = r.slots.filter(Boolean).length; c[n] = (c[n] || 0) + 1; });
    const best = Object.entries(c).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
    return best ? +best[0] : 7;
  },
  /* ตำแหน่งถัดไปสำหรับต้นใหม่ */
  nextSpot() {
    const rows = this.rows(Calc.trees()), per = this.perRow();
    const last = rows[rows.length - 1];
    if (!last) return { row: 1, col: 1 };
    const n = last.slots.length;
    return n < per ? { row: last.row, col: n + 1 } : { row: last.row + 1, col: 1 };
  }
};

function mapHTML(trees, opts = {}) {
  const rows = Garden.rows(trees);
  const unplaced = trees.filter((t) => !(num(t.row) > 0)).sort(byId);
  const c = { good: 0, warn: 0, bad: 0, none: 0 };
  const token = (t) => {
    if (!t) return `<div class="gm-tree empty" title="ว่าง"><span class="gm-crown"></span></div>`;
    const st = Calc.statusOfTree(t.id), p = Calc.latest(t.id); c[st]++;
    const sc = p && num(p.healthScore) !== null ? fmtNum(p.healthScore) : '–';
    return `<a class="gm-tree ${st}" href="#/tree/${encodeURIComponent(t.id)}" style="--s:${STATUS[st].color}" title="${esc(t.id)} · ${esc(t.name || '')} · ${STATUS[st].label}${p ? ' · ' + sc + ' คะแนน' : ''}">
      <span class="gm-crown"><b>${esc(String(t.id).replace(/^T-?/i, ''))}</b></span><small>${sc}</small></a>`;
  };
  let h = `<div class="gm">`;
  if (!rows.length && !unplaced.length) return `<p class="muted">ยังไม่มีต้นในทะเบียน</p>`;
  h += `<div class="map-wrap"><div class="gm-field">${rows.map((r) => `<div class="gm-row">
      <span class="gm-label">แถว<b>${r.row}</b></span>
      <div class="gm-trees">${r.slots.map(token).join('')}</div>
      <span class="gm-count">${r.slots.filter(Boolean).length} ต้น</span></div>`).join('')}
    ${unplaced.length ? `<div class="gm-row unplaced"><span class="gm-label">ยังไม่<b>วาง</b></span><div class="gm-trees">${unplaced.map(token).join('')}</div><span class="gm-count">${unplaced.length} ต้น</span></div>` : ''}
  </div></div>`;
  h += `<div class="legend">${['good', 'warn', 'bad', 'none'].map((k) => `<span><i class="sw" style="background:${STATUS[k].color}"></i>${STATUS[k].label} <b>${c[k]}</b></span>`).join('')}</div>`;
  if (opts.tools !== false) h += `<div class="flex between wrap mt"><small class="muted">ตัวเลขใต้ต้น = คะแนนสุขภาพล่าสุด</small><button type="button" class="btn btn-sm btn-soft" onclick="arrangeGarden()">${icon('layout-grid')} จัดเรียงผังใหม่</button></div>`;
  return h + `</div>`;
}

/* จัดเรียงตำแหน่งต้นใหม่ (บันทึกแถว/ลำดับ ลงทะเบียน) */
function arrangeGarden() {
  const trees = Calc.trees().sort(byId);
  const rows0 = Garden.rows(trees);
  let mode = 'keep', per = Garden.perRow();
  const plan = () => {
    const out = {};
    if (mode === 'keep') {
      rows0.forEach((r, i) => r.slots.filter(Boolean).forEach((t, j) => out[t.id] = { row: i + 1, col: j + 1 }));
      let r = rows0.length, j = per;
      trees.filter((t) => !out[t.id]).forEach((t) => { if (j >= per) { r++; j = 0; } out[t.id] = { row: r, col: ++j }; });
    } else trees.forEach((t, i) => out[t.id] = { row: Math.floor(i / per) + 1, col: (i % per) + 1 });
    return out;
  };
  const m = openModal(`<h2>${icon('layout-grid')} จัดเรียงผังสวนใหม่</h2>
    <div class="seg mb" id="ar-mode"><button type="button" data-m="keep">คงแถวเดิม<br><small>เรียงเลขในแถวใหม่</small></button><button type="button" data-m="seq">เรียงตามรหัสต้น<br><small>กำหนดจำนวนต่อแถว</small></button></div>
    <div class="field" id="ar-per-f"><label>จำนวนต้นต่อแถว</label><div class="stepper"><button type="button" data-ps="-1">−</button><input id="ar-per" type="number" min="1" max="40" value="${per}"><button type="button" data-ps="1">+</button></div></div>
    <b>ตัวอย่างผังใหม่</b><div id="ar-prev" class="mt"></div>
    <div class="alert mt">${icon('info')}<div>ระบบจะบันทึก "แถว" และ "ลำดับในแถว" ของทุกต้นลงทะเบียน (ข้อมูลอื่นไม่เปลี่ยน) แก้ทีละต้นภายหลังได้ที่หน้าต้นไม้ › แก้ไข</div></div>
    <div class="btn-row mt"><button type="button" class="btn btn-ghost btn-lg" data-close>ยกเลิก</button><button type="button" class="btn btn-primary btn-lg" id="ar-save">${icon('save')} บันทึกผังนี้</button></div>`, { wide: true });
  const render = () => {
    $$('#ar-mode button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
    $('#ar-per-f', m.el).hidden = mode === 'keep';
    const p = plan();
    const preview = trees.map((t) => Object.assign({}, t, p[t.id]));
    $('#ar-prev', m.el).innerHTML = mapHTML(preview, { tools: false });
    $$('#ar-prev a', m.el).forEach((a) => a.removeAttribute('href'));
    refreshIcons();
  };
  $$('#ar-mode button', m.el).forEach((b) => b.onclick = () => { mode = b.dataset.m; render(); });
  const inp = $('#ar-per', m.el);
  inp.oninput = () => { per = clamp(num(inp.value) || 1, 1, 40); render(); };
  $$('[data-ps]', m.el).forEach((b) => b.onclick = () => { inp.value = clamp((num(inp.value) || per) + +b.dataset.ps, 1, 40); inp.oninput(); });
  $('[data-close]', m.el).onclick = () => m.close();
  $('#ar-save', m.el).onclick = async () => {
    const p = plan();
    const items = trees.filter((t) => +t.row !== p[t.id].row || +t.col !== p[t.id].col).map((t) => ({ sheet: 'Trees', record: Object.assign({}, t, p[t.id]) }));
    m.close();
    if (!items.length) return toast('ผังเรียบร้อยอยู่แล้ว');
    if (mode === 'seq') localStorage.setItem('ds_per_row', per);
    await DS.upsertMany(items).catch(() => { });
    toast(`จัดผังใหม่แล้ว (${items.length} ต้น)`);
    App.render();
  };
  render();
}

/* ====================== DASHBOARD ====================== */
function pageDashboard(view) {
  const trees = Calc.trees();
  const c = Calc.statusCounts();
  const avg = Calc.avgAsOf('healthScore', todayStr());
  const due = Calc.dueReminders(3);
  const watch = trees.map((t) => ({ t, p: Calc.latest(t.id), st: Calc.statusOfTree(t.id) }))
    .filter((x) => x.st === 'bad' || x.st === 'warn').sort((a, b) => (a.p.healthScore || 0) - (b.p.healthScore || 0));
  const acts = Calc.activities().slice(0, 5);
  const hr = new Date().getHours();
  const greet = hr < 12 ? 'สวัสดีตอนเช้า' : hr < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น';
  let sel = localStorage.getItem('ds_dash_tree');
  if (!Calc.tree(sel)) sel = (watch[0] && watch[0].t.id) || (trees[0] && trees[0].id);

  view.innerHTML = `
  <div class="hero fade-in">
    <div class="flex between wrap">
      <div><p>${greet} · ${fmtDate(todayStr(), true)}</p>
        <h1>${esc(DS.cfg.gardenName)}</h1>
        <p>${esc(DS.cfg.gardenAddress || '')} · ทุเรียน ${trees.length} ต้น</p></div>
      <div style="text-align:right"><div class="score-big">${avg === null ? '-' : fmtNum(avg)}</div><p>คะแนนสุขภาพเฉลี่ย</p></div>
    </div>
    <div class="hero-row">
      <a class="btn btn-gold btn-lg" href="#/camera">${icon('camera')} ถ่ายรูปตรวจต้น</a>
      <a class="btn btn-ghost btn-lg" href="#/log">${icon('notebook-pen')} บันทึกการดูแล</a>
    </div>
  </div>
  ${App.installCardHTML()}

  <div class="grid g4 mt">
    <a class="stat total" href="#/trees"><div class="stat-ic">${icon('trees')}</div><div class="v">${trees.length}</div><div class="l">ต้นทั้งหมด</div></a>
    <a class="stat good" href="#/trees?status=good"><div class="stat-ic">${icon('heart-pulse')}</div><div class="v">${c.good}</div><div class="l">สมบูรณ์ดี</div></a>
    <a class="stat warn" href="#/trees?status=warn"><div class="stat-ic">${icon('eye')}</div><div class="v">${c.warn}</div><div class="l">เฝ้าระวัง</div></a>
    <a class="stat bad" href="#/trees?status=bad"><div class="stat-ic">${icon('siren')}</div><div class="v">${c.bad}</div><div class="l">ดูแลด่วน</div></a>
  </div>

  ${due.length ? `<div class="section-title"><h2>${icon('bell-ring')} งานที่ต้องทำ</h2><a href="#/reminders" class="btn btn-sm btn-soft">ดูทั้งหมด</a></div>
  <div class="list">${due.map((r) => `<a class="alert ${r.daysLeft < 0 ? 'red' : ''}" href="#/reminders" style="text-decoration:none;color:inherit">
    ${icon(ACT_TYPES[r.type]?.icon || 'bell')}
    <div class="grow"><b style="font-size:1.1rem">${esc(r.title)}</b><div>${relDays(r.daysLeft)} · ใช้รวม <b>${fmtNum(r.totalNeed, 2)} ${esc(r.unit)}</b> (${r.nTrees} ต้น)</div></div></a>`).join('')}</div>` : ''}

  <div class="grid g2 mt2">
    <div class="card"><div class="card-title">${icon('cloud-sun')} อากาศวันนี้ & การให้น้ำ</div><div id="wx-box"><div class="loader"></div></div></div>
    <div class="card dash-map"><div class="card-title">${icon('map')} แผนผังสวน (แตะที่ต้น)</div>${mapHTML(trees)}</div>
  </div>

  <div class="grid g2 mt2">
    <div class="card"><div class="card-title">${icon('search')} ดูข้อมูลรายต้น</div>
      <select class="input input-xl" id="dash-tree">${trees.map((t) => `<option value="${esc(t.id)}" ${t.id === sel ? 'selected' : ''}>${esc(t.id)} · ${esc(t.name)} · ${STATUS[Calc.statusOfTree(t.id)].label}</option>`).join('')}</select>
      <div id="dash-tree-body" class="mt"></div></div>
    <div class="card"><div class="card-title">${icon('chart-line')} การเติบโตเฉลี่ย 12 เดือน</div><div class="chart-box"><canvas id="ch-growth"></canvas></div></div>
  </div>

  <div class="section-title"><h2>${icon('wallet')} สรุปค่าใช้จ่าย</h2><div class="btn-row"><a href="#/expenses" class="btn btn-sm btn-gold">${icon('plus')} เพิ่มรายจ่าย</a><a href="#/reports?kind=year" class="btn btn-sm btn-soft">รายงานเต็ม</a></div></div>
  <div class="card">${expenseHTML()}</div>

  ${watch.length ? `<div class="section-title"><h2>${icon('triangle-alert')} ต้นที่ต้องเฝ้าระวัง</h2></div>
  <div class="list">${watch.slice(0, 6).map(({ t, p, st }) => {
    const iss = Calc.issuesOf(p);
    return `<a class="row-item" href="#/tree/${esc(t.id)}">
      <div class="ic" style="background:${STATUS[st].bg};color:${STATUS[st].color}"><b style="font-family:var(--font-head)">${esc(String(t.id).replace('T-', ''))}</b></div>
      <div class="body"><b>${esc(t.id)} · ${esc(t.name)}</b><small>${iss.length ? esc(iss.map((i) => i.name).join(', ')) : esc(p.summary || '')}</small></div>
      <div class="end"><div class="big-num" style="color:${STATUS[st].color}">${fmtNum(p.healthScore)}</div></div></a>`;
  }).join('')}</div>` : ''}

  <div class="section-title"><h2>${icon('history')} กิจกรรมล่าสุด</h2><a class="btn btn-sm btn-soft" href="#/log?tab=hist">ดู / แก้ไข</a></div>
  <div class="list">${acts.length ? acts.map((a) => actRow(a)).join('') : emptyHTML('notebook-pen', 'ยังไม่มีบันทึกกิจกรรม')}</div>`;

  const showTree = (id) => { localStorage.setItem('ds_dash_tree', id); $('#dash-tree-body').innerHTML = dashTreeHTML(id); refreshIcons(); };
  $('#dash-tree').onchange = (e) => showTree(e.target.value);
  if (sel) showTree(sel);
  Weather.mount($('#wx-box'));

  const months = last12Months();
  Charts.make($('#ch-growth'), {
    type: 'line',
    data: {
      labels: months.map((m) => m.label),
      datasets: [
        { label: 'ความสูงเฉลี่ย (ซม.)', data: months.map((m) => Calc.avgAsOf('height', m.end)), borderColor: '#16a34a', backgroundColor: 'rgba(22,163,74,.12)', fill: true, tension: .35, borderWidth: 3, pointRadius: 4, yAxisID: 'y' },
        { label: 'คะแนนสุขภาพ', data: months.map((m) => Calc.avgAsOf('healthScore', m.end)), borderColor: '#f5b700', backgroundColor: '#f5b700', tension: .35, borderWidth: 3, pointRadius: 4, yAxisID: 'y1' }
      ]
    },
    options: { interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' } },
      scales: { y: { title: { display: true, text: 'ซม.' } }, y1: { position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false } } } }
  });
  expenseCharts();
}

function dashTreeHTML(id) {
  const t = Calc.tree(id); if (!t) return '';
  const p = Calc.latest(id), pi = Calc.latestPhotoWithImage(id) || p, st = statusOf(p && p.healthScore);
  const acts = Calc.activitiesOf(id).slice(0, 3);
  const cost = Calc.costOfTree(id);
  return `<div class="dash-tree">
    <a class="dash-tree-photo" href="#/tree/${esc(id)}">${thumbHTML(pi, id)}${badge(st)}</a>
    <div class="flex between mt"><div><div class="tid" style="font-size:1.7rem">${esc(id)}</div><div class="muted">${esc(t.variety)} · อายุ ${treeAge(t.plantDate)}</div></div>
      <div style="text-align:right"><div class="big-num" style="color:${STATUS[st].color}">${p ? fmtNum(p.healthScore) : '-'}</div><small class="muted">คะแนน</small></div></div>
    <div class="grid mt" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">
      <div class="metric"><div class="l">สูง</div><div class="v">${p ? fmtNum(p.height) : '-'}<small> ซม.</small></div></div>
      <div class="metric"><div class="l">ทรงพุ่ม</div><div class="v">${p ? fmtNum(p.canopy) : '-'}<small> ซม.</small></div></div>
      <div class="metric"><div class="l">ต้นทุน</div><div class="v">${fmtNum(cost.total)}<small> ฿</small></div></div>
    </div>
    <p class="muted mt">ตรวจล่าสุด: ${p ? fmtDate(p.date, true) : 'ยังไม่เคยตรวจ'}</p>
    ${acts.length ? `<div class="mt"><b>ดูแลล่าสุด</b>${acts.map((a) => `<div class="mini-act">${icon(ACT_TYPES[a.type]?.icon || 'circle')} ${fmtDate(a.date)} · ${esc(a.product)}</div>`).join('')}</div>` : ''}
    <div class="btn-row mt"><a class="btn btn-primary" href="#/tree/${esc(id)}">${icon('eye')} ดูทั้งหมด</a>
      <a class="btn btn-gold" href="#/camera/${esc(id)}">${icon('camera')} ถ่ายรูป</a>
      <a class="btn btn-ghost" href="#/log?tree=${esc(id)}">${icon('notebook-pen')} บันทึก</a></div>
  </div>`;
}

function expenseData() {
  const now = parseDate(todayStr()), y = now.getFullYear(), m = now.getMonth();
  // รวม ค่าใช้จ่ายจากบันทึกการดูแล + รายจ่ายเพิ่มเติม (ค่าไฟ ค่าน้ำ ค่าแรง ฯลฯ)
  const month = Calc.spend(monthStart(y, m), monthEnd(y, m)).total;
  const pm = new Date(y, m - 1, 1);
  const prevMonth = Calc.spend(monthStart(pm.getFullYear(), pm.getMonth()), monthEnd(pm.getFullYear(), pm.getMonth())).total;
  const year = Calc.spend(`${y}-01-01`, `${y}-12-31`).total;
  const seedlings = Calc.trees().reduce((s, t) => s + (num(t.price) || 0), 0);
  const all = Calc.spend('0000', '9999');
  const allCare = all.total;
  const n = Calc.trees().length || 1;
  const byType = {};
  DS.data.activities.filter((a) => a.date >= `${y}-01-01` && a.date <= `${y}-12-31`).forEach((a) => { byType[a.type] = (byType[a.type] || 0) + (num(a.cost) || 0); });
  (DS.data.expenses || []).filter((x) => x.date >= `${y}-01-01` && x.date <= `${y}-12-31`).forEach((x) => { const k = 'x:' + (EXP_CATS[x.category] ? x.category : 'other'); byType[k] = (byType[k] || 0) + (num(x.cost) || 0); });
  const last6 = [];
  for (let i = 5; i >= 0; i--) { const d = new Date(y, m - i, 1); last6.push({ label: TH_MONTHS[d.getMonth()], v: Calc.spend(monthStart(d.getFullYear(), d.getMonth()), monthEnd(d.getFullYear(), d.getMonth())).total }); }
  return { month, prevMonth, year, seedlings, allCare, allExp: all.exp, total: seedlings + allCare, perTree: (seedlings + allCare) / n, byType, last6, y };
}
function expenseHTML() {
  const e = expenseData();
  const diff = e.month - e.prevMonth;
  return `<div class="grid g4">
    <div class="metric"><div class="l">${icon('calendar-days')} เดือนนี้</div><div class="v">${fmtNum(e.month)}<small> บาท</small></div>
      ${e.prevMonth || e.month ? `<div class="d ${diff > 0 ? 'down' : 'up'}">${diff > 0 ? '▲' : '▼'} ${fmtNum(Math.abs(diff))} จากเดือนก่อน</div>` : ''}</div>
    <div class="metric"><div class="l">${icon('calendar-range')} ปีนี้</div><div class="v">${fmtNum(e.year)}<small> บาท</small></div></div>
    <div class="metric"><div class="l">${icon('coins')} ลงทุนทั้งหมด</div><div class="v">${fmtNum(e.total)}<small> บาท</small></div><div class="d muted">ต้นพันธุ์ ${fmtNum(e.seedlings)} + ดูแล/รายจ่าย ${fmtNum(e.allCare)}</div></div>
    <div class="metric"><div class="l">${icon('tree-deciduous')} เฉลี่ยต่อต้น</div><div class="v">${fmtNum(e.perTree)}<small> บาท</small></div></div>
  </div>
  <div class="grid g2 mt">
    <div><b>ค่าใช้จ่าย 6 เดือนล่าสุด</b><div class="chart-box sm"><canvas id="ch-exp-m"></canvas></div></div>
    <div><b>แยกตามประเภท (ปี ${e.y + 543})</b><div class="chart-box sm"><canvas id="ch-exp-t"></canvas></div></div>
  </div>`;
}
function expenseCharts() {
  const e = expenseData();
  Charts.make($('#ch-exp-m'), {
    type: 'bar',
    data: { labels: e.last6.map((x) => x.label), datasets: [{ label: 'บาท', data: e.last6.map((x) => x.v), backgroundColor: e.last6.map((_, i) => i === 5 ? '#f5b700' : 'rgba(22,163,74,.55)'), borderRadius: 10 }] },
    options: { plugins: { legend: { display: false } } }
  });
  const keys = Object.keys(e.byType).filter((k) => e.byType[k] > 0);
  if (!keys.length) { const b = $('#ch-exp-t'); if (b) b.parentElement.innerHTML = '<p class="muted mt">ยังไม่มีค่าใช้จ่ายในปีนี้</p>'; return; }
  Charts.make($('#ch-exp-t'), {
    type: 'doughnut',
    data: { labels: keys.map((k) => `${k.startsWith('x:') ? expCat(k.slice(2)).label : ACT_TYPES[k]?.short || k} ${fmtNum(e.byType[k])} ฿`), datasets: [{ data: keys.map((k) => e.byType[k]), backgroundColor: keys.map((k) => k.startsWith('x:') ? expCat(k.slice(2)).color : ACT_TYPES[k]?.color || '#64748b'), borderColor: '#fff', borderWidth: 3 }] },
    options: { cutout: '55%', plugins: { legend: { position: 'right' } } }
  });
}

/* ====================== TREES LIST ====================== */
function pageTrees(view, params, query) {
  let filter = query.status || 'all', q = '';
  const render = () => {
    const trees = Calc.trees().filter((t) => (filter === 'all' || Calc.statusOfTree(t.id) === filter) &&
      (!q || (t.id + ' ' + t.name + ' ' + t.variety).toLowerCase().includes(q.toLowerCase())));
    $('#tree-list').innerHTML = trees.length ? trees.map((t) => {
      const p = Calc.latest(t.id), pi = Calc.latestPhotoWithImage(t.id) || p, st = Calc.statusOfTree(t.id);
      return `<a class="tree-card fade-in" href="#/tree/${esc(t.id)}">
        <div class="thumb">${thumbHTML(pi, t.id)}${badge(st)}</div>
        <div class="info"><div class="flex between"><span class="tid">${esc(t.id)}</span>
          <span class="score" style="color:${STATUS[st].color}">${p ? fmtNum(p.healthScore) + ' คะแนน' : ''}</span></div>
          <div><b>${esc(t.name)}</b></div>
          <div class="meta">${esc(t.variety || '-')} · สูง ${p ? fmtNum(p.height) : '-'} ซม.</div></div></a>`;
    }).join('') : emptyHTML('search-x', 'ไม่พบต้นที่ค้นหา');
    refreshIcons();
  };
  const c = Calc.statusCounts();
  view.innerHTML = `
  <div class="page-head"><div><h1>ทะเบียนต้นทุเรียน</h1><p>ทั้งหมด ${Calc.trees().length} ต้น · แตะเพื่อดูประวัติรายต้น</p></div>
    <div class="btn-row"><a class="btn btn-ghost" href="#/qr">${icon('qr-code')} พิมพ์ QR</a>
    <button class="btn btn-primary" id="add-tree">${icon('plus')} เพิ่มต้น</button></div></div>
  <input class="input mb" id="tree-q" placeholder="🔍 ค้นหารหัส ชื่อ หรือสายพันธุ์..." />
  <div class="chips mb" id="tree-filter">
    ${[['all', 'ทั้งหมด', Calc.trees().length], ['good', STATUS.good.label, c.good], ['warn', STATUS.warn.label, c.warn], ['bad', STATUS.bad.label, c.bad], ['none', STATUS.none.label, c.none]]
      .map(([k, l, n]) => `<span class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${k !== 'all' ? `<i class="sw" style="width:14px;height:14px;border-radius:50%;background:${STATUS[k].color}"></i>` : ''}${l} (${n})</span>`).join('')}
  </div>
  <div class="tree-grid" id="tree-list"></div>`;
  $('#tree-q').oninput = (e) => { q = e.target.value; render(); };
  $$('#tree-filter .chip').forEach((ch) => ch.onclick = () => { filter = ch.dataset.f; $$('#tree-filter .chip').forEach((x) => x.classList.toggle('on', x === ch)); render(); });
  $('#add-tree').onclick = () => treeForm();
  render();
}

function treeForm(tree) {
  const isNew = !tree;
  const trees = Calc.trees();
  const nextNo = trees.reduce((m, t) => Math.max(m, parseInt(String(t.id).replace(/\D/g, '')) || 0), 0) + 1;
  const t = tree || { id: 'T-' + String(nextNo).padStart(2, '0'), name: 'ต้นที่ ' + nextNo, variety: 'หมอนทอง', plantDate: todayStr(), price: '', row: Garden.nextSpot().row, col: Garden.nextSpot().col, note: '' };
  const m = openModal(`<h2>${isNew ? 'เพิ่มต้นทุเรียนใหม่' : 'แก้ไขข้อมูล ' + esc(t.id)}</h2>
  <form id="tree-form">
    <div class="grid g2">
      <div class="field"><label>รหัสต้น</label><input class="input" name="id" value="${esc(t.id)}" ${isNew ? '' : 'readonly'} required></div>
      <div class="field"><label>ชื่อเรียก</label><input class="input" name="name" value="${esc(t.name)}"></div>
      <div class="field"><label>สายพันธุ์</label><input class="input" name="variety" list="var-list" value="${esc(t.variety)}">
        <datalist id="var-list"><option>หมอนทอง</option><option>ก้านยาว</option><option>ชะนี</option><option>พวงมณี</option><option>มูซังคิง</option><option>หลงลับแล</option><option>นกหยิบ</option></datalist></div>
      <div class="field"><label>วันที่ปลูก</label><input class="input" type="date" name="plantDate" value="${esc(t.plantDate)}"></div>
      <div class="field"><label>ราคาต้นพันธุ์ (บาท)</label><input class="input" type="number" inputmode="decimal" name="price" value="${esc(t.price)}"></div>
      <div class="field"><label>ตำแหน่งบนผังสวน</label><div class="input-group">
        <input class="input" type="number" name="row" min="1" placeholder="แถว" value="${esc(t.row)}"><input class="input" type="number" name="col" min="1" placeholder="ลำดับ" value="${esc(t.col)}"></div>
        <small>แถวที่ / ต้นที่ในแถว</small></div>
    </div>
    <div class="field"><label>หมายเหตุ</label><textarea class="input" name="note">${esc(t.note)}</textarea></div>
    <div class="btn-row">${isNew ? '' : `<button type="button" class="btn btn-danger btn-lg" id="del-tree">${icon('trash-2')} ลบ</button>`}
      <button class="btn btn-primary btn-lg" type="submit">${icon('save')} บันทึก</button></div>
  </form>`);
  $('#tree-form', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    f.id = f.id.trim().toUpperCase();
    if (isNew && Calc.tree(f.id)) return toast('รหัสนี้มีอยู่แล้ว', 'err');
    ['price', 'row', 'col'].forEach((k) => f[k] = num(f[k]) ?? '');
    m.close();
    await DS.upsert('Trees', Object.assign({}, tree || {}, f)).catch(() => { });
    toast('บันทึกข้อมูลต้น ' + f.id + ' แล้ว');
    if (isNew) location.hash = '#/tree/' + f.id; else App.render();
  };
  const del = $('#del-tree', m.el);
  if (del) del.onclick = async () => {
    if (!(await confirmBox(`ลบต้น ${t.id} ออกจากทะเบียน? (ประวัติรูปยังคงอยู่ใน Sheet)`, 'ลบต้นนี้'))) return;
    m.close(); await DS.remove('Trees', t.id).catch(() => { }); toast('ลบแล้ว'); location.hash = '#/trees';
  };
}

/* ====================== TREE DETAIL ====================== */
function pageTree(view, params) {
  const id = decodeURIComponent(params[0]);
  const t = Calc.tree(id);
  if (!t) { view.innerHTML = emptyHTML('search-x', 'ไม่พบต้น ' + id, 'อาจถูกลบ หรือยังไม่ได้ลงทะเบียน') + `<div style="text-align:center"><a class="btn btn-primary" href="#/trees">กลับไปหน้าทะเบียน</a></div>`; return; }
  const ps = Calc.photosOf(id), p = ps[ps.length - 1], prev = ps[ps.length - 2];
  const pi = Calc.latestPhotoWithImage(id) || p;
  const st = statusOf(p && p.healthScore);
  const delta = (f) => (p && prev && num(p[f]) !== null && num(prev[f]) !== null) ? +p[f] - +prev[f] : null;
  const dHtml = (d, unit = '') => d === null ? '' : `<div class="d ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${fmtNum(Math.abs(d), 1)}${unit}</div>`;
  const cost = Calc.costOfTree(id);
  const iss = Calc.issuesOf(p);

  view.innerHTML = `
  <div class="page-head"><div class="flex"><a class="icon-btn" style="background:#fff;color:var(--green-800);box-shadow:var(--shadow)" href="#/trees">${icon('chevron-left')}</a>
    <div><h1>${esc(t.id)} <span style="font-weight:500;font-size:1.3rem">${esc(t.name)}</span></h1><p>${badge(st)}</p></div></div>
    <div class="btn-row"><button class="btn btn-ghost" id="edit-tree">${icon('pencil')} แก้ไข</button>
      <button class="btn btn-ghost" id="show-qr">${icon('qr-code')} QR</button></div></div>

  <div class="tree-head">
    <div class="tree-photo">${thumbHTML(pi, t.id)}</div>
    <div class="card">
      <div class="flex between wrap">
        <div class="gauge" style="--p:${num(p?.healthScore) ?? 0};--c:${STATUS[st].color}"><div><div><b>${p ? fmtNum(p.healthScore) : '-'}</b><small>Health Score</small></div></div></div>
        <dl class="kv grow" style="margin-left:8px">
          <dt>สายพันธุ์</dt><dd>${esc(t.variety || '-')}</dd>
          <dt>วันที่ปลูก</dt><dd>${fmtDate(t.plantDate)}</dd>
          <dt>อายุ</dt><dd>${treeAge(t.plantDate)}</dd>
          <dt>ตำแหน่ง</dt><dd>แถว ${esc(t.row || '-')} ต้นที่ ${esc(t.col || '-')}</dd>
          <dt>ราคาต้นพันธุ์</dt><dd>${fmtMoney(t.price || 0)}</dd>
          <dt>ต้นทุนสะสม</dt><dd>${fmtMoney(cost.total)}</dd>
        </dl>
      </div>
      <div class="grid g3 mt" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">
        <div class="metric"><div class="l">${icon('ruler')} สูง</div><div class="v">${p ? fmtNum(p.height) : '-'}<small> ซม.</small></div>${dHtml(delta('height'), ' ซม.')}</div>
        <div class="metric"><div class="l">${icon('circle-dashed')} ทรงพุ่ม</div><div class="v">${p ? fmtNum(p.canopy) : '-'}<small> ซม.</small></div>${dHtml(delta('canopy'), ' ซม.')}</div>
        <div class="metric"><div class="l">${icon('leaf')} ความเขียว</div><div class="v">${p ? fmtNum(p.greenness) : '-'}<small> %</small></div>${dHtml(delta('greenness'), '%')}</div>
      </div>
      <p class="muted mt">ตรวจล่าสุด: ${p ? fmtDate(p.date, true) : 'ยังไม่เคยตรวจ'} · ทั้งหมด ${ps.length} ครั้ง</p>
      <div class="btn-row mt">
        <a class="btn btn-gold btn-lg" href="#/camera/${encodeURIComponent(t.id)}">${icon('camera')} ถ่ายรูป + AI</a>
        <a class="btn btn-primary btn-lg" href="#/log?tree=${encodeURIComponent(t.id)}">${icon('notebook-pen')} บันทึกการดูแล</a>
        <button type="button" class="btn btn-ghost btn-lg" id="dz-tree">${icon('microscope')} ตรวจโรค / แมลง</button>
      </div>
    </div>
  </div>

  ${p ? `<div class="card mt ai-result"><div class="card-title flex between wrap"><span>${icon('sparkles')} ผลวิเคราะห์ล่าสุด <small class="muted">${fmtDate(p.date)}</small></span>
      <span class="btn-row"><a class="btn btn-sm btn-gold" href="#/camera/${encodeURIComponent(t.id)}?replace=${encodeURIComponent(p.id)}">${icon('camera')} ถ่ายใหม่</a><button type="button" class="btn btn-sm btn-soft" id="edit-last">${icon('pencil')} แก้ไข / ลบ</button></span></div>
    <p style="font-size:1.08rem">${esc(p.summary || '')}</p>
    ${iss.map((i) => `<div class="issue ${esc(i.severity)} mt">${icon('bug')}<div><b>${esc(i.name)}</b>${i.confidence ? ` <span class="muted">(มั่นใจ ${fmtNum(i.confidence)}%)</span>` : ''}${i.symptoms ? `<div>${esc(i.symptoms)}</div>` : ''}</div></div>`).join('')}
    ${p.advice ? `<div class="mt"><b>คำแนะนำ</b><ol class="mt">${String(p.advice).split('\n').filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div>` : ''}
  </div>` : ''}

  <div class="tabs" id="tree-tabs">
    <button class="on" data-tab="gallery">${icon('images')} แกลเลอรี</button>
    <button data-tab="charts">${icon('chart-line')} กราฟเติบโต</button>
    <button data-tab="history">${icon('history')} ประวัติดูแล</button>
    <button data-tab="records">${icon('table')} ผลตรวจ</button>
  </div>
  <div id="tab-body"></div>`;

  $('#edit-tree').onclick = () => treeForm(t);
  const el = $('#edit-last'); if (el) el.onclick = () => photoRecordModal(p);
  $('#show-qr').onclick = () => showQR(t);
  const tabs = { gallery: () => tabGallery(id), charts: () => tabCharts(id), history: () => tabHistory(id), records: () => tabRecords(id) };
  const show = (k) => { Charts.clear(); App.stopTimelapse(); $$('#tree-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === k)); $('#tab-body').innerHTML = ''; tabs[k](); refreshIcons(); };
  $('#dz-tree').onclick = () => Disease.open({ title: 'ตรวจหาโรค / แมลง · ' + t.id, pre: Disease.fromContext(null, null, Vision.careStatus(t)) });
  $$('#tree-tabs button').forEach((b) => b.onclick = () => show(b.dataset.tab));
  show('gallery');
}

function tabGallery(id) {
  const imgs = Calc.photosOf(id).filter((p) => photoSrc(p));
  const body = $('#tab-body');
  if (imgs.length === 0) { body.innerHTML = `<div class="card">${emptyHTML('camera', 'ยังไม่มีรูปถ่าย', 'กด "ถ่ายรูป + AI" เพื่อเริ่มเก็บภาพวิวัฒนาการ')}</div>`; return; }
  const opts = imgs.map((p, i) => `<option value="${i}">${fmtDate(p.date)}</option>`).join('');
  body.innerHTML = `
  <div class="grid g2">
    <div class="card"><div class="card-title">${icon('columns-2')} เปรียบเทียบ ก่อน / หลัง</div>
      <div class="input-group mb"><select class="input" id="ba-a">${opts}</select><select class="input" id="ba-b">${opts}</select></div>
      <div class="ba" id="ba"><img id="ba-img-a"><img class="after" id="ba-img-b"><div class="bar"></div>
        <span class="lbl" style="left:10px">ก่อน</span><span class="lbl" style="right:10px">หลัง</span></div>
      <p class="muted mt">ลากแถบกลางภาพเพื่อเปรียบเทียบ</p></div>
    <div class="card"><div class="card-title">${icon('film')} ไทม์แลปส์ (${imgs.length} ภาพ)</div>
      <div class="timelapse"><img id="tl-img"><span class="cap" id="tl-cap"></span></div>
      <div class="flex mt"><button class="round-btn" id="tl-play">${icon('play')}</button>
        <input type="range" class="range grow" id="tl-range" min="0" max="${imgs.length - 1}" value="${imgs.length - 1}"></div></div>
  </div>
  <div class="card mt"><div class="card-title">${icon('images')} ภาพทั้งหมด</div>
    <p class="muted mb">แตะที่รูปเพื่อ แก้ไขค่า / ถ่ายใหม่แทน / วิเคราะห์ใหม่ / ลบ</p>
    <div class="photo-grid">${[...imgs].reverse().map((p) => `<a href="#" data-rec="${esc(p.id)}">${thumbHTML(p)}<span class="tag">${fmtDate(p.date)}</span><span class="sd" style="background:${STATUS[statusOf(p.healthScore)].color}"></span><span class="ed">${icon('pencil')}</span></a>`).join('')}</div></div>`;
  $$('[data-rec]', body).forEach((a) => a.onclick = (e) => { e.preventDefault(); const p = DS.data.photos.find((x) => String(x.id) === a.dataset.rec); if (p) photoRecordModal(p); });

  const a = $('#ba-a'), b = $('#ba-b');
  a.value = 0; b.value = imgs.length - 1;
  const upd = () => { $('#ba-img-a').src = photoSrc(imgs[a.value], 1200); $('#ba-img-b').src = photoSrc(imgs[b.value], 1200); };
  a.onchange = b.onchange = upd; upd();
  const ba = $('#ba');
  const move = (x) => { const r = ba.getBoundingClientRect(); ba.style.setProperty('--x', clamp((x - r.left) / r.width * 100, 0, 100) + '%'); };
  let drag = false;
  ba.addEventListener('pointerdown', (e) => { drag = true; ba.setPointerCapture(e.pointerId); move(e.clientX); });
  ba.addEventListener('pointermove', (e) => drag && move(e.clientX));
  ba.addEventListener('pointerup', () => drag = false);

  const range = $('#tl-range');
  const showFrame = (i) => { const p = imgs[i]; $('#tl-img').src = photoSrc(p, 1200); $('#tl-cap').textContent = `${fmtDate(p.date)} · สูง ${fmtNum(p.height)} ซม. · ${fmtNum(p.healthScore)} คะแนน`; range.value = i; };
  range.oninput = () => { App.stopTimelapse(); showFrame(+range.value); };
  $('#tl-play').onclick = () => {
    if (App._tl) { App.stopTimelapse(); return; }
    let i = +range.value >= imgs.length - 1 ? 0 : +range.value;
    $('#tl-play').innerHTML = icon('pause'); refreshIcons();
    App._tl = setInterval(() => { showFrame(i); i++; if (i >= imgs.length) App.stopTimelapse(); }, 800);
  };
  showFrame(imgs.length - 1);
}

function tabCharts(id) {
  const body = $('#tab-body');
  body.innerHTML = `<div class="grid g2">
    <div class="card"><div class="card-title">${icon('ruler')} ความสูงเทียบค่าเฉลี่ยทั้งสวน</div><div class="chart-box"><canvas id="ch-h"></canvas></div></div>
    <div class="card"><div class="card-title">${icon('heart-pulse')} คะแนนสุขภาพเทียบค่าเฉลี่ย</div><div class="chart-box"><canvas id="ch-s"></canvas></div></div>
    <div class="card"><div class="card-title">${icon('circle-dashed')} ขนาดทรงพุ่ม</div><div class="chart-box"><canvas id="ch-c"></canvas></div></div>
    <div class="card"><div class="card-title">${icon('leaf')} ความเขียวของใบ</div><div class="chart-box"><canvas id="ch-g"></canvas></div></div></div>`;
  const months = last12Months();
  const ln = (canvas, field, label, color, withAvg = true, max) => Charts.make(canvas, {
    type: 'line',
    data: {
      labels: months.map((m) => m.label + ' ' + String(m.y + 543).slice(2)),
      datasets: [
        { label: id, data: months.map((m) => num(Calc.latestAsOf(id, m.end)?.[field])), borderColor: color, backgroundColor: color + '22', fill: true, tension: .35, borderWidth: 3.5, pointRadius: 4 },
        ...(withAvg ? [{ label: 'ค่าเฉลี่ยทั้งสวน', data: months.map((m) => Calc.avgAsOf(field, m.end)), borderColor: '#94a3b8', borderDash: [6, 5], tension: .35, borderWidth: 2.5, pointRadius: 0 }] : [])
      ]
    },
    options: { interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' } }, scales: { y: max ? { min: 0, max } : {} } }
  });
  ln($('#ch-h'), 'height', 'สูง', '#16a34a');
  ln($('#ch-s'), 'healthScore', 'คะแนน', '#d99a00', true, 100);
  ln($('#ch-c'), 'canopy', 'ทรงพุ่ม', '#0891b2');
  ln($('#ch-g'), 'greenness', 'ความเขียว', '#65a30d', true, 100);
}

function tabHistory(id) {
  const acts = Calc.activitiesOf(id);
  const sum = {};
  acts.forEach((a) => { sum[a.type] = (sum[a.type] || 0) + 1; });
  const body = $('#tab-body');
  body.innerHTML = `<div class="chips mb">${Object.entries(sum).map(([k, n]) => `<span class="chip">${icon(ACT_TYPES[k]?.icon || 'circle')} ${ACT_TYPES[k]?.label || k}: ${n} ครั้ง</span>`).join('')}</div>
  <div class="list">${acts.length ? acts.map((a) => actRow(a, true)).join('') : emptyHTML('notebook-pen', 'ยังไม่มีประวัติการดูแล')}</div>`;
  bindDeleteActivity(body, () => App.render());
}

function tabRecords(id) {
  const ps = [...Calc.photosOf(id)].reverse();
  const body = $('#tab-body');
  body.innerHTML = ps.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>วันที่</th><th>สถานะ</th><th class="r">คะแนน</th><th class="r">สูง (ซม.)</th><th class="r">ทรงพุ่ม</th><th class="r">เขียว %</th><th>อาการ</th><th></th></tr></thead><tbody>
    ${ps.map((p) => `<tr><td>${fmtDate(p.date)}</td><td>${badge(statusOf(p.healthScore))}</td><td class="r"><b>${fmtNum(p.healthScore)}</b></td><td class="r">${fmtNum(p.height)}</td><td class="r">${fmtNum(p.canopy)}</td><td class="r">${fmtNum(p.greenness)}</td>
      <td>${esc(Calc.issuesOf(p).map((i) => i.name).join(', ') || '-')}</td><td style="white-space:nowrap"><button class="btn btn-sm btn-soft" data-edit-photo="${esc(p.id)}" aria-label="แก้ไข / ถ่ายใหม่">${icon('pencil')}</button> <button class="btn btn-sm btn-ghost" data-del-photo="${esc(p.id)}" aria-label="ลบ">${icon('trash-2')}</button></td></tr>`).join('')}
  </tbody></table></div>` : `<div class="card">${emptyHTML('table', 'ยังไม่มีผลการตรวจ')}</div>`;
  $$('[data-edit-photo]', body).forEach((b) => b.onclick = () => { const p = DS.data.photos.find((x) => String(x.id) === b.dataset.editPhoto); if (p) photoRecordModal(p); });
  $$('[data-del-photo]', body).forEach((b) => b.onclick = async () => {
    if (await confirmBox('ลบผลตรวจ/รูปนี้?', 'ลบ')) { await DS.remove('Photos', b.dataset.delPhoto).catch(() => { }); toast('ลบแล้ว'); App.render(); }
  });
}

function treeUrl(id) { return location.origin + location.pathname + '#/tree/' + encodeURIComponent(id); }
function showQR(t) {
  const m = openModal(`<h2>QR Code ${esc(t.id)}</h2><div class="qr-card" style="max-width:340px;margin:0 auto">
    <div class="qr-top"><img src="assets/logo.jpg" alt="">ทุเรียนสมาร์ท</div><div class="qr" id="qr-one"></div>
    <b>${esc(t.id)}</b><small>${esc(t.name)} · ${esc(t.variety)}</small></div>
    <p class="muted mt" style="text-align:center">สแกนเพื่อเปิดหน้าประวัติของต้นนี้ทันที</p>
    <div class="btn-row mt"><a class="btn btn-ghost btn-lg" href="#/qr" id="qr-all">${icon('printer')} พิมพ์ทั้งหมด</a><button class="btn btn-primary btn-lg" id="qr-dl">${icon('download')} ดาวน์โหลด</button></div>`);
  new QRCode($('#qr-one', m.el), { text: treeUrl(t.id), width: 320, height: 320, correctLevel: QRCode.CorrectLevel.M });
  $('#qr-all', m.el).onclick = () => m.close();
  $('#qr-dl', m.el).onclick = () => {
    const c = $('#qr-one canvas', m.el); if (!c) return;
    c.toBlob((b) => downloadBlob(b, `QR_${t.id}.png`));
  };
}

/* ====================== QR PRINT ====================== */
function pageQR(view) {
  const trees = Calc.trees();
  view.innerHTML = `<div class="page-head no-print"><div><h1>QR Code ประจำต้น</h1><p>พิมพ์แล้วติดที่เสาหรือสแลนของแต่ละต้น (แนะนำเคลือบพลาสติกกันน้ำ)</p></div>
    <button class="btn btn-primary btn-lg" onclick="window.print()">${icon('printer')} พิมพ์</button></div>
    <div class="qr-grid">${trees.map((t) => `<div class="qr-card"><div class="qr-top"><img src="assets/logo.jpg" alt="">ทุเรียนสมาร์ท</div>
      <div class="qr" data-qr="${esc(t.id)}"></div><b>${esc(t.id)}</b><small>${esc(t.name)} · ${esc(t.variety)}</small></div>`).join('')}</div>`;
  $$('[data-qr]', view).forEach((el) => new QRCode(el, { text: treeUrl(el.dataset.qr), width: 320, height: 320, correctLevel: QRCode.CorrectLevel.M }));
}

/* ====================== ACTIVITY LOG (ขั้นตอนง่าย 3 ขั้น) ====================== */
const UNIT_STEP = { 'กก.': 0.5, 'กรัม': 10, 'ลิตร': 5, 'ซีซี': 10, 'กระสอบ': 1, 'ครั้ง': 1 };
const DEFAULT_UNIT = { fertilizer: 'กก.', spray: 'กรัม', water: 'ลิตร', prune: 'ครั้ง', treat: 'ซีซี', other: 'ครั้ง' };

function pageLog(view, params, query) {
  const trees = Calc.trees();
  const editing = query.edit ? DS.data.activities.find((a) => String(a.id) === String(query.edit)) : null;
  const st = editing ? {
    step: 3, type: editing.type, scope: editing.scope, sel: new Set(Calc.actTreeIds(editing).filter(() => editing.scope !== 'all')),
    product: editing.product, amount: num(editing.amountPerTree) ?? '', unit: editing.unit || DEFAULT_UNIT[editing.type], cost: num(editing.cost) ?? '',
    date: editing.date, note: editing.note || ''
  } : {
    step: query.type ? (query.tree ? 3 : 2) : 1, type: query.type || '', scope: query.tree ? 'trees' : 'all', sel: new Set(query.tree ? [query.tree] : []),
    product: query.product || '', amount: num(query.amount) ?? '', unit: DEFAULT_UNIT[query.type] || 'กก.', cost: '', date: todayStr(), note: ''
  };
  st.image = ''; // รูปแนบใหม่ (data URL)
  st.oldPhoto = editing ? actPhotoSrc(editing) : '';
  const photoPrevHTML = () => {
    const src = st.image || st.oldPhoto;
    return src ? `<div class="att-prev"><img src="${esc(src)}" alt="รูปแนบ"><button type="button" class="btn btn-sm btn-ghost" id="w-photo-del">${icon('x')} เอารูปออก</button></div>` : '';
  };
  let tab = query.tab === 'hist' ? 'hist' : 'new';

  view.innerHTML = `
  <div class="page-head"><div><h1>${editing ? 'แก้ไขบันทึก' : 'บันทึกการดูแล'}</h1><p>${editing ? 'แก้ไขแล้วกดบันทึก' : 'ทำตาม 3 ขั้นตอนง่ายๆ'}</p></div>
    ${editing ? `<a class="btn btn-ghost" href="#/log?tab=hist">${icon('x')} ยกเลิก</a>` : ''}</div>
  ${editing ? '' : `<div class="tabs" id="log-tabs"><button data-t="new">${icon('square-pen')} บันทึกใหม่</button><button data-t="hist">${icon('list')} ดู / แก้ไข</button></div>`}
  <div id="log-body"></div>`;

  const nTrees = () => st.scope === 'all' ? trees.length : st.sel.size;
  const body = () => $('#log-body');
  const stepsBar = () => `<div class="wiz-steps">${[['1', 'ทำอะไร'], ['2', 'ต้นไหน'], ['3', 'ใช้อะไร']].map(([n, l], i) =>
    `<button class="wiz-step ${st.step === i + 1 ? 'on' : ''} ${st.step > i + 1 ? 'done' : ''}" data-go="${i + 1}" ${i + 1 > maxStep() ? 'disabled' : ''}><span>${st.step > i + 1 ? '✓' : n}</span>${l}</button>`).join('')}</div>`;
  const maxStep = () => !st.type ? 1 : (st.scope === 'trees' && !st.sel.size) ? 2 : 3;

  const render = () => {
    if (tab === 'hist') return renderHist();
    let h = stepsBar();
    if (st.step === 1) {
      h += `<h2 class="wiz-q">ทำอะไรวันนี้?</h2><div class="tile-grid">${Object.entries(ACT_TYPES).map(([k, v]) =>
        `<button class="tile ${st.type === k ? 'on' : ''}" data-type="${k}" style="--c:${v.color}">${icon(v.icon)}<b>${v.short}</b><small>${v.hint}</small></button>`).join('')}</div>`;
    } else if (st.step === 2) {
      const t = ACT_TYPES[st.type];
      h += `<div class="wiz-sum">${icon(t.icon)} ${t.short}</div><h2 class="wiz-q">ให้ต้นไหน?</h2>
      <div class="tile-grid two">
        <button class="tile ${st.scope === 'all' ? 'on' : ''}" data-scope="all">${icon('trees')}<b>ทั้งสวน</b><small>${trees.length} ต้น</small></button>
        <button class="tile ${st.scope === 'trees' ? 'on' : ''}" data-scope="trees">${icon('tree-deciduous')}<b>เลือกบางต้น</b><small>${st.sel.size ? 'เลือกแล้ว ' + st.sel.size + ' ต้น' : 'แตะเลือกต้น'}</small></button>
      </div>
      ${st.scope === 'trees' ? `<div class="card mt"><div class="flex between wrap mb"><b style="font-size:1.1rem">แตะเลือกต้น (${st.sel.size})</b>
        <div class="flex"><button class="btn btn-sm btn-soft" id="sel-all">เลือกทั้งหมด</button><button class="btn btn-sm btn-ghost" id="sel-none">ล้าง</button></div></div>
        <div class="tree-pick">${trees.map((x) => `<button class="tp ${st.sel.has(x.id) ? 'on' : ''}" data-t="${esc(x.id)}" style="--s:${STATUS[Calc.statusOfTree(x.id)].color}">${esc(String(x.id).replace('T-', ''))}</button>`).join('')}</div></div>` : ''}
      <div class="wiz-nav"><button class="btn btn-ghost btn-lg" data-go="1">${icon('chevron-left')} ย้อนกลับ</button>
        <button class="btn btn-primary btn-lg" data-go="3" ${maxStep() < 3 ? 'disabled' : ''}>ถัดไป ${icon('chevron-right')}</button></div>`;
    } else {
      const t = ACT_TYPES[st.type];
      const pre = PRODUCT_PRESETS[st.type] || [];
      h += `<div class="wiz-sum">${icon(t.icon)} ${t.short} · ${st.scope === 'all' ? 'ทั้งสวน' : [...st.sel].join(', ')}</div>
      <h2 class="wiz-q">ใช้อะไร เท่าไหร่?</h2>
      ${pre.length ? `<div class="pick-grid">${pre.map((x) => `<button class="pick ${st.product === x ? 'on' : ''}" data-p="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      <input class="input input-xl mt" id="w-product" placeholder="หรือพิมพ์ชื่อเอง" value="${esc(st.product)}">
      <div class="field mt2"><label>ปริมาณต่อต้น</label>
        <div class="stepper"><button type="button" data-step="-1">−</button><input id="w-amount" type="number" inputmode="decimal" step="any" value="${esc(st.amount)}" placeholder="0"><button type="button" data-step="1">+</button></div>
        <div class="chips mt">${UNITS.map((u) => `<button type="button" class="chip ${st.unit === u ? 'on' : ''}" data-unit="${u}">${u}</button>`).join('')}</div></div>
      <div class="calc-box" id="w-total"></div>
      <div class="field mt2"><label>วันที่ทำ</label><div class="chips">
        <button type="button" class="chip ${st.date === todayStr() ? 'on' : ''}" data-date="${todayStr()}">วันนี้</button>
        <button type="button" class="chip ${st.date === addDays(todayStr(), -1) ? 'on' : ''}" data-date="${addDays(todayStr(), -1)}">เมื่อวาน</button>
        <input class="input" type="date" id="w-date" value="${esc(st.date)}" style="width:auto;flex:1;min-width:180px"></div></div>
      <div class="field"><label>ค่าใช้จ่ายรวม (บาท) <span class="muted">· ไม่ใส่ก็ได้</span></label><input class="input input-xl" id="w-cost" type="number" inputmode="decimal" placeholder="0" value="${esc(st.cost)}"></div>
      <div class="field"><label>หมายเหตุ <span class="muted">· ไม่ใส่ก็ได้</span></label><input class="input" id="w-note" value="${esc(st.note)}" placeholder="เช่น ผสมน้ำ 20 ลิตร"></div>
      <div class="field"><label>แนบรูป <span class="muted">· ไม่ใส่ก็ได้</span></label>
        <div id="w-photo-prev">${photoPrevHTML()}</div>
        <div class="btn-row">
          <label class="btn btn-soft btn-lg">${icon('camera')} ถ่ายรูป<input type="file" accept="image/*" capture="environment" class="w-photo-in" hidden></label>
          <label class="btn btn-soft btn-lg">${icon('images')} เลือกรูปในเครื่อง<input type="file" accept="image/*" class="w-photo-in" hidden></label>
        </div></div>
      <div class="wiz-nav">${editing ? `<button class="btn btn-danger btn-lg" id="w-del">${icon('trash-2')} ลบ</button>` : `<button class="btn btn-ghost btn-lg" data-go="2">${icon('chevron-left')} ย้อนกลับ</button>`}
        <button class="btn btn-gold btn-lg btn-save" id="w-save">${icon('save')} บันทึก</button></div>`;
    }
    body().innerHTML = h;
    bind();
    refreshIcons();
  };

  const updTotal = () => {
    const a = num(st.amount) || 0;
    const el = $('#w-total'); if (!el) return;
    el.innerHTML = `${icon('calculator')} ต้องใช้ทั้งหมด <b>${fmtNum(a * nTrees(), 2)} ${esc(st.unit)}</b><div class="muted">${nTrees()} ต้น × ${fmtNum(a, 2)} ${esc(st.unit)}</div>`;
    refreshIcons();
  };

  const bind = () => {
    $$('[data-go]', body()).forEach((b) => b.onclick = () => { st.step = +b.dataset.go; render(); window.scrollTo(0, 0); });
    $$('[data-type]', body()).forEach((b) => b.onclick = () => {
      if (st.type !== b.dataset.type) { st.type = b.dataset.type; st.unit = DEFAULT_UNIT[st.type]; if (!editing) st.product = ''; }
      st.step = 2; render(); window.scrollTo(0, 0);
    });
    $$('[data-scope]', body()).forEach((b) => b.onclick = () => {
      st.scope = b.dataset.scope;
      if (st.scope === 'all') { st.step = 3; window.scrollTo(0, 0); }
      render();
    });
    $$('.tp', body()).forEach((b) => b.onclick = () => {
      st.sel.has(b.dataset.t) ? st.sel.delete(b.dataset.t) : st.sel.add(b.dataset.t);
      b.classList.toggle('on');
      $$('.wiz-nav [data-go="3"]', body()).forEach((x) => x.disabled = !st.sel.size);
      const sm = $('[data-scope="trees"] small', body()); if (sm) sm.textContent = st.sel.size ? 'เลือกแล้ว ' + st.sel.size + ' ต้น' : 'แตะเลือกต้น';
    });
    const sa = $('#sel-all'); if (sa) sa.onclick = () => { trees.forEach((x) => st.sel.add(x.id)); render(); };
    const sn = $('#sel-none'); if (sn) sn.onclick = () => { st.sel.clear(); render(); };
    $$('[data-p]', body()).forEach((b) => b.onclick = () => { st.product = b.dataset.p; $('#w-product').value = st.product; $$('[data-p]', body()).forEach((x) => x.classList.toggle('on', x === b)); });
    const prod = $('#w-product'); if (prod) prod.oninput = () => { st.product = prod.value; $$('[data-p]', body()).forEach((x) => x.classList.toggle('on', x.dataset.p === prod.value)); };
    const am = $('#w-amount'); if (am) am.oninput = () => { st.amount = am.value; updTotal(); };
    $$('[data-step]', body()).forEach((b) => b.onclick = () => {
      const s = UNIT_STEP[st.unit] || 1;
      st.amount = Math.max(0, +((num(st.amount) || 0) + s * +b.dataset.step).toFixed(2));
      $('#w-amount').value = st.amount; updTotal();
    });
    $$('[data-unit]', body()).forEach((b) => b.onclick = () => { st.unit = b.dataset.unit; $$('[data-unit]', body()).forEach((x) => x.classList.toggle('on', x === b)); updTotal(); });
    $$('[data-date]', body()).forEach((b) => b.onclick = () => { st.date = b.dataset.date; $('#w-date').value = st.date; $$('[data-date]', body()).forEach((x) => x.classList.toggle('on', x === b)); });
    const dt = $('#w-date'); if (dt) dt.onchange = () => { st.date = dt.value; $$('[data-date]', body()).forEach((x) => x.classList.toggle('on', x.dataset.date === st.date)); };
    const cs = $('#w-cost'); if (cs) cs.oninput = () => st.cost = cs.value;
    const nt = $('#w-note'); if (nt) nt.oninput = () => st.note = nt.value;
    const bindPhotoDel = () => { const d = $('#w-photo-del'); if (d) d.onclick = () => { st.image = ''; st.oldPhoto = ''; $('#w-photo-prev').innerHTML = ''; }; };
    $$('.w-photo-in', body()).forEach((inp) => inp.onchange = async () => {
      const f = inp.files[0]; inp.value = ''; if (!f) return;
      try {
        const img = await fileToImage(f);
        st.image = drawToCanvas(img, 1280).toDataURL('image/jpeg', 0.8);
        $('#w-photo-prev').innerHTML = photoPrevHTML(); refreshIcons(); bindPhotoDel();
      } catch (e) { toast('เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น', 'warn'); }
    });
    bindPhotoDel();
    const sv = $('#w-save'); if (sv) sv.onclick = save;
    const dl = $('#w-del'); if (dl) dl.onclick = async () => {
      if (!(await confirmBox('ลบบันทึกนี้?', 'ลบ'))) return;
      await DS.remove('Activities', editing.id).catch(() => { }); toast('ลบแล้ว'); location.hash = '#/log?tab=hist';
    };
    updTotal();
  };

  const save = async () => {
    st.product = ($('#w-product').value || '').trim();
    if (!st.product) { toast('กรุณาเลือกหรือพิมพ์ว่าใช้อะไร', 'warn'); $('#w-product').focus(); return; }
    if (!st.date) st.date = todayStr();
    const rec = Object.assign({}, editing || {}, {
      id: editing ? editing.id : uid('A-'), date: st.date, scope: st.scope, treeIds: st.scope === 'trees' ? [...st.sel].join(',') : '', type: st.type,
      product: st.product, amountPerTree: num(st.amount) ?? '', unit: st.unit, totalAmount: +((num(st.amount) || 0) * nTrees()).toFixed(2),
      cost: num(st.cost) ?? '', note: (st.note || '').trim(), createdAt: editing ? editing.createdAt : new Date().toISOString()
    });
    if (!st.image && !st.oldPhoto) { rec.photoId = ''; rec.photoUrl = ''; delete rec.photoLocal; }
    const items = [st.image ? { sheet: 'Activities', record: rec, image: st.image } : { sheet: 'Activities', record: rec }];
    if (!editing) {
      Calc.reminders().forEach((r) => {
        if (r.type === rec.type && r.product && r.product.trim() === rec.product && (r.scope !== 'all' || rec.scope === 'all') && (!r.lastDone || rec.date > r.lastDone)) {
          const { next, daysLeft, nTrees: _n, totalNeed, ...raw } = r;
          items.push({ sheet: 'Reminders', record: Object.assign(raw, { lastDone: rec.date }) });
        }
      });
    }
    $('#w-save').disabled = true;
    // บันทึกในเครื่องทันที ส่งขึ้น Google Sheet เบื้องหลัง (มีรูปก็ไม่ต้องรอ)
    const up = DS.upsertMany(items).catch(() => { });
    if (!st.image) await up;
    else up.then((r) => { if (r && !r.queued && DS.mode === 'live') toast('ส่งรูปขึ้น Google Sheet เรียบร้อย ✅'); });
    const t = ACT_TYPES[rec.type];
    body().innerHTML = `<div class="card done-card fade-in">
      <div class="done-ic">${icon('circle-check')}</div><h2>${editing ? 'แก้ไขเรียบร้อย' : 'บันทึกเรียบร้อย'}</h2>
      <p class="done-sum">${t.short} · <b>${esc(rec.product)}</b><br>${rec.scope === 'all' ? 'ทั้งสวน' : esc(rec.treeIds)} · รวม ${fmtNum(rec.totalAmount, 2)} ${esc(rec.unit)}<br>${fmtDate(rec.date, true)}${num(rec.cost) ? ' · ' + fmtMoney(rec.cost) : ''}</p>
      ${items.length > 1 ? `<p class="muted">อัปเดตรอบแจ้งเตือนให้แล้ว</p>` : ''}
      <div class="btn-row mt2"><a class="btn btn-ghost btn-lg" href="#/">${icon('house')} หน้าหลัก</a><button class="btn btn-primary btn-lg" id="again">${icon('plus')} บันทึกอีก</button></div></div>`;
    refreshIcons();
    $('#again').onclick = () => { if (editing) location.hash = '#/log'; else { Object.assign(st, { step: 1, type: '', scope: 'all', product: '', amount: '', cost: '', note: '', date: todayStr() }); st.sel.clear(); render(); } };
  };

  let histType = '';
  const renderHist = () => {
    const acts = Calc.activities().filter((a) => !histType || a.type === histType).slice(0, 60);
    body().innerHTML = `<div class="chips mb">${[['', 'ทั้งหมด'], ...Object.entries(ACT_TYPES).map(([k, v]) => [k, v.short])].map(([k, l]) =>
      `<button class="chip ${histType === k ? 'on' : ''}" data-ht="${k}">${l}</button>`).join('')}</div>
      <div class="list" id="hist">${acts.length ? acts.map((a) => actRow(a, true)).join('') : emptyHTML('notebook-pen', 'ยังไม่มีบันทึก')}</div>`;
    $$('[data-ht]', body()).forEach((b) => b.onclick = () => { histType = b.dataset.ht; renderHist(); });
    bindDeleteActivity($('#hist'), renderHist);
    refreshIcons();
  };

  $$('#log-tabs button').forEach((b) => b.onclick = () => { tab = b.dataset.t; $$('#log-tabs button').forEach((x) => x.classList.toggle('on', x === b)); render(); });
  $$('#log-tabs button').forEach((x) => x.classList.toggle('on', x.dataset.t === tab));
  render();
}

/* ====================== REMINDERS ====================== */
function pageReminders(view) {
  const rs = Calc.reminders();
  const inactive = DS.data.reminders.filter((r) => r.active === false || String(r.active).toUpperCase() === 'FALSE');
  view.innerHTML = `
  <div class="page-head"><div><h1>แจ้งเตือนรอบการดูแล</h1><p>ตั้งรอบใส่ปุ๋ย/ฉีดยา ระบบคำนวณวันครบกำหนดและปริมาณที่ต้องใช้ให้</p></div>
    <button class="btn btn-primary btn-lg" id="add-rem">${icon('plus')} เพิ่มรอบแจ้งเตือน</button></div>
  ${'Notification' in window && Notification.permission !== 'granted' ? `<div class="alert green mb">${icon('bell')}<div class="grow"><b>เปิดการแจ้งเตือนบนมือถือ/คอม</b><div>ให้ระบบเตือนเมื่อถึงรอบใส่ปุ๋ยหรือฉีดยา (เมื่อเปิดแอป)</div></div><button class="btn btn-sm btn-primary" id="ask-noti">เปิด</button></div>` : ''}
  <div class="grid g2">${rs.length ? rs.map((r) => {
    const cls = r.daysLeft < 0 ? 'over' : r.daysLeft <= 3 ? 'due' : '';
    const pct = clamp(100 - (r.daysLeft / (+r.intervalDays || 30)) * 100, 0, 100);
    const t = ACT_TYPES[r.type] || ACT_TYPES.other;
    return `<div class="rem ${cls}">
      <div class="flex"><div class="ic" style="width:54px;height:54px;border-radius:16px;display:grid;place-items:center;background:${t.color}1a;color:${t.color}">${icon(t.icon)}</div>
        <div class="grow"><h3>${esc(r.title)}</h3><div class="muted">ทุก ${fmtNum(r.intervalDays)} วัน · ${r.scope === 'all' ? 'ทั้งแปลง' : esc(r.treeIds)}</div></div>
        <button class="btn btn-sm btn-ghost" data-edit="${esc(r.id)}">${icon('pencil')}</button></div>
      <div class="flex between"><span class="when">${relDays(r.daysLeft)}</span><span class="muted">ครบกำหนด ${fmtDate(r.next)}</span></div>
      <div class="progress"><div style="width:${pct}%;background:${cls === 'over' ? 'var(--bad)' : cls === 'due' ? 'var(--warn)' : 'var(--good)'}"></div></div>
      <div class="calc-box">${icon('calculator')} ต้องใช้ <b>${fmtNum(r.totalNeed, 2)} ${esc(r.unit)}</b> <span class="muted">${esc(r.product)} · ${r.nTrees} ต้น × ${fmtNum(r.amountPerTree, 2)} ${esc(r.unit)}</span></div>
      ${r.note ? `<div class="muted">📝 ${esc(r.note)}</div>` : ''}
      <div class="muted">ทำล่าสุด: ${fmtDate(r.lastDone)}</div>
      <button class="btn btn-primary btn-lg" data-done="${esc(r.id)}">${icon('check')} ทำแล้ว · บันทึก</button>
    </div>`;
  }).join('') : `<div class="card">${emptyHTML('bell', 'ยังไม่มีรอบแจ้งเตือน', 'กด "เพิ่มรอบแจ้งเตือน" เพื่อเริ่ม')}</div>`}</div>
  ${inactive.length ? `<div class="section-title"><h2>ปิดใช้งาน</h2></div><div class="list">${inactive.map((r) => `<div class="row-item"><div class="body"><b>${esc(r.title)}</b><small>ทุก ${esc(r.intervalDays)} วัน</small></div><button class="btn btn-sm btn-ghost" data-edit="${esc(r.id)}">${icon('pencil')} แก้ไข</button></div>`).join('')}</div>` : ''}`;

  $('#add-rem').onclick = () => reminderForm();
  const an = $('#ask-noti'); if (an) an.onclick = async () => { const p = await Notification.requestPermission(); if (p === 'granted') { DS.saveConfig({ notify: true }); toast('เปิดการแจ้งเตือนแล้ว'); App.notifyDue(true); } App.render(); };
  $$('[data-edit]', view).forEach((b) => b.onclick = () => reminderForm(DS.data.reminders.find((r) => r.id === b.dataset.edit)));
  $$('[data-done]', view).forEach((b) => b.onclick = () => completeReminder(Calc.reminders().find((r) => r.id === b.dataset.done)));
}

function completeReminder(r) {
  const m = openModal(`<h2>บันทึกว่าทำแล้ว</h2>
  <div class="calc-box mb"><b>${esc(r.title)}</b><div>${esc(r.product)} · ${r.nTrees} ต้น · รวม ${fmtNum(r.totalNeed, 2)} ${esc(r.unit)}</div></div>
  <form id="done-form"><div class="field"><label>วันที่ทำ</label><input class="input" type="date" name="date" value="${todayStr()}"></div>
  <div class="field"><label>ค่าใช้จ่ายรวม (บาท)</label><input class="input" type="number" step="any" inputmode="decimal" name="cost" placeholder="0"></div>
  <div class="field"><label>หมายเหตุ</label><input class="input" name="note" value="${esc(r.note || '')}"></div>
  <button class="btn btn-primary btn-lg btn-block">${icon('check')} ยืนยัน</button></form>`);
  $('#done-form', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const { next, daysLeft, nTrees, totalNeed, ...raw } = r;
    const act = { id: uid('A-'), date: f.date, scope: r.scope, treeIds: r.treeIds || '', type: r.type, product: r.product, amountPerTree: r.amountPerTree, unit: r.unit, totalAmount: totalNeed, cost: num(f.cost) ?? '', note: f.note, createdAt: new Date().toISOString() };
    m.close();
    await DS.upsertMany([{ sheet: 'Activities', record: act }, { sheet: 'Reminders', record: Object.assign(raw, { lastDone: f.date }) }]).catch(() => { });
    toast('บันทึกแล้ว รอบถัดไป ' + fmtDate(addDays(f.date, +r.intervalDays)));
    App.render();
  };
}

function reminderForm(r) {
  const isNew = !r;
  r = r || { id: uid('R-'), title: '', type: 'fertilizer', product: '', intervalDays: 30, lastDone: todayStr(), amountPerTree: '', unit: 'กก.', scope: 'all', treeIds: '', active: true, note: '' };
  const sel = new Set(String(r.treeIds || '').split(',').filter(Boolean));
  const m = openModal(`<h2>${isNew ? 'เพิ่มรอบแจ้งเตือน' : 'แก้ไขรอบแจ้งเตือน'}</h2>
  <form id="rem-form">
    <div class="field"><label>ชื่อรายการ</label><input class="input" name="title" value="${esc(r.title)}" placeholder="เช่น ใส่ปุ๋ยสูตร 15-15-15" required></div>
    <div class="grid g2">
      <div class="field"><label>ประเภท</label><select class="input" name="type">${Object.entries(ACT_TYPES).map(([k, v]) => `<option value="${k}" ${r.type === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></div>
      <div class="field"><label>ปุ๋ย/ยาที่ใช้</label><input class="input" name="product" value="${esc(r.product)}" list="prod-all" required>
        <datalist id="prod-all">${Object.values(PRODUCT_PRESETS).flat().map((x) => `<option>${esc(x)}</option>`).join('')}</datalist></div>
      <div class="field"><label>ทำทุกๆ (วัน)</label><input class="input" type="number" name="intervalDays" min="1" value="${esc(r.intervalDays)}" required></div>
      <div class="field"><label>ทำครั้งล่าสุด</label><input class="input" type="date" name="lastDone" value="${esc(r.lastDone)}"></div>
      <div class="field"><label>ปริมาณต่อต้น</label><div class="input-group"><input class="input" type="number" step="any" name="amountPerTree" value="${esc(r.amountPerTree)}">
        <select class="input" name="unit">${UNITS.map((u) => `<option ${r.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></div></div>
      <div class="field"><label>ขอบเขต</label><select class="input" name="scope" id="rem-scope"><option value="all" ${r.scope === 'all' ? 'selected' : ''}>ทั้งแปลง</option><option value="trees" ${r.scope === 'trees' ? 'selected' : ''}>เฉพาะต้น</option></select></div>
    </div>
    <div class="field" id="rem-trees" ${r.scope === 'trees' ? '' : 'hidden'}><label>เลือกต้น</label><div class="chips">${Calc.trees().map((t) => `<span class="chip chip-tree ${sel.has(t.id) ? 'on' : ''}" data-t="${esc(t.id)}">${esc(t.id)}</span>`).join('')}</div></div>
    <div class="field"><label>หมายเหตุ / วิธีใช้</label><input class="input" name="note" value="${esc(r.note)}"></div>
    <label class="flex mb" style="font-weight:700"><input type="checkbox" name="active" ${r.active === false || String(r.active).toUpperCase() === 'FALSE' ? '' : 'checked'} style="width:26px;height:26px"> เปิดใช้งาน</label>
    <div class="btn-row">${isNew ? '' : `<button type="button" class="btn btn-danger btn-lg" id="del-rem">${icon('trash-2')} ลบ</button>`}<button class="btn btn-primary btn-lg">${icon('save')} บันทึก</button></div>
  </form>`);
  $('#rem-scope', m.el).onchange = (e) => $('#rem-trees', m.el).hidden = e.target.value !== 'trees';
  $$('#rem-trees .chip', m.el).forEach((c) => c.onclick = () => { sel.has(c.dataset.t) ? sel.delete(c.dataset.t) : sel.add(c.dataset.t); c.classList.toggle('on'); });
  $('#rem-form', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const rec = Object.assign({}, r, f, { intervalDays: +f.intervalDays, amountPerTree: num(f.amountPerTree) ?? '', active: !!f.active, treeIds: f.scope === 'trees' ? [...sel].join(',') : '' });
    m.close(); await DS.upsert('Reminders', rec).catch(() => { }); toast('บันทึกรอบแจ้งเตือนแล้ว'); App.render();
  };
  const d = $('#del-rem', m.el);
  if (d) d.onclick = async () => { if (await confirmBox('ลบรอบแจ้งเตือนนี้?', 'ลบ')) { m.close(); await DS.remove('Reminders', r.id).catch(() => { }); App.render(); } };
}

/* ====================== SETTINGS ====================== */
function pageSettings(view) {
  const c = DS.cfg;
  const q = DS.queue().length;
  view.innerHTML = `
  <div class="page-head"><div><h1>ตั้งค่าระบบ</h1><p>เชื่อมต่อฐานข้อมูล Google Sheet และตั้งค่าการใช้งาน</p></div></div>
  <div class="grid g2">
  <form class="card" id="cfg-form">
    <div class="card-title">${icon('sheet')} การเชื่อมต่อ Google Sheet</div>
    <div class="alert ${DS.mode === 'live' ? 'green' : ''} mb">${icon(DS.mode === 'live' ? 'cloud' : 'flask-conical')}
      <div><b>${DS.mode === 'live' ? 'เชื่อมต่อ Google Sheet แล้ว (เรียลไทม์)' : 'กำลังใช้โหมดตัวอย่าง'}</b>
      <div>${DS.mode === 'live' ? `ซิงก์ล่าสุด ${DS.lastSync ? new Date(DS.lastSync).toLocaleTimeString('th-TH') : '-'} · ข้อมูลรอส่ง ${q} รายการ` : 'ข้อมูลเก็บในเครื่องนี้เท่านั้น ใส่ URL ด้านล่างเพื่อใช้งานจริง'}</div></div></div>
    <div class="field"><label>URL ของ Apps Script Web App</label><input class="input" name="apiUrl" value="${esc(c.apiUrl)}" placeholder="https://script.google.com/macros/s/.../exec"><small>เว้นว่าง = โหมดตัวอย่าง</small></div>
    <div class="field"><label>รีเฟรชข้อมูลอัตโนมัติทุก (วินาที)</label><input class="input" type="number" min="5" name="pollSec" value="${esc(c.pollSec)}"></div>
    <div class="field"><label>ชื่อสวน</label><input class="input" name="gardenName" value="${esc(c.gardenName)}"></div>
    <div class="field"><label>ที่อยู่</label><input class="input" name="gardenAddress" value="${esc(c.gardenAddress)}"></div>
    <div class="btn-row"><button type="button" class="btn btn-ghost btn-lg" id="test-conn">${icon('plug-zap')} ทดสอบ</button>
      <button class="btn btn-primary btn-lg">${icon('save')} บันทึกและเชื่อมต่อ</button></div>
    <div id="test-out" class="mt"></div>
  </form>
  <div>
    <div class="card"><div class="card-title">${icon('sparkles')} คีย์ AI (Gemini) — ใส่ได้หลายคีย์</div>
      <p class="mb">ทุกภาพที่ถ่ายจะส่งให้ AI วิเคราะห์ ถ้าคีย์ไหนโควตาหมด ระบบสลับไปคีย์ถัดไปให้อัตโนมัติ</p>
      <ol class="steps"><li>ขอคีย์ฟรีที่ <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> (สร้างจากหลายบัญชี/หลายโปรเจกต์ได้)</li>
        <li>Apps Script › ⚙️ ตั้งค่าโปรเจกต์ › Script Properties › เพิ่ม <span class="code">GEMINI_API_KEYS</span> = <span class="code">คีย์1,คีย์2,คีย์3</span></li>
        <li>กดปุ่มด้านล่างเพื่อตรวจว่าคีย์ใช้ได้</li></ol>
      <p class="muted" style="font-size:.85rem">คีย์เก็บไว้ฝั่งเซิร์ฟเวอร์เท่านั้น ไม่อยู่ในหน้าเว็บ (ปลอดภัย ไม่มีใครเห็นคีย์)</p>
      ${DS.mode === 'live' ? `<button type="button" class="btn btn-primary btn-lg btn-block" id="ai-check">${icon('key-round')} ตรวจสอบคีย์ AI</button><div id="ai-out" class="mt"></div>` : '<div class="alert">ต้องเชื่อมต่อ Google Sheet ก่อน</div>'}</div>
    <div class="card"><div class="card-title">${icon('type')} ขนาดตัวอักษร</div>
      <div class="fs-pick">${[['m', 'ปกติ', 'ก'], ['l', 'ใหญ่', 'ก'], ['xl', 'ใหญ่มาก', 'ก']].map(([k, l, g]) =>
        `<button type="button" class="${(c.fontSize || 'l') === k ? 'on' : ''}" data-font="${k}"><span class="fs-${k}-g">${g}</span>${l}</button>`).join('')}</div></div>
    <div class="card"><div class="card-title">${icon('map-pin')} ตำแหน่งสวน (สำหรับพยากรณ์อากาศ)</div>
      <p class="mb">ตอนนี้: <b>${esc(Weather.place().name)}</b></p>
      <button type="button" class="btn btn-primary btn-lg btn-block" id="use-gps">${icon('locate-fixed')} ใช้ตำแหน่งปัจจุบัน (ยืนอยู่ในสวน)</button>
      <div class="input-group mt"><input class="input" id="place-q" placeholder="หรือพิมพ์ชื่ออำเภอ/จังหวัด"><button type="button" class="btn btn-soft" id="place-search">${icon('search')} ค้นหา</button></div>
      <div class="list mt" id="place-res"></div></div>
    <div class="card"><div class="card-title">${icon('smartphone')} ติดตั้งแอปลงมือถือ</div>
      ${App.isStandalone() ? `<div class="alert green">${icon('circle-check')}<div>ติดตั้งเป็นแอปแล้ว</div></div>` : `<p class="mb">ติดตั้งแล้วเปิดใช้งานจากหน้าจอโทรศัพท์ได้ทันที ใช้งานในสวนแม้ไม่มีสัญญาณ</p>
      <button type="button" class="btn btn-gold btn-lg btn-block" onclick="App.install()">${icon('download')} ติดตั้งแอป</button>`}</div>
    <div class="card"><div class="card-title">${icon('database')} ข้อมูลในระบบ</div>
      <div class="grid g4" style="grid-template-columns:repeat(2,1fr)">
        <div class="metric"><div class="v">${DS.data.trees.length}</div><div class="l">ต้น</div></div>
        <div class="metric"><div class="v">${DS.data.photos.length}</div><div class="l">ผลตรวจ/รูป</div></div>
        <div class="metric"><div class="v">${DS.data.activities.length}</div><div class="l">กิจกรรม</div></div>
        <div class="metric"><div class="v">${DS.data.reminders.length}</div><div class="l">แจ้งเตือน</div></div></div>
      <div class="btn-row mt"><button class="btn btn-ghost" id="backup">${icon('download')} สำรองข้อมูล (JSON)</button>
        ${DS.mode === 'live' ? `<button class="btn btn-soft" id="sync-now">${icon('refresh-cw')} ซิงก์ตอนนี้</button>` : `<button class="btn btn-ghost" id="reset-demo">${icon('rotate-ccw')} รีเซ็ตข้อมูลตัวอย่าง</button>`}</div></div>
    <div class="card"><div class="card-title">${icon('book-open')} วิธีเชื่อมต่อ Google Sheet (สรุป)</div>
      <ol class="steps">
        <li>สร้าง Google Sheet ใหม่ → เมนู <b>ส่วนขยาย › Apps Script</b></li>
        <li>วางโค้ดจากไฟล์ <span class="code">apps-script/Code.gs</span> แล้วบันทึก</li>
        <li>เลือกฟังก์ชัน <span class="code">setup</span> กด <b>เรียกใช้</b> และอนุญาตสิทธิ์</li>
        <li>ตั้งค่าโปรเจกต์ › Script Properties: <span class="code">GEMINI_API_KEY</span></li>
        <li><b>การทำให้ใช้งานได้ › เว็บแอป</b> (ดำเนินการในฐานะ: ฉัน, ผู้มีสิทธิ์: ทุกคน)</li>
        <li>คัดลอก URL ที่ลงท้ายด้วย <span class="code">/exec</span> มาวางด้านซ้าย</li>
      </ol>
      <p class="muted">ดูคู่มือละเอียดในไฟล์ README.md ของโปรเจกต์</p></div>
  </div></div>`;

  const form = $('#cfg-form');
  $$('[data-font]', view).forEach((b) => b.onclick = () => { DS.saveConfig({ fontSize: b.dataset.font }); App.applyFont(); $$('[data-font]', view).forEach((x) => x.classList.toggle('on', x === b)); toast('เปลี่ยนขนาดตัวอักษรแล้ว'); });
  const setPlace = (p) => { DS.saveConfig({ lat: p.lat, lon: p.lon, placeName: p.name }); localStorage.removeItem(Weather.KEY); toast('ตั้งตำแหน่งสวน: ' + p.name); App.render(); };
  $('#use-gps').onclick = async () => {
    try { const g = await Weather.locate(); setPlace({ lat: g.lat, lon: g.lon, name: 'ตำแหน่งสวน (GPS ' + g.lat + ', ' + g.lon + ')' }); }
    catch (e) { toast(e.message, 'err'); }
  };
  const doSearch = async () => {
    const q = $('#place-q').value.trim(); if (!q) return;
    $('#place-res').innerHTML = '<div class="loader"></div>';
    try {
      const rs = await Weather.search(q);
      $('#place-res').innerHTML = rs.length ? rs.map((r, i) => `<button type="button" class="row-item" data-pi="${i}" style="text-align:left;cursor:pointer">${icon('map-pin')}<div class="body"><b>${esc(r.name)}</b></div></button>`).join('') : '<p class="muted">ไม่พบสถานที่</p>';
      $$('[data-pi]', view).forEach((b) => b.onclick = () => setPlace(rs[+b.dataset.pi]));
      refreshIcons();
    } catch (e) { $('#place-res').innerHTML = '<p class="muted">ค้นหาไม่สำเร็จ (ต้องต่ออินเทอร์เน็ต)</p>'; }
  };
  $('#place-search').onclick = doSearch;
  $('#place-q').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } };
  $('#test-conn').onclick = async () => {
    const url = form.apiUrl.value.trim();
    const out = $('#test-out');
    if (!url) { out.innerHTML = `<div class="alert">${icon('info')}<div>ยังไม่ได้ใส่ URL</div></div>`; refreshIcons(); return; }
    out.innerHTML = '<div class="loader"></div>';
    try {
      const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'action=ping', { redirect: 'follow' }).then((x) => x.json());
      if (!r.ok) throw new Error(r.error);
      out.innerHTML = `<div class="alert green">${icon('circle-check')}<div><b>เชื่อมต่อสำเร็จ</b><div>อ่านและบันทึกข้อมูลได้</div></div></div>`;
    } catch (e) {
      out.innerHTML = `<div class="alert red">${icon('circle-x')}<div><b>เชื่อมต่อไม่สำเร็จ</b><div>${esc(e.message)} — ตรวจว่า Deploy เป็น Web app และตั้งผู้มีสิทธิ์เข้าถึงเป็น "ทุกคน"</div></div></div>`;
    }
    refreshIcons();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    f.apiUrl = f.apiUrl.trim(); f.pollSec = Math.max(5, +f.pollSec || 15);
    f.apiExplicit = f.apiUrl !== ((window.DS_CONFIG || {}).API_URL || '');
    DS.saveConfig(f);
    toast(DS.mode === 'live' ? 'กำลังเชื่อมต่อ Google Sheet...' : 'บันทึกแล้ว (โหมดตัวอย่าง)', 'info');
    await DS.reinit();
    App.render();
  };
  const ac = $('#ai-check'); if (ac) ac.onclick = async () => {
    const out = $('#ai-out'); out.innerHTML = '<div class="loader"></div>';
    try {
      const r = await DS.aiStatus();
      if (!Array.isArray(r.keys)) throw new Error('ไม่รู้จักคำสั่ง');
      const ok = r.keys.filter((k) => k.valid && !k.cooldown).length;
      out.innerHTML = !r.keys.length ? `<div class="alert red">${icon('circle-x')}<div><b>ยังไม่มีคีย์</b><div>เพิ่ม GEMINI_API_KEYS ใน Script Properties</div></div></div>`
        : `<div class="alert ${ok ? 'green' : 'red'} mb">${icon(ok ? 'circle-check' : 'circle-x')}<div><b>ใช้งานได้ ${ok} จาก ${r.keys.length} คีย์</b><div class="muted">โมเดล: ${esc(r.models.join(' → '))}</div></div></div>
          <div class="list">${r.keys.map((k) => `<div class="row-item"><div class="body"><b>คีย์ที่ ${k.no}</b><small>รหัสอ้างอิง ${esc(k.fp)} · ยาว ${k.length} ตัวอักษร</small></div>
            <div class="end"><b style="color:${!k.valid ? 'var(--bad)' : k.cooldown ? 'var(--warn)' : 'var(--good)'}">${!k.valid ? '❌ ใช้ไม่ได้ (' + k.code + ')' : k.cooldown === '429' ? '⏸ โควตาหมด พักชั่วคราว' : k.cooldown ? '⏸ พักไว้' : '✅ พร้อม'}</b></div></div>`).join('')}</div>`;
    } catch (e) { out.innerHTML = `<div class="alert red">${icon('circle-x')}<div>${esc(/ไม่รู้จักคำสั่ง|aiStatus/.test(e.message) ? 'ต้องอัปเดตโค้ด Apps Script เป็นเวอร์ชันใหม่ แล้ว Deploy เวอร์ชันใหม่' : e.message)}</div></div>`; }
    refreshIcons();
  };
  $('#backup').onclick =() => downloadBlob(new Blob([JSON.stringify(DS.data, null, 2)], { type: 'application/json' }), `DurianSmart_backup_${todayStr()}.json`);
  const rd = $('#reset-demo'); if (rd) rd.onclick = async () => { if (await confirmBox('รีเซ็ตข้อมูลตัวอย่างทั้งหมด?', 'รีเซ็ต')) { DS.resetDemo(); await DS.reinit(); App.render(); toast('รีเซ็ตแล้ว'); } };
  const sn = $('#sync-now'); if (sn) sn.onclick = async () => { await DS.flushQueue(); await DS.fetchAll(); toast('ซิงก์เรียบร้อย'); App.render(); };
}
