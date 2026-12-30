/* ===== DurianSmart – ระบุโรค/แมลง/ธาตุอาหาร ของทุเรียน (ไม่ใช้คีย์) =====
 * วิธีเดียวกับที่เจ้าหน้าที่เกษตรใช้วินิจฉัยหน้างาน:
 *   อาการที่เห็น (ผู้ใช้แตะเลือก + ระบบแนะนำจากภาพ) + สภาพอากาศ + ประวัติการดูแล → โรคที่เป็นไปได้ เรียงตามความน่าจะเป็น
 * หมายเหตุ: เป็นการวินิจฉัยเบื้องต้น ควรยืนยันด้วยการตรวจหน้างาน/ส่งตัวอย่างให้เกษตรอำเภอหรือศูนย์วิจัยพืชสวน
 */

const SYMPTOM_GROUPS = [
  { g: 'ใบแก่ / ทั้งต้น', icon: 'leaf', items: [
    ['leaf_yellow_whole', 'ใบเหลืองทั้งต้น ไม่เป็นมัน'],
    ['old_leaf_yellow', 'ใบแก่ด้านล่างเหลืองทั้งใบ'],
    ['interveinal_old', 'ใบแก่เหลืองระหว่างเส้นใบ (เส้นใบยังเขียว)'],
    ['leaf_blight_patch', 'ใบไหม้เป็นปื้นน้ำตาลเข้ม คล้ายโดนน้ำร้อนลวก'],
    ['leaves_stuck', 'ใบแห้งติดกันเป็นกระจุก มีเส้นใยราสีน้ำตาล'],
    ['brown_spots_ring', 'จุด/แผลสีน้ำตาลบนใบ มีขอบเหลือง หรือวงซ้อน'],
    ['leaf_tip_burn', 'ปลายใบ/ขอบใบไหม้แห้ง'],
    ['orange_velvet_spot', 'จุดนูนสีส้ม/สนิม คล้ายกำมะหยี่ บนใบแก่'],
    ['leaf_dull_spots', 'ใบด้าน มีจุดประเล็กๆ สีเหลือง/เทา'],
    ['sooty', 'มีคราบราดำบนใบ'],
    ['leaf_drop', 'ใบร่วงมาก ทรงพุ่มโปร่ง'],
    ['wilt', 'ใบเหี่ยว ห้อยลู่ (แม้ดินชื้น)']
  ] },
  { g: 'ใบอ่อน / ยอด', icon: 'sprout', items: [
    ['young_leaf_curl', 'ใบอ่อนหงิก ม้วนงอ เสียรูป'],
    ['white_fluff', 'มีปุย/ขี้ผึ้งสีขาวใต้ใบอ่อน'],
    ['small_insects_jump', 'แมลงตัวเล็กกระโดดได้ ที่ยอดอ่อน'],
    ['leaf_silver_scar', 'ใบอ่อนมีรอยขีดสีเงิน/น้ำตาล แห้งกรอบ'],
    ['interveinal_young', 'ใบอ่อนเหลืองซีดระหว่างเส้นใบ'],
    ['small_leaves', 'ใบเล็ก ข้อสั้น ยอดไม่ยืด']
  ] },
  { g: 'กิ่ง / ลำต้น / โคน', icon: 'tree-deciduous', items: [
    ['trunk_ooze', 'โคนต้น/ลำต้นมีน้ำยางไหลเยิ้ม เปลือกเน่าสีน้ำตาลเข้ม'],
    ['root_rot', 'รากฝอยเน่าดำ เปื่อยหลุดง่าย'],
    ['pink_crust', 'กิ่งมีคราบราสีชมพู/ขาว เปลือกแตก'],
    ['branch_dieback', 'กิ่งแห้งตายจากปลาย ใบเหี่ยวแห้งคากิ่ง'],
    ['sawdust_holes', 'ลำต้น/กิ่งมีรู มีขุยไม้ออกมา']
  ] },
  { g: 'แมลง / สิ่งที่เห็น', icon: 'bug', items: [
    ['tiny_red_dots', 'ใต้ใบมีจุดแดงเล็กๆ เคลื่อนที่ได้ หรือใยบางๆ'],
    ['tiny_insects', 'แมลงตัวเล็กมาก สีเหลือง/ดำ ใต้ใบอ่อน'],
    ['white_mealy', 'กลุ่มแมลงปุยแป้งสีขาว ที่ยอด/ขั้ว/ซอกกิ่ง'],
    ['ants', 'มีมดขึ้นต้นมาก']
  ] },
  { g: 'สภาพแวดล้อม', icon: 'cloud-sun', items: [
    ['rainy', 'ช่วงนี้ฝนตกชุก ความชื้นสูง'],
    ['wet_soil', 'ดินแฉะ มีน้ำขังโคนต้น'],
    ['dry_hot', 'อากาศร้อน แล้ง ฝนไม่ตก'],
    ['flush', 'ต้นกำลังแตกใบอ่อน'],
    ['slow_growth', 'ต้นโตช้า แคระแกร็น']
  ] }
];
const SYMPTOM_LABEL = Object.fromEntries(SYMPTOM_GROUPS.flatMap((g) => g.items));

