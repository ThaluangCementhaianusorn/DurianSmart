/* ===== DurianSmart – สภาพอากาศ (Open-Meteo ฟรี ไม่ต้องใช้คีย์) + คำแนะนำการให้น้ำ ===== */
const WX_CODES = {
  0: ['ท้องฟ้าแจ่มใส', '☀️'], 1: ['มีเมฆบางส่วน', '🌤️'], 2: ['มีเมฆมาก', '⛅'], 3: ['เมฆครึ้ม', '☁️'],
  45: ['มีหมอก', '🌫️'], 48: ['มีหมอก', '🌫️'],
  51: ['ฝนปรอย', '🌦️'], 53: ['ฝนปรอย', '🌦️'], 55: ['ฝนปรอยหนา', '🌦️'], 56: ['ฝนปรอย', '🌦️'], 57: ['ฝนปรอย', '🌦️'],
  61: ['ฝนเล็กน้อย', '🌧️'], 63: ['ฝนปานกลาง', '🌧️'], 65: ['ฝนหนัก', '🌧️'], 66: ['ฝนเย็น', '🌧️'], 67: ['ฝนหนัก', '🌧️'],
  80: ['ฝนตกเป็นช่วง', '🌦️'], 81: ['ฝนตกเป็นช่วง', '🌧️'], 82: ['ฝนตกหนักเป็นช่วง', '⛈️'],
  95: ['พายุฝนฟ้าคะนอง', '⛈️'], 96: ['พายุฝนฟ้าคะนอง', '⛈️'], 99: ['พายุลูกเห็บ', '⛈️']
};
const TH_DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const DEFAULT_PLACE = { lat: 12.6112, lon: 102.1039, name: 'จันทบุรี (ค่าเริ่มต้น)' };
const PAST = 7;

