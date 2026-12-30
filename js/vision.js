/* ===== DurianSmart – วิเคราะห์ภาพในเครื่อง (ไม่ใช้คีย์ ไม่ต้องใช้ AI ออนไลน์) =====
 * 1) แยกพิกเซลใบไม้ตามสี (เขียวเข้ม / เขียวอ่อน / เหลือง / น้ำตาล) – ตัดดิน/ลำต้น/หญ้าที่พื้นออก
 * 2) วางเส้นวัด 4 เส้นอัตโนมัติ: ยอดต้น, โคนต้น, ขอบทรงพุ่มซ้าย-ขวา (ผู้ใช้ลากปรับได้)
 * 3) แปลงเป็นเซนติเมตรด้วย "มาตราส่วนจริง" (เรียงตามความแม่นยำ)
 *      ก) วัตถุอ้างอิงที่รู้ความยาว (ไม้วัด / เสา QR / คน) วางข้างต้น
 *      ข) ระยะห่างจากจุดยืนถึงโคนต้น + มุมกล้อง (เลนส์มือถือ ≈ 26 มม. เทียบ 35 มม. หรืออ่านจาก EXIF)
 *      ค) เทียบกับเส้นวัดของภาพครั้งก่อนที่ถ่ายจุดเดิม (Ghost Overlay)
 *      ง) ประมาณจากอายุต้น (เมื่อไม่มีข้อมูลอื่น – คร่าวๆ)
 * 4) สีใบ + ความแน่นทรงพุ่ม (เฉพาะในทรงพุ่มจริง) → Health Score และอาการผิดปกติเบื้องต้น
 * เส้นวัดเก็บเป็นสัดส่วน 0–1 ของภาพ: { top, base, x0, x1, ar, rt, rb } (ar = กว้าง/สูง, rt/rb = วัตถุอ้างอิง)
 */
const LONG_MM = 34.6; // ด้านยาวของภาพ (หน่วยเทียบฟิล์ม 35 มม. สำหรับเซนเซอร์ 4:3)

