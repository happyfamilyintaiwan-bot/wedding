/* 婚禮座位小工具（/seating/，2026-11-30 Alison）
   名單只存在這台裝置的瀏覽器（localStorage），不上傳到任何伺服器；GA4 不送任何名字。
   Excel 讀寫是自己寫的小工具（HYX），不用外部套件：讀檔用瀏覽器內建的解壓縮，寫檔用不壓縮的 zip。 */
(() => {
  "use strict";
  const KEY = "hy-seating:v1";
  /* 英文版（/en/seating/，2026-12-02）、日文版（/ja/seating/，2026-12-02）：同一支程式，看 <html lang> 切換文字。資料裡的關係一律存「男方／女方／共同」、主桌存「主桌」，只有顯示時翻譯 */
  const LANG = /^(en|ja)/i.test(document.documentElement.lang) ? document.documentElement.lang.slice(0, 2).toLowerCase() : "zh";
  const EN = LANG === "en", JA = LANG === "ja";
  const L = (zh, en, ja) => (JA ? ja : EN ? en : zh);
  const URL_SELF = "https://wedding.knittinghiyori.com" + L("/seating/", "/en/seating/", "/ja/seating/");
  const CREDIT = L("由編織日和・婚禮座位小工具製作 ", "Made with Knitting Hiyori Wedding Seating Planner ", "編織日和・ウェディング席次表ツールで作成 ") + URL_SELF;
  /* 同婚友好（2026-12-02）：不寫死新郎新娘。兩位新人自己填名字（S.names），畫面顯示「名字方」；
     沒填就是「新人A方／新人B方」。資料裡的代碼照舊：「男方」＝新人 A、「女方」＝新人 B（舊名單、舊範本都能讀） */
  const pname = (i) => ((S.names || [])[i] || "").trim() || L("新人" + "AB"[i], "Partner " + "AB"[i], "パートナー" + "AB"[i]);
  const sideOf = (i) => L(pname(i) + "方", pname(i) + "’s side", pname(i) + "側");
  const sideTxt = (s) => (s === "男方" ? sideOf(0) : s === "女方" ? sideOf(1) : s === "共同" ? L("共同", "Both", "共通") : s);
  const normSide = (v, names) => {
    const s = String(v || "").trim(), base = s.replace(/\s*(方|側|[’']s\s*side|side|家)$/i, "").trim().toLowerCase();
    const nm = (names || S.names || []).map((x) => String(x || "").trim().toLowerCase());
    if (base && base === nm[0]) return "男方";
    if (base && base === nm[1]) return "女方";
    if (/^(新人|partner|パートナー)?\s*[AＡ1１]$/i.test(base) || /^(男|新郎|groom)/i.test(s)) return "男方";
    if (/^(新人|partner|パートナー)?\s*[BＢ2２]$/i.test(base) || /^(女|新娘|新婦|bride)/i.test(s)) return "女方";
    return /^(共同|共通|両方|雙方|both|mutual|shared)/i.test(s) ? "共同" : s;
  };
  /* 檔案裡的新人名字：任一分頁某格寫「新人 A／Partner A／パートナー A」，右邊那格就是名字 */
  function findNames(sheets) {
    const out = ["", ""];
    Object.values(sheets).forEach((rows) => rows.forEach((r) => (r || []).forEach((c, i) => {
      const m = /^(新人|partner|パートナー)\s*([AＡ1１]|[BＢ2２])$/i.exec(String(c || "").trim()); if (!m) return;
      const k = /[AＡ1１]/.test(m[2]) ? 0 : 1, v = String(r[i + 1] == null ? "" : r[i + 1]).trim();
      if (v && !out[k] && !/^[=＝]/.test(v)) out[k] = v;
    })));
    return out[0] || out[1] ? out : null;
  }
  /* 出席（2026-12-24）：資料存「出席／不出席／待回覆」（空白當出席）。不出席的放 S.out，不排座位，匯出時留在賓客名單裡 */
  const normRsvp = (v) => {
    const s = String(v || "").trim();
    if (!s) return "";
    if (/^(不出席|不來|不克|缺席|婉拒|no|n|declined?|not\s*attending|can.?t\s*come|欠席|ご欠席|不参加)/i.test(s)) return "不出席";
    if (/^(待回覆|待回|未回覆|未回|待定|未定|不確定|保留|pending|maybe|tbd|unsure|未回答|未返信|保留中)/i.test(s)) return "待回覆";
    if (/^(出席|會來|要來|參加|yes|y|attending|attend|coming|accepted?|ご出席|参加)/i.test(s)) return "出席";
    return "待回覆";
  };
  const rsvpTxt = (r) => (r === "出席" ? L("出席", "Yes", "出席") : r === "不出席" ? L("不出席", "No", "欠席") : r === "待回覆" ? L("待回覆", "Pending", "未回答") : "");
  const noDiet = (d) => !d || /^(葷|通常|なし|regular|standard|none|no)$/i.test(String(d).trim());
  const DBG = /[?]hy_debug=1/.test(location.search);
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[<>"']/g, (c) => ({ "<": "\x26lt;", ">": "\x26gt;", '"': "\x26quot;", "'": "\x26#39;" }[c])).replace(/\x26(?!lt;|gt;|quot;|#39;)/g, "\x26amp;");
  const uid = (() => { let n = 0; return (p) => p + Date.now().toString(36) + (n++).toString(36); })();
  const collator = new Intl.Collator(EN ? "en" : JA ? "ja" : "zh-Hant-TW-u-co-stroke");

  /* ── GA4：只送固定代碼與數字，不送名字（core §3-1 第 4 條） ── */
  let started = false, resulted = false;
  function track(name, params) {
    try {
      const p = Object.assign({ tool_id: "wedding_seating" }, params || {});
      if (DBG) console.log("[hy-wedding]", name, p);
      if (typeof gtag === "function") gtag("event", name, p);
    } catch (e) { /* 追蹤壞掉不影響工具 */ }
  }
  function touch() { if (started) return; started = true; track("tool_start", { entry_point: hadSaved ? "saved" : "direct" }); }

  /* ── 狀態與儲存 ── */
  function blank() { return { seats: 10, main: true, mainSeats: 12, tables: [], guests: [], names: ["", ""], out: [], extraCols: [] }; }
  let S = blank(), hadSaved = false;
  try { const raw = localStorage.getItem(KEY); if (raw) { S = Object.assign(blank(), JSON.parse(raw)); hadSaved = S.guests.length > 0; } } catch (e) { S = blank(); }
  function save() { if (S.demo) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 私密瀏覽等情況存不了，工具照常可用 */ } }

  /* 範例名單：第一次來（沒有存過名單）先看排好的樣子；不存、不算 tool_result；上傳或手動加就換掉 */
  const DEMO = JA ? [
    ["陽向の両親", 2, "男方", "家族", "主桌"], ["陽向の祖母", 1, "男方", "家族", "主桌"], ["蒼の両親", 2, "女方", "家族", "主桌", "", "", 0, "ベジタリアン"], ["蒼の祖父母", 2, "女方", "家族", "主桌"],
    ["伯父さん一家", 4, "男方", "親戚"], ["叔母さん一家", 3, "男方", "親戚", "", "", "", 1], ["健太", 1, "男方", "大学の友人"], ["翔太＋彼女", 2, "男方", "大学の友人"], ["大輔", 1, "男方", "大学の友人"],
    ["田中部長", 1, "男方", "会社の同僚"], ["佐藤さん", 1, "男方", "会社の同僚"], ["鈴木さん", 1, "男方", "会社の同僚"],
    ["母方の伯父一家", 4, "女方", "親戚", "", "", "", 1], ["叔母さん夫婦", 2, "女方", "親戚"], ["美咲", 1, "女方", "大学の友人", "", "", "", 0, "ベジタリアン"], ["由美＋彼氏", 2, "女方", "大学の友人", "", "", "彩"], ["彩", 1, "女方", "大学の友人"],
    ["真由美", 1, "女方", "前の職場"], ["香織", 1, "女方", "前の職場"], ["恵＋夫", 2, "女方", "前の職場"], ["拓也", 1, "共同", "大学院の友人"], ["陽菜", 1, "共同", "大学院の友人"],
  ] : EN ? [
    ["Taylor's parents", 2, "男方", "Family", "主桌"], ["Grandma Rose", 1, "男方", "Family", "主桌"], ["Jordan's parents", 2, "女方", "Family", "主桌", "", "", 0, "Vegetarian"], ["Grandpa & Grandma Lee", 2, "女方", "Family", "主桌"],
    ["Uncle Mike's family", 4, "男方", "Relatives"], ["Aunt Susan's family", 3, "男方", "Relatives", "", "", "", 1], ["Jake", 1, "男方", "College friends"], ["Ryan + girlfriend", 2, "男方", "College friends"], ["Tom", 1, "男方", "College friends"],
    ["Mr. Davis", 1, "男方", "Coworkers"], ["Emily", 1, "男方", "Coworkers"], ["Kevin", 1, "男方", "Coworkers"],
    ["Uncle Dan's family", 4, "女方", "Relatives", "", "", "", 1], ["Aunt Kate + Paul", 2, "女方", "Relatives"], ["Sophie", 1, "女方", "College friends", "", "", "", 0, "Vegetarian"], ["Chloe + boyfriend", 2, "女方", "College friends", "", "", "Megan"], ["Megan", 1, "女方", "College friends"],
    ["Hannah", 1, "女方", "Old job"], ["Grace", 1, "女方", "Old job"], ["Lily + husband", 2, "女方", "Old job"], ["Alex", 1, "共同", "Grad school"], ["Sam", 1, "共同", "Grad school"],
  ] : [
    ["宇晴爸媽", 2, "男方", "家人", "主桌"], ["宇晴奶奶", 1, "男方", "家人", "主桌"], ["品妤爸媽", 2, "女方", "家人", "主桌", "", "", 0, "素"], ["品妤外公外婆", 2, "女方", "家人", "主桌"],
    ["大伯一家", 4, "男方", "親戚"], ["姑姑一家", 3, "男方", "親戚", "", "", "", 1], ["阿翔", 1, "男方", "大學同學"], ["小凱＋女友", 2, "男方", "大學同學"], ["志明", 1, "男方", "大學同學"],
    ["王經理", 1, "男方", "公司同事"], ["佳玲", 1, "男方", "公司同事"], ["俊豪", 1, "男方", "公司同事"],
    ["舅舅一家", 4, "女方", "親戚", "", "", "", 1], ["小阿姨＋姨丈", 2, "女方", "親戚"], ["小美", 1, "女方", "大學同學", "", "", "", 0, "素"], ["怡君＋男友", 2, "女方", "大學同學", "", "", "婷婷"], ["婷婷", 1, "女方", "大學同學"],
    ["雅文", 1, "女方", "前公司"], ["淑芬", 1, "女方", "前公司"], ["佩珊＋老公", 2, "女方", "前公司"], ["阿哲", 1, "共同", "研究所同學"], ["小安", 1, "共同", "研究所同學"],
  ];
  const DEMO_NAMES = L(["宇晴", "品妤"], ["Taylor", "Jordan"], ["陽向", "蒼"]);
  function demo() {
    const mine = S.namesSet ? S.names : null;
    S = blank(); S.demo = true; S.names = mine || DEMO_NAMES.slice(); if (mine) S.namesSet = true;
    S.guests = DEMO.map(([name, n, side, group, fix, tog, avoid, kids, diet]) => ({ id: uid("g"), name, n, side, group, fix: fix || "", tog: tog || "", avoid: avoid ? [nameKey(avoid)] : [], kids: kids || 0, diet: diet || "", note: "", t: null }));
    buildTables(4, 10, true, 12); autoSeat();
  }
  function leaveDemo() { if (!S.demo) return; const keep = { seats: S.seats, main: S.main, mainSeats: S.mainSeats, noDemo: true, names: S.namesSet ? S.names : ["", ""], namesSet: !!S.namesSet }; S = Object.assign(blank(), keep); }

  const total = (gs) => (gs || S.guests).reduce((a, g) => a + g.n, 0);
  const tableOf = (id) => S.tables.find((t) => t.id === id);
  const label = (t) => (t.no === "主桌" ? (t.name || L("主桌", "Head table", "メインテーブル")) : L("第 " + t.no + " 桌", "Table " + t.no, "テーブル " + t.no) + (t.name ? L("・", " · ", "・") + t.name : ""));
  const inTable = (t) => S.guests.filter((g) => g.t === t.id);
  const nameKey = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();

  function buildTables(count, seats, main, mainSeats, named) {
    const old = S.tables;
    const list = [];
    if (main) list.push({ id: (old.find((t) => t.no === "主桌") || {}).id || uid("t"), no: "主桌", name: (named || {})["主桌"] || "", seats: mainSeats });
    for (let i = 1; i <= count; i++) {
      const prev = old.find((t) => t.no === String(i));
      list.push({ id: prev ? prev.id : uid("t"), no: String(i), name: prev ? prev.name : "", seats });
    }
    S.tables = list;
    const ids = new Set(list.map((t) => t.id));
    S.guests.forEach((g) => { if (g.t && !ids.has(g.t)) g.t = null; });
  }
  function suggest() {
    /* 一家人不拆開坐，每桌常會空一兩位，所以預留約一成空位；主桌只扣掉指定主桌的人 */
    const mainN = S.main ? Math.min(S.mainSeats, total(S.guests.filter((g) => g.fix === "主桌"))) : 0;
    return Math.max(1, Math.ceil(Math.max(total() - mainN, 0) / Math.max(S.seats * 0.9, 1)));
  }

  /* ── 自動排桌 ──
     1. 指定桌先放；2.「要同桌」同代號的併成一組；3. 依關係＋群組成一群，大群先排；
     4. 每組挑桌：同群組的桌 → 群還很多就開空桌 → 同關係、剩最少空位的桌 → 空桌 → 任何放得下的桌；
     5.「不要同桌」的不會放在一起；放不下的留在「還沒排」。主桌只放指定主桌的人。 */
  function autoSeat() {
    const byNo = {}; S.tables.forEach((t) => { byNo[t.no] = t; });
    const free = (t) => t.seats - inTable(t).reduce((a, g) => a + g.n, 0);
    const clash = (t, unit) => {
      const here = inTable(t);
      return unit.some((g) => here.some((h) => g.avoid.includes(nameKey(h.name)) || h.avoid.includes(nameKey(g.name))));
    };
    S.guests.forEach((g) => { g.t = null; });
    S.guests.forEach((g) => { const t = g.fix ? byNo[g.fix] : null; if (t) g.t = t.id; });
    const rest = S.guests.filter((g) => !g.t);
    const units = [], byTog = {};
    rest.forEach((g) => {
      if (g.tog) { if (!byTog[g.tog]) { byTog[g.tog] = []; units.push(byTog[g.tog]); } byTog[g.tog].push(g); }
      else units.push([g]);
    });
    const splitUnits = [];
    units.forEach((u) => {
      const size = total(u), max = Math.max(...S.tables.filter((t) => t.no !== "主桌").map((t) => t.seats), 0);
      if (size <= max || u.length === 1) { splitUnits.push(u); return; }
      let cur = [], n = 0; u.forEach((g) => { if (n + g.n > max) { splitUnits.push(cur); cur = []; n = 0; } cur.push(g); n += g.n; }); if (cur.length) splitUnits.push(cur);
    });
    const side = (u) => u[0].side || "", grp = (u) => u[0].group || "";
    const clusters = {};
    splitUnits.forEach((u) => { const k = side(u) + "|" + grp(u); (clusters[k] = clusters[k] || []).push(u); });
    const order = { "男方": 0, "女方": 1, "共同": 2, "": 3 };
    const keys = Object.keys(clusters).sort((a, b) => (order[a.split("|")[0]] ?? 3) - (order[b.split("|")[0]] ?? 3) || total(clusters[b].flat()) - total(clusters[a].flat()));
    const open = S.tables.filter((t) => t.no !== "主桌");
    keys.forEach((k) => {
      const us = clusters[k].sort((a, b) => total(b) - total(a));
      let left = total(us.flat());
      us.forEach((u) => {
        const size = total(u);
        const ok = open.filter((t) => free(t) >= size && !clash(t, u));
        const has = (t, f) => inTable(t).some(f);
        const pickBest = (list) => list.sort((a, b) => free(a) - free(b))[0];
        const empty = ok.filter((t) => !inTable(t).length);
        let t = grp(u) ? pickBest(ok.filter((t) => has(t, (g) => g.group === grp(u) && g.side === side(u)))) : null;
        if (!t && left >= (open[0] ? open[0].seats / 2 : 5) && empty.length) t = empty[0];
        if (!t) t = pickBest(ok.filter((t) => inTable(t).length && has(t, (g) => g.side === side(u))));
        if (!t && empty.length) t = empty[0];
        if (!t) t = pickBest(ok);
        if (t) u.forEach((g) => { g.t = t.id; });
        left -= size;
      });
    });
    save();
  }

  /* 不要同桌：存在 g.avoid（對方名字的 nameKey）；任一邊有寫就算 */
  function pairs() {
    const byKey = {}, out = [], seen = new Set();
    S.guests.forEach((g) => { byKey[nameKey(g.name)] = byKey[nameKey(g.name)] || g; });
    S.guests.forEach((g) => g.avoid.forEach((a) => {
      const h = byKey[a], k = h ? [g.id, h.id].sort().join("|") : g.id + "|?" + a;
      if (h === g || seen.has(k)) return; seen.add(k); out.push({ a: g, b: h || null, raw: a });
    }));
    return out;
  }
  function unpair(g, h, raw) {
    g.avoid = g.avoid.filter((x) => x !== (h ? nameKey(h.name) : raw));
    if (h) h.avoid = h.avoid.filter((x) => x !== nameKey(g.name));
  }

  function warnings() {
    const out = [];
    S.tables.forEach((t) => {
      const here = inTable(t), n = total(here);
      if (n > t.seats) out.push(L(label(t) + " 坐了 " + n + " 位，超過 " + t.seats + " 個座位。", label(t) + " has " + n + " guests but only " + t.seats + " seats.", label(t) + "：" + n + " 名が座っていて、" + t.seats + " 席を超えています。"));
      const seen = new Set();
      here.forEach((g) => here.forEach((h) => {
        const k = [g.id, h.id].sort().join("|");
        if (g !== h && !seen.has(k) && (g.avoid.includes(nameKey(h.name)) || h.avoid.includes(nameKey(g.name)))) { seen.add(k); out.push(L(label(t) + "：" + g.name + " 和 " + h.name + " 標了不要同桌。", label(t) + ": " + g.name + " and " + h.name + " should not sit together.", label(t) + "：" + g.name + " と " + h.name + " は別テーブルの指定です。")); }
      }));
    });
    const wait = S.guests.filter((g) => !g.t);
    if (wait.length && S.tables.length) out.push(L("還有 " + wait.length + " 組（" + total(wait) + " 位）沒排到桌，可以加桌或手動放。", wait.length + " parties (" + total(wait) + " guests) are not seated yet. Add tables or place them by hand.", "まだ " + wait.length + " 組（" + total(wait) + " 名）の席が決まっていません。テーブルを増やすか、手動で配置してください。"));
    return out;
  }

  /* ── 讀 Excel／CSV ── */
  const ALIAS = {
    name: ["姓名", "名字", "賓客", "賓客姓名", "name", "guest", "guestname", "名前", "氏名"], n: ["人數", "位數", "人", "count", "guests", "people", "partysize", "人数"], side: ["關係", "男女方", "side", "関係"],
    group: ["群組", "分組", "group", "グループ"], fix: ["指定桌", "指定桌號", "fixedtable", "指定テーブル"], seat: ["排到的桌", "座位桌", "table", "assignedtable", "割り当てテーブル"], tog: ["要同桌", "together", "sitwith", "同じテーブル"],
    rsvp: ["出席", "出席回覆", "是否出席", "出欠", "出欠席", "rsvp", "attending", "attendance"],
    avoid: ["不要同桌", "avoid", "dontsitwith", "別テーブル"], kids: ["兒童椅", "kids", "highchairs", "highchair", "子ども用椅子"], diet: ["飲食", "素食", "diet", "食事"], note: ["備註", "note", "notes", "メモ", "備考"],
  };
  const norm = (h) => String(h || "").replace(/[（(].*?[)）]/g, "").replace(/[\s＊*]/g, "").toLowerCase();
  function headerMap(row) {
    const m = {};
    row.forEach((h, i) => { const k = norm(h); Object.keys(ALIAS).forEach((f) => { if (m[f] == null && ALIAS[f].some((a) => norm(a) === k)) m[f] = i; }); });
    return m;
  }
  const toNo = (v) => { const raw = String(v || "").trim(); if (/^主桌?$|^(head|main)(\s*table)?$|^メイン(テーブル)?$/i.test(raw)) return "主桌"; const s = raw.replace(/^第\s*/, "").replace(/\s*桌$/, "").replace(/^(table|テーブル)\s*/i, "").replace(/\s*(番)?(テーブル|卓)$/, ""); return s ? (/^\d+$/.test(s) ? String(+s) : s) : ""; };
  const splitRaw = (v) => String(v || "").split(/[、,，;；\/／\n]+/).map((x) => x.trim()).filter(Boolean);
  const splitNames = (v) => splitRaw(v).map(nameKey).filter(Boolean);

  function readRows(sheets) {
    const rep = { errors: [], warns: [], guests: [], out: [], extra: [], tables: null, names: findNames(sheets) };
    const names = Object.keys(sheets);
    let gName = names.find((n) => /賓客|名單|guest|ゲスト/i.test(n)), head = -1, map = null;
    const tryFind = (rows) => { for (let i = 0; i < Math.min(rows.length, 6); i++) { const m = headerMap(rows[i]); if (m.name != null) return [i, m]; } return [-1, null]; };
    if (gName) [head, map] = tryFind(sheets[gName]);
    if (head < 0) for (const n of names) { [head, map] = tryFind(sheets[n]); if (head >= 0) { gName = n; break; } }
    if (head < 0) { rep.errors.push(L("找不到「姓名」欄。請用範本，第一列的欄位名稱不要改。", "Could not find the \"Name\" column. Please use the template and keep the headers in the first row.", "「名前」の列が見つかりません。テンプレートを使い、1 行目の見出しは変えないでください。")); return rep; }
    /* 自己加的欄位（電話、地址、禮金⋯⋯）：照原樣記下來，匯出時放回去（2026-12-24） */
    const used = new Set(Object.values(map)), xcols = [];
    (sheets[gName][head] || []).forEach((h, i) => { const t = String(h == null ? "" : h).trim(); if (t && !used.has(i) && xcols.length < 20 && !xcols.some((c) => c.h === t)) xcols.push({ i, h: t }); });
    rep.extra = xcols.map((c) => c.h);
    const seen = {};
    sheets[gName].slice(head + 1).forEach((r, i) => {
      const row = head + i + 2, get = (f) => (map[f] == null ? "" : String(r[map[f]] == null ? "" : r[map[f]]).trim());
      const name = get("name");
      if (!name || /^範例[：:]|^例[：:]|^example\s*[:：]/i.test(name) || /^[＝=]/.test(name)) return;
      const nRaw = get("n").replace(/[位人名]$|\s*(guests?|people|pax)$/i, "");
      let n = 1;
      if (nRaw) { if (!/^\d+(\.0+)?$/.test(nRaw)) { rep.errors.push(L("第 " + row + " 列（" + name + "）：人數「" + nRaw + "」不是數字。", "Row " + row + " (" + name + "): count \"" + nRaw + "\" is not a number.", row + " 行目（" + name + "）：人数「" + nRaw + "」が数字ではありません。")); return; } n = Math.round(+nRaw); }
      if (n < 1) { rep.errors.push(L("第 " + row + " 列（" + name + "）：人數要 1 以上。", "Row " + row + " (" + name + "): count must be 1 or more.", row + " 行目（" + name + "）：人数は 1 以上にしてください。")); return; }
      const kids = parseInt(get("kids"), 10) || 0;
      const g = { id: uid("g"), name, n, side: normSide(get("side"), rep.names), group: get("group"), fix: toNo(get("fix")), seatNo: toNo(get("seat")), tog: get("tog"), avoid: splitNames(get("avoid")), avoidRaw: splitRaw(get("avoid")), kids, diet: get("diet"), note: get("note"), rsvp: normRsvp(get("rsvp")), t: null };
      const x = {}; xcols.forEach((c) => { const v = String(r[c.i] == null ? "" : r[c.i]).trim(); if (v) x[c.h] = v; }); if (Object.keys(x).length) g.x = x;
      const k = nameKey(name);
      if (seen[k]) rep.warns.push(L("第 " + row + " 列：「" + name + "」和第 " + seen[k] + " 列重複了（兩筆都會匯入）。", "Row " + row + ": \"" + name + "\" also appears in row " + seen[k] + " (both will be imported).", row + " 行目：「" + name + "」は " + seen[k] + " 行目と重複しています（両方とも読み込みます）。"));
      else seen[k] = row;
      if (g.rsvp === "不出席") { g.avoidRaw = []; rep.out.push(g); } else rep.guests.push(g);
    });
    const all = new Set(rep.guests.concat(rep.out).map((g) => nameKey(g.name)));
    rep.guests.forEach((g) => g.avoidRaw.splice(0).forEach((a) => { if (!all.has(nameKey(a))) rep.warns.push(L("「" + g.name + "」的不要同桌寫了「" + a + "」，名單裡找不到這個名字。", "\"" + g.name + "\" has \"" + a + "\" under Avoid, but that name is not on the list.", "「" + g.name + "」の別テーブルに「" + a + "」とありますが、リストにその名前がありません。")); }));
    const tName = names.find((n) => /桌次|^tables?$|テーブル設定/i.test(n));
    if (tName) {
      const rows = sheets[tName];
      let h = -1, m = {};
      for (let i = 0; i < Math.min(rows.length, 4); i++) { const r = rows[i].map(norm), at = (...a) => r.findIndex((x) => a.includes(x)); if (at("桌號", "tableno", "table", "テーブル番号") >= 0) { h = i; m = { no: at("桌號", "tableno", "table", "テーブル番号"), name: at("桌名", "tablename", "name", "テーブル名"), seats: at("座位數", "seats", "席数") }; break; } }
      if (h >= 0) {
        const ts = [];
        rows.slice(h + 1).forEach((r, i) => {
          const no = toNo(r[m.no]); if (!no || /^[（(]|^範例|^例[：:]|^example/i.test(no)) return;
          const seats = parseInt(r[m.seats], 10);
          if (!(seats > 0)) { rep.warns.push(L("桌次設定第 " + (h + i + 2) + " 列：座位數空白，先用每桌 " + S.seats + " 位。", "Tables row " + (h + i + 2) + ": seats is blank, using " + S.seats + " per table.", "テーブル設定 " + (h + i + 2) + " 行目：席数が空欄なので、1 テーブル " + S.seats + " 席にします。")); }
          ts.push({ id: uid("t"), no, name: m.name >= 0 ? String(r[m.name] || "").trim() : "", seats: seats > 0 ? seats : S.seats });
        });
        if (ts.length) rep.tables = ts;
      }
    }
    if (!rep.guests.length) rep.errors.push(rep.out.length ? L("名單裡的人都標了不出席，沒有要排座位的客人。", "Everyone on the list is marked as not attending, so there is no one to seat.", "リストの全員が欠席になっていて、配席するゲストがいません。") : L("名單裡沒有客人（灰色的範例列會自動略過）。", "No guests found (the grey example rows are skipped).", "ゲストが見つかりません（グレーの例の行は読み飛ばします）。"));
    const seats = (rep.tables || []).reduce((a, t) => a + t.seats, 0), n = total(rep.guests);
    if (rep.tables && n > seats) {
      const each = (rep.tables.find((t) => t.no !== "主桌") || { seats: S.seats }).seats;
      let last = Math.max(0, ...rep.tables.map((t) => parseInt(t.no, 10) || 0)), add = 0, have = seats;
      while (have < n * 1.1) { last++; add++; have += each; rep.tables.push({ id: uid("t"), no: String(last), name: "", seats: each }); }
      rep.warns.push(L("共 " + n + " 位，桌次設定只有 " + seats + " 個座位，已自動加 " + add + " 桌（每桌 " + each + " 位），可以在第 2 步調整。", n + " guests but only " + seats + " seats in Tables, so " + add + " tables (" + each + " seats each) were added. You can change this in step 2.", "全部で " + n + " 名ですが、テーブル設定は " + seats + " 席しかないので、" + add + " テーブル（各 " + each + " 席）を追加しました。ステップ 2 で変更できます。"));
    }
    return rep;
  }

  /* HYX：最小的 xlsx 讀寫（zip＋XML） */
  const HYX = (() => {
    const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c >>> 0) % 2 ? (0xEDB88320 ^ (c >>> 1)) >>> 0 : c >>> 1; t[n] = c >>> 0; } return t; })();
    const crc32 = (u8) => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = (CRC[((c ^ u8[i]) >>> 0) % 256] ^ (c >>> 8)) >>> 0; return (c ^ 0xFFFFFFFF) >>> 0; };
    async function unzip(buf) {
      const dv = new DataView(buf), u8 = new Uint8Array(buf), out = {};
      let e = buf.byteLength - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
      if (e < 0) throw new Error("zip");
      let p = dv.getUint32(e + 16, true); const cnt = dv.getUint16(e + 10, true);
      for (let i = 0; i < cnt; i++) {
        const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
        const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
        const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
        out[name] = { method, data: u8.subarray(start, start + size) };
        p += 46 + nl + xl + cl;
      }
      return out;
    }
    async function inflate(f) {
      if (f.method === 0) return f.data;
      if (typeof DecompressionStream === "undefined") throw new Error("old");
      const s = new Blob([f.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new Uint8Array(await new Response(s).arrayBuffer());
    }
    const xml = (u8) => new DOMParser().parseFromString(new TextDecoder().decode(u8), "application/xml");
    const tags = (node, t) => [...node.getElementsByTagNameNS("*", t)];
    const col = (ref) => { let n = 0; for (const ch of ref.replace(/\d+/g, "")) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
    async function read(buf) {
      const z = await unzip(buf), get = async (n) => (z[n] ? xml(await inflate(z[n])) : null);
      const wb = await get("xl/workbook.xml"); if (!wb) throw new Error("xlsx");
      const rels = {}, rx = await get("xl/_rels/workbook.xml.rels");
      if (rx) tags(rx, "Relationship").forEach((r) => { rels[r.getAttribute("Id")] = r.getAttribute("Target"); });
      const sst = [], ss = await get("xl/sharedStrings.xml");
      if (ss) tags(ss, "si").forEach((si) => sst.push(tags(si, "t").map((t) => t.textContent).join("")));
      const out = {};
      for (const sh of tags(wb, "sheet")) {
        const rid = sh.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || sh.getAttribute("r:id");
        let target = rels[rid] || ""; target = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
        const doc = await get(target); if (!doc) continue;
        const rows = [];
        tags(doc, "row").forEach((r, ri) => {
          const rn = (parseInt(r.getAttribute("r"), 10) || ri + 1) - 1, arr = (rows[rn] = rows[rn] || []);
          tags(r, "c").forEach((c, ci) => {
            const ref = c.getAttribute("r"), i = ref ? col(ref) : ci, t = c.getAttribute("t"), v = tags(c, "v")[0];
            let val = "";
            if (t === "s") val = v ? sst[+v.textContent] || "" : "";
            else if (t === "inlineStr") val = tags(c, "t").map((x) => x.textContent).join("");
            else if (t === "b") val = v ? (v.textContent === "1" ? "TRUE" : "FALSE") : "";
            else val = v ? v.textContent : "";
            arr[i] = val;
          });
        });
        for (let i = 0; i < rows.length; i++) rows[i] = rows[i] || [];
        out[sh.getAttribute("name")] = rows;
      }
      return out;
    }
    const X = (s) => String(s == null ? "" : s).replace(/\x26/g, "\x26amp;").replace(/</g, "\x26lt;").replace(/>/g, "\x26gt;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
    const letter = (i) => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
    function sheetXml(rows, widths) {
      const cols = widths ? "<cols>" + widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join("") + "</cols>" : "";
      const body = rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, ci) => {
        if (v === "" || v == null) return "";
        const ref = letter(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : "";
        return typeof v === "number" ? '<c r="' + ref + '"' + st + "><v>" + v + "</v></c>" : '<c r="' + ref + '" t="inlineStr"' + st + "><is><t xml:space=\"preserve\">" + X(v) + "</t></is></c>";
      }).join("") + "</row>").join("");
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' + cols + "<sheetData>" + body + "</sheetData></worksheet>";
    }
    function write(sheets) {
      const enc = new TextEncoder(), files = [];
      const add = (name, s) => files.push({ name: enc.encode(name), data: enc.encode(s) });
      const ns = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
      add("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("") + "</Types>");
      add("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships ' + ns + '><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
      add("xl/workbook.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => '<sheet name="' + X(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join("") + "</sheets></workbook>");
      add("xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships ' + ns + ">" + sheets.map((s, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join("") + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
      add("xl/styles.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="12"/><name val="Calibri"/></font><font><b/><sz val="12"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF6D5DC"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
      sheets.forEach((s, i) => add("xl/worksheets/sheet" + (i + 1) + ".xml", sheetXml(s.rows, s.widths)));
      const parts = [], central = []; let off = 0;
      files.forEach((f) => {
        const crc = crc32(f.data), h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
        h.setUint32(14, crc, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, f.name.length, true);
        const c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
        c.setUint32(16, crc, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, f.name.length, true); c.setUint32(42, off, true);
        parts.push(h.buffer, f.name, f.data); central.push(c.buffer, f.name);
        off += 30 + f.name.length + f.data.length;
      });
      const csize = central.reduce((a, b) => a + (b.byteLength), 0), end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
      return new Blob([...parts, ...central, end.buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    }
    return { read, write };
  })();

  function parseCsv(text) {
    text = text.replace(/^﻿/, "");
    const first = text.split("\n")[0], d = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? "\t" : ",";
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === d) { row.push(cur); cur = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
      else cur += ch;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return { "賓客名單": rows };
  }
  async function readFile(file) {
    if (file.size > 2 * 1024 * 1024) throw new Error("big");
    const buf = await file.arrayBuffer();
    if (/\.csv$|\.txt$/i.test(file.name)) {
      let text; try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder("big5").decode(buf); }
      return parseCsv(text);
    }
    return HYX.read(buf);
  }

  /* ── 畫面 ── */
  const el = {
    file: $("#s-file"), drop: $("#s-drop"), report: $("#s-report"), guests: $("#s-guests"), pool: $("#s-pool"), board: $("#s-board"), warn: $("#s-warn"),
    nameA: $("#s-name-a"), nameB: $("#s-name-b"), legend: $(".seat-legend"), sideSel: $('#s-add select[name="side"]'),
    avoidA: $("#s-avoid-a"), avoidB: $("#s-avoid-b"), avoidList: $("#s-avoid-list"), avoidN: $("#s-avoid-n"), demo: $("#s-demo"), seats: $("#s-seats"), count: $("#s-count"), main: $("#s-main"), mainSeats: $("#s-main-seats"), hint: $("#s-hint"), toast: $("#s-toast"), print: $("#s-print"),
  };
  if (!el.board) return;
  let picked = null;

  function toast(msg) { el.toast.textContent = msg; el.toast.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.toast.hidden = true; }, 2600); }

  let avoiders = new Set();
  function chip(g) {
    const tags = (avoiders.has(g.id) ? '<i class="no" title="' + L("有不要同桌的人", "Has someone to avoid", "別テーブルの指定あり") + '">🚫</i>' : "") + (!noDiet(g.diet) ? '<i title="' + L("飲食", "Diet", "食事") + '">' + esc(g.diet) + "</i>" : "") + (g.kids ? '<i title="' + L("兒童椅", "High chairs", "子ども用椅子") + '">' + L("童椅", "Chair ", "子椅子") + g.kids + "</i>" : "") + (g.rsvp === "待回覆" ? '<i class="wait" title="' + L("待回覆", "Pending", "未回答") + '">?</i>' : "");
    return '<button type="button" class="seat-chip' + (picked === g.id ? " on" : "") + (g.side === "女方" ? " b" : g.side === "男方" ? " a" : "") + '" draggable="true" data-g="' + g.id + '" title="' + esc([g.name, sideTxt(g.side), g.group, g.note].filter(Boolean).join("・")) + '"><span class="nm">' + esc(g.name) + "</span>" + (g.n > 1 ? " <b>×" + g.n + "</b>" : "") + tags + "</button>";
  }

  function renderNames() {
    [el.nameA, el.nameB].forEach((inp, i) => { if (inp && document.activeElement !== inp) inp.value = (S.names || [])[i] || ""; });
    if (el.legend) el.legend.innerHTML = '<span class="a">' + esc(sideOf(0)) + '</span><span class="b">' + esc(sideOf(1)) + "</span>";
    if (el.sideSel) [...el.sideSel.options].forEach((o) => { if (o.value) o.textContent = sideTxt(o.value); });
  }
  function renderGuests() {
    renderNames();
    const gs = S.guests;
    el.demo.hidden = !S.demo;
    const outs = S.out || [], waitN = total(gs.filter((g) => g.rsvp === "待回覆"));
    if (!gs.length) { el.guests.innerHTML = '<p class="seat-empty">' + L("還沒有名單。下載範本填好上傳，或在上面手動加一組。", "No guests yet. Fill in the template and upload it, or add a party above.", "まだゲストがいません。テンプレートに記入してアップロードするか、上で 1 組ずつ追加してください。") + "</p>"; return; }
    const by = (s) => total(gs.filter((g) => (g.side || "") === s));
    const sum = L("共 " + gs.length + " 組、<b>" + total() + "</b> 位", gs.length + " parties, <b>" + total() + "</b> guests", "全 " + gs.length + " 組・<b>" + total() + "</b> 名") + ["男方", "女方", "共同"].filter((s) => by(s)).map((s) => L("｜", " | ", "｜") + sideTxt(s) + " " + by(s)).join("") + (by("") ? L("｜未分 ", " | No side ", "｜未設定 ") + by("") : "") + (waitN ? L("｜待回覆 ", " | Pending ", "｜未回答 ") + waitN : "") + (outs.length ? L("（另有不出席 " + total(outs) + " 位，不排座位）", " (plus " + total(outs) + " not attending, not seated)", "（ほかに欠席 " + total(outs) + " 名、配席なし）") : "");
    const wasOpen = !!(el.guests.querySelector(".seat-list") || {}).open;
    el.guests.innerHTML = '<p class="seat-sum">' + sum + '</p><details class="seat-list"' + (wasOpen ? " open" : "") + '><summary>' + L("看完整名單", "See full list", "リストをすべて見る") + '</summary><div class="seat-tbl"><table><thead><tr>' + L(["姓名", "人數", "出席", "關係", "群組", "刪除"], ["Name", "Count", "RSVP", "Side", "Group", "Delete"], ["名前", "人数", "出欠", "関係", "グループ", "削除"]).map((x) => "<th>" + x + "</th>").join("") + "</tr></thead><tbody>" +
      gs.map((g) => "<tr><td>" + esc(g.name) + "</td><td>" + g.n + "</td><td>" + esc(rsvpTxt(g.rsvp)) + "</td><td>" + esc(sideTxt(g.side)) + "</td><td>" + esc(g.group) + '</td><td><button type="button" class="seat-x" data-del="' + g.id + '" aria-label="' + L("刪除 ", "Delete ", "削除 ") + esc(g.name) + '">' + L("✕ 刪除", "✕ Delete", "✕ 削除") + "</button></td></tr>").join("") + "</tbody></table></div></details>";
  }

  function renderBoard() {
    el.seats.value = S.seats; el.main.checked = S.main; el.mainSeats.value = S.mainSeats; el.mainSeats.disabled = !S.main;
    el.count.value = S.tables.filter((t) => t.no !== "主桌").length || suggest();
    $("#s-suggest").textContent = S.guests.length ? L("（" + total() + " 位，建議 " + suggest() + " 桌）", "(" + total() + " guests, we suggest " + suggest() + " tables)", "（" + total() + " 名、おすすめは " + suggest() + " テーブル）") : "";
    const wait = S.guests.filter((g) => !g.t || !tableOf(g.t));
    el.pool.innerHTML = '<div class="seat-pool-h">' + L("還沒排（" + total(wait) + " 位）", "Not seated (" + total(wait) + ")", "未配置（" + total(wait) + " 名）") + "</div>" + (wait.length ? wait.map(chip).join("") : '<span class="seat-empty">' + L("全部排好了 ✓", "Everyone is seated ✓", "全員の席が決まりました ✓") + "</span>");
    el.board.innerHTML = S.tables.map((t) => {
      const here = inTable(t), n = total(here), over = n > t.seats;
      return '<div class="seat-table' + (over ? " over" : "") + (t.no === "主桌" ? " main" : "") + '" data-t="' + t.id + '"><div class="seat-table-h"><b>' + esc(label(t)) + '</b><span>' + n + L("／", " / ", "／") + t.seats + "</span></div>" + here.map(chip).join("") + "</div>";
    }).join("") || '<p class="seat-empty">' + L("先在第 2 步設定桌數。", "Set the number of tables in step 2 first.", "先にステップ 2 でテーブル数を設定してください。") + "</p>";
    const ws = warnings();
    el.warn.innerHTML = ws.length ? "<ul>" + ws.map((w) => "<li>" + esc(w) + "</li>").join("") + "</ul>" : "";
    const pn = (S.guests.find((g) => g.id === picked) || {}).name;
    el.hint.textContent = picked ? L("已選「" + pn + "」，點要去的桌子（點「還沒排」可以拿下來）。", "\"" + pn + "\" selected. Tap a table to move them (tap \"Not seated\" to take them off).", "「" + pn + "」を選択中。移動先のテーブルをタップしてください（「未配置」をタップすると外せます）。") : L("點一下名字，再點要去的桌子；電腦可以直接拖拉。", "Tap a name, then tap a table. On a computer you can drag and drop.", "名前をタップしてから、移動先のテーブルをタップ。パソコンならドラッグでも動かせます。");
    $("#s-export").classList.toggle("off", !S.guests.length);
  }
  function renderAvoid() {
    const ps = pairs(), opts = S.guests.slice().sort((a, b) => collator.compare(a.name, b.name)).map((g) => '<option value="' + g.id + '">' + esc(g.name) + "</option>").join("");
    const keepA = el.avoidA.value, keepB = el.avoidB.value;
    el.avoidA.innerHTML = '<option value="">' + L("選一位", "Pick a guest", "1 人目を選択") + "</option>" + opts; el.avoidB.innerHTML = '<option value="">' + L("選另一位", "Pick another", "2 人目を選択") + "</option>" + opts;
    el.avoidA.value = keepA; el.avoidB.value = keepB;
    el.avoidN.textContent = ps.length ? L("（" + ps.length + " 組）", "(" + ps.length + ")", "（" + ps.length + " 組）") : "";
    el.avoidList.innerHTML = ps.length ? ps.map((p, i) => "<li><span>" + esc(p.a.name) + " ✕ " + (p.b ? esc(p.b.name) : esc(p.raw) + L("（名單裡找不到）", " (not on the list)", "（リストにいません）")) + '</span><button type="button" class="seat-x" data-unpair="' + i + '" aria-label="' + L("取消這組", "Remove this pair", "この組み合わせを解除") + '">' + L("✕ 取消", "✕ Remove", "✕ 解除") + "</button></li>").join("") : '<li class="seat-empty">' + L("還沒有設定。例：前任、吵過架的親戚、不熟的兩家長輩。", "Nothing yet. For example: exes, relatives who are not on speaking terms.", "まだありません。例：元恋人同士、仲の悪い親戚など。") + "</li>";
  }
  function renderBoardAll() { avoiders = new Set(); pairs().forEach((p) => { avoiders.add(p.a.id); if (p.b) avoiders.add(p.b.id); }); renderBoard(); }
  function render() { renderGuests(); renderAvoid(); renderBoardAll(); }

  function applyTables() {
    S.seats = Math.max(1, parseInt(el.seats.value, 10) || 10);
    S.main = el.main.checked; S.mainSeats = Math.max(1, parseInt(el.mainSeats.value, 10) || 12);
    buildTables(Math.max(1, Math.min(200, parseInt(el.count.value, 10) || 1)), S.seats, S.main, S.mainSeats);
    save(); render();
  }

  function doAuto() {
    if (!S.guests.length) { toast(L("先放名單喔", "Add your guest list first", "先にゲストリストを入れてください")); return; }
    if (!S.tables.length) { buildTables(suggest(), S.seats, S.main, S.mainSeats); }
    autoSeat(); render();
    if (!resulted && !S.demo) { resulted = true; track("tool_result", { item_count: S.tables.length }); }
    toast(L("排好了，可以再拖拉微調", "Done! Move guests around to fine-tune", "完了！ドラッグやタップで調整できます"));
  }

  function move(gid, tid) {
    const g = S.guests.find((x) => x.id === gid); if (!g) return;
    g.t = tid || null; picked = null; save(); renderBoard();
  }

  /* 匯入 */
  async function onFile(file) {
    if (!file) return;
    touch();
    el.report.hidden = false; el.report.innerHTML = "<p>" + L("讀取中⋯⋯", "Reading…", "読み込み中…") + "</p>";
    let rep;
    try { rep = readRows(await readFile(file)); }
    catch (e) {
      const why = e.message === "big" ? L("檔案超過 2 MB，請確認是不是選錯檔案。", "The file is over 2 MB. Please check you picked the right file.", "ファイルが 2 MB を超えています。選んだファイルを確認してください。") : e.message === "old" ? L("這個瀏覽器太舊，讀不了 Excel。請更新瀏覽器，或把檔案另存成 CSV 再上傳。", "This browser is too old to read Excel files. Please update it, or save the file as CSV and upload that.", "このブラウザは古いため Excel を読めません。ブラウザを更新するか、CSV で保存してアップロードしてください。") : L("讀不了這個檔案。請上傳 .xlsx 或 .csv（Numbers、Google 試算表都可以匯出成這兩種）。", "Could not read this file. Please upload .xlsx or .csv (Numbers and Google Sheets can export both).", "このファイルは読めません。.xlsx か .csv をアップロードしてください（Numbers や Google スプレッドシートからも書き出せます）。");
      el.report.innerHTML = '<div class="seat-rep err"><b>❌ ' + why + "</b></div>"; track("seat_import", { result: "error", item_count: 0 }); return;
    }
    const n = total(rep.guests);
    let h = '<div class="seat-rep' + (rep.errors.length ? " err" : "") + '">';
    if (rep.errors.length) h += "<b>❌ " + L("有 " + rep.errors.length + " 個地方要先在 Excel 改好，再重新上傳：", rep.errors.length + " thing(s) to fix in the spreadsheet before uploading again:", "Excel で " + rep.errors.length + " か所を直してから、もう一度アップロードしてください：") + "</b><ul>" + rep.errors.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
    else h += "<b>✓ " + L("讀到 " + rep.guests.length + " 組、" + n + " 位" + (rep.tables ? "，桌次 " + rep.tables.length + " 桌" : ""), "Found " + rep.guests.length + " parties, " + n + " guests" + (rep.tables ? ", " + rep.tables.length + " tables" : ""), rep.guests.length + " 組・" + n + " 名" + (rep.tables ? "、テーブル " + rep.tables.length + " 卓" : "") + "を読み込みました") + "</b>" + rsvpLine(rep.guests, rep.out);
    if (rep.warns.length) h += '<p class="seat-rep-w">⚠️ ' + L("提醒（可以照樣匯入）：", "Heads-up (you can still import):", "お知らせ（このまま読み込めます）：") + "</p><ul>" + rep.warns.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
    if (!rep.errors.length) h += '<div class="seat-acts">' + (S.guests.length && !S.demo ? '<button type="button" class="pill" data-imp="replace">' + L("取代目前名單", "Replace current list", "今のリストと置き換える") + '</button><button type="button" class="pill ghost" data-imp="append">' + L("加在目前名單後面", "Add to current list", "今のリストに追加する") + "</button>" : '<button type="button" class="pill" data-imp="replace">' + L("匯入並自動排桌", "Import and auto-seat", "読み込んで自動配席") + ' <span class="arr">→</span></button>') + "</div>";
    el.report.innerHTML = h + "</div>";
    el.report.onclick = (e) => {
      const b = e.target.closest("[data-imp]"); if (!b) return;
      importRep(rep, b.dataset.imp);
      el.report.hidden = true; el.report.innerHTML = "";
    };
    track("seat_import", { result: rep.errors.length ? "error" : rep.warns.length ? "warning" : "ok", item_count: rep.guests.length });
  }

  function rsvpLine(gs, out) {
    const wait = gs.filter((g) => g.rsvp === "待回覆");
    const bits = [];
    if (wait.length) bits.push(L("其中 " + wait.length + " 組（" + total(wait) + " 位）待回覆，先排進座位，名字旁邊有「?」", wait.length + " parties (" + total(wait) + " guests) are pending; they are seated for now and marked with \"?\"", "うち " + wait.length + " 組（" + total(wait) + " 名）は未回答です。いったん配席し、名前に「?」を付けます"));
    if (out.length) bits.push(L("不出席 " + out.length + " 組（" + total(out) + " 位）不排座位，下載 Excel 時會留在賓客名單裡", out.length + " parties (" + total(out) + " guests) are not attending; they are not seated but stay on the guest list when you download Excel", "欠席 " + out.length + " 組（" + total(out) + " 名）は配席しません。Excel をダウンロードするとゲストリストに残ります"));
    return bits.length ? '<p class="seat-rep-r">' + bits.map(esc).join("<br>") + "</p>" : "";
  }

  function importRep(rep, mode) {
    let skipped = 0;
    if (S.demo) { leaveDemo(); mode = "replace"; }
    if (rep.names && (mode === "replace" || !S.namesSet)) { S.names = rep.names; S.namesSet = true; }
    if (mode === "replace") { S.guests = rep.guests; S.out = rep.out; S.extraCols = rep.extra; if (rep.tables) S.tables = rep.tables; }
    else {
      const have = new Set(S.guests.concat(S.out || []).map((g) => nameKey(g.name)));
      rep.guests.forEach((g) => { if (have.has(nameKey(g.name))) skipped++; else S.guests.push(g); });
      S.out = (S.out || []).concat(rep.out.filter((g) => !have.has(nameKey(g.name))));
      S.extraCols = (S.extraCols || []).concat(rep.extra.filter((h) => !(S.extraCols || []).includes(h)));
    }
    if (rep.tables) { const m = rep.tables.find((t) => t.no === "主桌"); S.main = !!m; if (m) S.mainSeats = m.seats; const o = rep.tables.find((t) => t.no !== "主桌"); if (o) S.seats = o.seats; }
    if (!S.tables.length || (mode === "replace" && !rep.tables)) buildTables(suggest(), S.seats, S.main, S.mainSeats);
    const byNo = {}; S.tables.forEach((t) => { byNo[t.no] = t; });
    const placed = rep.guests.filter((g) => g.seatNo && byNo[g.seatNo]);
    placed.forEach((g) => { g.t = byNo[g.seatNo].id; });
    rep.guests.concat(rep.out).forEach((g) => { delete g.seatNo; delete g.avoidRaw; });
    if (placed.length) { save(); render(); toast(L("已照檔案裡的桌號放好" + (skipped ? "，同名的 " + skipped + " 組沒有重複加入" : ""), "Seated by the tables in your file" + (skipped ? "; " + skipped + " duplicate name(s) skipped" : ""), "ファイルのテーブル番号どおりに配置しました" + (skipped ? "（同じ名前の " + skipped + " 組は追加していません）" : ""))); }
    else { doAuto(); if (skipped) toast(L("排好了；同名的 " + skipped + " 組沒有重複加入", "Done; " + skipped + " duplicate name(s) skipped", "完了しました（同じ名前の " + skipped + " 組は追加していません）")); }
    $("#s-board-card").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* 匯出 */
  function seatName(g) { const t = g.t ? tableOf(g.t) : null; return t ? (t.no === "主桌" ? L("主桌", "Head table", "メインテーブル") : t.no) : ""; }
  function tableRows() {
    return S.tables.map((t) => {
      const here = inTable(t), veg = here.filter((g) => !noDiet(g.diet)), kids = here.reduce((a, g) => a + (g.kids || 0), 0);
      return { t, here, n: total(here), extra: [veg.length ? veg.map((g) => g.diet + (g.n > 1 ? L("（" + g.name + "）", " (" + g.name + ")", "（" + g.name + "）") : "")).join(L("、", ", ", "、")) : "", kids ? L("兒童椅 ", "High chairs ", "子ども用椅子 ") + kids : ""].filter(Boolean).join(L("；", "; ", "；")) };
    });
  }
  function exportXlsx() {
    const T = tableRows(), stamp = new Date().toISOString().slice(0, 10);
    const SEP = L("、", ", ", "、"), WAIT = L("還沒排", "Not seated", "未配置"), fixTxt = (v) => (v === "主桌" ? L("主桌", "Head table", "メインテーブル") : v);
    const result = [L(["桌", "桌名", "人數", "座位數", "飲食與兒童椅", "賓客"], ["Table", "Table name", "Guests", "Seats", "Diet & high chairs", "Who"], ["テーブル", "テーブル名", "人数", "席数", "食事・子ども用椅子", "ゲスト"])].concat(T.map((r) => [label(r.t), r.t.name, r.n, r.t.seats, r.extra, r.here.map((g) => g.name + (g.n > 1 ? "×" + g.n : "")).join(SEP)]));
    const wait = S.guests.filter((g) => !g.t);
    if (wait.length) result.push([WAIT, "", total(wait), "", "", wait.map((g) => g.name).join(SEP)]);
    result.push([], [CREDIT]);
    const index = [L(["姓名", "人數", "桌"], ["Name", "Count", "Table"], ["名前", "人数", "テーブル"])].concat(S.guests.slice().sort((a, b) => collator.compare(a.name, b.name)).map((g) => [g.name, g.n, g.t ? label(tableOf(g.t)) : WAIT]));
    const xc = S.extraCols || [], everyone = S.guests.concat(S.out || []), nameOf = (k) => (everyone.find((h) => nameKey(h.name) === k) || { name: k }).name;
    const guests = [L(["姓名", "人數", "出席", "關係", "群組", "指定桌", "要同桌", "不要同桌", "兒童椅", "飲食", "備註"], ["Name", "Count", "RSVP", "Side", "Group", "Fixed table", "Sit with", "Avoid", "High chairs", "Diet", "Notes"], ["名前", "人数", "出欠", "関係", "グループ", "指定テーブル", "同じテーブル", "別テーブル", "子ども用椅子", "食事", "メモ"]).concat(xc, [L("排到的桌", "Assigned table", "割り当てテーブル")])]
      .concat(everyone.map((g) => [g.name, g.n, rsvpTxt(g.rsvp), sideTxt(g.side), g.group, fixTxt(g.fix), g.tog, (g.avoid || []).map(nameOf).join(SEP), g.kids || "", g.diet, g.note].concat(xc.map((h) => (g.x || {})[h] || ""), [g.rsvp === "不出席" ? "" : seatName(g)])));
    const tables = [L(["桌號", "桌名", "座位數"], ["Table no", "Table name", "Seats"], ["テーブル番号", "テーブル名", "席数"])].concat(S.tables.map((t) => [t.no === "主桌" ? L("主桌", "Head table", "メインテーブル") : +t.no || t.no, t.name, t.seats]));
    /* 新人名字放在桌次設定的 E、F 欄，下次上傳（或換裝置）會讀回來 */
    [0, 1].forEach((i) => { const r = tables[i] || (tables[i] = []); while (r.length < 4) r.push(""); r.push(L("新人 ", "Partner ", "パートナー ") + "AB"[i], ((S.names || [])[i] || "").trim()); });
    const blob = HYX.write([
      { name: L("座位結果", "Seating chart", "席次表"), rows: result, widths: [14, 12, 7, 8, 22, 70] },
      { name: L("查座位（依姓名）", "Find your seat (A-Z)", "名前で席を探す"), rows: index, widths: [22, 7, 16] },
      { name: L("賓客名單", "Guest list", "ゲストリスト"), rows: guests, widths: [22, 7, 8, 9, 14, 11, 9, 18, 11, 11, 20].concat((S.extraCols || []).map(() => 16), [14]) },
      { name: L("桌次設定", "Tables", "テーブル設定"), rows: tables, widths: [11, 16, 8, 4, 12, 16] },
    ]);
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "wedding-seating-" + stamp + ".xlsx";
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    track("export", { method: "xlsx" });
    toast(L("已下載。下次可以直接上傳這份接著排", "Downloaded. Upload this file next time to pick up where you left off", "ダウンロードしました。次回はこのファイルをアップロードすれば続きから作れます"));
  }
  function plainText() {
    const T = tableRows();
    return L("婚禮座位表（" + S.tables.length + " 桌、" + total() + " 位）", "Wedding seating chart (" + S.tables.length + " tables, " + total() + " guests)", "ウェディング席次表（" + S.tables.length + " テーブル・" + total() + " 名）") + "\n\n" + T.map((r) => label(r.t) + L("：" + r.n + " 位" + (r.extra ? "（" + r.extra + "）" : ""), ": " + r.n + " guests" + (r.extra ? " (" + r.extra + ")" : ""), "：" + r.n + " 名" + (r.extra ? "（" + r.extra + "）" : "")) + "\n" + r.here.map((g) => g.name + (g.n > 1 ? "×" + g.n : "")).join(L("、", ", ", "、"))).join("\n\n") + "\n\n" + CREDIT;
  }
  async function copyText() {
    const s = plainText();
    try { await navigator.clipboard.writeText(s); }
    catch (e) { const ta = document.createElement("textarea"); ta.value = s; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (x) { /* 不支援時就算了 */ } ta.remove(); }
    track("export", { method: "copy_text" }); toast(L("已複製，可以貼給餐廳或家人", "Copied! Paste it to your venue or family", "コピーしました。会場や家族に送れます"));
  }
  /* 列印用圓桌圖（2026-12-24）：每桌一個圓，座位點依關係上色，每組名字放在他們那幾個座位外面 */
  function roundTable(r) {
    const W = 400, H = 200, cx = 200, cy = 98, R = 40, RS = 54, RL = 72, seats = Math.max(r.t.seats, r.n, 1);
    const col = (g) => (g.side === "男方" ? "#7fa898" : g.side === "女方" ? "#e0a86c" : "#c9b8bd");
    const ang = (k) => -Math.PI / 2 + (2 * Math.PI * k) / seats;
    let k = 0, dots = "", names = "";
    r.here.forEach((g) => {
      const from = k;
      for (let j = 0; j < g.n && k < seats; j++, k++) dots += '<circle cx="' + (cx + RS * Math.cos(ang(k))).toFixed(1) + '" cy="' + (cy + RS * Math.sin(ang(k))).toFixed(1) + '" r="7" fill="' + col(g) + '"/>';
      const a = ang((from + Math.max(k - 1, from)) / 2), x = cx + RL * Math.cos(a), y = cy + RL * Math.sin(a) + 4, c = Math.cos(a);
      names += '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="' + (c > 0.3 ? "start" : c < -0.3 ? "end" : "middle") + '">' + esc(g.name) + (g.n > 1 ? " ×" + g.n : "") + (g.rsvp === "待回覆" ? " ?" : "") + "</text>";
    });
    for (; k < seats; k++) dots += '<circle cx="' + (cx + RS * Math.cos(ang(k))).toFixed(1) + '" cy="' + (cy + RS * Math.sin(ang(k))).toFixed(1) + '" r="7" fill="#fff" stroke="#bbb"/>';
    const no = r.t.no === "主桌" ? L("主桌", "Head", "メイン") : r.t.no;
    return '<div class="p-r"><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(label(r.t)) + '"><circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="#fff" stroke="#333" stroke-width="1.5"/><text class="no" x="' + cx + '" y="' + (cy + 7) + '" text-anchor="middle">' + esc(no) + "</text>" + dots + '<g class="nm">' + names + "</g></svg><b>" + esc(label(r.t)) + "</b><small>" + r.n + L("／", " / ", "／") + r.t.seats + (r.extra ? L("・", " · ", "・") + esc(r.extra) : "") + "</small></div>";
  }
  function printIt() {
    const T = tableRows();
    el.print.innerHTML = "<h1>" + L("婚禮座位表", "Wedding Seating Chart", "ウェディング席次表") + '</h1><p class="p-sum">' + L(S.tables.length + " 桌・" + total() + " 位", S.tables.length + " tables · " + total() + " guests", S.tables.length + " テーブル・" + total() + " 名") + '</p><p class="p-key"><span class="a">' + esc(sideOf(0)) + '</span><span class="b">' + esc(sideOf(1)) + '</span><span class="c">' + L("共同／未分", "Both / none", "共通・未設定") + "</span>" + (S.guests.some((g) => g.rsvp === "待回覆") ? "<span>? " + L("待回覆", "Pending", "未回答") + "</span>" : "") + '</p><div class="p-round">' + T.map(roundTable).join("") + "</div>" +
      "<h2>" + L("每桌名單", "Guests by table", "テーブルごとのリスト") + '</h2><div class="p-grid">' + T.map((r) => '<div class="p-t"><b>' + esc(label(r.t)) + "</b><small>" + r.n + L("／", " / ", "／") + r.t.seats + (r.extra ? L("・", " · ", "・") + esc(r.extra) : "") + "</small><ul>" + r.here.map((g) => "<li>" + esc(g.name) + (g.n > 1 ? " ×" + g.n : "") + "</li>").join("") + "</ul></div>").join("") + "</div>" +
      "<h2>" + L("查座位（依姓名）", "Find your seat (A-Z)", "名前で席を探す") + '</h2><ol class="p-idx">' + S.guests.slice().sort((a, b) => collator.compare(a.name, b.name)).map((g) => "<li><span>" + esc(g.name) + "</span><b>" + esc(g.t ? label(tableOf(g.t)) : L("還沒排", "Not seated", "未配置")) + "</b></li>").join("") + '</ol><p class="p-credit">' + esc(CREDIT) + "</p>";
    track("export", { method: "print" });
    window.print();
  }

  /* ── 事件 ── */
  el.file.addEventListener("change", () => { onFile(el.file.files[0]); el.file.value = ""; });
  ["dragover", "dragenter"].forEach((ev) => el.drop.addEventListener(ev, (e) => { e.preventDefault(); el.drop.classList.add("on"); }));
  ["dragleave", "drop"].forEach((ev) => el.drop.addEventListener(ev, () => el.drop.classList.remove("on")));
  el.drop.addEventListener("drop", (e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]); });

  $("#s-add").addEventListener("submit", (e) => {
    e.preventDefault(); touch();
    const f = e.target, name = f.elements.name.value.trim(); if (!name) return;
    if (S.demo) { leaveDemo(); buildTables(1, S.seats, S.main, S.mainSeats); }
    S.guests.push({ id: uid("g"), name, n: Math.max(1, parseInt(f.elements.n.value, 10) || 1), side: f.elements.side.value, group: f.elements.group.value.trim(), fix: "", tog: "", avoid: [], kids: 0, diet: "", note: "", t: null });
    f.elements.name.value = ""; f.elements.n.value = "1"; f.elements.name.focus();
    save(); render(); toast(L("加好了，排桌時按「自動排桌」或手動放", "Added. Click \"Auto-seat\" or place them by hand", "追加しました。「自動配席」を押すか、手動で配置してください"));
  });
  el.guests.addEventListener("click", (e) => {
    const b = e.target.closest("[data-del]"); if (!b) return;
    const g = S.guests.find((x) => x.id === b.dataset.del); if (!g) return;
    if (!confirm(L("確定要刪除「" + g.name + "」（" + g.n + " 位）嗎？\n刪除後要重新上傳或手動加回來。", "Delete \"" + g.name + "\" (" + g.n + (g.n > 1 ? " guests" : " guest") + ")?\nYou will need to upload or add them again.", "「" + g.name + "」（" + g.n + " 名）を削除しますか？\n削除すると、もう一度アップロードするか手動で追加し直す必要があります。"))) return;
    S.guests = S.guests.filter((x) => x.id !== g.id); save(); render(); toast(L("已刪除「" + g.name + "」", "Deleted \"" + g.name + "\"", "「" + g.name + "」を削除しました"));
  });
  [el.nameA, el.nameB].forEach((inp, i) => inp && inp.addEventListener("input", () => {
    touch(); S.names = (S.names || ["", ""]).slice(); S.names[i] = inp.value.trim(); S.namesSet = true; save(); render();
  }));
  el.main.addEventListener("change", () => { el.mainSeats.disabled = !el.main.checked; });
  $("#s-apply").addEventListener("click", () => { touch(); applyTables(); toast(L("桌次更新了", "Tables updated", "テーブルを更新しました")); });
  $("#s-auto").addEventListener("click", () => { touch(); doAuto(); });
  $("#s-avoid-add").addEventListener("click", () => {
    touch();
    const g = S.guests.find((x) => x.id === el.avoidA.value), h = S.guests.find((x) => x.id === el.avoidB.value);
    if (!g || !h) { toast(L("請選兩位", "Pick two guests", "2 人選んでください")); return; }
    if (g === h) { toast(L("請選兩位不同的人", "Pick two different guests", "別々の 2 人を選んでください")); return; }
    if (!g.avoid.includes(nameKey(h.name)) && !h.avoid.includes(nameKey(g.name))) g.avoid.push(nameKey(h.name));
    const same = g.t && g.t === h.t;
    el.avoidA.value = ""; el.avoidB.value = ""; save(); render();
    toast(same ? L("他們現在同一桌，按「自動排桌」重排，或手動換桌", "They are at the same table now. Click \"Auto-seat\" or move one of them", "今は同じテーブルです。「自動配席」で並べ直すか、手動で移動してください") : L("記下了，自動排桌時不會排在一起", "Saved. Auto-seat will keep them apart", "登録しました。自動配席で同じテーブルにしません"));
  });
  el.avoidList.addEventListener("click", (e) => {
    const b = e.target.closest("[data-unpair]"); if (!b) return;
    const p = pairs()[+b.dataset.unpair]; if (!p) return;
    const who = p.a.name + " ✕ " + (p.b ? p.b.name : p.raw);
    if (!confirm(L("確定要取消「" + who + "」嗎？\n取消後，自動排桌可能會把他們排在同一桌。", "Remove \"" + who + "\"?\nAuto-seat may then put them at the same table.", "「" + who + "」を解除しますか？\n解除すると、自動配席で同じテーブルになる可能性があります。"))) return;
    unpair(p.a, p.b, p.raw); save(); render(); toast(L("已取消「" + who + "」", "Removed \"" + who + "\"", "「" + who + "」を解除しました"));
  });
  $("#s-clear-seats").addEventListener("click", () => { S.guests.forEach((g) => { g.t = null; }); save(); renderBoard(); });

  const area = $("#s-board-card");
  area.addEventListener("click", (e) => {
    const c = e.target.closest(".seat-chip");
    if (c) { touch(); picked = picked === c.dataset.g ? null : c.dataset.g; renderBoard(); return; }
    if (!picked) return;
    const t = e.target.closest(".seat-table"); if (t) { move(picked, t.dataset.t); return; }
    if (e.target.closest("#s-pool")) move(picked, null);
  });
  area.addEventListener("dragstart", (e) => { const c = e.target.closest(".seat-chip"); if (c) { touch(); e.dataTransfer.setData("text/plain", c.dataset.g); } });
  area.addEventListener("dragover", (e) => { if (e.target.closest(".seat-table, #s-pool")) e.preventDefault(); });
  area.addEventListener("drop", (e) => {
    const gid = e.dataTransfer.getData("text/plain"); if (!gid) return;
    const t = e.target.closest(".seat-table"); e.preventDefault();
    if (t) move(gid, t.dataset.t); else if (e.target.closest("#s-pool")) move(gid, null);
  });

  $("#s-xlsx").addEventListener("click", exportXlsx);
  $("#s-copy").addEventListener("click", copyText);
  $("#s-printbtn").addEventListener("click", printIt);
  $("#s-reset").addEventListener("click", () => {
    if (!confirm(L("確定清除這台裝置上的名單和座位？清除前可以先下載座位表 Excel 備份。", "Clear the guest list and seating on this device? You can download the Excel file first as a backup.", "この端末のゲストリストと席を消しますか？消す前に Excel をダウンロードしてバックアップできます。"))) return;
    S = Object.assign(blank(), { noDemo: true }); picked = null; save(); render();
  });
  $("#s-demo-clear").addEventListener("click", () => { touch(); leaveDemo(); picked = null; buildTables(1, S.seats, S.main, S.mainSeats); save(); render(); $("#s-list-card").scrollIntoView({ behavior: "smooth", block: "start" }); });

  if (!S.guests.length && !S.noDemo) demo();
  render();
})();
