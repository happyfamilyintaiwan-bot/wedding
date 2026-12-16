"""天數紀念影片的分享預覽圖（og:image，1200×630）。2026-12-16 Alison
用網頁排版再截圖，字型和網站一樣（Google Fonts）；右邊放兩支 demo 影片的封面（夜幕、手帳日和）。
輸出 assets/days-video/og.jpg。
用法：python3 tools/make_days_og.py（用本機 Google Chrome 無頭截圖，需要網路載字型）"""
import pathlib, subprocess, tempfile
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

ROOT = pathlib.Path(__file__).resolve().parent.parent
DV = ROOT / "assets" / "days-video"

HTML = f"""<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@700&family=Noto+Sans+TC:wght@500&family=Bodoni+Moda:ital,wght@1,500&display=block" rel="stylesheet">
<style>
*{{margin:0;padding:0;box-sizing:border-box}}
body{{width:1200px;height:630px;background:#fbf4f2;font-family:"Noto Sans TC",sans-serif;color:#3a2128;position:relative;overflow:hidden}}
body::before{{content:"";position:absolute;right:-140px;top:-160px;width:640px;height:640px;border-radius:50%;background:#f5dfe0}}
.l{{position:absolute;left:80px;top:0;bottom:0;width:600px;display:flex;flex-direction:column;justify-content:center}}
.k{{font-family:"Bodoni Moda",serif;font-style:italic;color:#c97487;font-size:26px;display:flex;align-items:center;gap:14px}}
.k::before{{content:"";width:46px;height:1.5px;background:currentColor}}
h1{{font-family:"Noto Serif TC",serif;color:#5a2232;font-size:68px;line-height:1.18;margin:22px 0 24px;font-weight:700}}
p{{font-size:27px;line-height:1.6;color:#7c5d64}}
.tags{{display:flex;gap:12px;margin-top:28px}}
.tags span{{font-size:20px;color:#5a2232;background:#fff;border:1.5px solid #e6c9cd;border-radius:99px;padding:6px 18px}}
.ph{{position:absolute;width:236px;height:420px;border-radius:26px;overflow:hidden;border:8px solid #fff;box-shadow:0 18px 40px rgba(90,34,50,.22)}}
.ph img{{width:100%;height:100%;object-fit:cover;object-position:center 42%;display:block}}
.a{{left:690px;top:120px;transform:rotate(-5deg)}}
.b{{left:905px;top:78px;transform:rotate(4deg)}}
.url{{position:absolute;left:80px;bottom:34px;font-size:18px;color:#c97487;letter-spacing:.03em}}
</style></head><body>
<div class="l"><div class="k">Free anniversary video</div>
<h1>天數紀念影片</h1>
<p>放進照片，自動算出第幾天<br>做成交往週年、婚禮倒數影片</p>
<div class="tags"><span>免費</span><span>沒有浮水印</span><span>不用註冊</span></div></div>
<div class="ph a"><img src="{(DV / 'demo-night.jpg').as_uri()}"></div>
<div class="ph b"><img src="{(DV / 'demo-diary.jpg').as_uri()}"></div>
<div class="url">wedding.knittinghiyori.com/days-video/</div>
</body></html>"""

tmp = DV / "_og.html"
png = pathlib.Path(tempfile.gettempdir()) / "days_og.png"
tmp.write_text(HTML, encoding="utf-8")
try:
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
                    "--window-size=1200,630", "--virtual-time-budget=8000", f"--screenshot={png}", tmp.as_uri()],
                   check=True, capture_output=True, timeout=120)
finally:
    tmp.unlink()
subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "88", str(png), "--out", str(DV / "og.jpg")],
               check=True, capture_output=True)
print("assets/days-video/og.jpg")
