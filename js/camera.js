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
      <div class="cam-alt"><label class="btn btn-gold btn-lg">${icon('camera')} ถ่ายด้วยกล้องมือถือ<input type="file" accept="image/*" capture="environment" class="file-in" hidden></label><label class="btn btn-ghost btn-lg">${icon('images')} เลือกรูปในเครื่อง<input type="file" accept="image/*" class="file-in" hidden></label></div>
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
  const onFile = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    let img;
    try { img = await fileToImage(f); } catch (err) { return toast('เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น', 'warn'); }
    const canvas = drawToCanvas(img, 1280);
    Cam.stop();
    analyzeFlow(view, tree, canvas, prev);
  };
  const showHelp = (err) => {
    msg.innerHTML = camHelpHTML(err);
    msg.classList.add('cam-help-on');
    $$('.file-in', msg).forEach((inp) => inp.onchange = onFile);
    const rt = $('#cam-retry', msg); if (rt) rt.onclick = () => start();
    refreshIcons();
  };
  const start = async () => {
    Cam.stop();
    msg.classList.remove('cam-help-on');
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) return showHelp('unsupported');
    msg.innerHTML = `<div><div class="loader"></div><p>กำลังเปิดกล้อง...</p></div>`;
    try {
      Cam.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      video.srcObject = Cam.stream; msg.innerHTML = '';
    } catch (e) {
      // บางเครื่องไม่รองรับความละเอียดสูง → ลองแบบง่าย
      if (e.name === 'OverconstrainedError' || e.name === 'NotReadableError') {
        try { Cam.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); video.srcObject = Cam.stream; msg.innerHTML = ''; return; } catch (e2) { e = e2; }
      }
      showHelp(e.name || 'error');
    }
  };
  start();
  const go = $('#ghost-op'); if (go) go.oninput = () => $('#ghost').style.opacity = go.value / 100;
  $('#flip').onclick = () => { facing = facing === 'environment' ? 'user' : 'environment'; start(); };
  $('#shutter').onclick = () => {
    if (!Cam.stream || !video.videoWidth) return toast('กล้องยังไม่พร้อม ใช้ปุ่ม "ถ่ายด้วยกล้องมือถือ" แทน', 'warn');
    const canvas = drawToCanvas(video, 1280);
    Cam.stop();
    analyzeFlow(view, tree, canvas, prev);
  };
  $$('.file-in').forEach((inp) => inp.onchange = onFile);
}

