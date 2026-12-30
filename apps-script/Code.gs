/**
 * DurianSmart – Google Apps Script Backend
 * ฐานข้อมูล: Google Sheets  |  รูปภาพ: Google Drive (แยกโฟลเดอร์ตามรหัสต้น)  |  AI: Gemini API
 *
 * วิธีติดตั้ง (ดูรายละเอียดใน README.md)
 *  1) สร้าง Google Sheet ใหม่ > ส่วนขยาย > Apps Script > วางโค้ดนี้
 *  2) เลือกฟังก์ชัน setup แล้วกด "เรียกใช้" (อนุญาตสิทธิ์)
 *  3) ตั้งค่าโปรเจกต์ > Script Properties:
 *       GEMINI_API_KEYS = คีย์1,คีย์2,คีย์3  (คีย์จาก https://aistudio.google.com/apikey ใส่ได้หลายคีย์ สลับให้อัตโนมัติ)
 *       GEMINI_MODEL    = gemini-3.5-flash (ไม่บังคับ)
 *  4) การทำให้ใช้งานได้ > การทำให้ใช้งานได้รายการใหม่ > เว็บแอป
 *       ดำเนินการในฐานะ: ฉัน | ผู้มีสิทธิ์เข้าถึง: ทุกคน
 *  5) คัดลอก URL (ลงท้าย /exec) ไปใส่ในหน้า "ตั้งค่า" ของเว็บแอป หรือในไฟล์ js/config.js
 */

const SHEETS = {
  Trees: ['id', 'name', 'variety', 'plantDate', 'price', 'row', 'col', 'note', 'createdAt', 'updatedAt'],
  Activities: ['id', 'date', 'scope', 'treeIds', 'type', 'product', 'amountPerTree', 'unit', 'totalAmount', 'cost', 'note', 'photoId', 'photoUrl', 'createdAt', 'updatedAt'],
  Photos: ['id', 'treeId', 'date', 'fileId', 'url', 'height', 'canopy', 'greenness', 'healthScore', 'status', 'issues', 'summary', 'advice', 'source', 'metrics', 'note', 'createdAt', 'updatedAt'],
  Reminders: ['id', 'title', 'type', 'product', 'intervalDays', 'lastDone', 'amountPerTree', 'unit', 'scope', 'treeIds', 'active', 'note', 'createdAt', 'updatedAt'],
  Expenses: ['id', 'date', 'category', 'item', 'qty', 'unit', 'cost', 'recurring', 'note', 'createdAt', 'updatedAt']
};
const TEXT_COLS = ['id', 'photoId', 'date', 'plantDate', 'lastDone', 'treeIds', 'treeId', 'fileId', 'createdAt', 'updatedAt'];
const PHOTO_ROOT_NAME = 'DurianSmart_Photos';

