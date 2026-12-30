/* ===== DurianSmart – Reports & Export ===== */
function pageReports(view, params, query) {
  const now = parseDate(todayStr());
  const st = { kind: query.kind || 'month', y: +query.y || now.getFullYear(), m: query.m !== undefined ? +query.m : now.getMonth() };
  const years = [...new Set([now.getFullYear(), ...DS.data.photos.map((p) => parseDate(p.date).getFullYear()), ...DS.data.activities.map((a) => parseDate(a.date).getFullYear())])].filter((x) => !isNaN(x)).sort((a, b) => b - a);

  view.innerHTML = `
  <div class="page-head no-print"><div><h1>รายงานสรุป</h1><p>รายงานรายเดือน / รายปี พร้อมส่งออก PDF และ Excel</p></div></div>
  <div class="card no-print">
    <div class="seg mb" id="kind-seg"><button data-k="month">${icon('calendar-days')} รายเดือน</button><button data-k="year">${icon('calendar-range')} รายปี</button></div>
    <div class="input-group mb"><select class="input" id="sel-m" style="flex:1">${TH_MONTHS_FULL.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select>
      <select class="input" id="sel-y" style="flex:1">${years.map((y) => `<option value="${y}">พ.ศ. ${y + 543}</option>`).join('')}</select></div>
    <div class="btn-row">
      <button class="btn btn-primary" id="ex-pdf">${icon('file-text')} PDF</button>
      <button class="btn btn-gold" id="ex-share">${icon('share-2')} แชร์ (LINE)</button>
      <button class="btn btn-soft" id="ex-xlsx">${icon('file-spreadsheet')} Excel</button>
      <button class="btn btn-ghost" id="ex-csv">${icon('file-down')} CSV</button>
      <button class="btn btn-ghost" onclick="window.print()">${icon('printer')} พิมพ์</button>
    </div>
  </div>
  <div class="report-paper mt" id="report-paper"></div>`;

  const render = () => {
    Charts.clear();
    $$('#kind-seg button').forEach((b) => b.classList.toggle('on', b.dataset.k === st.kind));
    $('#sel-m').style.display = st.kind === 'month' ? '' : 'none';
    $('#sel-m').value = st.m; $('#sel-y').value = st.y;
    if (st.kind === 'month') renderMonthly(st.y, st.m); else renderYearly(st.y);
    refreshIcons();
  };
  $$('#kind-seg button').forEach((b) => b.onclick = () => { st.kind = b.dataset.k; render(); });
  $('#sel-m').onchange = (e) => { st.m = +e.target.value; render(); };
  $('#sel-y').onchange = (e) => { st.y = +e.target.value; render(); };

  const fname = () => st.kind === 'month' ? `DurianSmart_รายงาน_${TH_MONTHS_FULL[st.m]}_${st.y + 543}` : `DurianSmart_รายงานประจำปี_${st.y + 543}`;
  $('#ex-pdf').onclick = () => exportPDF(fname()).catch((e) => toast(e.message, 'err'));
  $('#ex-share').onclick = () => sharePDF(fname()).catch((e) => toast(e.message, 'err'));
  $('#ex-xlsx').onclick = () => exportXLSX(st, fname()).catch((e) => toast(e.message, 'err'));
  $('#ex-csv').onclick = () => exportCSV(st, fname());
  render();
}

