#!/usr/bin/env python3
"""中文分頁產生器（2026-11-21）：似顏繪、結婚書約、電子喜帖、關於我們、部落格。

版面、CSS、品牌列、頁尾都沿用中文版 index.html，改樣式只改 index.html，再跑一次：
    python3 tools/build_pages.py
會做三件事：
1. 更新 index.html 頁首的分頁選單（<!--HY-NAV--> 與 <!--HY-NAV-M--> 之間）
2. 產生 caricature/ marriage-certificate/ web-invitation/ about/ seating/ blog/ 的 index.html
3. 更新 sitemap.xml 的中文分頁（英日西三頁保持原樣）
估價工具只在首頁；分頁的估價按鈕連 /?sy=…#quote 或 /?web=…#quote，首頁會帶入方案。
"""
import home_fonts
import html, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blog_posts import POSTS
from blog_kit import CHEAT, SERVICES, end_card

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://wedding.knittinghiyori.com"
SPEC = "core-v1.11"
TODAY = "2026-11-21"

PAGES = [  # (網址, 選單文字)
    ("/caricature/", "似顏繪"),
    ("/marriage-certificate/", "結婚書約"),
    ("/web-invitation/", "電子喜帖"),
    ("/paper-invitation/", "紙本喜帖"),
    ("/about/", "關於我們"),
    ("/blog/", "婚禮籌備"),
]

# 「婚禮籌備」下拉選單：文章與免費小工具（Alison 2026-12-01）
TOOLS_URLS = ["/seating/", "/wedding-dates/", "/star-map/", "/days-video/"]
GIFT_URLS = ["/star-map/", "/days-video/"]   # 「紀念與送禮」類的小工具：麵包屑寫「免費小工具」，不是「婚禮籌備」（Alison 2026-12-02）
# 有英文版的頁面：hreflang 與語言切換（2026-12-02 座位小工具英文版）
ALTS = {u: [("zh-Hant", "/seating/"), ("en", "/en/seating/"), ("ja", "/ja/seating/"), ("x-default", "/seating/")] for u in ("/seating/", "/en/seating/", "/ja/seating/")}
ALTS.update({u: [("zh-Hant", "/star-map/"), ("en", "/en/star-map/"), ("ja", "/ja/star-map/"), ("x-default", "/star-map/")] for u in ("/star-map/", "/en/star-map/", "/ja/star-map/")})
LANG_NAME = {"zh-Hant": "中文", "en": "EN", "ja": "日本語"}


def lang_links(cur):
    """有多語版本的頁面：中文／EN／日本語 切換"""
    return '<span class="langs">' + "".join(f'<a href="{u}" hreflang="{h}"{' aria-current="page"' if u == cur else ""} data-cta="lang_switch" data-cta-type="wedding">{LANG_NAME[h]}</a>' for h, u in ALTS[cur] if h != "x-default") + "</span>"
PLAN_MENU = [("/blog/", "籌備文章"), ("/wedding-dates/", "結婚吉日曆"), ("/seating/", "婚禮座位小工具"), ("/star-map/", "星空紀念圖"), ("/days-video/", "天數紀念影片")]

idx_path = os.path.join(ROOT, "index.html")
zh = open(idx_path, encoding="utf-8").read()


def nav(cur):
    here = ' aria-current="page"'
    plan = cur.startswith("/blog/") or cur in TOOLS_URLS   # 婚禮籌備：文章＋小工具
    def item(u, t):
        on = here if (u == cur or (u == "/blog/" and plan)) else ""
        if u != "/blog/":
            return f'<a href="{u}"{on}>{t}</a>'
        sub = "".join(f'<a href="{su}">{st}</a>' for su, st in PLAN_MENU)
        return f'<span class="nav-dd"><a href="{u}"{on} aria-haspopup="true">{t} <span class="caret">▾</span></a><span class="dd">{sub}</span></span>'
    links = "".join(item(u, t) for u, t in PAGES)
    links_m = "".join(f'<a href="{u}"{here if (u == cur or (u == "/blog/" and plan)) else ""}>{t}</a>' for u, t in PAGES)
    langs = ""
    if cur == "/":
        langs = ('<span class="langs"><a href="/" hreflang="zh-Hant" aria-current="page" data-cta="lang_switch" data-cta-type="wedding">中文</a>'
                 '<a href="/en/" hreflang="en" data-cta="lang_switch" data-cta-type="wedding">EN</a>'
                 '<a href="/ja/" hreflang="ja" data-cta="lang_switch" data-cta-type="wedding">日本語</a>'
                 '<a href="/es/" hreflang="es" data-cta="lang_switch" data-cta-type="wedding">ES</a></span>')
    elif cur in ALTS:   # 有英文版的分頁（例：座位小工具）：中文／EN 切換
        langs = lang_links(cur)
    quote = "#quote" if cur == "/" else "/#quote"
    desk = (f'<nav class="nav" aria-label="網站選單">{links}{langs}'
            f'<a class="pill" href="{quote}" data-cta="hero_quote" data-cta-type="wedding">估價 <span class="arr">→</span></a></nav>')
    mob = f'<nav class="pages-m" aria-label="網站選單（手機）">{links_m}</nav>'
    return desk, mob


def put_nav(doc, cur):
    desk, mob = nav(cur)
    doc = re.sub(r"<!--HY-NAV-->(.*?<!--/HY-NAV-->)?", lambda m: f"<!--HY-NAV-->{desk}<!--/HY-NAV-->", doc, count=1, flags=re.S)
    doc = re.sub(r"<!--HY-NAV-M-->(.*?<!--/HY-NAV-M-->)?", lambda m: f"<!--HY-NAV-M-->{mob}<!--/HY-NAV-M-->", doc, count=1, flags=re.S)
    return doc


# 1. 首頁選單
zh = put_nav(zh, "/")
open(idx_path, "w", encoding="utf-8").write(zh)

# 共用零件（從首頁取）
styles = "\n".join(re.findall(r"<style>.*?</style>", zh.split("</head>")[0], flags=re.S))
icons_fonts = home_fonts.google_links(zh[zh.index('<link rel="icon"'):zh.index("<style>")].strip())   # 首頁專用的輕量字型換回 Google Fonts
header = zh[zh.index('<header class="top">'):zh.index("</header>") + 9]
footer = zh[zh.index('<footer class="end">'):zh.index("</footer>") + 9].replace('href="#quote"', 'href="/#quote"')
track = re.search(r"<script>\s*/\* 點擊追蹤.*?</script>", zh, flags=re.S).group(0)
TPL = re.search(r"const TPL = (\[.*?\]);", zh, flags=re.S).group(1)

ANIM = """<script>
(() => {
  if (new URLSearchParams(location.search).has("still")) document.documentElement.classList.add("still");
  const zoom = document.getElementById("zoom");
  const reel = document.getElementById("reel");
  if (reel) reel.innerHTML = HY_TPL.map(([f, name], i) => `<figure data-src="/assets/shoyaku/${f}.webp"><img src="/assets/shoyaku/${f}.webp" alt="結婚書約模板 ${i + 1}：${name}" loading="lazy" width="900" height="1273"><figcaption><span>${name}</span><b>No.${i + 1}</b></figcaption></figure>`).join("");
  document.querySelectorAll("#reel, #folio").forEach((g) => g.addEventListener("click", (e) => { const f = e.target.closest("figure"); if (!f || !zoom) return; const im = zoom.querySelector("img"); im.src = f.dataset.src; im.alt = f.querySelector("img").alt; zoom.showModal(); }));
  if (zoom) zoom.addEventListener("click", (e) => { if (e.target === zoom || e.target.tagName === "BUTTON") zoom.close(); });
  document.querySelectorAll("[data-split]").forEach((el) => {
    const walk = (node) => [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        (n.textContent.match(/[A-Za-z’'.,]+|\\s+|./gu) || []).forEach((ch) => {
          if (/^\\s+$/.test(ch)) { frag.appendChild(document.createTextNode(" ")); return; }
          const w = document.createElement("span"); w.className = "w"; const s = document.createElement("span"); s.textContent = ch; w.appendChild(s); frag.appendChild(w);
        });
        n.replaceWith(frag);
      } else walk(n);
    });
    walk(el);
    el.querySelectorAll(".w > span").forEach((s, i) => s.style.setProperty("--i", i));
  });
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .12 });
  document.querySelectorAll(".rv, [data-split]").forEach((el) => io.observe(el));
  const fit = () => document.querySelectorAll(".device iframe").forEach((f) => { const w = f.parentElement.clientWidth; f.style.transform = `scale(${w / 375})`; f.style.height = `${f.parentElement.clientHeight / (w / 375)}px`; });
  const lio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { const f = e.target; f.src = f.dataset.src; lio.unobserve(f); } }), { rootMargin: "300px" });
  document.querySelectorAll(".device iframe").forEach((f) => lio.observe(f));
  fit(); addEventListener("resize", fit);
})();
</script>"""

PAGE_CSS = """<style>
/* 分頁共用（build_pages.py） */
.page-hero { padding: 56px 0 24px; }
.page-hero .crumb { font-size: 13.5px; color: var(--muted); }
.page-hero .crumb a { color: var(--muted); }
.page-hero h1 { font-family: var(--serif); font-weight: 900; font-size: clamp(30px, 5vw, 54px); line-height: 1.25; color: var(--wine); margin: 14px 0 16px; }
.page-hero .lead { max-width: 720px; font-size: 17px; color: var(--ink); }
.page-hero .acts { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 22px; }
.prose { max-width: 760px; }
.prose h2 { font-family: var(--serif); color: var(--wine); font-size: clamp(22px, 3vw, 30px); margin: 8px 0 12px; }
.prose h3 { font-family: var(--serif); color: var(--wine); font-size: 19px; margin: 22px 0 6px; }
.prose p, .prose li { margin-bottom: 10px; }
.prose ul { padding-left: 1.2em; }
.law { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-top: 18px; }
.law > div { background: var(--cream); border: 1px solid var(--line); border-radius: 14px; padding: 18px 20px; }
.law b { display: block; font-family: var(--serif); color: var(--wine); font-size: 18px; margin-bottom: 4px; }
.note-box { margin-top: 18px; font-size: 14.5px; color: var(--muted); }
.draft { background: #fff3cd; border: 1px dashed #b8860b; padding: 10px 14px; border-radius: 10px; font-size: 14px; color: #6b4e00; }
@media (max-width: 700px) { .law { grid-template-columns: 1fr; } .page-hero { padding-top: 32px; } }
/* 部落格文章 */
.post { max-width: 760px; font-size: 17px; }
.post h2 { font-family: var(--serif); color: var(--wine); font-size: clamp(22px, 3vw, 29px); margin: 44px 0 12px; line-height: 1.4; }
.post h3 { font-family: var(--serif); color: var(--wine); font-size: 19px; margin: 26px 0 8px; }
.post p { margin-bottom: 14px; }
.post a { color: var(--wine); }
.post ul, .post ol { padding-left: 1.3em; margin-bottom: 14px; }
.post li { margin-bottom: 6px; }
.post .tldr { background: var(--cream); border: 1px solid var(--wine); border-radius: 16px; padding: 18px 22px 8px; margin: 8px 0 18px; }
.post .tldr b { font-family: var(--serif); color: var(--wine); }
.post .tbl { overflow-x: auto; margin: 10px 0 18px; }
.post table { border-collapse: collapse; width: 100%; min-width: 480px; font-size: 15px; background: #fff; }
.post th, .post td { border: 1px solid var(--line); padding: 8px 10px; text-align: left; vertical-align: top; }
.post th { background: var(--blush); color: var(--wine); }
.post ul.songs { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.post ul.songs li { margin: 0; line-height: 1.5; }
.post ul.songs li > a { display: block; height: 100%; text-decoration: none; background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; transition: border-color .2s, transform .2s; }
.post ul.songs li > a:hover { border-color: var(--wine); transform: translateY(-2px); }
.post ul.songs b { display: block; color: var(--wine); }
.post ul.songs b .play { display: inline; font-size: 11px; color: var(--rose-d); }
.post ul.songs span { display: block; font-size: 14px; color: var(--muted); }
.post ul.songs small { display: block; font-size: 13px; color: var(--ink); margin-top: 2px; }
.post .tags { margin-top: 4px; }
.post .tag { font-style: normal; font-size: 12px; border-radius: 999px; padding: 1px 8px; margin-right: 4px; display: inline-block; }
.post .tag.a { background: var(--rose); color: var(--wine); }
.post .tag.t { background: var(--blush); color: var(--muted); }
.post .tag.f { background: #efe6d6; color: #6b4e00; }
.post .tag.o { background: #e3ecf3; color: #2f4a63; }
.post .cta-inline { background: var(--blush); border-radius: 12px; padding: 12px 16px; }
.post .meta { font-size: 14px; color: var(--muted); }
.post .sources { font-size: 14px; color: var(--muted); }
.post-list { display: grid; gap: 16px; max-width: 760px; }
.post-list a { display: block; text-decoration: none; background: var(--cream); border: 1px solid var(--line); border-radius: 16px; padding: 18px 22px; }
.post-list b { font-family: var(--serif); color: var(--wine); font-size: 19px; display: block; margin-bottom: 4px; }
.post-list span { color: var(--muted); font-size: 15px; }
.post-list.tools a { border-color: var(--wine); }
.tool-grp { font-family: var(--serif); color: var(--wine); font-size: 17px; margin: 18px 0 10px; }
.post-list.tools .go { display: block; margin-top: 8px; color: var(--wine); font-weight: 700; font-size: 14.5px; }
/* 電子喜帖：範例入口、安心說明、三步驟 */
.samples { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-top: 18px; }
.samples a { display: block; text-decoration: none; background: var(--cream); border: 1px solid var(--line); border-radius: 16px; padding: 16px 18px; transition: border-color .2s, transform .2s; }
.samples a:hover { border-color: var(--wine); transform: translateY(-2px); }
.samples b { display: block; font-family: var(--serif); color: var(--wine); font-size: 18px; }
.samples b i { font-style: normal; display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--blush); margin-right: 8px; font-size: 14px; }
.samples span { display: block; color: var(--muted); font-size: 14.5px; margin-top: 4px; }
.samples em { display: block; font-style: normal; color: var(--rose-d); font-size: 14px; font-weight: 700; margin-top: 8px; }
.trust { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-top: 18px; }
.trust > div { display: grid; grid-template-columns: 44px 1fr; gap: 14px; align-items: start; background: var(--cream); border: 1px solid var(--line); border-radius: 16px; padding: 18px 20px; }
.trust svg { width: 44px; height: 44px; }
.trust b { display: block; font-family: var(--serif); color: var(--wine); font-size: 17.5px; margin-bottom: 2px; }
.trust p { margin: 0; font-size: 15px; color: var(--ink); }
.steps { list-style: none; padding: 0; margin: 22px 0 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; counter-reset: st; }
.steps li { position: relative; background: var(--cream); border: 1px solid var(--line); border-radius: 18px; padding: 22px 20px 20px; }
.steps .no { position: absolute; top: -14px; left: 18px; font-family: var(--latin); font-size: 13px; letter-spacing: .14em; color: var(--wine); background: var(--blush); border: 1px solid var(--wine); border-radius: 999px; padding: 3px 12px; }
.steps svg { display: block; width: 100%; max-width: 220px; height: auto; margin: 8px auto 12px; }
.steps b { display: block; font-family: var(--serif); color: var(--wine); font-size: 19px; margin-bottom: 6px; }
.steps p { margin: 0; font-size: 15px; }
.steps small { display: block; margin-top: 8px; color: var(--muted); font-size: 13.5px; }
@media (max-width: 860px) { .samples { grid-template-columns: repeat(2, minmax(0, 1fr)); } .steps { grid-template-columns: 1fr; gap: 26px; } .steps svg { max-width: 260px; } }
@media (max-width: 560px) { .trust { grid-template-columns: 1fr; } .samples { gap: 10px; } .samples a { padding: 14px; } }
@media (max-width: 560px) { .post ul.songs { grid-template-columns: 1fr; } .post { font-size: 16px; } }
/* 文章元件（build_pages.py） */
.post-cover { margin: 0 0 18px; border-radius: 18px; overflow: hidden; border: 1px solid var(--line); aspect-ratio: 1200 / 630; background: var(--blush); }
.post-cover img { display: block; width: 100%; height: 100%; object-fit: cover; }
.sum3 { position: relative; background: var(--cream); border: 2px solid var(--wine); border-radius: 18px; padding: 22px 22px 14px; margin: 0 0 20px; box-shadow: 6px 6px 0 var(--rose); }
.sum3 > b { position: absolute; top: -14px; left: 18px; background: var(--wine); color: var(--cream); font-family: var(--serif); font-size: 14px; letter-spacing: .08em; padding: 3px 12px; border-radius: 999px; }
.sum3 ol { list-style: none; padding: 0; margin: 4px 0 0; counter-reset: s; }
.sum3 li { counter-increment: s; display: grid; grid-template-columns: 30px 1fr; gap: 10px; margin-bottom: 10px; font-size: 16.5px; line-height: 1.65; }
.sum3 li::before { content: counter(s); width: 26px; height: 26px; border-radius: 50%; background: var(--rose); color: var(--wine); font-family: var(--latin); font-weight: 700; display: grid; place-items: center; margin-top: 2px; }
.toc { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 26px; padding: 0; list-style: none; }
.toc a { display: inline-block; font-size: 14px; text-decoration: none; color: var(--wine); background: #fff; border: 1px solid var(--line); border-radius: 999px; padding: 5px 12px; }
.toc a:hover { border-color: var(--wine); }
.post ol.steps { list-style: none; padding: 0; counter-reset: st; margin: 12px 0 20px; }
.post ol.steps > li { counter-increment: st; position: relative; padding: 0 0 18px 50px; margin: 0; }
.post ol.steps > li::before { content: counter(st); position: absolute; left: 0; top: 0; width: 34px; height: 34px; border-radius: 50%; background: var(--wine); color: var(--cream); font-family: var(--latin); font-weight: 700; font-size: 17px; display: grid; place-items: center; }
.post ol.steps > li:not(:last-child)::after { content: ""; position: absolute; left: 16.5px; top: 38px; bottom: 4px; width: 1px; background: var(--rose); }
.post ol.steps > li > b { display: block; color: var(--wine); font-size: 17.5px; margin-bottom: 2px; }
.post ul.check { list-style: none; padding: 0; }
.post ul.check > li { position: relative; padding-left: 28px; }
.post ul.check > li::before { content: "✓"; position: absolute; left: 4px; top: 0; color: var(--rose-d); font-weight: 700; }
.box { border-radius: 14px; padding: 14px 18px 4px; margin: 16px 0 20px; border-left: 5px solid; }
.box > b { display: block; font-size: 15.5px; margin-bottom: 4px; }
.box p { margin-bottom: 10px; }
.box.tip { background: var(--blush); border-color: var(--rose-d); }
.box.tip > b { color: var(--wine); }
.box.warn { background: #fff4d6; border-color: #c9962b; }
.box.warn > b { color: #6b4e00; }
.box.note { background: #e9f0f5; border-color: #5b7d99; }
.box.note > b { color: #2f4a63; }
.cheat { margin: 26px 0; text-align: center; }
.cheat img { width: 100%; max-width: 480px; height: auto; border-radius: 14px; border: 1px solid var(--line); box-shadow: 0 20px 40px -26px rgba(90, 34, 50, .55); }
.cheat figcaption { font-size: 14px; color: var(--muted); margin-top: 8px; }
.cheat .acts { display: flex; gap: 8px; justify-content: center; margin-top: 10px; flex-wrap: wrap; }
.cheat .acts .pill { min-height: 38px; padding: 6px 16px; font-size: 14px; }
.svc-mid { display: grid; grid-template-columns: 84px 1fr; gap: 14px; align-items: center; text-decoration: none; color: var(--ink); background: #fff; border: 1px solid var(--wine); border-radius: 16px; padding: 12px 16px 12px 12px; margin: 22px 0; transition: transform .25s var(--ease), box-shadow .25s; }
.svc-mid:hover { transform: translateY(-2px); box-shadow: 0 14px 26px -18px rgba(90, 34, 50, .6); }
.svc-mid img { width: 84px; height: 84px; object-fit: cover; border-radius: 12px; background: var(--blush); }
.svc-mid i { font-style: normal; display: block; font-size: 13.5px; color: var(--rose-d); }
.svc-mid b { display: block; font-family: var(--serif); color: var(--wine); font-size: 17px; line-height: 1.4; }
.svc-mid span { display: block; font-size: 14px; color: var(--muted); }
.svc-end { display: grid; grid-template-columns: 200px 1fr; gap: 22px; align-items: center; background: var(--cream); border: 2px solid var(--wine); border-radius: 20px; padding: 20px; margin: 40px 0 10px; }
.svc-end img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 14px; background: var(--blush); }
.svc-end h3 { font-family: var(--serif); color: var(--wine); font-size: 22px; margin: 4px 0 8px; line-height: 1.35; }
.svc-end ul { list-style: none; padding: 0; margin: 0 0 12px; font-size: 15px; }
.svc-end li { margin: 0 0 4px; padding-left: 20px; position: relative; }
.svc-end li::before { content: "✦"; position: absolute; left: 0; color: var(--rose-d); font-size: 12px; top: 3px; }
.svc-end .price { font-family: var(--latin); color: var(--wine); font-size: 26px; margin-bottom: 12px; }
.svc-end .acts { display: flex; gap: 8px; flex-wrap: wrap; }
@media (max-width: 560px) {
  .svc-end { grid-template-columns: 1fr; padding: 16px; }
  .svc-end img { aspect-ratio: 4 / 3; object-position: center 70%; }
  .svc-end .acts .pill { flex: 1; }
  .post .tbl.stack table, .post .tbl.stack tbody, .post .tbl.stack tr, .post .tbl.stack td { display: block; min-width: 0; width: 100%; }
  .post .tbl.stack thead { display: none; }
  .post .tbl.stack tr { border: 1px solid var(--line); border-radius: 12px; margin-bottom: 10px; background: #fff; overflow: hidden; }
  .post .tbl.stack td { border: 0; border-bottom: 1px dashed var(--line); display: grid; grid-template-columns: 7.5em 1fr; gap: 8px; }
  .post .tbl.stack td:last-child { border-bottom: 0; }
  .post .tbl.stack td::before { content: attr(data-th); color: var(--muted); font-size: 13.5px; }
  .post .tbl.stack td:first-child { background: var(--blush); color: var(--wine); font-weight: 700; grid-template-columns: 1fr; }
  .post .tbl.stack td:first-child::before { display: none; }
}
.post-hero h1 { font-size: clamp(26px, 4.2vw, 42px); }
.post .lead-p { font-size: 17px; }
.post .note-box { font-size: 14.5px; color: var(--muted); }
.rel { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin: 10px 0 18px; }
.rel a, .post-list a.card { display: grid; grid-template-rows: auto 1fr; text-decoration: none; color: var(--ink); background: #fff; border: 1px solid var(--line); border-radius: 16px; overflow: hidden; transition: transform .25s var(--ease), border-color .25s; }
.rel a:hover, .post-list a.card:hover { transform: translateY(-2px); border-color: var(--wine); }
.rel img, .post-list a.card img { display: block; width: 100%; aspect-ratio: 1200 / 630; object-fit: cover; background: var(--blush); }
.rel a div, .post-list a.card div { padding: 12px 14px 14px; }
.rel i, .post-list a.card i { font-style: normal; font-size: 12.5px; color: var(--rose-d); display: block; margin-bottom: 2px; }
.rel b { font-family: var(--serif); color: var(--wine); font-size: 16.5px; line-height: 1.45; display: block; }
.cats { display: flex; flex-wrap: wrap; gap: 8px; list-style: none; padding: 0; margin: 0 0 26px; }
.cats a { display: inline-block; text-decoration: none; color: var(--wine); background: #fff; border: 1px solid var(--line); border-radius: 999px; padding: 6px 14px; font-size: 14.5px; }
.cats a:hover { border-color: var(--wine); }
.blog-cat { margin-bottom: 40px; }
.blog-cat h2 { font-family: var(--serif); color: var(--wine); font-size: clamp(22px, 3vw, 28px); margin-bottom: 4px; }
.blog-cat > p { color: var(--muted); margin-bottom: 14px; max-width: 40em; }
.post-list.grid { grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 980px; }
.post-list a.card { padding: 0; }
.post-list a.card b { margin-bottom: 6px; }
.post-list a.card small { display: block; font-size: 13px; color: var(--muted); margin-top: 8px; }
@media (max-width: 640px) { .rel, .post-list.grid { grid-template-columns: 1fr; } }
</style>"""