const Vision = {
  SIZE: 240,

  /* ---------- ค่ากล้อง/ระยะที่จำไว้ ---------- */
  focal() { return num(localStorage.getItem('ds_focal')) || 26; },
  setFocal(f) { if (num(f) >= 10 && num(f) <= 200) localStorage.setItem('ds_focal', num(f)); },
  dist(treeId) { return num(localStorage.getItem('ds_dist_' + treeId)) ?? num(localStorage.getItem('ds_dist_last')); },
  setDist(treeId, d) {
    if (num(d) > 0) { localStorage.setItem('ds_dist_' + treeId, num(d)); localStorage.setItem('ds_dist_last', num(d)); }
  },

  /* แยกพิกเซล: 1=ใบเขียวเข้ม 4=ใบเขียวอ่อน/ซีด 2=ใบเหลือง 3=น้ำตาล/แห้ง 5=ดิน/พื้น(ไม่ใช่ใบ) 0=อื่นๆ (+ ความสว่าง lum) */
  classify(src, size) {
    const c = drawToCanvas(src, size || this.SIZE);
    const W = c.width, H = c.height;
    const { data } = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H);
    const m = new Uint8Array(W * H), lum = new Float32Array(W * H);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
      lum[p] = 0.299 * r + 0.587 * g + 0.114 * b;
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, s = d / (max || 1);
      if (max < 0.12 || s < 0.16) continue;
      let h;
      if (max === r) h = 60 * (((g - b) / d) % 6); else if (max === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4);
      if (h < 0) h += 360;
      if (h >= 64 && h <= 170) m[p] = (max > 0.62 && s < 0.5) || (h < 78 && max > 0.5) ? 4 : 1;
      else if (h >= 42 && h < 64 && s > 0.25) m[p] = 2;
      else if (h >= 12 && h < 42 && max < 0.75) m[p] = 3;
    }
    // ตัดดิน/ลำต้น/ใบไม้แห้งที่พื้นออก: พิกเซลเหลือง/น้ำตาลจะนับเป็น "ใบ" ก็ต่อเมื่ออยู่ท่ามกลางใบ
    const S = new Uint32Array((W + 1) * (H + 1)), SY = new Uint32Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) {
      let row = 0, rowY = 0;
      for (let x = 0; x < W; x++) {
        const v = m[y * W + x];
        row += v === 1 || v === 4 ? 1 : 0; rowY += v === 2 ? 1 : 0;
        S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row;
        SY[(y + 1) * (W + 1) + x + 1] = SY[y * (W + 1) + x + 1] + rowY;
      }
    }
    const rr = Math.max(3, Math.round(Math.min(W, H) * 0.035));
    const box = (A, x0, y0, x1, y1) => A[y1 * (W + 1) + x1] - A[y0 * (W + 1) + x1] - A[y1 * (W + 1) + x0] + A[y0 * (W + 1) + x0];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = y * W + x, v = m[p];
      if (v !== 2 && v !== 3) continue;
      const x0 = Math.max(0, x - rr), x1 = Math.min(W, x + rr + 1), y0 = Math.max(0, y - rr), y1 = Math.min(H, y + rr + 1);
      const n = (x1 - x0) * (y1 - y0), g = box(S, x0, y0, x1, y1) / n, ye = box(SY, x0, y0, x1, y1) / n;
      if (v === 3 && g + ye < 0.3) m[p] = 5;          // น้ำตาลที่ไม่มีใบรอบๆ = ดิน/ลำต้น
      else if (v === 2 && g < 0.12 && ye < 0.35) m[p] = 5; // เหลืองกระจัดกระจาย = หญ้าแห้ง/ดิน
    }
    return { m, lum, W, H, ar: W / H };
  },

  /* วางเส้นวัดอัตโนมัติ (prior = เส้นวัดครั้งก่อน ถ้ามี) */
  autoMarks({ m, W, H, ar }, prior) {
    const leaf = (v) => v === 1 || v === 2 || v === 4;
    const smooth = (a, k) => Array.from(a, (_, i) => { let s = 0, n = 0; for (let j = i - k; j <= i + k; j++) if (j >= 0 && j < a.length) { s += a[j]; n++; } return s / n; });
    // ยอดต้น: แถวแรกจากบนที่มีใบในแถบกลางภาพ 30–70% (ต้นที่เล็งไว้อยู่กลางภาพ)
    const bx0 = Math.round(W * 0.3), bx1 = Math.round(W * 0.7);
    const band = new Float32Array(H);
    for (let y = 0; y < H; y++) { let n = 0; for (let x = bx0; x < bx1; x++) if (leaf(m[y * W + x])) n++; band[y] = n / (bx1 - bx0); }
    const bs = smooth(band, 2);
    let top = 0; while (top < H - 1 && bs[top] < 0.03) top++;
    if (top >= H * 0.85) top = Math.round(H * 0.1);
    // โคนต้น: ใช้ตำแหน่งเดิมจากภาพครั้งก่อน (ถ่ายจุดเดิม) ถ้าไม่มีใช้ 92% ของภาพ — ผู้ใช้ลากให้ตรงพื้นดินที่โคนต้น
    const base = prior && prior.base ? prior.base : 0.92;
    // ขอบซ้าย-ขวา: ไล่จากกลางภาพออกไป ดูเฉพาะครึ่งบนของทรงพุ่ม (หลบหญ้าที่พื้น)
    const yA = top, yB = Math.max(top + 2, Math.round(top + (base * H - top) * 0.6));
    const col = new Float32Array(W);
    for (let x = 0; x < W; x++) { let n = 0; for (let y = yA; y < yB; y++) if (leaf(m[y * W + x])) n++; col[x] = n / Math.max(1, yB - yA); }
    const cs = smooth(col, 2);
    const t = 0.22, gap = Math.max(2, Math.round(W * 0.015));
    const c0 = Math.round(W / 2);
    const extend = (dir) => { let last = c0, miss = 0; for (let x = c0 + dir; x >= 0 && x < W; x += dir) { if (cs[x] >= t) { last = x; miss = 0; } else if (++miss > gap) break; } return last; };
    let x0 = extend(-1) / W, x1 = (extend(1) + 1) / W;
    const hPx = (base - top / H) * H;
    if (prior && prior.x1 > prior.x0 && (x1 - x0 > 0.85 || x1 - x0 < 0.1)) {
      x0 = prior.x0; x1 = prior.x1;
    } else if (x1 - x0 > 0.88 || x1 - x0 < 0.1 || Math.max(0.5 - x0, x1 - 0.5) > 2 * Math.max(0.01, Math.min(0.5 - x0, x1 - 0.5))) {
      // ฉากหลังรก (หญ้า/ต้นอื่น) หรือซ้าย-ขวาไม่สมดุล → ใช้สัดส่วนทรงพุ่มทุเรียนทั่วไป (กว้าง ≈ 0.6 × สูง)
      const half = Math.min(0.45, (hPx * 0.6) / W / 2);
      x0 = 0.5 - half; x1 = 0.5 + half;
    }
    const out = { top: top / H, base, x0: clamp(x0, 0.02, 0.9), x1: clamp(x1, 0.1, 0.98), ar };
    if (prior && prior.rt !== undefined && prior.rb > prior.rt) { out.rt = prior.rt; out.rb = prior.rb; }
    else { out.rt = clamp(base - 0.25, 0.05, 0.9); out.rb = base; }
    return out;
  },

  /* ขอบล่างของทรงพุ่ม (ใต้จากนี้เป็นลำต้น/โคน) – ใช้วัดความแน่นเฉพาะทรงพุ่ม */
  canopyBottom({ m, W, H }, X0, X1, Y0, Y1) {
    const cov = [];
    for (let y = Y0; y < Y1; y++) { let n = 0; for (let x = X0; x < X1; x++) { const v = m[y * W + x]; if (v === 1 || v === 2 || v === 4) n++; } cov.push(n / Math.max(1, X1 - X0)); }
    let seen = false;
    for (let i = 0; i < cov.length - 3; i++) {
      if (cov[i] >= 0.3) seen = true;
      else if (seen && cov[i] < 0.1 && cov[i + 1] < 0.1 && cov[i + 2] < 0.1) return Math.max(Y0 + i, Math.round(Y0 + (Y1 - Y0) * 0.35));
    }
    return Y1;
  },

  /* สีใบ / ความแน่น / ความสมดุลซ้าย-ขวา / คุณภาพภาพ ในทรงพุ่มที่วัด */
  colorStats(cl, mk) {
    const { m, lum, W, H } = cl;
    const X0 = Math.max(0, Math.floor(mk.x0 * W)), X1 = Math.min(W, Math.ceil(mk.x1 * W));
    const Y0 = Math.max(0, Math.floor(mk.top * H)), YB = Math.min(H, Math.ceil(mk.base * H));
    // ตัดแถบพื้นดินช่วงล่าง 4% ของความสูงต้นออก
    const Y1g = Math.max(Y0 + 2, Math.round(YB - (YB - Y0) * 0.04));
    const Y1 = this.canopyBottom(cl, X0, X1, Y0, Y1g);
    const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2, rx = Math.max(1, (X1 - X0) / 2), ry = Math.max(1, (Y1 - Y0) / 2);
    let dg = 0, lg = 0, yellow = 0, brown = 0, ell = 0, leafEll = 0, left = 0, right = 0;
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
      const v = m[y * W + x];
      if (v === 1) dg++; else if (v === 4) lg++; else if (v === 2) yellow++; else if (v === 3) brown++;
      const isLeaf = v === 1 || v === 2 || v === 4 || v === 3;
      if (isLeaf) { if (x < cx) left++; else right++; }
      const e = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (e <= 1) { ell++; if (isLeaf) leafEll++; }
    }
    const vegN = dg + lg + yellow + brown;
    const veg = vegN || 1;
    const density = ell ? leafEll / ell : 0;
    const R = { dg: dg / veg, lg: lg / veg, y: yellow / veg, b: brown / veg };
    const greenness = vegN ? Math.round((R.dg + R.lg) * 100) : 0;
    const symmetry = left + right ? Math.abs(left - right) / (left + right) : 0;
    // คุณภาพภาพ: ความสว่างเฉลี่ย + ความคมชัด (Laplacian) ในกรอบ
    let ls = 0, n = 0, lap = 0, lap2 = 0, ln = 0;
    for (let y = Math.max(1, Y0); y < Math.min(H - 1, Y1); y++) for (let x = Math.max(1, X0); x < Math.min(W - 1, X1); x++) {
      const p = y * W + x; ls += lum[p]; n++;
      const L = 4 * lum[p] - lum[p - 1] - lum[p + 1] - lum[p - W] - lum[p + W]; lap += L; lap2 += L * L; ln++;
    }
    const bright = n ? ls / n : 0.5;
    const sharp = ln ? (lap2 / ln - (lap / ln) ** 2) * 1e4 : 0;
    const area = (mk.x1 - mk.x0) * (mk.base - mk.top);
    // คะแนน: เริ่ม 100 หักตามสัดส่วนใบเหลือง/น้ำตาล (เกินระดับปกติ) ทรงพุ่มโปร่ง และใบซีด
    const score = 100
      - Math.max(0, R.y - 0.04) * 120
      - Math.max(0, R.b - 0.04) * 170
      - Math.max(0, 0.45 - density) * 90
      - Math.max(0, R.lg - 0.5) * 30;
    return {
      ...R, greenness, density, symmetry, bright, sharp, area, vegFrac: ell ? vegN / Math.max(1, (X1 - X0) * (Y1 - Y0)) : 0,
      canopyBottom: Y1 / H,
      yR: R.y, bR: R.b,
      healthScore: vegN < 30 ? 0 : clamp(Math.round(score), 0, 100)
    };
  },

  /* โหลดรูป (รวมรูปจาก Google Drive) มาวิเคราะห์ได้ */
  loadImage(src, ms = 15000) {
    return new Promise((res, rej) => {
      const img = new Image();
      if (!/^data:|^blob:/.test(src)) img.crossOrigin = 'anonymous';
      const t = setTimeout(() => rej(new Error('timeout')), ms);
      img.onload = () => { clearTimeout(t); res(img); };
      img.onerror = () => { clearTimeout(t); rej(new Error('load')); };
      img.src = src;
    });
  },
  /* โหลดรูปของผลตรวจ (ในเครื่อง → Drive → ผ่าน Apps Script) */
  async loadPhoto(p) {
    const tries = [];
    if (p.localUrl) tries.push(() => this.loadImage(p.localUrl));
    if (photoSrc(p)) tries.push(() => this.loadImage(photoSrc(p, 1600)));
    if (p.fileId && DS.mode === 'live') tries.push(async () => {
      const j = await DS.apiGet({ action: 'image', id: p.fileId });
      return this.loadImage(`data:${j.mime || 'image/jpeg'};base64,${j.data}`);
    });
    for (const t of tries) {
      try {
        const img = await t();
        drawToCanvas(img, 16).getContext('2d').getImageData(0, 0, 1, 1); // ตรวจว่าอ่านพิกเซลได้ (ไม่ติด CORS)
        return img;
      } catch (e) { }
    }
    throw new Error('โหลดรูปไม่ได้');
  },

  /* ภาพอ้างอิงครั้งก่อนที่มีค่าความสูง + เส้นวัด (exclude = ผลตรวจที่กำลังแทนที่) */
  async reference(treeId, exclude) {
    const ref = Calc.photosOf(treeId).filter((p) => photoSrc(p) && num(p.height) && (!exclude || (p.id !== exclude.id && String(p.date) <= String(exclude.date)))).pop();
    if (!ref) return { ref: null, marks: null };
    const saved = parseJSON(ref.metrics, null);
    if (saved && saved.base && saved.top !== undefined) return { ref, marks: saved, saved: true };
    try { const img = await this.loadPhoto(ref); return { ref, marks: this.autoMarks(this.classify(img)), saved: false }; } catch (e) { }
    return { ref, marks: null };
  },

  /* ประมาณขนาดจากอายุต้น (ใช้เมื่อยังไม่เคยวัดเลย – ค่าคร่าวๆ) */
  byAge(plantDate) {
    const yrs = plantDate ? Math.max(0, daysBetween(plantDate, todayStr()) / 365.25) : 1;
    return Math.round(Math.min(1200, 60 + 75 * yrs) / 5) * 5;
  },

  /* ขนาดจริงของภาพทั้งภาพ (ซม.) ที่ระยะ d เมตร: { w, h } */
  frameSpan(ar, dM, focal) {
    const longCm = dM * 100 * LONG_MM / (focal || this.focal());
    return ar >= 1 ? { w: longCm, h: longCm / ar } : { h: longCm, w: longCm * ar };
  },

  /* คำนวณความสูง/ทรงพุ่มจากเส้นวัด + มาตราส่วน
   * cal = { mode: 'ref'|'dist'|'auto', dist (ม.), focal (มม.), refLen (ซม.) } */
  estimate(tree, mk, refInfo, cal = {}) {
    const notes = [];
    const hFrac = Math.max(0.01, mk.base - mk.top);   // ความสูงต้น (สัดส่วนความสูงภาพ)
    const wFrac = Math.max(0.01, mk.x1 - mk.x0);      // ความกว้าง (สัดส่วนความกว้างภาพ)
    const aspect = (wFrac * mk.ar) / hFrac;           // กว้าง/สูง ของต้นจริง
    const ref = refInfo && refInfo.ref, rm = refInfo && refInfo.marks;
    let height = null, canopy = null, method;
    if (cal.mode === 'ref' && num(cal.refLen) > 0 && mk.rb > mk.rt) {
      method = 'ref';
      const k = num(cal.refLen) / (mk.rb - mk.rt);    // ซม. ต่อ 1 เท่าของความสูงภาพ
      height = hFrac * k; canopy = wFrac * mk.ar * k;
      if (mk.rb - mk.rt < 0.05) notes.push('วัตถุอ้างอิงเล็กมากในภาพ ผลอาจคลาดเคลื่อน — ใช้วัตถุที่ยาวขึ้นหรือเข้าใกล้ขึ้น');
    } else if (cal.mode !== 'auto' && num(cal.dist) > 0) {
      method = 'dist';
      const span = this.frameSpan(mk.ar, num(cal.dist), num(cal.focal));
      height = hFrac * span.h; canopy = wFrac * span.w;
    } else if (ref && rm && rm.base > rm.top) {
      method = 'compare';
      const rH = num(ref.height), rC = num(ref.canopy);
      const k = hFrac / (rm.base - rm.top);
      const kc = clamp(k, 0.7, 1.8);
      if (kc !== k) notes.push('ขนาดในภาพต่างจากครั้งก่อนมาก — ยืนถ่ายจุดเดิมหรือใส่ "ระยะห่าง" เพื่อวัดตรง');
      height = rH * kc;
      if (rC && rm.x1 > rm.x0) canopy = rC * clamp(wFrac / (rm.x1 - rm.x0), 0.6, 1.8);
      else canopy = height * aspect;
      if (!refInfo.saved) notes.push('ภาพครั้งก่อนยังไม่มีเส้นวัด ระบบวางให้อัตโนมัติ ค่าอาจคลาดเคลื่อน');
      notes.push('ใช้การเทียบกับภาพครั้งก่อน — ถ้าค่าครั้งก่อนไม่ถูก ค่านี้จะคลาดตาม แนะนำใส่ "ระยะห่าง" หรือ "วัตถุอ้างอิง"');
    } else {
      method = 'age';
      height = ref && num(ref.height) ? num(ref.height) : this.byAge(tree.plantDate);
      canopy = height * aspect;
      notes.push('ยังไม่มีมาตราส่วน: ค่าที่แสดงเป็นการประมาณคร่าวๆ — ใส่ "ระยะห่างจากต้น" (นับก้าว) หรือวางไม้วัดข้างต้น เพื่อให้วัดได้จริง');
    }
    if (mk.top < 0.015) notes.push('ยอดต้นชนขอบบนของภาพ — ถอยออกให้เห็นทั้งต้น ไม่งั้นความสูงจะต่ำกว่าจริง');
    if (mk.base > 0.985) notes.push('โคนต้นชนขอบล่างของภาพ — ถอยออกให้เห็นพื้นดินที่โคนต้น');
    if (method === 'dist' && height > 2500) notes.push('ค่าสูงผิดปกติ — ตรวจตัวเลขระยะห่าง (เมตร) และเส้นวัด');
    const r5 = (v) => v === null ? null : Math.max(5, Math.round(v / 5) * 5);
    height = r5(height); canopy = r5(canopy);
    let dh = null, dc = null;
    if (ref && num(ref.height) && height) dh = (height / num(ref.height) - 1) * 100;
    if (ref && num(ref.canopy) && canopy) dc = (canopy / num(ref.canopy) - 1) * 100;
    const acc = { ref: 'แม่นยำสูง (±5%)', dist: 'แม่นยำปานกลาง (±10%)', compare: 'ประมาณจากภาพเดิม', age: 'ประมาณคร่าวๆ' }[method];
    return { height, canopy, dh, dc, method, acc, notes };
  },

  /* ประวัติการดูแลล่าสุดของต้น (จำนวนวันนับจากครั้งล่าสุด) */
  careStatus(tree) {
    const acts = Calc.activitiesOf(tree.id).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const last = (fn) => { const a = acts.find(fn); return a ? { days: daysBetween(a.date, todayStr()), a } : null; };
    return {
      fert: last((a) => a.type === 'fertilizer'),
      tricho: last((a) => /ไตรโค/.test(a.product || '')),
      water: last((a) => a.type === 'water'),
      treat: last((a) => a.type === 'treat'),
      prune: last((a) => a.type === 'prune')
    };
  },
  /* ฝนสะสม 7 วันที่ผ่านมา (มม.) จากข้อมูลอากาศ ถ้ามี */
  async rain7() {
    try {
      const w = await Promise.race([Weather.get(), new Promise((_, r) => setTimeout(() => r(new Error('t')), 4000))]);
      const P = typeof PAST !== 'undefined' ? PAST : 7;
      return w.daily.precipitation_sum.slice(0, P).reduce((s, v) => s + (v || 0), 0);
    } catch (e) { return null; }
  },
  /* ปริมาณปุ๋ย 15-15-15 ต่อต้นต่อครั้ง ตามอายุ (แนวทางทั่วไป) */
  fertDose(yrs) {
    if (yrs < 1) return '100–200 กรัม';
    if (yrs < 2) return '200–300 กรัม';
    if (yrs < 3) return '300–500 กรัม';
    if (yrs < 5) return '0.5–1 กก.';
    return '1–2 กก.';
  },
  /* อัตราโตอ้างอิง (ซม./เดือน) ตามอายุ – ค่าคร่าวๆ */
  growthRef(yrs) { return yrs < 3 ? [4, 10] : yrs < 6 ? [3, 8] : [1, 4]; },

  /* วินิจฉัยละเอียด: สรุปสภาพ + ผลตรวจรายข้อ + สิ่งที่ควรทำเรียงตามความสำคัญ */
  diagnose(tree, s, est, refInfo, care, rain) {
    const yrs = tree.plantDate ? Math.max(0, daysBetween(tree.plantDate, todayStr()) / 365.25) : 1;
    const pct = (v) => Math.round(v * 100) + '%';
    const checks = [], actions = [], issues = [];
    const act = (pri, title, how) => actions.push({ pri, title, how });

    // 1) คุณภาพภาพ
    const q = [];
    if (s.bright < 0.22) q.push('ภาพมืด'); else if (s.bright > 0.78) q.push('ภาพสว่างจ้า');
    if (s.sharp < 60) q.push('ภาพเบลอ/ไม่คมชัด');
    if (s.area < 0.12) q.push('ต้นเล็กในภาพ ควรเข้าใกล้ขึ้น');
    if (est.notes.some((n) => /ชนขอบ/.test(n))) q.push('ต้นเกินกรอบภาพ');
    checks.push({ k: 'คุณภาพภาพ', v: q.length ? q.join(' · ') : 'ดี ชัดเจน', lv: q.length ? 'warn' : 'good' });
    if (q.length) act(3, 'ถ่ายใหม่ให้ชัดขึ้น (ถ้าทำได้)', 'ถ่ายช่วงเช้า/เย็น หันหลังให้แดด ถือนิ่ง ให้เห็นทั้งต้นตั้งแต่โคนถึงยอด');

    // 2) ขนาด + ความแม่นยำ
    checks.push({ k: 'ขนาดต้น', v: `สูง ${fmtNum(est.height)} ซม. · ทรงพุ่ม ${fmtNum(est.canopy)} ซม. (${est.acc})`, lv: est.method === 'ref' || est.method === 'dist' ? 'good' : 'warn' });
    // 3) สีใบ
    checks.push({ k: 'สีใบ (เฉพาะในทรงพุ่ม)', v: `เขียวเข้ม ${pct(s.dg)} · เขียวอ่อน ${pct(s.lg)} · เหลือง ${pct(s.y)} · น้ำตาล ${pct(s.b)}`, lv: s.y > 0.22 || s.b > 0.18 ? 'bad' : s.y > 0.12 || s.b > 0.1 ? 'warn' : 'good', bar: s });
    // 4) ความแน่นทรงพุ่ม
    checks.push({ k: 'ความแน่นทรงพุ่ม', v: `${pct(s.density)} ${s.density >= 0.55 ? '(แน่นดี)' : s.density >= 0.35 ? '(ปานกลาง)' : '(โปร่ง ใบน้อย)'}`, lv: s.density >= 0.55 ? 'good' : s.density >= 0.35 ? 'warn' : 'bad' });
    // 5) ทรงต้น
    const lean = s.symmetry > 0.35;
    checks.push({ k: 'ทรงต้น', v: lean ? 'ทรงพุ่มเอียงไปด้านหนึ่ง' : 'สมดุลซ้าย-ขวา', lv: lean ? 'warn' : 'good' });
    // 6) การเติบโต
    let growthTxt = 'ยังเทียบไม่ได้ (ต้องมีผลวัดครั้งก่อน)', glv = 'none', slow = false;
    if (refInfo && refInfo.ref && num(refInfo.ref.height) && est.height) {
      const days = Math.max(1, daysBetween(refInfo.ref.date, todayStr()));
      const cm = (est.height - num(refInfo.ref.height));
      const perM = cm / days * 30;
      const [lo, hi] = this.growthRef(yrs);
      if (days >= 20 && est.method !== 'age') {
        slow = perM < lo;
        growthTxt = `${cm >= 0 ? '+' : ''}${fmtNum(cm)} ซม. ใน ${days} วัน ≈ ${fmtNum(perM, 1)} ซม./เดือน (อ้างอิง ${lo}–${hi})`;
        glv = slow ? 'warn' : 'good';
      } else { growthTxt = `${cm >= 0 ? '+' : ''}${fmtNum(cm)} ซม. ใน ${days} วัน (${days < 20 ? 'ห่างกันน้อยเกินไปที่จะสรุป' : 'ยังไม่มีมาตราส่วนจริง'})`; }
    }
    checks.push({ k: 'การเติบโต', v: growthTxt, lv: glv });
    // 7) การดูแลล่าสุด
    const d = (x) => x ? x.days + ' วัน' : 'ไม่มีบันทึก';
    checks.push({ k: 'ดูแลล่าสุด', v: `ปุ๋ย ${d(care.fert)} · ไตรโคฯ ${d(care.tricho)} · รดน้ำ ${d(care.water)}${rain !== null ? ` · ฝน 7 วัน ${fmtNum(rain)} มม.` : ''}`, lv: 'none' });

    // ===== วิเคราะห์สาเหตุ + สิ่งที่ควรทำ =====
    const noFert = !care.fert || care.fert.days > 45;
    const wet = rain !== null && rain > 60, dry = rain !== null && rain < 5;
    if (s.y > 0.22) {
      issues.push({ name: 'ใบเหลือง ' + pct(s.y), severity: s.y > 0.35 ? 'high' : 'medium', confidence: Math.round(clamp(50 + s.y * 120, 50, 95)), symptoms: noFert ? 'น่าจะขาดธาตุอาหาร (ไม่ได้ใส่ปุ๋ยนาน)' : 'ใส่ปุ๋ยแล้วยังเหลือง → สงสัยปัญหาราก/น้ำ' });
      if (noFert) act(1, 'ใส่ปุ๋ยบำรุงต้น', `ปุ๋ย 15-15-15 ประมาณ ${this.fertDose(yrs)}/ต้น + ปุ๋ยอินทรีย์ 2–3 กก. หว่านรอบทรงพุ่ม (ไม่ชิดโคน) แล้วรดน้ำตาม และฉีดธาตุอาหารเสริมทางใบ (แมกนีเซียม/สังกะสี)`);
      else act(1, 'ตรวจรากและความชื้นดิน', 'ขุดดูรากฝอยที่ขอบทรงพุ่ม ถ้ารากดำ/เปื่อย = รากเน่า ราดสารฟอสอีทิล-อะลูมิเนียม หรือเมทาแลกซิลตามฉลาก' + (wet ? ' · ฝนตกมาก ดินแฉะ: งดรดน้ำ ทำทางระบายน้ำ' : ''));
    }
    if (s.b > 0.18) {
      issues.push({ name: 'ใบแห้ง/ใบไหม้ ' + pct(s.b), severity: s.b > 0.3 ? 'high' : 'medium', confidence: Math.round(clamp(50 + s.b * 120, 50, 95)), symptoms: dry ? 'อากาศแล้ง อาจขาดน้ำ' : 'อาจเป็นโรคใบไหม้/ใบติด' });
      if (dry && (!care.water || care.water.days > 3)) act(1, 'รดน้ำด่วน', 'รดรอบทรงพุ่มช่วงเช้า/เย็น (ดูปริมาณที่แนะนำในหน้าหลัก) และคลุมโคนด้วยฟาง/ใบไม้แห้งรักษาความชื้น');
      else act(1, 'จัดการใบไหม้', 'ตัดใบ/กิ่งที่เป็นโรคไปทำลายนอกแปลง พ่นสารป้องกันเชื้อรา (เช่น คอปเปอร์ออกซีคลอไรด์) ตามฉลาก เว้น 7–10 วัน');
    }
    if (s.lg > 0.45 && s.y <= 0.22) {
      issues.push({ name: 'ใบสีอ่อนมาก ' + pct(s.lg), severity: 'low', confidence: 60, symptoms: 'ใบอ่อนแตกใหม่ หรือใบซีด' });
      act(2, 'เฝ้าระวังแมลงช่วงแตกใบอ่อน', 'ตรวจใต้ใบอ่อนทุก 3–4 วัน หาเพลี้ยไก่แจ้/เพลี้ยไฟ ถ้าพบมากให้พ่นสารตามฉลาก · ถ้าเป็นใบแก่ที่ซีด ให้เพิ่มปุ๋ยไนโตรเจน');
    }
    if (s.density < 0.35) {
      issues.push({ name: 'ทรงพุ่มโปร่ง ใบน้อย', severity: s.density < 0.2 ? 'medium' : 'low', confidence: 60, symptoms: 'ใบร่วง หรือต้นยังเล็ก' });
      act(2, 'ตรวจสาเหตุใบร่วง', 'ดูโคนต้นว่ามีแผลน้ำยางไหล/เปลือกเน่าหรือไม่ (รากเน่าโคนเน่า) และราดไตรโคเดอร์มารอบโคน');
    }
    if (est.dc !== null && est.dc < -8 && est.method !== 'age') issues.push({ name: 'ทรงพุ่มเล็กลงจากครั้งก่อน', severity: est.dc < -15 ? 'high' : 'medium', symptoms: 'ใบร่วง หรือเพิ่งตัดแต่งกิ่ง' });
    if (lean) act(3, 'ตัดแต่งให้ทรงสมดุล', 'ตัดกิ่งด้านที่หนาเกิน ค้ำกิ่งที่เอนกันลมโยก');
    if (slow) act(2, 'ต้นโตช้ากว่าปกติ', `เพิ่มปุ๋ยอินทรีย์ ตรวจระบบน้ำ และดูว่ามีวัชพืชแย่งอาหารรอบโคนหรือไม่`);
    if (!care.tricho || care.tricho.days > 90) act(3, 'ราดไตรโคเดอร์มาป้องกันรากเน่า', 'ผสมตามฉลาก ราดรอบโคนและใต้ทรงพุ่ม ทุก 1–3 เดือน (ช่วงดินชื้น)');
    if (noFert && s.y <= 0.22) act(3, 'ถึงรอบใส่ปุ๋ย', `ไม่ได้ใส่ปุ๋ย ${care.fert ? care.fert.days + ' วัน' : '(ไม่มีบันทึก)'} · 15-15-15 ประมาณ ${this.fertDose(yrs)}/ต้น`);
    if (dry && (!care.water || care.water.days > 3) && s.b <= 0.18) act(2, 'ให้น้ำ', 'ไม่มีฝนมาหลายวัน รดน้ำรอบทรงพุ่มช่วงเช้า/เย็น');
    if (!actions.length) act(3, 'ดูแลตามรอบปกติ', 'ต้นสมบูรณ์ดี ถ่ายภาพติดตามทุก 2 สัปดาห์ จากจุดเดิม');
    actions.sort((a, b) => a.pri - b.pri);

    // ===== สรุปสั้น =====
    const main = issues.filter((i) => i.severity !== 'low')[0] || issues[0];
    const verdict = !issues.length
      ? `สภาพดี ใบเขียว ${pct(s.dg + s.lg)} ทรงพุ่ม${s.density >= 0.55 ? 'แน่น' : 'ปานกลาง'}`
      : `ควรดูแล: ${main.name}${main.symptoms ? ' — ' + main.symptoms : ''}`;
    const sizeTxt = est.height ? `สูง ≈ ${fmtNum(est.height)} ซม. · ทรงพุ่ม ≈ ${fmtNum(est.canopy)} ซม.` : '';
    const summary = [verdict, sizeTxt, refInfo && refInfo.ref && est.dh !== null && est.method !== 'age' ? `เทียบ ${fmtDate(refInfo.ref.date)}: สูง ${est.dh >= 0 ? '+' : ''}${fmtNum(est.dh, 1)}%` : ''].filter(Boolean).join('\n');
    const PRI = { 1: 'ด่วน', 2: 'ควรทำ', 3: 'ติดตาม' };
    const advice = actions.map((a) => `[${PRI[a.pri]}] ${a.title}: ${a.how}`).join('\n');
    return { verdict, checks, actions, issues, summary, advice };
  },

  /* ค่าที่ต้องเก็บคู่กับรูป เพื่อเทียบครั้งต่อไป */
  metricsOf(mk, cal, est) {
    if (!mk) return '';
    const r = (v) => Math.round(v * 1000) / 1000;
    const o = { top: r(mk.top), base: r(mk.base), x0: r(mk.x0), x1: r(mk.x1), ar: r(mk.ar) };
    if (est) o.m = est.method;
    if (cal && est && est.method === 'dist') { o.d = num(cal.dist); o.f = num(cal.focal); }
    if (cal && est && est.method === 'ref') { o.rt = r(mk.rt); o.rb = r(mk.rb); o.rl = num(cal.refLen); }
    return JSON.stringify(o);
  }
};

