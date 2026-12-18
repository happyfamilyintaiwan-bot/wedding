/* 紀念日和｜天數紀念影片（/days-video/）2026-12-12 Zoe
 * 照片只在瀏覽器處理：讀拍攝日期 → 算第幾天（或倒數 D-幾天）→ 先快後慢的節奏 → 畫在 Canvas → 存成 MP4。
 * 核心（DV.plan、DV.frameAt、DV.TPL）不碰 DOM，之後 App 可以直接重用。
 * 存影片：WebCodecs＋mp4-muxer（MIT，assets/days-video/mp4-muxer.js，用到才載入）；不支援時改用 MediaRecorder 即時錄。
 * GA4 只送模式、模板、尺寸，不送日期、文字、照片。 */
(() => {
  "use strict";
  const DAY = 86400000;
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
  const diff = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeOut = (k) => 1 - Math.pow(1 - k, 3);
  const WK = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const dotDate = (d, short) => d ? (short ? `${String(d.getFullYear()).slice(2)}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}` : `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`) : "";

  /* ───────── 核心：排照片、算天數、節奏 ───────── */
  const SLOW = [0.5, 0.6, 0.7, 0.85, 1.0];   // 最後 5 張放慢（秒）

  function plan(S) {
    const rev = S.photos.find((p) => p.reveal) || null;
    let list = S.photos.filter((p) => p !== rev);
    const items = [];
    let endVal, left, right, finalDate, title = S.title.trim();
    if (S.mode === "acc") {
      const st = parse(S.start), en = parse(S.end) || new Date();
      if (!st) return { err: "start" };
      list = list.filter((p) => parse(p.date) && diff(st, parse(p.date)) >= 0)
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));
      list.forEach((p) => items.push({ img: p.img, val: diff(st, parse(p.date)) + 1, date: parse(p.date) }));
      endVal = Math.max(diff(st, en) + 1, items.length ? items[items.length - 1].val : 1);
      left = dotDate(st, true); right = dotDate(en, true); finalDate = en;
      if (!title) title = "我們在一起";
    } else {
      const from = parse(S.cdFrom) || new Date(), ev = parse(S.evDate);
      if (!ev) return { err: "event" };
      const n = list.length, N0 = Math.max(diff(from, ev), 1), K = Math.min(5, n);
      list.forEach((p, i) => {
        let v;
        if (N0 <= K + 1) v = Math.max(1, Math.round(lerp(N0, 1, n > 1 ? i / (n - 1) : 1)));
        else if (i >= n - K) v = n - i;
        else v = Math.round(lerp(N0, K + 1, n - K > 1 ? i / (n - K - 1) : 0));
        items.push({ img: p.img, val: v, date: null });
      });
      endVal = 0;
      left = dotDate(from, true); right = dotDate(ev, true); finalDate = ev;
      if (!title) title = S.evName.trim() || "倒數";
    }
    if (!items.length) return { err: "photos" };

    // 節奏：前面快、最後 5 張慢；總長度大約等於使用者選的秒數
    const n = items.length, K = Math.min(SLOW.length, n), m = n - K;
    const holdD = rev ? 1.4 : 2.4, revD = rev ? 3.0 : 0;
    const slow = SLOW.slice(SLOW.length - K);
    const tFast = Math.max(0, S.len - holdD - revD - slow.reduce((a, b) => a + b, 0));
    const w = Array.from({ length: m }, (_, i) => 1 + 1.6 * Math.pow(m > 1 ? i / (m - 1) : 1, 2));
    const ws = w.reduce((a, b) => a + b, 0) || 1;
    const durs = w.map((x) => clamp((tFast * x) / ws, 0.12, 0.45)).concat(slow);
    const segs = [];
    let t = 0, prev = S.mode === "acc" ? Math.max(1, items[0].val - Math.round(items[0].val * 0.02)) : Math.max(items[0].val + 1, 1);
    items.forEach((it, i) => { segs.push({ k: "photo", i, t0: t, d: durs[i], from: prev, to: it.val }); prev = it.val; t += durs[i]; });
    segs.push({ k: "hold", t0: t, d: holdD, from: prev, to: endVal }); t += holdD;
    if (rev) { segs.push({ k: "reveal", t0: t, d: revD }); t += revD; }
    return { items, segs, total: t, rev: rev ? (rev.big || rev.img) : null, endVal, left, right, title, finalDate, mode: S.mode, unit: S.unit };
  }

  function frameAt(P, t) {
    t = clamp(t, 0, P.total - 1e-4);
    const s = P.segs.find((x) => t >= x.t0 && t < x.t0 + x.d) || P.segs[P.segs.length - 1];
    const k = clamp((t - s.t0) / s.d, 0, 1);
    const F = { P, seg: s.k, k, idx: 0, img: null, alpha: 1, val: P.endVal, date: null, fin: 0, rev: 0 };
    if (s.k === "photo") {
      const it = P.items[s.i];
      F.idx = s.i; F.img = it.img; F.date = it.date;
      F.val = Math.round(lerp(s.from, s.to, easeOut(clamp(k / 0.6, 0, 1))));
    } else if (s.k === "hold") {
      const last = P.items[P.items.length - 1];
      F.idx = P.items.length - 1; F.img = last.img; F.date = P.finalDate;
      F.alpha = 1 - clamp(k / 0.35, 0, 1);
      F.val = Math.round(lerp(s.from, s.to, easeOut(clamp((k - 0.1) / 0.55, 0, 1))));
      F.fin = clamp((k - 0.45) / 0.4, 0, 1);
    } else {
      F.alpha = 0; F.fin = 1; F.date = P.finalDate;
      F.rev = easeOut(clamp(k / 0.3, 0, 1));
    }
    return F;
  }

  /* ───────── 畫圖小工具 ───────── */
  function cover(ctx, img, x, y, w, h) {
    const iw = img.width, ih = img.height, r = Math.max(w / iw, h / ih);
    const sw = w / r, sh = h / r;
    ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
  }
  function run(ctx, parts, cx, y, color) {
    let wsum = 0;
    parts.forEach((p) => { ctx.font = p.f; p.w = ctx.measureText(p.t).width; wsum += p.w; });
    let x = cx - wsum / 2;
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = color;
    parts.forEach((p) => { ctx.font = p.f; ctx.fillText(p.t, x, y); x += p.w; });
  }
  function text(ctx, s, x, y, f, color, align) { ctx.font = f; ctx.fillStyle = color; ctx.textAlign = align || "center"; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y); }
  function fitFont(ctx, s, f, size, maxW) { let z = size; ctx.font = f(z); while (z > 12 && ctx.measureText(s).width > maxW) { z -= 2; ctx.font = f(z); } return f(z); }
  let grain = null;
  function grainPat(ctx) {
    if (!grain) {
      const c = document.createElement("canvas"); c.width = c.height = 180;
      const g = c.getContext("2d"), d = g.createImageData(180, 180);
      for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = Math.random() * 26; }
      g.putImageData(d, 0, 0); grain = c;
    }
    return ctx.createPattern(grain, "repeat");
  }
  const SERIF = '"Bodoni Moda", "Noto Serif TC", serif', TC = '"Noto Serif TC", serif', HAND = '"Caveat", "LXGW WenKai TC", cursive', KAI = '"LXGW WenKai TC", "Noto Serif TC", serif';

  function numParts(F, z, tpl) {
    const P = F.P, v = F.val;
    if (P.mode === "cd") {
      if (v <= 0) return tpl === "diary" ? [{ t: "D-day", f: `500 ${z * 1.05}px ${HAND}` }] : [{ t: "D-day", f: `italic 400 ${z * 0.86}px ${SERIF}` }];
      return tpl === "diary" ? [{ t: "D-", f: `500 ${z * 0.7}px ${HAND}` }, { t: String(v), f: `500 ${z}px ${HAND}` }]
        : [{ t: "D-", f: `italic 400 ${z * 0.55}px ${SERIF}` }, { t: String(v), f: `400 ${z}px ${SERIF}` }];
    }
    if (P.unit === "en") return tpl === "diary" ? [{ t: String(v), f: `500 ${z}px ${HAND}` }, { t: " days", f: `500 ${z * 0.55}px ${HAND}` }]
      : [{ t: String(v), f: `400 ${z}px ${SERIF}` }, { t: " days", f: `italic 400 ${z * 0.45}px ${SERIF}` }];
    return tpl === "diary" ? [{ t: "第 ", f: `400 ${z * 0.48}px ${KAI}` }, { t: String(v), f: `500 ${z}px ${HAND}` }, { t: " 天", f: `400 ${z * 0.48}px ${KAI}` }]
      : [{ t: "第 ", f: `500 ${z * 0.36}px ${TC}` }, { t: String(v), f: `400 ${z}px ${SERIF}` }, { t: " 天", f: `500 ${z * 0.36}px ${TC}` }];
  }

  /* ───────── 模板 ───────── */
  const TPL = {};
  // 夜幕：全黑底、小照片柔邊暗角、左右起訖日期、襯線數字
  TPL.night = function (ctx, W, H, F) {
    const BG = "#0d0c0c", u = Math.min(W, H) / 1080, port = H > W;
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    let bw, bh; if (port) { bw = W * 0.6; bh = bw * 1.25; } else { bh = H * 0.68; bw = bh * 0.8; }
    const bx = (W - bw) / 2, by = port ? H * 0.43 - bh / 2 : (H - bh) / 2;
    if (!F) { text(ctx, "選照片，或按「用範例照片試試」", W / 2, H / 2, `500 ${34 * u}px ${TC}`, "rgba(236,228,214,.7)"); return; }
    const P = F.P;
    if (F.img && F.alpha > 0) {
      ctx.save(); ctx.globalAlpha = F.alpha; cover(ctx, F.img, bx, by, bw, bh);
      const fe = bw * 0.1;
      [[bx, by, bx + fe, by, bx, by, fe, bh], [bx + bw, by, bx + bw - fe, by, bx + bw - fe, by, fe, bh], [bx, by, bx, by + fe, bx, by, bw, fe], [bx, by + bh, bx, by + bh - fe, bx, by + bh - fe, bw, fe]].forEach(([x0, y0, x1, y1, rx, ry, rw, rh]) => {
        const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, BG); g.addColorStop(1, "rgba(13,12,12,0)"); ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
      });
      const rg = ctx.createRadialGradient(W / 2, by + bh / 2, Math.min(bw, bh) * 0.3, W / 2, by + bh / 2, Math.max(bw, bh) * 0.7);
      rg.addColorStop(0, "rgba(13,12,12,.18)"); rg.addColorStop(1, "rgba(13,12,12,.6)"); ctx.fillStyle = rg; ctx.fillRect(bx, by, bw, bh);
      const band = ctx.createLinearGradient(0, by + bh * 0.3, 0, by + bh * 0.75); band.addColorStop(0, "rgba(13,12,12,0)"); band.addColorStop(0.5, "rgba(13,12,12,.28)"); band.addColorStop(1, "rgba(13,12,12,0)"); ctx.fillStyle = band; ctx.fillRect(bx, by, bw, bh);
      ctx.restore();
    }
    const dateF = `400 ${(port ? 36 : 38) * u}px ${SERIF}`, dc = "rgba(236,228,214,.8)", dy = by + 44 * u;
    if (F.rev < 1) {
      ctx.save(); ctx.globalAlpha = 1 - F.rev;
      text(ctx, P.left, bx - 22 * u, dy, dateF, dc, "right"); text(ctx, P.right, bx + bw + 22 * u, dy, dateF, dc, "left");
      ctx.shadowColor = "rgba(0,0,0,.7)"; ctx.shadowBlur = 30 * u;
      run(ctx, numParts(F, 150 * u, "night"), W / 2, by + bh / 2 + 52 * u, "#fbf6ee");
      ctx.shadowBlur = 8 * u; run(ctx, numParts(F, 150 * u, "night"), W / 2, by + bh / 2 + 52 * u, "#fbf6ee");
      ctx.shadowBlur = 0;
      if (F.fin > 0) {
        ctx.globalAlpha = (1 - F.rev) * F.fin;
        text(ctx, P.title, W / 2, by + bh / 2 + 150 * u, fitFont(ctx, P.title, (z) => `500 ${z}px ${TC}`, 46 * u, W * 0.8), "rgba(251,246,238,.9)");
        text(ctx, dotDate(P.finalDate), W / 2, by + bh / 2 + 210 * u, `italic 400 ${32 * u}px ${SERIF}`, dc);
      }
      ctx.restore();
    }
    if (F.rev > 0 && P.rev) {
      ctx.save(); ctx.globalAlpha = F.rev; cover(ctx, P.rev, 0, 0, W, H);
      const g = ctx.createLinearGradient(0, H * 0.5, 0, H); g.addColorStop(0, "rgba(13,12,12,0)"); g.addColorStop(1, "rgba(13,12,12,.82)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 18 * u;
      run(ctx, numParts({ P, val: P.endVal }, 96 * u, "night"), W / 2, H - (port ? 330 : 230) * u, "#fbf6ee");
      text(ctx, P.title, W / 2, H - (port ? 240 : 150) * u, fitFont(ctx, P.title, (z) => `500 ${z}px ${TC}`, 50 * u, W * 0.84), "#fbf6ee");
      text(ctx, dotDate(P.finalDate), W / 2, H - (port ? 180 : 92) * u, `italic 400 ${34 * u}px ${SERIF}`, "rgba(251,246,238,.85)");
      ctx.restore();
    }
  };

  // 手帳日和：紙紋背景、白框照片＋紙膠帶、手寫日期與天數
  TPL.diary = function (ctx, W, H, F) {
    const u = Math.min(W, H) / 1080, port = H > W, INK = "#5b4a42";
    ctx.fillStyle = "#ece5da"; ctx.fillRect(0, 0, W, H);
    const lg = ctx.createRadialGradient(W * 0.3, H * 0.2, 0, W * 0.3, H * 0.2, Math.max(W, H) * 0.8);
    lg.addColorStop(0, "rgba(255,252,246,.6)"); lg.addColorStop(1, "rgba(216,207,196,.35)"); ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = grainPat(ctx); ctx.fillRect(0, 0, W, H);
    if (!F) { text(ctx, "選照片，或按「用範例照片試試」", W / 2, H / 2, `400 ${38 * u}px ${KAI}`, INK); return; }
    const P = F.P;
    const card = (img, cw, cx, cy, rot, alpha) => {
      const ph = cw * 0.92 * 1.25, padS = cw * 0.04, ch = ph + padS * 2 + cw * 0.06;
      ctx.save(); ctx.globalAlpha = alpha; ctx.translate(cx, cy); ctx.rotate(rot);
      ctx.shadowColor = "rgba(70,50,40,.22)"; ctx.shadowBlur = 30 * u; ctx.shadowOffsetY = 12 * u;
      ctx.fillStyle = "#fffdf8"; ctx.fillRect(-cw / 2, -ch / 2, cw, ch); ctx.shadowColor = "transparent";
      cover(ctx, img, -cw / 2 + padS, -ch / 2 + padS, cw - padS * 2, ph);
      ctx.fillStyle = "rgba(255,240,220,.08)"; ctx.fillRect(-cw / 2 + padS, -ch / 2 + padS, cw - padS * 2, ph);
      [[-cw / 2 + cw * 0.06, -ch / 2, -0.6, "rgba(168,181,162,.78)"], [cw / 2 - cw * 0.06, -ch / 2, 0.6, "rgba(201,169,166,.78)"]].forEach(([tx, ty, r, c]) => {
        ctx.save(); ctx.translate(tx, ty); ctx.rotate(r); ctx.fillStyle = c; ctx.fillRect(-cw * 0.13, -cw * 0.035, cw * 0.26, cw * 0.07);
        ctx.fillStyle = "rgba(255,255,255,.18)"; for (let i = -3; i <= 3; i++) ctx.fillRect(i * cw * 0.035, -cw * 0.035, cw * 0.012, cw * 0.07); ctx.restore();
      });
      ctx.restore();
      return ch;
    };
    const rot = (F.idx % 2 ? 1 : -1) * 0.025;
    let cw, cx, cy, tx, ty;
    if (port) { cw = W * 0.7; cx = W / 2; cy = H * 0.38; } else { cw = H * 0.56; cx = W * 0.34; cy = H * 0.48; }
    if (F.img && F.alpha > 0 && F.rev < 1) card(F.img, cw, cx, cy, rot, F.alpha * (1 - F.rev));
    const ch = cw * 0.92 * 1.25 + cw * 0.14;
    if (port) { tx = W / 2; ty = cy + ch / 2 + 175 * u; } else { tx = W * 0.75; ty = H * 0.5; }
    const fade = 1 - clamp(F.rev * 2.5, 0, 1);
    if (fade > 0) {
      ctx.save(); ctx.globalAlpha = fade;
      const d = F.date;
      const dl = P.mode === "acc" ? (d ? `${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${WK[d.getDay()]}` : "") : `${P.right}`;
      const holdShift = F.seg === "photo" ? 0 : (1 - F.alpha);
      const numY = port ? lerp(ty, H * 0.47, holdShift) : ty, numZ = 150 * u * (1 + 0.45 * holdShift);
      if (dl) text(ctx, dl, tx, numY - numZ * 0.85, `500 ${(port ? 60 : 64) * u}px ${HAND}`, "rgba(91,74,66,.8)");
      run(ctx, numParts(F, numZ, "diary"), tx, numY, INK);
      if (F.fin > 0) {
        ctx.globalAlpha = fade * F.fin;
        text(ctx, P.title, tx, numY + 120 * u, fitFont(ctx, P.title, (z) => `400 ${z}px ${KAI}`, 64 * u, (port ? W : W * 0.44) * 0.86), INK);
        text(ctx, dotDate(P.finalDate) + " ♡", tx, numY + 200 * u, `500 ${54 * u}px ${HAND}`, "rgba(91,74,66,.8)");
      }
      ctx.restore();
    }
    if (F.rev > 0 && P.rev) {
      const rcw = port ? W * 0.74 : H * 0.6, rcx = port ? W / 2 : W * 0.34, rcy = port ? H * 0.37 : H * 0.48;
      card(P.rev, rcw, rcx, rcy, 0.012, F.rev);
      ctx.save(); ctx.globalAlpha = F.rev;
      const rch = rcw * 0.92 * 1.25 + rcw * 0.14;
      const rx = port ? W / 2 : W * 0.75, ry = port ? rcy + rch / 2 + 140 * u : H * 0.46;
      run(ctx, numParts({ P, val: P.endVal }, 120 * u, "diary"), rx, ry, INK);
      text(ctx, P.title, rx, ry + 100 * u, fitFont(ctx, P.title, (z) => `400 ${z}px ${KAI}`, 62 * u, (port ? W : W * 0.44) * 0.86), INK);
      text(ctx, dotDate(P.finalDate) + " ♡", rx, ry + 175 * u, `500 ${52 * u}px ${HAND}`, "rgba(91,74,66,.8)");
      ctx.restore();
    }
  };

  window.DV = { plan, frameAt, TPL };

  /* ───────── 範例照片：程式畫的生活靜物，沒有任何真人 ───────── */
  const PAL = [["#d8cfc4", "#a8b5a2"], ["#e9ddd0", "#c9a9a6"], ["#dfe3e6", "#a3b1bd"], ["#efe4d3", "#c8794a"], ["#e6e0d6", "#9fa89a"], ["#f1e6e2", "#b98f8a"]];
  function sampleImg(kind, i) {
    const W = 960, H = 1200, c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"), [a, b] = PAL[i % PAL.length];
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, a); bg.addColorStop(1, b); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const lt = g.createRadialGradient(W * 0.25, H * 0.15, 0, W * 0.25, H * 0.15, W); lt.addColorStop(0, "rgba(255,250,240,.55)"); lt.addColorStop(1, "rgba(255,250,240,0)"); g.fillStyle = lt; g.fillRect(0, 0, W, H);
    const circ = (x, y, r, col) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = col; g.fill(); };
    const rr = (x, y, w, h, r, col) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = col; g.fill(); };
    g.save();
    if (kind === 0) { // 兩杯咖啡（俯視）
      g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(0, H * 0.55, W, H * 0.45);
      [[330, 640], [640, 720]].forEach(([x, y], j) => { circ(x + 14, y + 18, 175, "rgba(60,40,30,.15)"); circ(x, y, 175, "#fbf8f3"); circ(x, y, 120, "#f3eee6"); circ(x, y, 100, j ? "#8a5a3c" : "#a8714b"); g.fillStyle = "#f2e3cf"; g.beginPath(); g.moveTo(x, y + 45); g.bezierCurveTo(x - 70, y - 5, x - 30, y - 60, x, y - 22); g.bezierCurveTo(x + 30, y - 60, x + 70, y - 5, x, y + 45); g.fill(); });
    } else if (kind === 1) { // 花束
      rr(380, 700, 200, 330, 60, "rgba(255,255,255,.7)");
      g.strokeStyle = "#7f8f78"; g.lineWidth = 9; [[480, 720, 400, 420], [480, 720, 480, 380], [480, 720, 570, 430], [480, 720, 330, 500], [480, 720, 630, 520]].forEach(([x0, y0, x1, y1]) => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + 20, (y0 + y1) / 2, x1, y1); g.stroke(); });
      [[400, 400, "#e8b4b8"], [480, 360, "#f3d1c8"], [570, 410, "#c9a9a6"], [330, 490, "#f6e3c7"], [630, 505, "#e8b4b8"]].forEach(([x, y, col]) => { for (let k = 0; k < 6; k++) circ(x + Math.cos(k) * 30, y + Math.sin(k) * 30, 38, col); circ(x, y, 22, "#d99a6c"); });
    } else if (kind === 2) { // 電影票根
      g.translate(W / 2, H / 2); g.rotate(-0.12);
      rr(-300, -140, 600, 280, 18, "#fbf6ec"); circ(-300, 0, 34, b); circ(300, 0, 34, b);
      g.setLineDash([12, 12]); g.strokeStyle = "rgba(90,60,50,.35)"; g.lineWidth = 4; g.beginPath(); g.moveTo(150, -120); g.lineTo(150, 120); g.stroke(); g.setLineDash([]);
      g.fillStyle = "#7a5b4f"; g.font = "700 56px Georgia, serif"; g.textAlign = "center"; g.fillText("ADMIT TWO", -60, 0); g.font = "400 30px Georgia, serif"; g.fillText(`No. ${pad(i + 3)}${pad(i * 7 % 60)}`, -60, 60); g.save(); g.translate(225, 0); g.rotate(Math.PI / 2); g.fillText("CINEMA", 0, 10); g.restore();
    } else if (kind === 3) { // 蛋糕
      g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.ellipse(W / 2, 900, 330, 70, 0, 0, Math.PI * 2); g.fill();
      rr(250, 560, 460, 320, 30, "#f7efe6"); g.fillStyle = "#e8c4c0"; g.beginPath(); g.ellipse(W / 2, 560, 230, 60, 0, 0, Math.PI * 2); g.fill();
      for (let k = 0; k < 7; k++) circ(280 + k * 67, 600, 26, "#e8c4c0");
      rr(470, 400, 20, 140, 6, "#a3b1bd"); g.fillStyle = "#f2b45c"; g.beginPath(); g.ellipse(480, 380, 14, 26, 0, 0, Math.PI * 2); g.fill();
    } else if (kind === 4) { // 戒指盒
      rr(290, 560, 380, 300, 26, "#6d5a6b"); rr(290, 360, 380, 210, 26, "#7d6a7b"); rr(320, 580, 320, 120, 18, "#efe7e2");
      g.strokeStyle = "#d9b77a"; g.lineWidth = 18; g.beginPath(); g.ellipse(W / 2, 600, 70, 52, 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "#f4f8fb"; g.beginPath(); g.moveTo(W / 2, 520); g.lineTo(W / 2 + 30, 548); g.lineTo(W / 2, 578); g.lineTo(W / 2 - 30, 548); g.fill();
    } else if (kind === 5) { // 電車窗外
      rr(130, 260, 700, 640, 60, "#5f6670"); const sky = g.createLinearGradient(0, 300, 0, 860); sky.addColorStop(0, "#f3c9a8"); sky.addColorStop(1, "#c9a9a6");
      g.beginPath(); g.roundRect(170, 300, 620, 560, 40); g.fillStyle = sky; g.fill(); g.save(); g.clip();
      circ(560, 560, 70, "#fbe3c4"); g.fillStyle = "#9a8f98"; g.beginPath(); g.moveTo(170, 760); g.lineTo(330, 600); g.lineTo(460, 720); g.lineTo(600, 620); g.lineTo(790, 780); g.lineTo(790, 860); g.lineTo(170, 860); g.fill(); g.restore();
      rr(130, 940, 700, 40, 12, "#5f6670");
    } else if (kind === 6) { // 海邊兩雙鞋
      const sea = g.createLinearGradient(0, 0, 0, H); sea.addColorStop(0, "#cfdde3"); sea.addColorStop(0.45, "#a3b1bd"); sea.addColorStop(0.46, "#e9dcc6"); sea.addColorStop(1, "#dccbb0"); g.fillStyle = sea; g.fillRect(0, 0, W, H);
      circ(700, 300, 70, "rgba(255,244,225,.9)");
      [[330, 880, "#c9a9a6"], [430, 900, "#c9a9a6"], [560, 870, "#7f8f9a"], [670, 895, "#7f8f9a"]].forEach(([x, y, col]) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, 40, 95, 0.1, 0, Math.PI * 2); g.fill(); });
    } else if (kind === 7) { // 夜空與月亮
      g.fillStyle = "#3d4459"; g.fillRect(0, 0, W, H); for (let k = 0; k < 60; k++) circ((k * 137) % W, (k * 251) % (H * 0.8), (k % 3) + 1.5, "rgba(255,250,235,.8)");
      circ(620, 400, 120, "#f7ecd2"); circ(670, 370, 110, "#3d4459");
      g.fillStyle = "#2d3242"; g.fillRect(0, 980, W, 220);
    } else if (kind === 8) { // 信封
      g.translate(W / 2, H / 2); g.rotate(0.08); rr(-300, -190, 600, 380, 16, "#fbf6ec");
      g.strokeStyle = "rgba(122,91,79,.35)"; g.lineWidth = 5; g.beginPath(); g.moveTo(-300, -190); g.lineTo(0, 40); g.lineTo(300, -190); g.stroke();
      g.fillStyle = "#b0565f"; g.beginPath(); g.moveTo(0, 70); g.bezierCurveTo(-60, 20, -40, -30, 0, 0); g.bezierCurveTo(40, -30, 60, 20, 0, 70); g.fill();
    } else { // 氣球
      [[360, 470, "#e8b4b8"], [520, 400, "#a3b1bd"], [640, 520, "#f6e3c7"]].forEach(([x, y, col]) => { g.strokeStyle = "rgba(90,70,60,.4)"; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y + 120); g.quadraticCurveTo(x + 30, y + 400, W / 2, 1000); g.stroke(); g.fillStyle = col; g.beginPath(); g.ellipse(x, y, 100, 120, 0, 0, Math.PI * 2); g.fill(); circ(x - 35, y - 45, 18, "rgba(255,255,255,.45)"); });
    }
    g.restore();
    g.fillStyle = grainPat(g); g.fillRect(0, 0, W, H);
    return c;
  }
  function sampleReveal() { // 揭曉照：婚紗剪影背影（沒有臉）
    const W = 1200, H = 1600, c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"), sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#f3d9c9"); sky.addColorStop(0.6, "#e8c4c0"); sky.addColorStop(1, "#c9a9a6"); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = "rgba(255,246,232,.85)"; g.beginPath(); g.arc(W / 2, H * 0.55, 220, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#b98f8a"; g.beginPath(); g.ellipse(W / 2, H * 0.98, W * 0.9, H * 0.25, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fffaf4"; g.beginPath(); g.moveTo(520, 900); g.lineTo(600, 900); g.lineTo(690, 1330); g.lineTo(420, 1330); g.fill(); g.beginPath(); g.arc(555, 850, 42, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(255,250,244,.6)"; g.beginPath(); g.moveTo(540, 830); g.quadraticCurveTo(420, 1100, 380, 1330); g.lineTo(470, 1330); g.fill();
    g.fillStyle = "#4a4048"; g.beginPath(); g.roundRect(640, 880, 110, 450, 40); g.fill(); g.beginPath(); g.arc(695, 830, 44, 0, Math.PI * 2); g.fill();
    g.fillStyle = grainPat(g); g.fillRect(0, 0, W, H);
    return c;
  }

  /* ───────── 讀照片 ───────── */
  async function exifDate(file) {
    try {
      const u8 = new Uint8Array(await file.slice(0, 262144).arrayBuffer());
      let s = ""; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
      const re = /(\d{4}):(\d{2}):(\d{2})[ T]\d{2}:\d{2}:\d{2}/g; let m, best = null;
      while ((m = re.exec(s))) { const y = +m[1], mo = +m[2], d = +m[3]; if (y < 1970 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) continue; const k = `${m[1]}-${m[2]}-${m[3]}`; if (!best || k < best) best = k; }
      return best;
    } catch (e) { return null; }
  }
  function shrink(src, edge) {
    const w = src.width || src.naturalWidth, h = src.height || src.naturalHeight, r = Math.min(1, edge / Math.max(w, h));
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * r)); c.height = Math.max(1, Math.round(h * r));
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    if (src.close) src.close();
    return c;
  }
  async function decode(file, edge) {
    let src;
    try { src = await createImageBitmap(file); } catch (e) {
      src = await new Promise((res, rej) => { const url = URL.createObjectURL(file), im = new Image(); im.onload = () => { URL.revokeObjectURL(url); res(im); }; im.onerror = () => { URL.revokeObjectURL(url); rej(e); }; im.src = url; });
    }
    return shrink(src, edge);
  }
  const thumbOf = (img) => { const t = shrink(img, 120); return t.toDataURL("image/jpeg", 0.7); };

  /* ───────── 介面 ───────── */
  const $ = (id) => document.getElementById(id);
  const app = $("dv-app");
  if (!app) return;
  const DBG = /[?]hy_debug=1/.test(location.search);
  const ga = (ev, p) => { try { if (DBG) console.log("[hy-days]", ev, p || {}); if (typeof gtag === "function") gtag("event", ev, p || {}); } catch (e) {} };
  const MAX = 60, EDGE = 960, KEY = "dv-set-v1";
  const today = ymd(new Date());
  // 範例日期：2026-12-18 交往 → 2028-05-20 是第 520 天（相差 519 天，起點日算第 1 天）
  const EX = { start: "2026-12-18", end: "2028-05-20" };
  const S = { mode: "acc", tpl: "night", fmt: "p", len: 15, unit: "zh", start: EX.start, end: EX.end, evName: "我們結婚了", evDate: "", cdFrom: today, title: "", photos: [], ex: true };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || "{}"), { photos: [], cdFrom: today }); } catch (e) {}
  if (!S.start) Object.assign(S, EX, { ex: true });
  if (!S.end) S.end = today;
  const save = () => { try { const { photos, ...rest } = S; localStorage.setItem(KEY, JSON.stringify(rest)); } catch (e) {} };
  let pid = 1, P = null, started = false, resulted = false, playing = false, t0 = 0, curT = 0, raf = 0, busy = false;

  const cv = $("dv-cv"), cx = cv.getContext("2d");
  const dims = () => (S.fmt === "p" ? [1080, 1920] : [1920, 1080]);
  const PV = 0.5;

  function toast(msg) { const el = $("dv-toast"); el.textContent = msg; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600); }
  function start() { if (!started) { started = true; ga("tool_start", { entry_point: "direct" }); } }

  function chips(id, opts, key, after) {
    const box = $(id);
    box.innerHTML = opts.map(([v, l, s]) => `<button type="button" class="dv-chip" data-v="${v}" aria-pressed="${String(S[key]) === String(v)}">${l}${s ? `<small>${s}</small>` : ""}</button>`).join("");
    box.addEventListener("click", (e) => {
      const b = e.target.closest(".dv-chip"); if (!b) return;
      S[key] = typeof S[key] === "number" ? +b.dataset.v : b.dataset.v;
      box.querySelectorAll(".dv-chip").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      save(); if (after) after(); refresh();
    });
  }
  chips("dv-mode", [["acc", "累積天數", "認識、交往"], ["cd", "活動倒數", "婚禮、生日"]], "mode", () => { app.dataset.mode = S.mode; renderList(); });
  chips("dv-tpl", [["night", "夜幕"], ["diary", "手帳日和"]], "tpl");
  chips("dv-fmt", [["p", "直式 9:16", "IG、Threads"], ["l", "橫式 16:9", "婚宴投影"]], "fmt", sizeCanvas);
  chips("dv-len", [[10, "10 秒"], [15, "15 秒"], [20, "20 秒"]], "len");
  chips("dv-unit", [["zh", "第 N 天"], ["en", "N days"]], "unit");
  app.dataset.mode = S.mode;

  [["dv-start", "start"], ["dv-end", "end"], ["dv-evname", "evName"], ["dv-evdate", "evDate"], ["dv-from", "cdFrom"], ["dv-title", "title"]].forEach(([id, key]) => {
    const el = $(id); el.value = S[key] || "";
    el.addEventListener("input", () => { S[key] = el.value; if (key === "start" || key === "end") S.ex = false; save(); renderList(); refresh(); });
  });

  function sizeCanvas() {
    const [W, H] = dims(); cv.width = W * PV; cv.height = H * PV;
    $("dv-pv").className = "dv-pv " + S.fmt;
    $("dv-done").classList.toggle("l", S.fmt === "l");
  }

  function drawPreview(t) {
    const [W, H] = dims();
    cx.setTransform(PV, 0, 0, PV, 0, 0);
    TPL[S.tpl](cx, W, H, P && !P.err ? frameAt(P, t) : null);
  }
  let fontsReady = Promise.resolve();
  function loadFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const txt = "第天0123456789 Ddaysmonthuwefrisatn.♡" + S.title + S.evName + "我們在一起倒數選照片，或按「用範例照片試試」";
    fontsReady = Promise.all([`400 40px "Bodoni Moda"`, `italic 400 40px "Bodoni Moda"`, `500 40px "Noto Serif TC"`, `500 40px "Caveat"`, `400 40px "LXGW WenKai TC"`].map((f) => document.fonts.load(f, txt).catch(() => {}))).then(() => { if (!playing) drawPreview(curT); });
    return fontsReady;
  }

  // 還沒放照片時，預覽框先播 demo 影片（直式才播；開頁完成後才載影片，不拖慢第一屏）
  const demo = $("dv-pv-demo"), demoV = demo.querySelector("video");
  const calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let pageLoaded = document.readyState === "complete";
  function demoSync() {
    const show = !S.photos.length && S.fmt === "p";
    demo.hidden = !show; $("dv-play").hidden = show;
    if (!show) { demoV.pause(); return; }
    if (!pageLoaded || calm) return;
    if (!demoV.src) demoV.src = demoV.dataset.src;
    const pr = demoV.play(); if (pr && pr.catch) pr.catch(() => {});
  }
  window.addEventListener("load", () => { pageLoaded = true; demoSync(); });

  /* 交往天數計算機（2026-12-16 Alison）：起點日 → 今天第幾天、前後的紀念日。只在畫面上算，不送 GA。 */
  const MS_N = [100, 200, 300, 500, 520, 1000, 1314, 1500, 2000, 2500, 3000, 5000];
  const ZH_N = ["", "一", "兩", "三", "四", "五", "六", "七", "八", "九", "十"];
  function milestones(s) {
    const out = MS_N.map((n) => ({ label: `第 ${n} 天`, d: new Date(s.getTime() + (n - 1) * DAY), n }));
    for (let y = 1; y <= 30; y++) {
      const d = new Date(s.getFullYear() + y, s.getMonth(), s.getDate());
      if (d.getMonth() !== s.getMonth()) d.setDate(0);   // 2/29 → 2/28
      out.push({ label: y <= 10 ? `${ZH_N[y]}週年` : `${y} 週年`, d, n: diff(s, d) + 1 });
    }
    return out.sort((a, b) => a.d - b.d);
  }
  let calcKey = "";
  function calc() {
    const box = $("dv-calc"); if (!box) return;
    const s = parse(S.start), key = `${S.start}|${today}|${S.ex}`;
    if (key === calcKey) return; calcKey = key;
    if (!s || S.ex) { box.innerHTML = `<p class="dv-calc-empty"><b>交往天數計算</b>：把上面的「起點日」改成你們交往那天，這裡會馬上算出今天是第幾天，和 100、520、1000 天、每個週年是哪一天。</p>`; return; }
    const t = parse(today), n = diff(s, t) + 1, all = milestones(s);
    const past = all.filter((m) => m.d < t), next = all.filter((m) => m.d >= t);
    const show = [...past.slice(-2), ...next.slice(0, 4)];
    const head = n >= 1 ? `今天是第 <b>${n.toLocaleString()}</b> 天` : `還有 <b>${(1 - n).toLocaleString()}</b> 天才到第 1 天`;
    const rows = show.map((m) => {
      const left = diff(t, m.d), isNext = next[0] === m;
      const tail = left === 0 ? "就是今天" : left > 0 ? `還有 ${left.toLocaleString()} 天` : "已經過了";
      return `<li class="${left < 0 ? "past" : ""}${isNext ? " next" : ""}"><span>${m.label}</span><time datetime="${ymd(m.d)}">${dotDate(m.d)} ${"日一二三四五六"[m.d.getDay()]}</time><small>${tail}</small>${left >= 0 ? `<button type="button" class="dv-lnk" data-end="${ymd(m.d)}">設成終點日</button>` : ""}</li>`;
    }).join("");
    box.innerHTML = `<p class="dv-calc-head">${head}</p><ul class="dv-calc-list">${rows}</ul>`
      + `<p class="dv-calc-foot">交往那天算第 1 天。<button type="button" class="dv-lnk" id="dv-calc-go">放照片，把這些天做成影片 ↓</button></p>`;
  }
  document.querySelectorAll(".dv-calc-jump").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault(); if (S.mode !== "acc") { const c = document.querySelector('#dv-mode [data-v="acc"]'); c && c.click(); }
    const el = $("dv-start"); el.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => el.focus({ preventScroll: true }), 400);
  }));
  $("dv-calc") && $("dv-calc").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.end) { S.end = b.dataset.end; S.ex = false; $("dv-end").value = S.end; save(); renderList(); refresh(); toast(`終點日改成 ${dotDate(parse(S.end))}`); }
    else if (b.id === "dv-calc-go") $("dv-drop").scrollIntoView({ behavior: "smooth", block: "center" });
  });

  function refresh() {
    demoSync(); calc();
    P = plan(S);
    const meta = $("dv-meta"), dis = !P || !!P.err;
    if (P.err) meta.textContent = P.err === "start" ? "先填「起點日」（第 1 天）" : P.err === "event" ? "先填活動日期" : S.photos.length ? "沒有可以放進影片的照片（日期要在起點日之後）" : "還沒有照片";
    else meta.textContent = `${P.items.length} 張照片${P.rev ? "＋揭曉照" : ""}・約 ${P.total.toFixed(1)} 秒・${S.fmt === "p" ? "1080×1920" : "1920×1080"}`;
    document.querySelectorAll(".dv-save").forEach((b) => { b.disabled = dis || busy; });
    curT = Math.min(curT, P.total || 0);
    loadFonts();
    if (!playing) drawPreview(dis ? 0 : curT);
    if (!dis && !resulted) { resulted = true; ga("tool_result", { option: S.mode, source: S.tpl }); }
  }

  function loop(now) {
    if (!playing) return;
    if (!P || P.err) { stop(); return; }
    curT = (now - t0) / 1000;
    if (curT >= P.total) { curT = P.total - 1e-4; drawPreview(curT); stop(); curT = 0; return; }
    drawPreview(curT); raf = requestAnimationFrame(loop);
  }
  function play() { if (!P || P.err) return; playing = true; t0 = performance.now() - curT * 1000; $("dv-play").classList.add("on"); $("dv-play").setAttribute("aria-label", "暫停"); raf = requestAnimationFrame(loop); }
  function stop() { playing = false; cancelAnimationFrame(raf); $("dv-play").classList.remove("on"); $("dv-play").setAttribute("aria-label", "播放預覽"); }
  $("dv-play").addEventListener("click", () => (playing ? stop() : play()));

  /* 照片清單 */
  function orderForList() {
    if (S.mode === "cd") return S.photos.slice();
    return S.photos.slice().sort((a, b) => (!a.date ? -1 : !b.date ? 1 : a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));
  }
  function renderList() {
    const ul = $("dv-list"), st = parse(S.start);
    const L = orderForList();
    $("dv-cnt").textContent = S.photos.length ? `${S.photos.length}／${MAX} 張` : "";
    const cdVals = new Map(); if (P && !P.err && S.mode === "cd") { const ids = S.photos.filter((p) => !p.reveal); ids.forEach((p, i) => P.items[i] && cdVals.set(p.id, P.items[i].val)); }
    ul.innerHTML = L.map((p, i) => {
      let info = "", bad = false;
      if (p.reveal) info = "★ 揭曉照：放在最後";
      else if (S.mode === "acc") {
        if (!p.date) { info = '<span class="warn">讀不到拍攝日期，請選日期</span>'; bad = true; }
        else if (st && diff(st, parse(p.date)) < 0) { info = '<span class="warn">在起點日以前，不會放進影片</span>'; bad = true; }
        else if (st) info = `第 <b>${diff(st, parse(p.date)) + 1}</b> 天${p.src === "file" ? "（日期來自檔案，可以改）" : ""}`;
        else info = p.src === "exif" ? "已讀到拍攝日期" : "日期來自檔案，可以改";
      } else info = cdVals.has(p.id) ? `D-<b>${cdVals.get(p.id)}</b>` : "";
      return `<li class="${bad ? "bad" : ""}${p.reveal ? " rev" : ""}" data-id="${p.id}"><img src="${p.thumb}" alt="照片 ${i + 1}"><div class="mid">${S.mode === "acc" && !p.reveal ? `<input type="date" value="${p.date || ""}" aria-label="照片 ${i + 1} 的日期">` : ""}<small${bad ? ' class="warn"' : ""}>${info}</small></div><div class="btns"><button type="button" data-a="rev" aria-pressed="${!!p.reveal}" title="設為揭曉照（放在最後，例如婚紗照）" aria-label="設為揭曉照">★</button>${S.mode === "cd" ? `<button type="button" data-a="up" aria-label="往前"${i ? "" : " disabled"}>↑</button><button type="button" data-a="down" aria-label="往後"${i < L.length - 1 ? "" : " disabled"}>↓</button>` : ""}<button type="button" data-a="del" aria-label="刪除">×</button></div></li>`;
    }).join("");
  }
  $("dv-list").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-a]"); if (!b) return;
    const id = +b.closest("li").dataset.id, i = S.photos.findIndex((p) => p.id === id), p = S.photos[i];
    if (b.dataset.a === "del") S.photos.splice(i, 1);
    else if (b.dataset.a === "rev") { const on = !p.reveal; S.photos.forEach((x) => { x.reveal = false; }); p.reveal = on; if (on && p.file && !p.big) { try { p.big = await decode(p.file, 1600); } catch (err) {} } }
    else if (b.dataset.a === "up" && i > 0) { S.photos.splice(i, 1); S.photos.splice(i - 1, 0, p); }
    else if (b.dataset.a === "down" && i < S.photos.length - 1) { S.photos.splice(i, 1); S.photos.splice(i + 1, 0, p); }
    refresh(); renderList();
  });
  $("dv-list").addEventListener("change", (e) => {
    if (e.target.type !== "date") return;
    const p = S.photos.find((x) => x.id === +e.target.closest("li").dataset.id); if (!p) return;
    p.date = e.target.value; p.src = "manual"; refresh(); renderList();
  });

  async function addFiles(files) {
    files = [...files].filter((f) => /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name));
    if (!files.length) return;
    start(); stop();
    const room = MAX - S.photos.length;
    if (room <= 0) { toast(`網頁版最多 ${MAX} 張`); return; }
    if (files.length > room) toast(`網頁版最多 ${MAX} 張，先放前 ${room} 張`);
    files = files.slice(0, room);
    let fail = 0, heic = 0;
    $("dv-meta").textContent = `讀取照片中⋯ 0／${files.length}`;
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      try {
        const [img, d] = await Promise.all([decode(f, EDGE), exifDate(f)]);
        S.photos.push({ id: pid++, img, thumb: thumbOf(img), date: d || ymd(new Date(f.lastModified || Date.now())), src: d ? "exif" : "file", file: f });
      } catch (e) { fail++; if (/\.(heic|heif)$/i.test(f.name)) heic++; }
      $("dv-meta").textContent = `讀取照片中⋯ ${i + 1}／${files.length}`;
    }
    if (heic) toast(`有 ${heic} 張 HEIC 照片這個瀏覽器讀不了：請用 iPhone 的 Safari，或先轉成 JPG`);
    else if (fail) toast(`有 ${fail} 張照片讀不了，已略過`);
    // 還是 1218 範例日期、照片又比 12/18 早：改用最早那張照片當第 1 天、今天當終點日
    const ds = S.photos.map((p) => p.date).filter(Boolean).sort();
    if (S.mode === "acc" && ds[0] && (!S.start || (S.ex && ds[0] < S.start))) {
      S.start = ds[0]; S.end = today; S.ex = false; $("dv-start").value = S.start; $("dv-end").value = S.end; save();
      toast("已改成用你的照片：最早那張當第 1 天、今天當終點日，可以再改");
    }
    renderList(); refresh();
  }
  const inp = $("dv-file");
  inp.addEventListener("change", () => { addFiles(inp.files); inp.value = ""; });
  const drop = $("dv-drop");
  drop.addEventListener("click", () => inp.click());
  drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inp.click(); } });
  ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => addFiles(e.dataTransfer.files));
  $("dv-clear").addEventListener("click", () => { stop(); S.photos = []; curT = 0; renderList(); refresh(); });

  $("dv-sample").addEventListener("click", () => {
    start(); stop(); ga("days_sample", { option: S.mode });
    // 有設起點日、終點日（例如 1218 範例）就照著放範例照片；沒有就用 2224 天到今天
    const now = new Date(), n = 24, s0 = parse(S.start), e0 = parse(S.end);
    const useSet = S.mode === "acc" && s0 && e0 && diff(s0, e0) >= 30;
    const span = useSet ? diff(s0, e0) : 2223;
    const st = useSet ? s0 : new Date(now.getTime() - span * DAY);
    S.photos = [];
    for (let i = 0; i < n; i++) {
      const off = i < n - 5 ? Math.round((span - 6) * Math.pow(i / (n - 6), 0.9)) : span - (n - 1 - i) - 1;
      const img = sampleImg(i % 10, i);
      S.photos.push({ id: pid++, img, thumb: thumbOf(img), date: ymd(new Date(st.getTime() + off * DAY)), src: "exif" });
    }
    const rv = sampleReveal();
    S.photos.push({ id: pid++, img: shrink(rv, EDGE), big: rv, thumb: thumbOf(rv), date: ymd(new Date(st.getTime() + span * DAY)), src: "exif", reveal: true });
    if (S.mode === "acc" && !useSet) { S.start = ymd(st); S.end = today; $("dv-start").value = S.start; $("dv-end").value = S.end; }
    else if (!S.evDate) { S.evDate = ymd(new Date(now.getTime() + 100 * DAY)); $("dv-evdate").value = S.evDate; }
    save(); curT = 0; renderList(); refresh(); play();
    if (innerWidth < 900) $("dv-pvc").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("dv-fact-use").addEventListener("click", () => {
    Object.assign(S, EX, { ex: true }); $("dv-start").value = S.start; $("dv-end").value = S.end; save(); ga("days_example", { option: "1218" });
    toast("已套用：2026.12.18 交往，2028.05.20 是第 520 天"); renderList(); refresh();
  });

  /* 存影片 */
  const loadScript = (src) => new Promise((res, rej) => { if (window.Mp4Muxer) return res(); const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function prog(k, msg) { $("dv-prog").hidden = false; $("dv-prog").firstElementChild.style.width = `${Math.round(k * 100)}%`; if (msg) $("dv-note").textContent = msg; }

  async function viaWebCodecs(Pl, W, H, fps) {
    await loadScript("/assets/days-video/mp4-muxer.js?v=1");
    let codec = null;
    for (const c of ["avc1.640028", "avc1.4d0028", "avc1.42e028"]) {
      try { const r = await VideoEncoder.isConfigSupported({ codec: c, width: W, height: H, bitrate: 8e6, framerate: fps }); if (r.supported) { codec = c; break; } } catch (e) {}
    }
    if (!codec) throw new Error("no avc");
    const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: "avc", width: W, height: H }, fastStart: "in-memory" });
    let err = null;
    const enc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: (e) => { err = e; } });
    enc.configure({ codec, width: W, height: H, bitrate: 8e6, framerate: fps, avc: { format: "avc" } });
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    const N = Math.ceil(Pl.total * fps);
    for (let f = 0; f < N; f++) {
      if (err) throw err;
      TPL[S.tpl](g, W, H, frameAt(Pl, f / fps));
      const vf = new VideoFrame(c, { timestamp: Math.round((f * 1e6) / fps), duration: Math.round(1e6 / fps) });
      enc.encode(vf, { keyFrame: f % (fps * 2) === 0 }); vf.close();
      while (enc.encodeQueueSize > 6) await sleep(4);
      if (f % 6 === 0) { prog(f / N, `存成影片中⋯ ${Math.round((f / N) * 100)}%`); await sleep(0); }
    }
    await enc.flush(); if (err) throw err;
    muxer.finalize(); enc.close();
    return new Blob([muxer.target.buffer], { type: "video/mp4" });
  }
  async function viaRecorder(Pl, W, H, fps) {
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    const mime = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
    if (!mime || !c.captureStream) throw new Error("no recorder");
    TPL[S.tpl](g, W, H, frameAt(Pl, 0));
    const rec = new MediaRecorder(c.captureStream(fps), { mimeType: mime, videoBitsPerSecond: 8e6 }), parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const done = new Promise((r) => { rec.onstop = r; });
    rec.start(250);
    const t0r = performance.now();
    await new Promise((res) => {
      const tick = () => { const t = (performance.now() - t0r) / 1000; TPL[S.tpl](g, W, H, frameAt(Pl, t)); prog(Math.min(1, t / Pl.total), `錄製影片中⋯ 要等跟影片一樣長（${Math.ceil(Math.max(0, Pl.total - t))} 秒）`); if (t >= Pl.total + 0.15) res(); else requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    rec.stop(); await done;
    return new Blob(parts, { type: mime.split(";")[0] });
  }

  let outFile = null, outUrl = "";
  async function exportVideo() {
    if (busy || !P || P.err) return;
    busy = true; stop(); refresh();
    $("dv-done").hidden = true; prog(0, "準備中⋯");
    await loadFonts();
    const [W, H] = dims(), fps = 30, Pl = plan(S);
    let blob = null;
    try {
      if (window.VideoEncoder && window.VideoFrame) { try { blob = await viaWebCodecs(Pl, W, H, fps); } catch (e) { if (DBG) console.warn(e); blob = null; } }
      if (!blob) blob = await viaRecorder(Pl, W, H, fps);
    } catch (e) {
      if (DBG) console.warn(e);
      $("dv-note").textContent = "這個瀏覽器沒辦法存影片，請改用最新版的 Chrome 或 Safari。";
      busy = false; $("dv-prog").hidden = true; refresh(); return;
    }
    const ext = /mp4/.test(blob.type) ? "mp4" : "webm";
    outFile = new File([blob], `days-${S.mode === "acc" ? Pl.endVal : "dday"}.${ext}`, { type: blob.type });
    if (outUrl) URL.revokeObjectURL(outUrl);
    outUrl = URL.createObjectURL(outFile);
    $("dv-video").src = outUrl;
    const dl = $("dv-dl"); dl.href = outUrl; dl.download = outFile.name;
    $("dv-share-file").hidden = !(navigator.canShare && navigator.canShare({ files: [outFile] }));
    $("dv-done").hidden = false; $("dv-prog").hidden = true;
    $("dv-note").textContent = `做好了：${(blob.size / 1048576).toFixed(1)} MB${ext === "webm" ? "（WebM 格式；iPhone 要存相簿請用 Safari 重做一次）" : ""}`;
    busy = false; refresh();
    $("dv-done").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  document.querySelectorAll(".dv-save").forEach((b) => b.addEventListener("click", exportVideo));
  const SHARE_URL = "https://wedding.knittinghiyori.com/days-video/";
  const SHARE_TXT = "我用「紀念日和」把照片做成了天數紀念影片，你也試試 →";
  const exportEv = (result) => ga("export", { method: "video", option: S.mode, source: S.tpl, content_type: S.fmt === "p" ? "portrait" : "landscape", result });
  $("dv-share-file").addEventListener("click", async () => {
    try { await navigator.share({ files: [outFile], text: `${SHARE_TXT} ${SHARE_URL}` }); exportEv("share"); }
    catch (e) { if (e && e.name === "AbortError") ga("share_cancel", { method: "native" }); }
  });
  $("dv-dl").addEventListener("click", () => exportEv("download"));
  async function shareTool() {
    const text = `${SHARE_TXT} ${SHARE_URL}`;
    if (navigator.share) {
      try { await navigator.share({ title: "紀念日和｜天數紀念影片", text: SHARE_TXT, url: SHARE_URL }); ga("share", { method: "native" }); return; }
      catch (e) { if (e && e.name === "AbortError") { ga("share_cancel", { method: "native" }); return; } }
    }
    try { await navigator.clipboard.writeText(text); toast("已複製邀請文字和網址"); ga("share", { method: "copy_text" }); } catch (e) { toast(SHARE_URL); }
  }
  document.querySelectorAll(".dv-share-tool").forEach((b) => b.addEventListener("click", shareTool));
  $("dv-bar-pv").addEventListener("click", () => $("dv-pvc").scrollIntoView({ behavior: "smooth", block: "start" }));

  if (DBG) window.__dv = { S, refresh, renderList };   // 只有 ?hy_debug=1 才開，方便檢查畫面
  sizeCanvas(); renderList(); refresh();
})();