function reportHead(title, sub) {
  return `<div class="report-head"><img src="assets/logo.jpg" alt="">
    <div class="grow"><h1>${esc(title)}</h1><div style="font-size:1.05rem">${esc(DS.cfg.gardenName)} ${esc(DS.cfg.gardenAddress || '')}</div><div class="muted">${esc(sub)}</div></div></div>`;
}
function periodRange(st) {
  if (st.kind === 'month') {
    const s = monthStart(st.y, st.m), e0 = monthEnd(st.y, st.m);
    return { from: s, to: e0 < todayStr() ? e0 : todayStr() };
  }
  const e0 = `${st.y}-12-31`;
  return { from: `${st.y}-01-01`, to: e0 < todayStr() ? e0 : todayStr() };
}
function treeSummaryRows(from, to) {
  const before = addDays(from, -1);
  return Calc.trees().map((t) => {
    const p = Calc.latestAsOf(t.id, to), p0 = Calc.latestAsOf(t.id, before) || Calc.photosOf(t.id).find((x) => x.date >= from && x.date <= to);
    const growth = p && p0 && num(p.height) !== null && num(p0.height) !== null ? +p.height - +p0.height : null;
    const cost = Calc.costOfTree(t.id, from, to);
    return {
      id: t.id, name: t.name, variety: t.variety, status: statusOf(p && p.healthScore), score: p ? num(p.healthScore) : null,
      height: p ? num(p.height) : null, canopy: p ? num(p.canopy) : null, greenness: p ? num(p.greenness) : null,
      growth, scoreDelta: p && p0 ? (num(p.healthScore) || 0) - (num(p0.healthScore) || 0) : null,
      careCost: cost.care, totalCost: Calc.costOfTree(t.id, '0000', to).total, price: num(t.price) || 0,
      issues: Calc.issuesOf(p).map((i) => i.name).join(', ')
    };
  });
}
function kpi(label, value, sub = '', color = 'var(--green-800)') {
  return `<div class="metric"><div class="l">${label}</div><div class="v" style="color:${color}">${value}</div>${sub ? `<div class="d muted">${sub}</div>` : ''}</div>`;
}
const noAnim = { animation: false };