/* อ่านทางยาวโฟกัส (เทียบฟิล์ม 35 มม.) จาก EXIF ของไฟล์ JPEG – ถ้าไม่มีคืน null */
async function readExifFocal35(file) {
  try {
    const buf = await file.slice(0, 256 * 1024).arrayBuffer();
    const v = new DataView(buf);
    if (v.getUint16(0) !== 0xFFD8) return null;
    let o = 2;
    while (o + 4 < v.byteLength) {
      const mk = v.getUint16(o), len = v.getUint16(o + 2);
      if (mk === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) {
        const t = o + 10, le = v.getUint16(t) === 0x4949;
        const u16 = (p) => v.getUint16(t + p, le), u32 = (p) => v.getUint32(t + p, le);
        const ifd = (p, want) => { const n = u16(p); for (let i = 0; i < n; i++) { const e = p + 2 + i * 12; if (u16(e) === want) return e; } return -1; };
        const e0 = ifd(u32(4), 0x8769); if (e0 < 0) return null;
        const exif = u32(e0 + 8);
        const e35 = ifd(exif, 0xA405);
        if (e35 >= 0) { const f = u16(e35 + 8); return f > 5 ? f : null; }
        return null;
      }
      if ((mk & 0xFF00) !== 0xFF00) break;
      o += 2 + len;
    }
  } catch (e) { }
  return null;
}

