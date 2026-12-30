/* ===== ข้อมูลตัวอย่าง (โหมดตัวอย่าง เมื่อยังไม่เชื่อมต่อ Google Sheet) ===== */
function generateDemoData() {
  let seed = 20261;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const varieties = ['หมอนทอง', 'หมอนทอง', 'หมอนทอง', 'ก้านยาว', 'ชะนี', 'พวงมณี', 'มูซังคิง'];
  const today = todayStr();
  const start = addDays(today, -360);
  const trees = [], photos = [], activities = [], reminders = [];

  // ต้นที่มีปัญหา (เพื่อให้เห็นการแจ้งเตือนสีเหลือง/แดง)
  const problems = {
    'T-07': { from: 300, drop: 45, issue: 'รากเน่าโคนเน่า (ไฟทอปธอรา)', sev: 'high' },
    'T-15': { from: 320, drop: 25, issue: 'ใบไหม้ / ใบติด', sev: 'medium' },
    'T-19': { from: 330, drop: 20, issue: 'เพลี้ยไก่แจ้ทำลายยอดอ่อน', sev: 'medium' },
    'T-03': { from: 200, drop: 12, issue: 'ใบเหลือง ขาดธาตุอาหาร', sev: 'low', recover: 260 }
  };
  const advice = {
    'รากเน่าโคนเน่า (ไฟทอปธอรา)': 'ถากเปลือกส่วนที่เน่าออก ทาด้วยสารเมทาแลกซิล\nราดโคนด้วยฟอสอีทิล-อะลูมิเนียม ทุก 7 วัน 3 ครั้ง\nปรับปรุงการระบายน้ำ ไม่ให้น้ำขังโคน\nใส่ไตรโคเดอร์มาผสมปุ๋ยอินทรีย์รอบทรงพุ่ม',
    'ใบไหม้ / ใบติด': 'ตัดใบที่เป็นโรคไปเผาทำลาย\nฉีดพ่นสารคอปเปอร์ไฮดรอกไซด์ ทุก 7-10 วัน\nตัดแต่งกิ่งให้โปร่ง ลดความชื้นในทรงพุ่ม',
    'เพลี้ยไก่แจ้ทำลายยอดอ่อน': 'ฉีดพ่นอิมิดาโคลพริดช่วงแตกใบอ่อน\nหรือใช้บิวเวอร์เรียทุก 5-7 วัน\nตรวจยอดอ่อนทุกสัปดาห์',
    'ใบเหลือง ขาดธาตุอาหาร': 'เพิ่มปุ๋ยอินทรีย์ร่วมกับ 15-15-15\nฉีดพ่นธาตุอาหารเสริมทางใบ (แมกนีเซียม สังกะสี)'
  };

  for (let i = 1; i <= 21; i++) {
    const id = 'T-' + String(i).padStart(2, '0');
    const variety = varieties[Math.floor(rnd() * varieties.length)];
    const plantDate = addDays(start, -Math.round(200 + rnd() * 300));
    trees.push({
      id, name: 'ต้นที่ ' + i, variety, plantDate,
      price: variety === 'มูซังคิง' ? 450 : variety === 'หมอนทอง' ? 250 : 200,
      row: Math.floor((i - 1) / 7) + 1, col: ((i - 1) % 7) + 1, note: '', createdAt: plantDate
    });
    let h = 90 + rnd() * 60, c = 60 + rnd() * 40, base = 78 + rnd() * 16;
    const pb = problems[id];
    for (let d = 0; d <= 360; d += 14) {
      const date = addDays(start, d + (i % 3));
      if (date > today) break;
      const m = parseDate(date).getMonth();
      const season = m >= 4 && m <= 9 ? 1.35 : 0.75; // ฤดูฝนแตกยอดดี
      h += (2.2 + rnd() * 2.2) * season;
      c += (1.4 + rnd() * 1.6) * season;
      let score = base + (rnd() - 0.5) * 6;
      let issues = [];
      let adv = 'ต้นสมบูรณ์ดี ดูแลตามรอบปกติ\nใส่ปุ๋ยและฉีดไตรโคเดอร์มาตามกำหนด';
      if (pb && d >= pb.from && !(pb.recover && d >= pb.recover)) {
        const k = Math.min(1, (d - pb.from + 14) / 42);
        score -= pb.drop * k;
        issues = [{ name: pb.issue, severity: pb.sev, confidence: Math.round(70 + rnd() * 25) }];
        adv = advice[pb.issue];
      }
      score = clamp(Math.round(score), 15, 99);
      const green = clamp(Math.round(score * 0.9 + rnd() * 8), 10, 100);
      photos.push({
        id: `P-${id}-${d}`, treeId: id, date, fileId: '', url: '',
        height: Math.round(h), canopy: Math.round(c), greenness: green, healthScore: score,
        status: statusOf(score), issues: JSON.stringify(issues),
        summary: issues.length ? 'พบอาการ: ' + issues[0].name : 'ใบเขียวเข้ม ทรงพุ่มสมบูรณ์ แตกยอดสม่ำเสมอ',
        advice: adv, source: 'demo', note: '', createdAt: date
      });
    }
  }

  // กิจกรรม: ใส่ปุ๋ยทุก 30 วัน, ไตรโคเดอร์มาทุก 15 วัน (ทั้งแปลง)
  for (let d = 5; d <= 360; d += 30) {
    const date = addDays(start, d);
    if (date > today) break;
    const organic = (d / 30) % 3 === 2;
    activities.push({
      id: 'A-f' + d, date, scope: 'all', treeIds: '', type: 'fertilizer',
      product: organic ? 'ปุ๋ยอินทรีย์' : 'ปุ๋ยสูตร 15-15-15', amountPerTree: organic ? 2 : 0.5, unit: 'กก.',
      totalAmount: organic ? 42 : 10.5, cost: organic ? 380 : 260, note: '', createdAt: date
    });
  }
  for (let d = 12; d <= 360; d += 15) {
    const date = addDays(start, d);
    if (date > today) break;
    activities.push({
      id: 'A-t' + d, date, scope: 'all', treeIds: '', type: 'spray', product: 'ไตรโคเดอร์มา',
      amountPerTree: 50, unit: 'กรัม', totalAmount: 1050, cost: 120, note: 'ฉีดโคนต้นช่วงเย็น', createdAt: date
    });
  }
  activities.push(
    { id: 'A-x1', date: addDays(start, 312), scope: 'trees', treeIds: 'T-07', type: 'treat', product: 'เมทาแลกซิล', amountPerTree: 50, unit: 'ซีซี', totalAmount: 50, cost: 180, note: 'ถากแผลโคนต้น ทายา', createdAt: '' },
    { id: 'A-x2', date: addDays(start, 326), scope: 'trees', treeIds: 'T-07', type: 'treat', product: 'ฟอสอีทิล-อะลูมิเนียม', amountPerTree: 100, unit: 'ซีซี', totalAmount: 100, cost: 150, note: 'ราดโคน ครั้งที่ 2', createdAt: '' },
    { id: 'A-x3', date: addDays(start, 334), scope: 'trees', treeIds: 'T-15,T-16', type: 'prune', product: 'ตัดกิ่งแห้ง', amountPerTree: 1, unit: 'ครั้ง', totalAmount: 2, cost: 0, note: 'ตัดใบที่เป็นโรคไปเผา', createdAt: '' },
    { id: 'A-x4', date: addDays(start, 340), scope: 'trees', treeIds: 'T-19', type: 'treat', product: 'อิมิดาโคลพริด', amountPerTree: 20, unit: 'ซีซี', totalAmount: 20, cost: 90, note: 'พ่นยอดอ่อน', createdAt: '' },
    { id: 'A-x5', date: addDays(start, 215), scope: 'trees', treeIds: 'T-03', type: 'fertilizer', product: 'ปุ๋ยอินทรีย์', amountPerTree: 3, unit: 'กก.', totalAmount: 3, cost: 45, note: 'เสริมให้ต้นใบเหลือง', createdAt: '' }
  );
  const lastF = activities.filter((a) => a.type === 'fertilizer' && a.scope === 'all').pop();
  const lastT = activities.filter((a) => a.type === 'spray').pop();
  reminders.push(
    { id: 'R-fert', title: 'ใส่ปุ๋ยสูตร 15-15-15', type: 'fertilizer', product: 'ปุ๋ยสูตร 15-15-15', intervalDays: 30, lastDone: lastF.date, amountPerTree: 0.5, unit: 'กก.', scope: 'all', treeIds: '', active: true, note: 'โรยรอบทรงพุ่ม แล้วรดน้ำตาม' },
    { id: 'R-tricho', title: 'ฉีดพ่นไตรโคเดอร์มา', type: 'spray', product: 'ไตรโคเดอร์มา', intervalDays: 15, lastDone: lastT.date, amountPerTree: 50, unit: 'กรัม', scope: 'all', treeIds: '', active: true, note: 'ผสมน้ำ 20 ลิตร ฉีดโคนต้นช่วงเย็น' },
    { id: 'R-t07', title: 'ราดยารักษารากเน่า T-07', type: 'treat', product: 'ฟอสอีทิล-อะลูมิเนียม', intervalDays: 7, lastDone: addDays(start, 326), amountPerTree: 100, unit: 'ซีซี', scope: 'trees', treeIds: 'T-07', active: true, note: '' }
  );
  return { trees, photos, activities, reminders, expenses: demoExpenses() };
}