def faq_html(qa):
    return '<div class="faq">' + "".join(f"<details><summary>{q}</summary><p>{a}</p></details>" for q, a in qa) + "</div>"


def faq_ld(qa):
    return {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": re.sub("<[^>]+>", "", a)}} for q, a in qa]}


def crumbs_ld(url, name):
    trail = [("似顏繪喜帖", "/")] + ([("免費小工具", "/blog/#tools")] if url in GIFT_URLS else [("婚禮籌備", "/blog/")] if (url.startswith("/blog/") and url != "/blog/") or url in TOOLS_URLS else []) + [(name, url)]
    return {"@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": SITE + u} for i, (n, u) in enumerate(trail)]}


def page(url, name, title, desc, ga_title, body, ld=(), robots="index, follow, max-image-preview:large", extra_js="", og_image="/assets/og.jpg", og_alt="", article=None, tool_id=""):
    alts = "".join(f'\n<link rel="alternate" hreflang="{h}" href="{SITE}{u}">' for h, u in ALTS.get(url, []))
    graph = {"@context": "https://schema.org", "@graph": [crumbs_ld(url, name), *ld]}
    alt_tag = f'\n<meta property="og:image:alt" content="{html.escape(og_alt)}">' if og_alt else ""
    art_tags = (f'\n<meta property="article:published_time" content="{article[0]}">'
                f'\n<meta property="article:modified_time" content="{article[1]}">') if article else ""
    head = f"""<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{SITE}{url}">{alts}
<meta property="og:type" content="{'article' if article else 'website'}">
<meta property="og:site_name" content="編織日和">
<meta property="og:title" content="{html.escape(title.rsplit('｜', 1)[0])}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:url" content="{SITE}{url}">
<meta property="og:image" content="{SITE}{og_image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">{alt_tag}
<meta property="og:locale" content="zh_TW">{art_tags}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="{SITE}{og_image}">
<meta name="robots" content="{robots}">
{icons_fonts}
{styles}
{PAGE_CSS}
<!-- wedding 子網域：不放 Travelpayouts、不放 Google 廣告（core §1） -->
<script>(function(c,l,a,r,i,t,y){{if(!/(^|\\.)knittinghiyori\\.com$/.test(location.hostname)||location.pathname.indexOf("/seating/")>-1)return;c[a]=c[a]||function(){{(c[a].q=c[a].q||[]).push(arguments)}};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y)}})(window,document,"clarity","script","zwkk7wkdvq");</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-ZQZHTYTRMQ"></script>
<script>
window.dataLayer=window.dataLayer||[];
function gtag(){{dataLayer.push(arguments);}}
gtag("js",new Date());
gtag("set",{{content_group:"wedding",page_lang:"zh-Hant",page_title:"{ga_title}"{f',tool_id:"{tool_id}"' if tool_id else ""}}});
gtag("config","G-ZQZHTYTRMQ",/[?]hy_debug=1/.test(location.search)?{{cookie_domain:".knittinghiyori.com",debug_mode:true}}:{{cookie_domain:".knittinghiyori.com"}});
</script>
<script type="application/ld+json">
{json.dumps(graph, ensure_ascii=False, indent=1)}
</script>
<meta name="spec-version" content="{SPEC}">
</head>
<body>
"""
    body = re.sub(r'<span class="no">\d\d</span>', '<span class="no">✦</span>', body)
    doc = head + put_nav(header, url) + "\n\n<main>\n" + body + "\n</main>\n\n" + footer + \
        '\n\n<dialog class="zoom" id="zoom"><img alt=""><button type="button" aria-label="關閉">✕</button></dialog>\n' + \
        f"<script>const HY_TPL = {TPL};</script>\n{ANIM}\n{extra_js}{track}\n</body>\n</html>\n"
    out = os.path.join(ROOT, url.strip("/"))
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(doc)
    return url, robots.startswith("index")


def hero(crumb, h1, lead, acts):
    return f"""  <section class="page-hero">
    <div class="wrap">
      <p class="crumb"><a href="/">似顏繪喜帖</a> › {crumb}</p>
      <h1>{h1}</h1>
      <p class="lead">{lead}</p>
      <div class="acts">{acts}</div>
    </div>
  </section>"""


def offer(name, price, desc):
    return {"@type": "Offer", "name": name, "price": str(price), "priceCurrency": "TWD", "description": desc, "availability": "https://schema.org/InStock"}


PROVIDER = {"@type": "Organization", "name": "編織日和 Knitting Hiyori", "url": "https://knittinghiyori.com/"}

# 首頁的區塊，分頁直接沿用（改首頁，分頁跟著變）
def section(sid):
    m = re.search(rf'  <section[^>]*id="{sid}".*?</section>', zh, flags=re.S)
    return m.group(0)


cert_sec = section("cert").replace('href="#quote" data-pick-sy="', 'data-cta="page_quote" data-cta-type="wedding" href="/?sy=')
cert_sec = re.sub(r'href="/\?sy=(\d)"', r'href="/?sy=\1#quote"', cert_sec)
cert_sec = re.sub(r'\s*<a class="more" href="/marriage-certificate/".*?</a>', "", cert_sec)
web_sec = re.sub(r'\s*<a class="more" href="/web-invitation/".*?</a>', "", section("web"))
folio_sec = re.sub(r'\s*<a class="more" href="/caricature/".*?</a>', "", section("portfolio")).replace('style="padding-top:0"', "")
flow_sec = re.search(r'  <section style="padding-top:0">\s*<div class="wrap">\s*<div class="chapter"><span class="no">04</span>.*?</section>', zh, flags=re.S).group(0)
duo_sec = re.search(r'  <section style="padding-top:0">\s*<div class="wrap duo">.*?</section>', zh, flags=re.S).group(0)
faq_all = dict(re.findall(r"<details><summary>(.*?)</summary><p>(.*?)</p></details>", zh))

def faqs(*qs):
    return [(q, faq_all[q]) for q in qs]

def faq_sec(qa, no="FAQ"):
    return f"""  <section id="faq">
    <div class="wrap">
      <div class="chapter"><span class="no">✦</span><div><span class="kicker">{no}</span><h2>常見問題</h2></div></div>
      {faq_html(qa)}
    </div>
  </section>"""

def cta_sec(text, href):
    return f"""  <section style="padding-top:0">
    <div class="wrap">
      <a class="pill" href="{href}" data-cta="page_quote" data-cta-type="wedding">{text} <span class="arr">→</span></a>
    </div>
  </section>"""

BUNDLE = """  <section style="padding-top:0">
    <div class="wrap">
      <div class="bundle" style="grid-template-columns:1fr">
        <div><span class="kicker">All in one</span><h3>想一次搞定？全套方案加送兩份贈品</h3><p>似顏繪＋結婚書約＋網頁電子喜帖＋紙本喜帖四樣都選，加送 Save the Date 分享圖和迎賓板列印檔（例：書約方案 4＋紙本喜帖 30 份，全套 NT$14,130）。同一張似顏繪延伸成整套設計，估價工具會幫你全部勾好，再依需要調整。</p></div>
        <div><a class="pill" href="/?all=1#quote" data-cta="bundle_quote" data-cta-type="wedding">一次估價全套 <span class="arr">→</span></a></div>
      </div>
    </div>
  </section>"""

def read_more(*links):
    """服務頁底部連到相關文章（文章與服務頁互相導引）"""
    return """  <section style="padding-top:0">
    <div class="wrap prose"><span class="kicker">Read more</span><h2>延伸閱讀</h2><ul>""" + "".join(f'<li><a href="{u}" data-cta="related_link" data-cta-type="wedding">{t}</a></li>' for u, t in links) + """</ul></div>
  </section>"""


# ── 部落格共用（文章元件：tools/blog_kit.py；寫作規範：CLAUDE.md「部落格寫作規範」） ──
CATS = [  # (代號, 分類名稱, 一句說明)；每篇的 cat 填代號，部落格首頁照這個順序分區
    ("registration", "結婚登記與法規", "結婚登記要帶什麼、書約怎麼寫、跨國與同婚伴侶的規定，照官方公告整理。"),
    ("planning", "婚禮流程與細節", "歌單、流程、喜帖與婚禮小細節，挑歌挑設計時用得到。"),
]
CAT_NAME = dict((c, n) for c, n, _ in CATS)


def strip(s):
    return re.sub("<[^>]+>", "", s)


def post_url(P):
    return f"/blog/{P['slug']}/"


def check_post(P):
    """每篇的固定元素，少了就停下來（規範見 CLAUDE.md）"""
    s, err = P["slug"], []
    for k in ("cat", "cover", "summary", "cheat", "service"):
        if not P.get(k):
            err.append(f"缺 {k}")
    if P.get("cat") and P["cat"] not in CAT_NAME:
        err.append(f"cat「{P['cat']}」不在 CATS 裡")
    if P.get("summary") and len(P["summary"]) != 3:
        err.append(f"summary 要剛好 3 句（現在 {len(P['summary'])} 句）")
    if P.get("service") and P["service"] not in SERVICES:
        err.append(f"service「{P['service']}」不在 blog_kit.SERVICES 裡")
    n_mid = P["body"].count('class="svc-mid"')
    if n_mid != 1:
        err.append(f"內文中間的情境卡 mid(...) 要剛好 1 張（現在 {n_mid} 張）")
    if P["body"].count(CHEAT) != 1:
        err.append("內文要放 1 次 {CHEAT}（懶人包圖的位置）")
    for k in ("cover", "cheat"):
        c = P.get(k) or {}
        if c and not (c.get("img") and c.get("alt")):
            err.append(f"{k} 要有 img 和 alt")
        if c.get("img") and not os.path.exists(os.path.join(ROOT, "assets", "blog", c["img"])):
            err.append(f"找不到 assets/blog/{c['img']}，先跑 python3 tools/make_blog_img.py {s}")
    if re.search("[–—]", P["body"] + P["title"] + P["desc"] + "".join(q + a for q, a in P["faq"])):
        err.append("有 em dash 或 en dash（—、–），改成逗號、冒號或括號")
    if err:
        sys.exit(f"文章 {s} 沒過檢查：\n- " + "\n- ".join(err))


def links_to(P, url):
    return f'href="{url}' in P["body"] or SERVICES[P["service"]]["url"] == url


def read_more_auto(url):
    """服務頁底部的延伸閱讀：自動列出連到這個服務頁的文章"""
    links = [(post_url(P), strip(P["h1"])) for P in POSTS if links_to(P, url)]
    return read_more(*links) if links else ""


def card(P, cta, small=True):
    c = P["cover"]
    return (f'<a class="card" href="{post_url(P)}" data-cta="{cta}" data-cta-type="wedding"><img src="/assets/blog/{c["img"]}" alt="{html.escape(c["alt"])}" loading="lazy" width="1200" height="630">'
            f'<div><i>{CAT_NAME[P["cat"]]}</i><b>{strip(P["h1"])}</b>' + (f'<span>{P["desc"][:64]}…</span><small>更新 {P["modified"]}</small>' if small else "") + "</div></a>")


def related(P):
    """延伸閱讀：同分類的文章排前面，最多 4 篇（服務頁交給兩張服務卡）"""
    others = sorted((o for o in POSTS if o["slug"] != P["slug"]), key=lambda o: o["modified"], reverse=True)
    others = sorted(others, key=lambda o: o["cat"] != P["cat"])   # 同分類排前面，各自新的在前
    others = others[:4]
    if not others:
        return ""
    return '<h2 id="related">延伸閱讀</h2><div class="rel">' + "".join(
        f'<a href="{post_url(o)}" data-cta="related_link" data-cta-type="wedding"><img src="/assets/blog/{o["cover"]["img"]}" alt="{html.escape(o["cover"]["alt"])}" loading="lazy" width="1200" height="630"><div><i>{CAT_NAME[o["cat"]]}</i><b>{strip(o["h1"])}</b></div></a>'
        for o in others) + "</div>"


def toc(P):
    heads = re.findall(r'<h2 id="([^"]+)"[^>]*>(.*?)</h2>', P["body"])
    names = P.get("toc", {})
    items = [(i, names.get(i, strip(t).rstrip("？?"))) for i, t in heads] + [("faq", "常見問題")]
    return '<ul class="toc" aria-label="文章目錄">' + "".join(f'<li><a href="#{i}">{t}</a></li>' for i, t in items) + "</ul>"



built = []

# ── 結婚書約 ──
cert_qa = faqs("結婚書約 4 種方案差在哪裡？", "同婚可以做嗎？", "結婚書約可以用在台灣以外的國家嗎？印好的書約怎麼寄？", "書約的小圖示可以換成我們的寵物嗎？", "製作要多久？可以趕急件嗎？")
law_sec = """  <section style="padding-top:0">
    <div class="wrap prose">
      <span class="kicker">Two versions</span>
      <h2>同婚版、一般版：書約上的法條文字不一樣</h2>
      <p>結婚書約上會寫雙方「依照哪一條法律」結婚。同性伴侶和異性伴侶適用的法律不同，書約上的法條文字也不一樣。詢價時選好版本，我們會套用對應的文字。</p>
      <div class="law">
        <div><b>一般版</b>依《民法》第 982 條的結婚要件撰寫，適用異性伴侶。</div>
        <div><b>同婚版</b>依《司法院釋字第 748 號解釋施行法》撰寫，適用同性伴侶。</div>
      </div>
      <p class="note-box">登記規定可能調整，登記前請先向戶政事務所確認最新的書約格式與應備文件。同性結婚登記要帶什麼、跨國伴侶能不能登記，整理在<a href="/blog/same-sex-marriage-registration-taiwan/">台灣同性結婚登記全攻略</a>。</p>
    </div>
  </section>"""
cert_body = hero("結婚書約", "似顏繪結婚書約：<br>把你們畫進登記那天的書約",
                 "先畫好你們兩人的全身彩色似顏繪（NT$1,800），再放進手繪邊框的結婚書約。書約有 4 種方案，NT$1,000 起；同婚、非同婚都有對應的法條版本。",
                 '<a class="pill" href="/?sy=4#quote" data-cta="page_quote" data-cta-type="wedding">估價這個方案 <span class="arr">→</span></a><a class="pill ghost" href="#cert">看 4 種方案</a>') + \
    "\n" + cert_sec + "\n" + law_sec + "\n" + flow_sec + "\n" + read_more_auto("/marriage-certificate/") + "\n" + faq_sec(cert_qa) + "\n" + cta_sec("開始估價結婚書約", "/?sy=4#quote") + "\n" + BUNDLE
cert_ld = [{"@type": "Service", "name": "似顏繪結婚書約客製", "serviceType": "結婚書約設計", "areaServed": {"@type": "Country", "name": "Taiwan"}, "provider": PROVIDER,
            "offers": [offer("方案 1：書約設計", 1000, "設計圖面費，交付設計預覽，不含圖檔（另需雙人似顏繪 NT$1,800）"), offer("方案 2：書約設計＋PDF 電子檔", 1600, "可列印的 PDF"),
                       offer("方案 3：書約設計＋印刷 3 張", 2380, "台灣印製，郵局掛號寄台灣地址"), offer("方案 4：設計＋印刷 3 張＋PDF", 2880, "組合價")]}, faq_ld(cert_qa)]
built.append(page("/marriage-certificate/", "結婚書約", "似顏繪結婚書約客製｜同婚版・一般版 4 種方案 NT$1,000 起｜編織日和",
                  "似顏繪結婚書約 4 種方案：設計 NT$1,000、加 PDF NT$1,600、印刷 3 張 NT$2,380、組合價 NT$2,880（另需雙人似顏繪 NT$1,800）。同婚版、一般版用對應的法條文字，8 款書約模板，郵局掛號寄台灣。",
                  "wedding|喜帖|結婚書約|似顏繪結婚書約客製", cert_body, cert_ld))

# ── 似顏繪 ──
cari_qa = faqs("要準備什麼照片？", "可以修改幾次？", "製作要多久？可以趕急件嗎？", "你們會公開我們的作品嗎？", "似顏繪喜帖包含哪些東西？價格怎麼算？")
cari_body = hero("似顏繪", "新人似顏繪：<br>照你們最喜歡的婚紗照畫",
                 "雙人全身彩色似顏繪 NT$1,800，免費修改 2 次；毛小孩、小朋友每位加 NT$800 一起畫進來。這張圖之後可以放進結婚書約和電子喜帖，整套看起來是同一個風格。",
                 '<a class="pill" href="/#quote" data-cta="page_quote" data-cta-type="wedding">開始估價 <span class="arr">→</span></a><a class="pill ghost" href="#portfolio">看作品</a>') + \
    "\n" + folio_sec + "\n" + duo_sec + "\n" + flow_sec + "\n" + read_more_auto("/caricature/") + "\n" + faq_sec(cari_qa) + "\n" + cta_sec("開始估價似顏繪", "/#quote") + "\n" + BUNDLE
cari_ld = [{"@type": "Service", "name": "新人似顏繪客製", "serviceType": "婚禮似顏繪", "areaServed": {"@type": "Country", "name": "Taiwan"}, "provider": PROVIDER,
            "offers": [offer("雙人全身彩色似顏繪", 1800, "免費修改 2 次"), offer("加畫寵物或小孩（每位）", 800, "毛小孩、小朋友一起入鏡")]}, faq_ld(cari_qa)]
built.append(page("/caricature/", "似顏繪", "新人似顏繪客製｜雙人全身彩色 NT$1,800、可加畫寵物｜編織日和",
                  "新人似顏繪：照婚紗照畫雙人全身彩色似顏繪 NT$1,800，免費修改 2 次，加畫寵物或小孩每位 NT$800。西式婚紗、和服、中式禮服都能畫，可延伸做結婚書約與電子喜帖。",
                  "wedding|喜帖|似顏繪|新人似顏繪客製", cari_body, cari_ld, extra_js=""))

# 電子喜帖：直接打開範例
SAMPLES = """  <section style="padding-top:0">
    <div class="wrap prose" style="max-width:none">
      <span class="kicker">Live demo</span>
      <h2>直接打開範例喜帖</h2>
      <p>範例就是成品的樣子，用手機打開最準。右下角可以切換配色。</p>
      <div class="samples">
        <a href="/a/" target="_blank" rel="noopener" data-cta="style_a" data-cta-type="wedding"><b><i>A</i>書約手繪風</b><span>黑線小花和拱門</span><em>打開範例 ↗</em></a>
        <a href="/b/" target="_blank" rel="noopener" data-cta="style_b" data-cta-type="wedding"><b><i>B</i>日系清新</b><span>拉門開場、直書</span><em>打開範例 ↗</em></a>
        <a href="/c/" target="_blank" rel="noopener" data-cta="style_c" data-cta-type="wedding"><b><i>C</i>雪景</b><span>雪山和燈串</span><em>打開範例 ↗</em></a>
        <a href="/a/?photo" target="_blank" rel="noopener" data-cta="style_photo" data-cta-type="wedding"><b><i>♡</i>婚紗照版</b><span>不畫似顏繪，放你們的照片；A、B、C 都能做</span><em>打開範例 ↗</em></a>
      </div>
    </div>
  </section>"""

# 線條小圖示（酒紅線＋粉色塊，跟首頁同色系）
def ico(body):
    return f'<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="#5a2232" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{body}</svg>'

TRUST_ITEMS = [
    ('<path d="M24 5l15 6v11c0 10-6.5 17-15 21C15.5 39 9 32 9 22V11z" fill="#f5dfe0"/><path d="M17 24l5 5 9-10"/>',
     "賓客資料留在你們手上", "喜帖是我們在台灣製作的獨立網頁，不是外部平台或 App。賓客不用下載、不用註冊，也不會被要求留下個資。"),
    ('<rect x="7" y="9" width="34" height="30" rx="5" fill="#f5dfe0"/><path d="M14 18h20M14 25h14M14 32h9"/><path d="M33 29l6 6M39 29l-6 6"/>',
     "全繁體中文，沒有廣告", "頁面上只有你們的內容：沒有簡體字、沒有跳出來的廣告，也沒有別人家的商標。"),
    ('<rect x="5" y="10" width="28" height="20" rx="3"/><path d="M13 36h12M19 30v6"/><rect x="31" y="16" width="12" height="22" rx="3" fill="#f5dfe0"/><path d="M35.5 34h3"/>',
     "手機、電腦都好讀", "先照手機畫面設計，賓客在 LINE 裡點開就能看；用電腦打開版面一樣完整。"),
    ('<circle cx="16" cy="18" r="7" fill="#f5dfe0"/><circle cx="31" cy="15" r="6"/><circle cx="33" cy="31" r="7" fill="#e6a9b5"/><circle cx="17" cy="33" r="5"/>',
     "文字、照片、配色可以換", "名字、日期、流程、Dress code 和照片都照你們的寫；每種風格有幾款配色可選。動畫、版型和字型是固定設計，這樣才能把品質和交期顧好。"),
    ('<rect x="6" y="12" width="26" height="28" rx="3" fill="#f5dfe0"/><rect x="14" y="7" width="28" height="28" rx="3" fill="#fffaf7"/><path d="M18 30l7-8 5 5 4-4 6 7"/><circle cx="33" cy="15" r="2.5"/>',
     "最多放 20 張照片", "婚紗照、生活照都可以，做成左右滑的照片區，點開看大圖。"),
    ('<rect x="9" y="6" width="30" height="36" rx="4" fill="#f5dfe0"/><path d="M16 16h16M16 23h16M16 30h9"/><path d="M28 32l3 3 6-7"/>',
     "出席回覆用你們自己的表單", "回覆表單由你們用習慣的 Google 表單或 SurveyCake 建立，喜帖放上連結。回覆直接進你們的帳號，我們拿不到賓客的個人資料。"),
    ('<path d="M20 28l8-8"/><path d="M23 13l4-4a7 7 0 0 1 10 10l-4 4"/><path d="M25 35l-4 4a7 7 0 0 1-10-10l4-4"/><rect x="28" y="30" width="15" height="11" rx="2" fill="#f5dfe0"/>',
     "專屬網址＋分享預覽圖", "每對新人一個網址（用婚禮日期和英文名），貼到 LINE、Facebook 會出現你們的預覽圖。不讓搜尋引擎收錄，只有拿到連結的人看得到。"),
    ('<rect x="7" y="10" width="34" height="31" rx="4" fill="#f5dfe0"/><path d="M7 19h34M16 6v8M32 6v8"/><path d="M17 30l5 5 9-10"/>',
     "交付起 3 個月保證打得開", "從交付當天算起 3 個月內網址都有效，婚禮後也能回來看；想放久一點，每延長 1 個月 NT$600。"),
]
TRUST = """  <section style="padding-top:0">
    <div class="wrap prose" style="max-width:none">
      <span class="kicker">Peace of mind</span>
      <h2>寄給長輩和朋友之前，你可能想知道的事</h2>
      <div class="trust">
""" + "\n".join(f"        <div>{ico(i)}<div><b>{t}</b><p>{d}</p></div></div>" for i, t, d in TRUST_ITEMS) + """
      </div>
    </div>
  </section>"""