const DISEASES = [
  { id: 'phytophthora', name: 'โรครากเน่าโคนเน่า', sci: 'เชื้อรา Phytophthora palmivora', type: 'โรค', icon: 'skull',
    s: { trunk_ooze: 3, root_rot: 3, leaf_yellow_whole: 2, leaf_drop: 2, wilt: 2, wet_soil: 1.5, rainy: 1, leaf_blight_patch: 1, branch_dieback: 0.5 },
    key: ['trunk_ooze', 'root_rot'],
    check: 'ขูดเปลือกโคนต้นดู ถ้าเนื้อใต้เปลือกเป็นสีน้ำตาลแดง/เน่า มีกลิ่น และรากฝอยเน่าดำ = ใช่',
    treat: ['ขูดเปลือกส่วนที่เน่าออก แล้วทาด้วยเมทาแลกซิล หรือ ฟอสอีทิล-อะลูมิเนียม', 'ฉีดสารฟอสฟอรัสแอซิด (กรดฟอสฟอรัส) เข้าลำต้น ตามอัตราบนฉลาก', 'ราดดินรอบโคนด้วยสารข้างต้น และปรับทางระบายน้ำ ไม่ให้น้ำขัง', 'ใส่ไตรโคเดอร์มาผสมปุ๋ยหมักรอบทรงพุ่ม ทุก 1–3 เดือน'] },
  { id: 'rhizoctonia', name: 'โรคใบติด / ใบไหม้', sci: 'เชื้อรา Rhizoctonia solani', type: 'โรค', icon: 'flame',
    s: { leaves_stuck: 3, leaf_blight_patch: 2.5, rainy: 1.5, leaf_brown_img: 1, branch_dieback: 0.5 },
    key: ['leaves_stuck'],
    check: 'ใบแห้งติดกันเป็นกลุ่มบนกิ่ง มองเห็นเส้นใยราสีน้ำตาลเชื่อมใบ มักเกิดช่วงฝนชุก',
    treat: ['ตัดกิ่ง/ใบที่เป็นโรค นำไปทำลายนอกแปลง', 'พ่นวาลิดามัยซิน หรือ คาร์เบนดาซิม หรือ คอปเปอร์ออกซีคลอไรด์ ทุก 7–10 วัน (2–3 ครั้ง)', 'ตัดแต่งทรงพุ่มให้โปร่ง ลมผ่าน'] },
  { id: 'anthracnose', name: 'โรคแอนแทรคโนส / ใบจุด', sci: 'เชื้อรา Colletotrichum spp.', type: 'โรค', icon: 'circle-dot',
    s: { brown_spots_ring: 3, leaf_tip_burn: 1.5, rainy: 1, leaf_brown_img: 1, young_leaf_curl: 0.5 },
    key: ['brown_spots_ring'],
    check: 'แผลจุดสีน้ำตาล กลางแผลซีด ขอบเหลือง บางแผลเป็นวงซ้อน ลุกลามช่วงอากาศชื้น',
    treat: ['เก็บใบที่เป็นโรคทำลาย', 'พ่นโพรคลอราซ หรือ อะซอกซีสโตรบิน หรือ แมนโคเซบ ตามฉลาก ช่วงแตกใบอ่อน'] },
  { id: 'algal', name: 'โรคจุดสาหร่าย', sci: 'สาหร่าย Cephaleuros virescens', type: 'โรค', icon: 'circle-dot',
    s: { orange_velvet_spot: 3.5, rainy: 1, leaf_dull_spots: 0.5 },
    key: ['orange_velvet_spot'],
    check: 'จุดนูนกลมสีเขียวเทา→ส้มสนิม ผิวคล้ายกำมะหยี่ บนใบแก่ ในทรงพุ่มทึบ',
    treat: ['พ่นคอปเปอร์ออกซีคลอไรด์ หรือ คอปเปอร์ไฮดรอกไซด์', 'ตัดแต่งกิ่งให้แสงส่องถึงในทรงพุ่ม'] },
  { id: 'pink', name: 'โรคราสีชมพู', sci: 'เชื้อรา Erythricium salmonicolor', type: 'โรค', icon: 'git-branch',
    s: { pink_crust: 3.5, branch_dieback: 2, rainy: 1 },
    key: ['pink_crust'],
    check: 'กิ่ง/ง่ามกิ่งมีคราบเส้นใยสีขาวอมชมพู เปลือกแตก กิ่งเหนือแผลแห้งตาย',
    treat: ['ตัดกิ่งที่เป็นโรคให้ต่ำกว่าแผล 10–15 ซม. แล้วเผาทำลาย', 'ทาหรือพ่นคอปเปอร์ออกซีคลอไรด์ / วาลิดามัยซิน ที่แผล'] },
  { id: 'psyllid', name: 'เพลี้ยไก่แจ้ทุเรียน', sci: 'Allocaridara malayensis', type: 'แมลง', icon: 'bug',
    s: { white_fluff: 3, young_leaf_curl: 2.5, small_insects_jump: 2.5, flush: 1.5, sooty: 1, white_on_leaf: 1 },
    key: ['white_fluff', 'small_insects_jump'],
    check: 'พลิกใต้ใบอ่อน: ตัวอ่อนมีปุยขาวคล้ายสำลี ตัวเต็มวัยเล็กคล้ายจักจั่น กระโดด/บินได้ ใบอ่อนหงิกเป็นจุดเหลือง',
    treat: ['พ่นอิมิดาโคลพริด หรือ ไทอะมีทอกแซม ตามฉลาก ตั้งแต่ใบอ่อนเริ่มแตก', 'พ่นซ้ำตามระยะการแตกใบ ตัดยอดที่เสียหายหนัก'] },
  { id: 'thrips', name: 'เพลี้ยไฟ', sci: 'Thrips spp.', type: 'แมลง', icon: 'bug',
    s: { leaf_silver_scar: 3, tiny_insects: 2.5, young_leaf_curl: 2, dry_hot: 1.5, flush: 1 },
    key: ['leaf_silver_scar', 'tiny_insects'],
    check: 'เคาะยอดอ่อนบนกระดาษขาว จะเห็นแมลงตัวเล็กยาวสีเหลือง/ดำ วิ่งเร็ว ใบอ่อนเป็นรอยสีเงิน',
    treat: ['พ่นสไปนีโทแรม หรือ อิมิดาโคลพริด หรือ อะบาเมกติน (สลับกลุ่มสาร)', 'ให้น้ำเพิ่มความชื้นช่วงแล้ง'] },
  { id: 'mite', name: 'ไรแดง', sci: 'Eutetranychus africanus', type: 'แมลง', icon: 'bug',
    s: { tiny_red_dots: 3.5, leaf_dull_spots: 3, dry_hot: 2, leaf_drop: 1 },
    key: ['tiny_red_dots', 'leaf_dull_spots'],
    check: 'ใช้แว่นขยายดูหน้าใบ/ใต้ใบ เห็นจุดแดงเล็กๆ เคลื่อนที่ได้ ใบด้านเป็นจุดประสีเทา',
    treat: ['ฉีดน้ำแรงๆ ใต้ใบ ช่วยลดปริมาณ', 'พ่นกำมะถันผง (ไม่พ่นช่วงแดดจัด) หรือ โพรพาร์ไกต์ / อามิทราซ ตามฉลาก'] },
  { id: 'borer', name: 'หนอนเจาะลำต้น (ด้วงหนวดยาว)', sci: 'Batocera rufomaculata', type: 'แมลง', icon: 'drill',
    s: { sawdust_holes: 3.5, branch_dieback: 1.5, trunk_ooze: 1 },
    key: ['sawdust_holes'],
    check: 'มีรูบนลำต้น/กิ่ง มีขุยไม้และน้ำยางไหลออก',
    treat: ['ใช้ลวดแทงตามรูทำลายหนอน', 'ฉีดสารฆ่าแมลงเข้ารู แล้วอุดด้วยดินเหนียว', 'ตัดกิ่งที่ถูกทำลายทิ้ง'] },
  { id: 'mealybug', name: 'เพลี้ยแป้ง และราดำ', sci: 'Planococcus spp.', type: 'แมลง', icon: 'bug',
    s: { white_mealy: 3.5, sooty: 2, ants: 2, white_on_leaf: 1 },
    key: ['white_mealy'],
    check: 'กลุ่มแมลงลำตัวมีแป้งขาวเกาะที่ยอด/ขั้ว มีมดคอยดูแล ใบมีราดำ',
    treat: ['พ่นไวท์ออยล์/ปิโตรเลียมออยล์ ผสมอิมิดาโคลพริด ตามฉลาก', 'กำจัดมด (ทาวงแหวนกาวที่โคนต้น)'] },
  { id: 'def_n', name: 'ขาดธาตุไนโตรเจน', sci: 'ธาตุอาหารหลัก N', type: 'ธาตุอาหาร', icon: 'sprout',
    s: { old_leaf_yellow: 3, leaf_yellow_whole: 1.5, slow_growth: 2, no_fert: 2 },
    key: ['old_leaf_yellow'],
    check: 'ใบแก่ด้านล่างเหลืองทั้งใบสม่ำเสมอ ใบอ่อนยังเขียว ต้นโตช้า',
    treat: ['ใส่ปุ๋ย 15-15-15 หรือ ยูเรีย 46-0-0 ตามอายุต้น ร่วมกับปุ๋ยอินทรีย์', 'รดน้ำตามหลังใส่ปุ๋ย'] },
  { id: 'def_mg', name: 'ขาดธาตุแมกนีเซียม', sci: 'ธาตุอาหารรอง Mg', type: 'ธาตุอาหาร', icon: 'sprout',
    s: { interveinal_old: 3.5, leaf_yellow_whole: 0.5, no_fert: 1 },
    key: ['interveinal_old'],
    check: 'ใบแก่เหลืองระหว่างเส้นใบ แต่เส้นใบยังเขียว เป็นรูปตัววี',
    treat: ['ใส่แมกนีเซียมซัลเฟต (ดีเกลือ) ทางดิน 100–300 กรัม/ต้น หรือฉีดพ่นทางใบ'] },
  { id: 'def_fezn', name: 'ขาดธาตุเหล็ก / สังกะสี', sci: 'ธาตุอาหารเสริม Fe, Zn', type: 'ธาตุอาหาร', icon: 'sprout',
    s: { interveinal_young: 3.5, small_leaves: 2.5 },
    key: ['interveinal_young', 'small_leaves'],
    check: 'ใบอ่อน (ยอด) เหลืองซีดระหว่างเส้นใบ ใบเล็ก ข้อสั้น',
    treat: ['ฉีดพ่นธาตุอาหารเสริม เหล็ก/สังกะสี (คีเลต) ทางใบ ช่วงแตกใบอ่อน', 'ตรวจความเป็นกรด-ด่างดิน (pH) ถ้าดินด่างมากจะดูดธาตุเหล็กไม่ได้'] },
  { id: 'drought', name: 'ขาดน้ำ / ใบไหม้จากแดด', sci: 'สภาพแวดล้อม', type: 'สภาพแวดล้อม', icon: 'sun',
    s: { wilt: 2, leaf_tip_burn: 2, dry_hot: 2.5, leaf_brown_img: 1, leaf_drop: 0.5 },
    key: ['dry_hot'],
    check: 'ใบเหี่ยวช่วงบ่ายแล้วฟื้นตอนเย็น ดินแห้ง ขอบใบด้านที่โดนแดดไหม้',
    treat: ['รดน้ำรอบทรงพุ่มเช้า/เย็น (ดูปริมาณที่หน้าหลัก)', 'คลุมโคนด้วยฟาง/ใบไม้แห้ง', 'ต้นเล็กให้พรางแสง 50%'] }
];

