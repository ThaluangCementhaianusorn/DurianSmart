/* ===== DurianSmart – Camera (Ghost Overlay) + AI Vision ===== */
const Cam = {
  stream: null,
  stop() { if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; } }
};

function pageCamera(view, params) {
  const id = params[0] ? decodeURIComponent(params[0]) : null;
  const tree = id && Calc.tree(id);
  if (!tree) return cameraPickTree(view);
  const prevImg = Calc.latestPhotoWithImage(id);
  const prev = Calc.latest(id);

  view.innerHTML = `
  <div class="page-head"><div class="flex"><a class="icon-btn" style="background:#fff;color:var(--green-800);box-shadow:var(--shadow)" href="#/tree/${esc(id)}">${icon('chevron-left')}</a>
    <div><h1>ถ่ายรูป ${esc(id)}</h1><p>${prevImg ? 'จัดภาพให้ตรงกับเงาภาพเดิม (Ghost Overlay) เพื่อมุมและระยะเดิม' : 'ภาพแรกของต้นนี้ — จำตำแหน่งยืนถ่ายไว้สำหรับครั้งต่อไป'}</p></div></div>
    <a class="btn btn-ghost" href="#/camera">${icon('repeat')} เปลี่ยนต้น</a></div>
  <div class="grid g2">
    <div>
      <div class="cam-stage" id="stage">
        <video id="video" playsinline autoplay muted></video>
        ${prevImg ? `<img class="ghost" id="ghost" src="${esc(photoSrc(prevImg, 1200))}" style="opacity:.35" alt="">` : ''}
        <div class="guides"></div>
        <div class="cam-top"><span class="cam-tag">${esc(id)} · ${esc(tree.name)}</span>${prevImg ? `<span class="cam-tag">เงาภาพ ${fmtDate(prevImg.date)}</span>` : ''}</div>
        <div id="cam-msg" style="position:absolute;inset:0;display:grid;place-items:center;color:#fff;text-align:center;padding:20px"></div>
      </div>
      ${prevImg ? `<div class="flex mt"><span class="label">${icon('ghost')} ความเข้มเงา</span><input type="range" class="range grow" id="ghost-op" min="0" max="80" value="35"></div>` : ''}
      <div class="cam-controls">
        <label class="round-btn" title="เลือกรูปในเครื่อง">${icon('images')}<input type="file" accept="image/*" class="file-in" hidden></label>
        <button class="shutter" id="shutter" aria-label="ถ่ายรูป"></button>
        <button class="round-btn" id="flip" title="สลับกล้อง">${icon('switch-camera')}</button>
      </div>
      <label class="btn btn-gold btn-lg btn-block">${icon('images')} เลือกรูปในเครื่อง (อัลบั้ม/แกลเลอรี)<input type="file" accept="image/*" class="file-in" hidden></label>
    </div>
    <div class="card" id="cam-side">
      <div class="card-title">${icon('info')} ข้อมูลครั้งก่อน</div>
      ${prev ? `<div class="grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="metric"><div class="l">สูง</div><div class="v">${fmtNum(prev.height)}<small> ซม.</small></div></div>
        <div class="metric"><div class="l">ทรงพุ่ม</div><div class="v">${fmtNum(prev.canopy)}<small> ซม.</small></div></div>
        <div class="metric"><div class="l">คะแนน</div><div class="v" style="color:${STATUS[statusOf(prev.healthScore)].color}">${fmtNum(prev.healthScore)}</div></div></div>
        <p class="muted mt">ตรวจเมื่อ ${fmtDate(prev.date, true)}</p>` : '<p class="muted">ยังไม่มีข้อมูลการตรวจ</p>'}
      <div class="alert mt">${icon('lightbulb')}<div><b>เคล็ดลับการถ่าย</b><div>ยืนจุดเดิม ถือกล้องระดับเดิม ให้ทั้งต้นอยู่ในกรอบ ถ่ายช่วงเช้าหรือเย็นที่แสงไม่จ้า หากมีไม้วัดหรือเสาติด QR ให้อยู่ในภาพด้วยเพื่อเทียบขนาด</div></div></div>
    </div>
  </div>`;

  const video = $('#video'), msg = $('#cam-msg');
  let facing = 'environment';
  const start = async () => {
    Cam.stop();
    if (!navigator.mediaDevices?.getUserMedia) { msg.innerHTML = `<div>${icon('camera-off')}<p>เบราว์เซอร์นี้ไม่รองรับกล้องสด<br>กดปุ่ม "เลือกรูป" ด้านล่างแทน</p></div>`; refreshIcons(); return; }
    try {
      Cam.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      video.srcObject = Cam.stream; msg.innerHTML = '';
    } catch (e) {
      msg.innerHTML = `<div>${icon('camera-off')}<p style="font-size:1.05rem">เปิดกล้องไม่ได้ (${esc(e.name || e.message)})<br>อนุญาตการใช้กล้องในเบราว์เซอร์ หรือกด "เลือกรูป"</p></div>`; refreshIcons();
    }
  };
  start();
  const go = $('#ghost-op'); if (go) go.oninput = () => $('#ghost').style.opacity = go.value / 100;
  $('#flip').onclick = () => { facing = facing === 'environment' ? 'user' : 'environment'; start(); };
  $('#shutter').onclick = () => {
    if (!Cam.stream || !video.videoWidth) return toast('กล้องยังไม่พร้อม ใช้ปุ่มเลือกรูปแทน', 'warn');
    const canvas = drawToCanvas(video, 1280);
    Cam.stop();
    analyzeFlow(view, tree, canvas, prev);
  };
  $$('.file-in').forEach((inp) => inp.onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    let img;
    try { img = await fileToImage(f); } catch (err) { return toast('เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น', 'warn'); }
    const canvas = drawToCanvas(img, 1280);
    Cam.stop();
    analyzeFlow(view, tree, canvas, prev);
  });
}