# 三步驟（每一步一張小插圖）
STEP_ART = [
    # 1. 手機上的估價單＋信封
    '<svg viewBox="0 0 220 130" aria-hidden="true" fill="none" stroke="#5a2232" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
    '<ellipse cx="110" cy="118" rx="88" ry="7" fill="#f5dfe0" stroke="none"/>'
    '<rect x="48" y="8" width="62" height="108" rx="10" fill="#fffaf7"/><path d="M70 16h18"/>'
    '<rect x="57" y="28" width="44" height="10" rx="3" fill="#f5dfe0"/><path d="M58 48h10M74 48h26M58 58h10M74 58h20M58 68h10M74 68h24"/>'
    '<path d="M58 82h42"/><path d="M80 92h20" stroke-width="3"/>'
    '<rect x="57" y="100" width="44" height="10" rx="5" fill="#e6a9b5"/>'
    '<g transform="translate(122 46) rotate(-8)"><rect width="66" height="44" rx="4" fill="#fffaf7"/><path d="M2 3l31 22L64 3"/><circle cx="33" cy="30" r="6" fill="#e6a9b5"/></g>'
    '<path d="M114 40c6-8 14-10 22-8" stroke-dasharray="3 5"/></svg>',
    # 2. 報價單＋勾勾
    '<svg viewBox="0 0 220 130" aria-hidden="true" fill="none" stroke="#5a2232" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
    '<ellipse cx="110" cy="118" rx="88" ry="7" fill="#f5dfe0" stroke="none"/>'
    '<path d="M60 10h70l14 14v90H60z" fill="#fffaf7"/><path d="M130 10v14h14"/>'
    '<path d="M72 34h40M72 46h52M72 58h46M72 70h52"/><path d="M72 88h22M108 88h24" stroke-width="3"/>'
    '<circle cx="150" cy="92" r="20" fill="#e6a9b5"/><path d="M141 92l7 7 12-14" stroke-width="2.4"/>'
    '<path d="M40 40l-8-4M40 54h-10M40 68l-8 4"/></svg>',
    # 3. 手機上的成品喜帖＋照片＋愛心
    '<svg viewBox="0 0 220 130" aria-hidden="true" fill="none" stroke="#5a2232" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
    '<ellipse cx="110" cy="118" rx="88" ry="7" fill="#f5dfe0" stroke="none"/>'
    '<g transform="translate(30 30) rotate(-10)"><rect width="46" height="56" rx="3" fill="#fffaf7"/><rect x="5" y="5" width="36" height="36" fill="#f5dfe0"/><path d="M8 38l10-12 8 8 6-5 9 9"/></g>'
    '<rect x="84" y="8" width="62" height="108" rx="10" fill="#fffaf7"/><path d="M106 16h18"/>'
    '<path d="M98 76V46a17 17 0 0 1 34 0v30z" fill="#f5dfe0"/><path d="M104 32c2-4 6-6 11-6"/>'
    '<path d="M96 88h38M102 98h26"/>'
    '<path d="M174 40c-9-6-12-11-10-15 2-3 7-3 10 1 3-4 8-4 10-1 2 4-1 9-10 15z" fill="#e6a9b5"/>'
    '<path d="M164 70l18-6M166 84l16 2" stroke-dasharray="3 5"/></svg>',
]
STEP_TXT = [
    ("估價、寄出詢價信", "在估價工具選風格和配色（要不要加似顏繪也在這裡選），價格馬上算好，按一下就寄出詢價信。", "看得到總價才寄，不用先私訊問價。"),
    ("確認報價、付款", "我們回信確認細節和最終報價，附上匯款帳號；收到全額匯款就幫你們排進製作。", "開始畫草稿前取消可以全額退款。"),
    ("給資料與照片、看草稿、交付", "寄來喜帖文字和照片，我們做好草稿給你們確認，修改後交付專屬網址和分享預覽圖。", "一般約 4～5 週，建議婚禮前 2 個月詢價。"),
]
STEPS = """  <section style="padding-top:0">
    <div class="wrap prose" style="max-width:none">
      <span class="kicker">How to order</span>
      <h2>簡單三步驟訂購</h2>
      <ol class="steps">
""" + "\n".join(f'        <li><span class="no">STEP {i + 1}</span>{art}<b>{t}</b><p>{d}</p><small>{n}</small></li>' for i, (art, (t, d, n)) in enumerate(zip(STEP_ART, STEP_TXT))) + """
      </ol>
    </div>
  </section>"""

# ── 電子喜帖 ──
web_qa = faqs("電子喜帖可以用多久？會被搜尋到嗎？", "可以修改幾次？", "製作要多久？可以趕急件嗎？", "怎麼付款？什麼時候開始製作？")
web_body = hero("電子喜帖", "網頁電子喜帖：<br>手機一點就開，賓客線上回覆出席",
                "把你們的似顏繪做成喜帖網頁：開場動畫、婚禮倒數、婚宴流程、Dress code、地圖、加入行事曆、出席回覆都在裡面。3 種風格同價 NT$3,800，搭配雙人似顏繪 NT$1,800；不畫似顏繪、改放婚紗照的婚紗照版，總價就是 NT$3,800。",
                '<a class="pill" href="/?web=A#quote" data-cta="page_quote" data-cta-type="wedding">開始估價 <span class="arr">→</span></a><a class="pill ghost" href="#web">看 3 種風格</a>') + \
    "\n" + web_sec + "\n" + SAMPLES + "\n" + TRUST + "\n" + STEPS + "\n" + read_more_auto("/web-invitation/") + "\n" + faq_sec(web_qa) + "\n" + cta_sec("開始估價電子喜帖", "/?web=A#quote") + "\n" + BUNDLE
web_ld = [{"@type": "Service", "name": "似顏繪網頁電子喜帖", "serviceType": "電子喜帖設計", "areaServed": {"@type": "Country", "name": "Taiwan"}, "provider": PROVIDER,
           "offers": [offer("網頁電子喜帖（3 種風格同價）", 3800, "交付起 3 個月上線與維護"), offer("網頁電子喜帖婚紗照版（不畫似顏繪）", 3800, "放新人的婚紗照，交付起 3 個月上線與維護"), offer("延長上線（每月）", 600, "交付 3 個月後每延長 1 個月")]}, faq_ld(web_qa)]
built.append(page("/web-invitation/", "電子喜帖", "網頁電子喜帖客製｜似顏繪＋出席回覆、地圖、倒數 3 種風格 NT$3,800｜編織日和",
                  "似顏繪網頁電子喜帖：開場動畫、婚禮倒數、流程、Dress code、地圖、加入行事曆、出席回覆。書約手繪風、日系清新、雪景 3 種風格同價 NT$3,800，網址不公開、不被搜尋引擎收錄。",
                  "wedding|喜帖|電子喜帖|似顏繪網頁電子喜帖", web_body, web_ld))

# ── 紙本喜帖（2026-11-21 新增，價格與規格由 Alison 提供） ──
ENV = ["橘", "紅", "酒紅", "奶茶", "咖啡", "深咖啡", "駝色", "米白", "淺卡其", "淺綠", "橄欖綠", "墨綠", "淺灰", "灰", "深藍", "乾燥玫瑰", "淺粉", "灰紫", "淺灰白", "白", "白（無字）"]
PAPER_FOLIO = [
    ("paper-invitation-welcome-pink-two-pages", "紙本喜帖作品：粉色花園，正面 Welcome 似顏繪、背面邀請資訊", "兩頁設計・粉色花園", 800, 1066),
    ("paper-invitation-garden-cats", "紙本喜帖作品：花拱門下的新人和兩隻貓", "花拱門＋兩隻貓", 700, 935),
    ("paper-invitation-beach-cats", "紙本喜帖作品：海邊的新人和兩隻虎斑貓", "海邊＋虎斑貓", 700, 935),
    ("paper-invitation-beach-heart", "紙本喜帖作品：海邊主題的邀請頁，愛心框裡放似顏繪", "海邊邀請頁", 700, 933),
    ("paper-invitation-welcome-black-dress", "紙本喜帖作品：黑色禮服新娘和西裝新郎在花拱門前", "黑色禮服・花拱門", 700, 935),
    ("paper-invitation-red-wedding-day", "紙本喜帖作品：紅底 Happy Wedding Day，新郎掀起頭紗", "紅底・Wedding Day", 700, 935),
    ("paper-invitation-timeline-dress-code", "紙本喜帖作品：婚禮流程時間軸與 Dress code 色票", "流程與 Dress code 頁", 700, 933),
]
paper_folio = """  <section id="portfolio">
    <div class="wrap">
      <div class="chapter"><span class="no">✦</span><div><span class="kicker">Portfolio</span><h2>紙本喜帖作品</h2><p>可以沿用作品集的設計，也可以討論新的設計；兩種都會收設計費，確保每一份都符合你們。點圖可以放大。</p></div></div>
      <div class="folio-grid" id="folio">
""" + "\n".join(f'        <figure class="rv" style="--i:{i % 4}" data-src="/assets/paper/{f}.webp"><img src="/assets/paper/{f}.webp" alt="{alt}" width="{w}" height="{h}" loading="lazy"><figcaption>{cap}</figcaption></figure>' for i, (f, alt, cap, w, h) in enumerate(PAPER_FOLIO)) + """
      </div>
    </div>
  </section>"""
paper_spec = """  <section style="padding-top:0">
    <div class="wrap prose">
      <span class="kicker">What you get</span>
      <h2>價格與規格</h2>
      <ul>
        <li><b>固定正反兩頁，設計費 NT$2,500</b>：正面是似顏繪封面，背面是邀請細節與婚宴流程（不做單頁）。背景主題依你們的婚禮客製；複雜的設計另外報價。</li>
        <li><b>信封顏色要先選定</b>：詢價時請從色卡選一個顏色，確定後才排印刷。</li>
        <li><b>印刷每份 NT$105</b>：同款式 <b>30 份起印</b>（30 份 NT$3,150）。</li>
        <li><b>一組包含</b>：1 張喜帖（148×105mm，300 磅雪銅紙）、1 個信封（185×125mm，燙金 Save the Date）、1 枚信封貼紙（古銅色玫瑰蠟封貼，直徑 3cm，背面有雙面膠）。</li>
        <li><b>只寄台灣地址</b>；只提供給訂製似顏繪的新人加購。</li>
        <li>建議在<b>需要拿到喜帖的 4～5 週前</b>訂製。</li>
      </ul>
      <div class="folio-grid" style="margin-top:22px">
        <figure data-src="/assets/paper/card-size-save-the-date.webp"><img src="/assets/paper/card-size-save-the-date.webp" alt="信封尺寸 18.5×12.5cm，燙金 Save the Date" width="900" height="593" loading="lazy"><figcaption>信封 18.5×12.5cm</figcaption></figure>
        <figure data-src="/assets/paper/envelope-burgundy-photo.webp"><img src="/assets/paper/envelope-burgundy-photo.webp" alt="酒紅色信封，燙金 Save the Date 實拍" width="900" height="609" loading="lazy"><figcaption>燙金 Save the Date 實拍</figcaption></figure>
        <figure data-src="/assets/paper/seal-sticker-rose.webp"><img src="/assets/paper/seal-sticker-rose.webp" alt="古銅色玫瑰蠟封信封貼紙" width="500" height="518" loading="lazy"><figcaption>古銅色玫瑰信封貼</figcaption></figure>
      </div>
    </div>
  </section>"""
env_sec = """  <section id="envelope" style="padding-top:0">
    <div class="wrap prose">
      <span class="kicker">Envelope colors</span>
      <h2>信封顏色：21 色</h2>
      <p>下訂時備註信封編號就可以。顏色名稱只是方便溝通，實際以色卡為準。</p>
      <div class="folio-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        <figure data-src="/assets/paper/envelope-colors-1-12.webp"><img src="/assets/paper/envelope-colors-1-12.webp" alt="信封色卡 1 到 12 號" width="900" height="1030" loading="lazy"><figcaption>1～12 號</figcaption></figure>
        <figure data-src="/assets/paper/envelope-colors-13-21.webp"><img src="/assets/paper/envelope-colors-13-21.webp" alt="信封色卡 13 到 21 號" width="900" height="797" loading="lazy"><figcaption>13～21 號</figcaption></figure>
      </div>
      <p style="margin-top:16px">""" + "、".join(f"{i + 1}. {c}" for i, c in enumerate(ENV)) + """</p>
    </div>
  </section>"""
paper_flow = """  <section style="padding-top:0">
    <div class="wrap">
      <div class="chapter"><span class="no">✦</span><div><span class="kicker">How to order</span><h2>訂製步驟</h2><p>確認細節與報價後，我們會提供帳戶，請用匯款付款（目前還沒有信用卡付款）。</p></div></div>
      <ol class="flow">
        <li class="rv"><b>估價＋寄信</b><span>用估價工具勾選，寫好詢價信，附上婚紗照</span></li>
        <li class="rv" style="--i:1"><b>討論設計</b><span>似顏繪、喜帖、結婚書約一起確認</span></li>
        <li class="rv" style="--i:2"><b>確認樣式後下訂</b><span>收到報價與帳戶，匯款後開始製作</span></li>
        <li class="rv" style="--i:3"><b>備註信封顏色</b><span>下訂喜帖時寫信封編號（1～21）</span></li>
        <li class="rv" style="--i:4"><b>印刷寄送</b><span>台灣印製，寄到台灣地址</span></li>
      </ol>
    </div>
  </section>"""
paper_qa = [
    ("紙本喜帖多少錢？", "兩頁設計費 NT$2,500，印刷每份 NT$105，同款式 30 份起印（30 份是 NT$3,150）。另外需要雙人全身彩色似顏繪 NT$1,800；複雜的設計另外報價。"),
    ("一組紙本喜帖包含什麼？", "1 張喜帖（148×105mm，300 磅雪銅紙）、1 個信封（185×125mm，燙金 Save the Date，21 色可選）、1 枚古銅色玫瑰信封貼紙（直徑 3cm）。"),
    ("可以只印喜帖、不訂似顏繪嗎？", "不行。印刷喜帖只提供給訂製似顏繪與喜帖設計的新人加購。可以沿用作品集的設計，也可以討論新設計，兩種都會收設計費。"),
    ("要多久前訂？可以寄到國外嗎？", "建議在需要拿到喜帖的 4～5 週前訂製。紙本喜帖只寄台灣地址；海外新人可以選網頁電子喜帖。"),
    ("怎麼付款？", "確認細節與報價後，我們會提供帳戶，請用匯款付款；目前還沒有信用卡付款。"),
]
paper_body = hero("紙本喜帖", "似顏繪紙本喜帖：<br>把你們的似顏繪印成喜帖",
                  "用你們的似顏繪設計兩頁喜帖，連同燙金信封和蠟封貼紙一起印好。兩頁設計 NT$2,500，印刷每份 NT$105（30 份起），只寄台灣。",
                  '<a class="pill" href="/?paper=1#quote" data-cta="page_quote" data-cta-type="wedding">開始估價 <span class="arr">→</span></a><a class="pill ghost" href="#portfolio">看作品</a>') + \
    "\n" + paper_folio + "\n" + paper_spec + "\n" + env_sec + "\n" + paper_flow + "\n" + read_more_auto("/paper-invitation/") + "\n" + faq_sec(paper_qa) + "\n" + cta_sec("開始估價紙本喜帖", "/?paper=1#quote") + "\n" + BUNDLE
paper_ld = [{"@type": "Service", "name": "似顏繪紙本喜帖", "serviceType": "紙本喜帖設計與印刷", "areaServed": {"@type": "Country", "name": "Taiwan"}, "provider": PROVIDER,
             "offers": [offer("紙本喜帖 兩頁設計", 2500, "可沿用作品集設計或討論新設計"), offer("紙本喜帖 印刷（每份）", 105, "同款式 30 份起印，含信封與信封貼紙，只寄台灣")]}, faq_ld(paper_qa)]
built.append(page("/paper-invitation/", "紙本喜帖", "似顏繪紙本喜帖客製｜兩頁設計 NT$2,500、每份 NT$105 起印｜編織日和",
                  "似顏繪紙本喜帖：兩頁設計 NT$2,500，印刷每份 NT$105、30 份起印，含 148×105mm 300 磅雪銅喜帖、燙金 Save the Date 信封（21 色）與玫瑰蠟封貼紙。只寄台灣，建議 4～5 週前訂製。",
                  "wedding|喜帖|紙本喜帖|似顏繪紙本喜帖", paper_body, paper_ld))

# ── 關於我們（文字依 Alison 2026-11-21 提供） ──
about_body = hero("關於我們", "關於我們",
                  "似顏繪喜帖是「編織日和」的接案服務。我們自己也是同婚伴侶，相信好的設計能帶來美感，也帶來力量。",
                  '<a class="pill" href="/#quote" data-cta="page_quote" data-cta-type="wedding">開始估價 <span class="arr">→</span></a>') + """
  <section style="padding-top:0">
    <div class="wrap prose">
      <h2>我們自己也是同婚伴侶</h2>
      <p>我們走過同婚登記，知道挑書約、確認法條文字時那份小小的緊張。所以每一份結婚書約，我們都會依照你們的狀況套用對應的版本：同婚版依《司法院釋字第 748 號解釋施行法》，一般版依《民法》第 982 條。</p>
      <p>不管你們是誰，都值得一份畫得像你們、看了會笑的喜帖和書約。</p>
      <h2>相信好的設計</h2>
      <p>我們相信好的設計，會為重要的日子帶來美感，也帶來力量。品牌由 Zoe 主筆，並和散居各地、同樣過著數位遊牧生活的設計師朋友合作，一起打造屬於你們的似顏繪、結婚書約和電子喜帖。</p>
      <h2>讓台灣的設計被世界看到</h2>
      <p>我們未來也想把服務帶到歐美、日本和西語國家，讓台灣的設計力與品牌被世界看到。網站已經有 <a href="/en/">English</a>、<a href="/ja/">日本語</a>、<a href="/es/">Español</a> 版本，海外的新人也可以找我們畫似顏繪、做電子喜帖。</p>
      <h2>我們也在做的事</h2>
      <p>除了喜帖，我們也經營<a href="https://knittinghiyori.com/">編織日和</a>網站，以及數位遊牧主題的 YouTube 頻道<a href="https://www.youtube.com/@coffeebreak.Japanese" rel="noopener" target="_blank">「1 Hour Pomodoro 25/5 🏙️ | Focus World」</a>。未來，我們期盼成為完全的數位遊牧工作者。</p>
      <h2>聯絡我們</h2>
      <p>請用 Email 聯繫 Zoe<br>Email：<a href="mailto:theperfectmatchfilters@gmail.com">theperfectmatchfilters@gmail.com</a></p>
      <p>也可以先用<a href="/#quote">估價工具</a>選好項目，會自動寫好一封詢價信。</p>
    </div>
  </section>"""
built.append(page("/about/", "關於我們", "關於我們｜同婚伴侶經營的似顏繪喜帖・編織日和",
                  "編織日和的似顏繪喜帖由同婚伴侶經營：相信好的設計帶來美感與力量，與各地數位遊牧的設計師朋友合作，打造似顏繪、結婚書約與電子喜帖。",
                  "wedding|喜帖|關於我們|同婚伴侶經營的似顏繪喜帖", about_body))

