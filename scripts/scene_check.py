"""Run against the built scene with real Chromium; store screenshots for review."""
import http.server
import os
from pathlib import Path
import threading
from functools import partial
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "artifacts" / "scene"
OUT.mkdir(parents=True, exist_ok=True)
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT / "dist")))
threading.Thread(target=server.serve_forever, daemon=True).start()
SIZES = [(1920,1080),(1366,768),(1280,720),(1024,768),(844,390)]
try:
    with sync_playwright() as p:
        options = {"headless": True}
        if os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE"):
            options["executable_path"] = os.environ["PLAYWRIGHT_CHROMIUM_EXECUTABLE"]
        browser = p.chromium.launch(**options)
        page = browser.new_page(viewport={"width": 1366, "height": 768}, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda response: errors.append(str(response.status)+" "+response.url) if response.status >= 400 else None)
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        page.locator("#price").fill("2.50")
        for width,height in SIZES:
            page.set_viewport_size({"width":width,"height":height})
            page.locator(".shop").wait_for(state="visible")
            page.evaluate("document.fonts.ready")
            page.screenshot(path=str(OUT / f"{width}x{height}.png"), animations="disabled")
            assert page.locator("#price").input_value() == "2.50"
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth && document.documentElement.scrollHeight === innerHeight")
            assert page.locator(".rotate").is_hidden()
            for selector in [".speech",".customer",".inspect",".item-ticket",".calculator",".register",".sprig",".ledger",".plant",".radio",".policy",".rent",".clock",".sign",".shelves","#price",".confirm"]:
                el = page.locator(selector)
                box = el.bounding_box()
                assert box and box["width"] > 10 and box["height"] > 10, (width,height,selector,box)
                assert box["x"] >= -1 and box["y"] >= -1 and box["x"]+box["width"] <= width+1 and box["y"]+box["height"] <= height+1, (width,height,selector,box)
            tray = page.locator(".tray").bounding_box()
            art = page.locator(".tray .art").bounding_box()
            assert art["y"] >= tray["y"]-1 and art["y"]+art["height"] <= tray["y"]+tray["height"]+1, (width,height,art,tray)
            counter = page.locator(".counter").bounding_box()
            till = page.locator(".register").bounding_box()
            assert till["y"] >= counter["y"]-1, (width,height,till,counter)
            assert page.locator("#price").bounding_box()["height"] >= 44
            assert page.locator(".confirm").bounding_box()["height"] >= 44
            # Core counter modules may touch, but must never cover each other.
            core = [page.locator(s).bounding_box() for s in [".inspection",".calculator",".register"]]
            for a,b in zip(core,core[1:]):
                assert a["x"]+a["width"] <= b["x"]+1, (width,height,a,b)
            for selector in [".speech p",".ticket-price",".condition",".stock-tag",".drawer"]:
                assert page.locator(selector).evaluate_all("(nodes)=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1)"), (width,height,selector)
            wall = page.locator(".backwall").bounding_box()
            for selector in [".brand",".wall-fixtures",".policy",".rent"]:
                box = page.locator(selector).bounding_box()
                assert box["y"]+box["height"] <= wall["y"]+wall["height"]+1, (width,height,selector,box,wall)
            print(f"PASS {width}x{height}")
        page.locator("[data-preview=sprig]").focus()
        page.keyboard.press("Enter")
        assert page.locator("[data-preview=sprig]").get_attribute("data-active") == "true"
        page.locator("[data-preview=ledger]").click()
        assert page.locator("[data-active=true]").count() == 1
        page.keyboard.press("Escape")
        assert page.locator("[data-active=true]").count() == 0
        assert page.locator("#price").input_value() == "2.50"
        page.set_viewport_size({"width":390,"height":844})
        assert page.locator(".rotate").is_visible()
        assert page.locator(".shop").is_hidden()
        page.screenshot(path=str(OUT / "portrait-rotate.png"))
        assert not errors, errors
        touch = browser.new_page(viewport={"width":844,"height":390}, has_touch=True, is_mobile=True, reduced_motion="reduce")
        touch.goto(f"http://127.0.0.1:{server.server_port}/")
        touch.locator("[data-preview=sprig]").tap()
        assert touch.locator("[data-preview=sprig]").get_attribute("data-active") == "true"
        touch.locator("[data-preview=ledger]").tap()
        assert touch.locator("[data-active=true]").count() == 1
        assert touch.locator("[data-preview=ledger]").get_attribute("data-active") == "true"
        touch.locator("#price").tap()
        assert touch.locator("[data-active=true]").count() == 0
        touch.locator("#price").fill("2.50")
        assert touch.locator("#price").input_value() == "2.50"
        print("PASS touch preview and price input")
        browser.close()
finally:
    server.shutdown()
print("PASS scene checks; screenshots are evidence for human review, not a visual approval.")
