/* 婚禮座位小工具（/seating/，2026-11-30 Alison）
   名單只存在這台裝置的瀏覽器（localStorage），不上傳到任何伺服器；GA4 不送任何名字。
   Excel 讀寫是自己寫的小工具（HYX），不用外部套件：讀檔用瀏覽器內建的解壓縮，寫檔用不壓縮的 zip。 */
(() => {
  "use strict";
  const KEY = "hy-seating:v1";
  const URL_SELF = "https://wedding.knittinghiyori.com/seating/";
  const CREDIT = "由編織日和・婚禮座位小工具製作 " + URL_SELF;
  const DBG = /[?]hy_debug=1/.test(location.search);
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[<>"']/g, (c) => ({ "<": "\x26lt;", ">": "\x26gt;", '"': "\x26quot;", "'": "\x26#39;" }[c])).replace(/\x26(?!lt;|gt;|quot;|#39;)/g, "\x26amp;");
  const uid = (() => { let n = 0; return (p) => p + Date.now().toString(36) + (n++).toString(36); })();
  const collator = new Intl.Collator("zh-Hant-TW-u-co-stroke");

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
  function blank() { return { seats: 10, main: true, mainSeats: 12, tables: [], guests: [] }; }
  let S = blank(), hadSaved = false;
  try { const raw = localStorage.getItem(KEY); if (raw) { S = Object.assign(blank(), JSON.parse(raw)); hadSaved = S.guests.length > 0; } } catch (e) { S = blank(); }
  function save() { if (S.demo) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 私密瀏覽等情況存不了，工具照常可用 */ } }

  /* 範例名單：第一次來（沒有存過名單）先看排好的樣子；不存、不算 tool_result；上傳或手動加就換掉 */
  const DEMO = [
    ["新郎爸媽", 2, "男方", "家人", "主桌"], ["新郎奶奶", 1, "男方", "家人", "主桌"], ["新娘爸媽", 2, "女方", "家人", "主桌", "", "", 0, "素"], ["外公外婆", 2, "女方", "家人", "主桌"],
    ["大伯一家", 4, "男方", "親戚"], ["姑姑一家", 3, "男方", "親戚", "", "", "", 1], ["阿翔", 1, "男方", "大學同學"], ["小凱＋女友", 2, "男方", "大學同學"], ["志明", 1, "男方", "大學同學"],
    ["王經理", 1, "男方", "公司同事"], ["佳玲", 1, "男方", "公司同事"], ["俊豪", 1, "男方", "公司同事"],
    ["舅舅一家", 4, "女方", "親戚", "", "", "", 1], ["小阿姨＋姨丈", 2, "女方", "親戚"], ["小美", 1, "女方", "大學同學", "", "", "", 0, "素"], ["怡君＋男友", 2, "女方", "大學同學", "", "", "婷婷"], ["婷婷", 1, "女方", "大學同學"],
    ["雅文", 1, "女方", "前公司"], ["淑芬", 1, "女方", "前公司"], ["佩珊＋老公", 2, "女方", "前公司"], ["阿哲", 1, "共同", "研究所同學"], ["小安", 1, "共同", "研究所同學"],
  ];
  function demo() {
    S = blank(); S.demo = true;
    S.guests = DEMO.map(([name, n, side, group, fix, tog, avoid, kids, diet]) => ({ id: uid("g"), name, n, side, group, fix: fix || "", tog: tog || "", avoid: avoid ? [nameKey(avoid)] : [], kids: kids || 0, diet: diet || "", note: "", t: null }));
    buildTables(4, 10, true, 12); autoSeat();
  }
  function leaveDemo() { if (!S.demo) return; const keep = { seats: S.seats, main: S.main, mainSeats: S.mainSeats, noDemo: true }; S = Object.assign(blank(), keep); }

  const total = (gs) => (gs || S.guests).reduce((a, g) => a + g.n, 0);
  const tableOf = (id) => S.tables.find((t) => t.id === id);
  const label = (t) => (t.no === "主桌" ? (t.name || "主桌") : "第 " + t.no + " 桌" + (t.name ? "・" + t.name : ""));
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
      if (n > t.seats) out.push(label(t) + " 坐了 " + n + " 位，超過 " + t.seats + " 個座位。");
      const seen = new Set();
      here.forEach((g) => here.forEach((h) => {
        const k = [g.id, h.id].sort().join("|");
        if (g !== h && !seen.has(k) && (g.avoid.includes(nameKey(h.name)) || h.avoid.includes(nameKey(g.name)))) { seen.add(k); out.push(label(t) + "：" + g.name + " 和 " + h.name + " 標了不要同桌。"); }
      }));
    });
    const wait = S.guests.filter((g) => !g.t);
    if (wait.length && S.tables.length) out.push("還有 " + wait.length + " 組（" + total(wait) + " 位）沒排到桌，可以加桌或手動放。");
    return out;
  }

  /* ── 讀 Excel／CSV ── */
  const ALIAS = {
    name: ["姓名", "名字", "賓客", "賓客姓名", "name", "guest"], n: ["人數", "位數", "人", "count", "guests"], side: ["關係", "男女方", "side"],
    group: ["群組", "分組", "group"], fix: ["指定桌", "指定桌號", "fixedtable"], seat: ["排到的桌", "座位桌", "table"], tog: ["要同桌", "together"],
    avoid: ["不要同桌", "avoid"], kids: ["兒童椅", "kids"], diet: ["飲食", "素食", "diet"], note: ["備註", "note"],
  };
  const norm = (h) => String(h || "").replace(/[（(].*?[)）]/g, "").replace(/[\s＊*]/g, "").toLowerCase();
  function headerMap(row) {
    const m = {};
    row.forEach((h, i) => { const k = norm(h); Object.keys(ALIAS).forEach((f) => { if (m[f] == null && ALIAS[f].some((a) => norm(a) === k)) m[f] = i; }); });
    return m;
  }
  const toNo = (v) => { const raw = String(v || "").trim(); if (/^主桌?$/.test(raw)) return "主桌"; const s = raw.replace(/^第\s*/, "").replace(/\s*桌$/, ""); return s ? (/^\d+$/.test(s) ? String(+s) : s) : ""; };
  const splitNames = (v) => String(v || "").split(/[、,，;；\/／\n]+/).map(nameKey).filter(Boolean);

  function readRows(sheets) {
    const rep = { errors: [], warns: [], guests: [], tables: null };
    const names = Object.keys(sheets);
    let gName = names.find((n) => /賓客|名單|guest/i.test(n)), head = -1, map = null;
    const tryFind = (rows) => { for (let i = 0; i < Math.min(rows.length, 6); i++) { const m = headerMap(rows[i]); if (m.name != null) return [i, m]; } return [-1, null]; };
    if (gName) [head, map] = tryFind(sheets[gName]);
    if (head < 0) for (const n of names) { [head, map] = tryFind(sheets[n]); if (head >= 0) { gName = n; break; } }
    if (head < 0) { rep.errors.push("找不到「姓名」欄。請用範本，第一列的欄位名稱不要改。"); return rep; }
    const seen = {};
    sheets[gName].slice(head + 1).forEach((r, i) => {
      const row = head + i + 2, get = (f) => (map[f] == null ? "" : String(r[map[f]] == null ? "" : r[map[f]]).trim());
      const name = get("name");
      if (!name || /^範例[：:]/.test(name) || /^[＝=]/.test(name)) return;
      const nRaw = get("n").replace(/[位人]$/, "");
      let n = 1;
      if (nRaw) { if (!/^\d+(\.0+)?$/.test(nRaw)) { rep.errors.push("第 " + row + " 列（" + name + "）：人數「" + nRaw + "」不是數字。"); return; } n = Math.round(+nRaw); }
      if (n < 1) { rep.errors.push("第 " + row + " 列（" + name + "）：人數要 1 以上。"); return; }
      const kids = parseInt(get("kids"), 10) || 0;
      const g = { id: uid("g"), name, n, side: get("side"), group: get("group"), fix: toNo(get("fix")), seatNo: toNo(get("seat")), tog: get("tog"), avoid: splitNames(get("avoid")), kids, diet: get("diet"), note: get("note"), t: null };
      const k = nameKey(name);
      if (seen[k]) rep.warns.push("第 " + row + " 列：「" + name + "」和第 " + seen[k] + " 列重複了（兩筆都會匯入）。");
      else seen[k] = row;
      rep.guests.push(g);
    });
    const all = new Set(rep.guests.map((g) => nameKey(g.name)));
    rep.guests.forEach((g) => g.avoid.forEach((a) => { if (!all.has(a)) rep.warns.push("「" + g.name + "」的不要同桌寫了「" + a + "」，名單裡找不到這個名字。"); }));
    const tName = names.find((n) => /桌次/.test(n));
    if (tName) {
      const rows = sheets[tName];
      let h = -1, m = {};
      for (let i = 0; i < Math.min(rows.length, 4); i++) { const r = rows[i].map(norm); if (r.includes("桌號")) { h = i; m = { no: r.indexOf("桌號"), name: r.indexOf("桌名"), seats: r.indexOf("座位數") }; break; } }
      if (h >= 0) {
        const ts = [];
        rows.slice(h + 1).forEach((r, i) => {
          const no = toNo(r[m.no]); if (!no || /^[（(]|^範例/.test(no)) return;
          const seats = parseInt(r[m.seats], 10);
          if (!(seats > 0)) { rep.warns.push("桌次設定第 " + (h + i + 2) + " 列：座位數空白，先用每桌 " + S.seats + " 位。"); }
          ts.push({ id: uid("t"), no, name: m.name >= 0 ? String(r[m.name] || "").trim() : "", seats: seats > 0 ? seats : S.seats });
        });
        if (ts.length) rep.tables = ts;
      }
    }
    if (!rep.guests.length) rep.errors.push("名單裡沒有客人（灰色的範例列會自動略過）。");
    const seats = (rep.tables || []).reduce((a, t) => a + t.seats, 0), n = total(rep.guests);
    if (rep.tables && n > seats) {
      const each = (rep.tables.find((t) => t.no !== "主桌") || { seats: S.seats }).seats;
      let last = Math.max(0, ...rep.tables.map((t) => parseInt(t.no, 10) || 0)), add = 0, have = seats;
      while (have < n * 1.1) { last++; add++; have += each; rep.tables.push({ id: uid("t"), no: String(last), name: "", seats: each }); }
      rep.warns.push("共 " + n + " 位，桌次設定只有 " + seats + " 個座位，已自動加 " + add + " 桌（每桌 " + each + " 位），可以在第 2 步調整。");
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
    avoidA: $("#s-avoid-a"), avoidB: $("#s-avoid-b"), avoidList: $("#s-avoid-list"), avoidN: $("#s-avoid-n"), demo: $("#s-demo"), seats: $("#s-seats"), count: $("#s-count"), main: $("#s-main"), mainSeats: $("#s-main-seats"), hint: $("#s-hint"), toast: $("#s-toast"), print: $("#s-print"),
  };
  if (!el.board) return;
  let picked = null;

  function toast(msg) { el.toast.textContent = msg; el.toast.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.toast.hidden = true; }, 2600); }

  let avoiders = new Set();
  function chip(g) {
    const tags = (avoiders.has(g.id) ? '<i class="no" title="有不要同桌的人">🚫</i>' : "") + (g.diet && g.diet !== "葷" ? '<i title="飲食">' + esc(g.diet) + "</i>" : "") + (g.kids ? '<i title="兒童椅">童椅' + g.kids + "</i>" : "");
    return '<button type="button" class="seat-chip' + (picked === g.id ? " on" : "") + (g.side === "女方" ? " f" : g.side === "男方" ? " m" : "") + '" draggable="true" data-g="' + g.id + '" title="' + esc([g.name, g.side, g.group, g.note].filter(Boolean).join("・")) + '"><span class="nm">' + esc(g.name) + "</span>" + (g.n > 1 ? " <b>×" + g.n + "</b>" : "") + tags + "</button>";
  }

  function renderGuests() {
    const gs = S.guests;
    el.demo.hidden = !S.demo;
    if (!gs.length) { el.guests.innerHTML = '<p class="seat-empty">還沒有名單。下載範本填好上傳，或在上面手動加一組。</p>'; return; }
    const by = (s) => total(gs.filter((g) => (g.side || "") === s));
    const sum = "共 " + gs.length + " 組、<b>" + total() + "</b> 位" + ["男方", "女方", "共同"].filter((s) => by(s)).map((s) => "｜" + s + " " + by(s)).join("") + (by("") ? "｜未分 " + by("") : "");
    const wasOpen = !!(el.guests.querySelector(".seat-list") || {}).open;
    el.guests.innerHTML = '<p class="seat-sum">' + sum + '</p><details class="seat-list"' + (wasOpen ? " open" : "") + '><summary>看完整名單</summary><div class="seat-tbl"><table><thead><tr><th>姓名</th><th>人數</th><th>關係</th><th>群組</th><th>刪除</th></tr></thead><tbody>' +
      gs.map((g) => "<tr><td>" + esc(g.name) + "</td><td>" + g.n + "</td><td>" + esc(g.side) + "</td><td>" + esc(g.group) + '</td><td><button type="button" class="seat-x" data-del="' + g.id + '" aria-label="刪除 ' + esc(g.name) + '">✕ 刪除</button></td></tr>').join("") + "</tbody></table></div></details>";
  }

  function renderBoard() {
    el.seats.value = S.seats; el.main.checked = S.main; el.mainSeats.value = S.mainSeats; el.mainSeats.disabled = !S.main;
    el.count.value = S.tables.filter((t) => t.no !== "主桌").length || suggest();
    $("#s-suggest").textContent = S.guests.length ? "（" + total() + " 位，建議 " + suggest() + " 桌）" : "";
    const wait = S.guests.filter((g) => !g.t || !tableOf(g.t));
    el.pool.innerHTML = '<div class="seat-pool-h">還沒排（' + total(wait) + " 位）</div>" + (wait.length ? wait.map(chip).join("") : '<span class="seat-empty">全部排好了 ✓</span>');
    el.board.innerHTML = S.tables.map((t) => {
      const here = inTable(t), n = total(here), over = n > t.seats;
      return '<div class="seat-table' + (over ? " over" : "") + (t.no === "主桌" ? " main" : "") + '" data-t="' + t.id + '"><div class="seat-table-h"><b>' + esc(label(t)) + '</b><span>' + n + "／" + t.seats + "</span></div>" + here.map(chip).join("") + "</div>";
    }).join("") || '<p class="seat-empty">先在第 2 步設定桌數。</p>';
    const ws = warnings();
    el.warn.innerHTML = ws.length ? "<ul>" + ws.map((w) => "<li>" + esc(w) + "</li>").join("") + "</ul>" : "";
    el.hint.textContent = picked ? "已選「" + (S.guests.find((g) => g.id === picked) || {}).name + "」，點要去的桌子（點「還沒排」可以拿下來）。" : "點一下名字，再點要去的桌子；電腦可以直接拖拉。";
    $("#s-export").classList.toggle("off", !S.guests.length);
  }
  function renderAvoid() {
    const ps = pairs(), opts = S.guests.slice().sort((a, b) => collator.compare(a.name, b.name)).map((g) => '<option value="' + g.id + '">' + esc(g.name) + "</option>").join("");
    const keepA = el.avoidA.value, keepB = el.avoidB.value;
    el.avoidA.innerHTML = '<option value="">選一位</option>' + opts; el.avoidB.innerHTML = '<option value="">選另一位</option>' + opts;
    el.avoidA.value = keepA; el.avoidB.value = keepB;
    el.avoidN.textContent = ps.length ? "（" + ps.length + " 組）" : "";
    el.avoidList.innerHTML = ps.length ? ps.map((p, i) => "<li><span>" + esc(p.a.name) + " ✕ " + (p.b ? esc(p.b.name) : esc(p.raw) + "（名單裡找不到）") + '</span><button type="button" class="seat-x" data-unpair="' + i + '" aria-label="取消這組">✕ 取消</button></li>').join("") : '<li class="seat-empty">還沒有設定。例：前任、吵過架的親戚、不熟的兩家長輩。</li>';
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
    if (!S.guests.length) { toast("先放名單喔"); return; }
    if (!S.tables.length) { buildTables(suggest(), S.seats, S.main, S.mainSeats); }
    autoSeat(); render();
    if (!resulted && !S.demo) { resulted = true; track("tool_result", { item_count: S.tables.length }); }
    toast("排好了，可以再拖拉微調");
  }

  function move(gid, tid) {
    const g = S.guests.find((x) => x.id === gid); if (!g) return;
    g.t = tid || null; picked = null; save(); renderBoard();
  }

  /* 匯入 */
  async function onFile(file) {
    if (!file) return;
    touch();
    el.report.hidden = false; el.report.innerHTML = "<p>讀取中⋯⋯</p>";
    let rep;
    try { rep = readRows(await readFile(file)); }
    catch (e) {
      const why = e.message === "big" ? "檔案超過 2 MB，請確認是不是選錯檔案。" : e.message === "old" ? "這個瀏覽器太舊，讀不了 Excel。請更新瀏覽器，或把檔案另存成 CSV 再上傳。" : "讀不了這個檔案。請上傳 .xlsx 或 .csv（Numbers、Google 試算表都可以匯出成這兩種）。";
      el.report.innerHTML = '<div class="seat-rep err"><b>❌ ' + why + "</b></div>"; track("seat_import", { result: "error", item_count: 0 }); return;
    }
    const n = total(rep.guests);
    let h = '<div class="seat-rep' + (rep.errors.length ? " err" : "") + '">';
    if (rep.errors.length) h += "<b>❌ 有 " + rep.errors.length + " 個地方要先在 Excel 改好，再重新上傳：</b><ul>" + rep.errors.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
    else h += "<b>✓ 讀到 " + rep.guests.length + " 組、" + n + " 位" + (rep.tables ? "，桌次 " + rep.tables.length + " 桌" : "") + "</b>";
    if (rep.warns.length) h += '<p class="seat-rep-w">⚠️ 提醒（可以照樣匯入）：</p><ul>' + rep.warns.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
    if (!rep.errors.length) h += '<div class="seat-acts">' + (S.guests.length && !S.demo ? '<button type="button" class="pill" data-imp="replace">取代目前名單</button><button type="button" class="pill ghost" data-imp="append">加在目前名單後面</button>' : '<button type="button" class="pill" data-imp="replace">匯入並自動排桌 <span class="arr">→</span></button>') + "</div>";
    el.report.innerHTML = h + "</div>";
    el.report.onclick = (e) => {
      const b = e.target.closest("[data-imp]"); if (!b) return;
      importRep(rep, b.dataset.imp);
      el.report.hidden = true; el.report.innerHTML = "";
    };
    track("seat_import", { result: rep.errors.length ? "error" : rep.warns.length ? "warning" : "ok", item_count: rep.guests.length });
  }

  function importRep(rep, mode) {
    let skipped = 0;
    if (S.demo) { leaveDemo(); mode = "replace"; }
    if (mode === "replace") { S.guests = rep.guests; if (rep.tables) S.tables = rep.tables; }
    else {
      const have = new Set(S.guests.map((g) => nameKey(g.name)));
      rep.guests.forEach((g) => { if (have.has(nameKey(g.name))) skipped++; else S.guests.push(g); });
    }
    if (rep.tables) { const m = rep.tables.find((t) => t.no === "主桌"); S.main = !!m; if (m) S.mainSeats = m.seats; const o = rep.tables.find((t) => t.no !== "主桌"); if (o) S.seats = o.seats; }
    if (!S.tables.length || (mode === "replace" && !rep.tables)) buildTables(suggest(), S.seats, S.main, S.mainSeats);
    const byNo = {}; S.tables.forEach((t) => { byNo[t.no] = t; });
    const placed = rep.guests.filter((g) => g.seatNo && byNo[g.seatNo]);
    placed.forEach((g) => { g.t = byNo[g.seatNo].id; });
    rep.guests.forEach((g) => { delete g.seatNo; });
    if (placed.length) { save(); render(); toast("已照檔案裡的桌號放好" + (skipped ? "，同名的 " + skipped + " 組沒有重複加入" : "")); }
    else { doAuto(); if (skipped) toast("排好了；同名的 " + skipped + " 組沒有重複加入"); }
    $("#s-board-card").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* 匯出 */
  function seatName(g) { const t = g.t ? tableOf(g.t) : null; return t ? (t.no === "主桌" ? "主桌" : t.no) : ""; }
  function tableRows() {
    return S.tables.map((t) => {
      const here = inTable(t), veg = here.filter((g) => g.diet && g.diet !== "葷"), kids = here.reduce((a, g) => a + (g.kids || 0), 0);
      return { t, here, n: total(here), extra: [veg.length ? veg.map((g) => g.diet + (g.n > 1 ? "（" + g.name + "）" : "")).join("、") : "", kids ? "兒童椅 " + kids : ""].filter(Boolean).join("；") };
    });
  }
  function exportXlsx() {
    const T = tableRows(), stamp = new Date().toISOString().slice(0, 10);
    const result = [["桌", "桌名", "人數", "座位數", "飲食與兒童椅", "賓客"]].concat(T.map((r) => [label(r.t), r.t.name, r.n, r.t.seats, r.extra, r.here.map((g) => g.name + (g.n > 1 ? "×" + g.n : "")).join("、")]));
    const wait = S.guests.filter((g) => !g.t);
    if (wait.length) result.push(["還沒排", "", total(wait), "", "", wait.map((g) => g.name).join("、")]);
    result.push([], [CREDIT]);
    const index = [["姓名", "人數", "桌"]].concat(S.guests.slice().sort((a, b) => collator.compare(a.name, b.name)).map((g) => [g.name, g.n, g.t ? label(tableOf(g.t)) : "還沒排"]));
    const guests = [["姓名", "人數", "關係", "群組", "指定桌", "要同桌", "不要同桌", "兒童椅", "飲食", "備註", "排到的桌"]].concat(S.guests.map((g) => [g.name, g.n, g.side, g.group, g.fix, g.tog, g.avoid.join("、"), g.kids || "", g.diet, g.note, seatName(g)]));
    const tables = [["桌號", "桌名", "座位數"]].concat(S.tables.map((t) => [t.no === "主桌" ? "主桌" : +t.no || t.no, t.name, t.seats]));
    const blob = HYX.write([
      { name: "座位結果", rows: result, widths: [14, 12, 7, 8, 22, 70] },
      { name: "查座位（依姓名）", rows: index, widths: [22, 7, 16] },
      { name: "賓客名單", rows: guests, widths: [22, 7, 9, 14, 9, 9, 18, 8, 9, 20, 10] },
      { name: "桌次設定", rows: tables, widths: [8, 16, 8] },
    ]);
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "wedding-seating-" + stamp + ".xlsx";
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    track("export", { method: "xlsx" });
    toast("已下載。下次可以直接上傳這份接著排");
  }
  function plainText() {
    const T = tableRows();
    return "婚禮座位表（" + S.tables.length + " 桌、" + total() + " 位）\n\n" + T.map((r) => label(r.t) + "：" + r.n + " 位" + (r.extra ? "（" + r.extra + "）" : "") + "\n" + r.here.map((g) => g.name + (g.n > 1 ? "×" + g.n : "")).join("、")).join("\n\n") + "\n\n" + CREDIT;
  }
  async function copyText() {
    const s = plainText();
    try { await navigator.clipboard.writeText(s); }
    catch (e) { const ta = document.createElement("textarea"); ta.value = s; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (x) { /* 不支援時就算了 */ } ta.remove(); }
    track("export", { method: "copy_text" }); toast("已複製，可以貼給餐廳或家人");
  }
  function printIt() {
    const T = tableRows();
    el.print.innerHTML = '<h1>婚禮座位表</h1><p class="p-sum">' + S.tables.length + " 桌・" + total() + ' 位</p><div class="p-grid">' + T.map((r) => '<div class="p-t"><b>' + esc(label(r.t)) + "</b><small>" + r.n + "／" + r.t.seats + (r.extra ? "・" + esc(r.extra) : "") + "</small><ul>" + r.here.map((g) => "<li>" + esc(g.name) + (g.n > 1 ? " ×" + g.n : "") + "</li>").join("") + "</ul></div>").join("") + "</div>" +
      '<h2>查座位（依姓名）</h2><ol class="p-idx">' + S.guests.slice().sort((a, b) => collator.compare(a.name, b.name)).map((g) => "<li><span>" + esc(g.name) + "</span><b>" + esc(g.t ? label(tableOf(g.t)) : "還沒排") + "</b></li>").join("") + '</ol><p class="p-credit">' + esc(CREDIT) + "</p>";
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
    save(); render(); toast("加好了，排桌時按「自動排桌」或手動放");
  });
  el.guests.addEventListener("click", (e) => {
    const b = e.target.closest("[data-del]"); if (!b) return;
    const g = S.guests.find((x) => x.id === b.dataset.del); if (!g) return;
    if (!confirm("確定要刪除「" + g.name + "」（" + g.n + " 位）嗎？\n刪除後要重新上傳或手動加回來。")) return;
    S.guests = S.guests.filter((x) => x.id !== g.id); save(); render(); toast("已刪除「" + g.name + "」");
  });
  el.main.addEventListener("change", () => { el.mainSeats.disabled = !el.main.checked; });
  $("#s-apply").addEventListener("click", () => { touch(); applyTables(); toast("桌次更新了"); });
  $("#s-auto").addEventListener("click", () => { touch(); doAuto(); });
  $("#s-avoid-add").addEventListener("click", () => {
    touch();
    const g = S.guests.find((x) => x.id === el.avoidA.value), h = S.guests.find((x) => x.id === el.avoidB.value);
    if (!g || !h) { toast("請選兩位"); return; }
    if (g === h) { toast("請選兩位不同的人"); return; }
    if (!g.avoid.includes(nameKey(h.name)) && !h.avoid.includes(nameKey(g.name))) g.avoid.push(nameKey(h.name));
    const same = g.t && g.t === h.t;
    el.avoidA.value = ""; el.avoidB.value = ""; save(); render();
    toast(same ? "他們現在同一桌，按「自動排桌」重排，或手動換桌" : "記下了，自動排桌時不會排在一起");
  });
  el.avoidList.addEventListener("click", (e) => {
    const b = e.target.closest("[data-unpair]"); if (!b) return;
    const p = pairs()[+b.dataset.unpair]; if (!p) return;
    const who = p.a.name + " ✕ " + (p.b ? p.b.name : p.raw);
    if (!confirm("確定要取消「" + who + "」嗎？\n取消後，自動排桌可能會把他們排在同一桌。")) return;
    unpair(p.a, p.b, p.raw); save(); render(); toast("已取消「" + who + "」");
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
    if (!confirm("確定清除這台裝置上的名單和座位？清除前可以先下載座位表 Excel 備份。")) return;
    S = Object.assign(blank(), { noDemo: true }); picked = null; save(); render();
  });
  $("#s-demo-clear").addEventListener("click", () => { touch(); leaveDemo(); picked = null; buildTables(1, S.seats, S.main, S.mainSeats); save(); render(); $("#s-list-card").scrollIntoView({ behavior: "smooth", block: "start" }); });

  if (!S.guests.length && !S.noDemo) demo();
  render();
})();