/* ตรวจว่าเปิดจากเบราว์เซอร์ในแอป (LINE / Facebook / Messenger / Instagram) ซึ่งมักปิดกล้อง */
function inAppBrowser() {
  const ua = navigator.userAgent || '';
  if (/\bLine\//i.test(ua)) return 'LINE';
  if (/FBAN|FBAV|FB_IAB|Messenger/i.test(ua)) return 'Facebook';
  if (/Instagram/i.test(ua)) return 'Instagram';
  return '';
}

/* หน้าช่วยเหลือเมื่อเปิดกล้องไม่ได้ (เช่น NotAllowedError) */
function camHelpHTML(err) {
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const app = inAppBrowser();
  const denied = err === 'NotAllowedError' || err === 'SecurityError' || err === 'PermissionDeniedError';
  const ext = location.href.split('#')[0] + (location.search ? '&' : '?') + 'openExternalBrowser=1' + location.hash;
  const title = err === 'NotFoundError' ? 'ไม่พบกล้องในอุปกรณ์นี้' : err === 'NotReadableError' ? 'กล้องถูกแอปอื่นใช้อยู่' : err === 'unsupported' ? 'เบราว์เซอร์นี้เปิดกล้องสดไม่ได้' : denied ? 'ยังไม่ได้อนุญาตให้ใช้กล้อง' : 'เปิดกล้องไม่ได้';
  let steps = '';
  if (app) steps = `<li>คุณเปิดลิงก์ใน <b>${app}</b> ซึ่งมักปิดกล้องไว้ — กดปุ่ม <b>"เปิดใน Chrome/Safari"</b> ด้านล่าง หรือกด ⋮ / แชร์ › <b>เปิดในเบราว์เซอร์</b></li>`;
  else if (ios) steps = `<li>แตะ <b>"aA"</b> หรือ 🔒 ที่ช่องที่อยู่เว็บ › <b>การตั้งค่าเว็บไซต์</b> › <b>กล้อง</b> › <b>อนุญาต</b></li><li>หรือ <b>การตั้งค่า</b> ของ iPhone › <b>Safari</b> › <b>กล้อง</b> › <b>อนุญาต</b> แล้วกลับมากด "ลองอีกครั้ง"</li>`;
  else if (android && standalone) steps = `<li>กดค้างที่ไอคอนแอป <b>ทุเรียนสมาร์ท</b> › <b>ข้อมูลแอป (ⓘ)</b> › <b>สิทธิ์</b> › <b>กล้อง</b> › <b>อนุญาต</b></li><li>กลับมาที่แอปแล้วกด "ลองอีกครั้ง"</li>`;
  else if (android) steps = `<li>แตะไอคอน 🔒 (หรือ ⓘ) หน้าช่องที่อยู่เว็บด้านบน › <b>สิทธิ์</b> › <b>กล้อง</b> › <b>อนุญาต</b></li><li>ถ้าไม่เห็น: Chrome ⋮ › <b>การตั้งค่า</b> › <b>การตั้งค่าเว็บไซต์</b> › <b>กล้อง</b> › ลบเว็บนี้ออกจาก "ถูกบล็อก"</li><li>และตรวจ <b>การตั้งค่า</b> มือถือ › <b>แอป</b> › <b>Chrome</b> › <b>สิทธิ์</b> › <b>กล้อง</b> = อนุญาต</li>`;
  else steps = `<li>คลิกไอคอน 🔒 หรือ 📷 ที่ช่องที่อยู่เว็บ › <b>กล้อง</b> › <b>อนุญาต</b> แล้วรีเฟรชหน้า</li>`;
  return `<div class="cam-help">
    ${icon('camera-off')}
    <b class="ch-title">${title}</b>
    <p>ไม่เป็นไร — ใช้ <b>กล้องของมือถือ</b> ถ่ายได้เลย (ไม่ต้องอนุญาตเพิ่ม)</p>
    <label class="btn btn-gold btn-lg btn-block">${icon('camera')} ถ่ายด้วยกล้องมือถือ<input type="file" accept="image/*" capture="environment" class="file-in" hidden></label>
    <label class="btn btn-ghost btn-lg btn-block">${icon('images')} เลือกรูปในเครื่อง<input type="file" accept="image/*" class="file-in" hidden></label>
    ${app ? `<a class="btn btn-primary btn-lg btn-block" href="${esc(ext)}" target="_blank" rel="noopener">${icon('external-link')} เปิดใน Chrome/Safari</a>` : ''}
    ${err !== 'unsupported' && err !== 'NotFoundError' ? `<details class="ch-steps"><summary>${icon('settings')} วิธีอนุญาตกล้อง (เพื่อใช้เงาภาพเดิม)</summary><ol>${steps}</ol><button type="button" class="btn btn-soft btn-block" id="cam-retry">${icon('rotate-ccw')} ลองอีกครั้ง</button></details>` : ''}
  </div>`;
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
  <div class="page-head"><div><h1>ผลวิเคราะห์ ${esc(tree.id)}</h1><p>ลากเส้นให้ตรงกับต้น ตรวจผล แล้วกดบันทึก</p></div></div>
  <div class="grid g2 an-grid">
    <div class="an-left"><div class="cam-stage mk-stage" id="mk-stage" style="aspect-ratio:auto;max-height:none"><img src="${dataUrl}" style="width:100%;display:block" alt="" draggable="false"><div class="scan-line" id="scanline"></div></div>
      <div class="alert mt" id="mk-help" hidden>${icon('move')}<div><b>ลากเส้นให้ตรงกับต้นทุเรียน</b><div>เขียว = ยอดต้น · น้ำตาล = โคนต้น (พื้นดิน) · เหลือง = ขอบทรงพุ่มซ้าย/ขวา</div></div></div>
      <div class="mk-live" id="mk-live"></div>
      <div class="btn-row mt"><a class="btn btn-ghost btn-lg" href="#/camera/${esc(tree.id)}">${icon('rotate-ccw')} ถ่ายใหม่</a></div></div>
    <div class="card ai-result" id="ai-box"><div style="text-align:center;padding:30px 0"><div class="loader"></div><h3>กำลังวิเคราะห์ภาพ...</h3><p class="muted">วัดทรงต้น เทียบภาพครั้งก่อน ตรวจสีใบ ดูประวัติการดูแลและฝน</p></div></div>
  </div>`;
  refreshIcons();

  const cl = Vision.classify(canvas);
  const refP = Vision.reference(tree.id).catch(() => ({ ref: null, marks: null }));
  const rainP = Vision.rain7();
  const care = Vision.careStatus(tree);
  const context = {
    tree: { id: tree.id, variety: tree.variety, plantDate: tree.plantDate, age: treeAge(tree.plantDate) },
    previous: prev ? { date: prev.date, heightCm: prev.height, canopyCm: prev.canopy, healthScore: prev.healthScore, issues: Calc.issuesOf(prev) } : null,
    activities: Calc.activitiesOf(tree.id).slice(0, 10).map((a) => ({ date: a.date, type: ACT_TYPES[a.type]?.label, product: a.product, amount: a.amountPerTree + ' ' + a.unit }))
  };
  // AI ออนไลน์ (ถ้ามีคีย์ที่ใช้ได้) – ถ้าเคยล้มเหลวเพราะคีย์ จะข้ามไป 12 ชม.
  let ai = null, source = 'local';
  const aiOff = +localStorage.getItem('ds_ai_off') || 0;
  if (DS.mode === 'live' && Date.now() - aiOff > 12 * 3600e3) {
    try { ai = await DS.analyzeRemote(dataUrl, context); source = 'ai'; localStorage.removeItem('ds_ai_off'); }
    catch (e) { if (/NO_AI_KEY|free tier|billing|suspended|API key|403|400/i.test(e.message)) localStorage.setItem('ds_ai_off', Date.now()); }
  }
  const [refInfo, rain] = await Promise.all([refP, rainP]);
  const $sl = $('#scanline'); if ($sl) $sl.remove();
  if (!$('#ai-box')) return; // ผู้ใช้เปลี่ยนหน้าไปแล้ว

  const mk = Vision.autoMarks(cl, refInfo.marks);
  let stats, est, dx;
  const compute = () => {
    stats = Vision.colorStats(cl, mk);
    est = Vision.estimate(tree, mk, refInfo);
    dx = Vision.diagnose(tree, stats, est, refInfo, care, rain);
  };
  compute();
  const methodTxt = { compare: 'เทียบขนาดกับภาพครั้งก่อนที่ถ่ายจุดเดิม', prev: 'ใช้ความสูงครั้งก่อนเป็นฐาน' };
  const LV = { good: 'var(--good)', warn: 'var(--warn)', bad: 'var(--bad)', none: 'var(--muted)' };
  const PRI = { 1: ['ด่วน', 'bad'], 2: ['ควรทำ', 'warn'], 3: ['ติดตาม', 'good'] };

  // ผลตรวจโรค/แมลงจากการเลือกอาการ
  let diag = [], diagTicked = null;
  const diagIssues = () => diag.filter((r) => r.pct >= 45).map((r) => ({ name: r.d.name, severity: r.pct >= 70 ? 'high' : 'medium', confidence: r.pct, symptoms: r.hits.map((k) => SYMPTOM_LABEL[k]).filter(Boolean).join(', ') }));
  const diagActions = () => diag.slice(0, 1).filter((r) => r.pct >= 45).map((r) => ({ pri: r.pct >= 70 ? 1 : 2, title: 'รักษา' + r.d.name, how: r.d.treat.join(' · ') + ' (ยืนยันโดย: ' + r.d.check + ')' }));
  const resultHTML = () => {
    const score = ai ? (num(ai.healthScore) ?? stats.healthScore) : stats.healthScore;
    const st = statusOf(score);
    const verdict = ai ? (ai.summary || dx.verdict) : dx.verdict;
    const actions = ai && (ai.recommendations || []).length ? ai.recommendations.map((x) => ({ pri: 2, title: x, how: '' })) : dx.actions;
    const issues = diagIssues().concat(ai && Array.isArray(ai.issues) ? ai.issues : dx.issues);
    return `
    ${ai ? `<div class="alert green mb">${icon('sparkles')}<div><b>วิเคราะห์ด้วย Gemini AI</b> + ผลตรวจในเครื่อง</div></div>`
      : `<div class="alert green mb">${icon('scan-eye')}<div><b>วิเคราะห์ด้วยระบบในเครื่อง</b> <span class="muted">(ไม่ใช้คีย์)</span><div>${esc(methodTxt[est.method] || '')}</div></div></div>`}
    ${est.notes.map((n) => `<div class="alert mb">${icon('info')}<div>${esc(n)}</div></div>`).join('')}
    <div class="dx-head">
      <div class="gauge" style="--p:${score};--c:${STATUS[st].color}"><div><div><b>${fmtNum(score)}</b><small>Health Score</small></div></div></div>
      <div class="grow">${badge(st)}<p class="dx-verdict">${esc(verdict)}</p></div>
    </div>
    ${issues.length ? `<div class="dx-issues">${issues.map((i) => `<span class="dx-chip ${esc(i.severity || 'medium')}">${esc(i.name)}</span>`).join('')}</div>` : ''}
    <div class="dz-box mt2">
      ${diag.length ? `<div class="dz-found"><b>${icon('stethoscope')} ผลตรวจโรค/แมลง</b>${diag.map((r, i) => `<div class="dz-found-row"><span>${i + 1}. <b>${esc(r.d.name)}</b> <small class="muted">${esc(r.d.sci)}</small></span><span class="dz-pct-s ${Disease.level(r.pct)[1]}">${r.pct}%</span></div>`).join('')}</div>` : ''}
      <button type="button" class="btn ${diag.length ? 'btn-ghost' : 'btn-gold'} btn-lg btn-block" id="dz-open">${icon('microscope')} ${diag.length ? 'แก้ไขอาการ / ตรวจใหม่' : 'ตรวจหาชื่อโรค / แมลง (เลือกอาการที่เห็น)'}</button>
    </div>
    <h3 class="mt2">${icon('list-checks')} สิ่งที่ควรทำ</h3>
    <div class="dx-actions">${diagActions().concat(actions).map((a) => `<div class="dx-act ${PRI[a.pri][1]}"><span class="dx-pri">${PRI[a.pri][0]}</span><div><b>${esc(a.title)}</b>${a.how ? `<div>${esc(a.how)}</div>` : ''}</div></div>`).join('')}</div>
    <h3 class="mt2">${icon('clipboard-list')} ผลตรวจละเอียด</h3>
    <div class="dx-checks">${dx.checks.map((c) => `<div class="dx-row"><span class="dx-dot" style="background:${LV[c.lv]}"></span><div class="dx-k">${esc(c.k)}</div><div class="dx-v">${esc(c.v)}${c.bar ? `<div class="leafbar"><i style="width:${c.bar.dg * 100}%;background:#15803d"></i><i style="width:${c.bar.lg * 100}%;background:#86efac"></i><i style="width:${c.bar.y * 100}%;background:#facc15"></i><i style="width:${c.bar.b * 100}%;background:#a16207"></i></div>` : ''}</div></div>`).join('')}</div>
    <p class="muted mt" style="font-size:.85rem">ผลจากการวิเคราะห์ภาพเป็นการประเมินเบื้องต้น ควรตรวจหน้างานประกอบ · ปริมาณปุ๋ย/สารเป็นแนวทางทั่วไป ใช้ตามฉลากและคำแนะนำเกษตรอำเภอ</p>`;
  };

  $('#ai-box').innerHTML = `<div id="res-box">${resultHTML()}</div>
    <form id="save-form" class="mt2">
      <h3 class="mb">${icon('ruler')} ค่าที่วัดได้ (แก้ไขได้)</h3>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div class="field"><label>ความสูง (ซม.)</label><input class="input input-xl" type="number" step="any" inputmode="decimal" name="height"></div>
        <div class="field"><label>ทรงพุ่ม (ซม.)</label><input class="input input-xl" type="number" step="any" inputmode="decimal" name="canopy"></div>
        <div class="field"><label>ความเขียว (%)</label><input class="input" type="number" min="0" max="100" name="greenness"></div>
        <div class="field"><label>Health Score</label><input class="input" type="number" min="0" max="100" name="healthScore" required></div>
      </div>
      <div class="field"><label>วันที่</label><input class="input" type="date" name="date" value="${todayStr()}"></div>
      <div class="field"><label>บันทึกเพิ่มเติม</label><textarea class="input" name="note" placeholder="สิ่งที่สังเกตเห็นหน้างาน"></textarea></div>
      <button class="btn btn-primary btn-lg btn-block">${icon('save')} บันทึกรูปและผลตรวจ</button>
    </form>`;
  refreshIcons();
  const bindDz = () => {
    const b = $('#dz-open'); if (!b) return;
    b.onclick = () => Disease.open({
      title: 'ตรวจหาโรค / แมลง · ' + tree.id,
      pre: diagTicked ? new Set(diagTicked) : Disease.fromContext(stats, rain, care),
      onApply: (rs, ticked) => { diag = rs; diagTicked = ticked; $('#res-box').innerHTML = resultHTML(); refreshIcons(); bindDz(); toast('เพิ่มผลตรวจโรคแล้ว'); }
    });
  };
  bindDz();
  const form = $('#save-form');
  const fill = (all) => {
    form.height.value = ai && num(ai.heightCm) ? num(ai.heightCm) : (est.height ?? '');
    form.canopy.value = ai && num(ai.canopyCm) ? num(ai.canopyCm) : (est.canopy ?? '');
    if (all) { form.greenness.value = stats.greenness; form.healthScore.value = ai ? (num(ai.healthScore) ?? stats.healthScore) : stats.healthScore; }
  };
  fill(true);
  const live = () => {
    $('#mk-live').innerHTML = `<div class="mk-num"><span>สูง</span><b>${fmtNum(est.height)}</b><small>ซม.</small></div><div class="mk-num"><span>ทรงพุ่ม</span><b>${fmtNum(est.canopy)}</b><small>ซม.</small></div>${est.dh !== null ? `<div class="mk-num"><span>โตขึ้น</span><b>${est.dh >= 0 ? '+' : ''}${fmtNum(est.dh, 1)}</b><small>%</small></div>` : ''}`;
  };
  $('#mk-help').hidden = false;
  marksEditor($('#mk-stage'), mk, (done) => {
    est = Vision.estimate(tree, mk, refInfo);
    fill(false); live();
    if (done) { compute(); fill(true); $('#res-box').innerHTML = resultHTML(); refreshIcons(); bindDz(); }
  });
  live();

  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const issues = diagIssues().concat(ai && Array.isArray(ai.issues) ? ai.issues : dx.issues);
    const dAdv = diagActions().map((a) => `[${a.pri === 1 ? 'ด่วน' : 'ควรทำ'}] ${a.title}: ${a.how}`).join('\n');
    const rec = {
      id: uid('P-'), treeId: tree.id, date: f.date, fileId: '', url: '',
      height: num(f.height) ?? '', canopy: num(f.canopy) ?? '', greenness: num(f.greenness) ?? '', healthScore: num(f.healthScore) ?? '',
      status: statusOf(f.healthScore), issues: JSON.stringify(issues), summary: ai ? (ai.summary || dx.summary) : dx.summary,
      advice: [dAdv, ai ? (ai.recommendations || []).join('\n') : dx.advice].filter(Boolean).join('\n'),
      source, metrics: Vision.metricsOf(mk), note: f.note, createdAt: new Date().toISOString()
    };
    e.target.querySelector('button').disabled = true;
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