/* ====================== HTTP ====================== */
/* ติดตั้งอัตโนมัติครั้งแรก (ไม่ต้องกดรัน setup เอง) */
function ensureSetup() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('SETUP_DONE')) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (props.getProperty('SETUP_DONE')) return;
    setup();
    props.setProperty('SETUP_DONE', new Date().toISOString());
  } finally { lock.releaseLock(); }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    ensureSetup();
    switch (p.action) {
      case 'version': return json({ ok: true, version: getVersion() });
      case 'diag': return json(diagInfo());
      case 'aiStatus': return json(aiStatus());
      case 'image': return json(photoImage(p.id));
      case 'all': return json(Object.assign({ ok: true, version: getVersion() }, readAllData()));
      case 'ping':
      default: return json({ ok: true, app: 'DurianSmart', version: getVersion(), time: new Date().toISOString() });
    }
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  let body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json({ ok: false, error: 'รูปแบบข้อมูลไม่ถูกต้อง' });
  }
  try {
    ensureSetup();
    checkToken(body.token);
    const action = body.action;
    if (action === 'analyze') return json(Object.assign({ ok: true }, analyzeImage(body)));
    if (action === 'analyzeLeaf') return json(Object.assign({ ok: true }, analyzeLeaf(body)));
    if (action === 'checkToken') return json({ ok: true });

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      let result;
      switch (action) {
        case 'upsert': result = { record: upsert(body.sheet, withImage(body.record, body.image)) }; break;
        case 'upsertMany': result = { records: (body.items || []).map(function (it) { return upsert(it.sheet, withImage(it.record, it.image)); }) }; break;
        case 'delete': deleteRecord(body.sheet, body.id); result = {}; break;
        case 'savePhoto': result = { record: savePhoto(body.record, body.image) }; break;
        default: throw new Error('ไม่รู้จักคำสั่ง: ' + action);
      }
      result.version = bumpVersion();
      return json(Object.assign({ ok: true }, result));
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

/* ตรวจการตั้งค่า (ไม่เปิดเผยค่าคีย์) */
function diagInfo() {
  const props = PropertiesService.getScriptProperties().getProperties();
  const keys = aiKeys();
  return {
    ok: true,
    propertyNames: Object.keys(props).map(function (k) { return JSON.stringify(k); }),
    codeVersion: '2026-12-multikey',
    geminiKeyCount: keys.length,
    geminiKeyFingerprints: keys.map(keyFp),
    models: aiModels()
  };
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function checkToken(token) {
  // ไม่ต้องใช้รหัสผ่าน: ทุกคนที่มีลิงก์บันทึกข้อมูลได้
}

/* ====================== Version (สำหรับเรียลไทม์) ====================== */
function getVersion() {
  return PropertiesService.getScriptProperties().getProperty('DATA_VERSION') || '0';
}
function bumpVersion() {
  const v = String(Date.now());
  PropertiesService.getScriptProperties().setProperty('DATA_VERSION', v);
  return v;
}

/* ====================== Sheet helpers ====================== */
function ss() { return SpreadsheetApp.getActiveSpreadsheet(); }

function getSheet(name) {
  if (!SHEETS[name]) throw new Error('ไม่มีชีต: ' + name);
  let sh = ss().getSheetByName(name);
  if (!sh) {
    sh = ss().insertSheet(name);
    prepareSheet(sh, name);
  }
  return sh;
}

function prepareSheet(sh, name) {
  const headers = SHEETS[name];
  sh.getRange(1, 1, 1, headers.length).setValues([headers])
    .setFontWeight('bold').setBackground('#14532d').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  headers.forEach(function (h, i) {
    if (TEXT_COLS.indexOf(h) >= 0) sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
  });
}

function headersOf(sh, name) {
  const lastCol = Math.max(sh.getLastColumn(), 1);
  let headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  // เพิ่มคอลัมน์ที่ขาด (กรณีอัปเดตเวอร์ชัน)
  const missing = SHEETS[name].filter(function (h) { return headers.indexOf(h) < 0; });
  if (missing.length) {
    const start = headers.filter(String).length + 1;
    sh.getRange(1, start, 1, missing.length).setValues([missing]).setFontWeight('bold').setBackground('#14532d').setFontColor('#ffffff');
    headers = headers.filter(String).concat(missing);
  }
  return headers.filter(String);
}

function cellOut(v) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return v;
}

function readSheet(name) {
  const sh = getSheet(name);
  const headers = headersOf(sh, name);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const values = sh.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return values.filter(function (r) { return r[0] !== '' && r[0] !== null; }).map(function (r) {
    const o = {};
    headers.forEach(function (h, i) { o[h] = cellOut(r[i]); });
    return o;
  });
}

function readAllData() {
  return {
    trees: readSheet('Trees'),
    activities: readSheet('Activities'),
    photos: readSheet('Photos'),
    reminders: readSheet('Reminders'),
    expenses: readSheet('Expenses')
  };
}

function findRowById(sh, id) {
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return -1;
  const ids = sh.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return i + 2;
  }
  return -1;
}

function upsert(name, record) {
  if (!record || !record.id) throw new Error('ข้อมูลไม่มีรหัส (id)');
  const sh = getSheet(name);
  const headers = headersOf(sh, name);
  const now = new Date().toISOString();
  const row = findRowById(sh, record.id);
  let existing = {};
  if (row > 0) {
    const vals = sh.getRange(row, 1, 1, headers.length).getValues()[0];
    headers.forEach(function (h, i) { existing[h] = cellOut(vals[i]); });
  }
  const merged = Object.assign({}, existing, record, { updatedAt: now });
  if (!merged.createdAt) merged.createdAt = now;
  const out = headers.map(function (h) {
    let v = merged[h];
    if (v === undefined || v === null) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    return v;
  });
  if (row > 0) sh.getRange(row, 1, 1, headers.length).setValues([out]);
  else sh.appendRow(out);
  const res = {};
  headers.forEach(function (h, i) { res[h] = out[i]; });
  return res;
}

