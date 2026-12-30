/* ===== DurianSmart – Camera (Ghost Overlay + ตรวจจับสด) + AI Vision ===== */
const Cam = {
  stream: null, timer: null,
  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; }
  }
};

/* ผลตรวจก่อนหน้า (ไม่นับรายการที่กำลังแทนที่) */
function prevRecordOf(treeId, exclude) {
  const ps = Calc.photosOf(treeId).filter((p) => !exclude || (p.id !== exclude.id && String(p.date) <= String(exclude.date)));
  return ps[ps.length - 1] || null;
}

function pageCamera(view, params, query = {}) {
  const id = params[0] ? decodeURIComponent(params[0]) : null;
  const tree = id && Calc.tree(id);
  if (!tree) return cameraPickTree(view);
  const replace = query.replace || query.reanalyze ? DS.data.photos.find((p) => String(p.id) === String(query.replace || query.reanalyze)) : null;
  if (query.reanalyze && replace) return reanalyzeFlow(view, tree, replace);
  const prevImg = replace ? (Calc.photosOf(id).filter((p) => photoSrc(p) && p.id !== replace.id).pop() || null) : Calc.latestPhotoWithImage(id);
  const prev = prevRecordOf(id, replace);
  const prevMarks = prevImg ? parseJSON(prevImg.metrics, null) : null;
  const dist0 = Vision.dist(id);

  view.innerHTML = `
  <div class="page-head"><div class="flex"><a class="icon-btn" style="background:#fff;color:var(--green-800);box-shadow:var(--shadow)" href="#/tree/${esc(id)}">${icon('chevron-left')}</a>
    <div><h1>ถ่ายรูป ${esc(id)}</h1><p>${replace ? `ถ่ายใหม่แทนผลตรวจวันที่ ${fmtDate(replace.date)}` : prevImg ? 'จัดภาพให้ตรงกับเงาภาพเดิม (Ghost Overlay) เพื่อมุมและระยะเดิม' : 'ภาพแรกของต้นนี้ — จำตำแหน่งยืนถ่ายไว้สำหรับครั้งต่อไป'}</p></div></div>
    <a class="btn btn-ghost" href="#/camera">${icon('repeat')} เปลี่ยนต้น</a></div>
  ${replace ? `<div class="alert mb">${icon('replace')}<div><b>โหมดถ่ายใหม่แทนภาพเดิม</b><div>เมื่อบันทึก ภาพและผลตรวจวันที่ ${fmtDate(replace.date)} จะถูกแทนที่ด้วยภาพใหม่</div></div></div>` : ''}
  <div class="grid g2">
    <div>
      <div class="cam-stage" id="stage">
        <video id="video" playsinline autoplay muted></video>
        ${prevImg ? `<img class="ghost" id="ghost" src="${esc(photoSrc(prevImg, 1200))}" style="opacity:.35" alt="">` : ''}
        <canvas id="live-ov" class="live-ov"></canvas>
        <div class="guides"></div>
        <div class="cam-top"><span class="cam-tag">${esc(id)} · ${esc(tree.name)}</span><span class="cam-tag live-tag" id="live-tag" hidden><i class="rec"></i> ตรวจจับสด</span></div>
        <div class="live-chips" id="live-chips"></div>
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
    <div>
      <div class="card">
        <div class="card-title">${icon('ruler')} ระยะยืนถ่าย (ช่วยให้วัดความสูงแม่นยำ)</div>
        <div class="field" style="margin-bottom:8px"><label>ระยะจากจุดยืนถึงโคนต้น (เมตร)</label>
          <div class="stepper"><button type="button" data-ds="-0.5">−</button><input id="cam-dist" type="number" inputmode="decimal" step="0.1" min="0" placeholder="เช่น 5" value="${dist0 ?? ''}"><button type="button" data-ds="0.5">+</button></div>
          <small>นับก้าวได้: 1 ก้าวปกติ ≈ 0.7 เมตร · ถือมือถือ <b>ตั้งตรง ไม่เงย/ก้ม</b> ให้เห็นตั้งแต่โคนถึงยอด</small></div>
      </div>
      <div class="card" id="cam-side">
        <div class="card-title">${icon('info')} ข้อมูลครั้งก่อน</div>
        ${prev ? `<div class="grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
          <div class="metric"><div class="l">สูง</div><div class="v">${fmtNum(prev.height)}<small> ซม.</small></div></div>
          <div class="metric"><div class="l">ทรงพุ่ม</div><div class="v">${fmtNum(prev.canopy)}<small> ซม.</small></div></div>
          <div class="metric"><div class="l">คะแนน</div><div class="v" style="color:${STATUS[statusOf(prev.healthScore)].color}">${fmtNum(prev.healthScore)}</div></div></div>
          <p class="muted mt">ตรวจเมื่อ ${fmtDate(prev.date, true)}</p>` : '<p class="muted">ยังไม่มีข้อมูลการตรวจ</p>'}
        <div class="alert mt">${icon('lightbulb')}<div><b>เคล็ดลับการถ่าย</b><div>ยืนจุดเดิม ถือกล้องระดับเดิม ให้ทั้งต้นอยู่ในกรอบ ถ่ายช่วงเช้าหรือเย็นที่แสงไม่จ้า · วางไม้วัด/เสา QR ที่รู้ความสูงไว้ข้างโคนต้น จะวัดได้แม่นยำที่สุด</div></div></div>
      </div>
    </div>
  </div>`;

  const video = $('#video'), msg = $('#cam-msg');
  const distIn = $('#cam-dist');
  const getDist = () => num(distIn.value);
  $$('[data-ds]').forEach((b) => b.onclick = () => { distIn.value = Math.max(0, +((getDist() || 0) + +b.dataset.ds).toFixed(1)); Vision.setDist(id, distIn.value); });
  distIn.onchange = () => Vision.setDist(id, distIn.value);
  let facing = 'environment';
  const go = (canvas, focal35, from) => { Vision.setDist(id, distIn.value); Cam.stop(); analyzeFlow(view, tree, canvas, { replace, focal35, from, dist: getDist() }); };
  const onFile = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    let img;
    try { img = await fileToImage(f); } catch (err) { return toast('เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น', 'warn'); }
    const focal35 = await readExifFocal35(f);
    go(drawToCanvas(img, 1280), focal35, 'file');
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
      video.srcObject = Cam.stream; msg.innerHTML = ''; liveLoop();
    } catch (e) {
      // บางเครื่องไม่รองรับความละเอียดสูง → ลองแบบง่าย
      if (e.name === 'OverconstrainedError' || e.name === 'NotReadableError') {
        try { Cam.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); video.srcObject = Cam.stream; msg.innerHTML = ''; liveLoop(); return; } catch (e2) { e = e2; }
      }
      showHelp(e.name || 'error');
    }
  };

  /* ตรวจจับสดบนภาพกล้อง: กรอบต้น + ความเขียว + คะแนนเบื้องต้น + ความสูงโดยประมาณ (เมื่อใส่ระยะ) */
  const liveLoop = () => {
    const ov = $('#live-ov'), chips = $('#live-chips'), stage = $('#stage');
    if (!ov) return;
    $('#live-tag').hidden = false;
    Cam.timer = setInterval(() => {
      if (!Cam.stream || !video.videoWidth || document.hidden || !document.body.contains(ov)) return;
      let cl, mk, s;
      try { cl = Vision.classify(video, 140); mk = Vision.autoMarks(cl, prevMarks); s = Vision.colorStats(cl, mk); } catch (e) { return; }
      const sw = stage.clientWidth, sh = stage.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
      if (ov.width !== Math.round(sw * dpr)) { ov.width = Math.round(sw * dpr); ov.height = Math.round(sh * dpr); }
      const vw = video.videoWidth, vh = video.videoHeight, sc = Math.max(sw / vw, sh / vh);
      const dw = vw * sc, dh = vh * sc, ox = (sw - dw) / 2, oy = (sh - dh) / 2;
      const X = (f) => (ox + f * dw) * dpr, Y = (f) => (oy + f * dh) * dpr;
      const g = ov.getContext('2d');
      g.clearRect(0, 0, ov.width, ov.height);
      const ok = s.vegFrac > 0.05;
      if (ok) {
        g.lineWidth = 3 * dpr; g.setLineDash([10 * dpr, 7 * dpr]);
        g.strokeStyle = STATUS[statusOf(s.healthScore)].color;
        g.strokeRect(X(mk.x0), Y(mk.top), X(mk.x1) - X(mk.x0), Y(mk.base) - Y(mk.top));
        g.setLineDash([]); g.fillStyle = '#22c55e'; g.fillRect(X(mk.x0), Y(mk.top) - 2 * dpr, X(mk.x1) - X(mk.x0), 4 * dpr);
      }
      const d = getDist();
      let hTxt = '';
      if (ok && d > 0) { const sp = Vision.frameSpan(mk.ar, d); hTxt = `<span>สูง ≈ <b>${fmtNum((mk.base - mk.top) * sp.h / 100, 1)}</b> ม.</span><span>พุ่ม ≈ <b>${fmtNum((mk.x1 - mk.x0) * sp.w / 100, 1)}</b> ม.</span>`; }
      const hint = !ok ? 'เล็งกล้องไปที่ต้นทุเรียน' : mk.top < 0.02 ? 'ถอยออกอีกนิด ยอดต้นเกินกรอบ' : s.area < 0.12 ? 'เข้าใกล้ขึ้นอีกนิด' : s.bright < 0.22 ? 'ภาพมืด หาแสงเพิ่ม' : s.bright > 0.8 ? 'แสงจ้า ลองหันหลังให้แดด' : 'ตำแหน่งดี กดถ่ายได้';
      chips.innerHTML = ok ? `<span>เขียว <b>${s.greenness}%</b></span><span>คะแนน ≈ <b style="color:${STATUS[statusOf(s.healthScore)].color}">${s.healthScore}</b></span>${hTxt}<span class="hint">${hint}</span>` : `<span class="hint">${hint}</span>`;
    }, 500);
  };

  start();
  const gop = $('#ghost-op'); if (gop) gop.oninput = () => $('#ghost').style.opacity = gop.value / 100;
  $('#flip').onclick = () => { facing = facing === 'environment' ? 'user' : 'environment'; start(); };
  $('#shutter').onclick = () => {
    if (!Cam.stream || !video.videoWidth) return toast('กล้องยังไม่พร้อม ใช้ปุ่ม "ถ่ายด้วยกล้องมือถือ" แทน', 'warn');
    go(drawToCanvas(video, 1280), null, 'live');
  };
  $$('.file-in').forEach((inp) => inp.onchange = onFile);
}