# ── 婚禮座位小工具（2026-11-30 Alison；程式 assets/seating.js、樣式 assets/seating.css、範本 seating/template.xlsx） ──
SEAT_FAQ = [
    ("婚宴座位表 Excel 範本哪裡下載？", "這頁上方和「婚宴座位表 Excel 範本下載」那一段都可以免費下載，不用註冊。範本有賓客名單、群組清單、桌次設定三個分頁和填寫說明，用 Excel、Google 試算表或 Numbers 都能填，填好上傳就會自動排桌。"),
    ("可以只拿 Excel 範本當婚禮賓客名單嗎？", "可以。「賓客名單」分頁有姓名、人數、出席、是誰的親友、群組、飲食、兒童椅和備註，不排座位也能用來整理名單。「出席」選不出席的人不會排座位，但下載 Excel 時會留在名單裡；自己加的電話、地址欄位也會原樣保留。"),
    ("列印可以印出圓桌座位圖嗎？", "可以。按「列印」會先印每一桌的圓桌圖：座位點依兩位新人的親友上色，每組名字放在他們的座位旁邊；後面接著每桌名單和依姓名查座位的表，可以給餐廳和招待。"),
    ("賓客名單會被上傳嗎？", "不會。名單只在你的瀏覽器裡讀取和儲存，不會傳到我們或任何伺服器；GA4 流量分析也只記錄用了哪些按鈕，不記錄任何名字。"),
    ("可以用 Google 試算表或 Numbers 填嗎？", "可以。把範本上傳到 Google 試算表或用 Numbers 打開，填好後下載成 Excel（.xlsx）或 CSV，再回來這頁上傳。"),
    ("一家人或攜伴要怎麼填？", "一家人、一對情侶寫在同一列，「人數」填總共幾位，排桌時會整組坐在一起。想讓不同列的人同桌，「要同桌」填一樣的代號（例如 A1）。"),
    ("可以設定誰不跟誰坐嗎？", "可以。在第 3 步「誰不跟誰坐」選兩位按加入，或在 Excel 範本的「不要同桌」欄填對方姓名（多人用頓號隔開）。自動排桌不會把他們排在同一桌；手動換到同一桌時，會跳出提醒。"),
    ("換手機或電腦，排好的座位還在嗎？", "名單存在原本那台裝置的瀏覽器裡。換裝置前按「下載座位表 Excel」，在新裝置上傳這份檔案，就會照原本的桌號接著排。"),
    ("用手機可以排座位嗎？", "可以。手機上點一下名字，再點要去的桌子就能換桌；電腦可以直接拖拉。"),
    ("同性伴侶也可以用嗎？", "可以。這個工具不用選新郎、新娘：在第 1 步填兩位新人的名字，關係就會顯示成「名字方」，Excel 範本在「群組清單」分頁填名字，下拉選單也會跟著變。沒填名字就顯示「新人A方／新人B方」。"),
    ("婚宴一桌坐幾個人？要排幾桌？", "台灣婚宴常見 10～12 人的圓桌，主桌常坐 12 位，請以餐廳的桌型為準，在第 2 步調整。工具會依總人數建議桌數，並預留約一成空位，因為一家人不拆開坐，每桌常會空一兩個位子。"),
]
seat_body = hero('<a href="/blog/">婚禮籌備</a> › 婚禮座位小工具', "婚禮座位表產生器<br>Excel 範本下載，自動排圓桌",
                 "免費的婚宴排桌工具：下載 Excel 範本給爸媽一起填，上傳後依兩位新人各自的親友和群組自動分桌，再用手指或滑鼠微調。排好可以下載 Excel、列印，或複製文字傳給餐廳。同性、異性伴侶都適用，名單只存在你的瀏覽器。",
                 '<a class="pill" href="#tool">開始排座位 <span class="arr">→</span></a>'
                 '<a class="pill ghost" href="/seating/template.xlsx" download="婚宴座位表Excel範本.xlsx" data-cta="seat_template_hero" data-cta-type="wedding">⬇ 下載 Excel 範本</a>') + """
  <link rel="stylesheet" href="/assets/seating.css?v=6">
  <section class="seat-sec" id="tool">
    <div class="wrap">
      <div class="seat-app">
        <ol class="seat-steps" aria-label="步驟"><li><a href="#s-list-card">① 名單</a></li><li><a href="#s-tables-card">② 桌次</a></li><li><a href="#s-board-card">③ 排桌</a></li><li><a href="#s-export">④ 匯出</a></li></ol>

        <div class="seat-card" id="s-list-card">
          <span class="kicker">Step 1</span>
          <h2>放進賓客名單</h2>
          <p>一列填一組客人（一家人寫一列）。範本有下拉選單和填寫說明，填好存檔再上傳。</p>
          <div class="seat-names"><label>新人 A 的名字<input id="s-name-a" maxlength="12" autocomplete="off" placeholder="例：小明"></label><label>新人 B 的名字<input id="s-name-b" maxlength="12" autocomplete="off" placeholder="例：阿華"></label><p>同性、異性伴侶都適用：填了名字，「關係」會顯示成「小明方／阿華方」，不用選新郎新娘。</p></div>
          <div class="seat-demo" id="s-demo" hidden><b>👀 下面是範例名單</b>，先看看排好的樣子（可以點名字換桌、下載或列印試試）。上傳你們的名單或手動加一組，範例就會自動換掉。<button type="button" id="s-demo-clear">清空範例，從頭開始</button></div>
          <div class="seat-acts">
            <a class="pill ghost" href="/seating/template.xlsx" download="婚宴座位表Excel範本.xlsx" data-cta="seat_template" data-cta-type="wedding">⬇ 下載 Excel 範本</a>
            <label class="pill">⬆ 上傳填好的名單<input type="file" id="s-file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden></label>
          </div>
          <div class="seat-drop" id="s-drop">電腦上也可以把 .xlsx 或 .csv 檔案拖到這裡</div>
          <div id="s-report" hidden aria-live="polite"></div>
          <details class="seat-add">
            <summary>＋ 手動加一組</summary>
            <form id="s-add" class="seat-form" autocomplete="off">
              <label>姓名<input name="name" required maxlength="40" placeholder="例：王小明一家"></label>
              <label>人數<input name="n" type="number" min="1" max="30" value="1" inputmode="numeric"></label>
              <label>關係<select name="side"><option value="">（不分）</option><option value="男方">新人A方</option><option value="女方">新人B方</option><option value="共同">共同</option></select></label>
              <label>群組<input name="group" maxlength="20" placeholder="例：大學同學"></label>
              <button class="pill" type="submit">加入</button>
            </form>
          </details>
          <div id="s-guests"></div>
        </div>

        <div class="seat-card" id="s-tables-card">
          <span class="kicker">Step 2</span>
          <h2>設定桌次</h2>
          <p>中式圓桌一般坐 10～12 位。上傳的 Excel 有填「桌次設定」分頁的話，會照那份設定。</p>
          <div class="seat-set">
            <label>每桌幾位<input id="s-seats" type="number" min="1" max="30" value="10" inputmode="numeric"></label>
            <label>幾桌（不含主桌）<input id="s-count" type="number" min="1" max="200" value="1" inputmode="numeric"></label>
            <label class="chk"><input id="s-main" type="checkbox" checked>有主桌</label>
            <label>主桌幾位<input id="s-main-seats" type="number" min="1" max="30" value="12" inputmode="numeric"></label>
            <button class="pill ghost" type="button" id="s-apply">套用桌次</button>
          </div>
          <p class="seat-hint" id="s-suggest"></p>
        </div>

        <div class="seat-card" id="s-board-card">
          <span class="kicker">Step 3</span>
          <h2>排桌與微調</h2>
          <div class="seat-acts">
            <button class="pill" type="button" id="s-auto">自動排桌 <span class="arr">→</span></button>
            <button class="pill ghost" type="button" id="s-clear-seats">全部拿下來重排</button>
          </div>
          <details class="seat-avoid" open>
            <summary>🚫 誰不跟誰坐 <span id="s-avoid-n"></span></summary>
            <div class="seat-avoid-row">
              <select id="s-avoid-a" aria-label="第一位"></select><span class="x">✕</span>
              <select id="s-avoid-b" aria-label="第二位"></select>
              <button class="pill ghost" type="button" id="s-avoid-add">加入</button>
            </div>
            <ul id="s-avoid-list"></ul>
          </details>
          <p class="seat-hint" id="s-hint"></p>
          <div class="seat-legend"><span class="a">新人A方</span><span class="b">新人B方</span></div>
          <div class="seat-warn" id="s-warn" aria-live="polite"></div>
          <div class="seat-pool" id="s-pool"></div>
          <div class="seat-board" id="s-board"></div>
        </div>

        <div class="seat-card" id="s-export">
          <span class="kicker">Step 4</span>
          <h2>匯出座位表</h2>
          <p>Excel 裡有「座位結果」（給餐廳）、「查座位（依姓名）」（給收禮桌）和可以再上傳的名單。</p>
          <div class="seat-acts">
            <button class="pill" type="button" id="s-xlsx">⬇ 下載座位表 Excel</button>
            <button class="pill ghost" type="button" id="s-printbtn">🖨 列印／存 PDF</button>
            <button class="pill ghost" type="button" id="s-copy">複製文字給餐廳</button>
          </div>
        </div>

        <p class="seat-privacy"><span>🔒 名單只存在這台裝置的瀏覽器，不會上傳。</span><button type="button" id="s-reset">清除這台裝置的名單</button></p>
      </div>
    </div>
  </section>
  <section style="padding-top:0">
    <div class="wrap">
      <div class="chapter"><span class="no">✦</span><div><span class="kicker">How to</span><h2>3 步驟排好婚禮座位表</h2></div></div>
      <div class="seat-how">
        <div><span class="n">1</span><b>大家一起填名單</b><p>把 Excel 範本傳給爸媽和另一半，兩邊的親友各自填。一家人寫一列，填總人數就好。</p></div>
        <div><span class="n">2</span><b>上傳，自動分桌</b><p>同一群組的人會盡量坐一起；在 Excel 或網頁上設定「誰不跟誰坐」，這些人不會被排在一起，指定主桌的先放好。</p></div>
        <div><span class="n">3</span><b>微調、匯出</b><p>點名字再點桌子就能換位置。排好下載 Excel 給餐廳，或印出「依姓名查座位」放在收禮桌。</p></div>
      </div>
    </div>
  </section>
  <section style="padding-top:0" id="download">
    <div class="wrap prose">
      <span class="kicker">Free template</span><h2 id="excel">婚宴座位表 Excel 範本下載</h2>
      <p>免費下載，不用註冊。用 Excel、Google 試算表或 Numbers 都能開，填好再回到這頁上傳，就會自動排成圓桌座位表。</p>
      <ul class="check">
        <li><b>賓客名單</b>：姓名、人數、出席、是誰的親友、群組、指定桌、誰不跟誰坐、兒童椅、飲食，大多有下拉選單。不排座位，也可以當婚禮賓客名單用；想加電話、地址，加在最右邊就會一直保留。</li>
        <li><b>群組清單</b>：先填兩位新人的名字和群組（家人、大學同學、公司同事），名單裡就能用選的。</li>
        <li><b>桌次設定</b>：自己決定桌名和每桌人數，主桌 12 人、一般桌 10 人都可以改。</li>
        <li><b>填寫說明</b>：一步一步寫好，給雙方家長一起填也看得懂。</li>
      </ul>
      <p><a class="pill ghost" href="/seating/template.xlsx" download="婚宴座位表Excel範本.xlsx" data-cta="seat_template" data-cta-type="wedding">⬇ 下載婚宴座位表 Excel 範本</a></p>
    </div>
  </section>
  <section style="padding-top:0">
    <div class="wrap prose">
      <span class="kicker">Guide</span><h2 id="tips">婚宴座位怎麼排？5 個原則</h2>
      <ol>
        <li><b>先排主桌</b>：雙方爸媽和重要長輩。台灣婚宴常見 10～12 人圓桌，主桌常坐 12 位；在 Excel 的「指定桌」選「主桌」，自動排桌會先放好。</li>
        <li><b>兩邊親友分區，同一群朋友坐一桌</b>：「關係」選是哪一位新人的親友，「群組」填大學同學、公司同事，熟的人會盡量坐在一起。</li>
        <li><b>一家人、情侶不拆開</b>：寫在同一列、人數填總數；不同列想坐一起，「要同桌」填一樣的代號。</li>
        <li><b>有心結的人分開坐</b>：前任、不合的親戚，在「誰不跟誰坐」設定一次，自動排桌就不會排在一起。</li>
        <li><b>每桌留一兩個空位，特殊需求標清楚</b>：臨時多來的人有位子坐；素食、兒童椅會寫進給餐廳的座位表。</li>
      </ol>
      <p>同性伴侶、跨國伴侶都一樣好用：不用選新郎新娘，填兩位新人的名字就好。想看完整步驟、主桌坐誰、一桌幾人，可以讀<a href="/blog/wedding-seating-chart/">婚宴座位怎麼排</a>。</p>
    </div>
  </section>
  <section style="padding-top:0">
    <div class="wrap">
      <div class="bundle" style="grid-template-columns:1fr">
        <div><span class="kicker">Welcome board</span><h3>座位排好了，迎賓板也準備好了嗎？</h3><p>我們把新人畫成雙人全身彩色似顏繪（NT$1,800），可以延伸成結婚書約、電子喜帖和紙本喜帖。四樣都選的全套方案，加送 Save the Date 分享圖和迎賓板列印檔。</p></div>
        <div class="acts" style="display:flex;gap:10px;flex-wrap:wrap"><a class="pill" href="/?all=1#quote" data-cta="seat_service" data-cta-type="wedding">估價全套方案 <span class="arr">→</span></a><a class="pill ghost" href="/caricature/" data-cta="seat_caricature" data-cta-type="wedding">先看似顏繪</a></div>
      </div>
    </div>
  </section>
""" + faq_sec(SEAT_FAQ) + """
  <div class="seat-print" id="s-print" aria-hidden="true"></div>
  <div class="seat-toast" id="s-toast" role="status" hidden></div>"""
seat_ld = [{"@type": "WebApplication", "name": "婚禮座位表小工具", "url": SITE + "/seating/", "applicationCategory": "UtilitiesApplication",
            "operatingSystem": "Any", "inLanguage": "zh-Hant-TW", "isAccessibleForFree": True, "publisher": PROVIDER,
            "offers": {"@type": "Offer", "price": "0", "priceCurrency": "TWD"},
            "description": "免費婚禮座位表產生器：上傳 Excel 賓客名單，依兩位新人各自的親友與群組自動排婚宴圓桌，可設定誰不跟誰坐、拖拉微調、匯出 Excel 與列印。同性、異性伴侶都適用，名單只存在瀏覽器。"},
           faq_ld(SEAT_FAQ)]
built.append(page("/seating/", "婚禮座位小工具", "婚禮座位表產生器｜免費 Excel 範本下載、婚宴圓桌自動排桌｜編織日和",
                  "免費婚禮座位表產生器：婚宴座位表 Excel 範本直接下載，填好賓客名單上傳，依兩位新人的親友與群組自動排圓桌，可設定誰不跟誰坐，手機點一下就換桌。排好下載 Excel 或列印，同性、異性伴侶都適用，名單只存在你的瀏覽器。",
                  "wedding|工具|婚禮座位表|自動排桌", seat_body, seat_ld,
                  extra_js='<script src="/assets/seating.js?v=10" defer></script>\n',
                  og_image="/assets/seating/og-zh.jpg", og_alt="婚禮座位表產生器：Excel 名單上傳自動排桌，同性、異性伴侶都適用"))

# ── 座位小工具英文版 /en/seating/（2026-12-02 Alison）：同一支 seating.js（看 <html lang> 切換），範本 en/seating/template.xlsx ──
SEAT_FAQ_EN = [
    ("Can I track RSVPs and add my own columns?", "Yes. The template has an RSVP column (Yes, Pending, No). Pending guests are seated and marked with \"?\"; guests marked No are not seated but stay on the list when you download Excel. Columns you add yourself, such as phone or address, are kept as they are."),
    ("Is my guest list uploaded anywhere?", "No. The list is read and saved only in your browser. It is never sent to us or any server. Google Analytics only records which buttons are used, never any names."),
    ("Can I use Google Sheets or Numbers?", "Yes. Open the template in Google Sheets or Numbers, fill it in, then download it as Excel (.xlsx) or CSV and upload it here."),
    ("How do I add a family or a plus-one?", "Put a family or a couple on one row and enter the total in \"Count\". They will always be seated together. To seat different rows at the same table, give them the same code in \"Sit with\" (for example A1)."),
    ("Can I keep certain guests apart?", "Yes. In step 3, open \"Keep apart\", pick two guests and click Add. Or type the other guest's name in the \"Avoid\" column of the template (separate several names with commas). Auto-seat will never put them at the same table, and you will see a warning if you move them together by hand."),
    ("Will my seating chart still be there on another device?", "The list is saved in the browser of the device you used. Before switching, click \"Download Excel\", then upload that file on the new device to continue with the same tables."),
    ("Does it work on a phone?", "Yes. Tap a name, then tap a table to move them. On a computer you can drag and drop."),
    ("Does it work for same-sex couples?", "Yes. There is no groom or bride to pick. Enter both partners' names in step 1 and each side is shown by name (for example \"Sam's side\"). In the Excel template, enter the names on the \"Groups\" sheet and the Side dropdown updates too. Without names it shows \"Partner A's side\" and \"Partner B's side\"."),
    ("How many guests per table?", "A 60-inch round table seats 8 and a 72-inch round seats 10 to 12, but check with your venue and set it in step 2. The tool suggests how many tables you need and leaves about 10% spare, since families are never split up."),
]
# 海外版頁面（英文、日文）的頁首、頁尾、字型；頁尾取自各語言首頁
INTL = {
    "en": dict(html="en", og_locale="en_US", page_lang="en", site=" · Illustrated Wedding", menu="Menu",
               nav=[("/en/#menu", "Prices"), ("/en/#web", "Invitations"), ("/en/seating/", "Seating planner"), ("/en/star-map/", "Star map")], quote="Quote",
               fonts="family=Inter:wght@400;500;700", serif='"Bodoni Moda", serif', sans='"Inter", system-ui, sans-serif'),
    "ja": dict(html="ja", og_locale="ja_JP", page_lang="ja", site=" · 似顔絵ウェディング", menu="メニュー",
               nav=[("/ja/#menu", "料金"), ("/ja/#web", "招待状"), ("/ja/seating/", "席次表ツール"), ("/ja/star-map/", "星空マップ")], quote="見積もり",
               fonts="family=Noto+Sans+JP:wght@400;500;700&family=Noto+Serif+JP:wght@500;700", serif='"Noto Serif JP", serif', sans='"Noto Sans JP", system-ui, sans-serif'),
}
for _lg, _t in INTL.items():
    _home = open(os.path.join(ROOT, _lg, "index.html"), encoding="utf-8").read()
    _t["foot"] = _home[_home.index('<footer class="end">'):_home.index("</footer>") + 9].replace('href="#quote"', f'href="/{_lg}/#quote"').replace(' aria-current="page"', "")
    _t["css"] = (f'<link href="https://fonts.googleapis.com/css2?{_t["fonts"]}&display=swap" rel="stylesheet">\n'
                 f'<style>:root {{ --serif: {_t["serif"]}; --sans: {_t["sans"]}; }} .nav .langs a {{ display: inline-block !important; }} .langs a[aria-current] {{ background: var(--blush); color: var(--wine); font-weight: 700; }} @media (max-width: 420px) {{ .top .pill {{ display: none; }} }}</style>')


def intl_top(lg, cur):
    t = INTL[lg]
    links = "".join(f'<a href="{u}"{' aria-current="page"' if u == cur else ""}>{n}</a>' for u, n in t["nav"])
    return f"""<header class="top">
  <div class="wrap">
    <a class="kh-brand" href="/{lg}/" data-google-vignette="false" data-cta="brand_hub" data-cta-type="wedding"><img src="/icons/logo-knitting-120.webp" width="40" height="40" alt="">Knitting Hiyori<span class="site">{t['site']}</span></a>
    <nav class="nav" aria-label="{t['menu']}">{links}{lang_links(cur)}<a class="pill" href="/{lg}/#quote" data-cta="hero_quote" data-cta-type="wedding">{t['quote']} <span class="arr">→</span></a></nav>
  </div>
</header>"""

seat_body_en = f"""  <section class="page-hero">
    <div class="wrap">
      <p class="crumb"><a href="/en/">Illustrated Wedding</a> › Wedding seating planner</p>
      <h1>Free Wedding Seating Chart Maker<br>Upload your list, get tables in seconds</h1>
      <p class="lead">Download the Excel template, fill it in with your partner and parents, then upload it. Guests are grouped by whose side they are on and by group, and you can fine-tune with a tap or drag. Download as Excel, print it, or copy it as text for your venue. Free, made for every couple including same-sex couples, and your list stays in your browser.</p>
      <div class="acts"><a class="pill" href="#tool">Start seating <span class="arr">→</span></a><a class="pill ghost" href="/en/seating/template.xlsx" download="wedding-seating-chart-template.xlsx" data-cta="seat_template_hero" data-cta-type="wedding">⬇ Excel template</a></div>
    </div>
  </section>
  <link rel="stylesheet" href="/assets/seating.css?v=6">
  <section class="seat-sec" id="tool">
    <div class="wrap">
      <div class="seat-app">
        <ol class="seat-steps" aria-label="Steps"><li><a href="#s-list-card">① Guests</a></li><li><a href="#s-tables-card">② Tables</a></li><li><a href="#s-board-card">③ Seating</a></li><li><a href="#s-export">④ Export</a></li></ol>

        <div class="seat-card" id="s-list-card">
          <span class="kicker">Step 1</span>
          <h2>Add your guest list</h2>
          <p>One row per party (a family goes on one row). The template has dropdowns and instructions. Save it and upload it here.</p>
          <div class="seat-names"><label>Partner A's name<input id="s-name-a" maxlength="16" autocomplete="off" placeholder="e.g. Sam"></label><label>Partner B's name<input id="s-name-b" maxlength="16" autocomplete="off" placeholder="e.g. Alex"></label><p>Made for every couple: add your names and each side is shown as "Sam's side" and "Alex's side". No groom or bride to pick.</p></div>
          <div class="seat-demo" id="s-demo" hidden><b>👀 This is a sample list</b> so you can see how it works (tap names to move them, or try downloading and printing). Upload your own list or add a party and the sample is replaced.<button type="button" id="s-demo-clear">Clear the sample and start fresh</button></div>
          <div class="seat-acts">
            <a class="pill ghost" href="/en/seating/template.xlsx" download="wedding-seating-chart-template.xlsx" data-cta="seat_template" data-cta-type="wedding">⬇ Download Excel template</a>
            <label class="pill">⬆ Upload guest list<input type="file" id="s-file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden></label>
          </div>
          <div class="seat-drop" id="s-drop">On a computer you can also drop an .xlsx or .csv file here</div>
          <div id="s-report" hidden aria-live="polite"></div>
          <details class="seat-add">
            <summary>＋ Add a party</summary>
            <form id="s-add" class="seat-form" autocomplete="off">
              <label>Name<input name="name" required maxlength="40" placeholder="e.g. The Smith family"></label>
              <label>Count<input name="n" type="number" min="1" max="30" value="1" inputmode="numeric"></label>
              <label>Side<select name="side"><option value="">(none)</option><option value="男方">Partner A’s side</option><option value="女方">Partner B’s side</option><option value="共同">Both</option></select></label>
              <label>Group<input name="group" maxlength="20" placeholder="e.g. College friends"></label>
              <button class="pill" type="submit">Add</button>
            </form>
          </details>
          <div id="s-guests"></div>
        </div>

        <div class="seat-card" id="s-tables-card">
          <span class="kicker">Step 2</span>
          <h2>Set up tables</h2>
          <p>Round tables usually seat 8 to 10. If your Excel file has a filled-in "Tables" sheet, those settings are used.</p>
          <div class="seat-set">
            <label>Seats per table<input id="s-seats" type="number" min="1" max="30" value="10" inputmode="numeric"></label>
            <label>Tables (excl. head)<input id="s-count" type="number" min="1" max="200" value="1" inputmode="numeric"></label>
            <label class="chk"><input id="s-main" type="checkbox" checked>Head table</label>
            <label>Head table seats<input id="s-main-seats" type="number" min="1" max="30" value="12" inputmode="numeric"></label>
            <button class="pill ghost" type="button" id="s-apply">Apply</button>
          </div>
          <p class="seat-hint" id="s-suggest"></p>
        </div>

        <div class="seat-card" id="s-board-card">
          <span class="kicker">Step 3</span>
          <h2>Seat and fine-tune</h2>
          <div class="seat-acts">
            <button class="pill" type="button" id="s-auto">Auto-seat <span class="arr">→</span></button>
            <button class="pill ghost" type="button" id="s-clear-seats">Unseat everyone</button>
          </div>
          <details class="seat-avoid" open>
            <summary>🚫 Keep apart <span id="s-avoid-n"></span></summary>
            <div class="seat-avoid-row">
              <select id="s-avoid-a" aria-label="First guest"></select><span class="x">✕</span>
              <select id="s-avoid-b" aria-label="Second guest"></select>
              <button class="pill ghost" type="button" id="s-avoid-add">Add</button>
            </div>
            <ul id="s-avoid-list"></ul>
          </details>
          <p class="seat-hint" id="s-hint"></p>
          <div class="seat-legend"><span class="a">Partner A’s side</span><span class="b">Partner B’s side</span></div>
          <div class="seat-warn" id="s-warn" aria-live="polite"></div>
          <div class="seat-pool" id="s-pool"></div>
          <div class="seat-board" id="s-board"></div>
        </div>

        <div class="seat-card" id="s-export">
          <span class="kicker">Step 4</span>
          <h2>Export your seating chart</h2>
          <p>The Excel file has the seating chart (for your venue), "Find your seat" sorted by name (for the welcome table) and a guest list you can upload again.</p>
          <div class="seat-acts">
            <button class="pill" type="button" id="s-xlsx">⬇ Download Excel</button>
            <button class="pill ghost" type="button" id="s-printbtn">🖨 Print / save PDF</button>
            <button class="pill ghost" type="button" id="s-copy">Copy as text</button>
          </div>
        </div>

        <p class="seat-privacy"><span>🔒 Your list is saved only in this browser and never uploaded.</span><button type="button" id="s-reset">Clear the list on this device</button></p>
      </div>
    </div>
  </section>
  <section style="padding-top:0">
    <div class="wrap">
      <div class="chapter"><span class="no">✦</span><div><span class="kicker">How to</span><h2>Make your wedding seating chart in 3 steps</h2></div></div>
      <div class="seat-how">
        <div><span class="n">1</span><b>Fill in the list together</b><p>Share the Excel template with your partner and parents so both sides can add their guests. A family goes on one row with the total count.</p></div>
        <div><span class="n">2</span><b>Upload and auto-seat</b><p>Guests in the same group sit together where possible. Anyone you mark as "keep apart" is never seated together, and head table guests are placed first.</p></div>
        <div><span class="n">3</span><b>Fine-tune and export</b><p>Tap a name, then a table, to move them. Download the Excel file for your venue, or print "Find your seat" for the welcome table.</p></div>
      </div>
    </div>
  </section>
  <section style="padding-top:0">
    <div class="wrap prose">
      <span class="kicker">Guide</span><h2 id="tips">How to plan wedding seating: 5 tips</h2>
      <ol>
        <li><b>Start with the head table</b>: parents and the people closest to you. Pick "Head table" under "Fixed table" in the template and auto-seat places them first. Prefer a sweetheart table? Untick "Head table" in step 2.</li>
        <li><b>Keep each side and each friend group together</b>: set whose side each guest is on and a group such as "College friends", and people who know each other sit together.</li>
        <li><b>Never split families or couples</b>: put them on one row with the total count. To seat different rows together, give them the same "Sit with" code.</li>
        <li><b>Keep tension away from the table</b>: exes or relatives who don't get along go under "Keep apart" once, and auto-seat keeps them at different tables.</li>
        <li><b>Leave a seat or two spare and note special needs</b>: last-minute guests have a place, and diets and high chairs appear on the chart for your venue.</li>
      </ol>
      <p>It works the same for same-sex couples and international weddings: no groom or bride to choose, just your two names.</p>
    </div>
  </section>
  <section style="padding-top:0">
    <div class="wrap">
      <div class="bundle" style="grid-template-columns:1fr">
        <div><span class="kicker">Illustrated wedding</span><h3>Seating done. How about your invitation?</h3><p>We draw you as a full-body illustrated couple portrait and turn it into a mobile wedding invitation website with RSVP, map and countdown. 100% digital, worldwide.</p></div>
        <div class="acts" style="display:flex;gap:10px;flex-wrap:wrap"><a class="pill" href="/en/#menu" data-cta="seat_service" data-cta-type="wedding">See prices <span class="arr">→</span></a><a class="pill ghost" href="/en/#portfolio" data-cta="seat_caricature" data-cta-type="wedding">See portraits</a></div>
      </div>
    </div>
  </section>
  <section id="faq">
    <div class="wrap">
      <div class="chapter"><span class="no">✦</span><div><span class="kicker">FAQ</span><h2>Questions</h2></div></div>
      {faq_html(SEAT_FAQ_EN)}
    </div>
  </section>
  <div class="seat-print" id="s-print" aria-hidden="true"></div>
  <div class="seat-toast" id="s-toast" role="status" hidden></div>"""