function deleteRecord(name, id) {
  const sh = getSheet(name);
  const row = findRowById(sh, id);
  if (row < 0) return;
  if (name === 'Photos') {
    const headers = headersOf(sh, name);
    const fid = sh.getRange(row, headers.indexOf('fileId') + 1).getValue();
    if (fid) { try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) { } }
  }
  sh.deleteRow(row);
}

/* ====================== Drive (รูปภาพแยกตามรหัสต้น) ====================== */
function getRootFolder() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('PHOTO_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  const it = DriveApp.getFoldersByName(PHOTO_ROOT_NAME);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_ROOT_NAME);
  props.setProperty('PHOTO_FOLDER_ID', folder.getId());
  return folder;
}

function getTreeFolder(treeId) {
  const root = getRootFolder();
  const it = root.getFoldersByName(treeId);
  return it.hasNext() ? it.next() : root.createFolder(treeId);
}

/* เก็บรูปลง Drive แล้วคืน fileId */
function storeImage(imageBase64, folder, fileName) {
  const clean = String(imageBase64).replace(/^data:image\/\w+;base64,/, '');
  const blob = Utilities.newBlob(Utilities.base64Decode(clean), 'image/jpeg', fileName);
  const file = folder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    // บางองค์กร (Google Workspace) ไม่อนุญาตการแชร์แบบสาธารณะ
  }
  return file.getId();
}

/* รูปแนบของบันทึกกิจกรรม → โฟลเดอร์ DurianSmart_Photos/_Activities */
function withImage(record, imageBase64) {
  if (!record || !imageBase64) return record;
  const root = getRootFolder();
  const it = root.getFoldersByName('_Activities');
  const folder = it.hasNext() ? it.next() : root.createFolder('_Activities');
  const id = storeImage(imageBase64, folder, 'ACT_' + (record.date || 'photo') + '_' + record.id + '.jpg');
  record.photoId = id;
  record.photoUrl = 'https://lh3.googleusercontent.com/d/' + id;
  return record;
}

function savePhoto(record, imageBase64) {
  if (!record || !record.treeId) throw new Error('ไม่มีรหัสต้นของรูปภาพ');
  if (imageBase64) {
    // ถ่ายใหม่แทนภาพเดิม: ย้ายไฟล์รูปเก่าลงถังขยะ
    const sh = getSheet('Photos'), row = findRowById(sh, record.id);
    if (row > 0) {
      const oldId = sh.getRange(row, headersOf(sh, 'Photos').indexOf('fileId') + 1).getValue();
      if (oldId) { try { DriveApp.getFileById(oldId).setTrashed(true); } catch (e) { } }
    }
    record.fileId = storeImage(imageBase64, getTreeFolder(record.treeId),
      record.treeId + '_' + (record.date || 'photo') + '_' + record.id + '.jpg');
    record.url = 'https://lh3.googleusercontent.com/d/' + record.fileId;
  }
  return upsert('Photos', record);
}

/* ====================== AI (Gemini) – รองรับหลายคีย์ สลับอัตโนมัติ ======================
 * ใส่คีย์ใน Script Properties ได้ 2 แบบ (ใช้ร่วมกันได้):
 *   GEMINI_API_KEYS = คีย์1,คีย์2,คีย์3        (คั่นด้วย , หรือขึ้นบรรทัดใหม่)
 *   GEMINI_API_KEY, GEMINI_API_KEY_2, GEMINI_API_KEY_3, ...  (สูงสุด 20)
 * GEMINI_MODEL = gemini-3.5-flash (ไม่บังคับ) · GEMINI_FALLBACK_MODELS = gemini-3.5-flash-lite (ไม่บังคับ คั่นด้วย ,)
 * ถ้าคีย์ไหนโควตาหมด/ใช้ไม่ได้ ระบบพักคีย์นั้นชั่วคราวแล้วลองคีย์ถัดไปให้อัตโนมัติ และสลับคีย์เริ่มต้นทุกครั้งเพื่อกระจายโควตา
 */
