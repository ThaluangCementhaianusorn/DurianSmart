/* ===== DurianSmart – วิเคราะห์ภาพในเครื่อง (ไม่ใช้คีย์ ไม่ต้องใช้ AI ออนไลน์) =====
 * 1) แยกพิกเซลใบไม้ตามสี (เขียว / เหลือง / น้ำตาล)
 * 2) วางเส้นวัด 4 เส้นอัตโนมัติ: ยอดต้น, โคนต้น, ขอบทรงพุ่มซ้าย-ขวา (ผู้ใช้ลากปรับได้)
 * 3) เทียบกับเส้นวัดของภาพครั้งก่อนที่ถ่ายจุดเดิม (Ghost Overlay) → ความสูง/ทรงพุ่มใหม่
 * 4) ความเขียว + ความแน่นของใบในกรอบ → Health Score และอาการผิดปกติเบื้องต้น
 * เส้นวัดเก็บเป็นสัดส่วน 0–1 ของภาพ: { top, base, x0, x1, ar } (ar = กว้าง/สูง ของภาพ)
 */
const Vision = {
  SIZE: 240,

  /* แยกพิกเซล: 1=ใบเขียว 2=ใบเหลือง 3=น้ำตาล/แห้ง 0=อื่นๆ */
  classify(src) {
    const c = drawToCanvas(src, this.SIZE);
    const W = c.width, H = c.height;
    const { data } = c.getContext('2d').getImageData(0, 0, W, H);
    const m = new Uint8Array(W * H);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
      if (max < 0.12 || d / (max || 1) < 0.18) continue;
      let h;
      if (max === r) h = 60 * (((g - b) / d) % 6); else if (max === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4);
      if (h < 0) h += 360;
      if (h >= 70 && h <= 165) m[p] = 1;
      else if (h >= 42 && h < 70) m[p] = 2;
      else if (h >= 15 && h < 42 && max < 0.7) m[p] = 3;
    }
    return { m, W, H, ar: W / H };
  },

  /* วางเส้นวัดอัตโนมัติ (prior = เส้นวัดครั้งก่อน ถ้ามี) */
  autoMarks({ m, W, H, ar }, prior) {
    const leaf = (v) => v === 1 || v === 2;
    const smooth = (a, k) => Array.from(a, (_, i) => { let s = 0, n = 0; for (let j = i - k; j <= i + k; j++) if (j >= 0 && j < a.length) { s += a[j]; n++; } return s / n; });
    // ยอดต้น: แถวแรกจากบนที่มีใบในแถบกลางภาพ 30–70% (ต้นที่เล็งไว้อยู่กลางภาพ)
    const bx0 = Math.round(W * 0.3), bx1 = Math.round(W * 0.7);
    const band = new Float32Array(H);
    for (let y = 0; y < H; y++) { let n = 0; for (let x = bx0; x < bx1; x++) if (leaf(m[y * W + x])) n++; band[y] = n / (bx1 - bx0); }
    const bs = smooth(band, 2);
    let top = 0; while (top < H - 1 && bs[top] < 0.025) top++;
    if (top >= H * 0.85) top = Math.round(H * 0.1);
    const base = prior && prior.base ? prior.base : 0.92;
    // ขอบซ้าย-ขวา: ไล่จากกลางภาพออกไป ดูเฉพาะครึ่งบนของทรงพุ่ม (หลบหญ้าที่พื้น)
    const yA = top, yB = Math.max(top + 2, Math.round(top + (base * H - top) * 0.55));
    const col = new Float32Array(W);
    for (let x = 0; x < W; x++) { let n = 0; for (let y = yA; y < yB; y++) if (leaf(m[y * W + x])) n++; col[x] = n / Math.max(1, yB - yA); }
    const cs = smooth(col, 2);
    const t = 0.25, gap = Math.max(2, Math.round(W * 0.015));
    const c0 = Math.round(W / 2);
    const extend = (dir) => { let last = c0, miss = 0; for (let x = c0 + dir; x >= 0 && x < W; x += dir) { if (cs[x] >= t) { last = x; miss = 0; } else if (++miss > gap) break; } return last; };
    let x0 = extend(-1) / W, x1 = (extend(1) + 1) / W;
    const hPx = (base - top / H) * H;
    if (prior && prior.x1 > prior.x0) {
      // ภาพครั้งก่อนถ่ายจุดเดิม: เริ่มจากขอบเดิม (ผู้ใช้ลากปรับถ้าทรงพุ่มขยาย)
      x0 = prior.x0; x1 = prior.x1;
    } else if (x1 - x0 > 0.85 || x1 - x0 < 0.1 || Math.max(0.5 - x0, x1 - 0.5) > 1.8 * Math.max(0.01, Math.min(0.5 - x0, x1 - 0.5))) {
      // ฉากหลังรก (หญ้า/ต้นอื่น) หรือซ้าย-ขวาไม่สมดุล → ใช้สัดส่วนทรงพุ่มทุเรียนทั่วไป (กว้าง ≈ 0.6 × สูง)
      const half = Math.min(0.45, (hPx * 0.6) / W / 2);
      x0 = 0.5 - half; x1 = 0.5 + half;
    }
    return { top: top / H, base, x0: clamp(x0, 0.03, 0.9), x1: clamp(x1, 0.1, 0.97), ar };
  },

  /* สีใบในกรอบที่วัด */
  colorStats({ m, W, H }, mk) {
    const X0 = Math.floor(mk.x0 * W), X1 = Math.ceil(mk.x1 * W), Y0 = Math.floor(mk.top * H), Y1 = Math.ceil(mk.base * H);
    let green = 0, yellow = 0, brown = 0, box = 0;
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
      box++; const v = m[y * W + x];
      if (v === 1) green++; else if (v === 2) yellow++; else if (v === 3) brown++;
    }
    const veg = green + yellow + brown;
    const greenness = veg ? Math.round((green / veg) * 100) : 0;
    const density = box ? (green + yellow) / box : 0;
    return {
      greenness, density, yR: veg ? yellow / veg : 0, bR: veg ? brown / veg : 0,
      healthScore: clamp(Math.round(greenness * 0.75 + 25 * Math.min(1, density / 0.45)), 0, 100)
    };
  },

  /* โหลดรูป (รวมรูปจาก Google Drive) มาวิเคราะห์ได้ */
  loadImage(src, ms = 15000) {
    return new Promise((res, rej) => {
      const img = new Image();
      if (!/^data:/.test(src)) img.crossOrigin = 'anonymous';
      const t = setTimeout(() => rej(new Error('timeout')), ms);
      img.onload = () => { clearTimeout(t); res(img); };
      img.onerror = () => { clearTimeout(t); rej(new Error('load')); };
      img.src = src;
    });
  },

  /* ภาพอ้างอิงครั้งก่อนที่มีค่าความสูง + เส้นวัด */
  async reference(treeId) {
    const ref = Calc.photosOf(treeId).filter((p) => photoSrc(p) && num(p.height)).pop();
    if (!ref) return { ref: null, marks: null };
    const saved = parseJSON(ref.metrics, null);
    if (saved && saved.base && saved.top !== undefined) return { ref, marks: saved, saved: true };
    // ภาพเก่าที่ยังไม่มีเส้นวัด: โหลดรูปมาวางเส้นอัตโนมัติ (ในเครื่อง → Drive → ผ่าน Apps Script)
    const tries = [];
    if (ref.localUrl) tries.push(() => this.loadImage(ref.localUrl));
    tries.push(() => this.loadImage(photoSrc(ref, 1200)));
    if (ref.fileId && DS.mode === 'live') tries.push(async () => {
      const j = await DS.apiGet({ action: 'image', id: ref.fileId });
      return this.loadImage(`data:${j.mime || 'image/jpeg'};base64,${j.data}`);
    });
    for (const t of tries) {
      try { const img = await t(); return { ref, marks: this.autoMarks(this.classify(img)), saved: false }; } catch (e) { }
    }
    return { ref, marks: null };
  },

  /* ประมาณขนาดจากอายุต้น (ใช้เมื่อยังไม่เคยวัดเลย – ค่าคร่าวๆ) */
  byAge(plantDate) {
    const yrs = plantDate ? Math.max(0, daysBetween(plantDate, todayStr()) / 365.25) : 1;
    return Math.round(Math.min(1200, 60 + 75 * yrs) / 5) * 5;
  },

  /* คำนวณความสูง/ทรงพุ่มจากเส้นวัด */
  estimate(tree, mk, refInfo) {
    const notes = [];
    const hFrac = mk.base - mk.top;             // ความสูงต้น (สัดส่วนความสูงภาพ)
    const wFrac = mk.x1 - mk.x0;                // ความกว้าง (สัดส่วนความกว้างภาพ)
    const aspect = (wFrac * mk.ar) / hFrac;     // กว้าง/สูง ของต้นจริง (หน่วยพิกเซลเท่ากัน)
    const ref = refInfo && refInfo.ref, rm = refInfo && refInfo.marks;
    let height, canopy, dh = null, dc = null, method;
    if (ref && rm) {
      method = 'compare';
      const rH = num(ref.height), rC = num(ref.canopy);
      const k = hFrac / (rm.base - rm.top);
      const kc = clamp(k, 0.8, 1.6);
      if (kc !== k) notes.push('ขนาดในภาพต่างจากครั้งก่อนมาก — ตรวจว่ายืนถ่ายจุดเดิม และเส้นวัดตรงกับต้น');
      height = Math.round(rH * kc); dh = (kc - 1) * 100;
      if (rC) { const kw = clamp(wFrac / (rm.x1 - rm.x0), 0.7, 1.6); canopy = Math.round(rC * kw); dc = (kw - 1) * 100; }
      else canopy = Math.round(height * aspect);
      if (!refInfo.saved) notes.push('ภาพครั้งก่อนยังไม่มีเส้นวัด ระบบวางให้อัตโนมัติ ค่าอาจคลาดเคลื่อนเล็กน้อย');
    } else if (ref) {
      method = 'prev';
      height = num(ref.height); canopy = Math.round(height * aspect);
      notes.push('เปิดภาพครั้งก่อนเพื่อเทียบไม่ได้ ใช้ความสูงครั้งก่อนเป็นฐาน');
    } else {
      method = 'age';
      height = this.byAge(tree.plantDate); canopy = Math.round(height * aspect);
      notes.push('ภาพแรกของต้นนี้: ความสูงประมาณจากอายุต้น ควรวัดด้วยตลับเมตร 1 ครั้งแล้วแก้ตัวเลข ครั้งต่อไปจะเทียบจากภาพได้แม่นขึ้น');
    }
    if (mk.top < 0.015) notes.push('ยอดต้นชนขอบบนของภาพ — ครั้งหน้าถอยออกให้เห็นทั้งต้น');
    return { height, canopy: Math.round(canopy / 5) * 5, dh, dc, method, notes };
  },

  /* สรุปอาการ + คำแนะนำ */
  report(stats, est, refInfo) {
    const issues = [], advice = [];
    if (stats.yR > 0.22) issues.push({ name: 'ใบเหลือง (อาจขาดธาตุอาหาร/น้ำ)', severity: stats.yR > 0.35 ? 'high' : 'medium', confidence: Math.round(Math.min(90, 40 + stats.yR * 100)) });
    if (stats.bR > 0.18) issues.push({ name: 'ใบแห้ง/ใบไหม้ (สันนิษฐาน)', severity: stats.bR > 0.3 ? 'high' : 'medium', confidence: Math.round(Math.min(90, 40 + stats.bR * 100)) });
    if (stats.density < 0.2) issues.push({ name: 'ทรงพุ่มโปร่ง ใบน้อย', severity: stats.density < 0.12 ? 'medium' : 'low', confidence: 50 });
    if (est.dc !== null && est.dc < -8) issues.push({ name: 'ทรงพุ่มเล็กลงจากครั้งก่อน (ใบร่วง/ตัดแต่งกิ่ง?)', severity: est.dc < -15 ? 'high' : 'medium', confidence: 50 });
    if (stats.yR > 0.22) advice.push('ตรวจความชื้นดิน และใส่ปุ๋ยสูตร 15-15-15 ร่วมกับปุ๋ยอินทรีย์', 'ฉีดพ่นธาตุอาหารเสริมทางใบ (แมกนีเซียม สังกะสี)');
    if (stats.bR > 0.18) advice.push('ตรวจโคนต้นว่ามีแผลเน่าหรือไม่ (โรครากเน่าโคนเน่า)', 'ตัดใบที่แห้งเสียทิ้ง และราดไตรโคเดอร์มารอบโคนต้น');
    if (est.dc !== null && est.dc < -8) advice.push('ตรวจใต้ใบหาเพลี้ยไก่แจ้/ไรแดง และตรวจการให้น้ำ');
    if (est.method === 'compare' && est.dh !== null && est.dh < 1 && refInfo.ref && daysBetween(refInfo.ref.date, todayStr()) > 45) advice.push('ต้นโตช้ากว่าปกติ พิจารณาเพิ่มปุ๋ยอินทรีย์และตรวจระบบน้ำ');
    if (!advice.length) advice.push('ใบมีสีเขียวดี ดูแลตามรอบปกติ', 'ถ่ายภาพติดตามทุก 2 สัปดาห์ จากจุดเดิม ให้เห็นทั้งต้น');
    const pct = (v) => (v >= 0 ? '+' : '') + fmtNum(v, 1) + '%';
    const parts = [];
    if (est.method === 'compare') parts.push(`เทียบกับภาพวันที่ ${fmtDate(refInfo.ref.date)}${est.dh !== null ? ' · ความสูง ' + pct(est.dh) : ''}${est.dc !== null ? ' · ทรงพุ่ม ' + pct(est.dc) : ''}`);
    parts.push(`ความเขียวของใบ ${stats.greenness}% · ความแน่นทรงพุ่ม ${Math.round(stats.density * 100)}%`);
    return { issues, advice: advice.join('\n'), summary: parts.join('\n') };
  },

  /* ค่าที่ต้องเก็บคู่กับรูป เพื่อเทียบครั้งต่อไป */
  metricsOf(mk) {
    if (!mk) return '';
    const r = (v) => Math.round(v * 1000) / 1000;
    return JSON.stringify({ top: r(mk.top), base: r(mk.base), x0: r(mk.x0), x1: r(mk.x1), ar: r(mk.ar) });
  }
};