/* ---------- Monthly ---------- */
function renderMonthly(y, m) {
  const { from, to } = periodRange({ kind: 'month', y, m });
  const pm = new Date(y, m - 1, 1), pFrom = monthStart(pm.getFullYear(), pm.getMonth()), pTo = monthEnd(pm.getFullYear(), pm.getMonth());
  const rows = treeSummaryRows(from, to);
  const acts = DS.data.activities.filter((a) => a.date >= from && a.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const counts = Calc.statusCounts(to);
  const avgScore = Calc.avgAsOf('healthScore', to), avgScorePrev = Calc.avgAsOf('healthScore', pTo);
  const growths = rows.filter((r) => r.growth !== null);
  const avgGrowth = growths.length ? growths.reduce((s, r) => s + r.growth, 0) / growths.length : null;
  const totalCost = Calc.spend(from, to).total;
  const expM = expenseBreakdown(from, to);
  const byType = {};
  acts.forEach((a) => { const k = a.type || 'other'; byType[k] = byType[k] || { n: 0, cost: 0, items: new Set() }; byType[k].n++; byType[k].cost += num(a.cost) || 0; byType[k].items.add(a.product); });
  const top = [...growths].sort((a, b) => b.growth - a.growth).slice(0, 5);
  const watch = rows.filter((r) => r.status === 'bad' || r.status === 'warn').sort((a, b) => (a.score || 0) - (b.score || 0)).slice(0, 5);
  const cmp = Calc.trees().map((t) => {
    const imgs = Calc.photosOf(t.id).filter((p) => photoSrc(p) && p.date <= to);
    if (imgs.length < 2) return null;
    const after = imgs[imgs.length - 1];
    const target = addDays(after.date, -30);
    const before = imgs.filter((p) => p !== after).reduce((best, p) => Math.abs(daysBetween(p.date, target)) < Math.abs(daysBetween(best.date, target)) ? p : best, imgs[0]);
    return { t, before, after };
  }).filter(Boolean);
  const lastDay = new Date(y, m + 1, 0).getDate();
  const pts = [...new Set([1, 7, 14, 21, 28, lastDay])];

  $('#report-paper').innerHTML = `
  ${reportHead('รายงานสรุปประจำเดือน ' + TH_MONTHS_FULL[m] + ' ' + (y + 543), `ข้อมูลวันที่ ${fmtDate(from)} - ${fmtDate(to)} · ออกรายงาน ${fmtDate(todayStr())}`)}
  <div class="grid g4">
    ${kpi('คะแนนสุขภาพเฉลี่ย', fmtNum(avgScore), avgScorePrev !== null && avgScore !== null ? `${avgScore >= avgScorePrev ? '▲' : '▼'} ${fmtNum(Math.abs(avgScore - avgScorePrev), 1)} จากเดือนก่อน` : '')}
    ${kpi('โตเฉลี่ยเดือนนี้', avgGrowth === null ? '-' : '+' + fmtNum(avgGrowth, 1) + '<small> ซม.</small>')}
    ${kpi('กิจกรรมการดูแล', fmtNum(acts.length) + '<small> ครั้ง</small>')}
    ${kpi('ค่าใช้จ่ายรวม', fmtNum(totalCost) + '<small> บาท</small>', 'รวมค่าไฟ ค่าน้ำ ค่าแรง ฯลฯ')}
  </div>
  <div class="grid g2 report-section">
    <div><h3>${icon('chart-line')} การเติบโต: เดือนนี้เทียบเดือนก่อน</h3><div class="chart-box"><canvas id="r-line"></canvas></div></div>
    <div><h3>${icon('chart-pie')} สัดส่วนสุขภาพสวน</h3><div class="chart-box"><canvas id="r-pie"></canvas></div></div>
  </div>
  <div class="report-section"><h3>${icon('clipboard-list')} สรุปกิจกรรมการดูแล</h3>
    ${acts.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>ประเภท</th><th class="r">จำนวนครั้ง</th><th>วัสดุที่ใช้</th><th class="r">ค่าใช้จ่าย (บาท)</th></tr></thead><tbody>
    ${Object.entries(byType).map(([k, v]) => `<tr><td>${ACT_TYPES[k]?.label || k}</td><td class="r">${v.n}</td><td>${esc([...v.items].join(', '))}</td><td class="r">${fmtNum(v.cost)}</td></tr>`).join('')}
    <tr><td><b>รวม</b></td><td class="r"><b>${acts.length}</b></td><td></td><td class="r"><b>${fmtNum(totalCost)}</b></td></tr></tbody></table></div>
    <div class="table-wrap mt"><table class="tbl"><thead><tr><th>วันที่</th><th>กิจกรรม</th><th>ต้น</th><th class="r">ปริมาณรวม</th></tr></thead><tbody>
    ${acts.map((a) => `<tr><td>${fmtDate(a.date)}</td><td>${esc(a.product)}</td><td>${a.scope === 'all' ? 'ทั้งแปลง' : esc(a.treeIds)}</td><td class="r">${fmtNum(a.totalAmount, 2)} ${esc(a.unit)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">ไม่มีกิจกรรมในเดือนนี้</p>'}
  </div>
  <div class="report-section"><h3>${icon('wallet')} สรุปรายจ่ายตามหมวด</h3>${expenseTable(expM)}</div>
  <div class="grid g2 report-section">
    <div><h3>${icon('trophy')} 5 อันดับต้นที่โตไวที่สุด</h3><ol class="rank">${top.map((r) => `<li><div class="grow"><b>${esc(r.id)}</b> ${esc(r.variety)}</div><b class="up">+${fmtNum(r.growth, 1)} ซม.</b></li>`).join('') || '<p class="muted">ไม่มีข้อมูล</p>'}</ol></div>
    <div><h3>${icon('triangle-alert')} ต้นที่ต้องเฝ้าระวัง</h3><ol class="rank warn">${watch.map((r) => `<li><div class="grow"><b>${esc(r.id)}</b> <span class="muted">${esc(r.issues || STATUS[r.status].label)}</span></div><b style="color:${STATUS[r.status].color}">${fmtNum(r.score)}</b></li>`).join('') || '<li><div class="grow">ทุกต้นสมบูรณ์ดี 🎉</div></li>'}</ol></div>
  </div>
  <div class="report-section"><h3>${icon('images')} ภาพเปรียบเทียบ 30 วัน</h3>
    ${cmp.length ? `<div class="cmp-grid">${cmp.map((c) => `<div class="cmp"><div class="pair"><img src="${esc(photoSrc(c.before, 500))}"><img src="${esc(photoSrc(c.after, 500))}"></div>
      <div class="cap"><b>${esc(c.t.id)}</b><span>${fmtDate(c.before.date)} → ${fmtDate(c.after.date)}</span></div></div>`).join('')}</div>` : '<p class="muted">ยังมีภาพถ่ายไม่พอสำหรับเปรียบเทียบ (ต้องมีอย่างน้อย 2 ภาพต่อต้น)</p>'}
  </div>
  <div class="report-section"><h3>${icon('table')} สรุปรายต้น</h3>${treeTable(rows, false)}</div>`;

  const series = (yy, mm) => pts.map((d) => {
    const ds = toDateStr(new Date(yy, mm, Math.min(d, new Date(yy, mm + 1, 0).getDate())));
    return ds > todayStr() ? null : Calc.avgAsOf('height', ds);
  });
  Charts.make($('#r-line'), {
    type: 'line',
    data: {
      labels: pts.map((d) => 'วันที่ ' + d),
      datasets: [
        { label: TH_MONTHS_FULL[m], data: series(y, m), borderColor: '#16a34a', backgroundColor: 'rgba(22,163,74,.15)', fill: true, borderWidth: 3.5, tension: .3 },
        { label: TH_MONTHS_FULL[pm.getMonth()] + ' (เดือนก่อน)', data: series(pm.getFullYear(), pm.getMonth()), borderColor: '#94a3b8', borderDash: [6, 5], borderWidth: 2.5, tension: .3 }
      ]
    },
    options: Object.assign({ plugins: { legend: { position: 'bottom' } }, scales: { y: { title: { display: true, text: 'ความสูงเฉลี่ย (ซม.)' } } } }, noAnim)
  });
  pieChart($('#r-pie'), counts);
}

function pieChart(canvas, counts) {
  const keys = ['good', 'warn', 'bad', 'none'].filter((k) => counts[k]);
  Charts.make(canvas, {
    type: 'doughnut',
    data: { labels: keys.map((k) => `${STATUS[k].label} (${counts[k]})`), datasets: [{ data: keys.map((k) => counts[k]), backgroundColor: keys.map((k) => STATUS[k].color), borderWidth: 3, borderColor: '#fff' }] },
    options: Object.assign({ cutout: '55%', plugins: { legend: { position: 'right', labels: { font: { size: 16 } } } } }, noAnim)
  });
}

function expenseTable(b) {
  const rows = Object.entries(b.by).sort((x, y) => y[1] - x[1]);
  if (!rows.length) return '<p class="muted">ไม่มีรายจ่ายในช่วงนี้</p>';
  return `<div class="table-wrap"><table class="tbl"><thead><tr><th>หมวด</th><th class="r">จำนวนเงิน (บาท)</th><th class="r">สัดส่วน</th></tr></thead><tbody>
    ${rows.map(([k, v]) => `<tr><td>${k === '_care' ? CARE_CAT.label : expCat(k).label}</td><td class="r">${fmtNum(v)}</td><td class="r">${Math.round(v / (b.total || 1) * 100)}%</td></tr>`).join('')}
    <tr><td><b>รวม</b></td><td class="r"><b>${fmtNum(b.total)}</b></td><td class="r">100%</td></tr></tbody></table></div>`;
}

function treeTable(rows, yearly) {
  return `<div class="table-wrap"><table class="tbl"><thead><tr><th>รหัส</th><th>สายพันธุ์</th><th>สถานะ</th><th class="r">คะแนน</th><th class="r">สูง (ซม.)</th><th class="r">โต (ซม.)</th>
    ${yearly ? '<th class="r">ราคาต้นพันธุ์</th><th class="r">ค่าดูแลปีนี้</th><th class="r">ต้นทุนสะสม</th>' : '<th class="r">ทรงพุ่ม</th><th class="r">ค่าดูแล (บาท)</th>'}</tr></thead><tbody>
    ${rows.map((r) => `<tr><td><b>${esc(r.id)}</b></td><td>${esc(r.variety)}</td><td><span style="color:${STATUS[r.status].color};font-weight:700">● ${STATUS[r.status].short}</span></td>
      <td class="r">${fmtNum(r.score)}</td><td class="r">${fmtNum(r.height)}</td><td class="r">${r.growth === null ? '-' : '+' + fmtNum(r.growth, 1)}</td>
      ${yearly ? `<td class="r">${fmtNum(r.price)}</td><td class="r">${fmtNum(r.careCost)}</td><td class="r"><b>${fmtNum(r.totalCost)}</b></td>` : `<td class="r">${fmtNum(r.canopy)}</td><td class="r">${fmtNum(r.careCost)}</td>`}</tr>`).join('')}
    ${yearly ? `<tr><td colspan="6"><b>รวมทั้งสวน</b></td><td class="r"><b>${fmtNum(rows.reduce((s, r) => s + r.price, 0))}</b></td><td class="r"><b>${fmtNum(rows.reduce((s, r) => s + r.careCost, 0))}</b></td><td class="r"><b>${fmtNum(rows.reduce((s, r) => s + r.totalCost, 0))}</b></td></tr>` : ''}
  </tbody></table></div>`;
}

/* ---------- Yearly ---------- */
function renderYearly(y) {
  const { from, to } = periodRange({ kind: 'year', y });
  const rows = treeSummaryRows(from, to);
  const months = [];
  for (let m = 0; m < 12; m++) { const e = monthEnd(y, m); if (monthStart(y, m) > todayStr()) break; months.push({ m, end: e < todayStr() ? e : todayStr() }); }
  const avgH = months.map((x) => Calc.avgAsOf('height', x.end));
  const avgS = months.map((x) => Calc.avgAsOf('healthScore', x.end));
  const startH = Calc.avgAsOf('height', addDays(from, -1));
  const monthlyGrowth = avgH.map((v, i) => { const p = i === 0 ? startH : avgH[i - 1]; return v !== null && p !== null ? +(v - p).toFixed(1) : null; });
  const bestM = monthlyGrowth.reduce((b, v, i) => v !== null && (b === -1 || v > monthlyGrowth[b]) ? i : b, -1);
  const photosY = DS.data.photos.filter((p) => p.date >= from && p.date <= to);
  const dis = {};
  photosY.forEach((p) => Calc.issuesOf(p).forEach((i) => {
    const k = i.name; dis[k] = dis[k] || { n: 0, trees: new Set(), months: new Set() };
    dis[k].n++; dis[k].trees.add(p.treeId); dis[k].months.add(parseDate(p.date).getMonth());
  }));
  const acts = DS.data.activities.filter((a) => a.date >= from && a.date <= to);
  const totalCare = Calc.spend(from, to).total;
  const expY = expenseBreakdown(from, to);
  const growths = rows.filter((r) => r.growth !== null);
  const avgGrowth = growths.length ? growths.reduce((s, r) => s + r.growth, 0) / growths.length : null;

  $('#report-paper').innerHTML = `
  ${reportHead('รายงานสรุปประจำปี พ.ศ. ' + (y + 543), `ข้อมูลวันที่ ${fmtDate(from)} - ${fmtDate(to)} · ออกรายงาน ${fmtDate(todayStr())}`)}
  <div class="grid g4">
    ${kpi('คะแนนสุขภาพเฉลี่ย', fmtNum(Calc.avgAsOf('healthScore', to)))}
    ${kpi('โตเฉลี่ยทั้งปี', avgGrowth === null ? '-' : '+' + fmtNum(avgGrowth, 1) + '<small> ซม.</small>')}
    ${kpi('ช่วงแตกยอดดีที่สุด', bestM >= 0 ? TH_MONTHS_FULL[months[bestM].m] : '-', bestM >= 0 ? '+' + fmtNum(monthlyGrowth[bestM], 1) + ' ซม.' : '')}
    ${kpi('ค่าใช้จ่ายรวมทั้งปี', fmtNum(totalCare) + '<small> บาท</small>', 'ดูแลต้น + รายจ่ายเพิ่มเติม')}
  </div>
  <div class="report-section"><h3>${icon('chart-line')} แนวโน้ม 12 เดือน (ความสูงเฉลี่ย / การเติบโตรายเดือน / สุขภาพ)</h3><div class="chart-box"><canvas id="y-trend"></canvas></div></div>
  <div class="report-section"><h3>${icon('chart-column')} เปรียบเทียบการเติบโตทั้ง ${rows.length} ต้น</h3><div class="chart-box" style="height:340px"><canvas id="y-bar"></canvas></div></div>
  <div class="grid g2 report-section">
    <div><h3>${icon('chart-pie')} สุขภาพสวน ณ สิ้นปี</h3><div class="chart-box sm"><canvas id="y-pie"></canvas></div></div>
    <div><h3>${icon('bug')} สถิติโรคและแมลงประจำปี</h3>
      ${Object.keys(dis).length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>โรค/อาการ</th><th class="r">จำนวนต้น</th><th class="r">ตรวจพบ (ครั้ง)</th><th>ช่วงที่พบ</th></tr></thead><tbody>
      ${Object.entries(dis).sort((a, b) => b[1].trees.size - a[1].trees.size).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${v.trees.size}</td><td class="r">${v.n}</td><td>${[...v.months].sort((a, b) => a - b).map((x) => TH_MONTHS[x]).join(', ')}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">ไม่พบโรคหรือแมลงตลอดปี 🎉</p>'}</div>
  </div>
  <div class="report-section"><h3>${icon('wallet')} สรุปรายจ่ายตามหมวดทั้งปี</h3>${expenseTable(expY)}</div>
  <div class="report-section"><h3>${icon('coins')} สรุปต้นทุนสะสมต่อต้น</h3><p class="muted">ค่าดูแลรวมส่วนแบ่งรายจ่ายทั่วไปของสวน (ค่าไฟ ค่าน้ำ ค่าแรง ฯลฯ) เฉลี่ยเท่ากันทุกต้น</p>${treeTable(rows, true)}</div>`;

  Charts.make($('#y-trend'), {
    data: {
      labels: months.map((x) => TH_MONTHS[x.m]),
      datasets: [
        { type: 'line', label: 'ความสูงเฉลี่ย (ซม.)', data: avgH, borderColor: '#16a34a', backgroundColor: '#16a34a', borderWidth: 3.5, tension: .3, yAxisID: 'y' },
        { type: 'line', label: 'คะแนนสุขภาพ', data: avgS, borderColor: '#f5b700', backgroundColor: '#f5b700', borderWidth: 3, tension: .3, yAxisID: 'y2' },
        { type: 'bar', label: 'โตต่อเดือน (ซม.)', data: monthlyGrowth, backgroundColor: monthlyGrowth.map((_, i) => i === bestM ? '#15803d' : 'rgba(22,163,74,.3)'), borderRadius: 8, yAxisID: 'y1' }
      ]
    },
    options: Object.assign({ interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' } },
      scales: { y: { position: 'left', title: { display: true, text: 'สูง (ซม.)' } }, y1: { position: 'right', grid: { drawOnChartArea: false }, title: { display: true, text: 'โต/เดือน' } }, y2: { display: false, min: 0, max: 100 } } }, noAnim)
  });
  Charts.make($('#y-bar'), {
    type: 'bar',
    data: {
      labels: rows.map((r) => r.id),
      datasets: [
        { label: 'โตทั้งปี (ซม.)', data: rows.map((r) => r.growth), backgroundColor: rows.map((r) => STATUS[r.status].color), borderRadius: 8 },
        { label: 'ความสูงปัจจุบัน (ซม.)', data: rows.map((r) => r.height), backgroundColor: 'rgba(148,163,184,.35)', borderRadius: 8 }
      ]
    },
    options: Object.assign({ plugins: { legend: { position: 'bottom' } }, scales: { x: { ticks: { font: { size: 13 } } } } }, noAnim)
  });
  pieChart($('#y-pie'), Calc.statusCounts(to));
}

/* ---------- Export ---------- */
async function buildPDF(filename) {
  toast('กำลังสร้างไฟล์ PDF...', 'info');
  await loadScript(LIBS.pdf);
  const el = $('#report-paper');
  return html2pdf().set({
    margin: [8, 8, 10, 8], filename: filename + '.pdf',
    image: { type: 'jpeg', quality: 0.92 },
    html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', windowWidth: 1100 },
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
    pagebreak: { mode: ['css', 'legacy'], avoid: ['.report-section', '.metric', 'tr', '.cmp'] }
  }).from(el);
}
async function exportPDF(filename) {
  const w = await buildPDF(filename);
  await w.save();
  toast('ดาวน์โหลด PDF แล้ว');
}
async function sharePDF(filename) {
  const w = await buildPDF(filename);
  const blob = await w.outputPdf('blob');
  const file = new File([blob], filename + '.pdf', { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title: filename, text: 'รายงานสวนทุเรียน ' + DS.cfg.gardenName });
  } else {
    downloadBlob(blob, filename + '.pdf');
    toast('อุปกรณ์นี้ไม่รองรับการแชร์ไฟล์ จึงดาวน์โหลดไฟล์ให้แทน (ส่งต่อทาง LINE ได้)', 'warn', 5000);
  }
}
function reportSheets(st) {
  const { from, to } = periodRange(st);
  const rows = treeSummaryRows(from, to).map((r) => ({
    'รหัสต้น': r.id, 'ชื่อ': r.name, 'สายพันธุ์': r.variety, 'สถานะ': STATUS[r.status].label, 'คะแนนสุขภาพ': r.score,
    'ความสูง (ซม.)': r.height, 'ทรงพุ่ม (ซม.)': r.canopy, 'ความเขียว (%)': r.greenness, 'การเติบโตในช่วง (ซม.)': r.growth,
    'ค่าดูแลในช่วง (บาท)': Math.round(r.careCost), 'ราคาต้นพันธุ์': r.price, 'ต้นทุนสะสม (บาท)': Math.round(r.totalCost), 'อาการที่พบ': r.issues
  }));
  const acts = DS.data.activities.filter((a) => a.date >= from && a.date <= to).sort((a, b) => a.date.localeCompare(b.date)).map((a) => ({
    'วันที่': a.date, 'ประเภท': ACT_TYPES[a.type]?.label || a.type, 'วัสดุ': a.product, 'ขอบเขต': a.scope === 'all' ? 'ทั้งแปลง' : a.treeIds,
    'ปริมาณ/ต้น': num(a.amountPerTree), 'หน่วย': a.unit, 'ปริมาณรวม': num(a.totalAmount), 'ค่าใช้จ่าย (บาท)': num(a.cost), 'หมายเหตุ': a.note
  }));
  const meas = DS.data.photos.filter((p) => p.date >= from && p.date <= to).sort((a, b) => a.date.localeCompare(b.date) || a.treeId.localeCompare(b.treeId)).map((p) => ({
    'วันที่': p.date, 'รหัสต้น': p.treeId, 'คะแนนสุขภาพ': num(p.healthScore), 'สถานะ': STATUS[statusOf(p.healthScore)].label, 'ความสูง (ซม.)': num(p.height),
    'ทรงพุ่ม (ซม.)': num(p.canopy), 'ความเขียว (%)': num(p.greenness), 'อาการ': Calc.issuesOf(p).map((i) => i.name).join(', '), 'สรุป': p.summary, 'ลิงก์รูป': p.fileId ? photoSrc(p, 1600) : ''
  }));
  const exps = (DS.data.expenses || []).filter((x) => x.date >= from && x.date <= to).sort((a, b) => String(a.date).localeCompare(String(b.date))).map((x) => ({
    'วันที่': x.date, 'หมวด': expCat(x.category).label, 'รายการ': x.item, 'ปริมาณ': num(x.qty), 'หน่วย': x.unit, 'จำนวนเงิน (บาท)': num(x.cost), 'ประจำเดือน': isTrue(x.recurring) ? 'ใช่' : '', 'หมายเหตุ': x.note
  }));
  return { from, to, rows, acts, meas, exps };
}
async function exportXLSX(st, filename) {
  await loadScript(LIBS.xlsx);
  const { rows, acts, meas, exps } = reportSheets(st);
  const wb = XLSX.utils.book_new();
  const add = (data, name) => { const ws = XLSX.utils.json_to_sheet(data.length ? data : [{ 'ข้อมูล': 'ไม่มีข้อมูล' }]); ws['!cols'] = Object.keys(data[0] || { a: 1 }).map(() => ({ wch: 18 })); XLSX.utils.book_append_sheet(wb, ws, name); };
  add(rows, 'สรุปรายต้น'); add(acts, 'กิจกรรม'); add(exps, 'รายจ่าย'); add(meas, 'ผลตรวจ');
  XLSX.writeFile(wb, filename + '.xlsx');
  toast('ดาวน์โหลด Excel แล้ว');
}
function exportCSV(st, filename) {
  const { rows } = reportSheets(st);
  if (!rows.length) return toast('ไม่มีข้อมูล', 'warn');
  const keys = Object.keys(rows[0]);
  const csv = [keys.join(','), ...rows.map((r) => keys.map((k) => `"${String(r[k] ?? '').replace(/"/g, '""')}"`).join(','))].join('\r\n');
  downloadBlob(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), filename + '.csv');
  toast('ดาวน์โหลด CSV แล้ว');
}
