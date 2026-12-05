"""Exercise the actual studio and downloads with Chromium, local fixtures and a WebExtension API adapter."""
import argparse
import io
import json
import mimetypes
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZIP_STORED
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
ADDON="https://chatgpt.com/test-addon/"
CHAT="https://chatgpt.com/c/test"
SCRIPTS=''.join(f'<script src="{ADDON}{name}"></script>' for name in ["words.js","reader.js","chat.js"])+f'<script type="module" src="{ADDON}background.js"></script>'
EXAMPLE="""<!doctype html><html><head><meta charset="utf-8"><title>Field notes on tidal pools - ChatGPT</title></head><body>
<main style="max-width:760px;margin:50px auto;font:16px/1.6 system-ui"><h1>Field notes on tidal pools</h1>
<section data-message-role="user" id="start"><p>What should I look for on a walk along a rocky shore?</p></section>
<section data-message-role="assistant" id="guide"><h2>Reading the tide line</h2><p>Pause at one pool before moving to the next. A few minutes of stillness reveal movements that a quick glance misses.</p>
<h3>Three places to look</h3><table><thead><tr><th>Place</th><th>What to notice</th></tr></thead><tbody><tr><td>Sheltered crevice</td><td>Clusters of small shells</td></tr><tr><td>Shallow pool</td><td>Ripples around a moving shrimp</td></tr><tr><td>Low ledge</td><td>Bands of seaweed along the rock</td></tr></tbody></table>
<blockquote>Stay on firm ground and leave each pool as you found it.</blockquote></section>
<section data-message-role="user" id="record"><p>How should I record observations?</p></section>
<section data-message-role="assistant" id="sketch"><h2>A field sketch</h2><p>Record the time and sketch the outline of the pool first. Add the position of each observation.</p>
<svg role="img" aria-label="Pool profile" width="220" height="60" viewBox="0 0 220 60"><path d="M5 10 Q90 90 215 10" fill="none" stroke="#397b72"/></svg>
<p>A simple scale is <math><msup><mi>x</mi><mn>2</mn></msup></math>.</p></section></main>"""+SCRIPTS+"</body></html>"