/* ตัวแก้ไขเส้นวัดบนภาพ: ลากเส้นยอด/โคน/ซ้าย/ขวา */
function marksEditor(box, mk, onChange) {
  box.insertAdjacentHTML('beforeend', `<div class="mk-box"></div>
    <div class="mk mk-h mk-top" data-k="top"><span>ยอดต้น</span></div>
    <div class="mk mk-h mk-base" data-k="base"><span>โคนต้น</span></div>
    <div class="mk mk-v mk-l" data-k="x0"><span>ซ้าย</span></div>
    <div class="mk mk-v mk-r" data-k="x1"><span>ขวา</span></div>`);
  const el = (k) => box.querySelector(`[data-k="${k}"]`);
  const place = () => {
    el('top').style.top = mk.top * 100 + '%';
    el('base').style.top = mk.base * 100 + '%';
    el('x0').style.left = mk.x0 * 100 + '%';
    el('x1').style.left = mk.x1 * 100 + '%';
    ['x0', 'x1'].forEach((k) => { el(k).style.top = mk.top * 100 + '%'; el(k).style.height = (mk.base - mk.top) * 100 + '%'; });
    Object.assign(box.querySelector('.mk-box').style, { left: mk.x0 * 100 + '%', width: (mk.x1 - mk.x0) * 100 + '%', top: mk.top * 100 + '%', height: (mk.base - mk.top) * 100 + '%' });
  };
  box.querySelectorAll('.mk').forEach((h) => {
    h.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      h.setPointerCapture(e.pointerId); h.classList.add('drag');
      const k = h.dataset.k;
      const move = (ev) => {
        const r = box.getBoundingClientRect();
        let v = k === 'top' || k === 'base' ? (ev.clientY - r.top) / r.height : (ev.clientX - r.left) / r.width;
        v = clamp(v, 0, 1);
        if (k === 'top') v = Math.min(v, mk.base - 0.05);
        if (k === 'base') v = Math.max(v, mk.top + 0.05);
        if (k === 'x0') v = Math.min(v, mk.x1 - 0.05);
        if (k === 'x1') v = Math.max(v, mk.x0 + 0.05);
        mk[k] = v; place(); onChange(false);
      };
      const up = () => { h.classList.remove('drag'); h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); onChange(true); };
      h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    });
  });
  place();
}

/* ใช้ร่วมกับโค้ดเดิม (สรุปสีใบทั้งภาพ) */
function localAnalyze(canvas) {
  const cl = Vision.classify(canvas);
  const s = Vision.colorStats(cl, { top: 0, base: 1, x0: 0, x1: 1 });
  return { greenness: s.greenness, healthScore: s.healthScore, issues: [], advice: '', summary: `ความเขียวของใบ ${s.greenness}%` };
}