def page_intl(lg, url, title, desc, ga_title, body, ld, crumbs, extra_js, tool_id="", og_image="/assets/og.jpg", og_alt=""):
    t = INTL[lg]
    alts = "".join(f'\n<link rel="alternate" hreflang="{h}" href="{SITE}{u}">' for h, u in ALTS.get(url, []))
    graph = {"@context": "https://schema.org", "@graph": [{"@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": SITE + u} for i, (n, u) in enumerate(crumbs)]}, *ld]}
    doc = f"""<!doctype html>
<html lang="{t['html']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{SITE}{url}">{alts}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Knitting Hiyori">
<meta property="og:title" content="{html.escape(re.sub(r'( \| |｜)[^|｜]*$', '', title))}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:url" content="{SITE}{url}">
<meta property="og:image" content="{SITE}{og_image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">{f'{chr(10)}<meta property="og:image:alt" content="{html.escape(og_alt)}">' if og_alt else ""}
<meta property="og:locale" content="{t['og_locale']}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="{SITE}{og_image}">
<meta name="robots" content="index, follow, max-image-preview:large">
{icons_fonts}
{styles}
{PAGE_CSS}
{t['css']}
<!-- wedding 子網域：不放 Travelpayouts、不放 Google 廣告（core §1） -->
<script>(function(c,l,a,r,i,t,y){{if(!/(^|\\.)knittinghiyori\\.com$/.test(location.hostname)||location.pathname.indexOf("/seating/")>-1)return;c[a]=c[a]||function(){{(c[a].q=c[a].q||[]).push(arguments)}};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y)}})(window,document,"clarity","script","zwkk7wkdvq");</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-ZQZHTYTRMQ"></script>
<script>
window.dataLayer=window.dataLayer||[];
function gtag(){{dataLayer.push(arguments);}}
gtag("js",new Date());
gtag("set",{{content_group:"wedding",page_lang:"{t['page_lang']}",page_title:"{ga_title}"{f',tool_id:"{tool_id}"' if tool_id else ""}}});
gtag("config","G-ZQZHTYTRMQ",/[?]hy_debug=1/.test(location.search)?{{cookie_domain:".knittinghiyori.com",debug_mode:true}}:{{cookie_domain:".knittinghiyori.com"}});
</script>
<script type="application/ld+json">
{json.dumps(graph, ensure_ascii=False, indent=1)}
</script>
<meta name="spec-version" content="{SPEC}">
</head>
<body>
{intl_top(lg, url)}

<main>
{body}
</main>

{t['foot']}

{ANIM}
{extra_js}{track}
</body>
</html>
"""
    out = os.path.join(ROOT, url.strip("/"))
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(doc)
    return url, True


seat_ld_en = [{"@type": "WebApplication", "name": "Wedding Seating Chart Maker", "url": SITE + "/en/seating/", "applicationCategory": "UtilitiesApplication",
               "operatingSystem": "Any", "inLanguage": "en", "isAccessibleForFree": True, "publisher": PROVIDER,
               "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
               "description": "Free wedding seating chart maker: upload an Excel guest list and auto-seat by side and group, keep certain guests apart, fine-tune by drag and drop, and export to Excel or print. Made for every couple, including same-sex couples. Your list stays in your browser."},
              {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in SEAT_FAQ_EN]}]
built.append(page_intl("en", "/en/seating/", "Free Wedding Seating Chart Maker + Excel Template | Knitting Hiyori",
                     "Free wedding seating chart maker: upload the Excel template and guests are seated by side and group automatically. Made for every couple, same-sex included.",
                     "wedding|工具|婚禮座位表|自動排桌", seat_body_en, seat_ld_en,
                     [("Illustrated Wedding", "/en/"), ("Wedding seating planner", "/en/seating/")],
                     '<script src="/assets/seating.js?v=10" defer></script>\n',
                     og_image="/assets/seating/og-en.jpg", og_alt="Wedding seating chart maker: upload an Excel guest list and auto-seat, for every couple"))

# ── 座位小工具日文版 /ja/seating/（2026-12-02 Alison）：同一支 seating.js，範本 ja/seating/template.xlsx ──
SEAT_FAQ_JA = [
    ("出欠の管理や、自分で列を追加できますか？", "できます。テンプレートに「出欠」列（出席・未回答・欠席）があります。未回答の人はいったん配席して「?」を付け、欠席の人は配席しませんが、Excel をダウンロードするとリストに残ります。電話番号や住所など自分で追加した列も、そのまま残ります。"),
    ("ゲストリストはどこかにアップロードされますか？", "されません。リストはお使いのブラウザの中だけで読み込み・保存され、私たちやほかのサーバーには送られません。Google アナリティクスで記録するのはボタンの利用状況だけで、名前は一切記録しません。"),
    ("Google スプレッドシートや Numbers でも使えますか？", "使えます。テンプレートを Google スプレッドシートや Numbers で開いて記入し、Excel（.xlsx）か CSV でダウンロードしてから、このページでアップロードしてください。"),
    ("家族やカップルはどう書けばいいですか？", "家族やカップルは 1 行にまとめ、「人数」に合計を入れます。同じ組は必ず同じテーブルになります。別の行の人を同じテーブルにしたいときは、「同じテーブル」に同じ記号（例：A1）を入れてください。"),
    ("同じテーブルにしたくない人を設定できますか？", "できます。ステップ 3 の「別テーブルにしたい人」で 2 人を選んで「追加」を押すか、テンプレートの「別テーブル」の列に相手の名前を入れます（複数なら「、」で区切ります）。自動配席では同じテーブルにならず、手動で同じテーブルに動かしたときはお知らせが出ます。"),
    ("別のスマホやパソコンでも続きから作れますか？", "リストは使った端末のブラウザに保存されます。端末を変える前に「Excel をダウンロード」を押し、新しい端末でそのファイルをアップロードすれば、同じテーブル配置のまま続けられます。"),
    ("スマホでも使えますか？", "使えます。名前をタップしてから移動先のテーブルをタップすると席を移せます。パソコンならドラッグでも動かせます。"),
    ("同性カップルでも使えますか？", "使えます。新郎・新婦を選ぶ必要はありません。ステップ 1 でおふたりの名前を入れると、関係が「名前側」で表示されます。Excel テンプレートでは「グループ一覧」シートに名前を入れると、プルダウンも名前に変わります。名前がなければ「パートナーA側／パートナーB側」と表示します。"),
    ("1 テーブルは何人にすればいいですか？", "日本の披露宴では丸テーブル 1 卓 6〜8 名が多く、会場によっては 10 名まで座れます。会場のテーブルに合わせてステップ 2 で設定してください。ツールが人数からテーブル数を提案し、家族を分けないために 1 割ほど余裕を残します。"),
]
seat_body_ja = f"""  <section class="page-hero">
    <div class="wrap">
      <p class="crumb"><a href="/ja/">似顔絵ウェディング</a> › 席次表ツール</p>
      <h1>結婚式の席次表を無料で作成<br>リストを入れるだけで自動配席</h1>
      <p class="lead">Excel テンプレートをダウンロードして、パートナーやご両親と一緒にゲストを記入。アップロードすると、おふたりそれぞれのゲストとグループごとに自動でテーブルを分けます。あとはタップやドラッグで調整するだけ。Excel のダウンロード、印刷、会場に送るテキストのコピーもできます。無料で、同性カップルにも対応。リストはブラウザの中だけに保存されます。</p>
      <div class="acts"><a class="pill" href="#tool">席次表を作る <span class="arr">→</span></a><a class="pill ghost" href="/ja/seating/template.xlsx" download="席次表テンプレート.xlsx" data-cta="seat_template_hero" data-cta-type="wedding">⬇ テンプレート</a></div>
    </div>
  </section>
  <link rel="stylesheet" href="/assets/seating.css?v=6">
  <section class="seat-sec" id="tool">
    <div class="wrap">
      <div class="seat-app">
        <ol class="seat-steps" aria-label="ステップ"><li><a href="#s-list-card">① ゲスト</a></li><li><a href="#s-tables-card">② テーブル</a></li><li><a href="#s-board-card">③ 配席</a></li><li><a href="#s-export">④ 書き出し</a></li></ol>

        <div class="seat-card" id="s-list-card">
          <span class="kicker">Step 1</span>
          <h2>ゲストリストを入れる</h2>
          <p>1 行に 1 組（家族は 1 行にまとめます）。テンプレートにはプルダウンと記入方法が入っています。保存してからアップロードしてください。</p>
          <div class="seat-names"><label>パートナーAの名前<input id="s-name-a" maxlength="12" autocomplete="off" placeholder="例：陽向"></label><label>パートナーBの名前<input id="s-name-b" maxlength="12" autocomplete="off" placeholder="例：蒼"></label><p>どんなカップルにも：名前を入れると「陽向側／蒼側」と表示されます。新郎・新婦を選ぶ必要はありません。</p></div>
          <div class="seat-demo" id="s-demo" hidden><b>👀 下はサンプルのリストです</b>。どんなふうに配席されるか試してみてください（名前をタップして移動、ダウンロードや印刷も試せます）。お二人のリストをアップロードするか 1 組追加すると、サンプルは自動で消えます。<button type="button" id="s-demo-clear">サンプルを消して最初から作る</button></div>
          <div class="seat-acts">
            <a class="pill ghost" href="/ja/seating/template.xlsx" download="席次表テンプレート.xlsx" data-cta="seat_template" data-cta-type="wedding">⬇ Excel テンプレートをダウンロード</a>
            <label class="pill">⬆ ゲストリストをアップロード<input type="file" id="s-file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden></label>
          </div>
          <div class="seat-drop" id="s-drop">パソコンなら .xlsx や .csv ファイルをここにドロップしても OK</div>
          <div id="s-report" hidden aria-live="polite"></div>
          <details class="seat-add">
            <summary>＋ 1 組追加する</summary>
            <form id="s-add" class="seat-form" autocomplete="off">
              <label>名前<input name="name" required maxlength="40" placeholder="例：山田さん一家"></label>
              <label>人数<input name="n" type="number" min="1" max="30" value="1" inputmode="numeric"></label>
              <label>関係<select name="side"><option value="">（なし）</option><option value="男方">パートナーA側</option><option value="女方">パートナーB側</option><option value="共同">共通</option></select></label>
              <label>グループ<input name="group" maxlength="20" placeholder="例：大学の友人"></label>
              <button class="pill" type="submit">追加</button>
            </form>
          </details>
          <div id="s-guests"></div>
        </div>

        <div class="seat-card" id="s-tables-card">
          <span class="kicker">Step 2</span>
          <h2>テーブルを設定する</h2>
          <p>丸テーブルは 1 卓 8〜10 名が目安です。アップロードした Excel の「テーブル設定」シートに記入があれば、その設定を使います。</p>
          <div class="seat-set">
            <label>1 テーブルの席数<input id="s-seats" type="number" min="1" max="30" value="10" inputmode="numeric"></label>
            <label>テーブル数（メイン以外）<input id="s-count" type="number" min="1" max="200" value="1" inputmode="numeric"></label>
            <label class="chk"><input id="s-main" type="checkbox" checked>メインテーブルあり</label>
            <label>メインテーブルの席数<input id="s-main-seats" type="number" min="1" max="30" value="12" inputmode="numeric"></label>
            <button class="pill ghost" type="button" id="s-apply">反映する</button>
          </div>
          <p class="seat-hint" id="s-suggest"></p>
        </div>

        <div class="seat-card" id="s-board-card">
          <span class="kicker">Step 3</span>
          <h2>配席と微調整</h2>
          <div class="seat-acts">
            <button class="pill" type="button" id="s-auto">自動配席 <span class="arr">→</span></button>
            <button class="pill ghost" type="button" id="s-clear-seats">全員を外してやり直す</button>
          </div>
          <details class="seat-avoid" open>
            <summary>🚫 別テーブルにしたい人 <span id="s-avoid-n"></span></summary>
            <div class="seat-avoid-row">
              <select id="s-avoid-a" aria-label="1 人目"></select><span class="x">✕</span>
              <select id="s-avoid-b" aria-label="2 人目"></select>
              <button class="pill ghost" type="button" id="s-avoid-add">追加</button>
            </div>
            <ul id="s-avoid-list"></ul>
          </details>
          <p class="seat-hint" id="s-hint"></p>
          <div class="seat-legend"><span class="a">パートナーA側</span><span class="b">パートナーB側</span></div>
          <div class="seat-warn" id="s-warn" aria-live="polite"></div>
          <div class="seat-pool" id="s-pool"></div>
          <div class="seat-board" id="s-board"></div>
        </div>

        <div class="seat-card" id="s-export">
          <span class="kicker">Step 4</span>
          <h2>席次表を書き出す</h2>
          <p>Excel には「席次表」（会場向け）、「名前で席を探す」（受付向け）、もう一度アップロードできるゲストリストが入っています。</p>
          <div class="seat-acts">
            <button class="pill" type="button" id="s-xlsx">⬇ Excel をダウンロード</button>
            <button class="pill ghost" type="button" id="s-printbtn">🖨 印刷／PDF 保存</button>
            <button class="pill ghost" type="button" id="s-copy">テキストでコピー</button>
          </div>
        </div>

        <p class="seat-privacy"><span>🔒 リストはこの端末のブラウザにだけ保存され、アップロードされません。</span><button type="button" id="s-reset">この端末のリストを消す</button></p>
      </div>
    </div>
  </section>
  <section style="padding-top:0">
    <div class="wrap">
      <div class="chapter"><span class="no">✦</span><div><span class="kicker">How to</span><h2>3 ステップで席次表を作成</h2></div></div>
      <div class="seat-how">
        <div><span class="n">1</span><b>みんなでリストを記入</b><p>Excel テンプレートをパートナーやご両親に送り、おふたりそれぞれのゲストを記入。家族は 1 行にまとめて合計人数を入れるだけ。</p></div>
        <div><span class="n">2</span><b>アップロードで自動配席</b><p>同じグループの人はできるだけ同じテーブルに。「別テーブルにしたい人」は同じテーブルにならず、メインテーブル指定の人は先に配置されます。</p></div>
        <div><span class="n">3</span><b>調整して書き出し</b><p>名前をタップしてからテーブルをタップで移動。完成したら Excel を会場に送ったり、「名前で席を探す」を印刷して受付に置いたり。</p></div>
      </div>
    </div>
  </section>
  <section style="padding-top:0">
    <div class="wrap prose">
      <span class="kicker">Guide</span><h2 id="tips">席次表の決め方 5 つのコツ</h2>
      <ol>
        <li><b>上座から決める</b>：主賓や上司は高砂に近いテーブルへ、家族は入口に近い末席が一般的です。家族を末席にするなら、ステップ 2 で「メインテーブルあり」を外して、家族は最後のテーブル番号を「指定テーブル」に入れてください。</li>
        <li><b>おふたりそれぞれのゲストとグループでまとめる</b>：「関係」にどちらのゲストか、「グループ」に大学の友人・会社の同僚などを入れると、知り合い同士が同じテーブルになります。</li>
        <li><b>家族やカップルは分けない</b>：1 行にまとめて合計人数を入れます。別の行の人を一緒にしたいときは「同じテーブル」に同じ記号を。</li>
        <li><b>気まずい組み合わせは離す</b>：元恋人同士や仲の悪い親戚は「別テーブルにしたい人」に一度登録すれば、自動配席で同じテーブルになりません。</li>
        <li><b>1〜2 席の余裕と、食事の配慮を書いておく</b>：急な追加にも対応でき、ベジタリアンや子ども用椅子は会場向けの席次表に入ります。</li>
      </ol>
      <p>同性カップルや国際結婚でも同じように使えます。新郎・新婦を選ばず、おふたりの名前を入れるだけです。</p>
    </div>
  </section>
  <section style="padding-top:0">
    <div class="wrap">
      <div class="bundle" style="grid-template-columns:1fr">
        <div><span class="kicker">Illustrated wedding</span><h3>席次が決まったら、招待状は？</h3><p>お二人を全身カラーの似顔絵に描いて、出欠フォーム・地図・カウントダウン付きの Web 招待状に仕上げます。すべてデータ納品なので、海外からもご依頼いただけます。</p></div>
        <div class="acts" style="display:flex;gap:10px;flex-wrap:wrap"><a class="pill" href="/ja/#menu" data-cta="seat_service" data-cta-type="wedding">料金を見る <span class="arr">→</span></a><a class="pill ghost" href="/ja/#portfolio" data-cta="seat_caricature" data-cta-type="wedding">似顔絵を見る</a></div>
      </div>
    </div>
  </section>
  <section id="faq">
    <div class="wrap">
      <div class="chapter"><span class="no">✦</span><div><span class="kicker">FAQ</span><h2>よくある質問</h2></div></div>
      {faq_html(SEAT_FAQ_JA)}
    </div>
  </section>
  <div class="seat-print" id="s-print" aria-hidden="true"></div>
  <div class="seat-toast" id="s-toast" role="status" hidden></div>"""
seat_ld_ja = [{"@type": "WebApplication", "name": "ウェディング席次表ツール", "url": SITE + "/ja/seating/", "applicationCategory": "UtilitiesApplication",
               "operatingSystem": "Any", "inLanguage": "ja", "isAccessibleForFree": True, "publisher": PROVIDER,
               "offers": {"@type": "Offer", "price": "0", "priceCurrency": "JPY"},
               "description": "結婚式の席次表を無料で作成：Excel のゲストリストをアップロードすると、おふたりそれぞれのゲストとグループごとに自動で配席。別テーブルにしたい人の指定、ドラッグでの調整、Excel 書き出しと印刷ができます。同性カップルにも対応。リストはブラウザの中だけに保存。"},
              {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in SEAT_FAQ_JA]}]
built.append(page_intl("ja", "/ja/seating/", "結婚式の席次表作成ツール（無料）｜Excel 名簿から自動配席｜Knitting Hiyori",
                       "結婚式の席次表を無料で作成。Excel 名簿をアップロードすると、おふたりのゲストとグループごとに自動でテーブル分け。タップで調整、Excel 出力や印刷も。同性カップルにも対応。",
                       "wedding|工具|婚禮座位表|自動排桌", seat_body_ja, seat_ld_ja,
                       [("似顔絵ウェディング", "/ja/"), ("席次表ツール", "/ja/seating/")],
                       '<script src="/assets/seating.js?v=10" defer></script>\n',
                       og_image="/assets/seating/og-ja.jpg", og_alt="結婚式の席次表作成ツール：Excel 名簿から自動配席、同性カップルにも対応"))

# ── 星空紀念圖（2026-12-02 Alison；程式 assets/star-map.js、樣式 assets/star-map.css、資料 assets/star-map/）──
# 分類是「紀念與送禮」（不是婚禮籌備）：週年紀念排第一，婚禮只是其中一種情境。中英日同一支 JS（看 <html lang> 切換）。
# SEO 陪跑紀錄：alison-agent 100_Todo/projects/wedding-tools/ 的 SEO 計畫檔（三語關鍵字、每週檢查項目）。
SM_V = 4   # 改 JS／CSS 時加一


def sm_tool(T):
    """工具本體（三語共用骨架，T 是文字）"""
    return f"""  <link rel="stylesheet" href="/assets/star-map.css?v={SM_V}">
  <section class="sm-sec" id="tool">
    <div class="wrap">
      <div class="sm-app" id="sm-app">
        <div class="sm-card sm-pvc">
          <div class="sm-pv phone" id="sm-pv">
            <canvas id="sm-cv" role="img" aria-label="{T['pv']}"></canvas>
            <div class="sm-clk" id="sm-clk" aria-hidden="true"><span>{T['clk']}</span><b>9:41</b></div>
          </div>
          <p class="sm-dim" id="sm-dim"></p>
          <label class="sm-tg" id="sm-clock-row"><input type="checkbox" id="sm-clock" checked>{T['clock']}</label>
          <div class="sm-acts"><button class="pill sm-save" type="button">{T['save']} <span class="arr">→</span></button></div>
          <button class="sm-lnk" id="sm-shareset" type="button">{T['shareset']}</button>
          <p class="sm-note" id="sm-note" aria-live="polite"></p>
          <div class="sm-after" id="sm-after" hidden>
            <b>{T['after_h']}</b>
            <p>{T['after_p']}</p>
            <div class="acts"><a class="pill" href="mailto:theperfectmatchfilters@gmail.com" data-sm-quote data-cta="star_quote" data-cta-type="wedding">{T['ask']} <span class="arr">→</span></a><a class="pill ghost" href="{T['folio']}" data-cta="star_caricature" data-cta-type="wedding">{T['see']}</a></div>
          </div>
        </div>
        <div class="sm-opts">
          <div class="sm-card"><h2><span class="sm-step">1</span>{T['c1']}</h2><div class="sm-chips" id="sm-occ" role="group" aria-label="{T['c1']}"></div></div>
          <div class="sm-card">
            <h3><span class="sm-step">2</span>{T['c2']}</h3>
            <div class="sm-row">
              <label class="sm-field">{T['date']}<input class="sm-in" type="date" id="sm-date" min="1900-01-01" max="2100-12-31"></label>
              <label class="sm-field">{T['time']}<input class="sm-in" type="time" id="sm-time" step="60"></label>
            </div>
            <div class="sm-place">
              <label class="sm-field" for="sm-place">{T['place']}</label>
              <div class="sm-place-row"><input class="sm-in" id="sm-place" type="search" autocomplete="off" enterkeyhint="search" placeholder="{T['place_ph']}" aria-controls="sm-place-list"><button class="sm-geo" type="button" id="sm-geo">{T['geo']}</button></div>
              <ul class="sm-list" id="sm-place-list" hidden></ul>
              <p class="sm-sel" id="sm-place-sel"></p>
            </div>
            <label class="sm-field" style="margin-top:12px">{T['pname']}<input class="sm-in" id="sm-pname" maxlength="30"></label>
            <p class="sm-hint">{T['pname_hint']}</p>
            <details class="sm-adv">
              <summary>{T['adv']}</summary>
              <div class="sm-row">
                <label class="sm-field">{T['lat']}<input class="sm-in" id="sm-lat" type="number" step="0.01" min="-90" max="90" inputmode="decimal"></label>
                <label class="sm-field">{T['lng']}<input class="sm-in" id="sm-lng" type="number" step="0.01" min="-180" max="180" inputmode="decimal"></label>
                <label class="sm-field">{T['off']}<select class="sm-in" id="sm-off"></select></label>
              </div>
              <button class="pill ghost" type="button" id="sm-coord-apply">{T['apply']}</button>
            </details>
            <p class="sm-hint">{T['c2_hint']}</p>
          </div>
          <div class="sm-card">
            <h3><span class="sm-step">3</span>{T['c3']}</h3>
            <div class="sm-chips" id="sm-fmt" role="group" aria-label="{T['c3']}"></div>
            <label class="sm-field" id="sm-dev-row" style="margin-top:12px">{T['dev']}<select class="sm-in" id="sm-dev"></select></label>
          </div>
          <div class="sm-card"><h3><span class="sm-step">4</span>{T['c4']}</h3><div class="sm-chips" id="sm-theme" role="group" aria-label="{T['c4']}"></div></div>
          <div class="sm-card"><h3><span class="sm-step">5</span>{T['c5']}</h3><div class="sm-chips" id="sm-fig" role="group" aria-label="{T['c5']}"></div><p class="sm-hint">{T['c5_hint']}</p></div>
          <div class="sm-card">
            <h3><span class="sm-step">6</span>{T['c6']}</h3>
            <label class="sm-field">{T['title']}<input class="sm-in" id="sm-title" maxlength="40"></label>
            <label class="sm-field" style="margin-top:10px">{T['sub']}<input class="sm-in" id="sm-sub" maxlength="60"></label>
            <div style="margin-top:10px">
              <label class="sm-tg"><input type="checkbox" id="sm-lines">{T['t_lines']}</label>
              <label class="sm-tg"><input type="checkbox" id="sm-labels">{T['t_labels']}</label>
              <label class="sm-tg"><input type="checkbox" id="sm-planets">{T['t_planets']}</label>
              <label class="sm-tg"><input type="checkbox" id="sm-coords">{T['t_coords']}</label>
            </div>
          </div>
          <p class="sm-privacy">{T['privacy']}</p>
        </div>
      </div>
    </div>
  </section>"""


