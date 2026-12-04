/* 結婚吉日曆（/wedding-dates/，2026-12-02 Alison）
   2027～2029 年的宜嫁娶（或訂婚：納采、訂盟）日子，可依新人生肖避開沖煞、只看週末、避開農曆七月。
   資料：assets/wedding-dates/days.json（由 alison-agent 100_Todo/projects/wedding-tools/wedding-dates/make_data.js 產生；
         農曆與宜忌來自 lunar-javascript（MIT），國定假日依《紀念日及節日實施條例》推算）。
   生肖、收藏的日子只存瀏覽器；GA4 只送固定代碼與筆數，不送日期、生肖。
   第一版只有中文；英日版要換成當地的選日標準（六曜等），不是翻譯。 */
(() => {
  "use strict";
  const SELF = "https://wedding.knittinghiyori.com/wedding-dates/";
  const KEY = "hy-wdates:v1";
  const DBG = /[?]hy_debug=1/.test(location.search);
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[<>"'&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "&": "&amp;" }[c]));
  const app = $("#wd-app");
  if (!app) return;

  /* ── GA4：只送固定代碼（不送日期、生肖） ── */
  let started = false, resulted = false;
  function track(name, params) {
    try {
      const p = Object.assign({ tool_id: "wedding_dates" }, params || {});
      if (DBG) console.log("[hy-wedding]", name, p);
      if (typeof gtag === "function") gtag("event", name, p);
    } catch (e) { /* 追蹤壞掉不影響工具 */ }
  }
  function touch() { if (started) return; started = true; track("tool_start", { entry_point: hadSaved ? "saved" : "direct" }); }

  const ZODIAC = ["鼠", "牛", "虎", "兔", "龍", "蛇", "馬", "羊", "猴", "雞", "狗", "豬"];
  const DIRS = ["東", "南", "西", "北"];
  const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
  const YEARS = [2027, 2028, 2029];
  const MODES = [["wed", "結婚（宜嫁娶）"], ["eng", "訂婚、提親（宜納采或訂盟）"]];
  const KEYWORDS = ["嫁娶", "納采", "訂盟", "安床", "會親友", "冠笄", "歸寧", "納婿"];
  const pad = (n) => String(n).padStart(2, "0");

  /* ── 狀態 ── */
  const DEF = { y: 2027, mode: "wed", a: -1, b: -1, wk: 0, ghost: 1, m39: 0, view: "cal", fav: [] };
  let S = JSON.parse(JSON.stringify(DEF)), hadSaved = false;
  try { const raw = localStorage.getItem(KEY); if (raw) { S = Object.assign(S, JSON.parse(raw)); hadSaved = true; } } catch (e) { /* 私密瀏覽存不了，照常可用 */ }
  if (!YEARS.includes(S.y)) S.y = DEF.y;
  if (!Array.isArray(S.fav)) S.fav = [];
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 存不了沒關係 */ } }

  /* ── 資料 ── */
  let D = null, T0 = 0, I_WED = -1, I_NC = -1, I_DM = -1;
  const idx = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - T0) / 864e5);
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const parse = (s) => s.split("-").map(Number);
  const dayOf = (s) => { const [y, m, d] = parse(s); return D.days[idx(y, m, d)]; };
  const wday = (s) => { const [y, m, d] = parse(s); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

  function memo(s, x) { // 好記的日期（我們自己挑的）
    const [, m, d] = parse(s);
    if (x[11]) return "七夕";
    if (m === 2 && d === 14) return "情人節";
    if (m === 5 && d === 20) return "520";
    if (m === 5 && d === 21) return "521";
    if (m === d) return `${m}/${d}`;
    return "";
  }
  function info(s) {
    const x = dayOf(s), w = wday(s);
    const yi = x[3].map((i) => D.terms[i]), ji = x[4].map((i) => D.terms[i]);
    const wed = x[3].includes(I_WED) && !x[4].includes(I_WED);
    const eng = (x[3].includes(I_NC) && !x[4].includes(I_NC)) || (x[3].includes(I_DM) && !x[4].includes(I_DM));
    const fit = S.mode === "wed" ? wed : eng;
    const off = w === 0 || w === 6 || !!x[10];
    const hits = [S.a, S.b].map((z, k) => (z >= 0 && z === x[5] ? k : -1)).filter((k) => k >= 0);
    const lm = x[1];
    const passLunar = !(S.ghost && lm === 7) && !(S.m39 && (lm === 3 || lm === 9));
    const passWk = !S.wk || off;
    const ok = fit && passLunar && passWk && !hits.length;
    const near = fit && passLunar && passWk && hits.length > 0;
    return { s, x, w, yi, ji, wed, eng, fit, off, hits, ok, near, lm, memo: memo(s, x) };
  }
  const who = (k) => (k === 0 ? "新人 A" : "新人 B");

  /* ── 控制項 ── */
  const chips = (box, list, cur, key) => {
    box.innerHTML = list.map(([v, t]) => `<button type="button" class="wd-chip" aria-pressed="${String(v) === String(cur)}" data-v="${v}">${t}</button>`).join("");
    $$("button", box).forEach((b) => b.addEventListener("click", () => { S[key] = key === "y" ? +b.dataset.v : b.dataset.v; touch(); persist(); draw(); }));
  };
  function zsel(el, key) {
    el.innerHTML = `<option value="-1">不填（只看宜忌）</option>` + ZODIAC.map((z, i) => `<option value="${i}">${z}</option>`).join("");
    el.value = String(S[key]);
    el.addEventListener("change", () => { S[key] = +el.value; touch(); persist(); draw(); });
  }
  function tog(id, key) {
    const el = $(id); if (!el) return;
    el.checked = !!S[key];
    el.addEventListener("change", () => { S[key] = el.checked ? 1 : 0; touch(); persist(); draw(); });
  }

  /* ── 畫面 ── */
  function yearNote(y) {
    const ly = D.years[y], prev = D.years[y - 1];
    const md = (s) => { const [, m, d] = parse(s); return `${m} 月 ${d} 日`; };
    const parts = [`${y} 年 ${md(ly.start)}起是<b>${ly.gz}${ly.sx}年</b>（在這之前還是${prev.gz}${prev.sx}年）`];
    if (ly.springs === 0) parts.push(`這個農曆年沒有立春（俗稱「無春年」，<a href="#faq">介意嗎？看常見問題</a>）`);
    if (ly.springs === 2) parts.push(`這個農曆年有兩個立春（俗稱「雙春年」）`);
    if (ly.leap) parts.push(`有閏${"正二三四五六七八九十"[ly.leap - 1] || ly.leap}月`);
    if (y >= 2028) parts.push(`國定假日依法規推算，人事行政總處還沒公告，以公告為準`);
    return parts.join("。") + "。";
  }

  function cell(y, m, d) {
    const s = ymd(y, m, d), I = info(s), x = I.x;
    const cls = ["wd-d"];
    if (I.ok) cls.push("ok"); else if (I.near) cls.push("near");
    if (I.off) cls.push("off");
    if (x[10]) cls.push("hol");
    if (S.fav.includes(s)) cls.push("fav");
    const sub = x[10] ? x[10].replace(/補假$/, "補假").replace("臺灣光復暨金門古寧頭大捷紀念日", "光復節").replace(/紀念日$/, "").slice(0, 4)
      : x[9] || (x[0].endsWith("初一") ? x[0].replace("初一", "") : x[0].replace(/^.*月/, ""));
    const lab = [`${m} 月 ${d} 日 星期${WEEK[I.w]}`, `農曆${x[0]}`, I.ok ? "符合條件" : I.near ? `宜${S.mode === "wed" ? "嫁娶" : "訂婚"}，但沖${I.hits.map(who).join("、")}` : "", x[10]].filter(Boolean).join("，");
    return `<button type="button" class="${cls.join(" ")}" data-s="${s}" aria-label="${esc(lab)}"><b>${d}</b><small>${esc(sub)}</small>${I.memo ? '<i class="star" aria-hidden="true">★</i>' : ""}</button>`;
  }
  function month(y, m) {
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let ok = 0, wk = 0;
    for (let d = 1; d <= n; d++) { const I = info(ymd(y, m, d)); if (I.ok) { ok++; if (I.off) wk++; } }
    const lm = [...new Set(Array.from({ length: n }, (_, i) => D.days[idx(y, m, i + 1)][0].replace(/月.*/, "月")))].join("～");
    let h = `<div class="wd-m"><h3>${m} 月 <small>農曆${lm}</small><span class="cnt">${ok} 天${wk ? `｜假日 ${wk}` : ""}</span></h3><div class="wd-g" role="group" aria-label="${y} 年 ${m} 月">`;
    h += WEEK.map((w, i) => `<span class="wd-w${i === 0 || i === 6 ? " we" : ""}" aria-hidden="true">${w}</span>`).join("");
    h += '<span class="wd-pad"></span>'.repeat(first);
    for (let d = 1; d <= n; d++) h += cell(y, m, d);
    return h + "</div></div>";
  }
  function listRows(y) {
    const rows = [];
    for (let m = 1; m <= 12; m++) {
      const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
      for (let d = 1; d <= n; d++) { const I = info(ymd(y, m, d)); if (I.ok || I.near) rows.push(I); }
    }
    return rows;
  }
  function draw() {
    chips($("#wd-year"), YEARS.map((y) => [y, `${y}`]), S.y, "y");
    chips($("#wd-mode"), MODES, S.mode, "mode");
    chips($("#wd-view"), [["cal", "月曆"], ["list", "清單"]], S.view, "view");
    const y = S.y;
    const rows = listRows(y), ok = rows.filter((r) => r.ok), wk = ok.filter((r) => r.off);
    const what = S.mode === "wed" ? "宜嫁娶" : "宜訂婚（納采、訂盟）";
    $("#wd-sum").innerHTML = `<b>${y} 年符合條件的${what}日子：${ok.length} 天</b>${S.wk ? "（都在週末或國定假日）" : `，其中週末或國定假日 ${wk.length} 天`}。` +
      (rows.length > ok.length ? `<br><span class="near-dot"></span>另有 ${rows.length - ok.length} 天${what}，但沖到你們其中一位的生肖。` : "") +
      `<p class="wd-yn">${yearNote(y)}</p>`;
    $("#wd-cal").hidden = S.view !== "cal";
    $("#wd-list").hidden = S.view !== "list";
    if (S.view === "cal") $("#wd-cal").innerHTML = Array.from({ length: 12 }, (_, i) => month(y, i + 1)).join("");
    else $("#wd-list").innerHTML = rows.length ? `<table class="wd-tb"><thead><tr><th>日期</th><th>農曆</th><th>沖</th><th>備註</th></tr></thead><tbody>${rows.map((I) => {
      const [, m, d] = parse(I.s);
      const note = [I.x[10], I.memo && `好記：${I.memo}`, I.near && `沖${I.hits.map(who).join("、")}`].filter(Boolean).join("｜");
      return `<tr class="${I.ok ? "ok" : "near"}${I.off ? " off" : ""}"><td><button type="button" class="wd-lk" data-s="${I.s}">${m}/${d}（${WEEK[I.w]}）</button></td><td>${I.x[0]}</td><td>${ZODIAC[I.x[5]]}</td><td>${esc(note)}</td></tr>`;
    }).join("")}</tbody></table>` : `<p class="wd-empty">這個條件下沒有符合的日子，試試看關掉「只看週末」或其他篩選。</p>`;
    drawFav();
    if (cur) detail(cur, false);
    lastOk = ok.length;
    result();
  }
  let lastOk = 0;
  function result() { if (!resulted && started && D) { resulted = true; track("tool_result", { item_count: lastOk, option: S.mode }); } }

  /* ── 詳細卡 ── */
  let cur = "";
  function detail(s, open) {
    cur = s;
    const I = info(s), x = I.x, [y, m, d] = parse(s);
    const ly = D.years[s >= D.years[y].start ? y : y - 1];
    const tag = (t) => (KEYWORDS.includes(t) ? `<mark>${t}</mark>` : t);
    const fav = S.fav.includes(s);
    const notes = [];
    if (I.fit) notes.push(`<li class="good">${S.mode === "wed" ? "宜嫁娶" : "宜訂婚（納采或訂盟）"}</li>`);
    else notes.push(`<li class="bad">${S.mode === "wed" ? (x[4].includes(I_WED) ? "忌嫁娶" : "沒有寫宜嫁娶") : "沒有寫宜納采、訂盟"}</li>`);
    I.hits.forEach((k) => notes.push(`<li class="bad">沖${ZODIAC[x[5]]}：${who(k)}屬${ZODIAC[x[5]]}，傳統上會避開這天</li>`));
    if (I.lm === 7) notes.push(`<li class="warn">農曆七月（俗稱鬼月），很多長輩會介意</li>`);
    if (x[11]) notes.push(`<li class="warn">七夕在農曆七月，浪漫但有長輩會介意，先問問家人</li>`);
    if (I.lm === 3 || I.lm === 9) notes.push(`<li class="warn">農曆${I.lm === 3 ? "三" : "九"}月：有些家庭會避開（三月清明、九月重陽）</li>`);
    if (x[10]) notes.push(`<li>${esc(x[10])}${y >= 2028 ? "（依法規推算，以人事行政總處公告為準）" : ""}</li>`);
    if (I.memo) notes.push(`<li>好記的日子：${I.memo}</li>`);
    const starLink = "/star-map/#s=" + btoa(unescape(encodeURIComponent(JSON.stringify({ occ: "wedding", date: s, time: "20:00" })))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const tian = x[8].slice(0, -1), hd = x[8].slice(-1) === "1";
    const h = `<p class="wd-dt">${y} 年 ${m} 月 ${d} 日（星期${WEEK[I.w]}）</p>
      <p class="wd-lunar">農曆${ly.gz}年${x[0]}｜${x[2]}日${x[9] ? `｜${x[9]}` : ""}</p>
      <ul class="wd-notes">${notes.join("")}</ul>
      <dl class="wd-dl">
        <dt>宜</dt><dd>${I.yi.map(tag).join("、") || "（無）"}</dd>
        <dt>忌</dt><dd>${I.ji.map(tag).join("、") || "（無）"}</dd>
        <dt>沖煞</dt><dd>沖${ZODIAC[x[5]]}，煞${DIRS[x[6]]}</dd>
        <dt>建除</dt><dd>${x[7]}日｜${tian}（${hd ? "黃道吉日" : "黑道日"}）</dd>
      </dl>
      <div class="wd-acts"><button type="button" class="pill${fav ? "" : " ghost"}" id="wd-favbtn" aria-pressed="${fav}">${fav ? "♥ 已收藏" : "♡ 收藏這天"}</button>
      <a class="pill ghost" href="${starLink}" data-cta="wd_star" data-cta-type="wedding">這天的星空 →</a></div>`;
    const box = $("#wd-det");
    box.innerHTML = h;
    box.classList.add("on");
    $$(".wd-d.sel").forEach((b) => b.classList.remove("sel"));
    const btn = $(`.wd-d[data-s="${s}"]`); if (btn) btn.classList.add("sel");
    $("#wd-favbtn").addEventListener("click", () => {
      const i = S.fav.indexOf(s); if (i >= 0) S.fav.splice(i, 1); else S.fav.push(s);
      S.fav.sort(); touch(); persist(); draw();
    });
    if (open && window.matchMedia("(max-width: 899px)").matches) {
      const dlg = $("#wd-dlg");
      $("#wd-dlg-body").innerHTML = "";
      $("#wd-dlg-body").appendChild(box);
      if (!dlg.open) dlg.showModal();
    }
  }
  const DET_HOME = $("#wd-det").parentElement;
  function home() { const box = $("#wd-det"); if (box.parentElement !== DET_HOME) DET_HOME.prepend(box); }
  $("#wd-dlg").addEventListener("close", home);
  $("#wd-dclose").addEventListener("click", () => $("#wd-dlg").close());
  $("#wd-dlg").addEventListener("click", (e) => { if (e.target.id === "wd-dlg") $("#wd-dlg").close(); });
  app.addEventListener("click", (e) => {
    const b = e.target.closest("[data-s]"); if (!b) return;
    touch(); result(); detail(b.dataset.s, true);
  });

  /* ── 收藏、匯出 ── */
  function favText() {
    return "我們的候選結婚日\n" + S.fav.map((s) => {
      const I = info(s), [y, m, d] = parse(s);
      return `・${y}/${m}/${d}（${WEEK[I.w]}）農曆${I.x[0]}，沖${ZODIAC[I.x[5]]}${I.x[10] ? `，${I.x[10]}` : ""}`;
    }).join("\n") + `\n\n用「結婚吉日曆」挑的：${SELF}`;
  }
  function drawFav() {
    const n = S.fav.length;
    $("#wd-fav").innerHTML = n ? `<ul>${S.fav.map((s) => { const [y, m, d] = parse(s), I = info(s); return `<li><button type="button" class="wd-lk" data-s="${s}">${y}/${m}/${d}（${WEEK[I.w]}）</button> 農曆${I.x[0]}，沖${ZODIAC[I.x[5]]}<button type="button" class="wd-x" data-del="${s}" aria-label="移除 ${y}/${m}/${d}">×</button></li>`; }).join("")}</ul>`
      : `<p class="wd-hint">點月曆上的日子，按「♡ 收藏這天」，候選日會排在這裡，方便跟家人、場地討論。</p>`;
    $$("#wd-fav [data-del]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); S.fav = S.fav.filter((s) => s !== b.dataset.del); persist(); draw(); }));
    $$(".wd-fav-act").forEach((b) => { b.disabled = !n; });
  }
  function toast(t) { const el = $("#wd-toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600); }
  $("#wd-copy").addEventListener("click", async () => {
    const t = favText();
    try { await navigator.clipboard.writeText(t); toast("已複製，可以貼到 LINE 給家人"); }
    catch (e) { window.prompt("複製下面的文字", t); }
    track("export", { method: "copy_text", item_count: S.fav.length });
  });
  $("#wd-ics").addEventListener("click", () => {
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    const ev = S.fav.map((s) => {
      const I = info(s), a = s.replace(/-/g, ""), [y, m, d] = parse(s);
      const nx = new Date(Date.UTC(y, m - 1, d + 1)), b = `${nx.getUTCFullYear()}${pad(nx.getUTCMonth() + 1)}${pad(nx.getUTCDate())}`;
      return ["BEGIN:VEVENT", `UID:${a}-wedding-dates@wedding.knittinghiyori.com`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${a}`, `DTEND;VALUE=DATE:${b}`,
        `SUMMARY:候選結婚日（農曆${I.x[0]}）`, `DESCRIPTION:沖${ZODIAC[I.x[5]]}，煞${DIRS[I.x[6]]}。${I.x[10] ? I.x[10] + "。" : ""}結婚吉日曆 ${SELF}`, "TRANSP:TRANSPARENT", "END:VEVENT"].join("\r\n");
    });
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Knitting Hiyori//Wedding Dates//ZH", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    a.download = "候選結婚日.ics";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("已下載，打開檔案就會加進手機或電腦的行事曆");
    track("export", { method: "ics", item_count: S.fav.length });
  });

  /* ── 開始 ── */
  fetch("/assets/wedding-dates/days.json?v=1").then((r) => r.json()).then((json) => {
    D = json;
    const [y, m, d] = parse(D.from); T0 = Date.UTC(y, m - 1, d);
    I_WED = D.terms.indexOf("嫁娶"); I_NC = D.terms.indexOf("納采"); I_DM = D.terms.indexOf("訂盟");
    S.fav = S.fav.filter((s) => /^\d{4}-\d\d-\d\d$/.test(s) && YEARS.includes(+s.slice(0, 4)));
    zsel($("#wd-a"), "a"); zsel($("#wd-b"), "b");
    tog("#wd-wk", "wk"); tog("#wd-ghost", "ghost"); tog("#wd-m39", "m39");
    app.classList.remove("loading");
    draw();
    if (hadSaved) touch();
  }).catch(() => { $("#wd-sum").textContent = "日曆資料載入失敗，請重新整理頁面再試一次。"; });
})();
