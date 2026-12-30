/**
 * ตั้งค่าเริ่มต้นของเว็บแอป
 * - ใส่ URL ของ Google Apps Script Web App (ลงท้ายด้วย /exec) ที่ API_URL
 *   เพื่อให้ทุกคนที่เปิดเว็บเชื่อมต่อ Google Sheet อัตโนมัติ
 * - ถ้าเว้นว่าง เว็บจะทำงานใน "โหมดตัวอย่าง" (เก็บข้อมูลในเครื่อง)
 * - ไม่ต้องใส่รหัสผ่าน (APP_TOKEN) ในไฟล์นี้ ให้กรอกในหน้า "ตั้งค่า" ของแต่ละเครื่อง
 */
window.DS_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbyxxXXRn-PrGREeu3BPZAAMA_2UtZwY7ts0fUZrX0_nRdYKSjvg4N8xOmTNz9WiUKbb/exec',
  POLL_SECONDS: 15,
  GARDEN_NAME: 'สวนทุเรียนบ้านนาริมคลอง',
  GARDEN_ADDRESS: '129 หมู่ 11'
};