def sm_tail(T):
    return f"""
  <dialog class="sm-dlg" id="sm-idlg" aria-labelledby="sm-i-t"><h3><span id="sm-i-t">{T['imgT']}</span><button class="x" type="button" id="sm-iclose" aria-label="{T['close']}">×</button></h3><img id="sm-img" alt="{T['imgAlt']}"></dialog>
  <div class="sm-toast" id="sm-toast" role="status" hidden></div>
  <div class="sm-bar" id="sm-bar"><span>{T['bar']}</span><button type="button" class="lnkb" id="sm-bar-pv">{T['barPv']}</button><button class="pill sm-save" type="button">{T['save_s']}</button></div>"""


def sm_block(kicker, h2, inner):
    return f"""  <section style="padding-top:0">
    <div class="wrap">
      <div class="chapter"><span class="no">✦</span><div><span class="kicker">{kicker}</span><h2>{h2}</h2></div></div>
{inner}
    </div>
  </section>"""


def sm_how(T):
    return sm_block("How to", T["how_h"], '      <div class="sm-how">' + "".join(f'<div><span class="n">{i + 1}</span><b>{b}</b><p>{p}</p></div>' for i, (b, p) in enumerate(T["how"])) + "</div>")


def sm_src(T):
    """星空資料來源與準確度（公開揭露；2026-12-02 Alison 要求）"""
    rows = "".join(f"<tr><th>{a}</th><td>{b}</td></tr>" for a, b in T["src"])
    return sm_block("Data", T["src_h"], f'      <p class="sm-hint" style="margin:0 0 12px">{T["src_lead"]}</p>\n      <div class="sm-src"><table>{rows}</table></div>\n      <p class="sm-hint">{T["src_note"]}</p>')


def sm_plans(T):
    cards = []
    for cls, tag, h3, price, items, href, cta, btn in T["plans"]:
        attr = ' data-sm-quote' if cta == "star_quote" else ""
        cards.append(f'<div class="sm-plan{cls}"><span class="tag">{tag}</span><h3>{h3}</h3><p class="price">{price}</p><ul>{"".join(f"<li>{x}</li>" for x in items)}</ul>'
                     f'<a class="pill{" ghost" if cls == "" else ""}" href="{href}"{attr}{f" data-cta={chr(34)}{cta}{chr(34)} data-cta-type={chr(34)}wedding{chr(34)}" if cta else ""}>{btn}</a></div>')
    return sm_block("Keepsake", T["plans_h"], '      <div class="sm-plans">' + "".join(cards) + f'</div>\n      <p class="sm-hint" style="text-align:center">{T["plans_note"]}</p>')


SM_ZH = dict(
    pv="星空紀念圖預覽", clk="1月24日 星期六", clock="預覽鎖定畫面時鐘（不會印在圖上）", save="存到手機／下載", shareset="把這組設定傳給另一半",
    after_h="想把剪影換成你們嗎？", after_p="我們把你們畫成雙人似顏繪，放進同一片星空，給你列印級的檔案（A4、A3、8×10、12×16 吋）和手機桌布。NT$2,200。",
    ask="寄信詢問", folio="/caricature/", see="先看似顏繪作品",
    c1="紀念什麼？", c2="哪一天、幾點、在哪裡", date="日期", time="時間（當地時間）", place="地點（搜尋城市或景點）", place_ph="例：淡水、九份、東京", geo="📍 我的位置",
    pname="圖上寫的地名（可以自己寫）", pname_hint="想寫「我們家頂樓」「第一次約會的海邊」都可以；空白就用上面選的地點。找不到的地方，先選附近的城市（星空幾乎一樣），再在這裡寫地名。",
    adv="知道經緯度？直接填", lat="緯度（北為正）", lng="經度（東為正）", off="時區", apply="套用這個位置",
    c2_hint="填當地時間就好，時區和夏令時間會自動換算。不知道幾點，晚上 8 點是很漂亮的預設。",
    c3="做成什麼？", dev="你的手機（尺寸自動配合）", c4="風格", c5="星空下的剪影", c5_hint="剪影是插畫師畫的，沒有長得像誰；想換成你們兩個人的樣子，可以請我們畫似顏繪。",
    c6="圖上的字", title="標題（空白就用情境的預設句）", sub="副標（空白就自動寫日期、時間、地名）",
    t_lines="星座連線", t_labels="星座和行星名稱", t_planets="月亮與行星（照那天真實的位置）", t_coords="印上經緯度",
    privacy="🔒 日期、地點和文字都只在你的瀏覽器裡計算，不會上傳。",
    imgT="長按圖片，存到照片", close="關閉", imgAlt="做好的星空紀念圖", bar="星空紀念圖", barPv="看預覽", save_s="存圖",
    how_h="3 步驟做好星空紀念圖", how=[("選紀念的日子", "週年、求婚、初次約會、相遇那天、婚禮當晚或生日，選好情境就會帶入一句標題，也可以自己改。"),
                                  ("填時間和地點", "搜尋城市或景點（淡水、九份、東京都找得到），地名也可以自己寫，算出那一刻頭頂上真正的星星、月亮和行星。"),
                                  ("挑風格，存起來", "做成手機桌布、A4 列印或 IG 正方形，四種配色，剪影可放可不放，按一下就存到手機。")],
    src_h="星空是真的嗎？資料從哪裡來", src_lead="是真的。圖上每一顆星、月亮和行星，都是依你填的日期、時間、地點，用下面這些公開的天文資料和公式算出來的，不是隨便撒的裝飾點。",
    src=[("星星", "XHIP 延伸依巴谷星表（Anderson &amp; Francis 2012，歐洲太空總署依巴谷衛星的觀測），取亮度 5.8 等以內、肉眼看得到的約 4,000 顆；資料經 d3-celestial 開源專案整理（BSD-3 授權）"),
         ("星座連線", "國際天文學聯合會（IAU）公布的 88 個星座，連線與中文星座名同樣來自 d3-celestial"),
         ("行星", "美國太空總署噴射推進實驗室（NASA JPL）公布的行星軌道近似公式（1800～2050 年適用），水星到土星五顆"),
         ("月亮", "天文年曆（Astronomical Almanac）的月亮位置公式，算出月相、亮面朝哪邊，並修正從地面看的視差"),
         ("地球的自轉與擺動", "依那一刻的恆星時轉動星空，並用 IAU 1976 歲差公式把星表座標換到當天"),
         ("城市與時區", "台灣鄉鎮景點由我們整理，世界城市來自 city-timezones 開源資料（MIT 授權）；時區、夏令時間用瀏覽器內建的國際時區資料庫換算")],
    src_note="準確度：我們拿開源天文計算函式庫 Astronomy Engine 比對 2019～2027 年的三組日期地點，星星、行星位置誤差小於 0.1°（大約滿月寬度的五分之一），月亮約 0.1°。圖是「仰望天空」的方向：圓心是頭頂正上方，北在上、東在左。",
    plans_h="想要更特別一點",
    plans=[("", "FREE", "免費星空圖", "NT$0", ["真實星空、月亮與行星", "手機桌布、A4、IG 正方形", "星空下的剪影，可放可不放"], "#tool", "", "現在就做"),
           (" main", "MOST LOVED", "星空圖＋似顏繪", "NT$2,200", ["照片畫成雙人似顏繪，放進那晚的星空", "列印級 PNG＋PDF：A4、A3、8×10、12×16 吋", "手機桌布一起給", "草稿免費改 2 次、排版改 1 次，約 2～3 週"], "mailto:theperfectmatchfilters@gmail.com", "star_quote", '寄信詢問 <span class="arr">→</span>'),
           ("", "ADD-ON", "喜帖加購：相遇那晚的星空", "＋NT$600", ["給已訂電子喜帖的新人", "沿用喜帖的似顏繪，不用重畫", "喜帖多一段「我們相遇那晚的星空」", "同一張圖的列印檔"], "/web-invitation/", "star_invite", "看電子喜帖")],
    plans_note="只提供數位檔，可以自己拿去印或找相片沖印店；我們不寄實體。",
)
SM_EN = dict(
    pv="Night sky map preview", clk="Saturday, January 24", clock="Preview the lock screen clock (not printed)", save="Save to phone / Download", shareset="Send these settings to your partner",
    after_h="Want the silhouettes to look like you two?", after_p="We'll draw you both as an illustrated portrait under the same sky, with print-ready files (A4, A3, 8×10, 12×16 in) and a phone wallpaper. US$69.",
    ask="Email us", folio="/en/#portfolio", see="See our portraits",
    c1="What are you celebrating?", c2="Date, time and place", date="Date", time="Time (local time)", place="Place (search a city)", place_ph="e.g. Paris, Tokyo, Santorini", geo="📍 My location",
    pname="Place name on the map (write your own)", pname_hint="Write anything, like “Our rooftop” or “The beach where we met”. Leave it blank to use the place above. Can't find a spot? Pick a nearby city (the sky is almost the same) and write the name here.",
    adv="Know the coordinates? Enter them", lat="Latitude (north +)", lng="Longitude (east +)", off="Time zone", apply="Use this location",
    c2_hint="Just enter the local time. Time zones and daylight saving are handled for you. Not sure of the time? 8 PM is a lovely default.",
    c3="Make it a…", dev="Your phone (size matched automatically)", c4="Style", c5="Silhouettes under the stars", c5_hint="The silhouettes are drawn by our illustrator and don't depict anyone. Want them to look like you? We can draw your portrait.",
    c6="Text on the map", title="Title (leave blank for the default)", sub="Subtitle (leave blank for date, time and place)",
    t_lines="Constellation lines", t_labels="Constellation and planet names", t_planets="Moon and planets (where they really were)", t_coords="Show coordinates",
    privacy="🔒 Your date, place and text are calculated in your browser only. Nothing is uploaded.",
    imgT="Press and hold to save", close="Close", imgAlt="Your night sky map", bar="Night sky map", barPv="Preview", save_s="Save",
    how_h="Make your star map in 3 steps", how=[("Pick your moment", "Anniversary, proposal, first date, the night you met, your wedding night or a birthday. Each comes with a title you can change."),
                                              ("Add the time and place", "Search any city or write your own place name. We calculate the real stars, Moon and planets that were above you at that moment."),
                                              ("Choose a style and save", "Phone wallpaper, A4 print or square post. Four color styles, with or without the silhouette, one tap to save.")],
    src_h="Is it the real sky? Our data sources", src_lead="Yes. Every star, the Moon and the planets are calculated from your date, time and place using the public astronomy data and formulas below. Nothing is a random decoration.",
    src=[("Stars", "XHIP, the Extended Hipparcos Compilation (Anderson &amp; Francis 2012, based on ESA's Hipparcos satellite): about 4,000 naked-eye stars down to magnitude 5.8, prepared by the open-source d3-celestial project (BSD-3)"),
         ("Constellation lines", "The 88 constellations recognized by the International Astronomical Union (IAU), lines via d3-celestial"),
         ("Planets", "NASA JPL's Keplerian elements for approximate positions of the major planets (valid 1800–2050), Mercury to Saturn"),
         ("Moon", "The Astronomical Almanac's lunar position formula, including phase, which side is lit, and parallax as seen from the ground"),
         ("Earth's rotation and wobble", "The sky is turned to the sidereal time of that moment, and star positions are precessed from J2000 to that date (IAU 1976)"),
         ("Cities and time zones", "World cities from the open city-timezones data (MIT); time zones and daylight saving from your browser's built-in IANA time zone database")],
    src_note="Accuracy: checked against the open-source Astronomy Engine library for three dates between 2019 and 2027. Stars and planets are within 0.1° (about a fifth of the full Moon's width), the Moon about 0.1°. The map shows the sky as you look up: the center is straight overhead, north is up and east is on the left.",
    plans_h="Make it truly yours",
    plans=[("", "FREE", "Free night sky map", "US$0", ["The real sky, Moon and planets", "Phone wallpaper, A4 or square", "With or without the silhouette"], "#tool", "", "Make one now"),
           (" main", "MOST LOVED", "Night sky map + portrait", "US$69", ["We draw you both from your photos, under that night's sky", "Print-ready PNG + PDF: A4, A3, 8×10, 12×16 in", "Phone wallpaper included", "2 free sketch revisions, about 2 to 3 weeks"], "mailto:theperfectmatchfilters@gmail.com", "star_quote", 'Email us <span class="arr">→</span>'),
           ("", "ADD-ON", "Add to your web invitation", "+US$19", ["For couples ordering our web invitation", "Uses your invitation portrait, no redraw", "Adds a “the night we met” sky section", "Print-ready file of the same map"], "/en/#web", "star_invite", "See invitations")],
    plans_note="Digital files only. Print them yourself or at any photo lab; we don't ship physical prints.",
)
SM_JA = dict(
    pv="星空マップのプレビュー", clk="1月24日 土曜日", clock="ロック画面の時計をプレビュー（画像には入りません）", save="スマホに保存／ダウンロード", shareset="この設定をパートナーに送る",
    after_h="シルエットをおふたりの似顔絵に？", after_p="おふたりを似顔絵で描いて、同じ星空に入れます。印刷用データ（A4、A3、8×10、12×16 インチ）とスマホ壁紙付き。US$69。",
    ask="メールで相談する", folio="/ja/#portfolio", see="似顔絵の作品を見る",
    c1="何の記念日？", c2="日付・時刻・場所", date="日付", time="時刻（現地時間）", place="場所（都市や観光地を検索）", place_ph="例：東京、函館、ハワイ", geo="📍 現在地",
    pname="図に入れる地名（自由に書けます）", pname_hint="「ふたりの部屋」「はじめてデートした海」など自由に書けます。空欄なら上で選んだ場所の名前が入ります。見つからない場所は、近くの都市を選んでから（星空はほぼ同じです）ここに地名を書いてください。",
    adv="緯度・経度を直接入力", lat="緯度（北が＋）", lng="経度（東が＋）", off="タイムゾーン", apply="この位置を使う",
    c2_hint="現地の時刻を入れるだけで、時差やサマータイムは自動で計算します。時刻がわからなければ、夜 8 時がきれいでおすすめです。",
    c3="仕上がり", dev="お使いのスマホ（サイズを自動で合わせます）", c4="デザイン", c5="星空の下のシルエット", c5_hint="シルエットはイラストレーターが描いたもので、特定の人物ではありません。おふたりの似顔絵に変えたいときはご相談ください。",
    c6="図の文字", title="タイトル（空欄なら記念日に合わせた一文）", sub="サブタイトル（空欄なら日付・時刻・地名）",
    t_lines="星座線", t_labels="星座と惑星の名前", t_planets="月と惑星（その日の実際の位置）", t_coords="緯度経度を入れる",
    privacy="🔒 日付・場所・文字はブラウザの中だけで計算し、アップロードしません。",
    imgT="画像を長押しして保存", close="閉じる", imgAlt="できあがった星空マップ", bar="星空マップ", barPv="プレビュー", save_s="保存",
    how_h="3 ステップで星空マップを作る", how=[("記念日を選ぶ", "記念日、プロポーズ、初デート、出会った日、結婚式の夜、誕生日。選ぶとタイトルが入り、自由に書き換えられます。"),
                                          ("時刻と場所を入れる", "都市や観光地を検索、地名は自由に書けます。その瞬間に頭上にあった本当の星・月・惑星を計算します。"),
                                          ("デザインを選んで保存", "スマホ壁紙、A4 印刷、Instagram 用の正方形。4 つの配色から選び、シルエットの有無も選んで、ワンタップで保存。")],
    src_h="本物の星空？データの出どころ", src_lead="本物です。星・月・惑星はすべて、入力した日付・時刻・場所から、以下の公開データと計算式で求めています。飾りの点ではありません。",
    src=[("恒星", "XHIP 拡張ヒッパルコス星表（Anderson &amp; Francis 2012、ESA ヒッパルコス衛星の観測）から、5.8 等より明るい肉眼で見える約 4,000 個。オープンソースの d3-celestial（BSD-3）が整理したデータを使用"),
         ("星座線", "国際天文学連合（IAU）が定める 88 星座。線は d3-celestial より"),
         ("惑星", "NASA ジェット推進研究所（JPL）が公開する惑星の近似軌道要素（1800〜2050 年対応）。水星から土星まで"),
         ("月", "天体暦（Astronomical Almanac）の月の位置の式。月の満ち欠け、明るい側の向き、地上から見た視差も計算"),
         ("地球の自転と歳差", "その瞬間の恒星時に合わせて星空を回し、IAU 1976 の歳差式で星表の座標をその日に換算"),
         ("都市とタイムゾーン", "世界の都市はオープンデータ city-timezones（MIT）、日本の地名は私たちが整理。時差とサマータイムはブラウザ内蔵の IANA タイムゾーンデータで計算")],
    src_note="精度：オープンソースの天文計算ライブラリ Astronomy Engine と 2019〜2027 年の 3 つの日時・場所で比較し、恒星と惑星の位置の誤差は 0.1° 未満（満月の幅の約 5 分の 1）、月は約 0.1° でした。図は空を見上げた向きで、中心が真上、北が上・東が左です。",
    plans_h="もっと特別な一枚に",
    plans=[("", "FREE", "無料の星空マップ", "US$0", ["本物の星空・月・惑星", "スマホ壁紙・A4・正方形", "シルエットのあり・なしを選べる"], "#tool", "", "今すぐ作る"),
           (" main", "MOST LOVED", "星空マップ＋似顔絵", "US$69", ["写真からおふたりの似顔絵を描いて、あの夜の星空に", "印刷用 PNG＋PDF：A4、A3、8×10、12×16 インチ", "スマホ壁紙付き", "ラフの修正 2 回まで無料、約 2〜3 週間"], "mailto:theperfectmatchfilters@gmail.com", "star_quote", 'メールで相談する <span class="arr">→</span>'),
           ("", "ADD-ON", "招待状に追加：出会った夜の星空", "+US$19", ["Web 招待状をご注文のおふたりへ", "招待状の似顔絵をそのまま使用", "招待状に「出会った夜の星空」のページを追加", "同じ図の印刷用データ"], "/ja/#web", "star_invite", "招待状を見る")],
    plans_note="データのみのお届けです。ご自身やプリントショップで印刷できます。実物の発送はしていません。",
)
SM_FAQ = [
    ("星空圖是真的嗎？", "是真的。依你選的日期、時間和地點，用 XHIP 依巴谷星表、NASA JPL 行星公式和天文年曆的月亮公式，算出那一刻約 4,000 顆肉眼看得到的星、月亮和五顆行星的位置，誤差小於 0.1°。資料來源都列在上面「資料從哪裡來」。"),
    ("可以免費做「我們相遇那晚」的星空圖嗎？", "可以，免費、不用註冊。在「紀念什麼」選「相遇那天」，填日期、地點，時間記不得就用晚上 8 點，存下來就好。很多情侶會各存一張當手機桌布，或印成 A4 當紀念日禮物。"),
    ("可以做生日星空圖嗎？", "可以。選「生日」，填出生的日期、時間和地點，就會畫出那一刻的星空；選了生日會先拿掉雙人剪影，想放也可以再打開。白天出生的話，圖上照樣畫出星星真正的位置。"),
    ("日期和地點會被上傳嗎？", "不會。星空在你的瀏覽器裡計算和畫出來，日期、地點、文字都不會傳到我們或任何伺服器；GA4 只記錄選了哪種情境和風格。"),
    ("地點找不到怎麼辦？可以寫自己的地名嗎？", "可以。先搜尋附近的城市（相距幾十公里，星空幾乎一樣），再在「圖上寫的地名」寫你想要的字，例如「我們家頂樓」。在搜尋框直接按 Enter，也會把打的字當成圖上的地名。"),
    ("可以印出來嗎？可以印多大？", "選「A4 直式」會輸出 2480 × 3508 像素，用 300 dpi 印 A4 剛好。想印更大、加框，或要 A3、12×16 吋的檔案，可以詢問「星空圖＋似顏繪」，我們會出列印級的檔案。"),
    ("在國外結婚或旅行，時間要填哪裡的？", "填當地時間。選了地點之後，工具會依那個地方的時區換算，夏令時間也會算進去。"),
    ("那個時間天還亮著，怎麼辦？", "工具會提醒你那時候天還亮、其實看不到星星，但圖上照樣會畫出星星真正的位置。想要更像夜晚，可以把時間改到晚上。"),
    ("剪影可以換成我們嗎？", "可以。這就是「星空圖＋似顏繪」（NT$2,200）：我們照你們的照片畫雙人似顏繪，放進同一片星空。已經在我們這裡訂電子喜帖的新人，可以加購 NT$600，沿用喜帖的似顏繪，喜帖裡也會多一段「相遇那晚的星空」。"),
    ("可以拿來賣或商用嗎？", "可以當手機桌布、送禮、列印掛在家裡、分享到社群；請不要把圖片本身拿去販售。"),
]
SM_FAQ_EN = [
    ("Is it the real night sky?", "Yes. From your date, time and place we calculate where about 4,000 naked-eye stars (XHIP Hipparcos catalog), the Moon and five planets (NASA JPL formulas) were at that moment, accurate to within 0.1°. All sources are listed above under “Our data sources”."),
    ("Can I make a free star map of the night we met?", "Yes, it's free with no sign-up. Choose “The night we met”, enter the date and place (use 8 PM if you don't remember the time), and save it. Many couples save one each as matching phone wallpapers, or print it in A4 as an anniversary gift."),
    ("Can I make a birthday star map?", "Yes. Choose “Birthday” and enter the date, time and place of birth to see the sky at that moment. The couple silhouette is turned off for birthdays, and you can switch it back on. Born in the daytime? The map still shows where the stars really were."),
    ("Are my date and place uploaded?", "No. The sky is calculated and drawn in your browser. Your date, place and text are never sent to us or any server. Google Analytics only records which occasion and style you picked."),
    ("I can't find my place. Can I write my own place name?", "Yes. Search a nearby city (the sky is practically identical within tens of kilometers), then type any name you like under “Place name on the map”. Pressing Enter in the search box also uses what you typed as the printed name."),
    ("Can I print it? How big?", "Choose “A4 portrait” to get 2480 × 3508 pixels, which prints A4 at 300 dpi. For bigger prints or a frame-ready A3 or 12×16 in file, ask about the night sky map + portrait and we'll prepare print-ready files."),
    ("We married abroad. Which time should I use?", "Use the local time where it happened. Once you pick the place, the time zone and daylight saving are handled automatically."),
    ("It was still daylight at that time. Is that OK?", "The tool will let you know the sky was still bright and you couldn't actually see stars, but the map still shows where they really were. For a more night-like map, move the time to the evening."),
    ("Can the silhouettes look like us?", "Yes. That's our night sky map + illustrated portrait (US$69): we draw you both from your photos and place you under the same sky."),
    ("Can I sell it or use it commercially?", "Use it as a wallpaper, a gift, a framed print at home or on social media. Please don't sell the image itself."),
]
SM_FAQ_JA = [
    ("本物の星空ですか？", "本物です。入力した日付・時刻・場所から、XHIP ヒッパルコス星表、NASA JPL の惑星の式、天体暦の月の式を使って、その瞬間の約 4,000 個の恒星・月・5 つの惑星の位置を計算しています（誤差 0.1° 未満）。出どころは上の「データの出どころ」にまとめています。"),
    ("ふたりが出会った夜の星空マップを無料で作れますか？", "無料・登録不要で作れます。「出会った日」を選んで日付と場所を入れ、時刻を覚えていなければ夜 8 時のまま保存すれば完成です。おそろいのスマホ壁紙にしたり、A4 に印刷して記念日のプレゼントにするカップルも多いです。"),
    ("誕生日の星空マップも作れますか？", "作れます。「誕生日」を選んで、生まれた日付・時刻・場所を入れると、その瞬間の星空を描きます。誕生日を選ぶとふたりのシルエットは外れますが、あとから付けることもできます。昼に生まれた場合も、星の本当の位置をそのまま描きます。"),
    ("日付や場所はアップロードされますか？", "されません。星空はブラウザの中で計算して描いているので、日付・場所・文字が私たちやほかのサーバーに送られることはありません。Google アナリティクスで記録するのは、選んだ記念日の種類とデザインだけです。"),
    ("場所が見つかりません。地名を自由に書けますか？", "書けます。近くの都市を検索して選び（数十 km 以内なら星空はほぼ同じです）、「図に入れる地名」に好きな言葉を書いてください。検索欄でそのまま Enter を押しても、入力した文字が図の地名になります。"),
    ("印刷できますか？どのくらいの大きさまで？", "「A4 縦」を選ぶと 2480 × 3508 ピクセルで書き出され、300 dpi で A4 にぴったりです。もっと大きなサイズや額装用の A3・12×16 インチのデータが必要なら、「星空マップ＋似顔絵」でご相談ください。"),
    ("海外で結婚式を挙げました。時刻はどこの時間？", "現地の時刻を入れてください。場所を選ぶと、その土地のタイムゾーンとサマータイムで自動的に換算します。"),
    ("その時刻はまだ明るかったのですが？", "まだ空が明るく実際には星が見えなかったことをお知らせしますが、図には星の本当の位置をそのまま描きます。夜らしい図にしたいときは、時刻を夜に変えてみてください。"),
    ("シルエットをふたりの似顔絵にできますか？", "できます。「星空マップ＋似顔絵」（US$69）で、写真をもとにおふたりを描いて同じ星空に入れます。"),
    ("販売や商用に使えますか？", "スマホ壁紙、プレゼント、印刷して飾る、SNS でシェアするのは自由です。画像そのものを販売するのはご遠慮ください。"),
]


