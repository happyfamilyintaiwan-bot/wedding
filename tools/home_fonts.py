"""四個首頁（/、/en/、/ja/、/es/）的輕量字型。build_pages.py、build_intl.py --live 最後會自動呼叫。

- 內文用手機／電腦內建的字；標題宋體、英文襯線只放首頁用到的字，放在 /assets/fonts/
- 只有首頁這樣做。其他分頁沿用 Google Fonts（build_pages.py 用 google_links() 換回來），因為分頁的字不一樣
- 首頁標題有新的字才會上網補抓；沒網路會提醒，缺的字先用內建字型
單獨執行：python3 tools/home_fonts.py
"""
import hashlib, json, os, re, urllib.parse, urllib.request
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "fonts")
REC = os.path.join(OUT, "home-chars.json")
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
A, B = "<!--HY-HOME-FONTS-->", "<!--/HY-HOME-FONTS-->"
GOOGLE = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
          '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
          '<link href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@0,6..96,400;0,6..96,500;1,6..96,400;1,6..96,500'
          '&family=Noto+Sans+TC:wght@400;500;700&family=Noto+Serif+TC:wght@500;700;900&display=swap" rel="stylesheet">')
LINKS = re.compile(r'<link rel="preconnect" href="https://fonts\.googleapis\.com">\s*<link rel="preconnect" href="https://fonts\.gstatic\.com" crossorigin>\s*'
                   r'<link href="https://fonts\.googleapis\.com/css2\?[^"]*" rel="stylesheet">')
REGION = re.compile(re.escape(A) + r".*?" + re.escape(B), re.S)
LATIN = "".join(chr(c) for c in range(0x21, 0x7f)) + "·–—‘’“”…•✦×→←↑↓✓✔¡¿ÁÉÍÓÚÜÑáéíóúüñ"
# 用宋體（--serif）的標籤與 class；首頁新增宋體的地方時補在這裡
TAGS = {"h1", "h2", "h3", "b", "i", "em", "strong", "legend", "summary", "small"}
CLASSES = {"vert", "quote-big", "big", "k", "kicker", "latin", "p"}
VOID = {"img", "br", "hr", "input", "meta", "link", "source", "path", "rect", "circle", "line", "use"}
# 檔名: (Google Fonts family, CSS 名稱, font-weight, font-style, 用到的字)
FACES = {
    "noto-serif-tc-home":    ("Noto+Serif+TC:wght@500..900", "Noto Serif TC", "500 900", "normal", "zh"),
    "noto-serif-tc-intl":    ("Noto+Serif+TC:wght@700", "Noto Serif TC", "700", "normal", "intl"),
    "noto-serif-jp-home":    ("Noto+Serif+JP:wght@500..700", "Noto Serif JP", "500 700", "normal", "ja"),
    "bodoni-moda":           ("Bodoni+Moda:ital,opsz,wght@0,6..96,400..500", "Bodoni Moda", "400 500", "normal", "latin"),
    "bodoni-moda-italic":    ("Bodoni+Moda:ital,opsz,wght@1,6..96,400..500", "Bodoni Moda", "400 500", "italic", "latin"),
    "inter":                 ("Inter:wght@400..700", "Inter", "400 700", "normal", "latin"),
}
BODONI = ["bodoni-moda", "bodoni-moda-italic"]
SANS_ZH = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif'
SANS_JA = '"Helvetica Neue", Arial, "Hiragino Sans", "Noto Sans JP", "Yu Gothic", system-ui, sans-serif'
# 首頁: (用哪些字型檔, 先載哪些, 內文字型；None＝不改)
HOMES = {
    "index.html":    (["noto-serif-tc-home"] + BODONI, ["bodoni-moda"], SANS_ZH),
    "ja/index.html": (["noto-serif-jp-home"] + BODONI, ["bodoni-moda"], SANS_JA),
    "en/index.html": (["noto-serif-tc-intl", "inter"] + BODONI, ["bodoni-moda"], None),
    "es/index.html": (["noto-serif-tc-intl", "inter"] + BODONI, ["bodoni-moda"], None),
}