const Weather = {
  KEY: 'ds_weather',
  place() {
    const c = DS.cfg;
    return num(c.lat) !== null && num(c.lon) !== null ? { lat: +c.lat, lon: +c.lon, name: c.placeName || 'ตำแหน่งสวน', set: true } : Object.assign({ set: false }, DEFAULT_PLACE);
  },
  code(c) { return WX_CODES[c] || ['-', '🌡️']; },
  async get(force) {
    const p = this.place();
    const key = p.lat.toFixed(3) + ',' + p.lon.toFixed(3);
    try {
      const c = JSON.parse(localStorage.getItem(this.KEY) || 'null');
      if (!force && c && c.key === key && Date.now() - c.t < 30 * 60 * 1000) return c.data;
    } catch (e) { }
    const u = 'https://api.open-meteo.com/v1/forecast?latitude=' + p.lat + '&longitude=' + p.lon +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,et0_fao_evapotranspiration' +
      '&timezone=Asia%2FBangkok&forecast_days=7&past_days=' + PAST;
    const r = await fetch(u);
    if (!r.ok) throw new Error('โหลดสภาพอากาศไม่สำเร็จ');
    const data = await r.json();
    try { localStorage.setItem(this.KEY, JSON.stringify({ key, t: Date.now(), data })); } catch (e) { }
    return data;
  },
  async search(name) {
    const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=6&language=th&countryCode=TH&name=' + encodeURIComponent(name));
    const j = await r.json();
    return (j.results || []).map((x) => ({ name: [x.name, x.admin2, x.admin1].filter(Boolean).join(', '), lat: x.latitude, lon: x.longitude }));
  },
  locate() {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) return rej(new Error('อุปกรณ์ไม่รองรับ GPS'));
      navigator.geolocation.getCurrentPosition((p) => res({ lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4) }),
        () => rej(new Error('ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง')), { enableHighAccuracy: true, timeout: 15000 });
    });
  },

  /* คำแนะนำการให้น้ำ: ใช้ค่าการระเหยน้ำ (ET0) × พื้นที่ทรงพุ่ม × ค่าสัมประสิทธิ์พืช ลบด้วยฝนที่คาดว่าจะได้รับ */
  advice(w) {
    const d = w.daily, t = PAST;
    const sum = (a, s, e) => a.slice(s, e).reduce((x, y) => x + (y || 0), 0);
    const rainPast3 = sum(d.precipitation_sum, t - 3, t);
    const rainPast7 = sum(d.precipitation_sum, 0, t);
    const rainToday = d.precipitation_sum[t] || 0, rainTom = d.precipitation_sum[t + 1] || 0;
    const probToday = d.precipitation_probability_max[t] || 0, probTom = d.precipitation_probability_max[t + 1] || 0;
    const expRain = rainToday * Math.max(0.4, probToday / 100) + rainTom * (probTom / 100) * 0.5;
    const et0 = d.et0_fao_evapotranspiration[t] || 4;
    const tmax = d.temperature_2m_max[t], rh = w.current.relative_humidity_2m, wind = w.current.wind_speed_10m;
    const canopy = Calc.avgAsOf('canopy', todayStr()) || 150;
    const area = Math.PI * Math.pow(canopy / 200, 2);
    const kc = 0.9;
    const need = et0 * Math.max(1, area) * kc / 0.7; // ประสิทธิภาพการให้น้ำ ~70%
    const effRain = Math.max(0, expRain - 2) * 0.7 * area;
    let liters = Math.max(0, Math.round((need - effRain) / 5) * 5);
    const n = Calc.trees().length;
    let level, title, sub;
    if (expRain >= 10 || rainPast3 >= 25) {
      level = 'skip'; liters = 0;
      title = 'วันนี้งดให้น้ำ';
      sub = expRain >= 10 ? `คาดว่าฝนจะตก ~${fmtNum(expRain, 0)} มม.` : `ฝนตกสะสม 3 วัน ${fmtNum(rainPast3, 0)} มม. ดินยังชื้น`;
    } else if (liters < 5) {
      level = 'light'; liters = Math.max(liters, 5);
      title = `ให้น้ำเล็กน้อย ~${liters} ลิตร/ต้น`;
      sub = 'ดินยังมีความชื้น ตรวจดินก่อนให้น้ำ';
    } else {
      level = tmax >= 35 ? 'hot' : 'water';
      liters = Math.max(10, liters);
      title = `ควรให้น้ำ ~${liters} ลิตร/ต้น`;
      sub = `รวมทั้งสวน ~${fmtNum(liters * n)} ลิตร (${n} ต้น)`;
    }
    const tips = [];
    if (level !== 'skip') tips.push(tmax >= 35 ? 'ให้น้ำช่วงเช้าตรู่ (6-8 โมง) หรือเย็น ห้ามให้ตอนแดดจัด' : 'ให้น้ำช่วงเช้าหรือเย็น รดรอบทรงพุ่ม ไม่รดชิดโคนต้น');
    if (tmax >= 35) tips.push(`อากาศร้อนจัด ${fmtNum(tmax)}°C — คลุมโคนด้วยฟาง/ใบไม้ และพรางแสงให้ต้นเล็ก`);
    if (rh >= 85 && (rainPast3 > 15 || rainToday > 5)) tips.push('ความชื้นสูง เสี่ยงโรครากเน่าโคนเน่า — ระบายน้ำไม่ให้ขังโคน ฉีดไตรโคเดอร์มา');
    if (rainPast7 < 3 && level !== 'skip') tips.push('ไม่มีฝนมา 7 วัน ดินแห้ง — คลุมโคนรักษาความชื้น');
    if (wind >= 30) tips.push(`ลมแรง ${fmtNum(wind)} กม./ชม. — ค้ำยันต้นและกิ่ง`);
    const m = new Date().getMonth();
    if (m >= 4 && m <= 9) tips.push('หน้าฝน: ทำร่องระบายน้ำ อย่าให้น้ำขังโคนต้น');
    else if (m >= 10 || m === 0) tips.push('ปลายฝน-หน้าหนาว: ต้นที่ให้ผลแล้วอาจงดน้ำ 7-15 วันเพื่อกระตุ้นการออกดอก (ต้นเล็กให้น้ำตามปกติ)');
    else tips.push('หน้าร้อน: ให้น้ำสม่ำเสมอทุก 1-2 วัน อย่าปล่อยให้ดินแห้งจัด');
    return { level, title, sub, liters, total: liters * n, tips, et0, canopy, expRain };
  },

  html(w, compact) {
    const c = w.current, d = w.daily, t = PAST;
    const [label, emo] = this.code(c.weather_code);
    const a = this.advice(w);
    const p = this.place();
    const days = [];
    for (let i = t; i < Math.min(t + 5, d.time.length); i++) {
      const dt = parseDate(d.time[i]);
      days.push(`<div class="wx-day"><b>${i === t ? 'วันนี้' : i === t + 1 ? 'พรุ่งนี้' : TH_DOW[dt.getDay()]}</b>
        <span class="wx-emo">${this.code(d.weather_code[i])[1]}</span>
        <span><b>${fmtNum(d.temperature_2m_max[i])}°</b> <small>${fmtNum(d.temperature_2m_min[i])}°</small></span>
        <small class="wx-rain">💧 ${fmtNum(d.precipitation_probability_max[i])}%</small></div>`);
    }
    const lv = { skip: ['cloud-rain', 'งด'], light: ['droplet', 'น้อย'], water: ['droplets', 'ให้น้ำ'], hot: ['sun', 'ร้อน'] }[a.level];
    return `
    <div class="wx-now">
      <div class="wx-big">${emo}</div>
      <div class="grow"><div class="wx-temp">${fmtNum(c.temperature_2m)}°C</div>
        <div class="wx-label">${label}</div>
        <div class="muted">รู้สึกเหมือน ${fmtNum(c.apparent_temperature)}° · ความชื้น ${fmtNum(c.relative_humidity_2m)}% · ลม ${fmtNum(c.wind_speed_10m)} กม./ชม.</div></div>
    </div>
    <div class="wx-extra"><div class="wx-days">${days.join('')}</div></div>
    <div class="water-box ${a.level}">
      <div class="flex"><div class="water-ic">${icon(lv[0])}</div>
        <div class="grow"><div class="water-title">${esc(a.title)}</div><div>${esc(a.sub)}</div></div></div>
      ${compact ? '' : `<div class="wx-extra"><ul class="water-tips">${a.tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <div class="muted" style="font-size:.85rem">คำนวณจากการระเหยน้ำวันนี้ ${fmtNum(a.et0, 1)} มม. × ทรงพุ่มเฉลี่ย ${fmtNum(a.canopy)} ซม.</div></div>`}
      ${a.level !== 'skip' ? `<a class="btn btn-primary btn-lg btn-block mt" href="#/log?type=water&amount=${a.liters}&product=${encodeURIComponent('น้ำ')}">${icon('notebook-pen')} บันทึกว่ารดน้ำแล้ว</a>` : ''}
    </div>
    <div class="wx-extra"><div class="flex between wrap mt muted" style="font-size:.88rem">
      <span>${icon('map-pin')} ${esc(p.name)}</span>
      <a href="#/settings" class="btn btn-sm btn-ghost">${icon('locate')} ${p.set ? 'เปลี่ยนตำแหน่ง' : 'ตั้งตำแหน่งสวน'}</a></div></div>
    <button type="button" class="btn btn-sm btn-ghost btn-block wx-toggle mt" onclick="this.closest('#wx-box').classList.toggle('wx-open');this.textContent=this.closest('#wx-box').classList.contains('wx-open')?'ย่อ ▲':'ดูพยากรณ์ 5 วัน / วิธีให้น้ำ ▼'">ดูพยากรณ์ 5 วัน / วิธีให้น้ำ ▼</button>`;
  },

  async mount(el) {
    if (!el) return;
    const p = this.place();
    if (!p.set) {
      // ลองใช้ GPS อัตโนมัติถ้าเคยอนุญาตแล้ว
      try {
        const st = await navigator.permissions?.query({ name: 'geolocation' });
        if (st && st.state === 'granted') { const g = await this.locate(); DS.saveConfig({ lat: g.lat, lon: g.lon, placeName: 'ตำแหน่งสวน (GPS)' }); }
      } catch (e) { }
    }
    try {
      const w = await this.get();
      if (!document.body.contains(el)) return;
      el.innerHTML = this.html(w);
    } catch (e) {
      el.innerHTML = `<div class="empty">${icon('cloud-off')}<b>ไม่สามารถโหลดสภาพอากาศ</b>ต้องเชื่อมต่ออินเทอร์เน็ต</div>`;
    }
    refreshIcons();
  }
};