/* รายจ่ายตัวอย่าง: ค่าไฟ/ค่าน้ำรายเดือน ค่าแรง ค่าน้ำมัน อุปกรณ์ */
function demoExpenses() {
  const out = [], d = parseDate(todayStr());
  for (let i = 5; i >= 0; i--) {
    const y = new Date(d.getFullYear(), d.getMonth() - i, 1).getFullYear(), m = new Date(d.getFullYear(), d.getMonth() - i, 1).getMonth();
    const day = (n) => { const s = toDateStr(new Date(y, m, n)); return s > todayStr() ? todayStr() : s; };
    out.push({ id: 'E-el' + i, date: day(5), category: 'electricity', item: 'ค่าไฟปั๊มน้ำ', qty: '', unit: '', cost: 420 + ((i * 37) % 90), recurring: true, note: '', createdAt: day(5) });
    out.push({ id: 'E-wa' + i, date: day(8), category: 'water', item: 'ค่าน้ำประปา/ชลประทาน', qty: '', unit: '', cost: 150 + ((i * 23) % 60), recurring: true, note: '', createdAt: day(8) });
    if (i % 2 === 0) out.push({ id: 'E-lb' + i, date: day(15), category: 'labor', item: 'ค่าจ้างตัดหญ้า', qty: 2, unit: 'วัน', cost: 700, recurring: false, note: '', createdAt: day(15) });
    if (i % 3 === 1) out.push({ id: 'E-fu' + i, date: day(20), category: 'fuel', item: 'น้ำมันเครื่องตัดหญ้า', qty: 5, unit: 'ลิตร', cost: 190, recurring: false, note: '', createdAt: day(20) });
  }
  out.push({ id: 'E-eq1', date: addDays(todayStr(), -40), category: 'equipment', item: 'สายยางรดน้ำ 50 ม.', qty: 1, unit: 'ม้วน', cost: 850, recurring: false, note: '', createdAt: '' });
  return out;
}
