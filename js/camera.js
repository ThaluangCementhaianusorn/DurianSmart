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
  const local = localAnalyze(canvas);
  view.innerHTML = `
  <div class="page-head"><div><h1>ผลวิเคราะห์ ${esc(tree.id)}</h1><p>ตรวจสอบและแก้ไขค่าได้ก่อนบันทึก</p></div></div>
  <div class="grid g2">
    <div><div class="cam-stage" style="aspect-ratio:auto;max-height:none"><img src="${dataUrl}" style="width:100%;display:block" alt=""><div class="scan-line" id="scanline"></div></div>
      <div class="btn-row mt"><a class="btn btn-ghost btn-lg" href="#/camera/${esc(tree.id)}">${icon('rotate-ccw')} ถ่ายใหม่</a></div></div>
    <div class="card ai-result" id="ai-box"><div style="text-align:center;padding:30px 0"><div class="loader"></div><h3>AI กำลังวิเคราะห์ภาพ...</h3><p class="muted">ประเมินการเติบโต ความเขียวของใบ และตรวจหาโรค/แมลง</p></div></div>
  </div>`;
  refreshIcons();

  const context = {
    tree: { id: tree.id, variety: tree.variety, plantDate: tree.plantDate, age: treeAge(tree.plantDate) },
    previous: prev ? { date: prev.date, heightCm: prev.height, canopyCm: prev.canopy, healthScore: prev.healthScore, issues: Calc.issuesOf(prev) } : null,
    activities: Calc.activitiesOf(tree.id).slice(0, 10).map((a) => ({ date: a.date, type: ACT_TYPES[a.type]?.label, product: a.product, amount: a.amountPerTree + ' ' + a.unit })),
    localGreenness: local.greenness
  };
  let ai = null, source = 'local', aiErr = '';
  try {
    ai = await DS.analyzeRemote(dataUrl, context);
    source = 'ai';
  } catch (e) {
    aiErr = e.message === 'NO_REMOTE' ? 'โหมดตัวอย่าง: ใช้การวิเคราะห์สีใบในเครื่อง (เชื่อม Google Sheet + Gemini เพื่อใช้ AI เต็มรูปแบบ)'
      : String(e.message).startsWith('NO_AI_KEY') ? 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY — ใช้การวิเคราะห์ในเครื่องแทน'
      : /free tier|billing/i.test(e.message) ? 'โปรเจกต์ของคีย์ Gemini ยังไม่เปิดใช้งาน (ต้องเปิดการเรียกเก็บเงิน หรือใช้คีย์จาก Gmail ส่วนตัว) — ใช้การวิเคราะห์ในเครื่องแทน'
      : /suspended|CONSUMER_SUSPENDED|API_KEY_INVALID|API key not valid|403|400/i.test(e.message) ? 'คีย์ Gemini AI ใช้ไม่ได้ (ถูกระงับหรือไม่ถูกต้อง) — ใช้การวิเคราะห์สีใบในเครื่องแทน · ผู้ดูแลต้องสร้างคีย์ใหม่'
      : e.message === 'TIMEOUT' ? 'AI ตอบช้าเกินไป — ใช้การวิเคราะห์ในเครื่องแทน'
      : 'AI ออนไลน์ไม่พร้อม — ใช้การวิเคราะห์ในเครื่องแทน';
  }
  const $sl = $('#scanline'); if ($sl) $sl.remove();
  if (!$('#ai-box')) return; // ผู้ใช้เปลี่ยนหน้าไปแล้ว

  const r = ai ? {
    height: num(ai.heightCm), canopy: num(ai.canopyCm), greenness: num(ai.greenness) ?? local.greenness,
    healthScore: num(ai.healthScore), issues: Array.isArray(ai.issues) ? ai.issues : [],
    summary: ai.summary || '', advice: (ai.recommendations || []).join('\n'), isDurian: ai.isDurian !== false
  } : {
    height: prev ? num(prev.height) : null, canopy: prev ? num(prev.canopy) : null, greenness: local.greenness,
    healthScore: local.healthScore, issues: local.issues, summary: local.summary, advice: local.advice, isDurian: true
  };
  if (r.healthScore === null) r.healthScore = local.healthScore;
  const st = statusOf(r.healthScore);

  $('#ai-box').innerHTML = `
    ${aiErr ? `<div class="alert mb">${icon('info')}<div>${esc(aiErr)}</div></div>` : `<div class="alert green mb">${icon('sparkles')}<div><b>วิเคราะห์ด้วย Gemini AI</b></div></div>`}
    ${!r.isDurian ? `<div class="alert red mb">${icon('triangle-alert')}<div>AI ไม่แน่ใจว่าภาพนี้เป็นต้นทุเรียน กรุณาถ่ายใหม่ให้เห็นทั้งต้น</div></div>` : ''}
    <div class="flex wrap" style="gap:20px">
      <div class="gauge" style="--p:${r.healthScore};--c:${STATUS[st].color}"><div><div><b>${fmtNum(r.healthScore)}</b><small>Health Score</small></div></div></div>
      <div class="grow">${badge(st)}<p class="mt" style="font-size:1.08rem">${esc(r.summary)}</p></div>
    </div>
    ${r.issues.length ? `<h3 class="mt2">${icon('bug')} พบอาการผิดปกติ</h3>${r.issues.map((i) => `<div class="issue ${esc(i.severity || 'medium')} mt"><div><b>${esc(i.name)}</b>${i.confidence ? ` <span class="muted">(มั่นใจ ${fmtNum(i.confidence)}%)</span>` : ''}${i.symptoms ? `<div>${esc(i.symptoms)}</div>` : ''}</div></div>`).join('')}`
      : `<div class="alert green mt">${icon('shield-check')}<div><b>ไม่พบโรคหรือแมลงที่ชัดเจน</b></div></div>`}
    ${r.advice ? `<h3 class="mt2">${icon('list-checks')} คำแนะนำ</h3><ol class="mt">${r.advice.split('\n').filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
    <form id="save-form" class="mt2">
      <h3 class="mb">${icon('ruler')} ค่าที่วัดได้ (แก้ไขได้)</h3>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div class="field"><label>ความสูง (ซม.)</label><input class="input" type="number" step="any" inputmode="decimal" name="height" value="${r.height ?? ''}"></div>
        <div class="field"><label>ทรงพุ่ม (ซม.)</label><input class="input" type="number" step="any" inputmode="decimal" name="canopy" value="${r.canopy ?? ''}"></div>
        <div class="field"><label>ความเขียว (%)</label><input class="input" type="number" min="0" max="100" name="greenness" value="${r.greenness ?? ''}"></div>
        <div class="field"><label>Health Score</label><input class="input" type="number" min="0" max="100" name="healthScore" value="${r.healthScore ?? ''}" required></div>
      </div>
      <div class="field"><label>วันที่</label><input class="input" type="date" name="date" value="${todayStr()}"></div>
      <div class="field"><label>บันทึกเพิ่มเติม</label><textarea class="input" name="note" placeholder="สิ่งที่สังเกตเห็นหน้างาน"></textarea></div>
      <button class="btn btn-primary btn-lg btn-block">${icon('save')} บันทึกรูปและผลตรวจ</button>
    </form>`;
  refreshIcons();

  $('#save-form').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const rec = {
      id: uid('P-'), treeId: tree.id, date: f.date, fileId: '', url: '',
      height: num(f.height) ?? '', canopy: num(f.canopy) ?? '', greenness: num(f.greenness) ?? '', healthScore: num(f.healthScore) ?? '',
      status: statusOf(f.healthScore), issues: JSON.stringify(r.issues), summary: r.summary, advice: r.advice,
      source, note: f.note, createdAt: new Date().toISOString()
    };
    const btn = e.target.querySelector('button'); btn.disabled = true;
    // บันทึกในเครื่องทันที แล้วส่งรูปขึ้น Google Drive/Sheet เบื้องหลัง (ไม่ต้องรอ ไม่ค้าง)
    const up = DS.savePhoto(rec, DS.mode === 'demo' ? shrinkForDemo(canvas) : dataUrl);
    toast(DS.mode === 'live' ? 'บันทึกผลตรวจ ' + tree.id + ' แล้ว · กำลังส่งรูปขึ้นระบบ...' : 'บันทึกผลตรวจ ' + tree.id + ' เรียบร้อย');
    location.hash = '#/tree/' + encodeURIComponent(tree.id);
    up.then((r) => { if (r && !r.queued && DS.mode === 'live') toast('ส่งรูป ' + tree.id + ' ขึ้น Google Sheet เรียบร้อย ✅'); }).catch(() => { });
  };
}

function shrinkForDemo(canvas) {
  const c = drawToCanvas(canvas, 640);
  return c.toDataURL('image/jpeg', 0.6);
}

/* วิเคราะห์สีใบเบื้องต้นในเครื่อง (ใช้เมื่อ AI ออนไลน์ไม่พร้อม) */
function localAnalyze(canvas) {
  const c = drawToCanvas(canvas, 220);
  const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  let green = 0, yellow = 0, brown = 0, total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    total++;
    if (max < 0.12 || d / (max || 1) < 0.18) continue;
    let h;
    if (max === r) h = 60 * (((g - b) / d) % 6); else if (max === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
    if (h >= 70 && h <= 165) green++;
    else if (h >= 42 && h < 70) yellow++;
    else if (h >= 15 && h < 42 && max < 0.7) brown++;
  }
  const veg = green + yellow + brown;
  const greenness = veg ? Math.round((green / veg) * 100) : 0;
  const cover = veg / total;
  const yR = veg ? yellow / veg : 0, bR = veg ? brown / veg : 0;
  const healthScore = clamp(Math.round(greenness * 0.8 + 20 * Math.min(1, cover / 0.3)), 0, 100);
  const issues = [];
  if (yR > 0.22) issues.push({ name: 'ใบเหลือง (อาจขาดธาตุอาหาร/น้ำ)', severity: yR > 0.35 ? 'high' : 'medium', confidence: Math.round(40 + yR * 100) });
  if (bR > 0.18) issues.push({ name: 'ใบแห้ง/ใบไหม้ (สันนิษฐาน)', severity: bR > 0.3 ? 'high' : 'medium', confidence: Math.round(40 + bR * 100) });
  if (cover < 0.08) issues.push({ name: 'เห็นใบน้อยในภาพ — ควรถ่ายให้เห็นทรงพุ่มชัดขึ้น', severity: 'low', confidence: 50 });
  const advice = [];
  if (yR > 0.22) advice.push('ตรวจความชื้นดิน และใส่ปุ๋ยสูตร 15-15-15 ร่วมกับปุ๋ยอินทรีย์', 'ฉีดพ่นธาตุอาหารเสริมทางใบ (แมกนีเซียม สังกะสี)');
  if (bR > 0.18) advice.push('ตรวจโคนต้นว่ามีแผลเน่าหรือไม่ (โรครากเน่าโคนเน่า)', 'ตัดใบที่แห้งเสียทิ้ง และฉีดไตรโคเดอร์มารอบโคนต้น');
  if (!advice.length) advice.push('ใบมีสีเขียวดี ดูแลตามรอบปกติ', 'ถ่ายภาพติดตามทุก 2 สัปดาห์ในมุมเดิม');
  return {
    greenness, healthScore, issues, advice: advice.join('\n'),
    summary: `ความเขียวของใบ ${greenness}% · พื้นที่ใบในภาพ ${Math.round(cover * 100)}% (การวิเคราะห์สีเบื้องต้น)`
  };
}