/* วิเคราะห์ภาพเดิมที่บันทึกไว้ใหม่อีกครั้ง (ไม่ต้องถ่ายใหม่) */
async function reanalyzeFlow(view, tree, rec) {
  view.innerHTML = `<div class="card" style="text-align:center;padding:40px 20px"><div class="loader"></div><h3>กำลังโหลดภาพวันที่ ${fmtDate(rec.date)}...</h3></div>`;
  try {
    const img = await Vision.loadPhoto(rec);
    if (!document.body.contains(view)) return;
    analyzeFlow(view, tree, drawToCanvas(img, 1280), { replace: rec, keepImage: true, dist: parseJSON(rec.metrics, {})?.d ?? Vision.dist(tree.id) });
  } catch (e) {
    toast('โหลดภาพเดิมไม่ได้ — ถ่ายใหม่แทนได้เลย', 'warn', 5000);
    location.hash = '#/camera/' + encodeURIComponent(tree.id) + '?replace=' + encodeURIComponent(rec.id);
  }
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

/* ข้อความผิดพลาดของ AI ที่เข้าใจง่าย */
function aiErrorText(m) {
  m = String(m || '');
  if (/NO_AI_KEY/.test(m)) return 'ยังไม่ได้ตั้งค่าคีย์ Gemini (GEMINI_API_KEYS) ใน Apps Script';
  if (/AI_ALL_FAILED/.test(m)) return 'ทุกคีย์ AI ใช้ไม่ได้ตอนนี้ (โควตาหมด/คีย์ผิด) — ตรวจที่หน้า ตั้งค่า › คีย์ AI';
  if (/ไม่รู้จักคำสั่ง/.test(m)) return 'ต้องอัปเดตโค้ด Apps Script เป็นเวอร์ชันใหม่';
  if (/billing|free tier|quota|429|RESOURCE_EXHAUSTED/i.test(m)) return 'โควตา Gemini หมด หรือโปรเจกต์ต้องเปิด billing';
  if (/API key|403|PERMISSION/i.test(m)) return 'คีย์ Gemini ใช้ไม่ได้ (ตรวจคีย์ใน Script Properties)';
  if (/TIMEOUT/.test(m)) return 'AI ตอบช้าเกินไป';
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'ไม่มีสัญญาณอินเทอร์เน็ต';
  if (/NO_REMOTE/.test(m)) return 'ต้องเชื่อมต่อ Google Sheet ก่อน (หน้า ตั้งค่า)';
  return m.slice(0, 120);
}

/* opts: { replace: ผลตรวจที่จะแทนที่, keepImage: ใช้ภาพเดิม (วิเคราะห์ใหม่), focal35: จาก EXIF, from: 'live'|'file', dist } */
async function analyzeFlow(view, tree, canvas, opts = {}) {
  const { replace, keepImage } = opts;
  const prev = prevRecordOf(tree.id, replace);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  view.innerHTML = `
  <div class="page-head"><div><h1>ผลวิเคราะห์ ${esc(tree.id)}</h1><p>${replace ? (keepImage ? 'วิเคราะห์ภาพเดิมใหม่' : 'ภาพใหม่แทนผลตรวจ ' + fmtDate(replace.date)) + ' · ' : ''}ลากเส้นให้ตรงกับต้น ตรวจผล แล้วกดบันทึก</p></div></div>
  <div class="grid g2 an-grid">
    <div class="an-left"><div class="cam-stage mk-stage" id="mk-stage" style="aspect-ratio:auto;max-height:none"><img src="${dataUrl}" style="width:100%;display:block" alt="" draggable="false"><div class="scan-line" id="scanline"></div></div>
      <div class="alert mt" id="mk-help" hidden>${icon('move')}<div><b>ลากเส้นให้ตรงกับต้นทุเรียน</b><div>เขียว = ยอดต้น · น้ำตาล = โคนต้น (พื้นดิน) · เหลือง = ขอบทรงพุ่มซ้าย/ขวา<span class="ref-only"> · ฟ้า = บน/ล่างของวัตถุอ้างอิง</span></div></div></div>
      <div class="mk-live" id="mk-live"></div>
      <div class="retake mt">
        <b>${icon('rotate-ccw')} ภาพไม่ชัด / ไม่ครบต้น? ถ่ายใหม่ได้เลย</b>
        <div class="btn-row">
          <label class="btn btn-gold btn-lg">${icon('camera')} ถ่ายใหม่<input type="file" accept="image/*" capture="environment" class="re-in" hidden></label>
          <label class="btn btn-ghost btn-lg">${icon('images')} เลือกรูปใหม่<input type="file" accept="image/*" class="re-in" hidden></label>
          <a class="btn btn-ghost btn-lg" href="#/camera/${esc(tree.id)}${replace ? '?replace=' + encodeURIComponent(replace.id) : ''}" id="re-live">${icon('scan')} กล้องสด + เงาภาพ</a>
        </div>
      </div></div>
    <div class="card ai-result" id="ai-box"><div style="text-align:center;padding:30px 0"><div class="loader"></div><h3>กำลังวิเคราะห์ภาพ...</h3><p class="muted">วัดทรงต้น ตรวจสีใบ เทียบภาพครั้งก่อน ดูประวัติการดูแลและฝน</p></div></div>
  </div>`;
  refreshIcons();
  const cal = { dist: num(opts.dist) };
  // ถ่ายใหม่ → วิเคราะห์ใหม่ทันทีในหน้านี้
  $$('.re-in', view).forEach((inp) => inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    try {
      const img = await fileToImage(f);
      const focal35 = await readExifFocal35(f);
      analyzeFlow(view, tree, drawToCanvas(img, 1280), { replace, focal35, from: 'file', dist: cal.dist });
    } catch (e) { toast('เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น', 'warn'); }
  });

  const cl = Vision.classify(canvas);
  const [refInfo, rain] = await Promise.all([Vision.reference(tree.id, replace).catch(() => ({ ref: null, marks: null })), Vision.rain7()]);
  const $sl = $('#scanline'); if ($sl) $sl.remove();
  if (!$('#ai-box')) return; // ผู้ใช้เปลี่ยนหน้าไปแล้ว
  const care = Vision.careStatus(tree);

  // ===== มาตราส่วน =====
  const savedM = replace ? parseJSON(replace.metrics, {}) || {} : {};
  Object.assign(cal, {
    dist: num(cal.dist) ?? num(savedM.d) ?? Vision.dist(tree.id),
    focal: num(opts.focal35) || num(savedM.f) || Vision.focal(),
    focalExif: num(opts.focal35),
    refLen: num(savedM.rl) ?? num(localStorage.getItem('ds_reflen')) ?? 200
  });
  cal.mode = savedM.m === 'ref' ? 'ref' : cal.dist > 0 ? 'dist' : refInfo.ref && refInfo.marks ? 'auto' : 'dist';

  const mk = Vision.autoMarks(cl, keepImage && savedM.base ? savedM : refInfo.marks);
  if (keepImage && savedM.base) Object.assign(mk, { top: savedM.top, base: savedM.base, x0: savedM.x0, x1: savedM.x1 });
  mk.useRef = cal.mode === 'ref';
  let stats, est, dx;
  const compute = () => {
    stats = Vision.colorStats(cl, mk);
    est = Vision.estimate(tree, mk, refInfo, cal);
    dx = Vision.diagnose(tree, stats, est, refInfo, care, rain);
  };
  compute();
  const LV = { good: 'var(--good)', warn: 'var(--warn)', bad: 'var(--bad)', none: 'var(--muted)' };
  const PRI = { 1: ['ด่วน', 'bad'], 2: ['ควรทำ', 'warn'], 3: ['ติดตาม', 'good'] };

  // ===== AI ออนไลน์ (ทำงานเบื้องหลัง แสดงผลในเครื่องก่อน แล้วอัปเดตเมื่อ AI ตอบกลับ) =====
  let ai = null;
  const aiS = { st: 'idle', err: '' };
  // AI เป็นผลหลัก (คะแนน ความเขียว โรค คำแนะนำ) · ระบบในเครื่องใช้สำรองเมื่อ AI ไม่พร้อม
  const aiScore = () => ai && num(ai.healthScore) !== null ? clamp(Math.round(num(ai.healthScore)), 0, 100) : null;
  const finalScore = () => aiScore() === null ? stats.healthScore : aiScore();
  const finalGreen = () => ai && num(ai.greenness) !== null ? clamp(Math.round(num(ai.greenness)), 0, 100) : stats.greenness;
  const useAiSize = () => ai && est.method !== 'ref' && est.method !== 'dist' && ai.isDurian !== false;
  const finalHeight = () => useAiSize() && num(ai.heightCm) ? Math.round(num(ai.heightCm) / 5) * 5 : est.height;
  const finalCanopy = () => useAiSize() && num(ai.canopyCm) ? Math.round(num(ai.canopyCm) / 5) * 5 : est.canopy;
  const aiContext = () => ({
    tree: { id: tree.id, variety: tree.variety, plantDate: tree.plantDate, age: treeAge(tree.plantDate) },
    measured: { heightCm: est.height, canopyCm: est.canopy, method: est.method, accuracy: est.acc,
      leafColorPct: { darkGreen: Math.round(stats.dg * 100), lightGreen: Math.round(stats.lg * 100), yellow: Math.round(stats.y * 100), brown: Math.round(stats.b * 100) },
      canopyDensityPct: Math.round(stats.density * 100), localHealthScore: stats.healthScore },
    previous: prev ? { date: prev.date, heightCm: num(prev.height), canopyCm: num(prev.canopy), healthScore: num(prev.healthScore), issues: Calc.issuesOf(prev) } : null,
    activities: Calc.activitiesOf(tree.id).slice(0, 10).map((a) => ({ date: a.date, type: ACT_TYPES[a.type]?.label, product: a.product, amount: a.amountPerTree + ' ' + a.unit })),
    rain7dMm: rain
  });
  const runAI = async (force) => {
    if (DS.mode !== 'live') { aiS.st = 'off'; aiS.err = 'NO_REMOTE'; return refresh(); }
    // ทุกครั้งที่ถ่าย ส่งให้ AI วิเคราะห์ (เซิร์ฟเวอร์สลับคีย์ให้อัตโนมัติเมื่อคีย์ใดโควตาหมด)
    aiS.st = 'loading'; refresh();
    try {
      ai = await DS.analyzeRemote(dataUrl, aiContext());
      aiS.st = 'done';
      if (ai && ai.isDurian === false) toast('AI: ภาพนี้อาจไม่ใช่ต้นทุเรียน ตรวจสอบภาพอีกครั้ง', 'warn', 5000);
    } catch (e) { aiS.st = 'error'; aiS.err = e.message; }
    if (!$('#ai-box')) return;
    fill(); refresh();
  };

  // ผลตรวจโรค/แมลงจากการเลือกอาการ
  let diag = [], diagTicked = null;
  const diagIssues = () => diag.filter((r) => r.pct >= 45).map((r) => ({ name: r.d.name, severity: r.pct >= 70 ? 'high' : 'medium', confidence: r.pct, symptoms: r.hits.map((k) => SYMPTOM_LABEL[k]).filter(Boolean).join(', ') }));
  const diagActions = () => diag.slice(0, 1).filter((r) => r.pct >= 45).map((r) => ({ pri: r.pct >= 70 ? 1 : 2, title: 'รักษา' + r.d.name, how: r.d.treat.join(' · ') + ' (ยืนยันโดย: ' + r.d.check + ')' }));
  const aiIssues = () => ai && Array.isArray(ai.issues) ? ai.issues.filter((i) => i && i.name) : [];
  const allIssues = () => {
    const out = diagIssues().concat(aiIssues());
    dx.issues.forEach((i) => { if (!out.some((o) => o.name === i.name)) out.push(i); });
    return out;
  };

  const aiBanner = () => {
    if (aiS.st === 'loading') return `<div class="alert mb ai-live">${icon('sparkles')}<div class="grow"><b>Gemini AI กำลังวิเคราะห์ภาพ...</b><div class="muted">ระหว่างรอแสดงค่าเบื้องต้นจากเครื่อง จะเปลี่ยนเป็นผล AI อัตโนมัติ</div></div><div class="loader sm"></div></div>`;
    if (aiS.st === 'done') return `<div class="alert green mb">${icon('sparkles')}<div class="grow"><b>วิเคราะห์โดย Gemini AI</b><div class="muted">${esc(ai._model || '')}${ai._keyCount > 1 ? ` · คีย์ที่ ${ai._keyNo}/${ai._keyCount}` : ''}${ai.growthStage ? ' · ระยะ: ' + esc(ai.growthStage) : ''}${ai.photoQuality && !/^ดี/.test(ai.photoQuality) ? ' · ภาพ: ' + esc(ai.photoQuality) : ''}</div></div><button type="button" class="btn btn-sm btn-ghost" id="ai-retry">${icon('refresh-cw')} วิเคราะห์ซ้ำ</button></div>`;
    return `<div class="alert ${DS.mode === 'live' ? 'red' : ''} mb">${icon('scan-eye')}<div class="grow"><b>AI ไม่พร้อม — ใช้ผลวิเคราะห์ในเครื่องแทน</b>${aiS.err ? `<div>${esc(aiErrorText(aiS.err))}</div>` : ''}</div>${DS.mode === 'live' ? `<button type="button" class="btn btn-sm btn-soft" id="ai-retry">${icon('sparkles')} ลอง AI อีกครั้ง</button>` : ''}</div>`;
  };
  const resultHTML = () => {
    const score = finalScore();
    const st = statusOf(score);
    const verdict = ai && ai.summary ? ai.summary : dx.verdict;
    const aiRecs = ai && Array.isArray(ai.recommendations) ? ai.recommendations.filter(Boolean).map((x) => ({ pri: 2, title: x, how: '' })) : [];
    const actions = diagActions().concat(aiRecs.length ? aiRecs.concat(dx.actions.filter((a) => a.pri === 1)) : dx.actions);
    const issues = allIssues();
    return `
    ${aiBanner()}
    ${est.notes.map((n) => `<div class="alert mb">${icon('info')}<div>${esc(n)}</div></div>`).join('')}
    <div class="dx-head">
      <div class="gauge" style="--p:${score};--c:${STATUS[st].color}"><div><div><b>${fmtNum(score)}</b><small>Health Score</small></div></div></div>
      <div class="grow">${badge(st)}<p class="dx-verdict">${esc(verdict)}</p></div>
    </div>
    <div class="grid mt" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">
      <div class="metric"><div class="l">สูง</div><div class="v">${fmtNum(finalHeight())}<small> ซม.</small></div></div>
      <div class="metric"><div class="l">ทรงพุ่ม</div><div class="v">${fmtNum(finalCanopy())}<small> ซม.</small></div></div>
      <div class="metric"><div class="l">ใบเขียว</div><div class="v">${finalGreen()}<small> %</small></div></div>
    </div>
    <p class="muted" style="font-size:.85rem;margin-top:6px">${icon('ruler')} ${esc({ ref: 'วัดจากวัตถุอ้างอิง', dist: 'วัดจากระยะห่าง ' + fmtNum(cal.dist, 1) + ' ม.', compare: 'เทียบกับภาพครั้งก่อน', age: useAiSize() ? 'ประมาณโดย AI' : 'ประมาณจากอายุต้น' }[est.method])} · ${esc(useAiSize() ? 'ประมาณคร่าวๆ' : est.acc)}</p>
    ${issues.length ? `<div class="dx-issues">${issues.map((i) => `<span class="dx-chip ${esc(i.severity || 'medium')}">${esc(i.name)}${num(i.confidence) ? ` · ${fmtNum(i.confidence)}%` : ''}</span>`).join('')}</div>` : ''}
    <div class="dz-box mt2">
      ${diag.length ? `<div class="dz-found"><b>${icon('stethoscope')} ผลตรวจโรค/แมลง</b>${diag.map((r, i) => `<div class="dz-found-row"><span>${i + 1}. <b>${esc(r.d.name)}</b> <small class="muted">${esc(r.d.sci)}</small></span><span class="dz-pct-s ${Disease.level(r.pct)[1]}">${r.pct}%</span></div>`).join('')}</div>` : ''}
      <button type="button" class="btn ${diag.length ? 'btn-ghost' : 'btn-gold'} btn-lg btn-block" id="dz-open">${icon('microscope')} ${diag.length ? 'แก้ไขอาการ / ตรวจใหม่' : 'ตรวจหาชื่อโรค / แมลง (เลือกอาการที่เห็น)'}</button>
    </div>
    <h3 class="mt2">${icon('list-checks')} สิ่งที่ควรทำ</h3>
    <div class="dx-actions">${actions.map((a) => `<div class="dx-act ${PRI[a.pri][1]}"><span class="dx-pri">${PRI[a.pri][0]}</span><div><b>${esc(a.title)}</b>${a.how ? `<div>${esc(a.how)}</div>` : ''}</div></div>`).join('')}</div>
    <h3 class="mt2">${icon('clipboard-list')} ผลตรวจละเอียด</h3>
    <div class="dx-checks">${dx.checks.map((c) => `<div class="dx-row"><span class="dx-dot" style="background:${LV[c.lv]}"></span><div class="dx-k">${esc(c.k)}</div><div class="dx-v">${esc(c.v)}${c.bar ? `<div class="leafbar"><i style="width:${c.bar.dg * 100}%;background:#15803d"></i><i style="width:${c.bar.lg * 100}%;background:#86efac"></i><i style="width:${c.bar.y * 100}%;background:#facc15"></i><i style="width:${c.bar.b * 100}%;background:#a16207"></i></div>` : ''}</div></div>`).join('')}</div>
    <p class="muted mt" style="font-size:.85rem">ผลจากการวิเคราะห์ภาพเป็นการประเมินเบื้องต้น ควรตรวจหน้างานประกอบ · ปริมาณปุ๋ย/สารเป็นแนวทางทั่วไป ใช้ตามฉลากและคำแนะนำเกษตรอำเภอ</p>`;
  };

  const calHTML = () => `
    <div class="cal-box">
      <div class="card-title" style="margin-bottom:8px">${icon('ruler')} มาตราส่วนการวัด <small class="muted">(สำคัญต่อความแม่นยำ)</small></div>
      <div class="seg seg3" id="cal-seg">
        <button type="button" data-m="dist" class="${cal.mode === 'dist' ? 'on' : ''}">${icon('footprints')} ระยะห่าง</button>
        <button type="button" data-m="ref" class="${cal.mode === 'ref' ? 'on' : ''}">${icon('ruler')} วัตถุอ้างอิง</button>
        <button type="button" data-m="auto" class="${cal.mode === 'auto' ? 'on' : ''}" ${refInfo.ref ? '' : 'disabled'}>${icon('git-compare')} เทียบภาพเดิม</button>
      </div>
      <div class="cal-body mt" ${cal.mode === 'dist' ? '' : 'hidden'} data-b="dist">
        <div class="field" style="margin-bottom:6px"><label>ระยะจากจุดยืนถ่ายถึงโคนต้น (เมตร)</label>
          <div class="stepper"><button type="button" data-cd="-0.5">−</button><input id="cal-dist" type="number" inputmode="decimal" step="0.1" min="0" placeholder="เช่น 5" value="${cal.dist ?? ''}"><button type="button" data-cd="0.5">+</button></div>
          <small>นับก้าว: 1 ก้าว ≈ 0.7 ม. · ถือมือถือตั้งตรงตอนถ่าย</small></div>
        <details class="mt"><summary class="muted">ตั้งค่าเลนส์กล้อง (ขั้นสูง)</summary>
          <div class="field mt"><label>ทางยาวโฟกัส เทียบ 35 มม. (มม.)</label><input class="input" id="cal-focal" type="number" inputmode="decimal" value="${cal.focal}">
          <small>${cal.focalExif ? 'อ่านจากไฟล์รูป (EXIF) แล้ว' : 'มือถือส่วนใหญ่ 24–28 มม. (ค่าเริ่มต้น 26) · ถ้าใช้เลนส์มุมกว้าง 0.5x ≈ 13 มม.'}</small></div></details>
      </div>
      <div class="cal-body mt" ${cal.mode === 'ref' ? '' : 'hidden'} data-b="ref">
        <div class="field" style="margin-bottom:6px"><label>ความยาวจริงของวัตถุอ้างอิง (ซม.)</label>
          <input class="input input-xl" id="cal-ref" type="number" inputmode="decimal" value="${cal.refLen ?? ''}">
          <div class="chips mt">${[[100, 'ไม้วัด 1 ม.'], [150, 'เสา 1.5 ม.'], [200, 'ไม้ 2 ม.'], [160, 'คนสูง 160']].map(([v, l]) => `<button type="button" class="chip" data-rl="${v}">${l}</button>`).join('')}</div>
          <small>วางวัตถุไว้ข้างโคนต้น (ระยะเดียวกับต้น) แล้วลากเส้น<b style="color:#0284c7">สีฟ้า</b>ให้ตรงปลายบน-ล่างของวัตถุ</small></div>
      </div>
      <div class="cal-body mt" ${cal.mode === 'auto' ? '' : 'hidden'} data-b="auto">
        <p class="muted">${refInfo.ref ? `เทียบขนาดกับภาพ ${fmtDate(refInfo.ref.date)} (สูง ${fmtNum(refInfo.ref.height)} ซม.) — ต้องยืนถ่ายจุดเดิม ระยะเดิม` : 'ยังไม่มีภาพครั้งก่อน'}</p>
      </div>
    </div>`;

  $('#ai-box').innerHTML = `${calHTML()}<div id="res-box" class="mt2">${resultHTML()}</div>
    <form id="save-form" class="mt2">
      <h3 class="mb">${icon('pencil-ruler')} ค่าที่บันทึก (แก้ไขได้)</h3>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div class="field"><label>ความสูง (ซม.)</label><input class="input input-xl" type="number" step="any" inputmode="decimal" name="height"></div>
        <div class="field"><label>ทรงพุ่ม (ซม.)</label><input class="input input-xl" type="number" step="any" inputmode="decimal" name="canopy"></div>
        <div class="field"><label>ความเขียว (%)</label><input class="input" type="number" min="0" max="100" name="greenness"></div>
        <div class="field"><label>Health Score</label><input class="input" type="number" min="0" max="100" name="healthScore" required></div>
      </div>
      <div class="field"><label>วันที่</label><input class="input" type="date" name="date" value="${esc(replace ? replace.date : todayStr())}"></div>
      <div class="field"><label>บันทึกเพิ่มเติม</label><textarea class="input" name="note" placeholder="สิ่งที่สังเกตเห็นหน้างาน">${esc(replace ? replace.note || '' : '')}</textarea></div>
      <button class="btn btn-primary btn-lg btn-block">${icon('save')} ${replace ? 'บันทึกแทนผลตรวจเดิม' : 'บันทึกรูปและผลตรวจ'}</button>
    </form>`;
  refreshIcons();
  const form = $('#save-form');
  const dirty = {};
  $$('input,textarea', form).forEach((i) => i.addEventListener('input', () => dirty[i.name] = true));
  const fill = () => {
    if (!dirty.height) form.height.value = finalHeight() ?? '';
    if (!dirty.canopy) form.canopy.value = finalCanopy() ?? '';
    if (!dirty.greenness) form.greenness.value = finalGreen();
    if (!dirty.healthScore) form.healthScore.value = finalScore();
  };
  const live = () => {
    $('#mk-live').innerHTML = `<div class="mk-num"><span>สูง</span><b>${fmtNum(est.height)}</b><small>ซม.</small></div><div class="mk-num"><span>ทรงพุ่ม</span><b>${fmtNum(est.canopy)}</b><small>ซม.</small></div><div class="mk-num"><span>ใบเขียว</span><b>${stats.greenness}</b><small>%</small></div>${est.dh !== null && est.method !== 'age' ? `<div class="mk-num"><span>โตขึ้น</span><b>${est.dh >= 0 ? '+' : ''}${fmtNum(est.dh, 1)}</b><small>%</small></div>` : ''}`;
  };
  const bindRes = () => {
    const b = $('#dz-open'); if (b) b.onclick = () => Disease.open({
      title: 'ตรวจหาโรค / แมลง · ' + tree.id,
      pre: diagTicked ? new Set(diagTicked) : Disease.fromContext(stats, rain, care),
      onApply: (rs, ticked) => { diag = rs; diagTicked = ticked; refresh(); toast('เพิ่มผลตรวจโรคแล้ว'); }
    });
    const r = $('#ai-retry'); if (r) r.onclick = () => runAI(true);
  };
  function refresh() { const rb = $('#res-box'); if (!rb) return; rb.innerHTML = resultHTML(); refreshIcons(); bindRes(); }
  const recalc = (full) => { if (full) compute(); else est = Vision.estimate(tree, mk, refInfo, cal); fill(); live(); if (full) refresh(); };

  // ----- มาตราส่วน: เปลี่ยนแล้วคำนวณใหม่ทันที -----
  const box = $('.cal-box');
  $$('#cal-seg button', box).forEach((b) => b.onclick = () => {
    cal.mode = b.dataset.m; mk.useRef = cal.mode === 'ref';
    $$('#cal-seg button', box).forEach((x) => x.classList.toggle('on', x === b));
    $$('.cal-body', box).forEach((x) => x.hidden = x.dataset.b !== cal.mode);
    $('#mk-stage').classList.toggle('use-ref', mk.useRef);
    dirty.height = dirty.canopy = false;
    recalc(true);
  });
  const cd = $('#cal-dist', box);
  cd.oninput = () => { cal.dist = num(cd.value); dirty.height = dirty.canopy = false; recalc(true); };
  $$('[data-cd]', box).forEach((b) => b.onclick = () => { cd.value = Math.max(0, +((num(cd.value) || 0) + +b.dataset.cd).toFixed(1)); cd.oninput(); });
  const cf = $('#cal-focal', box); cf.oninput = () => { if (num(cf.value) >= 10) { cal.focal = num(cf.value); recalc(true); } };
  const cr = $('#cal-ref', box);
  cr.oninput = () => { cal.refLen = num(cr.value); dirty.height = dirty.canopy = false; recalc(true); };
  $$('[data-rl]', box).forEach((b) => b.onclick = () => { cr.value = b.dataset.rl; cr.oninput(); });

  fill(); bindRes();
  $('#mk-help').hidden = false;
  marksEditor($('#mk-stage'), mk, (done) => { recalc(done); });
  live();
  runAI(false);

  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const issues = allIssues();
    const dAdv = diagActions().map((a) => `[${a.pri === 1 ? 'ด่วน' : 'ควรทำ'}] ${a.title}: ${a.how}`).join('\n');
    const rec = {
      id: replace ? replace.id : uid('P-'), treeId: tree.id, date: f.date || todayStr(),
      fileId: keepImage ? replace.fileId || '' : '', url: keepImage ? replace.url || '' : '',
      height: num(f.height) ?? '', canopy: num(f.canopy) ?? '', greenness: num(f.greenness) ?? '', healthScore: num(f.healthScore) ?? '',
      status: statusOf(f.healthScore), issues: JSON.stringify(issues), summary: ai && ai.summary ? ai.summary + '\n' + dx.summary.split('\n').slice(1).join('\n') : dx.summary,
      advice: [dAdv, ai ? (ai.recommendations || []).join('\n') : '', dx.advice].filter(Boolean).join('\n'),
      source: ai ? 'ai' : 'local', metrics: Vision.metricsOf(mk, cal, est), note: f.note,
      createdAt: replace ? replace.createdAt || new Date().toISOString() : new Date().toISOString()
    };
    if (cal.mode === 'dist') Vision.setDist(tree.id, cal.dist);
    if (cal.mode === 'ref' && num(cal.refLen)) localStorage.setItem('ds_reflen', num(cal.refLen));
    if (!cal.focalExif && num(cal.focal)) Vision.setFocal(cal.focal);
    e.target.querySelector('button').disabled = true;
    // บันทึกในเครื่องทันที แล้วส่งรูปขึ้น Google Drive/Sheet เบื้องหลัง (ไม่ต้องรอ ไม่ค้าง)
    const img = keepImage ? null : (DS.mode === 'demo' ? shrinkForDemo(canvas) : dataUrl);
    const up = DS.savePhoto(rec, img);
    toast(replace ? 'แทนที่ผลตรวจ ' + tree.id + ' แล้ว' : DS.mode === 'live' ? 'บันทึกผลตรวจ ' + tree.id + ' แล้ว · กำลังส่งรูปขึ้นระบบ...' : 'บันทึกผลตรวจ ' + tree.id + ' เรียบร้อย');
    location.hash = '#/tree/' + encodeURIComponent(tree.id);
    up.then((x) => { if (x && !x.queued && DS.mode === 'live' && img) toast('ส่งรูป ' + tree.id + ' ขึ้น Google Sheet เรียบร้อย ✅'); }).catch(() => { });
  };
}