def sm_ld(url, name, lang, cur, desc, faq, features):
    return [{"@type": "WebApplication", "name": name, "url": SITE + url, "applicationCategory": "DesignApplication",
             "operatingSystem": "Any", "inLanguage": lang, "isAccessibleForFree": True, "publisher": PROVIDER,
             "offers": {"@type": "Offer", "price": "0", "priceCurrency": cur}, "featureList": features, "description": desc},
            {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]}]


def sm_intl_body(T, crumb, h1, lead, acts, faq, kicker_faq):
    return f"""  <section class="page-hero">
    <div class="wrap">
      <p class="crumb">{crumb}</p>
      <h1>{h1}</h1>
      <p class="lead">{lead}</p>
      <div class="acts">{acts}</div>
    </div>
  </section>
{sm_tool(T)}
{sm_how(T)}
{sm_src(T)}
{sm_plans(T)}
  <section id="faq">
    <div class="wrap">
      <div class="chapter"><span class="no">✦</span><div><span class="kicker">FAQ</span><h2>{kicker_faq}</h2></div></div>
      {faq_html(faq)}
    </div>
  </section>{sm_tail(T)}"""


SM_JS = f'<script src="/assets/star-map.js?v={SM_V}" defer></script>\n'
sm_rel_zh = """  <section style="padding-top:0">
    <div class="wrap">
      <div class="bundle" style="grid-template-columns:1fr">
        <div><span class="kicker">Wedding tools</span><h3>正在籌備婚禮？</h3><p>免費的婚禮座位表小工具：Excel 名單上傳，依雙方親友和群組自動排桌，手機點一下就能換桌，同性、異性伴侶都適用。</p></div>
        <div class="acts" style="display:flex;gap:10px;flex-wrap:wrap"><a class="pill ghost" href="/seating/" data-cta="related_link" data-cta-type="wedding">婚禮座位表小工具</a><a class="pill ghost" href="/blog/" data-cta="related_link" data-cta-type="wedding">婚禮籌備文章</a></div>
      </div>
    </div>
  </section>
"""
sm_body = hero('<a href="/blog/#tools">免費小工具</a> › 星空紀念圖', "星空紀念圖產生器<br>那一晚，頭頂上的星星",
               "選一個日子、一個地方：我們相遇的那一晚、第一次約會、求婚、婚禮當晚、週年紀念，或是生日。我們用天文資料算出那一刻真實的星空、月亮和行星，做成手機桌布、A4 列印或 IG 正方形圖。免費、不用註冊，資料只在你的瀏覽器。",
               '<a class="pill" href="#tool">開始做 <span class="arr">→</span></a><a class="pill ghost" href="#data">資料從哪裡來</a>') + "\n" + sm_tool(SM_ZH) + "\n" + sm_how(SM_ZH) + "\n" + sm_src(SM_ZH).replace('<section style="padding-top:0">', '<section style="padding-top:0" id="data">', 1) + "\n" + sm_plans(SM_ZH) + "\n" + sm_rel_zh + faq_sec(SM_FAQ) + sm_tail(SM_ZH)
built.append(page("/star-map/", "星空紀念圖", "星空圖產生器（免費）｜週年紀念、求婚、婚禮那晚的真實星空，做成手機桌布｜編織日和",
                  "免費的星空圖產生器：選相遇那晚、週年紀念、求婚、婚禮當晚或生日的日期、時間和地點，依 NASA JPL 與依巴谷星表算出那一刻真實的星星、月亮和行星，做成手機桌布、A4 列印或 IG 正方形。地名可以自己寫，資料只在你的瀏覽器。",
                  "wedding|工具|星空紀念圖|週年與婚禮紀念", sm_body,
                  sm_ld("/star-map/", "星空紀念圖產生器", "zh-Hant-TW", "TWD", "選日期、時間和地點，算出那一刻真實的星空、月亮和行星，做成手機桌布、A4 列印或 IG 正方形的紀念星空圖。適合情侶的相遇紀念、週年紀念、求婚、婚禮，也可以做生日星空圖。", SM_FAQ,
                        ["依日期、時間、地點計算真實星空", "月亮與五顆行星", "手機桌布、A4 列印、IG 正方形", "四種風格", "台灣鄉鎮景點與世界城市搜尋，地名可自訂", "資料只在瀏覽器"])
                  + [{"@type": "Service", "name": "星空圖＋似顏繪", "provider": PROVIDER, "areaServed": "TW", "offers": offer("星空圖＋似顏繪", 2200, "雙人似顏繪放進指定日期地點的星空，列印級數位檔與手機桌布")}],
                  extra_js=SM_JS, tool_id="wedding_star_map"))

sm_body_en = sm_intl_body(SM_EN, '<a href="/en/">Illustrated Wedding</a> › Star map', "Free Star Map Generator<br>The stars the night we met",
                          "A free star map for couples. Pick a date and a place: the night you met, your first date, the proposal, your wedding night, an anniversary or a birthday. We calculate the real stars, Moon and planets at that moment from astronomy data and turn them into a phone wallpaper, an A4 print or a square post. Free, no sign-up, and nothing leaves your browser.",
                          '<a class="pill" href="#tool">Start <span class="arr">→</span></a><a class="pill ghost" href="#faq">FAQ</a>', SM_FAQ_EN, "Questions")
built.append(page_intl("en", "/en/star-map/", "Free Star Map Generator: Night Sky by Date & Location | Knitting Hiyori",
                       "Free star map of the night you met, your wedding or a birthday: the real stars, Moon and planets for any date and place. Save as a wallpaper or A4 print.",
                       "wedding|工具|星空紀念圖|週年與婚禮紀念", sm_body_en,
                       sm_ld("/en/star-map/", "Star Map Generator", "en", "USD", "Enter a date, time and place to see the real stars, Moon and planets at that moment, and save it as a phone wallpaper, A4 print or square post. Made for couples: the night you met, anniversaries, proposals and weddings, plus birthday star maps.", SM_FAQ_EN,
                             ["Real night sky by date, time and location", "Moon phase and five planets", "Phone wallpaper, A4 print, square post", "Four styles", "Custom place name", "Nothing leaves your browser"]),
                       [("Illustrated Wedding", "/en/"), ("Star map", "/en/star-map/")], SM_JS, tool_id="wedding_star_map"))

sm_body_ja = sm_intl_body(SM_JA, '<a href="/ja/">似顔絵ウェディング</a> › 星空マップ', "スターマップ作成ツール<br>あの夜、ふたりの頭上にあった星空",
                          "ふたりが出会った夜、初デート、プロポーズ、結婚式の夜、記念日、そして誕生日。日付と場所を入れると、その瞬間の本物の星空・月・惑星を天文データから計算して、スマホ壁紙、A4 印刷、Instagram 用の正方形の画像にします。無料・登録不要で、データはブラウザの外に出ません。",
                          '<a class="pill" href="#tool">作ってみる <span class="arr">→</span></a><a class="pill ghost" href="#faq">よくある質問</a>', SM_FAQ_JA, "よくある質問")
built.append(page_intl("ja", "/ja/star-map/", "スターマップ作成（無料）｜記念日・プロポーズ・結婚式の夜の星空を日付と場所から再現｜Knitting Hiyori",
                       "無料のスターマップ作成ツール。出会った夜、記念日、プロポーズ、結婚式の夜、誕生日の日付・時刻・場所を入れると、その瞬間の本物の星空・月・惑星を再現し、スマホ壁紙や A4 印刷、正方形の画像で保存できます。地名は自由に書けて、データはブラウザの外に出ません。",
                       "wedding|工具|星空紀念圖|週年與婚禮紀念", sm_body_ja,
                       sm_ld("/ja/star-map/", "スターマップ作成ツール", "ja", "JPY", "日付・時刻・場所から、その瞬間の本物の星空・月・惑星を再現し、スマホ壁紙・A4 印刷・正方形の画像で保存できる無料ツール。出会った夜、記念日、プロポーズ、結婚式、誕生日に。", SM_FAQ_JA,
                             ["日付・時刻・場所から本物の星空を計算", "月の満ち欠けと 5 つの惑星", "スマホ壁紙・A4 印刷・正方形", "4 つのデザイン", "地名は自由入力", "データはブラウザの外に出ない"]),
                       [("似顔絵ウェディング", "/ja/"), ("星空マップ", "/ja/star-map/")], SM_JS, tool_id="wedding_star_map"))

# ── 結婚吉日曆（2026-12-02 Alison；程式 assets/wedding-dates.js、樣式 assets/wedding-dates.css、資料 assets/wedding-dates/days.json）──
# 第一版只有中文（英日要換成當地的選日標準，不是翻譯）。資料由 alison-agent 100_Todo/projects/wedding-tools/wedding-dates/make_data.js 產生。
# 「資料從哪裡來」要跟產生器一致：換資料或規則就改 WD_SRC。SEO 陪跑：alison-agent 100_Todo/projects/wedding-tools/ 的吉日曆 SEO 檔。
WD_V = 2   # 改 JS／CSS 時加一
WD_JS = f'<script src="/assets/wedding-dates.js?v={WD_V}" defer></script>\n'
WD_TOOL = f"""  <link rel="stylesheet" href="/assets/wedding-dates.css?v={WD_V}">
  <section class="wd-sec" id="tool">
    <div class="wrap">
      <div class="wd-app loading" id="wd-app">
        <div class="wd-main">
          <div class="wd-card">
            <h2><span class="wd-step">1</span>哪一年、看什麼</h2>
            <div class="wd-chips" id="wd-year" role="group" aria-label="年份"></div>
            <div class="wd-chips" id="wd-mode" role="group" aria-label="看結婚或訂婚" style="margin-top:10px"></div>
          </div>
          <div class="wd-card">
            <h3 class="t"><span class="wd-step">2</span>兩位新人的生肖（選填）</h3>
            <div class="wd-row">
              <label class="wd-field">新人 A<select class="wd-in" id="wd-a"></select></label>
              <label class="wd-field">新人 B<select class="wd-in" id="wd-b"></select></label>
            </div>
            <p class="wd-hint">填了就會避開「沖」到你們的日子。生肖照農曆年算：1、2 月出生的人，要看生日在不在農曆新年以前。</p>
          </div>
          <div class="wd-card">
            <h3 class="t"><span class="wd-step">3</span>篩選</h3>
            <label class="wd-tg"><input type="checkbox" id="wd-wk">只看週六、週日和國定假日</label>
            <label class="wd-tg"><input type="checkbox" id="wd-ghost">避開農曆七月</label>
            <label class="wd-tg"><input type="checkbox" id="wd-m39">也避開農曆三月、九月</label>
          </div>
          <div class="wd-card">
            <div class="wd-viewbar"><h2 style="margin:0"><span class="wd-step">4</span>挑日子</h2><div class="wd-chips" id="wd-view" role="group" aria-label="看法"></div></div>
            <div class="wd-sum" id="wd-sum" aria-live="polite" style="margin-top:10px">日曆載入中⋯</div>
            <ul class="wd-legend"><li><i class="k-ok"></i>符合條件</li><li><i class="k-near"></i>宜，但沖到其中一位</li><li><i class="k-hol"></i>粉紅字＝週末、國定假日</li><li>★ 好記的日子</li><li>♥ 已收藏</li></ul>
          </div>
          <div class="wd-cal" id="wd-cal"></div>
          <div id="wd-list" hidden></div>
        </div>
        <aside id="wd-side" class="wd-main">
          <div class="wd-card">
            <div class="wd-det" id="wd-det"></div>
            <p class="wd-det-empty">👆 點月曆上的任何一天，這裡會出現那天的農曆、宜忌和沖煞。</p>
          </div>
          <div class="wd-card">
            <h3 class="t">♥ 我們的候選日</h3>
            <div id="wd-fav"></div>
            <div class="wd-fav-acts"><button class="pill wd-fav-act" type="button" id="wd-ics">加到行事曆（.ics）</button><button class="pill ghost wd-fav-act" type="button" id="wd-copy">複製清單</button></div>
          </div>
          <p class="wd-privacy">🔒 生肖和收藏的日子只存在你的瀏覽器，不會上傳。</p>
        </aside>
      </div>
    </div>
  </section>
  <dialog class="wd-dlg" id="wd-dlg" aria-label="這一天的詳細資料"><button class="x" type="button" id="wd-dclose" aria-label="關閉">×</button><div id="wd-dlg-body"></div></dialog>
  <div class="wd-toast" id="wd-toast" role="status" hidden></div>"""
WD_HOW = [("選年份", "2027、2028、2029 三年都有。看結婚選「宜嫁娶」，看訂婚、提親選「宜納采或訂盟」。"),
          ("填兩位的生肖", "會幫你避開沖到新人的日子；只想先看全年有哪些好日子，可以不填。"),
          ("篩選、收藏", "只看週末、避開農曆七月，點日子看宜忌，喜歡就收藏，最後加到行事曆或複製給家人。")]
WD_SRC = [("農曆、節氣、干支", "開源曆法程式庫 lunar-javascript 1.7.8（6tail，MIT 授權）計算，每一天都在瀏覽器外先算好，存成資料檔"),
          ("每日宜忌、沖煞", "同一個程式庫依傳統擇日規則（建除十二神、黃道黑道、神煞）推算，再換成台灣常用字（例「納采」「訂盟」）。「宜嫁娶」的判斷：宜的項目有嫁娶、忌的項目沒有嫁娶"),
          ("國定假日與補假", "依《紀念日及節日實施條例》的放假日與補假規則推算（週六放假前一天補、週日放假後一天補，春節遇週末往後補）。2027 年已和行政院核定的 116 年辦公日曆表對過：3 天以上連假 9 個、全年放假 121 天都一致。2028、2029 年人事行政總處還沒公告，以公告為準；不含「調整放假」"),
          ("無春年、雙春年、閏月", "用農曆新年和立春的日期比較算出來：2027 丁未年、2029 己酉年沒有立春，2028 戊申年有兩個立春和閏五月"),
          ("★ 好記的日子", "我們自己挑的：情人節、520、521、月日同數（例 7/7、11/11）和七夕，跟吉凶無關")]
WD_FAQ = [
    ("2027 年是無春年，可以結婚嗎？", "可以。2027 年 2 月 6 日起的丁未羊年剛好沒有立春，民間俗稱「無春年」或「寡婦年」，但這是年份的俗稱，不是擇日的規則；擇日看的是每一天的宜忌和生肖沖煞。2027 年照樣有 130 天宜嫁娶。家裡長輩介意的話，可以把日子挑在 2027 年 2 月 5 日以前（還是丙午馬年），或 2028 年的戊申年（有兩個立春，俗稱雙春年）。"),
    ("2027 年有幾天適合結婚？週末有幾天？", "依這個工具的資料，2027 年宜嫁娶的日子有 130 天；避開農曆七月後剩 118 天，其中落在週六、週日或國定假日的只有 45 天（週六 20 天）。熱門的週末好日子，宴客場地通常一年前就被訂走，越早挑越好。"),
    ("沖到生肖是什麼意思？沖到怎麼辦？", "每一天都會「沖」一個生肖，例如沖羊的日子，屬羊的人傳統上會避開辦大事。新人自己沖到，多數人會換一天；如果是長輩或伴娘伴郎沖到，常見的做法是請他們在迎娶、拜別、新娘進門那一刻迴避一下，不一定要換日子。"),
    ("為什麼跟我家的農民曆不太一樣？", "各家農民曆用的擇日流派和神煞不同，同一天的宜忌偶爾會不一樣。這個工具適合先把範圍縮小，挑出幾個候選日；真正決定前，建議再請熟悉的老師或長輩看看兩個人的八字。"),
    ("訂婚、提親要看哪一項？", "訂婚（文定）一般看「納采」或「訂盟」，結婚迎娶看「嫁娶」。在步驟 1 切換「訂婚、提親」，月曆就會改成標出宜納采或訂盟的日子。"),
    ("農曆七月真的不能結婚嗎？", "法律上當然可以，只是農曆七月俗稱鬼月，很多長輩會介意，所以預設會避開。兩家都不介意的話，可以把「避開農曆七月」關掉，場地通常也比較好訂、比較便宜。"),
    ("2028、2029 年的連假準嗎？", "2028、2029 年的國定假日是依法規推算的，人事行政總處還沒公告當年的辦公日曆表，可能會有調整放假或補班，請以正式公告為準。2027 年的連假已經和官方公告核對過。"),
    ("生肖和日期會被上傳嗎？", "不會。生肖、篩選條件和收藏的日子都只存在你的瀏覽器裡；GA4 只記錄看結婚或訂婚、符合的天數這類數字，不會記錄你挑的日期。"),
]
wd_src = sm_block("Data", "資料從哪裡來", '      <p class="wd-hint" style="margin:0 0 12px">每一天的農曆、宜忌、沖煞都是用公開的曆法規則算出來的，不是抄某一本農民曆。下面是每一項的來源：</p>\n      <div class="wd-src"><table>' +
                  "".join(f"<tr><th>{a}</th><td>{b}</td></tr>" for a, b in WD_SRC) + '</table></div>\n      <p class="wd-hint">提醒：各家農民曆的擇日流派不同，同一天的宜忌偶爾會不一樣。重要的日子，建議再請熟悉的老師或長輩看雙方八字。</p>').replace('<section style="padding-top:0">', '<section style="padding-top:0" id="data">', 1)
wd_how = sm_block("How to", "3 步驟挑好結婚日子", '      <div class="wd-how">' + "".join(f'<div><span class="n">{i + 1}</span><b>{b}</b><p>{p}</p></div>' for i, (b, p) in enumerate(WD_HOW)) + "</div>")
wd_next = """  <section style="padding-top:0">
    <div class="wrap">
      <div class="bundle" style="grid-template-columns:1fr">
        <div><span class="kicker">Next</span><h3>日子挑好了，接下來？</h3><p>把日子寫進喜帖：我們把你們畫成似顏繪，做成電子喜帖或紙本喜帖。也可以先用免費的座位表小工具排桌，或把婚禮那晚的星空做成紀念圖。</p></div>
        <div class="acts" style="display:flex;gap:10px;flex-wrap:wrap"><a class="pill" href="/?all=1#quote" data-cta="wd_service" data-cta-type="wedding">估價喜帖全套 <span class="arr">→</span></a><a class="pill ghost" href="/web-invitation/" data-cta="wd_invite" data-cta-type="wedding">看電子喜帖</a><a class="pill ghost" href="/seating/" data-cta="related_link" data-cta-type="wedding">座位表小工具</a><a class="pill ghost" href="/star-map/" data-cta="related_link" data-cta-type="wedding">星空紀念圖</a></div>
      </div>
    </div>
  </section>
"""
wd_body = hero('<a href="/blog/">婚禮籌備</a> › 結婚吉日曆', "2027～2029 結婚好日子<br>宜嫁娶吉日曆",
               "一次看 2027、2028、2029 三年宜嫁娶的日子：填兩位新人的生肖就會避開沖煞，可以只看週末和國定假日、避開農曆七月，點一天就看到農曆、宜忌和沖煞。免費、不用註冊，資料只存在你的瀏覽器。",
               '<a class="pill" href="#tool">開始挑日子 <span class="arr">→</span></a><a class="pill ghost" href="#data">資料從哪裡來</a>') + "\n" + WD_TOOL + "\n" + wd_how + "\n" + wd_src + "\n" + wd_next + faq_sec(WD_FAQ)
built.append(page("/wedding-dates/", "結婚吉日曆", "2027～2029 結婚好日子查詢｜宜嫁娶吉日曆，生肖沖煞、週末連假一次看｜編織日和",
                  "免費的結婚吉日曆：一次看 2027、2028、2029 年宜嫁娶、宜訂婚的好日子。填兩位新人的生肖自動避開沖煞，可以只看週末與國定假日、避開農曆七月，點日子就有農曆、宜忌、沖煞，收藏候選日加到行事曆。2027 無春年、2028 雙春年也一次說明。",
                  "wedding|工具|結婚吉日曆|查宜嫁娶與宜訂婚", wd_body,
                  sm_ld("/wedding-dates/", "結婚吉日曆", "zh-Hant-TW", "TWD", "查詢 2027～2029 年宜嫁娶、宜訂婚的日子，依新人生肖避開沖煞，篩選週末、國定假日並避開農曆七月，收藏候選日匯出行事曆。", WD_FAQ,
                        ["2027～2029 年每日農曆、宜忌、沖煞", "結婚（嫁娶）與訂婚（納采、訂盟）", "依兩位新人生肖避開沖煞", "只看週末與國定假日", "避開農曆七月、三月、九月", "收藏候選日，匯出 .ics 行事曆", "資料只存在瀏覽器"]),
                  extra_js=WD_JS, tool_id="wedding_dates"))