def run(executable,screens):
    def shot(page,name):
        if screens:
            screens.mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(screens/(name+".png")),animations="disabled")
    with sync_playwright() as pw,TemporaryDirectory() as temp:
        browser=pw.chromium.launch(executable_path=executable,headless=True)
        ctx=browser.new_context(accept_downloads=True,viewport={"width":1380,"height":940})
        ctx.add_init_script(path=str(ROOT/"tests/browser-adapter.js"))
        manifest=json.loads((ROOT/"manifest.json").read_text(encoding="utf-8"))
        def route(r):
            if r.request.url==CHAT: return r.fulfill(body=EXAMPLE,content_type="text/html; charset=utf-8")
            if r.request.url.startswith(ADDON):
                file=ROOT/urlsplit(r.request.url).path.removeprefix("/test-addon/")
                if file.is_file():
                    csp=manifest["content_security_policy"]["extension_pages"]
                    return r.fulfill(body=file.read_bytes(),content_type=mimetypes.guess_type(file.name)[0],headers={"Content-Security-Policy":csp} if file.name=="studio.html" else {})
            return r.abort()
        ctx.route("https://**/*",route)
        errors=[];ctx.on("page",lambda page:page.on("pageerror",lambda exc:errors.append(str(exc))))
        welcome=ctx.new_page();welcome.goto(ADDON+"studio.html?welcome")
        expect(welcome.get_by_role("button",name="Sample conversation")).to_be_visible()
        shot(welcome,"01-welcome");welcome.close()
        src=ctx.new_page();src.goto(CHAT)
        src.get_by_role("button",name="Select",exact=True).click()
        expect(src.get_by_role("checkbox")).to_have_count(4)
        shot(src,"02-open-studio")
        with ctx.expect_page() as opened:src.get_by_role("button",name="Export",exact=False).click()
        st=opened.value
        expect(st.locator(".message-check")).to_have_count(4)
        def export(fmt):
            st.locator(f'[data-format="{fmt}"]').click()
            with st.expect_download(timeout=35000) as event:st.locator("#action").click()
            dl=event.value
            assert dl.failure() is None and dl.suggested_filename.endswith("."+fmt)
            return dl.path().read_bytes()
        for name in ["Light","Dark","Parchment","Blueprint","Sakura","Tidal","Midnight","Graphite"]:
            st.locator("#swatches").get_by_role("button",name=name,exact=True).click()
            expect(st.locator("#preview .paper")).to_have_class(__import__('re').compile(name.lower()))
        st.locator("#swatches").get_by_role("button",name="Tidal",exact=True).click()
        st.locator('[data-view="preview"]').click()
        shot(st,"03-export-studio")
        st.locator('[data-view="messages"]').click()
        st.locator("#find").fill("sheltered crevice")
        expect(st.locator(".message-check")).to_have_count(1)
        st.locator("#only-matches").click()
        expect(st.locator("#count")).to_contain_text("1 / 4");shot(st,"04-select-matches")
        selected=json.loads(export("json"))
        assert len(selected["messages"])==1 and "Sheltered crevice" in selected["messages"][0]["text"]
        st.locator("#find").press("Escape");st.locator('[data-preset="all"]').click()
        st.locator('[data-format="pdf"]').click()
        st.locator("#layout-panel summary").click()
        st.locator('[data-setting="orientation"]').select_option("landscape")
        st.locator("#profile-name").fill("Field notebook");st.locator("#save-profile").click()
        expect(st.locator("#apply-profile")).to_be_enabled()
        st.locator("#swatches").get_by_role("button",name="Midnight",exact=True).click()
        st.locator('[data-setting="orientation"]').select_option("portrait");st.locator("#apply-profile").click()
        expect(st.locator("#theme-name")).to_have_text("Tidal")
        expect(st.locator('[data-setting="orientation"]')).to_have_value("landscape")
        st.locator("#layout-panel summary").click()
        st.locator("#swatches").get_by_role("button",name="Midnight",exact=True).click()
        st.locator('[data-view="preview"]').click();shot(st,"05-midnight")
        html=export("html");offline=ctx.new_page()
        htmlpath=Path(temp)/"reader.html";htmlpath.write_bytes(html)
        offline.goto(htmlpath.as_uri())
        expect(offline.locator(".paper.midnight")).to_be_visible()
        assert offline.locator(".turn").count()==4 and not offline.locator("script").count()
        assert offline.locator("img").first.get_attribute("src").startswith("data:image/")
        shot(offline,"06-offline-reader")
        with ZipFile(io.BytesIO(export("epub"))) as z:
            assert z.namelist()[0]=="mimetype" and z.getinfo("mimetype").compress_type==ZIP_STORED
            assert z.read("mimetype")==b"application/epub+zip" and z.testzip() is None
            for f in ["META-INF/container.xml","EPUB/nav.xhtml","EPUB/book.xhtml","EPUB/package.opf"]:ET.fromstring(z.read(f))
            ns={"p":"http://www.idpf.org/2007/opf","x":"http://www.w3.org/1999/xhtml"}
            items=ET.fromstring(z.read("EPUB/package.opf")).findall(".//p:item",ns)
            assert all("EPUB/"+item.get("href") in z.namelist() for item in items)
            assert any(i.get("properties")=="mathml" for i in items) and any(i.get("media-type")=="image/svg+xml" for i in items)
            nav=ET.fromstring(z.read("EPUB/nav.xhtml")).findall(".//x:a",ns);assert len(nav)==4
            book=ET.fromstring(z.read("EPUB/book.xhtml"));ids={n.attrib["id"] for n in book.iter() if "id" in n.attrib}
            assert all(link.get("href").split("#")[1] in ids for link in nav)
        assert export("pdf").startswith(b"%PDF")
        assert export("png").startswith(b"\x89PNG")
        assert all(export(fmt) for fmt in ["md","txt","csv"])
        assert not errors,errors
        browser.close()
    print("PASS: eight exports, eight themes, a filtered selection, saved layout, standalone HTML and EPUB package/navigation.")

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium",default=os.environ.get("TF_CHROMIUM"),help="Optional path to a local Chromium executable")
    parser.add_argument("--screenshots",type=Path,help="Write screenshots of the synthetic tutorial")
    opts=parser.parse_args()
    run(opts.chromium,opts.screenshots)