function cameraPickTree(view) {
  const trees = Calc.trees();
  view.innerHTML = `<div class="page-head"><div><h1>ถ่ายรูป + AI วิเคราะห์</h1><p>เลือกต้นที่ต้องการถ่าย หรือสแกน QR ที่ติดไว้ที่ต้น</p></div>
    <button class="btn btn-gold btn-lg" onclick="App.scan()">${icon('scan-line')} สแกน QR</button></div>
    <div class="tree-grid">${trees.map((t) => {
      const st = Calc.statusOfTree(t.id), p = Calc.latest(t.id);
      const days = p ? daysBetween(p.date, todayStr()) : null;
      return `<a class="tree-card" href="#/camera/${esc(t.id)}"><div class="thumb">${thumbHTML(Calc.latestPhotoWithImage(t.id), t.id)}${badge(st)}</div>
      <div class="info"><span class="tid">${esc(t.id)}</span><div class="meta">${days === null ? 'ยังไม่เคยถ่าย' : 'ถ่ายล่าสุด ' + (days === 0 ? 'วันนี้' : days + ' วันก่อน')}</div></div></a>`;
    }).join('')}</div>`;
}

async function analyzeFlow(view, tree, canvas, prev) {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  view.innerHTML = `
  <div class="page-head"><div><h1>ผลวิเคราะห์ ${esc(tree.id)}</h1><p>ลากเส้นให้ตรงกับต้น แล้วกดบันทึก</p></div></div>
  <div class="grid g2">
    <div><div class="cam-stage mk-stage" id="mk-stage" style="aspect-ratio:auto;max-height:none"><img src="${dataUrl}" style="width:100%;display:block" alt="" draggable="false"><div class="scan-line" id="scanline"></div></div>
      <div class="alert mt" id="mk-help" hidden>${icon('move')}<div><b>ลากเส้นให้ตรงกับต้นทุเรียน</b><div>เส้นเขียว = ยอดต้น · เส้นน้ำตาล = โคนต้น (พื้นดิน) · เส้นเหลือง = ขอบทรงพุ่มซ้าย/ขวา</div></div></div>
      <div class="mk-live" id="mk-live"></div>
      <div class="btn-row mt"><a class="btn btn-ghost btn-lg" href="#/camera/${esc(tree.id)}">${icon('rotate-ccw')} ถ่ายใหม่</a></div></div>
    <div class="card ai-result" id="ai-box"><div style="text-align:center;padding:30px 0"><div class="loader"></div><h3>กำลังวิเคราะห์ภาพ...</h3><p class="muted">วัดทรงต้น เทียบกับภาพครั้งก่อน ตรวจสีใบ</p></div></div>
  </div>`;
  refreshIcons();

  const cl = Vision.classify(canvas);
  const refP = Vision.reference(tree.id).catch(() => ({ ref: null, marks: null }));
  const context = {
    tree: { id: tree.id, variety: tree.variety, plantDate: tree.plantDate, age: treeAge(tree.plantDate) },
    previous: prev ? { date: prev.date, heightCm: prev.height, canopyCm: prev.canopy, healthScore: prev.healthScore, issues: Calc.issuesOf(prev) } : null,
    activities: Calc.activitiesOf(tree.id).slice(0, 10).map((a) => ({ date: a.date, type: ACT_TYPES[a.type]?.label, product: a.product, amount: a.amountPerTree + ' ' + a.unit }))
  };
  // AI ออนไลน์ (ถ้ามีคีย์ที่ใช้ได้) – ถ้าเคยล้มเหลวเพราะคีย์ จะข้ามไป 12 ชม. ให้เร็วขึ้น
  let ai = null, source = 'local';
  const aiOff = +localStorage.getItem('ds_ai_off') || 0;
  if (DS.mode === 'live' && Date.now() - aiOff > 12 * 3600e3) {
    try {
      ai = await DS.analyzeRemote(dataUrl, context);
      source = 'ai';
      localStorage.removeItem('ds_ai_off');
    } catch (e) {
      if (/NO_AI_KEY|free tier|billing|suspended|API key|403|400/i.test(e.message)) localStorage.setItem('ds_ai_off', Date.now());
    }
  }
  const refInfo = await refP;
  const $sl = $('#scanline'); if ($sl) $sl.remove();
  if (!$('#ai-box')) return; // ผู้ใช้เปลี่ยนหน้าไปแล้ว

  const mk = Vision.autoMarks(cl, refInfo.marks);
  let stats = Vision.colorStats(cl, mk);
  let est = Vision.estimate(tree, mk, refInfo);
  const rep = Vision.report(stats, est, refInfo);
  const r = ai ? {
    height: num(ai.heightCm), canopy: num(ai.canopyCm), greenness: num(ai.greenness) ?? stats.greenness,
    healthScore: num(ai.healthScore) ?? stats.healthScore, issues: Array.isArray(ai.issues) ? ai.issues : [],
    summary: ai.summary || '', advice: (ai.recommendations || []).join('\n'), isDurian: ai.isDurian !== false
  } : {
    height: est.height, canopy: est.canopy, greenness: stats.greenness, healthScore: stats.healthScore,
    issues: rep.issues, summary: rep.summary, advice: rep.advice, isDurian: true
  };
  const st = statusOf(r.healthScore);
  const methodTxt = { compare: 'เทียบขนาดกับภาพครั้งก่อนที่ถ่ายจุดเดิม', prev: 'ใช้ความสูงครั้งก่อนเป็นฐาน', age: 'ภาพแรก: ประมาณจากอายุต้น' }[est.method] || '';

  $('#ai-box').innerHTML = `
    ${ai ? `<div class="alert green mb">${icon('sparkles')}<div><b>วิเคราะห์ด้วย Gemini AI</b></div></div>`
      : `<div class="alert green mb">${icon('scan-eye')}<div><b>วิเคราะห์ด้วยระบบในเครื่อง</b> <span class="muted">(ไม่ใช้คีย์)</span>${methodTxt ? `<div>${esc(methodTxt)}</div>` : ''}</div></div>`}
    <div id="mk-notes">${est.notes.map((n) => `<div class="alert mb">${icon('info')}<div>${esc(n)}</div></div>`).join('')}</div>
    ${!r.isDurian ? `<div class="alert red mb">${icon('triangle-alert')}<div>AI ไม่แน่ใจว่าภาพนี้เป็นต้นทุเรียน กรุณาถ่ายใหม่ให้เห็นทั้งต้น</div></div>` : ''}
    <div class="flex wrap" style="gap:20px">
      <div class="gauge" id="gauge" style="--p:${r.healthScore};--c:${STATUS[st].color}"><div><div><b id="gauge-v">${fmtNum(r.healthScore)}</b><small>Health Score</small></div></div></div>
      <div class="grow"><span id="st-badge">${badge(st)}</span><p class="mt" id="sum-txt" style="font-size:1.08rem;white-space:pre-line">${esc(r.summary)}</p></div>
    </div>
    ${r.issues.length ? `<h3 class="mt2">${icon('bug')} พบอาการผิดปกติ</h3>${r.issues.map((i) => `<div class="issue ${esc(i.severity || 'medium')} mt"><div><b>${esc(i.name)}</b>${i.confidence ? ` <span class="muted">(มั่นใจ ${fmtNum(i.confidence)}%)</span>` : ''}${i.symptoms ? `<div>${esc(i.symptoms)}</div>` : ''}</div></div>`).join('')}`
      : `<div class="alert green mt">${icon('shield-check')}<div><b>ไม่พบอาการผิดปกติที่ชัดเจน</b></div></div>`}
    ${r.advice ? `<h3 class="mt2">${icon('list-checks')} คำแนะนำ</h3><ol class="mt">${r.advice.split('\n').filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
    <form id="save-form" class="mt2">
      <h3 class="mb">${icon('ruler')} ค่าที่วัดได้ (แก้ไขได้)</h3>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div class="field"><label>ความสูง (ซม.)</label><input class="input input-xl" type="number" step="any" inputmode="decimal" name="height" value="${r.height ?? ''}"></div>
        <div class="field"><label>ทรงพุ่ม (ซม.)</label><input class="input input-xl" type="number" step="any" inputmode="decimal" name="canopy" value="${r.canopy ?? ''}"></div>
        <div class="field"><label>ความเขียว (%)</label><input class="input" type="number" min="0" max="100" name="greenness" value="${r.greenness ?? ''}"></div>
        <div class="field"><label>Health Score</label><input class="input" type="number" min="0" max="100" name="healthScore" value="${r.healthScore ?? ''}" required></div>
      </div>
      <div class="field"><label>วันที่</label><input class="input" type="date" name="date" value="${todayStr()}"></div>
      <div class="field"><label>บันทึกเพิ่มเติม</label><textarea class="input" name="note" placeholder="สิ่งที่สังเกตเห็นหน้างาน"></textarea></div>
      <button class="btn btn-primary btn-lg btn-block">${icon('save')} บันทึกรูปและผลตรวจ</button>
    </form>`;
  refreshIcons();

  // เส้นวัดบนภาพ: ลากแล้วคำนวณใหม่ทันที
  const form = $('#save-form');
  const live = () => {
    $('#mk-live').innerHTML = `<div class="mk-num"><span>สูง</span><b>${fmtNum(est.height)}</b><small>ซม.</small></div><div class="mk-num"><span>ทรงพุ่ม</span><b>${fmtNum(est.canopy)}</b><small>ซม.</small></div>${est.dh !== null ? `<div class="mk-num"><span>โตขึ้น</span><b>${est.dh >= 0 ? '+' : ''}${fmtNum(est.dh, 1)}</b><small>%</small></div>` : ''}`;
  };
  $('#mk-help').hidden = false;
  marksEditor($('#mk-stage'), mk, (done) => {
    est = Vision.estimate(tree, mk, refInfo);
    if (!ai) { form.height.value = est.height ?? ''; form.canopy.value = est.canopy ?? ''; }
    live();
    if (done && !ai) {
      stats = Vision.colorStats(cl, mk);
      const rp = Vision.report(stats, est, refInfo);
      Object.assign(r, { greenness: stats.greenness, healthScore: stats.healthScore, issues: rp.issues, summary: rp.summary, advice: rp.advice });
      form.greenness.value = stats.greenness; form.healthScore.value = stats.healthScore;
      const s2 = statusOf(stats.healthScore);
      $('#gauge').style.setProperty('--p', stats.healthScore); $('#gauge').style.setProperty('--c', STATUS[s2].color);
      $('#gauge-v').textContent = fmtNum(stats.healthScore); $('#st-badge').innerHTML = badge(s2); $('#sum-txt').textContent = rp.summary;
      $('#mk-notes').innerHTML = est.notes.map((n) => `<div class="alert mb">${icon('info')}<div>${esc(n)}</div></div>`).join(''); refreshIcons();
    }
  });
  live();

  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const rec = {
      id: uid('P-'), treeId: tree.id, date: f.date, fileId: '', url: '',
      height: num(f.height) ?? '', canopy: num(f.canopy) ?? '', greenness: num(f.greenness) ?? '', healthScore: num(f.healthScore) ?? '',
      status: statusOf(f.healthScore), issues: JSON.stringify(r.issues), summary: r.summary, advice: r.advice,
      source, metrics: Vision.metricsOf(mk), note: f.note, createdAt: new Date().toISOString()
    };
    const btn = e.target.querySelector('button'); btn.disabled = true;
    // บันทึกในเครื่องทันที แล้วส่งรูปขึ้น Google Drive/Sheet เบื้องหลัง (ไม่ต้องรอ ไม่ค้าง)
    const up = DS.savePhoto(rec, DS.mode === 'demo' ? shrinkForDemo(canvas) : dataUrl);
    toast(DS.mode === 'live' ? 'บันทึกผลตรวจ ' + tree.id + ' แล้ว · กำลังส่งรูปขึ้นระบบ...' : 'บันทึกผลตรวจ ' + tree.id + ' เรียบร้อย');
    location.hash = '#/tree/' + encodeURIComponent(tree.id);
    up.then((x) => { if (x && !x.queued && DS.mode === 'live') toast('ส่งรูป ' + tree.id + ' ขึ้น Google Sheet เรียบร้อย ✅'); }).catch(() => { });
  };
}

function shrinkForDemo(canvas) {
  const c = drawToCanvas(canvas, 640);
  return c.toDataURL('image/jpeg', 0.6);
}

