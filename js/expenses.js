/* ===== DurianSmart – รายจ่ายเพิ่มเติม (ค่าปุ๋ย ค่ายา ค่าไฟ ค่าน้ำ ค่าแรง ฯลฯ) =====
 * เก็บในชีต Expenses: id, date, category, item, qty, unit, cost, recurring, note
 * ยอดรวมทุกหน้า = รายจ่ายเพิ่มเติม + ค่าใช้จ่ายที่กรอกในบันทึกการดูแล
 */
const EXP_CATS = {
  fertilizer: { label: 'ค่าปุ๋ย', icon: 'sprout', color: '#16a34a', items: ['ปุ๋ยสูตร 15-15-15', 'ปุ๋ยอินทรีย์', 'ปุ๋ยคอก', 'ปุ๋ยสูตร 8-24-24', 'ปุ๋ยสูตร 13-13-21', 'ปุ๋ยทางใบ'], units: ['กระสอบ', 'กก.'] },
  pesticide: { label: 'ค่ายา / สารเคมี', icon: 'flask-conical', color: '#dc2626', items: ['ไตรโคเดอร์มา', 'ยากันเชื้อรา', 'ยาฆ่าแมลง', 'ยาฆ่าหญ้า', 'ฮอร์โมน / อาหารเสริม', 'สารจับใบ'], units: ['ขวด', 'ลิตร', 'ซอง', 'กก.'] },
  electricity: { label: 'ค่าไฟ (รายเดือน)', icon: 'zap', color: '#f59e0b', items: ['ค่าไฟปั๊มน้ำ', 'ค่าไฟบ้านสวน'], units: ['หน่วย'], monthly: true },
  water: { label: 'ค่าน้ำ (รายเดือน)', icon: 'droplets', color: '#2563eb', items: ['ค่าน้ำประปา', 'ค่าน้ำชลประทาน', 'ซื้อน้ำรถบรรทุก'], units: ['ลบ.ม.'], monthly: true },
  labor: { label: 'ค่าแรงงาน', icon: 'users', color: '#7c3aed', items: ['ค่าจ้างตัดหญ้า', 'ค่าจ้างใส่ปุ๋ย', 'ค่าจ้างฉีดยา', 'ค่าจ้างตัดแต่งกิ่ง', 'ค่าแรงรายเดือน'], units: ['วัน', 'คน'] },
  fuel: { label: 'ค่าน้ำมัน', icon: 'fuel', color: '#ea580c', items: ['น้ำมันเครื่องตัดหญ้า', 'น้ำมันเครื่องพ่นยา', 'น้ำมันรถ', 'น้ำมันปั๊มน้ำ'], units: ['ลิตร'] },
  equipment: { label: 'อุปกรณ์ / ซ่อมบำรุง', icon: 'wrench', color: '#475569', items: ['สายยาง / ท่อน้ำ', 'หัวสปริงเกอร์', 'เครื่องมือเกษตร', 'ซ่อมเครื่องยนต์', 'ตาข่าย / สแลน'], units: ['ชิ้น', 'ม้วน', 'ชุด'] },
  other: { label: 'อื่นๆ', icon: 'receipt', color: '#64748b', items: ['ค่าขนส่ง', 'ค่าเช่าที่', 'ภาษี / ค่าธรรมเนียม', 'ค่าโทรศัพท์ / อินเทอร์เน็ต'], units: ['ครั้ง'] }
};
const CARE_CAT = { label: 'จากบันทึกการดูแล', icon: 'notebook-pen', color: '#0d9488' };
const expCat = (k) => EXP_CATS[k] || EXP_CATS.other;
const isTrue = (v) => v === true || String(v).toUpperCase() === 'TRUE';

