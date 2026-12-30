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
function actRow(a, showDelete = false) {
  const t = ACT_TYPES[a.type] || ACT_TYPES.other;
  const who = a.scope === 'all' ? 'ทั้งแปลง' : String(a.treeIds || '').split(',').join(', ');
  const amt = num(a.amountPerTree) ? `${fmtNum(a.amountPerTree, 2)} ${esc(a.unit)}/ต้น` : '';
  return `<div class="row-item">
    <div class="ic" style="background:${t.color}1a;color:${t.color}">${icon(t.icon)}</div>
    <div class="body"><b>${esc(a.product || t.label)}</b>
      <small>${fmtDate(a.date)} · ${esc(who)} ${amt ? '· ' + amt : ''}</small>
      ${a.note ? `<small>📝 ${esc(a.note)}</small>` : ''}</div>
    <div class="end">${num(a.cost) ? `<b>${fmtNum(a.cost)}</b><small class="muted">บาท</small>` : ''}
      ${showDelete ? `<button class="btn btn-sm btn-ghost" data-del-act="${esc(a.id)}" aria-label="ลบ">${icon('trash-2')}</button>` : ''}</div>
  </div>`;
}
function bindDeleteActivity(root, after) {
  $$('[data-del-act]', root).forEach((b) => b.onclick = async (e) => {
    e.preventDefault();
    if (await confirmBox('ลบรายการกิจกรรมนี้?', 'ลบ')) { await DS.remove('Activities', b.dataset.delAct).catch(() => { }); toast('ลบแล้ว'); after && after(); }
  });
}
function mapHTML(trees, size = 64) {
  const placed = trees.filter((t) => num(t.row) && num(t.col));
  const rows = Math.max(1, ...placed.map((t) => +t.row));
  const cols = Math.max(1, ...placed.map((t) => +t.col));
  const cell = {};
  placed.forEach((t) => cell[t.row + '_' + t.col] = t);
  const unplaced = trees.filter((t) => !(num(t.row) && num(t.col)));
  let h = `<div class="map-wrap"><div class="garden-map" style="grid-template-columns:repeat(${cols},minmax(36px,${size}px))">`;
  for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++) {
    const t = cell[r + '_' + c];
    if (!t) { h += `<div class="map-empty"></div>`; continue; }
    const st = Calc.statusOfTree(t.id); const p = Calc.latest(t.id);
    h += `<a class="map-dot ${st}" href="#/tree/${encodeURIComponent(t.id)}" style="background:${STATUS[st].color}" title="${esc(t.id)} · ${STATUS[st].label}${p ? ' · ' + fmtNum(p.healthScore) + ' คะแนน' : ''}">${esc(String(t.id).replace('T-', ''))}</a>`;
  }
  h += `</div></div>`;
  if (unplaced.length) h += `<p class="muted mt">ยังไม่กำหนดตำแหน่ง: ${unplaced.map((t) => `<a href="#/tree/${esc(t.id)}">${esc(t.id)}</a>`).join(', ')}</p>`;
  h += `<div class="legend">${['good', 'warn', 'bad', 'none'].map((k) => `<span><i class="sw" style="background:${STATUS[k].color}"></i>${STATUS[k].label}</span>`).join('')}</div>`;
  return h;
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

  view.innerHTML = `
  <div class="hero fade-in">
    <div class="flex between wrap">
      <div><p>${greet} 🌤️ ${fmtDate(todayStr(), true)}</p>
        <h1>${esc(DS.cfg.gardenName)}</h1>
        <p>${esc(DS.cfg.gardenAddress || '')} · ทุเรียนทั้งหมด ${trees.length} ต้น</p></div>
      <div style="text-align:right"><div class="score-big">${avg === null ? '-' : fmtNum(avg)}</div><p>คะแนนสุขภาพเฉลี่ยทั้งสวน</p></div>
    </div>
    <div class="hero-row">
      <a class="btn btn-gold btn-lg" href="#/camera">${icon('camera')} ถ่ายรูป + AI ตรวจ</a>
      <a class="btn btn-ghost btn-lg" href="#/log">${icon('notebook-pen')} บันทึกการดูแล</a>
    </div>
  </div>

  <div class="grid g4 mt">
    <a class="stat total" href="#/trees">
      <div class="stat-ic">${icon('trees')}</div><div class="v">${trees.length}</div><div class="l">ต้นทั้งหมด</div></a>
    <a class="stat good" href="#/trees?status=good">
      <div class="stat-ic">${icon('heart-pulse')}</div><div class="v">${c.good}</div><div class="l">สมบูรณ์ดี</div></a>
    <a class="stat warn" href="#/trees?status=warn">
      <div class="stat-ic">${icon('eye')}</div><div class="v">${c.warn}</div><div class="l">เฝ้าระวัง</div></a>
    <a class="stat bad" href="#/trees?status=bad">
      <div class="stat-ic">${icon('siren')}</div><div class="v">${c.bad}</div><div class="l">ต้องดูแลด่วน</div></a>
  </div>

  ${due.length ? `<div class="section-title"><h2>${icon('bell-ring')} งานที่ต้องทำ</h2><a href="#/reminders" class="btn btn-sm btn-soft">ดูทั้งหมด</a></div>
  <div class="list">${due.map((r) => `<a class="alert ${r.daysLeft < 0 ? 'red' : ''}" href="#/reminders" style="text-decoration:none;color:inherit">
    ${icon(ACT_TYPES[r.type]?.icon || 'bell')}
    <div class="grow"><b style="font-size:1.1rem">${esc(r.title)}</b><div>${relDays(r.daysLeft)} · ใช้ ${esc(r.product)} รวม <b>${fmtNum(r.totalNeed, 2)} ${esc(r.unit)}</b> (${r.nTrees} ต้น)</div></div></a>`).join('')}</div>` : ''}

  <div class="grid g2 mt2">
    <div class="card"><div class="card-title">${icon('map')} แผนผังสวน (แตะที่ต้นเพื่อดูรายละเอียด)</div>${mapHTML(trees)}</div>
    <div class="card"><div class="card-title">${icon('chart-line')} การเติบโตเฉลี่ยทั้งสวน (12 เดือน)</div>
      <div class="chart-box"><canvas id="ch-growth"></canvas></div></div>
  </div>

  ${watch.length ? `<div class="section-title"><h2>${icon('triangle-alert')} ต้นที่ต้องเฝ้าระวัง</h2></div>
  <div class="list">${watch.slice(0, 6).map(({ t, p, st }) => {
    const iss = Calc.issuesOf(p);
    return `<a class="row-item" href="#/tree/${esc(t.id)}">
      <div class="ic" style="background:${STATUS[st].bg};color:${STATUS[st].color}"><b style="font-family:var(--font-head)">${esc(String(t.id).replace('T-', ''))}</b></div>
      <div class="body"><b>${esc(t.id)} · ${esc(t.name)}</b><small>${iss.length ? esc(iss.map((i) => i.name).join(', ')) : esc(p.summary || '')}</small><small>ตรวจล่าสุด ${fmtDate(p.date)}</small></div>
      <div class="end">${badge(st)}<div class="big-num" style="color:${STATUS[st].color}">${fmtNum(p.healthScore)}</div></div></a>`;
  }).join('')}</div>` : ''}

  <div class="section-title"><h2>${icon('images')} รูปล่าสุดทุกต้น</h2><a class="btn btn-sm btn-soft" href="#/trees">ดูทุกต้น</a></div>
  <div class="photo-grid">${trees.map((t) => {
    const p = Calc.latestPhotoWithImage(t.id) || Calc.latest(t.id); const st = Calc.statusOfTree(t.id);
    return `<a href="#/tree/${esc(t.id)}">${thumbHTML(p, t.id)}<span class="tag">${esc(t.id)}</span><span class="sd" style="background:${STATUS[st].color}"></span></a>`;
  }).join('')}</div>

  <div class="section-title"><h2>${icon('history')} กิจกรรมล่าสุด</h2><a class="btn btn-sm btn-soft" href="#/log">บันทึกใหม่</a></div>
  <div class="list">${acts.length ? acts.map((a) => actRow(a)).join('') : emptyHTML('notebook-pen', 'ยังไม่มีบันทึกกิจกรรม')}</div>`;

  const months = last12Months();
  Charts.make($('#ch-growth'), {
    type: 'line',
    data: {
      labels: months.map((m) => m.label),
      datasets: [
        { label: 'ความสูงเฉลี่ย (ซม.)', data: months.map((m) => Calc.avgAsOf('height', m.end)), borderColor: '#16a34a', backgroundColor: 'rgba(22,163,74,.12)', fill: true, tension: .35, borderWidth: 3, pointRadius: 4, yAxisID: 'y' },
        { label: 'คะแนนสุขภาพเฉลี่ย', data: months.map((m) => Calc.avgAsOf('healthScore', m.end)), borderColor: '#f5b700', backgroundColor: '#f5b700', tension: .35, borderWidth: 3, pointRadius: 4, yAxisID: 'y1' }
      ]
    },
    options: { interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' } },
      scales: { y: { title: { display: true, text: 'ซม.' } }, y1: { position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false } } } }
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
  const t = tree || { id: 'T-' + String(nextNo).padStart(2, '0'), name: 'ต้นที่ ' + nextNo, variety: 'หมอนทอง', plantDate: todayStr(), price: '', row: Math.floor((nextNo - 1) / 7) + 1, col: ((nextNo - 1) % 7) + 1, note: '' };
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
      </div>
    </div>
  </div>

  ${p ? `<div class="card mt ai-result"><div class="card-title">${icon('sparkles')} ผลวิเคราะห์ล่าสุด</div>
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
  $('#show-qr').onclick = () => showQR(t);
  const tabs = { gallery: () => tabGallery(id), charts: () => tabCharts(id), history: () => tabHistory(id), records: () => tabRecords(id) };
  const show = (k) => { Charts.clear(); App.stopTimelapse(); $$('#tree-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === k)); $('#tab-body').innerHTML = ''; tabs[k](); refreshIcons(); };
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
    <div class="photo-grid">${[...imgs].reverse().map((p) => `<a href="${esc(photoSrc(p, 1600))}" target="_blank" rel="noopener">${thumbHTML(p)}<span class="tag">${fmtDate(p.date)}</span><span class="sd" style="background:${STATUS[statusOf(p.healthScore)].color}"></span></a>`).join('')}</div></div>`;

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
      <td>${esc(Calc.issuesOf(p).map((i) => i.name).join(', ') || '-')}</td><td><button class="btn btn-sm btn-ghost" data-del-photo="${esc(p.id)}">${icon('trash-2')}</button></td></tr>`).join('')}
  </tbody></table></div>` : `<div class="card">${emptyHTML('table', 'ยังไม่มีผลการตรวจ')}</div>`;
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

/* ====================== ACTIVITY LOG ====================== */
function pageLog(view, params, query) {
  const trees = Calc.trees();
  const st = {
    scope: query.tree ? 'trees' : 'all', sel: new Set(query.tree ? [query.tree] : []), type: query.type || 'fertilizer'
  };
  view.innerHTML = `
  <div class="page-head"><div><h1>บันทึกกิจกรรมการดูแล</h1><p>บันทึกทั้งแปลงทีเดียว หรือแยกเฉพาะต้นที่ต้องดูแลพิเศษ</p></div></div>
  <div class="grid g2">
  <form class="card" id="log-form">
    <div class="field"><label>1. บันทึกให้</label>
      <div class="seg" id="scope-seg"><button type="button" data-s="all">${icon('trees')} ทั้งแปลง (${trees.length} ต้น)</button><button type="button" data-s="trees">${icon('tree-deciduous')} เลือกเฉพาะต้น</button></div></div>
    <div class="field" id="tree-pick" hidden><label>เลือกต้น <span class="muted" id="sel-count"></span></label>
      <div class="chips">${trees.map((t) => `<span class="chip chip-tree" data-t="${esc(t.id)}" style="border-color:${STATUS[Calc.statusOfTree(t.id)].color}55">${esc(t.id)}</span>`).join('')}</div></div>
    <div class="field"><label>2. ประเภทกิจกรรม</label>
      <div class="chips" id="type-chips">${Object.entries(ACT_TYPES).map(([k, v]) => `<span class="chip" data-type="${k}" style="--c:${v.color}">${icon(v.icon)} ${v.label}</span>`).join('')}</div></div>
    <div class="field"><label>3. ปุ๋ย / ยา / วัสดุที่ใช้</label><input class="input" name="product" id="product" list="prod-list" placeholder="เช่น ปุ๋ยสูตร 15-15-15" required>
      <datalist id="prod-list"></datalist><div class="chips" id="prod-quick"></div></div>
    <div class="grid g2">
      <div class="field"><label>4. ปริมาณต่อต้น</label><div class="input-group"><input class="input" type="number" step="any" inputmode="decimal" name="amountPerTree" id="amount" placeholder="0">
        <select class="input" name="unit" id="unit">${UNITS.map((u) => `<option>${u}</option>`).join('')}</select></div></div>
      <div class="field"><label>วันที่</label><input class="input" type="date" name="date" value="${todayStr()}" required></div>
    </div>
    <div class="calc-box mb" id="calc-box"></div>
    <div class="field"><label>ค่าใช้จ่ายรวม (บาท)</label><input class="input" type="number" step="any" inputmode="decimal" name="cost" placeholder="0"><small>ระบบจะเฉลี่ยค่าใช้จ่ายให้แต่ละต้นอัตโนมัติ เพื่อสรุปต้นทุนต่อต้น</small></div>
    <div class="field"><label>หมายเหตุ</label><textarea class="input" name="note" placeholder="เช่น ผสมน้ำ 20 ลิตร ฉีดช่วงเย็น"></textarea></div>
    <button class="btn btn-primary btn-lg btn-block" type="submit">${icon('save')} บันทึกกิจกรรม</button>
  </form>
  <div><div class="flex between mb"><h2>ประวัติล่าสุด</h2>
    <select class="input" id="hist-filter" style="width:auto;min-height:48px"><option value="">ทุกประเภท</option>${Object.entries(ACT_TYPES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select></div>
    <div class="list" id="hist"></div></div>
  </div>`;

  const form = $('#log-form');
  const nTrees = () => st.scope === 'all' ? trees.length : st.sel.size;
  const calc = () => {
    const a = num($('#amount').value) || 0;
    $('#calc-box').innerHTML = `${icon('calculator')} ปริมาณที่ต้องใช้ทั้งหมด: <b>${fmtNum(a * nTrees(), 2)} ${esc($('#unit').value)}</b> <span class="muted">(${nTrees()} ต้น × ${fmtNum(a, 2)})</span>`;
    $('#sel-count').textContent = st.scope === 'trees' ? `(เลือกแล้ว ${st.sel.size} ต้น)` : '';
    refreshIcons();
  };
  const setScope = (s) => { st.scope = s; $$('#scope-seg button').forEach((b) => b.classList.toggle('on', b.dataset.s === s)); $('#tree-pick').hidden = s !== 'trees'; calc(); };
  const setType = (k) => {
    st.type = k; $$('#type-chips .chip').forEach((c) => c.classList.toggle('on', c.dataset.type === k));
    const pre = PRODUCT_PRESETS[k] || [];
    $('#prod-list').innerHTML = pre.map((x) => `<option>${esc(x)}</option>`).join('');
    $('#prod-quick').innerHTML = pre.slice(0, 4).map((x) => `<span class="chip btn-sm" style="min-height:42px" data-p="${esc(x)}">${esc(x)}</span>`).join('');
    $$('#prod-quick .chip').forEach((c) => c.onclick = () => { $('#product').value = c.dataset.p; });
    if (k === 'fertilizer') $('#unit').value = 'กก.'; else if (k === 'spray') $('#unit').value = 'กรัม'; else if (k === 'treat') $('#unit').value = 'ซีซี'; else if (k === 'water') $('#unit').value = 'ลิตร'; else if (k === 'prune') $('#unit').value = 'ครั้ง';
    calc();
  };
  $$('#scope-seg button').forEach((b) => b.onclick = () => setScope(b.dataset.s));
  $$('#tree-pick .chip').forEach((c) => {
    c.classList.toggle('on', st.sel.has(c.dataset.t));
    c.onclick = () => { st.sel.has(c.dataset.t) ? st.sel.delete(c.dataset.t) : st.sel.add(c.dataset.t); c.classList.toggle('on'); calc(); };
  });
  $$('#type-chips .chip').forEach((c) => c.onclick = () => setType(c.dataset.type));
  $('#amount').oninput = calc; $('#unit').onchange = calc;
  setScope(st.scope); setType(st.type);
  if (query.product) $('#product').value = query.product;

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (st.scope === 'trees' && !st.sel.size) return toast('กรุณาเลือกต้นอย่างน้อย 1 ต้น', 'warn');
    const f = Object.fromEntries(new FormData(form));
    const rec = {
      id: uid('A-'), date: f.date, scope: st.scope, treeIds: st.scope === 'trees' ? [...st.sel].join(',') : '', type: st.type,
      product: f.product.trim(), amountPerTree: num(f.amountPerTree) ?? '', unit: f.unit,
      totalAmount: (num(f.amountPerTree) || 0) * nTrees(), cost: num(f.cost) ?? '', note: f.note.trim(), createdAt: new Date().toISOString()
    };
    // อัปเดตรอบแจ้งเตือนที่ตรงกันอัตโนมัติ
    const items = [{ sheet: 'Activities', record: rec }];
    Calc.reminders().forEach((r) => {
      if (r.type === rec.type && r.product && rec.product && r.product.trim() === rec.product && (r.scope === 'all' ? rec.scope === 'all' : true) && (!r.lastDone || rec.date > r.lastDone)) {
        const { next, daysLeft, nTrees: _n, totalNeed, ...raw } = r;
        items.push({ sheet: 'Reminders', record: Object.assign(raw, { lastDone: rec.date }) });
      }
    });
    await DS.upsertMany(items).catch(() => { });
    toast(`บันทึก "${rec.product}" ให้ ${nTrees()} ต้นแล้ว` + (items.length > 1 ? ' และอัปเดตรอบแจ้งเตือน' : ''));
    form.reset(); form.date.value = todayStr(); setType(st.type); renderHist();
  };

  const renderHist = () => {
    const ft = $('#hist-filter').value;
    const acts = Calc.activities().filter((a) => !ft || a.type === ft).slice(0, 40);
    $('#hist').innerHTML = acts.length ? acts.map((a) => actRow(a, true)).join('') : emptyHTML('notebook-pen', 'ยังไม่มีบันทึก');
    bindDeleteActivity($('#hist'), renderHist);
    refreshIcons();
  };
  $('#hist-filter').onchange = renderHist;
  renderHist();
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
      <button class="btn btn-primary btn-lg" data-done="${esc(r.id)}">${icon('check')} ทำแล้ว (บันทึกกิจกรรม)</button>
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
    <div class="field"><label>รหัสผ่านสำหรับบันทึกข้อมูล (APP_TOKEN)</label><input class="input" type="password" name="token" value="${esc(c.token)}" autocomplete="off"><small>ต้องตรงกับ APP_TOKEN ใน Script Properties (ถ้ามีการตั้งไว้)</small></div>
    <div class="field"><label>รีเฟรชข้อมูลอัตโนมัติทุก (วินาที)</label><input class="input" type="number" min="5" name="pollSec" value="${esc(c.pollSec)}"></div>
    <div class="field"><label>ชื่อสวน</label><input class="input" name="gardenName" value="${esc(c.gardenName)}"></div>
    <div class="field"><label>ที่อยู่</label><input class="input" name="gardenAddress" value="${esc(c.gardenAddress)}"></div>
    <div class="btn-row"><button type="button" class="btn btn-ghost btn-lg" id="test-conn">${icon('plug-zap')} ทดสอบ</button>
      <button class="btn btn-primary btn-lg">${icon('save')} บันทึกและเชื่อมต่อ</button></div>
    <div id="test-out" class="mt"></div>
  </form>
  <div>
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
        <li>ตั้งค่าโปรเจกต์ › Script Properties: <span class="code">GEMINI_API_KEY</span>, <span class="code">APP_TOKEN</span></li>
        <li><b>การทำให้ใช้งานได้ › เว็บแอป</b> (ดำเนินการในฐานะ: ฉัน, ผู้มีสิทธิ์: ทุกคน)</li>
        <li>คัดลอก URL ที่ลงท้ายด้วย <span class="code">/exec</span> มาวางด้านซ้าย</li>
      </ol>
      <p class="muted">ดูคู่มือละเอียดในไฟล์ README.md ของโปรเจกต์</p></div>
  </div></div>`;

  const form = $('#cfg-form');
  $('#test-conn').onclick = async () => {
    const url = form.apiUrl.value.trim();
    const out = $('#test-out');
    if (!url) { out.innerHTML = `<div class="alert">${icon('info')}<div>ยังไม่ได้ใส่ URL</div></div>`; refreshIcons(); return; }
    out.innerHTML = '<div class="loader"></div>';
    try {
      const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'action=ping', { redirect: 'follow' }).then((x) => x.json());
      if (!r.ok) throw new Error(r.error);
      let tokenMsg = '';
      try { await DS.apiPost('checkToken', { token: form.token.value }, url); tokenMsg = 'รหัสผ่านถูกต้อง ✅'; }
      catch (e) { tokenMsg = 'รหัสผ่านไม่ถูกต้อง ❌ (อ่านข้อมูลได้ แต่บันทึกไม่ได้)'; }
      out.innerHTML = `<div class="alert green">${icon('circle-check')}<div><b>เชื่อมต่อสำเร็จ</b><div>${tokenMsg}</div></div></div>`;
    } catch (e) {
      out.innerHTML = `<div class="alert red">${icon('circle-x')}<div><b>เชื่อมต่อไม่สำเร็จ</b><div>${esc(e.message)} — ตรวจว่า Deploy เป็น Web app และตั้งผู้มีสิทธิ์เข้าถึงเป็น "ทุกคน"</div></div></div>`;
    }
    refreshIcons();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    f.apiUrl = f.apiUrl.trim(); f.pollSec = Math.max(5, +f.pollSec || 15);
    DS.saveConfig(f);
    toast(DS.mode === 'live' ? 'กำลังเชื่อมต่อ Google Sheet...' : 'บันทึกแล้ว (โหมดตัวอย่าง)', 'info');
    await DS.reinit();
    App.render();
  };
  $('#backup').onclick = () => downloadBlob(new Blob([JSON.stringify(DS.data, null, 2)], { type: 'application/json' }), `DurianSmart_backup_${todayStr()}.json`);
  const rd = $('#reset-demo'); if (rd) rd.onclick = async () => { if (await confirmBox('รีเซ็ตข้อมูลตัวอย่างทั้งหมด?', 'รีเซ็ต')) { DS.resetDemo(); await DS.reinit(); App.render(); toast('รีเซ็ตแล้ว'); } };
  const sn = $('#sync-now'); if (sn) sn.onclick = async () => { await DS.flushQueue(); await DS.fetchAll(); toast('ซิงก์เรียบร้อย'); App.render(); };
}
