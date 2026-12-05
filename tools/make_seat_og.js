#!/usr/bin/env node
/* 座位小工具三語的分享預覽圖（og:image，1200×630）。2026-12-02 Alison
   用網頁排版再截圖，字型和網站一樣（Google Fonts）。輸出 assets/seating/og-zh.jpg、og-en.jpg、og-ja.jpg，和部落格插圖 assets/blog/wedding-seating-art.png、情境卡小圖 wedding-seating-icon.png。
   用法：node tools/make_seat_og.js（需要 Playwright 和網路） */
const { chromium } = require("playwright");
const path = require("path");
const OUT = path.join(__dirname, "..", "assets", "seating");

const T = {
  zh: { font: "Noto+Serif+TC:wght@700&family=Noto+Sans+TC:wght@500", serif: "Noto Serif TC", sans: "Noto Sans TC",
        kicker: "Free wedding tool", title: "婚禮座位表產生器", sub: "Excel 名單上傳，自動排桌<br>同性、異性伴侶都適用・免費", a: "宇晴方", b: "品妤方", main: "主桌" },
  en: { font: "Bodoni+Moda:wght@500&family=Inter:wght@500", serif: "Bodoni Moda", sans: "Inter",
        kicker: "Free wedding tool", title: "Wedding Seating<br>Chart Maker", sub: "Upload your Excel list, auto-seat in seconds.<br>Made for every couple. Free.", a: "Taylor’s side", b: "Jordan’s side", main: "Head table" },
  ja: { font: "Noto+Serif+JP:wght@700&family=Noto+Sans+JP:wght@500", serif: "Noto Serif JP", sans: "Noto Sans JP",
        kicker: "Free wedding tool", title: "結婚式の<br>席次表作成ツール", sub: "Excel 名簿から自動配席・無料<br>同性カップルにも対応", a: "陽向側", b: "蒼側", main: "メイン" },
};

/* 右邊的小座位圖：圓桌＋綠／杏兩色座位 */
function tables(t) {
  const A = "#9a85b8", B = "#e0a86c", N = "#d9c3c8";
  const ring = (cx, cy, r, seats, label, main) => {
    let s = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${main ? "#f5dfe0" : "#fff"}" stroke="#5a2232" stroke-width="2.5"/>`;
    seats.forEach((c, i) => {
      const a = (i / seats.length) * Math.PI * 2 - Math.PI / 2;
      s += `<circle cx="${cx + Math.cos(a) * (r + 17)}" cy="${cy + Math.sin(a) * (r + 17)}" r="10" fill="${c}"/>`;
    });
    return s + `<text x="${cx}" y="${cy + 7}" text-anchor="middle" font-size="${main ? (t.main.length > 6 ? 15 : 19) : 22}" fill="#5a2232" font-family="${t.serif}">${label}</text>`;
  };
  const S = (a, b, n) => [...Array(a).fill(A), ...Array(b).fill(B), ...Array(n).fill(N)];
  return `<svg width="470" height="520" viewBox="0 0 470 520">
    ${ring(235, 95, 52, S(6, 6, 0), t.main, true)}
    ${ring(110, 265, 46, S(8, 0, 2), "1")}${ring(360, 265, 46, S(0, 9, 1), "2")}
    ${ring(110, 430, 46, S(5, 4, 1), "3")}${ring(360, 430, 46, S(2, 7, 1), "4")}
  </svg>`;
}

function html(t) {
  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=${t.font}&family=Bodoni+Moda:ital,wght@1,500&display=block" rel="stylesheet">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#fbf4f2;font-family:"${t.sans}",sans-serif;color:#3a2128;display:flex;align-items:center;padding:0 60px 0 80px;position:relative;overflow:hidden}
body::before{content:"";position:absolute;right:-120px;top:-120px;width:560px;height:560px;border-radius:50%;background:#f5dfe0}
.l{flex:1;position:relative}
.k{font-family:"Bodoni Moda",serif;font-style:italic;color:#c97487;font-size:26px;display:flex;align-items:center;gap:14px}
.k::before{content:"";width:46px;height:1.5px;background:currentColor}
h1{font-family:"${t.serif}",serif;color:#5a2232;font-size:66px;line-height:1.18;margin:22px 0 24px;font-weight:700}
p{font-size:27px;line-height:1.6;color:#7c5d64}
.lg{display:flex;gap:26px;margin-top:30px;font-size:22px;color:#7c5d64}
.lg span::before{content:"";display:inline-block;width:16px;height:16px;border-radius:50%;margin-right:9px;vertical-align:-1px;background:#9a85b8}
.lg span+span::before{background:#e0a86c}
.r{position:relative}
.url{position:absolute;left:80px;bottom:34px;font-size:18px;color:#c97487;letter-spacing:.03em}
</style></head><body>
<div class="l"><div class="k">${t.kicker}</div><h1>${t.title}</h1><p>${t.sub}</p>
<div class="lg"><span>${t.a}</span><span>${t.b}</span></div></div>
<div class="r">${tables(t)}</div>
<div class="url">wedding.knittinghiyori.com</div>
</body></html>`;
}

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  for (const [lang, t] of Object.entries(T)) {
    await p.setContent(html(t), { waitUntil: "networkidle" });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(OUT, `og-${lang}.jpg`), type: "jpeg", quality: 88 });
    console.log("og-" + lang + ".jpg");
  }
  /* 部落格「婚宴座位怎麼排」封面右邊的插圖（透明底，make_blog_img.py 的 art 用） */
  const t = T.zh;
  await p.setViewportSize({ width: 470, height: 520 });
  await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=${t.font}&display=block" rel="stylesheet"><style>*{margin:0}body{background:transparent}</style></head><body>${tables(t)}</body></html>`, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(__dirname, "..", "assets", "blog", "wedding-seating-art.png"), omitBackground: true });
  console.log("blog/wedding-seating-art.png");
  /* 文章中間情境卡的小方圖（168×168，顯示 84×84）：只放主桌 */
  await p.setViewportSize({ width: 168, height: 168 });
  await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=${t.font}&display=block" rel="stylesheet"><style>*{margin:0}body{background:#f5dfe0}svg{display:block}</style></head><body><svg width="168" height="168" viewBox="148 8 174 174">${tables(t).replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg></body></html>`, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(__dirname, "..", "assets", "blog", "wedding-seating-icon.png") });
  console.log("blog/wedding-seating-icon.png");
  await b.close();
})();