function shrinkForDemo(canvas) {
  const c = drawToCanvas(canvas, 640);
  return c.toDataURL('image/jpeg', 0.6);
}

/* ===== จัดการผลตรวจที่บันทึกแล้ว: ดู / แก้ไขตัวเลข / ถ่ายใหม่ / วิเคราะห์ใหม่ / ลบ ===== */
function photoRecordModal(p, after) {
  const src = photoSrc(p, 1600);
  const tid = encodeURIComponent(p.treeId);
  const m = openModal(`<h2>ผลตรวจ ${esc(p.treeId)} · ${fmtDate(p.date)}</h2>
    ${src ? `<a href="${esc(src)}" target="_blank" rel="noopener"><img src="${esc(photoSrc(p, 1200))}" alt="" class="rec-img"></a>` : `<div class="ph" style="height:160px">${icon('image-off')} ไม่มีรูป</div>`}
    <div class="btn-row mt">
      <a class="btn btn-gold" href="#/camera/${tid}?replace=${encodeURIComponent(p.id)}">${icon('camera')} ถ่ายใหม่แทนภาพนี้</a>
      ${src ? `<a class="btn btn-soft" href="#/camera/${tid}?reanalyze=${encodeURIComponent(p.id)}">${icon('scan-eye')} วิเคราะห์ภาพนี้ใหม่</a>` : ''}
    </div>
    <form id="rec-form" class="mt2">
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div class="field"><label>วันที่</label><input class="input" type="date" name="date" value="${esc(p.date)}" required></div>
        <div class="field"><label>Health Score</label><input class="input" type="number" min="0" max="100" name="healthScore" value="${esc(num(p.healthScore) ?? '')}"></div>
        <div class="field"><label>ความสูง (ซม.)</label><input class="input" type="number" step="any" name="height" value="${esc(num(p.height) ?? '')}"></div>
        <div class="field"><label>ทรงพุ่ม (ซม.)</label><input class="input" type="number" step="any" name="canopy" value="${esc(num(p.canopy) ?? '')}"></div>
        <div class="field"><label>ความเขียว (%)</label><input class="input" type="number" min="0" max="100" name="greenness" value="${esc(num(p.greenness) ?? '')}"></div>
      </div>
      <div class="field"><label>สรุปผล</label><textarea class="input" name="summary">${esc(p.summary || '')}</textarea></div>
      <div class="field"><label>บันทึกเพิ่มเติม</label><textarea class="input" name="note">${esc(p.note || '')}</textarea></div>
      <div class="btn-row"><button type="button" class="btn btn-danger btn-lg" id="rec-del">${icon('trash-2')} ลบผลตรวจ + รูป</button>
        <button class="btn btn-primary btn-lg">${icon('save')} บันทึกการแก้ไข</button></div>
    </form>`, { wide: true });
  $$('a[href^="#/camera"]', m.el).forEach((a) => a.addEventListener('click', () => m.close()));
  $('#rec-form', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const { localUrl, ...base } = p;
    const rec = Object.assign({}, base, {
      date: f.date, height: num(f.height) ?? '', canopy: num(f.canopy) ?? '', greenness: num(f.greenness) ?? '', healthScore: num(f.healthScore) ?? '',
      status: statusOf(f.healthScore), summary: f.summary, note: f.note
    });
    m.close();
    await DS.upsert('Photos', rec).catch(() => { });
    toast('แก้ไขผลตรวจแล้ว');
    after ? after() : App.render();
  };
  $('#rec-del', m.el).onclick = async () => {
    if (!(await confirmBox(`ลบผลตรวจวันที่ ${fmtDate(p.date)} และรูปภาพนี้?`, 'ลบ'))) return;
    m.close();
    await DS.remove('Photos', p.id).catch(() => { });
    toast('ลบแล้ว');
    after ? after() : App.render();
  };
}