/* ตัวแก้ไขเส้นวัดบนภาพ: ลากเส้นยอด/โคน/ซ้าย/ขวา (+ วัตถุอ้างอิง บน/ล่าง) */
function marksEditor(box, mk, onChange) {
  box.insertAdjacentHTML('beforeend', `<div class="mk-box"></div><div class="mk-refbar"></div>
    <div class="mk mk-h mk-top" data-k="top"><span>ยอดต้น</span></div>
    <div class="mk mk-h mk-base" data-k="base"><span>โคนต้น</span></div>
    <div class="mk mk-v mk-l" data-k="x0"><span>ซ้าย</span></div>
    <div class="mk mk-v mk-r" data-k="x1"><span>ขวา</span></div>
    <div class="mk mk-h mk-ref mk-rt" data-k="rt"><span>วัตถุอ้างอิง (บน)</span></div>
    <div class="mk mk-h mk-ref mk-rb" data-k="rb"><span>วัตถุอ้างอิง (ล่าง)</span></div>`);
  const el = (k) => box.querySelector(`[data-k="${k}"]`);
  const place = () => {
    el('top').style.top = mk.top * 100 + '%';
    el('base').style.top = mk.base * 100 + '%';
    el('x0').style.left = mk.x0 * 100 + '%';
    el('x1').style.left = mk.x1 * 100 + '%';
    el('rt').style.top = mk.rt * 100 + '%';
    el('rb').style.top = mk.rb * 100 + '%';
    ['x0', 'x1'].forEach((k) => { el(k).style.top = mk.top * 100 + '%'; el(k).style.height = (mk.base - mk.top) * 100 + '%'; });
    Object.assign(box.querySelector('.mk-box').style, { left: mk.x0 * 100 + '%', width: (mk.x1 - mk.x0) * 100 + '%', top: mk.top * 100 + '%', height: (mk.base - mk.top) * 100 + '%' });
    Object.assign(box.querySelector('.mk-refbar').style, { top: mk.rt * 100 + '%', height: (mk.rb - mk.rt) * 100 + '%' });
    box.classList.toggle('use-ref', !!mk.useRef);
  };
  box.querySelectorAll('.mk').forEach((h) => {
    h.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      h.setPointerCapture(e.pointerId); h.classList.add('drag');
      const k = h.dataset.k;
      const move = (ev) => {
        const r = box.getBoundingClientRect();
        let v = k === 'x0' || k === 'x1' ? (ev.clientX - r.left) / r.width : (ev.clientY - r.top) / r.height;
        v = clamp(v, 0, 1);
        if (k === 'top') v = Math.min(v, mk.base - 0.05);
        if (k === 'base') v = Math.max(v, mk.top + 0.05);
        if (k === 'x0') v = Math.min(v, mk.x1 - 0.05);
        if (k === 'x1') v = Math.max(v, mk.x0 + 0.05);
        if (k === 'rt') v = Math.min(v, mk.rb - 0.02);
        if (k === 'rb') v = Math.max(v, mk.rt + 0.02);
        mk[k] = v; place(); onChange(false);
      };
      const up = () => { h.classList.remove('drag'); h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); onChange(true); };
      h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    });
  });
  place();
  return { place };
}

/* ใช้ร่วมกับโค้ดเดิม (สรุปสีใบทั้งภาพ) */
function localAnalyze(canvas) {
  const cl = Vision.classify(canvas);
  const s = Vision.colorStats(cl, { top: 0, base: 1, x0: 0, x1: 1 });
  return { greenness: s.greenness, healthScore: s.healthScore, issues: [], advice: '', summary: `ความเขียวของใบ ${s.greenness}%` };
}
