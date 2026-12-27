"""Joins the app's parts into one page: build/assets/index.html"""
import base64, json
from pathlib import Path
A = Path(__file__).resolve().parent
js = lambda p: json.dumps(json.loads(p.read_text()), ensure_ascii=False).replace("</", "<\\/")
page = (A / "ui/index.html").read_text()
font = base64.b64encode((A / "ui/anek.woff2").read_bytes()).decode()
for mark, text in {
    "/*FONT*/": f"@font-face{{font-family:Anek;src:url(data:font/woff2;base64,{font}) format('woff2');font-weight:100 800;font-stretch:75% 125%}}",
    "/*CSS*/": (A / "ui/style.css").read_text(),
    "/*DATA*/": f"window.LIBRARY={js(A / 'content/library.json')};window.STARTER={js(A / 'content/starter.json')};",
    "/*APP*/": (A / "ui/app.js").read_text()}.items():
    page = page.replace(mark, text, 1)
out = A.parent / "build/assets/index.html"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(page)
