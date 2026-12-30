/* ===== DurianSmart – วิเคราะห์ภาพในเครื่อง (ไม่ใช้คีย์ ไม่ต้องใช้ AI ออนไลน์) =====
 * 1) แยกพิกเซลใบไม้ตามสี (เขียว / เหลือง / น้ำตาล)
 * 2) วางเส้นวัด 4 เส้นอัตโนมัติ: ยอดต้น, โคนต้น, ขอบทรงพุ่มซ้าย-ขวา (ผู้ใช้ลากปรับได้)
 * 3) เทียบกับเส้นวัดของภาพครั้งก่อนที่ถ่ายจุดเดิม (Ghost Overlay) → ความสูง/ทรงพุ่มใหม่
 * 4) ความเขียว + ความแน่นของใบในกรอบ → Health Score และอาการผิดปกติเบื้องต้น
 * เส้นวัดเก็บเป็นสัดส่วน 0–1 ของภาพ: { top, base, x0, x1, ar } (ar = กว้าง/สูง ของภาพ)
 */
const Vision = {
  SIZE: 240,

  /* แยกพิกเซล: 1=ใบเขียวเข้ม 4=ใบเขียวอ่อน/ซีด 2=ใบเหลือง 3=น้ำตาล/แห้ง 0=อื่นๆ (+ ความสว่าง lum) */
  classify(src) {
    const c = drawToCanvas(src, this.SIZE);
    const W = c.width, H = c.height;
    const { data } = c.getContext('2d').getImageData(0, 0, W, H);
    const m = new Uint8Array(W * H), lum = new Float32Array(W * H);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
      lum[p] = 0.299 * r + 0.587 * g + 0.114 * b;
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, s = d / (max || 1);
      if (max < 0.12 || s < 0.18) continue;
      let h;
      if (max === r) h = 60 * (((g - b) / d) % 6); else if (max === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4);
      if (h < 0) h += 360;
      if (h >= 64 && h <= 165) m[p] = (max > 0.62 && s < 0.5) || (h < 78 && max > 0.5) ? 4 : 1;
      else if (h >= 40 && h < 64) m[p] = 2;
      else if (h >= 15 && h < 40 && max < 0.7) m[p] = 3;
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

  /* สีใบ / ความแน่น / ความสมดุลซ้าย-ขวา / คุณภาพภาพ ในกรอบที่วัด */
  colorStats({ m, lum, W, H }, mk) {
    const X0 = Math.floor(mk.x0 * W), X1 = Math.ceil(mk.x1 * W), Y0 = Math.floor(mk.top * H), Y1 = Math.ceil(mk.base * H);
    const XM = (X0 + X1) / 2;
    let dg = 0, lg = 0, yellow = 0, brown = 0, box = 0, left = 0, right = 0;
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
      box++; const v = m[y * W + x];
      if (v === 1) dg++; else if (v === 4) lg++; else if (v === 2) yellow++; else if (v === 3) brown++;
      if (v === 1 || v === 2 || v === 4) { if (x < XM) left++; else right++; }
    }
    const veg = dg + lg + yellow + brown || 1;
    const density = box ? (dg + lg + yellow) / box : 0;
    const R = { dg: dg / veg, lg: lg / veg, y: yellow / veg, b: brown / veg };
    const greenness = Math.round((R.dg + R.lg) * 100);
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
    let score = 100 - R.y * 110 - R.b * 160 - Math.max(0, 0.3 - density) * 120 - Math.max(0, R.lg - 0.45) * 30;
    return {
      ...R, greenness, density, symmetry, bright, sharp, area,
      yR: R.y, bR: R.b,
      healthScore: clamp(Math.round(score), 0, 100)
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
    if (est.notes.some((n) => /ชนขอบ/.test(n))) q.push('ยอดต้นเกินกรอบ');
    checks.push({ k: 'คุณภาพภาพ', v: q.length ? q.join(' · ') : 'ดี ชัดเจน', lv: q.length ? 'warn' : 'good' });
    if (q.length) act(3, 'ถ่ายใหม่ให้ชัดขึ้น (ถ้าทำได้)', 'ถ่ายช่วงเช้า/เย็น หันหลังให้แดด ถือนิ่ง ให้เห็นทั้งต้นตั้งแต่โคนถึงยอด');

    // 2) สีใบ
    checks.push({ k: 'สีใบ', v: `เขียวเข้ม ${pct(s.dg)} · เขียวอ่อน ${pct(s.lg)} · เหลือง ${pct(s.y)} · น้ำตาล ${pct(s.b)}`, lv: s.y > 0.22 || s.b > 0.18 ? 'bad' : s.y > 0.12 || s.b > 0.1 ? 'warn' : 'good', bar: s });
    // 3) ความแน่นทรงพุ่ม
    checks.push({ k: 'ความแน่นทรงพุ่ม', v: `${pct(s.density)} ${s.density >= 0.45 ? '(แน่นดี)' : s.density >= 0.25 ? '(ปานกลาง)' : '(โปร่ง ใบน้อย)'}`, lv: s.density >= 0.45 ? 'good' : s.density >= 0.25 ? 'warn' : 'bad' });
    // 4) ทรงต้น
    const lean = s.symmetry > 0.35;
    checks.push({ k: 'ทรงต้น', v: lean ? 'ทรงพุ่มเอียงไปด้านหนึ่ง' : 'สมดุลซ้าย-ขวา', lv: lean ? 'warn' : 'good' });
    // 5) การเติบโต
    let growthTxt = 'ยังเทียบไม่ได้ (ต้องมีภาพก่อนหน้า)', glv = 'none', slow = false;
    if (est.method === 'compare' && refInfo.ref && est.dh !== null) {
      const days = Math.max(1, daysBetween(refInfo.ref.date, todayStr()));
      const cm = (est.height - num(refInfo.ref.height));
      const perM = cm / days * 30;
      const [lo, hi] = this.growthRef(yrs);
      if (days >= 20) {
        slow = perM < lo;
        growthTxt = `${cm >= 0 ? '+' : ''}${fmtNum(cm)} ซม. ใน ${days} วัน ≈ ${fmtNum(perM, 1)} ซม./เดือน (อ้างอิง ${lo}–${hi})`;
        glv = slow ? 'warn' : 'good';
      } else { growthTxt = `${cm >= 0 ? '+' : ''}${fmtNum(cm)} ซม. ใน ${days} วัน (ห่างกันน้อยเกินไปที่จะสรุป)`; }
    }
    checks.push({ k: 'การเติบโต', v: growthTxt, lv: glv });
    // 6) การดูแลล่าสุด
    const d = (x) => x ? x.days + ' วัน' : 'ไม่มีบันทึก';
    checks.push({ k: 'ดูแลล่าสุด', v: `ปุ๋ย ${d(care.fert)} · ไตรโคฯ ${d(care.tricho)} · รดน้ำ ${d(care.water)}${rain !== null ? ` · ฝน 7 วัน ${fmtNum(rain)} มม.` : ''}`, lv: 'none' });

    // ===== วิเคราะห์สาเหตุ + สิ่งที่ควรทำ =====
    const noFert = !care.fert || care.fert.days > 45;
    const wet = rain !== null && rain > 60, dry = rain !== null && rain < 5;
    if (s.y > 0.22) {
      issues.push({ name: 'ใบเหลือง ' + pct(s.y), severity: s.y > 0.35 ? 'high' : 'medium', symptoms: noFert ? 'น่าจะขาดธาตุอาหาร (ไม่ได้ใส่ปุ๋ยนาน)' : 'ใส่ปุ๋ยแล้วยังเหลือง → สงสัยปัญหาราก/น้ำ' });
      if (noFert) act(1, 'ใส่ปุ๋ยบำรุงต้น', `ปุ๋ย 15-15-15 ประมาณ ${this.fertDose(yrs)}/ต้น + ปุ๋ยอินทรีย์ 2–3 กก. หว่านรอบทรงพุ่ม (ไม่ชิดโคน) แล้วรดน้ำตาม และฉีดธาตุอาหารเสริมทางใบ (แมกนีเซียม/สังกะสี)`);
      else act(1, 'ตรวจรากและความชื้นดิน', 'ขุดดูรากฝอยที่ขอบทรงพุ่ม ถ้ารากดำ/เปื่อย = รากเน่า ราดสารฟอสอีทิล-อะลูมิเนียม หรือเมทาแลกซิลตามฉลาก' + (wet ? ' · ฝนตกมาก ดินแฉะ: งดรดน้ำ ทำทางระบายน้ำ' : ''));
    }
    if (s.b > 0.18) {
      issues.push({ name: 'ใบแห้ง/ใบไหม้ ' + pct(s.b), severity: s.b > 0.3 ? 'high' : 'medium', symptoms: dry ? 'อากาศแล้ง อาจขาดน้ำ' : 'อาจเป็นโรคใบไหม้/ใบติด' });
      if (dry && (!care.water || care.water.days > 3)) act(1, 'รดน้ำด่วน', 'รดรอบทรงพุ่มช่วงเช้า/เย็น (ดูปริมาณที่แนะนำในหน้าหลัก) และคลุมโคนด้วยฟาง/ใบไม้แห้งรักษาความชื้น');
      else act(1, 'จัดการใบไหม้', 'ตัดใบ/กิ่งที่เป็นโรคไปทำลายนอกแปลง พ่นสารป้องกันเชื้อรา (เช่น คอปเปอร์ออกซีคลอไรด์) ตามฉลาก เว้น 7–10 วัน');
    }
    if (s.lg > 0.4 && s.y <= 0.22) {
      issues.push({ name: 'ใบสีอ่อนมาก ' + pct(s.lg), severity: 'low', symptoms: 'ใบอ่อนแตกใหม่ หรือใบซีด' });
      act(2, 'เฝ้าระวังแมลงช่วงแตกใบอ่อน', 'ตรวจใต้ใบอ่อนทุก 3–4 วัน หาเพลี้ยไก่แจ้/เพลี้ยไฟ ถ้าพบมากให้พ่นสารตามฉลาก · ถ้าเป็นใบแก่ที่ซีด ให้เพิ่มปุ๋ยไนโตรเจน');
    }
    if (s.density < 0.25) {
      issues.push({ name: 'ทรงพุ่มโปร่ง ใบน้อย', severity: s.density < 0.15 ? 'medium' : 'low', symptoms: 'ใบร่วง หรือต้นยังเล็ก' });
      act(2, 'ตรวจสาเหตุใบร่วง', 'ดูโคนต้นว่ามีแผลน้ำยางไหล/เปลือกเน่าหรือไม่ (รากเน่าโคนเน่า) และราดไตรโคเดอร์มารอบโคน');
    }
    if (est.dc !== null && est.dc < -8) issues.push({ name: 'ทรงพุ่มเล็กลงจากครั้งก่อน', severity: est.dc < -15 ? 'high' : 'medium', symptoms: 'ใบร่วง หรือเพิ่งตัดแต่งกิ่ง' });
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
      ? `สภาพดี ใบเขียว ${pct(s.dg + s.lg)} ทรงพุ่ม${s.density >= 0.45 ? 'แน่น' : 'ปานกลาง'}`
      : `ควรดูแล: ${main.name}${main.symptoms ? ' — ' + main.symptoms : ''}`;
    const sizeTxt = est.height ? `สูง ≈ ${fmtNum(est.height)} ซม. · ทรงพุ่ม ≈ ${fmtNum(est.canopy)} ซม.` : '';
    const summary = [verdict, sizeTxt, est.method === 'compare' && est.dh !== null ? `เทียบภาพ ${fmtDate(refInfo.ref.date)}: สูง ${est.dh >= 0 ? '+' : ''}${fmtNum(est.dh, 1)}%` : ''].filter(Boolean).join('\n');
    const PRI = { 1: 'ด่วน', 2: 'ควรทำ', 3: 'ติดตาม' };
    const advice = actions.map((a) => `[${PRI[a.pri]}] ${a.title}: ${a.how}`).join('\n');
    return { verdict, checks, actions, issues, summary, advice };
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