function aiKeys() {
  const props = PropertiesService.getScriptProperties().getProperties();
  const list = [];
  const add = function (v) { String(v || '').split(/[\s,;]+/).forEach(function (k) { k = k.trim(); if (k && list.indexOf(k) < 0) list.push(k); }); };
  add(props.GEMINI_API_KEYS);
  add(props.GEMINI_API_KEY);
  for (let i = 1; i <= 20; i++) add(props['GEMINI_API_KEY_' + i]);
  return list;
}
function aiModels() {
  const props = PropertiesService.getScriptProperties();
  const main = String(props.getProperty('GEMINI_MODEL') || 'gemini-3.5-flash').trim();
  const fb = String(props.getProperty('GEMINI_FALLBACK_MODELS') || 'gemini-3.5-flash-lite').split(/[\s,;]+/).filter(String);
  return [main].concat(fb.filter(function (m) { return m !== main; }));
}
function keyFp(key) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key).slice(0, 4)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

/* เรียก Gemini: ลองทุกคีย์ (เริ่มจากคีย์ถัดไปแบบวนรอบ) × ทุกโมเดล จนกว่าจะสำเร็จ */
function callGemini(parts, temperature) {
  const keys = aiKeys();
  if (!keys.length) throw new Error('NO_AI_KEY: ยังไม่ได้ตั้งค่า GEMINI_API_KEYS ใน Script Properties');
  const models = aiModels();
  const cache = CacheService.getScriptCache();
  const props = PropertiesService.getScriptProperties();
  const start = (+props.getProperty('AI_KEY_IDX') || 0) % keys.length;
  props.setProperty('AI_KEY_IDX', String((start + 1) % keys.length));
  const order = [];
  for (let i = 0; i < keys.length; i++) order.push((start + i) % keys.length);
  // คีย์ที่ถูกพักไว้ ย้ายไปลองท้ายสุด
  order.sort(function (a, b) { return (cache.get('ai_cd_' + keyFp(keys[a])) ? 1 : 0) - (cache.get('ai_cd_' + keyFp(keys[b])) ? 1 : 0); });
  const payload = JSON.stringify({ contents: [{ parts: parts }], generationConfig: { responseMimeType: 'application/json', temperature: temperature === undefined ? 0.2 : temperature } });
  const errors = [];
  for (let oi = 0; oi < order.length; oi++) {
    const ki = order[oi], key = keys[ki], fp = keyFp(key);
    for (let mi = 0; mi < models.length; mi++) {
      const model = models[mi];
      let code = 0, text = '';
      try {
        const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
          { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: payload, muteHttpExceptions: true });
        code = res.getResponseCode(); text = res.getContentText();
      } catch (e) { code = -1; text = String(e && e.message || e); }
      if (code === 200) {
        const data = JSON.parse(text);
        const raw = ((((data.candidates || [])[0] || {}).content || {}).parts || []).map(function (p) { return p.text || ''; }).join('');
        try {
          return { result: JSON.parse(raw.replace(/```json|```/g, '').trim()), model: model, keyNo: ki + 1, keyCount: keys.length };
        } catch (e) { errors.push('คีย์ ' + (ki + 1) + '/' + model + ': อ่านผลไม่ได้'); continue; }
      }
      errors.push('คีย์ ' + (ki + 1) + '/' + model + ': ' + code + ' ' + text.slice(0, 120));
      if (code === 404) continue;                                   // โมเดลนี้ใช้ไม่ได้ → ลองโมเดลถัดไป คีย์เดิม
      if (code === 429 || /RESOURCE_EXHAUSTED|quota/i.test(text)) {  // โควตาหมด → ลองโมเดลสำรอง แล้วพักคีย์
        if (mi < models.length - 1) continue;
        cache.put('ai_cd_' + fp, '429', 120); break;
      }
      if (code === 400 || code === 401 || code === 403) {            // คีย์ใช้ไม่ได้/ไม่มี billing → พักคีย์ 6 ชม.
        if (/API key|API_KEY|PERMISSION|billing|suspended|denied/i.test(text)) { cache.put('ai_cd_' + fp, 'bad', 21600); break; }
        throw new Error('Gemini error ' + code + ': ' + text.slice(0, 300));       // คำขอผิด (ไม่ใช่ปัญหาคีย์)
      }
      if (code >= 500 || code === -1) continue;                     // เซิร์ฟเวอร์ Gemini ขัดข้องชั่วคราว
    }
  }
  throw new Error('AI_ALL_FAILED: ทุกคีย์ใช้ไม่ได้ตอนนี้ (' + keys.length + ' คีย์) · ' + errors.slice(-3).join(' | '));
}