const Disease = {
  /* คะแนนความเป็นไปได้ของแต่ละโรค */
  rank(ticked) {
    const has = (k) => ticked.has(k);
    return DISEASES.map((d) => {
      let score = 0, max = 0, keyHit = false, hits = [];
      Object.entries(d.s).forEach(([k, w]) => { max += w; if (has(k)) { score += w; hits.push(k); if (d.key.includes(k)) keyHit = true; } });
      // ต้องมีอาการเด่น (key) ถึงจะให้ความเป็นไปได้สูง
      const topW = Object.values(d.s).sort((a, b) => b - a).slice(0, 3).reduce((s, v) => s + v, 0);
      let pct = Math.round(Math.min(1, score / topW) * 100);
      if (!keyHit) pct = Math.min(pct, 45);
      return { d, pct, hits, keyHit };
    }).filter((r) => r.pct >= 20 && r.hits.some((k) => !['rainy', 'dry_hot', 'flush', 'wet_soil', 'no_fert'].includes(k)))
      .sort((a, b) => b.pct - a.pct);
  },
  level(pct) { return pct >= 70 ? ['สูง', 'bad'] : pct >= 45 ? ['ปานกลาง', 'warn'] : ['ต่ำ', 'none']; },

  /* อาการที่ระบบแนะนำจากภาพ/อากาศ/ประวัติ (ผู้ใช้ยืนยันหรือเอาออกได้) */
  fromContext(stats, rain, care) {
    const pre = new Set();
    if (stats) {
      if (stats.y > 0.22) pre.add('leaf_yellow_whole');
      if (stats.b > 0.15) pre.add('leaf_brown_img');
      if (stats.density < 0.22) pre.add('leaf_drop');
      if (stats.lg > 0.4) pre.add('flush');
    }
    if (rain !== null && rain !== undefined) { if (rain > 60) pre.add('rainy'); if (rain < 5) pre.add('dry_hot'); }
    if (care && (!care.fert || care.fert.days > 60)) pre.add('no_fert');
    return pre;
  },

  /* วิเคราะห์ภาพใบระยะใกล้: จุดแผล, ขอบไหม้, จุดสีส้ม, คราบขาว */
  leafAnalyze(src) {
    const c = drawToCanvas(src, 320), W = c.width, H = c.height;
    const { data } = c.getContext('2d').getImageData(0, 0, W, H);
    const cls = new Uint8Array(W * H); // 1 เขียว 2 เหลือง 3 น้ำตาล/ดำ(แผล) 4 ส้ม 5 ขาว
    let leaf = 0;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, s = d / (max || 1);
      let h = 0; if (d) { if (max === r) h = 60 * (((g - b) / d) % 6); else if (max === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4); if (h < 0) h += 360; }
      if (s >= 0.2 && max > 0.15) {
        if (h >= 70 && h <= 165) cls[p] = 1;
        else if (h >= 42 && h < 70) cls[p] = 2;
        else if (h >= 18 && h < 42 && s > 0.55 && max > 0.6) cls[p] = 4;
        else if (h < 42 || h > 330) cls[p] = 3;
      } else if (max > 0.82 && s < 0.12) cls[p] = 5;
      else if (max < 0.22) cls[p] = 3;
      if (cls[p] && cls[p] !== 5) leaf++;
    }
    // กรอบของใบ = บริเวณที่มีสีเขียว
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cls[y * W + x] === 1) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0) return { ok: false };
    const inBox = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    // นับกลุ่มจุดแผลสีน้ำตาล/ดำ ที่ล้อมด้วยใบเขียว (connected components)
    const seen = new Uint8Array(W * H); let spots = 0, edgeBrown = 0, brownAll = 0, orange = 0, white = 0, green = 0, yellow = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const p = y * W + x, v = cls[p];
      if (v === 1) green++; else if (v === 2) yellow++; else if (v === 4) orange++;
      else if (v === 5) {
        // นับเฉพาะคราบขาวที่อยู่บนใบ (รอบด้านเป็นใบ) ไม่นับพื้นหลัง
        let onLeaf = 0;
        for (const [dx, dy] of [[5, 0], [-5, 0], [0, 5], [0, -5]]) { const xx = x + dx, yy = y + dy; if (inBox(xx, yy) && [1, 2, 3].includes(cls[yy * W + xx])) onLeaf++; }
        if (onLeaf >= 3) white++;
      }
      if (v === 3) {
        brownAll++;
        // ใกล้ขอบใบ? (ห่างจากใบเขียวด้านใดด้านหนึ่งในระยะ 6px แล้วเจอพื้นหลัง)
        let nearBg = false;
        for (const [dx, dy] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) { const xx = x + dx, yy = y + dy; if (!inBox(xx, yy) || !cls[yy * W + xx]) { nearBg = true; break; } }
        if (nearBg) edgeBrown++;
        if (!seen[p]) {
          let size = 0; const st = [p]; seen[p] = 1;
          while (st.length && size < 4000) { const q = st.pop(); size++; const qx = q % W, qy = (q / W) | 0;
            for (const n of [q - 1, q + 1, q - W, q + W]) { const nx = n % W, ny = (n / W) | 0; if (n >= 0 && n < W * H && Math.abs(nx - qx) + Math.abs(ny - qy) === 1 && !seen[n] && cls[n] === 3 && inBox(nx, ny)) { seen[n] = 1; st.push(n); } } }
          if (size >= 3 && size <= 900) spots++;
        }
      }
    }
    const tot = green + yellow + brownAll + orange || 1;
    const R = { spots, brown: brownAll / tot, edge: brownAll ? edgeBrown / brownAll : 0, orange: orange / tot, white: white / ((x1 - x0 + 1) * (y1 - y0 + 1)), yellow: yellow / tot };
    const pre = new Set();
    if (R.spots >= 6 && R.edge < 0.6) pre.add('brown_spots_ring');
    if (R.brown > 0.06 && R.edge >= 0.6) pre.add('leaf_tip_burn');
    if (R.orange > 0.01) pre.add('orange_velvet_spot');
    if (R.white > 0.03) pre.add('white_on_leaf');
    if (R.yellow > 0.25) pre.add('leaf_yellow_whole');
    if (R.brown > 0.3) pre.add('leaf_blight_patch');
    return { ok: true, R, pre };
  },

  /* หน้าต่างตรวจโรค: เลือกอาการ → ผลเรียงตามความน่าจะเป็น */
  open({ pre = new Set(), title = 'ตรวจหาโรค / แมลง', onApply } = {}) {
    const ticked = new Set(pre);
    const auto = new Set(pre);
    const hidden = { leaf_brown_img: 'ภาพ: พบใบสีน้ำตาล/แห้ง', no_fert: 'ประวัติ: ไม่ได้ใส่ปุ๋ยนานกว่า 60 วัน', white_on_leaf: 'ภาพใบ: พบคราบสีขาว' };
    const m = openModal(`<div class="dz">
      <h2>${icon('microscope')} ${esc(title)}</h2>
      <p class="muted">แตะเลือก <b>อาการที่เห็นจริง</b> ที่ต้น (เลือกได้หลายข้อ) ระบบจะบอกโรคที่น่าจะเป็น · ข้อที่มี ✨ ระบบเลือกให้จากภาพ/อากาศ เอาออกได้</p>
      <div class="dz-leaf"><label class="btn btn-soft btn-lg">${icon('scan-search')} ถ่าย/เลือกรูปใบระยะใกล้ (ช่วยตรวจจุดแผล)<input type="file" accept="image/*" id="dz-leaf-in" hidden></label><div id="dz-leaf-out"></div></div>
      <div id="dz-hidden"></div>
      ${SYMPTOM_GROUPS.map((g) => `<div class="dz-group"><b>${icon(g.icon)} ${g.g}</b><div class="dz-chips">${g.items.map(([k, l]) => `<button type="button" class="dz-chip" data-k="${k}">${esc(l)}</button>`).join('')}</div></div>`).join('')}
      <div class="dz-result" id="dz-result"></div>
      <button type="button" class="dz-sticky" id="dz-sticky" hidden></button>
    </div>`, { wide: true });
    const el = m.el;
    const paint = () => {
      $$('.dz-chip', el).forEach((b) => { b.classList.toggle('on', ticked.has(b.dataset.k)); b.classList.toggle('auto', auto.has(b.dataset.k)); });
      $('#dz-hidden', el).innerHTML = Object.keys(hidden).filter((k) => ticked.has(k)).map((k) => `<span class="dz-tag">✨ ${hidden[k]} <button type="button" data-rm="${k}" aria-label="เอาออก">×</button></span>`).join('');
      $$('[data-rm]', el).forEach((b) => b.onclick = () => { ticked.delete(b.dataset.rm); paint(); });
      const rs = this.rank(ticked).slice(0, 3);
      $('#dz-result', el).innerHTML = !rs.length
        ? `<div class="alert">${icon('info')}<div>${ticked.size ? 'อาการที่เลือกยังไม่ชี้ชัดถึงโรคใด ลองเลือกอาการเพิ่ม (โดยเฉพาะที่ลำต้น/ใต้ใบ)' : 'ยังไม่ได้เลือกอาการ'}</div></div>`
        : `<h3>${icon('stethoscope')} โรค/ปัญหาที่น่าจะเป็น</h3>` + rs.map((r, i) => {
          const [lv, cls] = this.level(r.pct);
          return `<div class="dz-card ${i === 0 ? 'top' : ''}">
            <div class="dz-card-h"><div><b>${i + 1}. ${esc(r.d.name)}</b><small>${esc(r.d.type)} · ${esc(r.d.sci)}</small></div>
              <div class="dz-pct ${cls}"><b>${r.pct}%</b><small>โอกาส${lv}</small></div></div>
            <div class="dz-bar"><i style="width:${r.pct}%"></i></div>
            <div class="dz-why">ตรงกับ: ${r.hits.map((k) => esc(SYMPTOM_LABEL[k] || hidden[k] || k)).join(' · ')}</div>
            <div class="dz-check">${icon('search-check')} <b>ยืนยันโดย:</b> ${esc(r.d.check)}</div>
            <ol class="dz-treat">${r.d.treat.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
          </div>`;
        }).join('') + `<p class="muted" style="font-size:.85rem">ผลเป็นการวินิจฉัยเบื้องต้นจากอาการ · ใช้สารตามฉลาก · ถ้าไม่แน่ใจ ส่งตัวอย่างใบ/ราก ให้เกษตรอำเภอหรือศูนย์วิจัยพืชสวนตรวจ</p>
          ${onApply ? `<button type="button" class="btn btn-primary btn-lg btn-block" id="dz-apply">${icon('check')} ใช้ผลนี้ในการบันทึก</button>` : ''}`;
      const sk = $('#dz-sticky', el);
      if (rs.length) { sk.hidden = false; sk.innerHTML = `${icon('stethoscope')} <span>น่าจะเป็น: <b>${esc(rs[0].d.name)}</b> ${rs[0].pct}%</span> <u>ดูวิธีรักษา ↓</u>`; sk.onclick = () => $('#dz-result', el).scrollIntoView({ behavior: 'smooth' }); } else sk.hidden = true;
      const ap = $('#dz-apply', el); if (ap) ap.onclick = () => { onApply(rs, [...ticked]); m.close(); };
      refreshIcons();
    };
    $$('.dz-chip', el).forEach((b) => b.onclick = () => { const k = b.dataset.k; ticked.has(k) ? ticked.delete(k) : ticked.add(k); auto.delete(k); paint(); });
    $('#dz-leaf-in', el).onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const out = $('#dz-leaf-out', el); out.innerHTML = '<div class="loader"></div>';
      try {
        const img = await fileToImage(f);
        const thumb = drawToCanvas(img, 300).toDataURL('image/jpeg', 0.8);
        // ส่งให้ AI ดูภาพใบก่อน (ถ้าเชื่อมต่อ Sheet) ไม่ได้ค่อยใช้การวิเคราะห์ในเครื่อง
        if (DS.mode === 'live') {
          out.innerHTML = `<div class="alert">${icon('sparkles')}<div class="grow"><b>Gemini AI กำลังตรวจภาพใบ...</b></div><div class="loader sm"></div></div>`; refreshIcons();
          try {
            const ai = await DS.analyzeLeafRemote(drawToCanvas(img, 1024).toDataURL('image/jpeg', 0.85), SYMPTOM_LABEL);
            const keys = (ai.symptoms || []).filter((k) => SYMPTOM_LABEL[k]);
            keys.forEach((k) => { ticked.add(k); auto.add(k); });
            out.innerHTML = `<div class="dz-leafres"><img src="${esc(thumb)}" alt=""><div>
              <b>${icon('sparkles')} ผลตรวจใบโดย AI</b>${ai.likely ? `<div><b>${esc(ai.likely)}</b>${num(ai.confidence) ? ` <span class="muted">(มั่นใจ ${fmtNum(ai.confidence)}%)</span>` : ''}</div>` : ''}
              <div>${esc(ai.findings || '')}</div>
              <small class="muted">${keys.length ? 'AI เลือกอาการที่พบให้แล้ว (✨) ตรวจทานได้' : 'AI ไม่พบอาการผิดปกติชัดเจน'}</small></div></div>`;
            paint(); return;
          } catch (err) { toast('AI ตรวจใบไม่ได้ (' + aiErrorText(err.message) + ') ใช้การตรวจในเครื่องแทน', 'warn', 5000); }
        }
        const r = this.leafAnalyze(img);
        if (!r.ok) { out.innerHTML = `<div class="alert">${icon('info')}<div>ไม่พบใบไม้ในภาพ ลองถ่ายให้ใบเต็มภาพ</div></div>`; refreshIcons(); return; }
        r.pre.forEach((k) => { ticked.add(k); auto.add(k); });
        out.innerHTML = `<div class="dz-leafres"><img src="${esc(thumb)}" alt=""><div>
          <b>ผลตรวจใบ</b><div>จุดแผล ${r.R.spots} จุด · สีน้ำตาล ${Math.round(r.R.brown * 100)}% (ที่ขอบใบ ${Math.round(r.R.edge * 100)}%) · เหลือง ${Math.round(r.R.yellow * 100)}%${r.R.orange > 0.01 ? ' · พบจุดสีส้ม' : ''}${r.R.white > 0.03 ? ' · พบคราบขาว' : ''}</div>
          <small class="muted">${r.pre.size ? 'ระบบเลือกอาการที่พบให้แล้ว (✨)' : 'ไม่พบจุดแผลชัดเจนบนใบ'}</small></div></div>`;
        paint();
      } catch (err) { out.innerHTML = ''; toast('เปิดรูปไม่ได้', 'warn'); }
    };
    paint();
    return m;
  }
};