/* สรุปรายจ่ายตามหมวดในช่วงวันที่ (รวมค่าใช้จ่ายจากบันทึกการดูแล) */
function expenseBreakdown(from, to) {
  const inR = (d) => String(d) >= from && String(d) <= to;
  const by = {};
  (DS.data.expenses || []).filter((x) => inR(x.date)).forEach((x) => { const k = EXP_CATS[x.category] ? x.category : 'other'; by[k] = (by[k] || 0) + (num(x.cost) || 0); });
  const care = DS.data.activities.filter((a) => inR(a.date)).reduce((s, a) => s + (num(a.cost) || 0), 0);
  if (care) by._care = care;
  const total = Object.values(by).reduce((a, b) => a + b, 0);
  return { by, total };
}

function pageExpenses(view, params, query) {
  const now = parseDate(todayStr());
  const st = { y: +query.y || now.getFullYear(), m: query.m !== undefined ? +query.m : now.getMonth(), cat: '' };

  const render = () => {
    Charts.clear();
    const from = monthStart(st.y, st.m), to = monthEnd(st.y, st.m);
    const pm = new Date(st.y, st.m - 1, 1);
    const cur = expenseBreakdown(from, to), prev = expenseBreakdown(monthStart(pm.getFullYear(), pm.getMonth()), monthEnd(pm.getFullYear(), pm.getMonth()));
    const year = expenseBreakdown(`${st.y}-01-01`, `${st.y}-12-31`);
    const nT = Calc.trees().length || 1;
    const diff = cur.total - prev.total;
    const list = Calc.expenses().filter((x) => String(x.date) >= from && String(x.date) <= to && (!st.cat || x.category === st.cat));
    const isNow = st.y === now.getFullYear() && st.m === now.getMonth();
    // บิลประจำเดือนที่ยังไม่บันทึกในเดือนนี้ (ดูจาก 3 เดือนก่อนหน้า)
    const back = monthStart(new Date(st.y, st.m - 3, 1).getFullYear(), new Date(st.y, st.m - 3, 1).getMonth());
    const curKeys = new Set((DS.data.expenses || []).filter((x) => String(x.date) >= from && String(x.date) <= to).map((x) => x.category + '|' + String(x.item).trim()));
    const pending = {};
    Calc.expenses().filter((x) => isTrue(x.recurring) && String(x.date) >= back && String(x.date) < from).forEach((x) => {
      const k = x.category + '|' + String(x.item).trim();
      if (!curKeys.has(k) && !pending[k]) pending[k] = x;
    });
    const pend = Object.values(pending);
    const rows = Object.entries(cur.by).sort((a, b) => b[1] - a[1]);

    view.innerHTML = `
    <div class="page-head"><div><h1>รายจ่ายของสวน</h1><p>ค่าปุ๋ย ค่ายา ค่าไฟ ค่าน้ำ ค่าแรง และอื่นๆ · สรุปรายเดือน</p></div>
      <button class="btn btn-gold btn-lg" id="exp-add">${icon('plus')} เพิ่มรายจ่าย</button></div>
    <div class="month-nav card">
      <button class="icon-btn" id="m-prev" aria-label="เดือนก่อน">${icon('chevron-left')}</button>
      <div class="grow" style="text-align:center"><b>${TH_MONTHS_FULL[st.m]} ${st.y + 543}</b>${isNow ? '<small class="muted"> · เดือนนี้</small>' : ''}</div>
      <button class="icon-btn" id="m-next" aria-label="เดือนถัดไป" ${isNow ? 'disabled' : ''}>${icon('chevron-right')}</button>
    </div>
    <div class="grid g4 mt">
      <div class="metric"><div class="l">${icon('calendar-days')} รวมเดือนนี้</div><div class="v">${fmtNum(cur.total)}<small> บาท</small></div>
        ${prev.total || cur.total ? `<div class="d ${diff > 0 ? 'down' : 'up'}">${diff > 0 ? '▲' : '▼'} ${fmtNum(Math.abs(diff))} จากเดือนก่อน</div>` : ''}</div>
      <div class="metric"><div class="l">${icon('receipt')} รายจ่ายเพิ่มเติม</div><div class="v">${fmtNum(cur.total - (cur.by._care || 0))}<small> บาท</small></div><div class="d muted">ดูแลต้น ${fmtNum(cur.by._care || 0)} บาท</div></div>
      <div class="metric"><div class="l">${icon('calendar-range')} ทั้งปี ${st.y + 543}</div><div class="v">${fmtNum(year.total)}<small> บาท</small></div></div>
      <div class="metric"><div class="l">${icon('tree-deciduous')} เฉลี่ยต่อต้น/เดือน</div><div class="v">${fmtNum(cur.total / nT)}<small> บาท</small></div></div>
    </div>

    <div class="section-title"><h2>${icon('zap')} บันทึกด่วน</h2></div>
    <div class="exp-tiles">${Object.entries(EXP_CATS).map(([k, c]) => `<button class="exp-tile" data-quick="${k}" style="--c:${c.color}">${icon(c.icon)}<b>${c.label}</b></button>`).join('')}</div>

    ${pend.length ? `<div class="section-title"><h2>${icon('calendar-clock')} บิลประจำเดือนที่ยังไม่บันทึก</h2></div>
    <div class="list">${pend.map((x, i) => { const c = expCat(x.category); return `<div class="row-item">
      <div class="ic" style="background:${c.color}1a;color:${c.color}">${icon(c.icon)}</div>
      <div class="body"><b>${esc(x.item || c.label)}</b><small>ครั้งก่อน ${fmtDate(x.date)} · ${fmtNum(x.cost)} บาท</small></div>
      <div class="end"><button class="btn btn-sm btn-primary" data-pend="${i}">${icon('plus')} บันทึกเดือนนี้</button></div></div>`; }).join('')}</div>` : ''}

    <div class="grid g2 mt2">
      <div class="card"><div class="card-title">${icon('chart-pie')} แยกตามหมวด</div>
        ${rows.length ? `<div class="exp-bars">${rows.map(([k, v]) => { const c = k === '_care' ? CARE_CAT : expCat(k); return `<div class="exp-bar">
          <div class="flex between"><span>${icon(c.icon)} ${c.label}</span><b>${fmtNum(v)} ฿ <small class="muted">${Math.round(v / (cur.total || 1) * 100)}%</small></b></div>
          <div class="progress"><div style="width:${v / (rows[0][1] || 1) * 100}%;background:${c.color}"></div></div></div>`; }).join('')}</div>`
          : '<p class="muted">ยังไม่มีรายจ่ายในเดือนนี้</p>'}</div>
      <div class="card"><div class="card-title">${icon('chart-column')} 12 เดือนล่าสุด</div><div class="chart-box"><canvas id="ch-exp12"></canvas></div></div>
    </div>

    <div class="section-title"><h2>${icon('list')} รายการเดือนนี้</h2></div>
    <div class="chips mb">${[['', 'ทั้งหมด'], ...Object.entries(EXP_CATS).map(([k, c]) => [k, c.label])].map(([k, l]) => `<button class="chip ${st.cat === k ? 'on' : ''}" data-cat="${k}">${l}</button>`).join('')}</div>
    <div class="list">${list.length ? list.map((x) => { const c = expCat(x.category); return `<div class="row-item">
      <div class="ic" style="background:${c.color}1a;color:${c.color}">${icon(c.icon)}</div>
      <div class="body"><b>${esc(x.item || c.label)}</b>
        <small>${fmtDate(x.date)} · ${c.label}${num(x.qty) ? ` · ${fmtNum(x.qty, 2)} ${esc(x.unit || '')}` : ''}${isTrue(x.recurring) ? ' · 🔁 ประจำเดือน' : ''}</small>
        ${x.note ? `<small>📝 ${esc(x.note)}</small>` : ''}</div>
      <div class="end"><b>${fmtNum(x.cost)}</b><small class="muted">บาท</small>
        <button class="btn btn-sm btn-soft" data-edit="${esc(x.id)}" aria-label="แก้ไข">${icon('pencil')}</button>
        <button class="btn btn-sm btn-ghost" data-del="${esc(x.id)}" aria-label="ลบ">${icon('trash-2')}</button></div></div>`; }).join('')
      : emptyHTML('receipt', st.cat ? 'ไม่มีรายการในหมวดนี้' : 'ยังไม่มีรายจ่ายเพิ่มเติมในเดือนนี้', 'กด "เพิ่มรายจ่าย" หรือแตะหมวดในบันทึกด่วน')}</div>
    ${cur.by._care ? `<p class="muted mt">ค่าใช้จ่ายจากบันทึกการดูแล ${fmtNum(cur.by._care)} บาท ดู/แก้ไขได้ที่ <a href="#/log?tab=hist">บันทึก › ดู / แก้ไข</a></p>` : ''}`;

    const dfl = isNow ? todayStr() : to;
    $('#exp-add').onclick = () => expenseForm(null, { date: dfl }, render);
    $('#m-prev').onclick = () => { const d = new Date(st.y, st.m - 1, 1); st.y = d.getFullYear(); st.m = d.getMonth(); render(); };
    $('#m-next').onclick = () => { const d = new Date(st.y, st.m + 1, 1); st.y = d.getFullYear(); st.m = d.getMonth(); render(); };
    $$('[data-quick]', view).forEach((b) => b.onclick = () => expenseForm(null, { category: b.dataset.quick, date: dfl }, render));
    $$('[data-pend]', view).forEach((b) => b.onclick = () => { const x = pend[+b.dataset.pend]; expenseForm(null, { category: x.category, item: x.item, cost: x.cost, unit: x.unit, recurring: true, date: dfl }, render); });
    $$('[data-cat]', view).forEach((b) => b.onclick = () => { st.cat = b.dataset.cat; render(); });
    $$('[data-edit]', view).forEach((b) => b.onclick = () => expenseForm(DS.data.expenses.find((x) => String(x.id) === b.dataset.edit), null, render));
    $$('[data-del]', view).forEach((b) => b.onclick = async () => {
      if (!(await confirmBox('ลบรายจ่ายนี้?', 'ลบ'))) return;
      await DS.remove('Expenses', b.dataset.del).catch(() => { }); toast('ลบแล้ว'); render();
    });
    refreshIcons();

    // กราฟ 12 เดือน: รายจ่ายเพิ่มเติม + ค่าดูแล
    const ms = [];
    for (let i = 11; i >= 0; i--) { const d = new Date(st.y, st.m - i, 1); ms.push({ label: TH_MONTHS[d.getMonth()], ...expenseBreakdown(monthStart(d.getFullYear(), d.getMonth()), monthEnd(d.getFullYear(), d.getMonth())) }); }
    Charts.make($('#ch-exp12'), {
      type: 'bar',
      data: {
        labels: ms.map((x) => x.label),
        datasets: [
          { label: 'รายจ่ายเพิ่มเติม', data: ms.map((x) => x.total - (x.by._care || 0)), backgroundColor: '#f5b700', borderRadius: 6, stack: 's' },
          { label: 'จากบันทึกการดูแล', data: ms.map((x) => x.by._care || 0), backgroundColor: 'rgba(13,148,136,.6)', borderRadius: 6, stack: 's' }
        ]
      },
      options: { plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true }, y: { stacked: true, title: { display: true, text: 'บาท' } } } }
    });
  };
  render();
}