/* สถานะคีย์ทั้งหมด (ไม่เปิดเผยค่าคีย์ แสดงเป็นลายนิ้วมือ) – ตรวจด้วยการขอรายชื่อโมเดล ไม่เสียโควตา */
function aiStatus() {
  const keys = aiKeys(), cache = CacheService.getScriptCache();
  return {
    ok: true, models: aiModels(),
    keys: keys.map(function (key, i) {
      let code = 0;
      try { code = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': key }, muteHttpExceptions: true }).getResponseCode(); } catch (e) { code = -1; }
      const cd = cache.get('ai_cd_' + keyFp(key));
      return { no: i + 1, fp: keyFp(key), length: key.length, valid: code === 200, code: code, cooldown: cd || '' };
    })
  };
}

function analyzeImage(body) {
  const image = String(body.image || '').replace(/^data:image\/\w+;base64,/, '');
  if (!image) throw new Error('ไม่มีรูปภาพ');
  const ctx = body.context || {};
  const prompt = [
    'คุณคือนักวิชาการเกษตรผู้เชี่ยวชาญด้านทุเรียนในประเทศไทย วิเคราะห์ภาพต้นทุเรียนนี้อย่างละเอียดจากสิ่งที่เห็นจริงในภาพ',
    'ข้อมูลต้น: ' + JSON.stringify(ctx.tree || {}),
    'ผลการวัดครั้งก่อน: ' + JSON.stringify(ctx.previous || 'ไม่มี'),
    'ประวัติการดูแลล่าสุด: ' + JSON.stringify(ctx.activities || []),
    'ค่าที่วัดจากภาพด้วยมาตราส่วนในเครื่อง: ' + JSON.stringify(ctx.measured || {}),
    'ปริมาณฝน 7 วันล่าสุด (มม.): ' + JSON.stringify(ctx.rain7dMm === undefined ? null : ctx.rain7dMm),
    'กติกาเรื่องขนาด: ถ้า measured.method เป็น ref หรือ dist ให้ตอบ heightCm/canopyCm เท่ากับค่าที่วัดได้ (ห้ามเดาใหม่) ถ้าเป็น compare หรือ age ให้ประเมินเองจากภาพ โดยเทียบกับขนาดใบทุเรียน (ยาว 10–15 ซม.) คน/สิ่งของในภาพ และอายุต้น',
    'กติกาเรื่องคะแนน: Health Score ประเมินจากสีใบ ความแน่นของทรงพุ่ม ใบเหลือง/ไหม้/ร่วง ยอดอ่อน กิ่งแห้ง โคนต้น 90-100=สมบูรณ์มาก 75-89=ดี 50-74=เฝ้าระวัง ต่ำกว่า 50=ต้องดูแลด่วน',
    'greenness = ร้อยละของใบที่เป็นสีเขียวปกติ (ไม่นับดิน ลำต้น ท้องฟ้า หญ้า) · leafColorPct ให้รวมกันได้ 100',
    'ตรวจหาโรคและแมลง เช่น รากเน่าโคนเน่า (ไฟทอปธอรา), ใบไหม้, ใบติด, ใบจุด, ราสนิม, เพลี้ยไก่แจ้, เพลี้ยไฟ, ไรแดง, หนอนเจาะลำต้น, ขาดธาตุอาหาร · ระบุ confidence (0-100) ตามความชัดเจนในภาพ ถ้าไม่เห็นอาการชัดเจนให้ issues เป็น [] อย่าเดา',
    'ให้คำแนะนำเป็นภาษาไทยที่เกษตรกรเข้าใจง่าย เรียงตามความเร่งด่วน เชื่อมโยงกับประวัติการดูแลและฝน',
    'ถ้าภาพไม่ใช่ต้นทุเรียน ให้ isDurian=false · ถ้าภาพมืด/เบลอ/ไม่เห็นทั้งต้น ให้บอกใน photoQuality',
    'ตอบกลับเป็น JSON เท่านั้น ตามรูปแบบ:',
    '{"isDurian":true,"heightCm":number,"canopyCm":number,"greenness":number,"healthScore":number,"leafColorPct":{"darkGreen":n,"lightGreen":n,"yellow":n,"brown":n},',
    '"canopyDensity":0-100,"growthStage":"ระยะของต้น เช่น แตกใบอ่อน/ใบเพสลาด/ใบแก่/ออกดอก/ติดผล","photoQuality":"ดี หรือ ปัญหาที่พบ",',
    '"status":"good|warn|bad","issues":[{"name":"ชื่อโรค/อาการ","severity":"low|medium|high","confidence":0-100,"symptoms":"อาการที่เห็น"}],',
    '"summary":"สรุปสั้น 1-2 ประโยค","recommendations":["[ด่วน/ควรทำ/ติดตาม] คำแนะนำข้อ 1","ข้อ 2"]}'
  ].join('\n');
  return callGemini([{ text: prompt }, { inline_data: { mime_type: 'image/jpeg', data: image } }], 0.2);
}

/* ภาพใบระยะใกล้ → เลือกอาการจากรายการที่แอปส่งมา */
function analyzeLeaf(body) {
  const image = String(body.image || '').replace(/^data:image\/\w+;base64,/, '');
  if (!image) throw new Error('ไม่มีรูปภาพ');
  const prompt = [
    'คุณคือนักโรคพืชผู้เชี่ยวชาญทุเรียนในประเทศไทย ดูภาพใบ/กิ่ง/ลำต้นทุเรียนระยะใกล้นี้',
    'เลือกเฉพาะอาการที่เห็นชัดในภาพ จากรายการ (key: คำอธิบาย): ' + JSON.stringify(body.symptoms || {}),
    'ตอบ JSON เท่านั้น: {"isPlant":true,"symptoms":["key ที่เห็นจริง"],"findings":"สิ่งที่เห็นในภาพ 1-2 ประโยค","likely":"โรค/ปัญหาที่น่าจะเป็นที่สุด หรือ ไม่พบความผิดปกติ","confidence":0-100}',
    'ถ้าไม่เห็นความผิดปกติ ให้ symptoms เป็น [] อย่าเดา'
  ].join('\n');
  return callGemini([{ text: prompt }, { inline_data: { mime_type: 'image/jpeg', data: image } }], 0.1);
}

/* ====================== Setup ====================== */
function setup() {
  Object.keys(SHEETS).forEach(function (name) {
    const sh = ss().getSheetByName(name) || ss().insertSheet(name);
    if (sh.getLastRow() === 0) prepareSheet(sh, name);
    else headersOf(sh, name);
  });
  const def = ss().getSheetByName('Sheet1') || ss().getSheetByName('ชีต1');
  if (def && def.getLastRow() === 0 && ss().getSheets().length > 1) ss().deleteSheet(def);

  // ทะเบียนต้นเริ่มต้น T-01 ถึง T-21 (3 แถว x 7 ต้น)
  if (readSheet('Trees').length === 0) {
    for (let i = 1; i <= 21; i++) {
      const id = 'T-' + (i < 10 ? '0' + i : i);
      upsert('Trees', {
        id: id, name: 'ต้นที่ ' + i, variety: 'หมอนทอง', plantDate: '', price: 0,
        row: Math.floor((i - 1) / 7) + 1, col: ((i - 1) % 7) + 1, note: ''
      });
    }
  }
  if (readSheet('Reminders').length === 0) {
    const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    upsert('Reminders', { id: 'R-fert', title: 'ใส่ปุ๋ยสูตร 15-15-15', type: 'fertilizer', product: 'ปุ๋ยสูตร 15-15-15', intervalDays: 30, lastDone: today, amountPerTree: 0.5, unit: 'กก.', scope: 'all', treeIds: '', active: true, note: '' });
    upsert('Reminders', { id: 'R-tricho', title: 'ฉีดพ่นไตรโคเดอร์มา', type: 'spray', product: 'ไตรโคเดอร์มา', intervalDays: 15, lastDone: today, amountPerTree: 50, unit: 'กรัม', scope: 'all', treeIds: '', active: true, note: 'ผสมน้ำ 20 ลิตร ฉีดโคนต้นช่วงเย็น' });
  }
  getRootFolder();
  bumpVersion();
  Logger.log('ติดตั้งเรียบร้อย ✅  ต่อไป: Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone)');
}

/* ส่งรูปของต้นไม้กลับเป็น base64 (เฉพาะไฟล์ที่อยู่ในชีต Photos) – ใช้เทียบภาพในเครื่อง */
function photoImage(fileId) {
  if (!fileId) throw new Error('ไม่มีรหัสรูป');
  const ok = readSheet('Photos').some(function (p) { return String(p.fileId) === String(fileId); });
  if (!ok) throw new Error('ไม่พบรูปนี้ในระบบ');
  const blob = DriveApp.getFileById(fileId).getBlob();
  return { ok: true, mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}
