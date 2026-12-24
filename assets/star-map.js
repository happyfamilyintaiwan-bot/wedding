/* 星空紀念圖（/star-map/、/en/star-map/，2026-12-02 Alison）
   選日期、時間、地點，畫出那一刻那個地方真實的夜空，做成手機桌布、A4 列印或 IG 正方形圖。
   全部在瀏覽器裡算、在瀏覽器裡畫：日期、地點、文字都不上傳；GA4 只送情境、風格、尺寸這些固定代碼。
   星表與星座：d3-celestial（BSD-3-Clause）；城市：city-timezones（MIT）；行星：JPL 近似軌道根數；月亮：天文年曆低精度公式。
   歲差：星表是 J2000 座標，畫圖前換算到當天（IAU 1976），誤差約 0.1°。
   人物剪影：assets/star-map/fig-*.png（取自 Alison 的似顏繪；2026-12-05 起只留男女一組），畫的時候填成風格的顏色。
   中英日同一支程式，看 <html lang> 切換文字（L("中文", "English", "日本語")；沒寫日文就用英文）。 */
(() => {
  "use strict";
  const HL = document.documentElement.lang || "";
  const LANG = /^ja/i.test(HL) ? "ja" : /^en/i.test(HL) ? "en" : "zh";
  const EN = LANG === "en", JA = LANG === "ja";
  const L = (zh, en, ja) => (LANG === "zh" ? zh : JA && ja != null ? ja : en);
  const PATH = { zh: "/star-map/", en: "/en/star-map/", ja: "/ja/star-map/" }[LANG];
  const SELF = "https://wedding.knittinghiyori.com" + PATH;
  const CREDIT = "wedding.knittinghiyori.com" + PATH;
  const MAIL = "theperfectmatchfilters@gmail.com";
  const KEY = "hy-starmap:v1";
  const DBG = /[?]hy_debug=1/.test(location.search);
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const on = (s, ev, fn) => { const el = typeof s === "string" ? $(s) : s; if (el) el.addEventListener(ev, fn); };
  const esc = (s) => String(s == null ? "" : s).replace(/[<>"'&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "&": "&amp;" }[c]));
  const app = $("#sm-app");
  if (!app) return;

  /* ── GA4：只送固定代碼（core §3-1 第 4 條：不送日期、地點、文字） ── */
  let started = false, resulted = false;
  function track(name, params) {
    try {
      const p = Object.assign({ tool_id: "wedding_star_map" }, params || {});
      if (DBG) console.log("[hy-wedding]", name, p);
      if (typeof gtag === "function") gtag("event", name, p);
    } catch (e) { /* 追蹤壞掉不影響工具 */ }
  }
  function touch() { if (started) return; started = true; track("tool_start", { entry_point: fromLink ? "shared" : hadSaved ? "saved" : "direct" }); }

  /* ═════════════ 天文計算 ═════════════ */
  const RAD = Math.PI / 180, DEG = 180 / Math.PI;
  const norm = (a) => ((a % 360) + 360) % 360;
  const jd = (ms) => ms / 864e5 + 2440587.5;
  function lstDeg(J, lon) {   // 地方恆星時（度）
    const d = J - 2451545, T = d / 36525;
    return norm(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T + lon);
  }
  function horiz(ra, dec, lat, lst) {   // 赤經赤緯（度）→ 高度、方位（度；方位從北往東量）
    const H = (lst - ra) * RAD, d = dec * RAD, la = lat * RAD;
    const sinAlt = Math.sin(d) * Math.sin(la) + Math.cos(d) * Math.cos(la) * Math.cos(H);
    const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
    const az = Math.atan2(-Math.cos(d) * Math.sin(H), Math.sin(d) * Math.cos(la) - Math.cos(d) * Math.sin(la) * Math.cos(H));
    return [alt * DEG, norm(az * DEG)];
  }
  const OBL = 23.43928 * RAD;
  function ecl2eq(x, y, z) {   // 黃道直角座標 → 赤經赤緯（度）
    const ye = y * Math.cos(OBL) - z * Math.sin(OBL), ze = y * Math.sin(OBL) + z * Math.cos(OBL);
    return [norm(Math.atan2(ye, x) * DEG), Math.atan2(ze, Math.hypot(x, ye)) * DEG];
  }
  function eclLonLat2eq(lon, lat) { const l = lon * RAD, b = lat * RAD; return ecl2eq(Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)); }
  // JPL「Approximate Positions of the Planets」表 1（1800–2050）：a, e, I, L, 近日點經度, 升交點經度，各附每世紀變化
  const PLANETS = {
    mercury: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
    venus: [0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890, 181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
    earth: [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0],
    mars: [1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
    jupiter: [5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
    saturn: [9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794],
  };
  function helio(k, T) {
    const p = PLANETS[k];
    const a = p[0] + p[1] * T, e = p[2] + p[3] * T, I = (p[4] + p[5] * T) * RAD, Lm = p[6] + p[7] * T, wb = p[8] + p[9] * T, Om = (p[10] + p[11] * T) * RAD;
    const w = wb * RAD - Om;
    let M = norm(Lm - wb); if (M > 180) M -= 360; M *= RAD;
    let E = M + e * Math.sin(M);
    for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(Om), sO = Math.sin(Om), cI = Math.cos(I), sI = Math.sin(I);
    return [(cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
            (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
            sw * sI * xp + cw * sI * yp];
  }
  function planetRaDec(k, T) {
    const p = helio(k, T), e = helio("earth", T);
    return ecl2eq(p[0] - e[0], p[1] - e[1], p[2] - e[2]);
  }
  function sunLon(T) {
    const g = (357.528 + 35999.050 * T) * RAD;
    return norm(280.460 + 36000.771 * T + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g));
  }
  function moonEcl(T) {   // 天文年曆低精度月亮位置（約 0.3°）
    const s = (a, b) => Math.sin((a + b * T) * RAD);
    const lon = 218.32 + 481267.881 * T + 6.29 * s(134.9, 477198.85) - 1.27 * s(259.2, -413335.38) + 0.66 * s(235.7, 890534.23)
      + 0.21 * s(269.9, 954397.70) - 0.19 * s(357.5, 35999.05) - 0.11 * s(186.6, 966404.05);
    const lat = 5.13 * s(93.3, 483202.03) + 0.28 * s(228.2, 960400.87) - 0.28 * s(318.3, 6003.18) - 0.17 * s(217.6, -407332.20);
    return [norm(lon), lat];
  }
  function precMat(T) {   // J2000 → 當天的歲差矩陣（IAU 1976）
    const as = RAD / 3600;
    const z0 = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) * as, z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) * as, th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) * as;
    const cz0 = Math.cos(z0), sz0 = Math.sin(z0), cz = Math.cos(z), sz = Math.sin(z), ct = Math.cos(th), st = Math.sin(th);
    return [[cz * ct * cz0 - sz * sz0, -cz * ct * sz0 - sz * cz0, -cz * st], [sz * ct * cz0 + cz * sz0, -sz * ct * sz0 + cz * cz0, -sz * st], [st * cz0, -st * sz0, ct]];
  }
  const vec = (ra, dec) => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];
  const unvec = (v) => [norm(Math.atan2(v[1], v[0]) * DEG), Math.atan2(v[2], Math.hypot(v[0], v[1])) * DEG];
  /* 算出一個時刻、地點的天空：回傳每顆星、行星、月亮的高度方位 */
  function skyAt(utcMs, lat, lng) {
    const J = jd(utcMs), T = (J - 2451545) / 36525, lst = lstDeg(J, lng);
    const hd = (ra, dec) => horiz(ra, dec, lat, lst);   // 當天座標（月亮、太陽）
    const P = precMat(T);
    const h = (ra, dec) => {   // J2000 座標（星、星座、行星）：先做歲差
      const v = vec(ra, dec), w = [0, 1, 2].map((i) => P[i][0] * v[0] + P[i][1] * v[1] + P[i][2] * v[2]);
      return hd(norm(Math.atan2(w[1], w[0]) * DEG), Math.asin(Math.max(-1, Math.min(1, w[2]))) * DEG);
    };
    const [mLon, mLat] = moonEcl(T), sL = sunLon(T);
    const mEq = eclLonLat2eq(mLon, mLat), sEq = eclLonLat2eq(sL, 0);
    const elong = Math.acos(Math.max(-1, Math.min(1, Math.cos(mLat * RAD) * Math.cos((mLon - sL) * RAD))));
    const k = (1 - Math.cos(elong)) / 2;   // 月亮被照亮的比例
    // 從月亮往太陽方向走 3° 的點：用來決定亮面朝哪
    const vm = vec(mEq[0], mEq[1]), vs = vec(sEq[0], sEq[1]);
    const dot = vm[0] * vs[0] + vm[1] * vs[1] + vm[2] * vs[2], ang = Math.acos(Math.max(-1, Math.min(1, dot)));
    const t = Math.min(1, 3 * RAD / Math.max(ang, 1e-6)), sa = Math.sin(ang);
    const toward = sa < 1e-6 ? mEq : unvec(vm.map((v, i) => (Math.sin((1 - t) * ang) * v + Math.sin(t * ang) * vs[i]) / sa));
    const mH = hd(mEq[0], mEq[1]);
    mH[0] -= 0.95 * Math.cos(mH[0] * RAD);   // 月亮視差（地表看比地心低約 1°）
    const sunH = hd(sEq[0], sEq[1]);
    return {
      lst, h,
      moon: { alt: mH[0], az: mH[1], k, toward: hd(toward[0], toward[1]) },
      sunAlt: sunH[0],
      planets: ["mercury", "venus", "mars", "jupiter", "saturn"].map((n) => { const [ra, dec] = planetRaDec(n, T); const [alt, az] = h(ra, dec); return { n, alt, az }; }),
    };
  }

  /* 當地時間 → UTC（用瀏覽器內建時區資料，夏令時間也算得對） */
  function tzOffsetMin(tz, utcMs) {
    try {
      const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
      const p = {}; f.formatToParts(new Date(utcMs)).forEach((x) => { p[x.type] = x.value; });
      const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
      return Math.round((asUtc - utcMs) / 6e4);
    } catch (e) { return null; }
  }
  function toUtc(dateStr, timeStr, place) {
    const [y, mo, d] = dateStr.split("-").map(Number), [hh, mi] = (timeStr || "20:00").split(":").map(Number);
    const guess = Date.UTC(y, mo - 1, d, hh, mi);
    if (place.tz) {
      let off = tzOffsetMin(place.tz, guess);
      if (off != null) {
        let utc = guess - off * 6e4;
        const off2 = tzOffsetMin(place.tz, utc);
        if (off2 != null && off2 !== off) utc = guess - off2 * 6e4;
        return utc;
      }
    }
    return guess - (place.off != null ? place.off : 8 * 60) * 6e4;
  }

  /* ═════════════ 資料 ═════════════ */
  let SKY = null, CITIES = null;
  const skyReady = fetch("/assets/star-map/sky.json").then((r) => r.json()).then((d) => { SKY = d; }).catch(() => { toast(L("星空資料載入失敗，請重新整理", "Could not load star data. Please reload.", "星のデータを読み込めませんでした。再読み込みしてください。")); });
  function loadCities() { if (!CITIES) CITIES = fetch("/assets/star-map/cities.json").then((r) => r.json()).then((d) => d.c).catch(() => []); return CITIES; }
  // 中文地名（台灣鄉鎮景點＋常去的國外城市）：經緯度到小數點後兩位就夠（星空差不到 0.1°）
  const ZH_PLACES = [
    ["台北", 25.03, 121.57, "Asia/Taipei", "台北市"], ["新北・板橋", 25.01, 121.46, "Asia/Taipei"], ["基隆", 25.13, 121.74, "Asia/Taipei"], ["桃園", 24.99, 121.30, "Asia/Taipei"],
    ["新竹", 24.80, 120.97, "Asia/Taipei"], ["苗栗", 24.56, 120.82, "Asia/Taipei"], ["台中", 24.15, 120.67, "Asia/Taipei"], ["彰化", 24.08, 120.54, "Asia/Taipei"],
    ["南投", 23.91, 120.68, "Asia/Taipei"], ["雲林・斗六", 23.71, 120.54, "Asia/Taipei"], ["嘉義", 23.48, 120.45, "Asia/Taipei"], ["台南", 23.00, 120.23, "Asia/Taipei"],
    ["高雄", 22.63, 120.30, "Asia/Taipei"], ["屏東", 22.67, 120.49, "Asia/Taipei"], ["宜蘭", 24.76, 121.75, "Asia/Taipei"], ["花蓮", 23.99, 121.60, "Asia/Taipei"],
    ["台東", 22.76, 121.14, "Asia/Taipei"], ["澎湖・馬公", 23.57, 119.59, "Asia/Taipei"], ["金門", 24.44, 118.32, "Asia/Taipei"], ["馬祖・南竿", 26.16, 119.95, "Asia/Taipei"],
    ["淡水", 25.17, 121.44, "Asia/Taipei", "新北"], ["九份", 25.11, 121.85, "Asia/Taipei", "新北"], ["北投", 25.13, 121.50, "Asia/Taipei", "台北"], ["陽明山", 25.16, 121.55, "Asia/Taipei", "台北"],
    ["礁溪", 24.83, 121.77, "Asia/Taipei", "宜蘭"], ["太魯閣", 24.16, 121.62, "Asia/Taipei", "花蓮"], ["合歡山", 24.14, 121.27, "Asia/Taipei", "南投"], ["清境農場", 24.06, 121.16, "Asia/Taipei", "南投"],
    ["日月潭", 23.86, 120.92, "Asia/Taipei", "南投"], ["阿里山", 23.51, 120.80, "Asia/Taipei", "嘉義"], ["鹿港", 24.06, 120.43, "Asia/Taipei", "彰化"], ["安平", 23.00, 120.16, "Asia/Taipei", "台南"],
    ["旗津", 22.61, 120.27, "Asia/Taipei", "高雄"], ["墾丁", 21.95, 120.80, "Asia/Taipei", "屏東"], ["小琉球", 22.34, 120.37, "Asia/Taipei", "屏東"], ["綠島", 22.66, 121.49, "Asia/Taipei", "台東"],
    ["蘭嶼", 22.05, 121.55, "Asia/Taipei", "台東"], ["七股", 23.13, 120.09, "Asia/Taipei", "台南"],
    ["東京", 35.68, 139.65, "Asia/Tokyo", "日本"], ["大阪", 34.69, 135.50, "Asia/Tokyo", "日本"], ["京都", 35.01, 135.77, "Asia/Tokyo", "日本"], ["札幌", 43.06, 141.35, "Asia/Tokyo", "日本"],
    ["福岡", 33.59, 130.40, "Asia/Tokyo", "日本"], ["沖繩・那霸", 26.21, 127.68, "Asia/Tokyo", "日本"], ["首爾", 37.57, 126.98, "Asia/Seoul", "韓國"], ["釜山", 35.18, 129.08, "Asia/Seoul", "韓國"],
    ["濟州島", 33.50, 126.53, "Asia/Seoul", "韓國"], ["香港", 22.32, 114.17, "Asia/Hong_Kong"], ["澳門", 22.20, 113.54, "Asia/Macau"], ["上海", 31.23, 121.47, "Asia/Shanghai", "中國"],
    ["北京", 39.90, 116.41, "Asia/Shanghai", "中國"], ["新加坡", 1.35, 103.82, "Asia/Singapore"], ["吉隆坡", 3.14, 101.69, "Asia/Kuala_Lumpur", "馬來西亞"], ["曼谷", 13.76, 100.50, "Asia/Bangkok", "泰國"],
    ["清邁", 18.79, 98.99, "Asia/Bangkok", "泰國"], ["峇里島", -8.41, 115.19, "Asia/Makassar", "印尼"], ["河內", 21.03, 105.83, "Asia/Ho_Chi_Minh", "越南"], ["胡志明市", 10.82, 106.63, "Asia/Ho_Chi_Minh", "越南"],
    ["峴港", 16.05, 108.20, "Asia/Ho_Chi_Minh", "越南"], ["馬尼拉", 14.60, 120.98, "Asia/Manila", "菲律賓"], ["宿霧", 10.32, 123.89, "Asia/Manila", "菲律賓"], ["雪梨", -33.87, 151.21, "Australia/Sydney", "澳洲"],
    ["墨爾本", -37.81, 144.96, "Australia/Melbourne", "澳洲"], ["布里斯本", -27.47, 153.03, "Australia/Brisbane", "澳洲"], ["奧克蘭", -36.85, 174.76, "Pacific/Auckland", "紐西蘭"], ["皇后鎮", -45.03, 168.66, "Pacific/Auckland", "紐西蘭"],
    ["倫敦", 51.51, -0.13, "Europe/London", "英國"], ["巴黎", 48.86, 2.35, "Europe/Paris", "法國"], ["羅馬", 41.90, 12.50, "Europe/Rome", "義大利"], ["威尼斯", 45.44, 12.32, "Europe/Rome", "義大利"],
    ["巴塞隆納", 41.39, 2.17, "Europe/Madrid", "西班牙"], ["阿姆斯特丹", 52.37, 4.90, "Europe/Amsterdam", "荷蘭"], ["柏林", 52.52, 13.41, "Europe/Berlin", "德國"], ["布拉格", 50.08, 14.44, "Europe/Prague", "捷克"],
    ["維也納", 48.21, 16.37, "Europe/Vienna", "奧地利"], ["蘇黎世", 47.38, 8.54, "Europe/Zurich", "瑞士"], ["雷克雅維克", 64.15, -21.94, "Atlantic/Reykjavik", "冰島"], ["聖托里尼", 36.39, 25.46, "Europe/Athens", "希臘"],
    ["紐約", 40.71, -74.01, "America/New_York", "美國"], ["洛杉磯", 34.05, -118.24, "America/Los_Angeles", "美國"], ["舊金山", 37.77, -122.42, "America/Los_Angeles", "美國"], ["西雅圖", 47.61, -122.33, "America/Los_Angeles", "美國"],
    ["拉斯維加斯", 36.17, -115.14, "America/Los_Angeles", "美國"], ["檀香山・夏威夷", 21.31, -157.86, "Pacific/Honolulu", "美國"], ["溫哥華", 49.28, -123.12, "America/Vancouver", "加拿大"], ["多倫多", 43.65, -79.38, "America/Toronto", "加拿大"],
    ["杜拜", 25.20, 55.27, "Asia/Dubai"], ["馬爾地夫", 4.18, 73.51, "Indian/Maldives"],
  ].map(([n, lat, lng, tz, area]) => ({ n, lat, lng, tz, area: area || "" }));

  // 日本語版の地名（漢字・カタカナで検索できるように）
  const JA_PLACES = [
    ["東京", 35.68, 139.69, "東京都"], ["横浜", 35.44, 139.64, "神奈川県"], ["鎌倉", 35.32, 139.55, "神奈川県"], ["箱根", 35.23, 139.11, "神奈川県"], ["大阪", 34.69, 135.50, "大阪府"], ["京都", 35.01, 135.77, "京都府"],
    ["神戸", 34.69, 135.20, "兵庫県"], ["奈良", 34.69, 135.80, "奈良県"], ["名古屋", 35.18, 136.91, "愛知県"], ["札幌", 43.06, 141.35, "北海道"], ["函館", 41.77, 140.73, "北海道"], ["小樽", 43.19, 141.00, "北海道"],
    ["富良野", 43.34, 142.38, "北海道"], ["仙台", 38.27, 140.87, "宮城県"], ["軽井沢", 36.35, 138.60, "長野県"], ["阿智村", 35.44, 137.75, "長野県（日本一の星空）"], ["金沢", 36.56, 136.66, "石川県"], ["広島", 34.39, 132.46, "広島県"],
    ["福岡", 33.59, 130.40, "福岡県"], ["長崎", 32.75, 129.88, "長崎県"], ["鹿児島", 31.60, 130.56, "鹿児島県"], ["屋久島", 30.36, 130.53, "鹿児島県"], ["那覇", 26.21, 127.68, "沖縄県"], ["石垣島", 24.34, 124.16, "沖縄県"],
    ["宮古島", 24.80, 125.28, "沖縄県"], ["新潟", 37.92, 139.04, "新潟県"], ["静岡", 34.98, 138.38, "静岡県"], ["富士山", 35.36, 138.73, "静岡県・山梨県"], ["日光", 36.75, 139.60, "栃木県"], ["伊勢", 34.49, 136.71, "三重県"],
    ["台北", 25.03, 121.57, "台湾", "Asia/Taipei"], ["ソウル", 37.57, 126.98, "韓国", "Asia/Seoul"], ["ハワイ（ホノルル）", 21.31, -157.86, "アメリカ", "Pacific/Honolulu"], ["グアム", 13.44, 144.79, "アメリカ", "Pacific/Guam"],
    ["パリ", 48.86, 2.35, "フランス", "Europe/Paris"], ["ロンドン", 51.51, -0.13, "イギリス", "Europe/London"], ["ローマ", 41.90, 12.50, "イタリア", "Europe/Rome"], ["ニューヨーク", 40.71, -74.01, "アメリカ", "America/New_York"],
    ["バリ島", -8.41, 115.19, "インドネシア", "Asia/Makassar"], ["シンガポール", 1.35, 103.82, "", "Asia/Singapore"], ["バンコク", 13.76, 100.50, "タイ", "Asia/Bangkok"], ["シドニー", -33.87, 151.21, "オーストラリア", "Australia/Sydney"],
    ["モルディブ", 4.18, 73.51, "", "Indian/Maldives"], ["サントリーニ島", 36.39, 25.46, "ギリシャ", "Europe/Athens"],
  ].map(([n, lat, lng, area, tz]) => ({ n, lat, lng, tz: tz || "Asia/Tokyo", area }));
  const JA_CON = { And: "アンドロメダ座", Ant: "ポンプ座", Aps: "ふうちょう座", Aql: "わし座", Aqr: "みずがめ座", Ara: "さいだん座", Ari: "おひつじ座", Aur: "ぎょしゃ座", Boo: "うしかい座", CMa: "おおいぬ座", CMi: "こいぬ座", CVn: "りょうけん座", Cae: "ちょうこくぐ座", Cam: "きりん座", Cap: "やぎ座", Car: "りゅうこつ座", Cas: "カシオペヤ座", Cen: "ケンタウルス座", Cep: "ケフェウス座", Cet: "くじら座", Cha: "カメレオン座", Cir: "コンパス座", Cnc: "かに座", Col: "はと座", Com: "かみのけ座", CrA: "みなみのかんむり座", CrB: "かんむり座", Crt: "コップ座", Cru: "みなみじゅうじ座", Crv: "からす座", Cyg: "はくちょう座", Del: "いるか座", Dor: "かじき座", Dra: "りゅう座", Equ: "こうま座", Eri: "エリダヌス座", For: "ろ座", Gem: "ふたご座", Gru: "つる座", Her: "ヘルクレス座", Hor: "とけい座", Hya: "うみへび座", Hyi: "みずへび座", Ind: "インディアン座", LMi: "こじし座", Lac: "とかげ座", Leo: "しし座", Lep: "うさぎ座", Lib: "てんびん座", Lup: "おおかみ座", Lyn: "やまねこ座", Lyr: "こと座", Men: "テーブルさん座", Mic: "けんびきょう座", Mon: "いっかくじゅう座", Mus: "はえ座", Nor: "じょうぎ座", Oct: "はちぶんぎ座", Oph: "へびつかい座", Ori: "オリオン座", Pav: "くじゃく座", Peg: "ペガスス座", Per: "ペルセウス座", Phe: "ほうおう座", Pic: "がか座", PsA: "みなみのうお座", Psc: "うお座", Pup: "とも座", Pyx: "らしんばん座", Ret: "レチクル座", Scl: "ちょうこくしつ座", Sco: "さそり座", Sct: "たて座", Ser: "へび座", Sex: "ろくぶんぎ座", Sge: "や座", Sgr: "いて座", Tau: "おうし座", Tel: "ぼうえんきょう座", TrA: "みなみのさんかく座", Tri: "さんかく座", Tuc: "きょしちょう座", UMa: "おおぐま座", UMi: "こぐま座", Vel: "ほ座", Vir: "おとめ座", Vol: "とびうお座", Vul: "こぎつね座" };

  /* ═════════════ 選項 ═════════════ */
  const OCC = [
    ["anniv", L("週年紀念", "Anniversary", "記念日"), L("我們的週年紀念", "Our Anniversary", "ふたりの記念日")],
    ["wedding", L("婚禮當晚", "Wedding night", "結婚式の夜"), L("我們結婚的那一晚", "Our Wedding Night", "ふたりが結婚した夜")],
    ["propose", L("求婚那晚", "Proposal", "プロポーズ"), L("說好要一起走下去的那一晚", "The Night We Said Yes", "プロポーズの夜")],
    ["first", L("初次約會", "First date", "初デート"), L("第一次約會的那一晚", "Our First Date", "はじめてのデートの夜")],
    ["met", L("相遇那天", "The night we met", "出会った日"), L("我們相遇的那一晚", "The Night We Met", "ふたりが出会った夜")],
    ["birthday", L("生日", "Birthday", "誕生日"), L("你來到這個世界的那一天", "The Day You Were Born", "あなたが生まれた日の星空")],
    ["other", L("其他", "Something else", "そのほか"), L("那一晚的星空", "Under These Stars", "あの夜の星空")],
  ];
  const THEMES = [   // id, 名稱, 預覽色
    ["navy", L("深藍金線", "Navy & gold", "ネイビー×ゴールド"), "#0e1a33", "#c9b27a"],
    ["cream", L("奶油紙底", "Cream paper", "クリーム"), "#f4ecdf", "#17284d"],
    ["dusk", L("粉霧夜空", "Rosy dusk", "ローズ"), "#5a2232", "#e6a9b5"],
    ["mono", L("極簡黑白", "Black & white", "モノクロ"), "#111111", "#fafafa"],
  ];
  const FIGS = [["mf", L("放剪影", "Silhouette", "シルエットあり")], ["none", L("不放剪影", "No silhouette", "シルエットなし")]];   // 2026-12-05 Alison：男男、女女拿掉，只留男女剪影
  const FMTS = [["phone", L("手機桌布", "Phone wallpaper", "スマホ壁紙")], ["a4", L("A4 直式（可列印）", "A4 portrait (printable)", "A4 縦（印刷用）")], ["square", L("IG 正方形", "Square (Instagram)", "正方形（Instagram）")]];
  const DEVS = [   // 跟手機桌布產生器同一份清單
    ["ip17pm", "iPhone 17 Pro Max／16 Pro Max", 1320, 2868], ["ip17p", "iPhone 17／17 Pro／16 Pro", 1206, 2622], ["ipair", "iPhone Air", 1260, 2736],
    ["ip16pl", "iPhone 16 Plus／15 Plus／15 Pro Max", 1290, 2796], ["ip16", "iPhone 16／15／15 Pro／14 Pro", 1179, 2556], ["ip13", "iPhone 12／13／14／16e", 1170, 2532],
    ["ipse", "iPhone SE", 750, 1334], ["gs", "Galaxy S24／S25", 1080, 2340], ["gsu", "Galaxy S24 Ultra／S25 Ultra", 1440, 3120],
    ["px10", "Google Pixel 10／9／9a", 1080, 2424], ["px10p", "Google Pixel 10 Pro／9 Pro", 1280, 2856], ["px10xl", "Google Pixel 10 Pro XL／9 Pro XL／8 Pro", 1344, 2992],
    ["px8", "Google Pixel 8／8a／7／7a", 1080, 2400], ["fhd", "Android 1080 × 2400", 1080, 2400],
  ];
  const TOUCH = !!(window.matchMedia && matchMedia("(pointer:coarse)").matches);
  const AUTO = (() => {   // 手機、平板用「這支手機」的解析度；電腦預設 iPhone 16
    if (!TOUCH) return null;
    const d = window.devicePixelRatio || 1, w = Math.round(Math.min(screen.width, screen.height) * d), h = Math.round(Math.max(screen.width, screen.height) * d);
    return w >= 320 && h >= w && h <= 4000 ? [w, h] : null;
  })();
  function sizeOf(s) {
    if (s.fmt === "a4") return [2480, 3508];
    if (s.fmt === "square") return [2160, 2160];
    if (s.dev === "auto" && AUTO) return AUTO;
    const d = DEVS.find((x) => x[0] === s.dev);
    return d ? [d[2], d[3]] : [1179, 2556];
  }

  /* ── 狀態 ── */
  const pad = (n) => String(n).padStart(2, "0");
  const now = new Date();
  const DEF = {
    occ: "anniv", date: `${now.getFullYear() - 1}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, time: "20:00",
    place: EN ? { n: "New York", area: "United States", lat: 40.71, lng: -74.01, tz: "America/New_York" } : JA ? { n: "東京", area: "東京都", lat: 35.68, lng: 139.69, tz: "Asia/Tokyo" } : { n: "台北", area: "台北市", lat: 25.03, lng: 121.57, tz: "Asia/Taipei" },
    pname: "",
    fmt: "phone", dev: "auto", theme: "navy", fig: "mf", title: "", sub: "", lines: 1, labels: 0, planets: 1, coords: 1, clock: 1,
  };
  let S = JSON.parse(JSON.stringify(DEF)), hadSaved = false, fromLink = false;
  try { const raw = localStorage.getItem(KEY); if (raw) { S = Object.assign(S, JSON.parse(raw)); hadSaved = true; } } catch (e) { /* 私密瀏覽存不了，照常可用 */ }
  // 分享連結：# 後面帶設定（朋友打開看到同一張；不帶手機型號）
  const b64e = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const b64d = (s) => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return decodeURIComponent(escape(atob(s))); };
  try {
    const m = location.hash.match(/[#&]s=([\w-]+)/);
    if (m) { const o = JSON.parse(b64d(m[1])); delete o.dev; S = Object.assign(JSON.parse(JSON.stringify(DEF)), o); fromLink = true; }
  } catch (e) { /* 壞掉的連結就用預設 */ }
  if (S.fig !== "none") S.fig = "mf";   // 舊設定或分享連結裡的 mm／ff 改成剪影
  let saveT = 0;
  function persist() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 存不了沒關係 */ } }, 300); }
  function shareLink() { const o = {}; Object.keys(DEF).forEach((k) => { if (k !== "dev" && JSON.stringify(S[k]) !== JSON.stringify(DEF[k])) o[k] = S[k]; }); o.date = S.date; o.place = S.place; return SELF + "#s=" + b64e(JSON.stringify(o)); }

  const occ = () => OCC.find((o) => o[0] === S.occ) || OCC[0];
  const titleNow = () => (S.title.trim() || occ()[2]);
  function dateTxt() {
    const [y, m, d] = S.date.split("-");
    if (JA) return `${y}年${+m}月${+d}日`;
    if (!EN) return `${y}.${m}.${d}`;
    return new Date(Date.UTC(+y, +m - 1, +d)).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  }
  const placeName = () => (S.pname || "").trim() || S.place.n || L("自訂地點", "Custom location", "指定した場所");
  function coordTxt() {
    const la = S.place.lat, lo = S.place.lng;
    return `${Math.abs(la).toFixed(2)}°${la >= 0 ? "N" : "S"}  ${Math.abs(lo).toFixed(2)}°${lo >= 0 ? "E" : "W"}`;
  }
  const subNow = () => (S.sub.trim() || `${dateTxt()}${EN ? " · " : "  ·  "}${S.time}${EN ? " · " : "  ·  "}${placeName()}`);

  /* ═════════════ 畫圖 ═════════════ */
  // 每種風格：畫布底色、天空、星、連線、外框、標題字、副標字、地面、人物
  function pal(theme, round) {
    const P = {
      navy: { paper: "#0e1a33", sky: ["#0a1530", "#132350", "#1d2c58"], skyR: "#13224a", star: "#f6f1e4", line: "rgba(246,241,228,.42)", grid: "rgba(255,255,255,.06)", ring: "#c9b27a", title: "#f1e6c8", sub: "#aab4c8", ground: "#070d1c", fig: "#070d1c", glow: "rgba(201,178,122,.30)", label: "rgba(201,178,122,.75)", credit: "rgba(255,255,255,.38)" },
      cream: { paper: "#f4ecdf", sky: ["#0f1d3d", "#17284d", "#3b4a6e"], skyR: "#17284d", star: "#fffaf0", line: "rgba(255,250,240,.45)", grid: "rgba(255,255,255,.07)", ring: "#17284d", title: "#17284d", sub: "#7a6648", ground: "#efe4d3", fig: "#17284d", glow: "rgba(244,236,223,.55)", label: "rgba(244,236,223,.7)", credit: "rgba(23,40,77,.45)" },
      dusk: { paper: "#fbf4f2", sky: ["#1c1230", "#3e1d3c", "#a45a6e"], skyR: "#2a1636", star: "#fff5f0", line: "rgba(255,236,232,.42)", grid: "rgba(255,255,255,.06)", ring: "#c97487", title: round ? "#5a2232" : "#fbe9e4", sub: round ? "#7c5d64" : "#f1c9cf", ground: "#2a1320", fig: "#2a1320", glow: "rgba(230,169,181,.45)", label: "rgba(255,225,230,.7)", credit: round ? "rgba(90,34,50,.45)" : "rgba(255,255,255,.4)" },
      mono: { paper: round ? "#fbfaf7" : "#0a0a0a", sky: ["#050505", "#0d0d0d", "#1a1a1a"], skyR: "#111111", star: "#ffffff", line: "rgba(255,255,255,.4)", grid: "rgba(255,255,255,.06)", ring: round ? "#111111" : "#ffffff", title: round ? "#111111" : "#f4f4f4", sub: round ? "#555555" : "#b5b5b5", ground: "#000000", fig: "#000000", glow: "rgba(255,255,255,.18)", label: "rgba(255,255,255,.6)", credit: round ? "rgba(0,0,0,.4)" : "rgba(255,255,255,.38)" },
    };
    return P[theme] || P.navy;
  }
  const hasCJK = (s) => /[　-鿿＀-￯]/.test(s);
  const SERIF = JA ? '"Noto Serif JP", "Noto Serif TC"' : '"Noto Serif TC"', SANS = JA ? '"Noto Sans JP", "Noto Sans TC"' : '"Noto Sans TC"';
  const titleFont = (txt, px) => hasCJK(txt) ? `700 ${px}px ${SERIF}, serif` : `italic 500 ${px}px "Bodoni Moda", ${SERIF}, serif`;
  const subFont = (px) => `500 ${px}px ${SANS}, system-ui, sans-serif`;

  function fitText(ctx, txt, font, maxW, px) {   // 字太長就縮小
    let size = px;
    for (let i = 0; i < 12; i++) { ctx.font = font(txt, size); if (ctx.measureText(txt).width <= maxW) break; size *= 0.92; }
    return size;
  }

  /* 人物剪影：PNG（白色＋透明），畫的時候換成風格的顏色；寬高比照圖片 */
  const FIG = {};
  const figReady = Promise.all(["mf"].map((k) => new Promise((res) => {
    const im = new Image(); im.onload = () => { FIG[k] = im; res(); }; im.onerror = () => res(); im.src = `/assets/star-map/fig-${k}.png?v=1`;
  })));
  const tinted = {};
  function figCanvas(kind, col) {
    const im = FIG[kind]; if (!im) return null;
    const key = kind + col; if (tinted[key]) return tinted[key];
    const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const x = c.getContext("2d"); x.drawImage(im, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
    return (tinted[key] = c);
  }
  function drawCouple(ctx, cx, footY, h, kind, col) {
    if (kind === "none") return;
    const c = figCanvas(kind, col); if (!c) return;
    const w = h * c.width / c.height;
    ctx.drawImage(c, cx - w / 2, footY - h, w, h);
  }

  /* 主畫圖：所有尺寸共用（預覽用小圖、存檔用原尺寸） */
  function paint(cv, W, H, sky) {
    const ctx = cv.getContext("2d");
    const round = S.fmt !== "phone";
    const C = pal(S.theme, round);
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    // 版面
    let cx, cy, R;
    if (round) {
      ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);
      if (S.fmt === "a4") { R = W * 0.38; cx = W / 2; cy = H * 0.37; }
      else { R = W * 0.335; cx = W / 2; cy = H * 0.41; }
    } else {
      cx = W / 2; cy = H * 0.44;
      R = Math.max(Math.hypot(W / 2, H - cy), Math.hypot(W / 2, cy)) * 1.02;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, C.sky[0]); g.addColorStop(0.55, C.sky[1]); g.addColorStop(1, C.sky[2]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    const u = (round ? R : Math.min(W, H) * 0.62) / 400;   // 星星大小單位
    const proj = (alt, az) => { const r = R * Math.tan((90 - alt) / 2 * RAD); return [cx - r * Math.sin(az * RAD), cy - r * Math.cos(az * RAD)]; };

    ctx.save();
    if (round) {
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
      const g = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
      g.addColorStop(0, C.sky[1]); g.addColorStop(1, C.skyR);
      ctx.fillStyle = g; ctx.fill(); ctx.clip();
    }
    // 地平線附近的光暈
    const hg = round ? ctx.createRadialGradient(cx, cy + R * 1.05, R * 0.2, cx, cy + R * 1.05, R * 0.9) : ctx.createLinearGradient(0, H * 0.55, 0, H * 0.85);
    hg.addColorStop(0, round ? C.glow : "rgba(0,0,0,0)"); hg.addColorStop(1, round ? "rgba(0,0,0,0)" : C.glow);
    ctx.fillStyle = hg; ctx.fillRect(0, 0, W, H);
    // 高度 30°、60° 的淡圈
    ctx.strokeStyle = C.grid; ctx.lineWidth = Math.max(1, u * 0.6);
    [30, 60].forEach((a) => { ctx.beginPath(); ctx.arc(cx, cy, R * Math.tan((90 - a) / 2 * RAD), 0, Math.PI * 2); ctx.stroke(); });

    if (sky && SKY) {
      // 星座連線
      if (S.lines) {
        ctx.strokeStyle = C.line; ctx.lineWidth = Math.max(1, u * 0.75); ctx.lineCap = "round"; ctx.lineJoin = "round";
        for (const id in SKY.lines) for (const seg of SKY.lines[id]) {
          let prev = null;
          for (let i = 0; i < seg.length; i += 2) {
            const [alt, az] = sky.h(seg[i], seg[i + 1]);
            const pt = alt > -1 ? proj(alt, az) : null;
            if (pt && prev) { ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(pt[0], pt[1]); ctx.stroke(); }
            prev = pt;
          }
        }
      }
      // 星星
      const st = SKY.stars;
      for (let i = 0; i < st.length; i += 3) {
        const [alt, az] = sky.h(st[i], st[i + 1]);
        if (alt < 0) continue;
        const m = st[i + 2], [x, y] = proj(alt, az);
        const r = u * Math.max(0.42, 0.5 + (5.8 - m) * 0.52) * (m < 1 ? 1.15 : 1);
        if (m < 1.6) {
          const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
          g.addColorStop(0, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = m > 4.5 ? 0.6 : m > 3.5 ? 0.8 : 1;
        ctx.fillStyle = C.star; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // 星座名稱（只標比較大的星座）
      if (S.labels) {
        ctx.fillStyle = C.label; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.font = `500 ${Math.round(u * 8.5)}px ${SANS}, system-ui, sans-serif`;
        for (const id in SKY.names) {
          const [zh, en, ra, dec, rank] = SKY.names[id];
          if (rank > 2) continue;
          const [alt, az] = sky.h(ra, dec);
          if (alt < 8) continue;
          const [x, y] = proj(alt, az);
          ctx.fillText(LANG === "zh" ? zh : JA ? JA_CON[id] || en : en, x, y);
        }
      }
      // 行星與月亮
      if (S.planets) {
        const PC = { mercury: "#d9d2c5", venus: "#fff6dc", mars: "#f0a07a", jupiter: "#f5e6c4", saturn: "#e9d9a6" };
        const PN = { mercury: L("水星", "Mercury", "水星"), venus: L("金星", "Venus", "金星"), mars: L("火星", "Mars", "火星"), jupiter: L("木星", "Jupiter", "木星"), saturn: L("土星", "Saturn", "土星") };
        const PS = { mercury: 1.1, venus: 2.0, mars: 1.4, jupiter: 1.8, saturn: 1.5 };
        sky.planets.forEach((p) => {
          if (p.alt < 0) return;
          const [x, y] = proj(p.alt, p.az), r = u * 1.6 * PS[p.n];
          const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.5);
          g.addColorStop(0, "rgba(255,240,210,.4)"); g.addColorStop(1, "rgba(255,240,210,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = PC[p.n]; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
          if (S.labels) { ctx.fillStyle = C.label; ctx.font = `500 ${Math.round(u * 7.5)}px ${SANS}, system-ui, sans-serif`; ctx.textAlign = "left"; ctx.fillText(PN[p.n], x + r * 2, y); }
        });
        const mo = sky.moon;
        if (mo.alt > -0.5) {
          const [x, y] = proj(mo.alt, mo.az), [tx, ty] = proj(mo.toward[0], mo.toward[1]), r = u * 9;
          const th = Math.atan2(ty - y, tx - x);
          const g = ctx.createRadialGradient(x, y, r, x, y, r * 3.2);
          g.addColorStop(0, `rgba(255,250,235,${0.08 + 0.25 * mo.k})`); g.addColorStop(1, "rgba(255,250,235,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
          ctx.save(); ctx.translate(x, y); ctx.rotate(th);
          ctx.fillStyle = "rgba(255,255,255,.10)"; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#fff7e3"; ctx.beginPath();
          ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
          const ex = r * Math.abs(1 - 2 * mo.k);
          ctx.ellipse(0, 0, Math.max(ex, 0.01), r, 0, Math.PI / 2, mo.k < 0.5 ? -Math.PI / 2 : Math.PI * 1.5, mo.k < 0.5);
          ctx.fill(); ctx.restore();
          if (S.labels) { ctx.fillStyle = C.label; ctx.font = `500 ${Math.round(u * 7.5)}px ${SANS}, system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(L("月亮", "Moon", "月"), x + r * 1.6, y); }
        }
      }
    }
    // 地面與人物
    const figH = round ? R * 0.42 : H * 0.135;   // 腳埋進山丘一點，寬的剪影（女女）兩側才不會懸空
    const hillTop = round ? cy + R * 0.80 : H * 0.80;
    ctx.fillStyle = round ? C.ground === "#efe4d3" ? "#0b1530" : C.ground : C.ground;
    if (S.fig !== "none" || !round) {
      ctx.beginPath();
      const left = round ? cx - R : 0, right = round ? cx + R : W, base = round ? cy + R : H;
      ctx.moveTo(left, base); ctx.lineTo(left, hillTop + (round ? R * 0.12 : H * 0.035));
      ctx.bezierCurveTo(left + (right - left) * 0.3, hillTop - (round ? R * 0.02 : H * 0.012), left + (right - left) * 0.7, hillTop - (round ? R * 0.02 : H * 0.012), right, hillTop + (round ? R * 0.12 : H * 0.035));
      ctx.lineTo(right, base); ctx.closePath(); ctx.fill();
    }
    ctx.restore();   // 解除圓形裁切
    drawCouple(ctx, cx, hillTop + (round ? R * 0.07 : H * 0.022), figH, S.fig, round ? (C.ground === "#efe4d3" ? "#0b1530" : C.ground) : C.fig);
    if (round) { ctx.strokeStyle = C.ring; ctx.lineWidth = Math.max(2, R * 0.006); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke(); }
    // 方位（只有圓形版）
    if (round) {
      ctx.fillStyle = C.ring; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = `600 ${Math.round(R * 0.04)}px "Bodoni Moda", serif`;
      [["N", 0, -1], ["E", -1, 0], ["W", 1, 0]].forEach(([t, dx, dy]) => ctx.fillText(t, cx + dx * R * 1.055, cy + dy * R * 1.055));
    }
    // 文字
    const title = titleNow(), sub = subNow();
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    let ty, sy, ky, ts, ss;
    if (round) {
      const a4 = S.fmt === "a4";
      ts = W * (a4 ? 0.058 : 0.056); ss = W * (a4 ? 0.019 : 0.024);
      ty = a4 ? H * 0.76 : H * 0.865; sy = ty + ss * 2.4; ky = sy + ss * 1.9;
    } else {
      ts = W * 0.068; ss = W * 0.03;
      ty = H * 0.885; sy = ty + ss * 1.9; ky = sy + ss * 1.55;
    }
    ctx.fillStyle = round ? C.title : (S.theme === "cream" ? "#17284d" : C.title);
    const tsz = fitText(ctx, title, titleFont, W * 0.86, ts);
    ctx.font = titleFont(title, tsz); ctx.fillText(title, W / 2, ty);
    ctx.fillStyle = round ? C.sub : (S.theme === "cream" ? "#7a6648" : C.sub);
    ctx.letterSpacing = Math.round(ss * 0.08) + "px";
    const ssz = fitText(ctx, sub, (t, p) => subFont(p), W * 0.88, ss);
    ctx.font = subFont(ssz); ctx.fillText(sub, W / 2, sy);
    if (S.coords) { ctx.font = subFont(ssz * 0.85); ctx.fillText(coordTxt(), W / 2, ky); }
    ctx.letterSpacing = "0px";
    // 出處網址（core v1.7）
    ctx.fillStyle = round ? C.credit : (S.theme === "cream" ? "rgba(23,40,77,.45)" : C.credit);
    ctx.font = subFont(Math.max(9, W * (round ? 0.011 : 0.018)));
    ctx.fillText(CREDIT, W / 2, round ? H - W * 0.03 : H * 0.968);
    ctx.restore();
  }

  /* ═════════════ 介面 ═════════════ */
  const cv = $("#sm-cv"), pv = $("#sm-pv");
  let skyCache = null, skyKey = "";
  function currentSky() {
    const k = [S.date, S.time, S.place.lat, S.place.lng, S.place.tz, S.place.off].join("|");
    if (k !== skyKey) { skyKey = k; const utc = toUtc(S.date, S.time, S.place); skyCache = isFinite(utc) ? skyAt(utc, S.place.lat, S.place.lng) : null; }
    return skyCache;
  }
  async function fontsFor(txt) {
    try { await Promise.all([document.fonts.load(titleFont(txt, 40), txt), document.fonts.load(subFont(20), subNow() + CREDIT + coordTxt()), document.fonts.load(`600 20px "Bodoni Moda"`, "NEW")]); } catch (e) { /* 沒字型就用系統字 */ }
  }
  let rT = 0;
  function render() {
    cancelAnimationFrame(rT);
    rT = requestAnimationFrame(async () => {
      const [W, H] = sizeOf(S), dpr = Math.min(window.devicePixelRatio || 1, 2);
      pv.style.setProperty("--ar", `${W}/${H}`);
      pv.classList.toggle("phone", S.fmt === "phone");
      const cw = Math.round((pv.clientWidth || 300) * dpr);
      cv.width = cw; cv.height = Math.round(cw * H / W);
      // 預覽用縮小版：把整個畫面當成 W×H 畫，再縮放
      const ctx = cv.getContext("2d"); ctx.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
      paint(cv, W, H, currentSky());
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      $("#sm-dim").textContent = L(`輸出尺寸 ${W} × ${H} px`, `Output size ${W} × ${H} px`, `出力サイズ ${W} × ${H} px`) + (S.fmt === "a4" ? L("（300 dpi 可印 A4）", " (A4 at 300 dpi)", "（300 dpi で A4 印刷）") : "");
      $("#sm-clk").hidden = !(S.fmt === "phone" && S.clock);
      $("#sm-clock-row").hidden = S.fmt !== "phone";
      skyNote();
    });
  }
  function skyNote() {
    const sky = skyCache, el = $("#sm-note");
    if (!sky || !el) return;
    const vis = sky.planets.filter((p) => p.alt > 0).map((p) => ({ mercury: L("水星", "Mercury", "水星"), venus: L("金星", "Venus", "金星"), mars: L("火星", "Mars", "火星"), jupiter: L("木星", "Jupiter", "木星"), saturn: L("土星", "Saturn", "土星") }[p.n]));
    const pct = Math.round(sky.moon.k * 100);
    const moon = sky.moon.alt > 0 ? L(`月亮在天上（亮了 ${pct}%）`, `the Moon is up (${pct}% lit)`, `月が出ています（輝面 ${pct}%）`) : L("月亮還在地平線下", "the Moon is below the horizon", "月はまだ地平線の下");
    const day = sky.sunAlt > -6 ? L("⚠️ 那個時間天還亮著，真實的天空看不到星星；圖上照樣畫出星星的位置。", "⚠️ The sun is still up (or just set) at that time, so you couldn't actually see stars. The map still shows where they were.", "⚠️ その時刻はまだ空が明るく、実際には星は見えません。図には星の位置をそのまま描いています。") : "";
    el.innerHTML = esc(L(`那一刻：${moon}`, `That moment: ${moon}`, `その時刻：${moon}`) + (vis.length ? L(`，看得到${vis.join("、")}`, `; visible planets: ${vis.join(", ")}`, `。見える惑星：${vis.join("、")}`) : "") + L("。", ".", "。")) + (day ? `<br>${esc(day)}` : "");
  }
  function changed(what) { touch(); persist(); render(); if (what) syncUI(); }

  // 建選項按鈕
  function chips(box, list, key, after) {
    box.innerHTML = list.map(([id, name, c1, c2]) => `<button type="button" class="sm-chip${c1 ? " sw" : ""}" data-v="${id}" aria-pressed="false">${c1 ? `<i style="background:linear-gradient(135deg,${c1} 50%,${c2} 50%)"></i>` : ""}${esc(name)}</button>`).join("");
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-v]"); if (!b) return;
      S[key] = b.dataset.v; if (after) after(b.dataset.v); changed(true);
    });
  }
  // 生日是一個人的紀念，選了就先拿掉雙人剪影（想放可以再打開）
  chips($("#sm-occ"), OCC.map((o) => [o[0], o[1]]), "occ", (v) => { S.title = ""; if (v === "birthday") S.fig = "none"; });
  chips($("#sm-fmt"), FMTS, "fmt", (v) => track("star_format", { option: v }));
  chips($("#sm-theme"), THEMES, "theme");
  chips($("#sm-fig"), FIGS, "fig");
  const devSel = $("#sm-dev");
  devSel.innerHTML = (AUTO ? `<option value="auto">${esc(L(`這支手機（${AUTO[0]} × ${AUTO[1]}）`, `This phone (${AUTO[0]} × ${AUTO[1]})`, `この端末（${AUTO[0]} × ${AUTO[1]}）`))}</option>` : "") + DEVS.map((d) => `<option value="${d[0]}">${esc(d[1])}（${d[2]} × ${d[3]}）</option>`).join("");
  if (S.dev === "auto" && !AUTO) S.dev = "ip16";
  on(devSel, "change", () => { S.dev = devSel.value; changed(); });

  function syncUI() {
    $$("#sm-app [data-v]").forEach((b) => {
      const box = b.parentElement.id, key = { "sm-occ": "occ", "sm-fmt": "fmt", "sm-theme": "theme", "sm-fig": "fig" }[box];
      if (key) b.setAttribute("aria-pressed", String(S[key] === b.dataset.v));
    });
    devSel.value = S.dev; $("#sm-dev-row").hidden = S.fmt !== "phone";
    $("#sm-date").value = S.date; $("#sm-time").value = S.time;
    $("#sm-place").value = S.place.n || "";
    $("#sm-place-sel").textContent = L("星空的位置：", "Sky calculated for: ", "星空の計算地点：") + `${S.place.n || L("自訂地點", "Custom location", "指定した場所")}${S.place.area ? L("，", ", ", "、") + S.place.area : ""}・${coordTxt()}`;
    $("#sm-pname").value = S.pname || ""; $("#sm-pname").placeholder = S.place.n || "";
    $("#sm-lat").value = S.place.lat; $("#sm-lng").value = S.place.lng;
    $("#sm-title").placeholder = occ()[2]; $("#sm-title").value = S.title;
    $("#sm-sub").placeholder = subNow(); $("#sm-sub").value = S.sub;
    ["lines", "labels", "planets", "coords", "clock"].forEach((k) => { const el = $("#sm-" + k); if (el) el.checked = !!S[k]; });
  }

  on("#sm-date", "change", (e) => { if (e.target.value) { S.date = e.target.value; changed(true); } });
  on("#sm-time", "change", (e) => { if (e.target.value) { S.time = e.target.value; changed(true); } });
  let tT = 0;
  on("#sm-title", "input", (e) => { S.title = e.target.value.slice(0, 40); clearTimeout(tT); tT = setTimeout(async () => { await fontsFor(titleNow()); changed(); }, 250); });
  on("#sm-sub", "input", (e) => { S.sub = e.target.value.slice(0, 60); clearTimeout(tT); tT = setTimeout(async () => { await fontsFor(titleNow()); changed(); }, 250); });
  ["lines", "labels", "planets", "coords", "clock"].forEach((k) => on("#sm-" + k, "change", (e) => { S[k] = e.target.checked ? 1 : 0; changed(); }));

  /* 地點搜尋：中文版先找中文地名，再找世界城市（英文名） */
  const placeIn = $("#sm-place"), list = $("#sm-place-list");
  let pT = 0, hits = [];
  const fold = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/臺/g, "台");
  async function search(q) {
    const f = fold(q.trim()); if (!f) { list.hidden = true; return; }
    const zh = (EN ? [] : JA ? JA_PLACES : ZH_PLACES).filter((p) => fold(p.n).includes(f) || fold(p.area).includes(f));
    const cs = await loadCities();
    const world = cs.filter((c) => fold(c[0]).startsWith(f) || (f.length > 2 && fold(c[0]).includes(f)) || (f.length > 3 && fold(c[2]).startsWith(f)))
      .slice(0, 12).map((c) => ({ n: c[0], area: [c[1], c[2]].filter(Boolean).join(", "), lat: c[3], lng: c[4], tz: c[5] }));
    hits = zh.concat(world).slice(0, 12);
    list.innerHTML = hits.length ? hits.map((p, i) => `<li><button type="button" data-i="${i}"><b>${esc(p.n)}</b><small>${esc(p.area || "")}</small></button></li>`).join("")
      : `<li class="none">${esc(L("找不到這個地方。先選附近的城市（星空幾乎一樣），再到下面「圖上寫的地名」自己寫；或在「直接填經緯度」輸入。", "No match. Pick a nearby city (the sky is almost identical), then type your own place name below, or enter coordinates.", "見つかりません。近くの都市を選んでから（星空はほぼ同じです）、下の「図に入れる地名」に自由に書いてください。緯度経度の入力もできます。"))}</li>`;
    list.hidden = false;
  }
  // 搜尋框按 Enter：有結果就選第一個；沒有就把打的字當成圖上的地名（星空先用目前的位置）
  on(placeIn, "keydown", async (e) => {
    if (e.key !== "Enter") return; e.preventDefault(); clearTimeout(pT); await search(placeIn.value);
    if (hits.length) { const p = hits[0]; S.place = { n: p.n, area: p.area, lat: p.lat, lng: p.lng, tz: p.tz }; list.hidden = true; changed(true); return; }
    const t = placeIn.value.trim().slice(0, 30); if (!t) return;
    S.pname = t; list.hidden = true; changed(true);
    toast(L(`圖上會寫「${t}」；星空先用 ${S.place.n} 的位置，可以再選附近的城市`, `"${t}" will be printed; the sky uses ${S.place.n} until you pick a nearby city`, `図には「${t}」と入ります。星空は ${S.place.n} の位置で計算中です`));
  });
  let nT = 0;
  on("#sm-pname", "input", (e) => { S.pname = e.target.value.slice(0, 30); clearTimeout(nT); nT = setTimeout(async () => { await fontsFor(titleNow()); changed(); }, 250); });
  on(placeIn, "input", () => { clearTimeout(pT); pT = setTimeout(() => search(placeIn.value), 160); });
  on(placeIn, "focus", () => { loadCities(); if (placeIn.value && placeIn.value !== S.place.n) search(placeIn.value); });
  on(list, "click", (e) => {
    const b = e.target.closest("button[data-i]"); if (!b) return;
    const p = hits[+b.dataset.i]; S.place = { n: p.n, area: p.area, lat: p.lat, lng: p.lng, tz: p.tz };
    list.hidden = true; changed(true);
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".sm-place")) list.hidden = true; });
  on("#sm-geo", "click", () => {
    if (!navigator.geolocation) { toast(L("這個瀏覽器不能抓位置，請用搜尋", "Location isn't available here. Please search instead.", "このブラウザでは現在地を取得できません。検索してください。")); return; }
    navigator.geolocation.getCurrentPosition((pos) => {
      let tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* 沒有就用 +8 */ }
      S.place = { n: L("我現在的位置", "My location", "現在地"), area: "", lat: +pos.coords.latitude.toFixed(2), lng: +pos.coords.longitude.toFixed(2), tz };
      changed(true);
    }, () => toast(L("沒有拿到位置，請用搜尋", "Couldn't get your location. Please search instead.", "現在地を取得できませんでした。検索してください。")), { timeout: 10000, maximumAge: 600000 });
  });
  on("#sm-coord-apply", "click", () => {
    const la = parseFloat($("#sm-lat").value), lo = parseFloat($("#sm-lng").value), off = parseFloat($("#sm-off").value);
    if (!(la >= -90 && la <= 90 && lo >= -180 && lo <= 180)) { toast(L("緯度要在 -90～90、經度在 -180～180", "Latitude must be -90 to 90 and longitude -180 to 180", "緯度は -90〜90、経度は -180〜180 で入力してください")); return; }
    S.place = { n: L("自訂地點", "Custom location", "指定した場所"), area: "", lat: la, lng: lo, tz: "", off: Math.round((isFinite(off) ? off : 8) * 60) };
    changed(true);
  });
  const offSel = $("#sm-off");
  offSel.innerHTML = Array.from({ length: 53 }, (_, i) => -12 + i * 0.5).map((h) => `<option value="${h}"${h === (JA ? 9 : 8) ? " selected" : ""}>UTC${h >= 0 ? "+" : "−"}${Math.floor(Math.abs(h))}${Math.abs(h) % 1 ? ":30" : ""}</option>`).join("");

  /* ── 存圖：手機叫出分享選單（存到照片），不支援就顯示圖片讓人長按；電腦直接下載 ── */
  let busy = false;
  function fileName() { const [W, H] = sizeOf(S); return `knittinghiyori-star-map-${S.date}-${W}x${H}.png`; }
  async function makeBlob() {
    await skyReady; await figReady; await fontsFor(titleNow());
    const [W, H] = sizeOf(S), c = document.createElement("canvas");
    c.width = W; c.height = H; paint(c, W, H, currentSky());
    return new Promise((res) => c.toBlob((b) => res(b), "image/png"));
  }
  function exported(how) {
    if (!resulted) { resulted = true; track("tool_result", { option: S.occ, source: S.theme }); }
    track("export", { method: "image", option: S.occ, source: S.theme, result: how, content_type: S.fmt });
    $("#sm-after").hidden = false;
  }
  async function saveImg() {
    if (busy) return; busy = true; touch();
    const btns = $$(".sm-save"); btns.forEach((b) => { b.disabled = true; });
    try {
      const blob = await makeBlob(); if (!blob) throw new Error("blob");
      const name = fileName(); let file = null;
      try { file = new File([blob], name, { type: "image/png" }); } catch (e) { /* 舊瀏覽器 */ }
      if (TOUCH && file && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: L("星空紀念圖", "Night sky map", "星空マップ"), text: L("用編織日和的星空紀念圖做的 ", "Made with Knitting Hiyori's night sky map ", "Knitting Hiyori の星空マップで作りました ") + SELF }); exported("share"); toast(L("做好了！", "Done!", "できました！")); return; }
        catch (e) { if (e && e.name === "AbortError") { track("share_cancel", { method: "native", content_type: "result" }); return; } }
      }
      const url = URL.createObjectURL(blob);
      if (TOUCH) { $("#sm-img").src = url; openDlg($("#sm-idlg")); exported("long_press"); return; }
      const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      exported("download"); toast(L("已下載 ", "Downloaded ", "ダウンロードしました ") + name);
    } catch (e) { if (window.console) console.warn("[star-map] 存圖失敗", e); toast(L("存圖失敗，請再試一次", "Couldn't save. Please try again.", "保存できませんでした。もう一度お試しください。")); }
    finally { busy = false; btns.forEach((b) => { b.disabled = false; }); }
  }
  $$(".sm-save").forEach((b) => on(b, "click", saveImg));
  function openDlg(d) { if (d.showModal) { try { d.showModal(); return; } catch (e) { /* 退回 open 屬性 */ } } d.setAttribute("open", ""); }
  function closeDlg(d) { if (d.close) d.close(); else d.removeAttribute("open"); }
  on("#sm-iclose", "click", () => closeDlg($("#sm-idlg")));
  on("#sm-idlg", "click", (e) => { if (e.target.id === "sm-idlg") closeDlg(e.target); });

  /* ── 分享設定、詢問似顏繪版 ── */
  async function copy(s) {
    try { await navigator.clipboard.writeText(s); return true; } catch (e) {
      const ta = document.createElement("textarea"); ta.value = s; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (x) { /* 複製失敗 */ } ta.remove(); return ok;
    }
  }
  on("#sm-shareset", "click", async () => {
    const url = shareLink(), txt = L("我用這組設定做了星空紀念圖：", "Here's my night sky map: ", "この設定で星空マップを作りました：");
    if (navigator.share && TOUCH) { try { await navigator.share({ title: L("星空紀念圖", "Night sky map", "星空マップ"), text: txt, url }); track("share", { method: "native", content_type: "result" }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    const ok = await copy(txt + url); toast(ok ? L("已複製連結", "Link copied", "リンクをコピーしました") : L("複製失敗", "Couldn't copy", "コピーできませんでした")); track("share", { method: "copy_text", content_type: "result" });
  });
  function quoteHref() {
    const subj = L("詢問：星空圖＋似顏繪", "Inquiry: Night sky map + illustrated portrait", "お問い合わせ：星空マップ＋似顔絵");
    const body = L(
      `你好，我想詢問「星空圖＋似顏繪」（NT$2,200）。\n\n我在網站上做的星空圖設定：\n${shareLink()}\n\n紀念的是：${occ()[1]}\n想要的尺寸：${FMTS.find((f) => f[0] === S.fmt)[1]}\n\n我們的照片我會另外附上（正面、看得清楚臉的照片各 1～2 張）。\n希望什麼時候拿到：\n其他想說的：\n`,
      `Hi! I'd like to ask about the "night sky map + illustrated portrait" (US$69).\n\nMy star map settings:\n${shareLink()}\n\nOccasion: ${occ()[1]}\nSize: ${FMTS.find((f) => f[0] === S.fmt)[1]}\n\nI'll attach 1–2 clear front-facing photos of each of us.\nWhen I'd like it by:\nAnything else:\n`,
      `星空マップ＋似顔絵（US$69）について問い合わせです。\n\nサイトで作った星空マップの設定：\n${shareLink()}\n\n記念するもの：${occ()[1]}\nサイズ：${FMTS.find((f) => f[0] === S.fmt)[1]}\n\nふたりの写真（顔がはっきり写った正面の写真を各 1〜2 枚）を添付します。\n希望の納期：\nそのほか：\n`);
    return `mailto:${MAIL}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
  }
  $$("[data-sm-quote]").forEach((a) => on(a, "click", () => { a.href = quoteHref(); }));

  /* ── 小提示 ── */
  let toT = 0;
  function toast(msg) { const t = $("#sm-toast"); if (!t) return; t.textContent = msg; t.hidden = false; clearTimeout(toT); toT = setTimeout(() => { t.hidden = true; }, 2600); }

  /* 手機：往下捲到選項時，底部出現「存圖」列 */
  const bar = $("#sm-bar");
  if (bar && "IntersectionObserver" in window) new IntersectionObserver((es) => { bar.classList.toggle("on", !es[0].isIntersecting); }, { threshold: 0.15 }).observe(pv);
  on("#sm-bar-pv", "click", () => pv.scrollIntoView({ behavior: "smooth", block: "center" }));
  window.addEventListener("resize", () => render());

  syncUI();
  render();
  Promise.all([skyReady, figReady, fontsFor(titleNow())]).then(render);
  if (fromLink) { touch(); }
})();