class _Serif(HTMLParser):
    def __init__(self):
        super().__init__(); self.stack, self.chars = [], set()

    def handle_starttag(self, tag, attrs):
        if tag in VOID: return
        cls = set((dict(attrs).get("class") or "").split())
        self.stack.append((tag, tag in TAGS or bool(cls & CLASSES) or bool(self.stack and self.stack[-1][1])))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag: del self.stack[i:]; break

    def handle_data(self, data):
        if not self.stack or any(t == "style" for t, _ in self.stack): return
        if self.stack[-1][0] == "script":   # 估價、範本名稱等由程式寫進畫面的字
            data = "".join(c for c in re.sub(r"/\*[\s\S]*?\*/|(?m:(?<![:\"'])//.*$)", "", data) if ord(c) > 0x2e7f)
        elif not self.stack[-1][1]: return
        self.chars |= {c for c in data if c.isprintable() and not c.isspace()}


def _serif(page):
    p = _Serif(); p.feed(open(os.path.join(ROOT, page), encoding="utf-8").read()); return p.chars


def google_links(head):
    """給其他分頁用：把首頁專用區塊換回 Google Fonts"""
    return REGION.sub(lambda m: GOOGLE, head)


def _get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=40).read()


def _update(need):
    have = json.load(open(REC, encoding="utf-8")) if os.path.exists(REC) else {}
    for f, (family, _n, _w, _s, key) in FACES.items():
        path = os.path.join(OUT, f + ".woff2")
        if os.path.exists(path) and need[key] <= set(have.get(key, "")): continue
        text = "".join(sorted(need[key] | set(have.get(key, ""))))
        sheet = _get(f"https://fonts.googleapis.com/css2?family={family}&text={urllib.parse.quote(text)}").decode()
        urls = re.findall(r"url\((https://fonts\.gstatic\.com/[^)]+)\)", sheet)
        if len(set(urls)) != 1: raise ValueError(f"{f}：預期 1 個字型檔，拿到 {len(set(urls))} 個")
        data = _get(urls[0])
        if data[:4] != b"wOF2": raise ValueError(f"{f}：不是 woff2")
        os.makedirs(OUT, exist_ok=True); open(path, "wb").write(data)
        print(f"  首頁字型 {f} {len(data) / 1024:.0f} KB")
    full = {k: "".join(sorted(v | set(have.get(k, "")))) for k, v in need.items()}
    if full != have: json.dump(full, open(REC, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def apply():
    need = {"zh": _serif("index.html") | set(LATIN), "ja": _serif("ja/index.html") | set(LATIN),
            "intl": _serif("en/index.html") | _serif("es/index.html") | set(LATIN), "latin": set(LATIN)}
    try:
        _update(need)
    except Exception as e:
        print(f"⚠️ 首頁字型沒有更新（{e}）。缺的字會用內建字型；有網路時重跑就會補上")
    ver = {f: hashlib.md5(open(os.path.join(OUT, f + ".woff2"), "rb").read()).hexdigest()[:8] for f in FACES}
    for page, (faces, pre, sans) in HOMES.items():
        url = lambda f: f"/assets/fonts/{f}.woff2?v={ver[f]}"
        css = "".join(f'@font-face {{ font-family: "{FACES[f][1]}"; font-weight: {FACES[f][2]}; font-style: {FACES[f][3]}; '
                      f'font-display: swap; src: url("{url(f)}") format("woff2"); }}\n' for f in faces)
        css += f"html:root {{ --sans: {sans}; }}\n" if sans else ""
        css += "/* 首屏不能從完全透明開始，不然 PageSpeed 的最大內容會等動畫跑完 */\n.hero .rv { opacity: .35; }\n.langs a { white-space: nowrap; }\n"
        if page != "index.html":   # 語言按鈕不換行之後，大尺寸手機放不下頁首的估價按鈕（首屏還有一顆）
            css += "@media (max-width: 560px) { html .top .pill { display: none; } }\n"
        block = (A + "\n" + "".join(f'<link rel="preload" href="{url(f)}" as="font" type="font/woff2" crossorigin>\n' for f in pre)
                 + f"<style data-home-fonts>\n{css}</style>\n" + B)
        p = os.path.join(ROOT, page); s = open(p, encoding="utf-8").read()
        s, n = (REGION if A in s else LINKS).subn(lambda m: block, s, count=1)
        if n != 1: raise SystemExit(f"{page} 找不到字型設定的位置")
        open(p, "w", encoding="utf-8").write(s)
    print("首頁字型：4 個首頁已更新")


if __name__ == "__main__":
    apply()