/* ฟอร์มเพิ่ม/แก้ไขรายจ่าย */
function expenseForm(x, pre, after) {
  const isNew = !x;
  const r = x ? Object.assign({}, x) : Object.assign({ id: uid('E-'), date: todayStr(), category: 'fertilizer', item: '', qty: '', unit: '', cost: '', recurring: false, note: '' }, pre || {});
  if (isNew && pre && pre.category && pre.recurring === undefined) r.recurring = !!expCat(pre.category).monthly;
  let cat = EXP_CATS[r.category] ? r.category : 'other';
  const m = openModal(`<h2>${isNew ? 'เพิ่มรายจ่าย' : 'แก้ไขรายจ่าย'}</h2>
  <form id="exp-form">
    <div class="field"><label>หมวด</label><div class="exp-tiles sm" id="ef-cats">${Object.entries(EXP_CATS).map(([k, c]) => `<button type="button" class="exp-tile ${k === cat ? 'on' : ''}" data-c="${k}" style="--c:${c.color}">${icon(c.icon)}<b>${c.label}</b></button>`).join('')}</div></div>
    <div class="field"><label>รายการ</label><input class="input input-xl" name="item" value="${esc(r.item)}" placeholder="เช่น ปุ๋ยสูตร 15-15-15" required>
      <div class="chips" id="ef-items"></div></div>
    <div class="field"><label>จำนวนเงิน (บาท)</label><input class="input input-xl" name="cost" type="number" step="any" inputmode="decimal" min="0" value="${esc(num(r.cost) ?? '')}" placeholder="0" required></div>
    <div class="grid g2">
      <div class="field"><label>ปริมาณ <span class="muted">· ไม่ใส่ก็ได้</span></label><div class="input-group"><input class="input" name="qty" type="number" step="any" inputmode="decimal" value="${esc(num(r.qty) ?? '')}"><input class="input" name="unit" list="ef-units" value="${esc(r.unit || '')}" placeholder="หน่วย" style="flex:0 0 120px"></div>
        <datalist id="ef-units"></datalist></div>
      <div class="field"><label>วันที่จ่าย</label><input class="input" type="date" name="date" value="${esc(r.date)}" required></div>
    </div>
    <label class="flex mb" style="font-weight:700"><input type="checkbox" name="recurring" ${isTrue(r.recurring) ? 'checked' : ''} style="width:26px;height:26px"> 🔁 เป็นรายจ่ายประจำเดือน (เตือนให้บันทึกทุกเดือน)</label>
    <div class="field"><label>หมายเหตุ <span class="muted">· ไม่ใส่ก็ได้</span></label><input class="input" name="note" value="${esc(r.note || '')}" placeholder="เช่น ร้านที่ซื้อ / เลขที่บิล"></div>
    <div class="btn-row">${isNew ? '' : `<button type="button" class="btn btn-danger btn-lg" id="ef-del">${icon('trash-2')} ลบ</button>`}
      <button class="btn btn-primary btn-lg">${icon('save')} บันทึก</button></div>
  </form>`);
  const form = $('#exp-form', m.el);
  const setCat = (k, user) => {
    cat = k;
    $$('#ef-cats .exp-tile', m.el).forEach((b) => b.classList.toggle('on', b.dataset.c === k));
    const c = expCat(k);
    $('#ef-items', m.el).innerHTML = c.items.map((it) => `<button type="button" class="chip ${form.item.value === it ? 'on' : ''}" data-it="${esc(it)}">${esc(it)}</button>`).join('');
    $('#ef-units', m.el).innerHTML = c.units.map((u) => `<option>${esc(u)}</option>`).join('');
    $$('[data-it]', m.el).forEach((b) => b.onclick = () => { form.item.value = b.dataset.it; $$('[data-it]', m.el).forEach((z) => z.classList.toggle('on', z === b)); });
    if (user) form.recurring.checked = !!c.monthly;
  };
  $$('#ef-cats .exp-tile', m.el).forEach((b) => b.onclick = () => setCat(b.dataset.c, true));
  setCat(cat, false);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const rec = Object.assign({}, r, {
      date: f.date || todayStr(), category: cat, item: f.item.trim(), qty: num(f.qty) ?? '', unit: f.unit.trim(),
      cost: num(f.cost) ?? 0, recurring: !!f.recurring, note: f.note.trim(), createdAt: r.createdAt || new Date().toISOString()
    });
    m.close();
    await DS.upsert('Expenses', rec).catch(() => { });
    toast(`บันทึก${expCat(cat).label} ${fmtNum(rec.cost)} บาท แล้ว`);
    after ? after() : App.render();
  };
  const d = $('#ef-del', m.el);
  if (d) d.onclick = async () => {
    if (!(await confirmBox('ลบรายจ่ายนี้?', 'ลบ'))) return;
    m.close(); await DS.remove('Expenses', r.id).catch(() => { }); toast('ลบแล้ว'); after ? after() : App.render();
  };
}