# ── 紀念日和｜天數紀念影片（2026-12-12 Zoe；程式 assets/days-video.js、樣式 assets/days-video.css、MP4 封裝 assets/days-video/mp4-muxer.js）──
# 企劃：knittinghiyori-specs progress/files/days-video-plan.md。先中文；分類「紀念與送禮」。之後 App「紀念日和」重用 days-video.js 的核心（DV.plan／frameAt／TPL）。
DV_V = 5   # 改 JS／CSS 時加一
DV_JS = f'<script src="/assets/days-video.js?v={DV_V}" defer></script>\n'
DV_TOOL = f"""  <link rel="stylesheet" href="/assets/days-video.css?v={DV_V}">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@500&family=LXGW+WenKai+TC&display=swap">
  <section class="dv-sec" id="tool">
    <div class="wrap">
      <div class="dv-app" id="dv-app" data-mode="acc">
        <div class="dv-card dv-pvc" id="dv-pvc">
          <div class="dv-pv p" id="dv-pv">
            <canvas id="dv-cv" role="img" aria-label="天數紀念影片預覽"></canvas>
            <button class="dv-play" id="dv-play" type="button" aria-label="播放預覽"><span>▶</span></button>
            <div class="dv-pv-demo" id="dv-pv-demo"><video data-src="/assets/days-video/demo-night.mp4" poster="/assets/days-video/demo-night.jpg" muted loop playsinline preload="none" aria-label="夜幕｜累積天數範例影片"></video><span class="dv-pv-tag">範例影片・放照片就換成你們的</span></div>
          </div>
          <p class="dv-meta" id="dv-meta" aria-live="polite"></p>
          <div class="dv-acts"><button class="pill dv-save" type="button" disabled>存成影片 <span class="arr">→</span></button></div>
          <div class="dv-prog" id="dv-prog" hidden><i></i></div>
          <p class="dv-note" id="dv-note" aria-live="polite"></p>
          <div class="dv-done" id="dv-done" hidden>
            <video id="dv-video" controls playsinline muted loop></video>
            <div class="dv-acts"><button class="pill" type="button" id="dv-share-file" hidden>存到手機／分享 <span class="arr">→</span></button><a class="pill ghost" id="dv-dl" href="#" download>下載影片</a></div>
            <p>沒有浮水印，可以直接發 IG、Threads，或在婚宴上播。想配音樂，用 IG 或剪映加上自己喜歡的歌。</p>
            <button class="dv-lnk dv-share-tool" type="button">把這個工具分享給朋友</button>
            <div class="dv-app-card"><b>想每天記錄？</b>「紀念日和」App 準備中：每天 3 秒，自動串成一整年的影片。</div>
          </div>
          <p class="dv-privacy">🔒 照片只在你的瀏覽器裡處理，不會上傳。</p>
        </div>
        <div class="dv-opts">
          <div class="dv-card"><h2><span class="dv-step">1</span>做哪一種？</h2><div class="dv-chips" id="dv-mode" role="group" aria-label="做哪一種？"></div>
            <p class="dv-hint only-acc">累積天數：每張照片自動算「第幾天」，最後停在今天（或婚禮那天）。</p>
            <p class="dv-hint only-cd">活動倒數：照片照你排的順序，從 D-幾天倒數到 D-day，適合婚禮預告、生日、旅行。</p></div>
          <div class="dv-card"><h3><span class="dv-step">2</span>日期和標題</h3>
            <div class="dv-row only-acc">
              <label class="dv-field">起點日（第 1 天）<input class="dv-in" type="date" id="dv-start"></label>
              <label class="dv-field">終點日（大日子）<input class="dv-in" type="date" id="dv-end"></label>
            </div>
            <div class="dv-calc only-acc" id="dv-calc" aria-live="polite"></div>
            <div class="dv-row only-cd">
              <label class="dv-field">活動日期（D-day）<input class="dv-in" type="date" id="dv-evdate"></label>
              <label class="dv-field">從哪天開始倒數<input class="dv-in" type="date" id="dv-from"></label>
            </div>
            <div class="dv-row only-cd" style="grid-template-columns:1fr"><label class="dv-field">活動名稱<input class="dv-in" id="dv-evname" maxlength="20" placeholder="例：我們結婚了"></label></div>
            <div class="dv-row only-acc" style="grid-template-columns:1fr"><label class="dv-field">最後一格的標題<input class="dv-in" id="dv-title" maxlength="20" placeholder="我們在一起"></label></div>
            <p class="dv-hint only-acc">起點日可以是認識、交往、寶寶出生或領養毛孩那天；終點日可以填今天、週年或婚禮那天。</p>
            <div class="dv-fact only-acc" id="dv-fact"><b>💡 範例為什麼是 2026.12.18 到 2028.05.20？</b><p>社群上把 2026 年 12 月 18 日叫做「最佳告白日」：從這天開始交往，2028 年 5 月 20 日剛好是你們的<b>第 520 天</b>，520 遇上 520。兩個日期相差 519 天，這個工具把交往那天算成第 1 天，所以正好是第 520 天。</p><p>打算 12/18 告白的人，現在就可以開始收集照片，到時候直接做成這支影片當驚喜。日期都可以改成你們自己的。</p><button class="dv-lnk" type="button" id="dv-fact-use">套用 1218 範例日期</button></div></div>
          <div class="dv-card"><h3><span class="dv-step">3</span>放照片</h3>
            <div class="dv-drop" id="dv-drop" role="button" tabindex="0" aria-label="選照片"><b>＋ 選照片</b><span>最多 60 張，會自動讀拍攝日期；電腦可以直接拖進來</span></div>
            <input type="file" id="dv-file" accept="image/*,.heic,.heif" multiple hidden>
            <div class="dv-pacts"><button class="dv-lnk" type="button" id="dv-sample">沒有照片？用範例照片試試</button><button class="dv-lnk" type="button" id="dv-clear">全部清掉</button><span class="dv-cnt" id="dv-cnt"></span></div>
            <p class="dv-hint">按 ★ 把一張照片設成「揭曉照」（例如婚紗照），會放在影片最後。LINE 傳來的照片常常沒有拍攝日期，可以在清單裡改。</p>
            <ul class="dv-list" id="dv-list"></ul></div>
          <div class="dv-card"><h3><span class="dv-step">4</span>樣式</h3>
            <div class="dv-grp"><span>模板</span><div class="dv-chips" id="dv-tpl" role="group" aria-label="模板"></div></div>
            <div class="dv-grp"><span>尺寸</span><div class="dv-chips" id="dv-fmt" role="group" aria-label="尺寸"></div></div>
            <div class="dv-grp"><span>長度</span><div class="dv-chips" id="dv-len" role="group" aria-label="長度"></div></div>
            <div class="dv-grp only-acc"><span>天數寫法</span><div class="dv-chips" id="dv-unit" role="group" aria-label="天數寫法"></div></div></div>
        </div>
      </div>
    </div>
  </section>
  <div class="dv-toast" id="dv-toast" role="status" hidden></div>
  <div class="dv-bar"><span>紀念日和</span><button type="button" class="dv-lnk" id="dv-bar-pv">看預覽</button><button class="pill dv-save" type="button" disabled>存成影片</button></div>"""
DV_HOW = [("選起點日", "認識、交往、寶寶出生的那天就是第 1 天；做婚禮倒數就填婚禮日期。"),
          ("放照片", "一次選好幾十張，會自動讀拍攝日期、算出每張是第幾天，照時間排好。"),
          ("挑模板，存成影片", "夜幕或手帳日和、直式或橫式，預覽沒問題就存成 MP4，沒有浮水印。")]
DV_FAQ = [
    ("為什麼範例日期是 2026 年 12 月 18 日？", "社群上把 2026 年 12 月 18 日叫做「最佳告白日」：從這天開始交往，到 2028 年 5 月 20 日剛好是第 520 天，520 遇上 520。兩個日期相差 519 天，這個工具把交往那天算成第 1 天，所以算出來正好是第 520 天。起點日和終點日都可以改成你們自己的日子。"),
    ("照片會被上傳嗎？", "不會。照片的讀取、排序、算天數和做成影片，全部在你的手機或電腦的瀏覽器裡完成，不會傳到我們或任何伺服器；GA4 只記錄選了哪種模式、模板和尺寸，不會記錄日期、文字和照片。"),
    ("天數怎麼算？第 1 天是哪一天？", "起點日那天算第 1 天，所以照片的天數是「拍攝日期減起點日再加 1」。例如 2020 年 9 月 23 日認識，同一天拍的照片是第 1 天，隔天是第 2 天。"),
    ("交往 100 天、520 天、1000 天是哪一天？", "在工具第 2 步的「起點日」選你們交往那天，下面會馬上算出今天是第幾天，並列出 100 天、200 天、520 天、1000 天和每個週年是哪一天、還有幾天。交往那天算第 1 天，所以第 100 天是交往日再加 99 天。想把那天做成影片，按「把終點日設成這天」再放照片就好。"),
    ("為什麼有些照片讀不到日期？", "照片檔裡的拍攝日期（EXIF）在傳送的過程中常常被拿掉，例如 LINE、Messenger 傳來的照片，或是截圖。讀不到的照片會先用檔案日期，清單裡會標出來，點日期就能自己改。"),
    ("iPhone 的照片可以用嗎？", "可以。用 iPhone 的 Safari 選照片就好，HEIC 格式也讀得到。用電腦的 Chrome 讀 HEIC 照片會失敗，請先轉成 JPG，或改用 Safari。"),
    ("影片有浮水印嗎？可以拿去婚宴播嗎？", "沒有浮水印，可以直接發 IG、Threads，或在婚宴開場播放。婚宴投影幕通常是橫的，尺寸選「橫式 16:9」；手機分享選「直式 9:16」。"),
    ("影片可以加音樂嗎？", "網頁版做出來的影片沒有聲音，因為流行歌有版權，我們不能幫你放。存好以後，用 IG、Threads 或剪映加上你們喜歡的歌就可以。"),
    ("最多可以放幾張照片？", "網頁版一次最多 60 張，手機才不會跑不動。照片多的話，挑每個時期最有代表性的幾張就好，影片 15 秒大約放 20～40 張最好看。"),
]
dv_how = sm_block("How to", "3 步驟做好天數紀念影片", '      <div class="dv-how">' + "".join(f'<div><span class="n">{i + 1}</span><b>{b}</b><p>{p}</p></div>' for i, (b, p) in enumerate(DV_HOW)) + "</div>")
# Demo 影片（2026-12-16 Alison）：用網頁本身的範例照片（程式畫的靜物、剪影背影，沒有真人）和 DV 核心輸出，720×1280、無聲。
# 重新產生：本機開 /days-video/，按「用範例照片試試」，用 DV.frameAt 逐格畫成 JPG 再用 ffmpeg 轉 H.264（見 specs progress/days-video.md 2026-12-16 紀錄）。
DV_DEMOS = [("night", "夜幕｜累積天數", "1218 交往，2028.05.20 停在第 520 天，最後揭曉婚紗照。"),
            ("diary", "手帳日和｜活動倒數", "從 D-100 倒數到婚禮那天，D-day 揭曉。")]
dv_demo = sm_block("Demo", "做出來長這樣", '      <div class="dv-demo">' + "".join(
    f'<figure><video src="/assets/days-video/demo-{k}.mp4" poster="/assets/days-video/demo-{k}.jpg" muted loop playsinline autoplay preload="none" aria-label="{t}範例影片"></video>'
    f'<figcaption><b>{t}</b>{d}</figcaption></figure>' for k, t, d in DV_DEMOS)
    + '</div>\n      <p class="dv-demo-note">範例照片是程式畫的生活靜物和剪影，沒有任何真人照片。換成你們的照片，就會變成你們的故事。</p>')
dv_cmp = sm_block("Web & App", "網頁版和「紀念日和」App", """      <table class="dv-cmp"><thead><tr><th></th><th>網頁版（免費）</th><th>App（準備中）</th></tr></thead><tbody>
        <tr><th>能做什麼</th><td>累積天數、活動倒數影片</td><td>同左，再加每天 3 秒記錄生活，自動串成一整年</td></tr>
        <tr><th>照片</th><td>一次最多 60 張</td><td>不限張數，直接讀相簿</td></tr>
        <tr><th>模板</th><td>夜幕、手帳日和</td><td>全部模板，每季新增</td></tr>
        <tr><th>浮水印</th><td>沒有</td><td>沒有</td></tr>
      </tbody></table>""")
dv_next = """  <section style="padding-top:0">
    <div class="wrap">
      <div class="bundle" style="grid-template-columns:1fr">
        <div><span class="kicker">Keepsake</span><h3>還想留下更多紀念？</h3><p>把相遇那晚的星空做成紀念圖；正在籌備婚禮，可以用免費的座位表小工具排桌，或請我們把你們畫成似顏繪喜帖。</p></div>
        <div class="acts" style="display:flex;gap:10px;flex-wrap:wrap"><a class="pill ghost" href="/star-map/" data-cta="related_link" data-cta-type="wedding">星空紀念圖</a><a class="pill ghost" href="/seating/" data-cta="related_link" data-cta-type="wedding">座位表小工具</a><a class="pill ghost" href="/caricature/" data-cta="days_caricature" data-cta-type="wedding">看似顏繪作品</a></div>
      </div>
    </div>
  </section>
"""
dv_body = hero('<a href="/blog/#tools">免費小工具</a> › 天數紀念影片', "天數紀念影片<br>從第 1 天，到今天",
               "把照片丟進來，自動算出每一張是你們的第幾天，做成先快後慢、最後停在大日子的紀念影片。交往週年、婚禮開場、婚禮倒數、寶寶成長都適用。免費、沒有浮水印、不用註冊，照片不會上傳。",
               '<a class="pill" href="#tool">開始做 <span class="arr">→</span></a><button class="pill ghost dv-share-tool" type="button">分享給朋友</button>'
               '<a class="dv-calc-jump" href="#dv-calc">只想算交往第幾天？選日期馬上算 ↓</a>') + "\n" + DV_TOOL + "\n" + dv_how + "\n" + dv_demo + "\n" + dv_cmp + "\n" + dv_next + faq_sec(DV_FAQ)
built.append(page("/days-video/", "天數紀念影片", "天數紀念影片產生器＆交往天數計算（免費）｜照片自動算第幾天，做成交往週年、婚禮倒數影片｜編織日和",
                  "免費的天數紀念影片產生器：放進照片，自動讀拍攝日期、算出每張是你們的第幾天，做成先快後慢、最後停在大日子的影片。交往週年、婚禮開場、婚禮倒數 D-day、寶寶成長都適用，直式 IG 或橫式婚宴投影，沒有浮水印，照片不上傳。也能當交往天數計算機：選交往那天，馬上知道今天第幾天、100、520、1000 天是哪一天。",
                  "wedding|工具|天數紀念影片|紀念日累積與倒數", dv_body,
                  sm_ld("/days-video/", "紀念日和｜天數紀念影片", "zh-Hant-TW", "TWD", "放進照片，自動依拍攝日期算出第幾天（或倒數 D-幾天），做成先快後慢、停在大日子的紀念影片，存成 MP4。", DV_FAQ,
                        ["依照片拍攝日期自動算第幾天", "活動倒數 D-day 影片", "先快後慢的節奏", "夜幕、手帳日和兩款模板", "直式 9:16 與橫式 16:9，存成 MP4", "沒有浮水印", "照片只在瀏覽器處理"]),
                  extra_js=DV_JS, tool_id="wedding_days_video",
                  og_image="/assets/days-video/og.jpg", og_alt="天數紀念影片產生器：放進照片自動算出第幾天，做成交往週年、婚禮倒數影片，免費、沒有浮水印"))

# ── 部落格文章與首頁（輔助函式在上面「部落格共用」） ──
AUTHOR = [{"@type": "Person", "name": "Zoe"}, {"@type": "Person", "name": "Alison"}]
for P in POSTS:
    check_post(P)
    url = post_url(P)
    cv, ch = P["cover"], P["cheat"]
    meta = f'<p class="meta">{CAT_NAME[P["cat"]]}｜Zoe & Alison｜發布 {P["published"]}' + (f'｜更新 {P["modified"]}' if P["modified"] != P["published"] else "") + "</p>"
    src = "".join(f'<li><a href="{u}" rel="noopener" target="_blank">{n}</a></li>' for n, u in P.get("sources", []))
    cheat_fig = (f'<figure class="cheat"><img src="/assets/blog/{ch["img"]}" alt="{html.escape(ch["alt"])}" loading="lazy" width="1080" height="1350">'
                 f'<figcaption>{ch.get("caption", strip(ch["title"]).replace(chr(10), ""))}</figcaption>'
                 f'<div class="acts"><a class="pill ghost" href="/assets/blog/{ch["img"]}" download data-cta="cheat_save" data-cta-type="wedding">⬇ 存圖</a></div></figure>')
    sum3 = '<div class="sum3"><b>3 句話看懂</b><ol>' + "".join(f"<li><span>{x}</span></li>" for x in P["summary"]) + "</ol></div>"
    body = f"""  <section class="page-hero post-hero">
    <div class="wrap post" style="padding:0">
      <p class="crumb"><a href="/">似顏繪喜帖</a> › <a href="/blog/">婚禮籌備</a> › <a href="/blog/#{P['cat']}">{CAT_NAME[P['cat']]}</a></p>
      <h1>{P['h1']}</h1>
      {meta}
    </div>
  </section>
  <section style="padding-top:0">
    <article class="wrap post">
      <figure class="post-cover"><img src="/assets/blog/{cv['img']}" alt="{html.escape(cv['alt'])}" width="1200" height="630" fetchpriority="high"></figure>
      {sum3}
      {toc(P)}
      <p class="lead-p">{P['lead']}</p>
{P['body'].replace(CHEAT, cheat_fig)}
      {end_card(P['service'])}
      {related(P)}
      <h2 id="faq">常見問題</h2>
      {faq_html(P['faq'])}
      {f'<h2 id="sources">資料來源</h2>{chr(10)}      <ul class="sources">{src}</ul>' if src else ""}
    </article>
  </section>
"""
    ld = [{"@type": "BlogPosting", "headline": strip(P["h1"]), "description": P["desc"], "datePublished": P["published"], "dateModified": P["modified"],
           "author": AUTHOR, "publisher": PROVIDER, "mainEntityOfPage": SITE + url, "inLanguage": "zh-Hant-TW", "articleSection": CAT_NAME[P["cat"]],
           "image": [{"@type": "ImageObject", "url": f"{SITE}/assets/blog/{cv['img']}", "width": 1200, "height": 630, "caption": cv["alt"]},
                     {"@type": "ImageObject", "url": f"{SITE}/assets/blog/{ch['img']}", "width": 1080, "height": 1350, "caption": ch["alt"]}]},
          faq_ld(P["faq"])]
    built.append(page(url, strip(P["h1"]).split("：")[0], P["title"], P["desc"], f"wedding|文章|{P['ga']}|婚禮筆記", body, ld,
                      og_image=f"/assets/blog/{cv['img']}", og_alt=cv["alt"], article=(P["published"], P["modified"])))

by_cat = [(c, n, d, sorted((P for P in POSTS if P["cat"] == c), key=lambda x: x["modified"], reverse=True)) for c, n, d in CATS]
by_cat = [x for x in by_cat if x[3]]
TOOLS = [  # (網址, 名稱, 一句說明, 分類)：婚禮籌備首頁的「免費小工具」；分類「婚禮籌備」「紀念與送禮」（Alison 2026-12-02）
    ("/seating/", "🪑 婚禮座位表小工具", "下載 Excel 範本填賓客名單，上傳後依雙方親友和群組自動排桌，手機點一下就能換桌，排好可下載 Excel 或列印。同性、異性伴侶都適用。", "婚禮籌備"),
    ("/wedding-dates/", "📅 結婚吉日曆", "2027～2029 宜嫁娶、宜訂婚的好日子，填兩位的生肖避開沖煞，只看週末、避開農曆七月，收藏候選日加到行事曆。", "婚禮籌備"),
    ("/star-map/", "🌙 星空紀念圖", "選週年、求婚或婚禮那晚的日期和地點，算出真實的星空，做成手機桌布或 A4 列印。", "紀念與送禮"),
    ("/days-video/", "🎞️ 天數紀念影片", "放進照片，自動算出每張是你們的第幾天，做成停在大日子的紀念影片；交往週年、婚禮開場、婚禮倒數都適用。", "紀念與送禮"),
]
blog_body = hero("婚禮籌備", "婚禮籌備",
                 "結婚登記要帶什麼、書約法條怎麼寫、婚禮歌單怎麼挑、座位怎麼排⋯⋯我們把籌備婚禮時用得到的文章和免費小工具整理在這裡，每篇文章開頭都先給 3 句話結論。",
                 "") + f"""
  <section style="padding-top:0">
    <div class="wrap">
      <ul class="cats" aria-label="分類"><li><a href="#tools">免費小工具（{len(TOOLS)}）</a></li>{"".join(f'<li><a href="#{c}">{n}（{len(ps)}）</a></li>' for c, n, _, ps in by_cat)}</ul>
      <div class="blog-cat" id="tools"><h2>免費小工具</h2><p>籌備婚禮、紀念日送禮都用得到，免費、不用註冊，資料只存在你的瀏覽器。</p>{"".join(f'<h3 class="tool-grp">{g}</h3><div class="post-list grid tools">' + "".join(f'<a href="{u}" data-cta="blog_tool" data-cta-type="wedding"><b>{t}</b><span>{d}</span><small class="go">開始使用 →</small></a>' for u, t, d, gg in TOOLS if gg == g) + "</div>" for g in ("婚禮籌備", "紀念與送禮"))}</div>
      {"".join(f'<div class="blog-cat" id="{c}"><h2>{n}</h2><p>{d}</p><div class="post-list grid">' + "".join(card(P, "blog_card") for P in ps) + "</div></div>" for c, n, d, ps in by_cat) or "<p>第一篇文章準備中。</p>"}
    </div>
  </section>"""
blog_ld = [{"@type": "Blog", "name": "婚禮籌備｜編織日和", "url": SITE + "/blog/", "inLanguage": "zh-Hant-TW", "publisher": PROVIDER,
            "blogPost": [{"@type": "BlogPosting", "headline": strip(P["h1"]), "url": SITE + post_url(P), "datePublished": P["published"], "dateModified": P["modified"],
                          "image": f"{SITE}/assets/blog/{P['cover']['img']}"} for P in POSTS]}]
built.append(page("/blog/", "婚禮籌備", "婚禮籌備｜結婚登記、婚禮歌單文章與免費座位表小工具｜編織日和",
                  "編織日和的婚禮籌備：結婚登記與法規（同性結婚登記、跨國婚姻）、婚禮歌單等文章，以及免費的婚禮座位表小工具（Excel 上傳自動排桌）。每篇文章開頭先給 3 句話結論。",
                  "wedding|文章|文章總覽|婚禮筆記", blog_body, blog_ld, robots="index, follow, max-image-preview:large" if POSTS else "noindex, follow"))

# 3. sitemap：英日西保持原樣，中文分頁只放可收錄的頁
sm_path = os.path.join(ROOT, "sitemap.xml")
sm = open(sm_path, encoding="utf-8").read()
sm = re.sub(r"  <!--HY-PAGES-->.*?<!--/HY-PAGES-->\n", "", sm, flags=re.S)
LASTMOD = {post_url(P): P["modified"] for P in POSTS}
LASTMOD["/blog/"] = max(LASTMOD.values(), default=TODAY)
LASTMOD["/seating/"] = "2026-12-02"
LASTMOD["/en/seating/"] = "2026-12-02"
LASTMOD["/ja/seating/"] = "2026-12-02"
LASTMOD["/wedding-dates/"] = "2026-12-02"
LASTMOD["/days-video/"] = "2026-12-12"
for _u in ("/star-map/", "/en/star-map/", "/ja/star-map/"):
    LASTMOD[_u] = "2026-12-24"
LASTMOD["/blog/"] = max(LASTMOD["/blog/"], "2026-12-01")
rows = "".join(f"  <url><loc>{SITE}{u}</loc><lastmod>{max(TODAY, LASTMOD.get(u, TODAY))}</lastmod></url>\n" for u, ok in built if ok)
sm = sm.replace("</urlset>", f"  <!--HY-PAGES-->\n{rows}  <!--/HY-PAGES-->\n</urlset>")
open(sm_path, "w", encoding="utf-8").write(sm)
print("built:", ", ".join(u + ("" if ok else "（noindex）") for u, ok in built))
home_fonts.apply()
