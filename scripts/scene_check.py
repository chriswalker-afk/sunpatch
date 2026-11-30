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
# Default still runs every size. CI shards the same complete suite by viewport.
if os.getenv("SCENE_VIEWPORT"):
    requested = tuple(map(int, os.environ["SCENE_VIEWPORT"].split("x")))
    assert requested in SIZES
    SIZES = [requested]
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
        assert not errors, errors
        page.wait_for_function("!document.querySelector('.confirm').disabled")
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
        # Expanded states: all object types at all five viewports. The wall reflows,
        # preserving core controls and requiring neither document nor panel scroll.
        def open_prop(target, key):
            target.locator('[data-preview="'+key+'"]').click()
            assert target.locator('#object-workbench').is_visible(), (key, errors)
            assert target.locator('[data-preview="'+key+'"]').get_attribute("aria-expanded") == "true"
            assert target.locator('[aria-expanded=true]').count() == 1
        def assert_expanded_layout(target, width, height, key):
            panel = target.locator('#object-workbench')
            pbox = panel.bounding_box()
            wall = target.locator('.backwall').bounding_box()
            assert pbox and pbox["x"] >= -1 and pbox["y"] >= -1 and pbox["x"]+pbox["width"] <= width+1 and pbox["y"]+pbox["height"] <= wall["y"]+wall["height"]+1, (width,height,key,pbox,wall)
            assert target.evaluate("document.documentElement.scrollWidth===innerWidth && document.documentElement.scrollHeight===innerHeight")
            assert panel.evaluate("(n)=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1"), (width,height,key,"panel overflow")
            for selector in ['.object-body','.object-head','.rule-list','.ledger-spread','.inspection-label','.hanging-tag','.sprig-balloon','.radio-settings']:
                assert panel.locator(selector).evaluate_all("(ns)=>ns.every(n=>n.scrollHeight<=n.clientHeight+1 && n.scrollWidth<=n.clientWidth+1)"), (width,height,key,selector)
            for selector in ['.window','.speech','.customer','.inspection','.calculator','.register','#price','.confirm','.shelves']:
                box = target.locator(selector).bounding_box()
                assert box and box["x"] >= -1 and box["y"] >= -1 and box["x"]+box["width"] <= width+1 and box["y"]+box["height"] <= height+1, (width,height,key,selector,box)
                overlap = min(pbox["x"]+pbox["width"],box["x"]+box["width"])-max(pbox["x"],box["x"]) > 1 and min(pbox["y"]+pbox["height"],box["y"]+box["height"])-max(pbox["y"],box["y"]) > 1
                assert not overlap, (width,height,key,selector,pbox,box)
            assert target.locator('.speech p').evaluate("(n)=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1")
            assert target.locator('.speech').evaluate("(n)=>n.getBoundingClientRect().bottom <= n.closest('.window').getBoundingClientRect().bottom+1"), (width,height,key,"speech clipped")
            assert target.locator('.object-close').bounding_box()["height"] >= 44
            assert target.locator('#price').input_value() == '2.50'
        keys = ['policy','item','ledger','sprig','stock-apple','stock-spade','trust','clock','rent','sign','radio']
        for width,height in SIZES:
            page.set_viewport_size({"width":width,"height":height})
            for key in keys:
                open_prop(page,key)
                if key in ['policy','apple','ledger','sprig','stock-spade','trust','radio']:
                    page.screenshot(path=str(OUT / f"{width}x{height}-{key}.png"), animations="disabled")
                assert_expanded_layout(page,width,height,key)
                if key == 'policy':
                    page.locator('[data-guide-page=supplies]').click()
                    assert page.get_by_text('Damaged equipment', exact=True).is_visible()
                    assert_expanded_layout(page,width,height,key)
                    page.screenshot(path=str(OUT / f"{width}x{height}-supplies.png"), animations="disabled")
                    page.locator('[data-guide-page=produce]').click()
                    assert page.get_by_text('Insect damage',exact=True).count() >= 1
                page.locator('.object-close').click()
                assert page.locator('#object-workbench').is_hidden()
                assert page.locator('[data-preview="'+key+'"]').evaluate("(n)=>document.activeElement===n")
            print(f"PASS expanded objects {width}x{height}")
        # One region, switching without a separate close, keyboard and focus restoration.
        page.locator('[data-preview=sprig]').focus()
        page.keyboard.press("Enter")
        assert page.locator('#object-title').evaluate("(n)=>document.activeElement===n")
        open_prop(page,'ledger')
        open_prop(page,'policy')
        assert page.locator('[data-preview=ledger]').get_attribute('aria-expanded')=='false'
        page.keyboard.press("Escape")
        assert page.locator('#object-workbench').is_hidden()
        assert page.locator('[data-preview=policy]').evaluate("(n)=>document.activeElement===n")
        page.keyboard.press("Space")
        assert page.locator('#object-workbench').is_visible()
        page.locator('#price').focus()
        page.keyboard.press("End")
        page.keyboard.press("Backspace")
        page.keyboard.type("0")
        assert page.locator('#price').input_value() == '2.50'
        assert page.locator('#object-workbench').is_visible()
        page.keyboard.press("Escape")
        assert page.locator('#object-workbench').is_hidden()
        assert page.locator('#price').evaluate("(n)=>document.activeElement===n")
        open_prop(page,'policy')
        # The speech bubble contains protected dialogue buttons at some widths.
        # Click its non-interactive text to exercise outside dismissal.
        page.locator('.speech p').click()
        assert page.locator('#object-workbench').is_hidden()
        open_prop(page,'radio')
        page.locator('.motion-switch').click()
        assert page.locator('.shop').get_attribute('data-motion')=='reduced'
        assert page.locator('.motion-switch').get_attribute('aria-pressed')=='true'
        page.locator('.object-close').click()
        open_prop(page,'radio')
        assert page.locator('.motion-switch').get_attribute('aria-pressed')=='true'
        page.locator('.motion-switch').click()
        assert page.locator('.shop').get_attribute('data-motion')=='system'
        open_prop(page,'policy')
        page.locator('[data-guide-page=supplies]').click()
        page.set_viewport_size({"width":390,"height":844})
        assert page.locator(".rotate").is_visible()
        assert page.locator(".shop").is_hidden()
        page.screenshot(path=str(OUT / "portrait-rotate.png"))
        page.set_viewport_size({"width":1024,"height":768})
        assert page.locator('#object-workbench').is_visible()
        assert page.locator('[data-guide-page=supplies]').get_attribute('aria-pressed')=='true'
        assert page.locator('#price').input_value()=='2.50'
        page.locator('.object-close').click()
        # Customer dialogue, expressions and contextual props at every size.
        # Each visit contains three readable, manually advanced beats.
        expected=[("milo","Apple","$5.00","Insect damage","Pay customer"),
                  ("jun","Seed pack","$6.00","Heritage seeds","Charge customer"),
                  ("nia","Spade","$20.00","Refurbished equipment","Pay customer"),
                  ("rafi","Carrot","$2.00","Certified organic","Pay customer")]
        def check_dialogue(target,width,height):
            assert target.locator('.speech').evaluate("(n)=>n.getBoundingClientRect().bottom<=n.closest('.window').getBoundingClientRect().bottom+1"), (width,height,"dialogue clipped")
            # The speech tail deliberately protrudes from the balloon. Measure actual
            # text and controls, rather than the balloon's decorative pseudo-element.
            for selector in ['.speech p','.talk-footer','.talk-speaker','.talk-controls']:
                assert target.locator(selector).evaluate("(n)=>n.scrollHeight<=n.clientHeight+1 && n.scrollWidth<=n.clientWidth+1"), (width,height,selector,"dialogue content overflow")
            assert target.locator('.speech').evaluate("""n=>{const r=n.getBoundingClientRect();return [...n.querySelectorAll('p,.talk-footer,.talk-key,.talk-speaker')].every(el=>{const b=el.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1&&b.top>=r.top-1&&b.bottom<=r.bottom+1;});}"""), (width,height,"dialogue controls outside bubble")
            for selector in ['.talk-prev','.talk-next']:
                b=target.locator(selector).bounding_box()
                assert b["width"]>=44 and b["height"]>=44, (width,height,selector,b)
            assert target.evaluate("document.documentElement.scrollWidth===innerWidth && document.documentElement.scrollHeight===innerHeight")
        for width,height in SIZES:
            page.set_viewport_size({"width":width,"height":height})
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            for index,(name,item,base,condition,action) in enumerate(expected):
                assert page.locator('.window').get_attribute('data-customer')==name
                assert page.locator('.window').get_attribute('data-phase')=='ready'
                assert page.locator('#item-name').inner_text()==item
                assert page.locator('#item-base').inner_text()==base
                assert page.locator('.item-ticket .condition').inner_text()==condition
                assert page.locator('#price-label').inner_text()==action
                page.locator('#price').fill('2.50')
                check_dialogue(page,width,height)
                page.screenshot(path=str(OUT/f"{width}x{height}-customer-{name}.png"),animations="disabled")
                open_prop(page,'item')
                assert page.locator('.inspection-label').get_by_text(condition,exact=True).is_visible()
                assert_expanded_layout(page,width,height,'item')
                check_dialogue(page,width,height)
                page.locator('.talk-next').click()
                assert page.locator('.window').get_attribute('data-beat')=='1'
                assert page.locator('.window').get_attribute('data-expression')!=name
                assert page.locator('#object-workbench').is_visible()
                check_dialogue(page,width,height)
                page.screenshot(path=str(OUT/f"{width}x{height}-customer-{name}-expression.png"),animations="disabled")
                page.locator('.talk-prev').click()
                assert page.locator('.window').get_attribute('data-beat')=='0'
                assert page.locator('#price').input_value()=='2.50'
                page.locator('.talk-next').click()
                page.locator('.talk-next').click()
                assert page.locator('.talk-next').get_attribute('data-last')=='true'
                assert page.locator('.window').get_attribute('data-beat')=='2'
                check_dialogue(page,width,height)
                assert page.locator('.talk-next').get_attribute('aria-disabled')=='true'
                page.locator('.talk-next').click(force=True)
                assert page.locator('.window').get_attribute('data-customer')==name
                page.locator('.object-close').click()
                page.locator('#price').fill(['2.50','7.50','18.00','2.40'][index])
                page.locator('.confirm').click()
                assert page.locator('.shop').get_attribute('data-shift')=='settled'
                assert page.locator('.confirm').is_disabled()
                assert page.locator('.drawer strong').inner_text()==['$97.50','$105.00','$87.00','$84.60'][index]
                check_dialogue(page,width,height)
                page.screenshot(path=str(OUT/f"{width}x{height}-paid-{name}.png"),animations="disabled")
                page.locator('.talk-next').click()
                if index<3:
                    page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && document.querySelector('.talk-next').getAttribute('aria-disabled')==='false'")
                    assert page.locator('#price').input_value()==''
                else:
                    page.wait_for_function("document.querySelector('.shop').dataset.shift==='complete'")
            assert page.locator('.drawer strong').inner_text()=='$84.60'
            open_prop(page,'ledger')
            assert page.locator('.journal').get_by_text('Carrot',exact=True).is_visible()
            page.locator('[data-receipt="-1"]').click()
            assert page.locator('.journal').get_by_text('Spade',exact=True).is_visible()
            page.screenshot(path=str(OUT/f"{width}x{height}-ledger-paid.png"),animations="disabled")
            page.locator('.object-close').click()
            page.locator('.talk-next').click()
            page.wait_for_function("document.querySelector('.window').dataset.phase==='ready'")
            assert page.locator('.drawer strong').inner_text()=='$100.00'
            assert page.locator('.window').get_attribute('data-customer')=='milo'
            print(f"PASS customer cast, real trades, ledger and replay {width}x{height}")
        # Dedicated mistake, correction, calculator and ledger layouts at each size.
        for width,height in SIZES:
            page.set_viewport_size({"width":width,"height":height})
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            calc=page.locator('.calculator')
            for key in ['5','*','0','.','5','=']:
                calc.locator('[data-calc="'+key+'"]').click()
            assert calc.locator('.calc-value').inner_text()=='2.5'
            assert page.locator('#price').input_value()==''
            calc.locator('.calc-screen').focus()
            page.keyboard.press('Delete')
            page.keyboard.type('1/3')
            page.keyboard.press('Enter')
            assert calc.locator('.calc-approx').is_visible()
            assert calc.locator('.calc-value').inner_text()=='0.3333333333'
            page.keyboard.type('*3')
            page.keyboard.press('Enter')
            assert calc.locator('.calc-value').inner_text()=='1'
            for key in calc.locator('[data-calc]').all():
                b=key.bounding_box()
                assert b["width"]>=24 and b["height"]>=24, (width,height,b)
            page.locator('#price').fill('2.500')
            page.locator('.confirm').click()
            assert page.locator('#receipt-status').inner_text()=='Use two decimal places.'
            assert page.locator('.drawer strong').inner_text()=='$100.00'
            assert page.locator('[data-preview=trust]').get_attribute('aria-label')=='Community plant, trust 80 percent'
            page.locator('#price').fill('2.00')
            page.locator('#price').press('Enter')
            assert page.locator('.window').get_attribute('data-outcome')=='incorrect'
            assert page.locator('.window').get_attribute('data-expression')=='milo-concerned'
            assert page.locator('#object-workbench').get_attribute('data-kind')=='working'
            assert '$2.50' in page.locator('.working-note').inner_text()
            assert page.locator('#price').evaluate("(n)=>document.activeElement===n")
            assert page.locator('.drawer strong').inner_text()=='$100.00'
            assert page.locator('[data-preview=trust]').get_attribute('aria-label')=='Community plant, trust 70 percent'
            page.locator('.confirm').click()
            assert page.locator('[data-preview=trust]').get_attribute('aria-label')=='Community plant, trust 70 percent'
            assert page.locator('#price').input_value()=='2.00'
            assert page.locator('#object-workbench').evaluate("(n)=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1"), (width,height,"working overflow")
            assert page.locator('.working-note').evaluate("(n)=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1")
            check_dialogue(page,width,height)
            till=page.locator('.register').bounding_box()
            counter=page.locator('.counter').bounding_box()
            assert till["y"]>=counter["y"]-1, (width,height,till,counter)
            page.screenshot(path=str(OUT/f"{width}x{height}-mistake.png"),animations="disabled")
            page.locator('#price').fill('2.50')
            page.locator('#price').press('Enter')
            assert page.locator('#receipt-status').inner_text()=='PAID'
            assert page.locator('.drawer strong').inner_text()=='$97.50'
            assert page.locator('[data-preview=trust]').get_attribute('aria-label')=='Community plant, trust 72 percent'
            assert page.locator('[data-preview=stock-apple] .stock-tag b').inner_text()=='×8'
            page.locator('#price').press('Enter')
            assert page.locator('.drawer strong').inner_text()=='$97.50'
            page.screenshot(path=str(OUT/f"{width}x{height}-corrected.png"),animations="disabled")
            print(f"PASS calculator, invalid input, mistake and correction {width}x{height}")
        # Sprig's optional, action-driven tutorial at all supported sizes.
        for width,height in SIZES:
            page.set_viewport_size({"width":width,"height":height})
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            def guide_shot(name):
                panel=page.locator('#object-workbench')
                if panel.is_visible():
                    assert panel.evaluate("(n)=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1"), (width,height,name,"coach overflow")
                    assert panel.locator('.coach-note,.working-note').evaluate_all("(ns)=>ns.every(n=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1)"), (width,height,name)
                    for btn in panel.locator('.coach-actions button').all():
                        box=btn.bounding_box()
                        assert box["height"]>=44 and box["width"]>=44, (width,height,name,box)
                check_dialogue(page,width,height)
                assert page.locator('#price').bounding_box()["height"]>=44
                page.screenshot(path=str(OUT/f"{width}x{height}-coach-{name}.png"),animations="disabled")
            assert page.locator('.sprig').get_attribute('data-coach-target')=='true'
            open_prop(page,'sprig')
            guide_shot('offer')
            page.locator('[data-coach-action=start]').click()
            page.locator('[data-coach-action=pause]').click()
            assert page.locator('[data-coach-target=true]').count()==0
            open_prop(page,'sprig')
            page.locator('[data-coach-action=start]').click()
            assert page.locator('.shop').get_attribute('data-tutorial')=='inspect'
            guide_shot('inspect-prompt')
            page.locator('[data-coach-action=inspect]').click()
            assert page.locator('.shop').get_attribute('data-tutorial')=='guide'
            assert page.locator('[data-preview=policy]').get_attribute('data-coach-target')=='true'
            guide_shot('item')
            open_prop(page,'policy')
            assert page.locator('.shop').get_attribute('data-tutorial')=='multiplier'
            guide_shot('guide')
            open_prop(page,'sprig')
            guide_shot('multiplier')
            page.locator('[data-coach-action=calculate]').click()
            assert page.locator('.shop').get_attribute('data-tutorial')=='calculator'
            guide_shot('calculator')
            page.keyboard.type('5*0.4')
            page.keyboard.press('Enter')
            assert page.locator('.shop').get_attribute('data-tutorial')=='calculator'
            assert 'Not quite' in page.locator('.coach-message').inner_text()
            guide_shot('calculator-retry')
            page.keyboard.press('Delete')
            page.keyboard.type('5*0.5')
            page.keyboard.press('Enter')
            assert page.locator('.shop').get_attribute('data-tutorial')=='till'
            assert page.locator('#price').input_value()==''
            guide_shot('till')
            page.locator('[data-coach-action=focus-till]').click()
            page.locator('#price').fill('2.00')
            page.locator('#price').press('Enter')
            assert page.locator('.shop').get_attribute('data-tutorial')=='correct'
            assert page.locator('#object-workbench').get_attribute('data-kind')=='working'
            assert page.locator('.drawer strong').inner_text()=='$100.00'
            guide_shot('correction')
            page.locator('#price').fill('2.50')
            page.locator('#price').press('Enter')
            assert page.locator('.drawer strong').inner_text()=='$97.50'
            assert page.locator('.talk-next').get_attribute('data-coach-target')=='true'
            guide_shot('success')
            page.locator('.talk-next').click()
            page.wait_for_function("document.querySelector('.window').dataset.customer==='jun' && document.querySelector('.window').dataset.phase==='ready'")
            assert page.locator('.shop').get_attribute('data-tutorial')=='inspect'
            open_prop(page,'item')
            open_prop(page,'policy')
            assert page.locator('.shop').get_attribute('data-tutorial')=='guide'
            page.locator('[data-guide-page=supplies]').click()
            assert page.locator('.shop').get_attribute('data-tutorial')=='multiplier'
            open_prop(page,'sprig')
            assert page.locator('.coach-formula').count()==0
            guide_shot('faded')
            page.locator('[data-coach-action=pause]').click()
            assert page.locator('#object-workbench').is_hidden()
            assert page.locator('[data-coach-target=true]').count()==0
            page.locator('#price').fill('7.50')
            page.locator('.confirm').click()
            page.locator('.talk-next').click()
            page.wait_for_function("document.querySelector('.window').dataset.customer==='nia' && document.querySelector('.window').dataset.phase==='ready'")
            assert page.locator('[data-coach-target=true]').count()==0
            assert page.locator('.drawer strong').inner_text()=='$105.00'
            print(f"PASS Sprig walkthrough, calculator retry, fading and pause {width}x{height}")
        # All training shifts accessible independently, real correct submissions,
        # no economy gating, and visible selection/guide/score at five sizes.
        training_answers=[['2.40','7.50','4.80','8.80','10.00','3.30'],
                          ['2.50','18.00','4.20','1.75','27.00','2.80'],
                          ['2.82','9.90','9.40','13.50','16.20','4.05'],
                          ['5.50','19.80','4.44','11.88','29.70','7.03'],
                          ['6.60','11.50','5.28','23.00','9.90','34.50'],
                          ['3.60','12.75','7.20','20.40','5.40','25.50'],
                          ['5.40','9.20','8.10','18.40','4.32','13.80']]
        for width,height in SIZES:
            page.set_viewport_size({"width":width,"height":height})
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            for skill in [7,4,1,6,3,5,2]:
                open_prop(page,'rent')
                assert page.locator('.shift-card').count()==8
                assert page.locator('.shift-picker').evaluate("(n)=>n.scrollHeight<=n.clientHeight+1 && n.scrollWidth<=n.clientWidth+1")
                assert page.locator('#object-workbench').evaluate("(n)=>n.scrollHeight<=n.clientHeight+1 && n.scrollWidth<=n.clientWidth+1")
                assert page.evaluate("document.documentElement.scrollWidth===innerWidth && document.documentElement.scrollHeight===innerHeight")
                for button in page.locator('.shift-card').all():
                    box=button.bounding_box()
                    assert box['height']>=44 and box['width']>=44,(width,height,box)
                if skill==4:
                    page.screenshot(path=str(OUT/f"{width}x{height}-training-selector.png"),animations="disabled")
                page.locator('[data-shift-id="'+str(skill)+'"]').click()
                page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
                assert page.locator('.shop').get_attribute('data-training-shift')==str(skill)
                assert page.locator('.drawer strong').inner_text()=='0/6'
                assert page.locator('#price').input_value()==''
                open_prop(page,'policy')
                rate=['+20%','−50%','+17.5%','−12%','+10%','−10%','+20%'][skill-1]
                assert page.locator('.rule-list').get_by_text(rate,exact=True).is_visible()
                if skill>=5:
                    assert page.locator('.successive-guide-note').is_visible()
                    page.screenshot(path=str(OUT/f"{width}x{height}-successive-{skill}-guide.png"),animations="disabled")
                    assert page.locator('#object-workbench').evaluate("(n)=>n.scrollHeight<=n.clientHeight+1 && n.scrollWidth<=n.clientWidth+1")
                page.locator('.object-close').click()
                def successive_panel(name):
                    panel=page.locator('#object-workbench')
                    assert panel.is_visible()
                    assert panel.evaluate("(n)=>n.scrollHeight<=n.clientHeight+1 && n.scrollWidth<=n.clientWidth+1"), (width,height,skill,name,"panel overflow")
                    assert panel.locator('.object-body,.inspection-label,.coach-note,.working-note,.rule-list').evaluate_all("(ns)=>ns.every(n=>n.scrollHeight<=n.clientHeight+1 && n.scrollWidth<=n.clientWidth+1)"),(width,height,skill,name)
                    for btn in panel.locator('.coach-actions button').all():
                        assert btn.bounding_box()['height']>=44
                    check_dialogue(page,width,height)
                    page.screenshot(path=str(OUT/f"{width}x{height}-successive-{skill}-{name}.png"),animations="disabled")
                for j,answer in enumerate(training_answers[skill-1]):
                    check_dialogue(page,width,height)
                    assert page.locator('.drawer strong').inner_text()==str(j)+'/6'
                    if skill>=5:
                        assert '→' in page.locator('.item-ticket .condition').inner_text()
                        assert page.locator('.item-ticket .condition').evaluate("(n)=>n.scrollHeight<=n.clientHeight+1 && n.scrollWidth<=n.clientWidth+1")
                        for _ in range(2):
                            page.locator('.talk-next').click()
                            check_dialogue(page,width,height)
                        if j in [0,1]:
                            open_prop(page,'sprig')
                            if j==0: page.locator('[data-coach-action=start]').click()
                            page.locator('[data-coach-action=inspect]').click()
                            successive_panel('item-'+str(j))
                            open_prop(page,'policy')
                            if j==1: page.locator('[data-guide-page=supplies]').click()
                            assert page.locator('.shop').get_attribute('data-tutorial')=='multiplier'
                            successive_panel('rules-'+str(j))
                            open_prop(page,'sprig')
                            assert page.locator('.coach-formula').count()==(1 if j==0 else 0)
                            if j==0: assert 'Never add' in page.locator('.coach-message').inner_text()
                            successive_panel('multipliers-'+str(j))
                            page.locator('[data-coach-action=calculate]').click()
                            assert page.locator('.coach-formula').count()==(1 if j==0 else 0)
                            successive_panel('calculate-'+str(j))
                            assert page.locator('#price').input_value()==''
                            page.locator('.object-close').click()
                        if j==2:
                            assert page.locator('[data-coach-target=true]').count()==0
                            open_prop(page,'sprig')
                            assert page.locator('.coach-formula').count()==0
                            successive_panel('independent')
                            page.locator('.object-close').click()
                        if j==0:
                            page.locator('#price').fill({5:'6.50',6:'3.50',7:'5.50'}[skill])
                            page.locator('.confirm').click()
                            assert page.locator('.shop').get_attribute('data-shift')=='trading'
                            assert 'Don’t add rates' in page.locator('.successive-correction').inner_text()
                            assert page.locator('.successive-working p').count()==2
                            successive_panel('correction')
                    if j==0:
                        page.screenshot(path=str(OUT/f"{width}x{height}-training-{skill}.png"),animations="disabled")
                        if skill==4:
                            for k in range(9):
                                page.locator('#price').fill(str(100+k))
                                page.locator('.confirm').click()
                            assert page.locator('.shop').get_attribute('data-shift')=='trading'
                            assert page.locator('[data-preview=trust]').get_attribute('aria-label')=='Community plant, trust 0 percent'
                            page.screenshot(path=str(OUT/f"{width}x{height}-training-correction.png"),animations="disabled")
                    page.locator('#price').fill(answer)
                    page.locator('.confirm').click()
                    assert page.locator('.shop').get_attribute('data-shift')=='settled'
                    assert page.locator('.drawer strong').inner_text()==str(j+1)+'/6'
                    page.locator('.talk-next').click()
                    if j<5:
                        page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
                    else:
                        page.wait_for_function("document.querySelector('.shop').dataset.shift==='complete'")
                assert page.locator('#object-workbench').get_attribute('data-kind')=='ledger'
                assert page.locator('.ledger-page').first.get_by_text('5/6' if skill>=4 else '6/6',exact=True).count()>=1
                assert page.locator('.drawer strong').inner_text()=='6/6'
                page.screenshot(path=str(OUT/f"{width}x{height}-training-{skill}-complete.png"),animations="disabled")
                page.locator('.object-close').click()
            page.locator('.talk-next').click()
            page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
            assert page.locator('.shop').get_attribute('data-training-shift')=='2'
            assert page.locator('.drawer strong').inner_text()=='0/6'
            open_prop(page,'rent')
            page.locator('[data-shift-id=practice]').click()
            page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
            assert page.locator('.drawer strong').inner_text()=='$100.00'
            print(f"PASS seven independent training shifts, completion and replay {width}x{height}")
        # PR09: complete all five advanced shifts and exercise paper documents.
        advanced_answers=[['36.00','35.00','26.40','47.50','21.60','60.00'],
                          ['32.00','34.00','22.00','51.00','12.80','25.50'],
                          ['30.00','35.00','22.00','38.00','18.00','50.00'],
                          ['40.00','54.00','27.50','60.00','16.00','30.00'],
                          ['19.80','12.00','35.00','21.60','33.00','42.00']]
        for width,height in SIZES:
            page.set_viewport_size({"width":width,"height":height})
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            def advanced_panel(name,capture=True):
                panel=page.locator('#object-workbench')
                assert panel.is_visible()
                if capture: page.screenshot(path=str(OUT/f"{width}x{height}-advanced-{skill}-{name}.png"),animations="disabled")
                assert panel.evaluate("(n)=>n.scrollHeight<=n.clientHeight+1 && n.scrollWidth<=n.clientWidth+1"),(width,height,skill,name,"panel")
                assert panel.locator('.object-body,.object-head,.document-sheet,.document-lines,.coach-note,.working-note,.shift-picker,.rule-list').evaluate_all("(ns)=>ns.every(n=>n.scrollHeight<=n.clientHeight+1 && n.scrollWidth<=n.clientWidth+1)"),(width,height,skill,name,"content")
                for btn in panel.locator('.coach-actions button,.shift-card,.shift-page-turn:not([hidden])').all():
                    box=btn.bounding_box()
                    assert box['height']>=44 and (box['width']>=44 or btn.get_attribute('data-coach-action') is not None)
                check_dialogue(page,width,height)
            for skill in [12,9,11,8,10]:
                open_prop(page,'rent')
                if page.locator('[data-shift-id="8"]').count()==0:
                    assert page.locator('.shift-card').count()==8
                    page.locator('.shift-page-turn').click()
                assert page.locator('.shift-card').count()==5
                advanced_panel('selector',skill==12)
                page.locator('.shift-page-turn').click()
                assert page.locator('.shift-card').count()==8
                advanced_panel('selector-first',skill==12)
                page.locator('.shift-page-turn').click()
                page.locator('[data-shift-id="'+str(skill)+'"]').click()
                page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
                assert page.locator('.drawer strong').inner_text()=='0/6'
                for j,answer in enumerate(advanced_answers[skill-8]):
                    check_dialogue(page,width,height)
                    assert page.locator('.drawer strong').inner_text()==str(j)+'/6'
                    doc=skill!=12 or j>=2
                    record=skill in [10,11] or skill==12 and j>=4
                    if skill==12: assert page.locator('[data-coach-target=true]').count()==0
                    if doc:
                        assert page.locator('.shop').get_attribute('data-document')==('receipt' if record else 'invoice')
                        assert page.locator('.ticket-price small').inner_text()!='Base'
                        aria=page.locator('[data-preview=item]').get_attribute('aria-label')
                        assert 'base ' not in aria.lower() and '$'+answer not in aria
                        assert page.locator('#price-label').inner_text()==('Record original price' if record else ('Pay total due' if page.locator('#receipt-item').inner_text().startswith('BUY') else 'Charge total due'))
                        assert page.locator('.item-ticket').evaluate("(n)=>n.scrollHeight<=n.clientHeight+1 && n.scrollWidth<=n.clientWidth+1")
                        open_prop(page,'stock-apple')
                        assert page.locator('.hanging-tag').get_by_text('Base retail',exact=True).count()==0
                        assert page.locator('.lot-cost').count()==0
                        page.locator('.object-close').click()
                        open_prop(page,'item')
                        assert page.locator('.document-target dd').inner_text()=='?'
                        assert page.locator('.document-target dt').inner_text()==('Original price' if record else 'Total due')
                        assert page.locator('.document-no-payment').count()==(1 if record else 0)
                        assert '$'+answer not in page.locator('.document-sheet').inner_text()
                        assert page.locator('.document-sheet').get_by_text('Rate',exact=True).is_visible()
                        advanced_panel('document-'+str(j),j<2 or skill==12)
                        page.locator('.object-close').click()
                    else:
                        assert page.locator('.shop').get_attribute('data-document') is None
                        assert page.locator('.ticket-price small').inner_text()=='Base'
                        if skill==12: page.screenshot(path=str(OUT/f"{width}x{height}-advanced-12-forward-{j}.png"),animations="disabled")
                    for _ in range(2):
                        page.locator('.talk-next').click()
                        check_dialogue(page,width,height)
                    if skill!=12 and j in [0,1]:
                        open_prop(page,'sprig')
                        if j==0: page.locator('[data-coach-action=start]').click()
                        if page.locator('.shop').get_attribute('data-tutorial')=='inspect':
                            page.locator('[data-coach-action=inspect]').click()
                        open_prop(page,'policy')
                        if j==1: page.locator('[data-guide-page=supplies]').click()
                        assert page.locator('.shop').get_attribute('data-tutorial')=='multiplier'
                        advanced_panel('guide-'+str(j))
                        open_prop(page,'sprig')
                        assert page.locator('.coach-formula').count()==(1 if j==0 else 0)
                        advanced_panel('multiplier-'+str(j))
                        page.locator('[data-coach-action=calculate]').click()
                        assert page.locator('.coach-formula').count()==(1 if j==0 else 0)
                        if j==0: assert '÷' in page.locator('.coach-formula').inner_text() and '?' in page.locator('.coach-formula').inner_text()
                        advanced_panel('calculate-'+str(j))
                        page.locator('.object-close').click()
                    if j==2 or skill==12:
                        assert page.locator('[data-coach-target=true]').count()==0
                        open_prop(page,'sprig')
                        assert page.locator('.coach-formula').count()==0
                        advanced_panel('independent-'+str(j),j in [0,2])
                        page.locator('.object-close').click()
                    assert page.locator('#price').input_value()==''
                    assert page.locator('.working-note').count()==0
                    if doc:
                        for selector in ['.item-ticket','.speech','.receipt']:
                            assert '$'+answer not in page.locator(selector).inner_text(),(skill,j,selector)
                    if j==0:
                        page.locator('.confirm').click()
                        assert page.locator('.shop').get_attribute('data-shift')=='trading'
                        assert page.locator('#object-workbench').is_hidden()
                        page.locator('#price').fill('0')
                        page.locator('.confirm').click()
                        assert page.locator('#object-workbench').get_attribute('data-kind')=='working'
                        advanced_panel('correction')
                    page.locator('#price').fill(answer)
                    page.locator('.confirm').click()
                    assert page.locator('.shop').get_attribute('data-shift')=='settled'
                    if record:
                        assert page.locator('#receipt-status').inner_text()=='RECORDED'
                        assert page.locator('.handoff-coin').count()==0
                    assert page.locator('.drawer strong').inner_text()==str(j+1)+'/6'
                    page.locator('.talk-next').click()
                    if j<5: page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
                    else: page.wait_for_function("document.querySelector('.shop').dataset.shift==='complete'")
                assert page.locator('#object-workbench').get_attribute('data-kind')=='ledger'
                assert page.locator('.ledger-page').first.get_by_text('5/6',exact=True).count()>=1
                assert page.locator('.drawer strong').inner_text()=='6/6'
                advanced_panel('complete')
                page.locator('.object-close').click()
            page.locator('.talk-next').click()
            page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
            assert page.locator('.shop').get_attribute('data-training-shift')=='10'
            assert page.locator('.drawer strong').inner_text()=='0/6'
            open_prop(page,'rent')
            page.locator('.shift-page-turn').click()
            page.locator('[data-shift-id=practice]').click()
            page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
            assert page.locator('.drawer strong').inner_text()=='$100.00'
            assert page.locator('.ticket-price small').inner_text()=='Base'
            print(f"PASS five advanced training shifts, no premature answers, record-only, completion and replay {width}x{height}")
        # Live inventory, individual lots, separation of compost and saleable stock.
        for width,height in SIZES:
            page.set_viewport_size({"width":width,"height":height})
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            page.wait_for_function("!document.querySelector('.confirm').disabled")
            def count_stock(key):
                return page.locator('[data-preview=stock-'+key+'] b').inner_text()
            def inventory_shot(name):
                panel=page.locator('#object-workbench')
                assert panel.evaluate("(n)=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1"), (width,height,name)
                assert panel.locator('.inventory-detail,.hanging-tag,.lot-basket').evaluate_all("(ns)=>ns.every(n=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1)"), (width,height,name)
                assert page.evaluate("document.documentElement.scrollWidth===innerWidth && document.documentElement.scrollHeight===innerHeight")
                page.screenshot(path=str(OUT/f"{width}x{height}-inventory-{name}.png"),animations="disabled")
            def inspect(key,lotid,name):
                open_prop(page,'stock-'+key)
                assert page.locator('.hanging-tag').get_attribute('data-lot-id')==lotid
                inventory_shot(name)
            def close_stock():
                page.locator('.object-close').click()
            def trade(amount):
                page.locator('#price').fill(amount)
                page.locator('.confirm').click()
                assert page.locator('.shop').get_attribute('data-shift')=='settled'
                assert page.locator('.confirm').is_disabled()
            def next_trade():
                page.locator('.talk-next').click()
                page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
            assert count_stock('apple')=='×8' and count_stock('compost-only')=='×0'
            inspect('seeds','seeds-standard','seeds-standard')
            page.locator('[data-lot-step]').click()
            assert page.locator('.hanging-tag').get_attribute('data-lot-id')=='seeds-heritage'
            inventory_shot('seeds-heritage')
            close_stock()
            page.locator('#price').fill('1')
            page.locator('.confirm').click()
            assert count_stock('apple')=='×8' and count_stock('compost-only')=='×0'
            close_stock()
            trade('2.50')
            assert count_stock('apple')=='×8' and count_stock('compost-only')=='×1' and count_stock('compost')=='×3'
            page.locator('#price').press('Enter')
            assert count_stock('compost-only')=='×1'
            inspect('compost-only','acquired-milo-apple','compost-only')
            assert page.locator('.lot-count').inner_text()=='Lot ×1 · Compost only'
            assert page.locator('.lot-cost').inner_text()=='Cost $2.50'
            close_stock()
            inspect('apple','apple-fresh','fresh-apples')
            assert page.locator('[data-lot-step]').count()==0
            close_stock()
            next_trade()
            trade('7.50')
            assert count_stock('seeds')=='×4'
            inspect('seeds','seeds-standard','seeds-after-sale')
            page.locator('[data-lot-step]').click()
            assert page.locator('.lot-count').inner_text()=='Lot ×0 · Sold out'
            inventory_shot('sold-out')
            close_stock()
            next_trade()
            trade('18.00')
            assert count_stock('spade')=='×3'
            inspect('spade','spade-new','spade-new')
            page.locator('[data-lot-step]').click()
            assert page.locator('.hanging-tag').get_attribute('data-lot-id')=='acquired-nia-spade'
            assert page.locator('.lot-cost').inner_text()=='Cost $18.00'
            inventory_shot('spade-repaired')
            close_stock()
            next_trade()
            trade('2.40')
            assert count_stock('carrot')=='×7'
            inspect('carrot','carrot-fresh','carrot-fresh')
            page.locator('[data-lot-step]').click()
            assert page.locator('.hanging-tag').get_attribute('data-lot-id')=='acquired-rafi-carrot'
            inventory_shot('carrot-organic')
            close_stock()
            page.locator('.talk-next').click()
            page.wait_for_function("document.querySelector('.shop').dataset.shift==='complete'")
            page.locator('.talk-next').click()
            page.wait_for_function("!document.querySelector('.confirm').disabled")
            assert count_stock('compost-only')=='×0' and count_stock('seeds')=='×5'
            print(f"PASS inventory separation, lot inspection, live quantities, duplicate protection and replay {width}x{height}")
        # Economy acceptance: the same two deterministic paths at every viewport.
        for width,height in SIZES:
            page.set_viewport_size({"width":width,"height":height})
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            page.wait_for_function("!document.querySelector('.confirm').disabled")
            def eco_shot(name):
                page.screenshot(path=str(OUT/f"{width}x{height}-economy-{name}.png"),animations="disabled")
                assert page.evaluate("document.documentElement.scrollWidth===innerWidth && document.documentElement.scrollHeight===innerHeight")
                for selector in ['.drawer','.item-ticket','.object-workbench:not([hidden])','.object-workbench:not([hidden]) .object-body','.object-workbench:not([hidden]) .account-line','.object-workbench:not([hidden]) .document-sheet']:
                    assert page.locator(selector).evaluate_all("(ns)=>ns.every(n=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1)"),(width,height,name,selector)
                panel=page.locator('#object-workbench')
                if panel.is_visible():
                    box=panel.bounding_box()
                    assert box['y']+box['height']<=page.locator('.backwall').bounding_box()['height']+1,(width,height,name)
                    for selector in ['.window','.calculator','.register','.inspection','.shelves']:
                        b=page.locator(selector).bounding_box()
                        assert not (min(box['x']+box['width'],b['x']+b['width'])-max(box['x'],b['x'])>1 and min(box['y']+box['height'],b['y']+b['height'])-max(box['y'],b['y'])>1),(width,height,name,selector)
            def eco_choose(id):
                open_prop(page,'rent')
                if page.locator('[data-shift-menu]').count():
                    page.locator('[data-shift-menu]').click()
                if page.locator('[data-economy-menu]').count()==0:
                    page.locator('.shift-page-turn').click()
                eco_shot('selector')
                page.locator('[data-economy-menu]').click()
                eco_shot('menu')
                page.locator('[data-shift-id="'+id+'"]').click()
                page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
            def eco_trade(amount):
                page.locator('#price').fill(amount)
                page.locator('#price').press('Enter')
                assert page.locator('.shop').get_attribute('data-shift')=='settled'
                assert page.locator('.confirm').is_disabled()
            def eco_next():
                page.locator('.talk-next').click()
                page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
            def eco_close():
                page.locator('.object-close').click()
            def account(key):
                return page.locator('[data-account='+key+'] b').inner_text()
            eco_choose('economy')
            assert page.locator('.drawer strong').inner_text()=='$100.00'
            open_prop(page,'rent')
            assert page.locator('[data-rent-status=open]').is_visible()
            eco_shot('rent-due')
            eco_close()
            eco_trade('2.50')
            assert page.locator('[data-preview=stock-compost-only] b').inner_text()=='×1'
            eco_next()
            eco_shot('tax-sale')
            eco_trade('66.00')
            assert page.locator('.drawer strong').inner_text()=='$157.50'
            assert page.locator('[data-preview=stock-spade] b').inner_text()=='×0'
            open_prop(page,'ledger')
            assert account('cash')=='$163.50' and account('tax')=='$6.00' and account('cogs')=='$36.00'
            eco_shot('tax-ledger')
            page.locator('.shift-page-turn').click()
            assert account('receipt-tax')=='$6.00'
            eco_shot('sale-receipt')
            eco_close()
            eco_next()
            open_prop(page,'item')
            assert page.locator('.document-target dd').inner_text()=='?'
            assert page.get_by_text('$66.00',exact=True).count()>=1
            assert page.locator('#price').input_value()==''
            eco_shot('return-receipt')
            eco_close()
            page.locator('#price').fill('30.00')
            page.locator('.confirm').click()
            assert page.locator('.drawer strong').inner_text()=='$157.50'
            assert page.locator('[data-preview=stock-spade] b').inner_text()=='×0'
            eco_close()
            eco_trade('33.00')
            assert page.locator('#receipt-status').inner_text()=='REFUNDED'
            assert page.locator('[data-preview=stock-spade] b').inner_text()=='×1'
            assert page.locator('.drawer strong').inner_text()=='$127.50'
            page.locator('#price').press('Enter')
            assert page.locator('.drawer strong').inner_text()=='$127.50'
            open_prop(page,'ledger')
            assert account('tax')=='$3.00' and account('cogs')=='$18.00'
            page.locator('.shift-page-turn').click()
            assert account('receipt-amount')=='−$33.00'
            eco_shot('refund-ledger')
            eco_close()
            eco_next()
            eco_trade('66.00')
            eco_next()
            eco_trade('18.00')
            eco_next()
            assert page.locator('.drawer strong').inner_text()=='$169.50'
            eco_trade('20.00')
            assert page.locator('#receipt-status').inner_text()=='RECORDED'
            assert page.locator('.drawer strong').inner_text()=='$169.50'
            page.locator('.talk-next').click()
            page.wait_for_function("document.querySelector('.shop').dataset.shift==='complete'")
            assert page.locator('#receipt-status').inner_text()=='RENT PAID'
            assert account('cash')=='$153.50' and account('available')=='$144.50'
            assert account('tax')=='$9.00' and account('inventory')=='$151.30'
            assert account('revenue')=='$90.00' and account('cogs')=='$50.00'
            assert account('profit')=='$15.00' and account('rent')=='$25.00'
            eco_shot('closing-ledger')
            eco_close()
            open_prop(page,'rent')
            assert page.locator('[data-rent-status=closed]').is_visible()
            eco_shot('rent-paid')
            eco_close()
            eco_choose('economy-tight')
            eco_trade('90.00')
            page.locator('.talk-next').click()
            page.wait_for_function("document.querySelector('.shop').dataset.shift==='failed'")
            assert page.locator('.drawer strong').inner_text()=='$10.00'
            assert page.locator('[data-rent-status=failed]').is_visible()
            assert page.locator('#receipt-status').inner_text()=='RENT UNPAID'
            eco_shot('rent-failed')
            page.locator('.talk-next').click()
            page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
            assert page.locator('.drawer strong').inner_text()=='$100.00'
            print(f"PASS economy sale, refund, record, rent, financial failure and replay {width}x{height}")
        # PR12: real UI journeys driven by public generated fixtures, not state
        # injection. Independent Fraction arithmetic supplies the learner answers.
        from fractions import Fraction
        def generated_answer(v):
            skill=v.get('underlyingSkill',v['skill'])
            item=v['item']
            rules=v['economyPolicies']
            factors=[1+Fraction(r['percent'])/100*(1 if r['direction']=='increase' else -1) for r in rules]
            if skill<=7:
                total=Fraction(item['baseCents'])
                for factor in factors: total*=factor
                return int(total+Fraction(1,2))
            if skill<=9:
                result=Fraction(item['document']['changeCents'])*factors[0]/abs(factors[0]-1)
            else:
                result=Fraction(item['document']['finalCents'])/factors[0]
            assert result.denominator==1
            return int(result)
        def gen_money(cents):
            return f"{cents//100}.{cents%100:02d}"
        # Select two fixed, reproducible mixed fixtures by their template family.
        # This is test-only module access; the game exposes no hidden answers.
        generated_cases=page.evaluate("""async () => {
            const {generateDay}=await import('/customer-generator.js');
            const cases=[{maths:'simple',cashLevel:'lean',type:'simple'},
              {maths:'mixed',cashLevel:'standard',type:'invoice'},
              {maths:'mixed',cashLevel:'lean',type:'successive'}];
            return cases.map(config=>{
              for(let seed=0;seed<64;seed++){
                const result=generateDay({seed,maths:config.maths,cashLevel:config.cashLevel});
                if(result.status!=='ok')continue;
                const vs=result.shift.visits;
                if(config.type==='invoice'&&!vs.some(v=>[8,9].includes(v.underlyingSkill)))continue;
                if(config.type==='successive'&&!vs.some(v=>[5,6,7].includes(v.underlyingSkill)))continue;
                return {...config,day:result.shift};
              }
              throw Error('No generated fixture for '+config.type);
            });
        }""")
        for width,height in SIZES:
            page.set_viewport_size({"width":width,"height":height})
            def gen_shot(name):
                page.screenshot(path=str(OUT/f"{width}x{height}-generated-{name}.png"),animations="disabled")
                assert page.evaluate("document.documentElement.scrollWidth===innerWidth && document.documentElement.scrollHeight===innerHeight")
                for sel in ['.drawer','.item-ticket','.condition','.object-workbench:not([hidden])','.object-workbench:not([hidden]) .object-body','.generated-slip','.day-levels','.seed-row','.day-actions']:
                    assert page.locator(sel).evaluate_all("(ns)=>ns.every(n=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1)"),(width,height,name,sel)
                if page.locator('#object-workbench').is_visible():
                    assert_expanded_layout(page,width,height,'generated-'+name)
            def generated_menu():
                open_prop(page,'rent')
                if page.locator('[data-shift-menu]').count():
                    page.locator('[data-shift-menu]').click()
                if page.locator('[data-economy-menu]').count()==0:
                    page.locator('.shift-page-turn').click()
                page.locator('[data-economy-menu]').click()
                page.locator('[data-generated-menu]').click()
            def generated_ready():
                page.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
            for case in generated_cases:
                day=case['day'];kind=case['type']
                page.goto(f"http://127.0.0.1:{server.server_port}/")
                generated_ready()
                generated_menu()
                seed=page.locator('[data-day-seed]')
                if kind=='simple':
                    old=seed.input_value()
                    page.locator('[data-new-seed]').click()
                    assert seed.input_value()!=old
                    seed.fill('4294967296')
                    page.locator('[data-start-generated]').click()
                    assert page.locator('[data-day-error]').is_visible()
                    assert seed.get_attribute('aria-invalid')=='true'
                    assert page.locator('.shop').get_attribute('data-training-shift')=='practice'
                seed.fill(str(day['seed']))
                page.locator('[data-maths-level]').select_option(day['maths'])
                page.locator('[data-cash-level]').select_option(day['cashLevel'])
                gen_shot(kind+'-menu')
                # Keyboard selection also works, with focus restored to the notice.
                page.locator('[data-start-generated]').press('Enter')
                generated_ready()
                assert page.locator('.shop').get_attribute('data-training-shift')=='generated'
                assert page.locator('.shop').get_attribute('data-day-seed')==str(day['seed'])
                assert page.locator('.shop').get_attribute('data-day-maths')==day['maths']
                assert page.locator('.shop').get_attribute('data-day-cash')==day['cashLevel']
                opening='
        # departure, and resize cancellation to run after a real settlement.
        animated=browser.new_page(viewport={"width":1366,"height":768},reduced_motion="no-preference")
        animated.goto(f"http://127.0.0.1:{server.server_port}/")
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='ready'")
        animated.locator('.talk-next').click()
        animated.locator('.talk-next').click()
        animated.locator('#price').fill('2.50')
        animated.locator('.confirm').click()
        assert animated.locator('.drawer strong').inner_text()=='$97.50'
        animated.locator('.talk-next').click()
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='departing'")
        animated.locator('.talk-next').click(force=True)
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='presenting'")
        animated.screenshot(path=str(OUT/"customer-handoff.png"))
        animated.set_viewport_size({"width":1024,"height":768})
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && document.querySelector('.talk-next').getAttribute('aria-disabled')==='false'")
        assert animated.locator('.window').get_attribute('data-customer')=='jun'
        assert animated.locator('#price').input_value()==''
        assert animated.locator('#handoff-layer svg').count()==0
        assert animated.locator('.tray .art').is_visible()
        assert animated.locator('.drawer strong').inner_text()=='$97.50'
        print("PASS animated arrival/departure/handoff and resize cancellation")
        # Exercise record-only receipt return with normal motion enabled.
        animated.locator('[data-preview=rent]').click()
        animated.locator('.shift-page-turn').click()
        animated.locator('[data-shift-id="10"]').click()
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
        animated.locator('#price').fill('30.00')
        animated.locator('.confirm').click()
        assert animated.locator('#receipt-status').inner_text()=='RECORDED'
        assert animated.locator('#handoff-layer .handoff-art').count()==1
        assert animated.locator('#handoff-layer .handoff-coin').count()==0
        animated.wait_for_function("document.querySelector('.talk-next').getAttribute('aria-disabled')==='false'")
        assert animated.locator('#handoff-layer svg').count()==0
        print("PASS animated record-only receipt return without coin exchange")
        assert not errors, errors
        touch = browser.new_page(viewport={"width":844,"height":390}, has_touch=True, is_mobile=True, reduced_motion="reduce")
        touch.goto(f"http://127.0.0.1:{server.server_port}/")
        touch.locator("[data-preview=sprig]").tap()
        assert touch.locator("#object-workbench").is_visible()
        touch.locator("[data-preview=ledger]").tap()
        assert touch.locator("[aria-expanded=true]").count() == 1
        assert touch.locator("[data-preview=ledger]").get_attribute("aria-expanded") == "true"
        touch.locator("[data-preview=policy]").tap()
        touch.locator("[data-guide-page=supplies]").tap()
        assert touch.locator("[data-guide-page=supplies]").get_attribute("aria-pressed") == "true"
        touch.locator("#price").tap()
        touch.locator("#price").fill("2.50")
        assert touch.locator("#object-workbench").is_visible()
        touch.locator(".object-close").tap()
        assert touch.locator("#object-workbench").is_hidden()
        assert touch.locator("#price").input_value() == "2.50"
        touch.locator("[data-preview=item]").tap()
        touch.locator("[data-preview=item]").tap()
        assert touch.locator("#object-workbench").is_hidden()
        touch.locator('.talk-next').tap()
        assert touch.locator('.window').get_attribute('data-beat')=='1'
        touch.locator('.talk-prev').tap()
        assert touch.locator('.window').get_attribute('data-beat')=='0'
        assert touch.locator('#price').input_value()=='2.50'
        touch.locator('[data-calc="5"]').tap()
        touch.locator('[data-calc="*"]').tap()
        touch.locator('[data-calc="2"]').tap()
        touch.locator('[data-calc="="]').tap()
        assert touch.locator('.calc-value').inner_text()=='10'
        touch.locator('.confirm').tap()
        assert touch.locator('.drawer strong').inner_text()=='$97.50'
        assert touch.locator('.confirm').is_disabled()
        touch.locator('[data-preview=stock-compost-only]').tap()
        assert touch.locator('.lot-count').inner_text()=='Lot ×1 · Compost only'
        touch.locator('.object-close').tap()
        touch.locator('[data-preview=stock-seeds]').tap()
        touch.locator('[data-lot-step]').tap()
        assert touch.locator('.hanging-tag').get_attribute('data-lot-id')=='seeds-heritage'
        touch.locator('.object-close').tap()
        touch.locator('.talk-next').tap()
        touch.wait_for_function("document.querySelector('.window').dataset.customer==='jun' && document.querySelector('.window').dataset.phase==='ready'")
        touch.locator('[data-preview=rent]').tap()
        touch.locator('.shift-page-turn').tap()
        touch.locator('[data-shift-id="11"]').tap()
        touch.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
        touch.locator('[data-preview=item]').tap()
        assert touch.locator('.document-target dd').inner_text()=='?'
        touch.locator('.object-close').tap()
        touch.locator('#price').fill('40.00')
        touch.locator('.confirm').tap()
        assert touch.locator('#receipt-status').inner_text()=='RECORDED'
        touch.locator('[data-preview=rent]').tap()
        touch.locator('[data-economy-menu]').tap()
        touch.locator('[data-shift-id=economy-tight]').tap()
        touch.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
        touch.locator('[data-preview=rent]').tap()
        assert touch.locator('[data-rent-status=open]').is_visible()
        touch.locator('.object-close').tap()
        touch.locator('#price').fill('90.00')
        touch.locator('.confirm').tap()
        touch.locator('.talk-next').tap()
        touch.wait_for_function("document.querySelector('.shop').dataset.shift==='failed'")
        assert touch.locator('[data-rent-status=failed]').is_visible()
        # Generated day settings and the real till are reachable by touch.
        touch.locator('[data-shift-menu]').tap()
        touch.locator('.shift-page-turn').tap()
        touch.locator('[data-economy-menu]').tap()
        touch.locator('[data-generated-menu]').tap()
        first=generated_cases[0]['day']
        touch.locator('[data-day-seed]').tap()
        touch.locator('[data-day-seed]').fill(str(first['seed']))
        touch.locator('[data-maths-level]').select_option(first['maths'])
        touch.locator('[data-cash-level]').select_option(first['cashLevel'])
        touch.locator('[data-start-generated]').tap()
        touch.wait_for_function("document.querySelector('.shop').dataset.trainingShift==='generated' && !document.querySelector('.confirm').disabled")
        touch.locator('#price').fill(gen_money(generated_answer(first['visits'][0])))
        touch.locator('.confirm').tap()
        assert touch.locator('.shop').get_attribute('data-shift')=='settled'
        print("PASS generated day selection and settlement by touch")
        print("PASS keyboard, switching, outside dismissal, resize, price retention and emulated touch")
        # Trust failure ends play; replay resets the entire shift.
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        for k in range(8):
            page.locator('#price').fill(str(10+k))
            page.locator('.confirm').click()
        assert page.locator('.shop').get_attribute('data-shift')=='failed'
        assert page.locator('.confirm').is_disabled()
        assert page.locator('.drawer strong').inner_text()=='$100.00'
        page.locator('.talk-next').click()
        page.wait_for_function("document.querySelector('.window').dataset.phase==='ready'")
        assert page.locator('.shop').get_attribute('data-shift')=='trading'
        assert page.locator('[data-preview=trust]').get_attribute('aria-label')=='Community plant, trust 80 percent'
        assert not errors, errors
        browser.close()
finally:
    server.shutdown()
print("PASS scene checks; screenshots are evidence for human review, not a visual approval.")
+gen_money(day['opening']['cashCents'])
                assert page.locator('.drawer strong').inner_text()==opening
                for j,v in enumerate(day['visits']):
                    item=v['item'];skill=v.get('underlyingSkill',v['skill'])
                    amount=generated_answer(v)
                    assert page.locator('#item-name').inner_text()==item['name']
                    assert page.locator('#customer-name').inner_text()==v['customer']['name']
                    known=item.get('baseCents')
                    if 'document' in item: known=next(iter(item['document'].values()))
                    assert page.locator('#item-base').inner_text()=='
        # departure, and resize cancellation to run after a real settlement.
        animated=browser.new_page(viewport={"width":1366,"height":768},reduced_motion="no-preference")
        animated.goto(f"http://127.0.0.1:{server.server_port}/")
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='ready'")
        animated.locator('.talk-next').click()
        animated.locator('.talk-next').click()
        animated.locator('#price').fill('2.50')
        animated.locator('.confirm').click()
        assert animated.locator('.drawer strong').inner_text()=='$97.50'
        animated.locator('.talk-next').click()
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='departing'")
        animated.locator('.talk-next').click(force=True)
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='presenting'")
        animated.screenshot(path=str(OUT/"customer-handoff.png"))
        animated.set_viewport_size({"width":1024,"height":768})
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && document.querySelector('.talk-next').getAttribute('aria-disabled')==='false'")
        assert animated.locator('.window').get_attribute('data-customer')=='jun'
        assert animated.locator('#price').input_value()==''
        assert animated.locator('#handoff-layer svg').count()==0
        assert animated.locator('.tray .art').is_visible()
        assert animated.locator('.drawer strong').inner_text()=='$97.50'
        print("PASS animated arrival/departure/handoff and resize cancellation")
        # Exercise record-only receipt return with normal motion enabled.
        animated.locator('[data-preview=rent]').click()
        animated.locator('.shift-page-turn').click()
        animated.locator('[data-shift-id="10"]').click()
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
        animated.locator('#price').fill('30.00')
        animated.locator('.confirm').click()
        assert animated.locator('#receipt-status').inner_text()=='RECORDED'
        assert animated.locator('#handoff-layer .handoff-art').count()==1
        assert animated.locator('#handoff-layer .handoff-coin').count()==0
        animated.wait_for_function("document.querySelector('.talk-next').getAttribute('aria-disabled')==='false'")
        assert animated.locator('#handoff-layer svg').count()==0
        print("PASS animated record-only receipt return without coin exchange")
        assert not errors, errors
        touch = browser.new_page(viewport={"width":844,"height":390}, has_touch=True, is_mobile=True, reduced_motion="reduce")
        touch.goto(f"http://127.0.0.1:{server.server_port}/")
        touch.locator("[data-preview=sprig]").tap()
        assert touch.locator("#object-workbench").is_visible()
        touch.locator("[data-preview=ledger]").tap()
        assert touch.locator("[aria-expanded=true]").count() == 1
        assert touch.locator("[data-preview=ledger]").get_attribute("aria-expanded") == "true"
        touch.locator("[data-preview=policy]").tap()
        touch.locator("[data-guide-page=supplies]").tap()
        assert touch.locator("[data-guide-page=supplies]").get_attribute("aria-pressed") == "true"
        touch.locator("#price").tap()
        touch.locator("#price").fill("2.50")
        assert touch.locator("#object-workbench").is_visible()
        touch.locator(".object-close").tap()
        assert touch.locator("#object-workbench").is_hidden()
        assert touch.locator("#price").input_value() == "2.50"
        touch.locator("[data-preview=item]").tap()
        touch.locator("[data-preview=item]").tap()
        assert touch.locator("#object-workbench").is_hidden()
        touch.locator('.talk-next').tap()
        assert touch.locator('.window').get_attribute('data-beat')=='1'
        touch.locator('.talk-prev').tap()
        assert touch.locator('.window').get_attribute('data-beat')=='0'
        assert touch.locator('#price').input_value()=='2.50'
        touch.locator('[data-calc="5"]').tap()
        touch.locator('[data-calc="*"]').tap()
        touch.locator('[data-calc="2"]').tap()
        touch.locator('[data-calc="="]').tap()
        assert touch.locator('.calc-value').inner_text()=='10'
        touch.locator('.confirm').tap()
        assert touch.locator('.drawer strong').inner_text()=='$97.50'
        assert touch.locator('.confirm').is_disabled()
        touch.locator('[data-preview=stock-compost-only]').tap()
        assert touch.locator('.lot-count').inner_text()=='Lot ×1 · Compost only'
        touch.locator('.object-close').tap()
        touch.locator('[data-preview=stock-seeds]').tap()
        touch.locator('[data-lot-step]').tap()
        assert touch.locator('.hanging-tag').get_attribute('data-lot-id')=='seeds-heritage'
        touch.locator('.object-close').tap()
        touch.locator('.talk-next').tap()
        touch.wait_for_function("document.querySelector('.window').dataset.customer==='jun' && document.querySelector('.window').dataset.phase==='ready'")
        touch.locator('[data-preview=rent]').tap()
        touch.locator('.shift-page-turn').tap()
        touch.locator('[data-shift-id="11"]').tap()
        touch.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
        touch.locator('[data-preview=item]').tap()
        assert touch.locator('.document-target dd').inner_text()=='?'
        touch.locator('.object-close').tap()
        touch.locator('#price').fill('40.00')
        touch.locator('.confirm').tap()
        assert touch.locator('#receipt-status').inner_text()=='RECORDED'
        touch.locator('[data-preview=rent]').tap()
        touch.locator('[data-economy-menu]').tap()
        touch.locator('[data-shift-id=economy-tight]').tap()
        touch.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
        touch.locator('[data-preview=rent]').tap()
        assert touch.locator('[data-rent-status=open]').is_visible()
        touch.locator('.object-close').tap()
        touch.locator('#price').fill('90.00')
        touch.locator('.confirm').tap()
        touch.locator('.talk-next').tap()
        touch.wait_for_function("document.querySelector('.shop').dataset.shift==='failed'")
        assert touch.locator('[data-rent-status=failed]').is_visible()
        print("PASS keyboard, switching, outside dismissal, resize, price retention and emulated touch")
        # Trust failure ends play; replay resets the entire shift.
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        for k in range(8):
            page.locator('#price').fill(str(10+k))
            page.locator('.confirm').click()
        assert page.locator('.shop').get_attribute('data-shift')=='failed'
        assert page.locator('.confirm').is_disabled()
        assert page.locator('.drawer strong').inner_text()=='$100.00'
        page.locator('.talk-next').click()
        page.wait_for_function("document.querySelector('.window').dataset.phase==='ready'")
        assert page.locator('.shop').get_attribute('data-shift')=='trading'
        assert page.locator('[data-preview=trust]').get_attribute('aria-label')=='Community plant, trust 80 percent'
        assert not errors, errors
        browser.close()
finally:
    server.shutdown()
print("PASS scene checks; screenshots are evidence for human review, not a visual approval.")
+gen_money(known)
                    assert page.locator('#price').input_value()==''
                    assert page.locator('.condition').inner_text().startswith(item['condition'])
                    if j==0:
                        gen_shot(kind+'-first')
                        open_prop(page,'policy')
                        page.locator('[data-guide-page='+v['economyPolicies'][0]['page']+']').click()
                        assert page.locator('.rule-list').inner_text().find(v['economyPolicies'][0]['percent']+'%')>=0
                        gen_shot(kind+'-guide')
                        page.locator('.object-close').click()
                        cash_before=page.locator('.drawer strong').inner_text()
                        stock_before=page.locator('.stock-tag').all_inner_texts()
                        page.locator('#price').fill(gen_money(amount+1))
                        page.locator('#price').press('Enter')
                        assert page.locator('.shop').get_attribute('data-shift')=='trading'
                        assert page.locator('.drawer strong').inner_text()==cash_before
                        assert page.locator('.stock-tag').all_inner_texts()==stock_before
                        gen_shot(kind+'-correction')
                        page.locator('.object-close').click()
                    if item['direction']=='return' or 'document' in item or 5<=skill<=7:
                        open_prop(page,'item')
                        if item['direction']=='return' or 'document' in item:
                            assert page.locator('.document-target dd').inner_text()=='?'
                        if item['direction']=='return': name='return'
                        elif item['direction']=='record': name='record'
                        elif 'document' in item: name='invoice'
                        else: name='successive'
                        gen_shot(kind+'-'+name)
                        page.locator('.object-close').click()
                    cash_before=page.locator('.drawer strong').inner_text()
                    page.locator('#price').fill(gen_money(amount))
                    page.locator('#price').press('Enter')
                    assert page.locator('.shop').get_attribute('data-shift')=='settled',(kind,j,v['id'],page.locator('#receipt-status').inner_text())
                    if item['direction']=='record':
                        assert page.locator('.drawer strong').inner_text()==cash_before
                        assert page.locator('#receipt-status').inner_text()=='RECORDED'
                    page.locator('.talk-next').click()
                    if j<len(day['visits'])-1: generated_ready()
                page.wait_for_function("document.querySelector('.shop').dataset.shift==='complete'")
                assert page.locator('#receipt-status').inner_text()=='RENT PAID'
                assert page.locator('[data-account=rent] b').inner_text()=='$25.00'
                assert not page.locator('[data-account=profit] b').inner_text().startswith('−')
                gen_shot(kind+'-ledger')
                page.locator('.talk-next').click()
                generated_ready()
                assert page.locator('.drawer strong').inner_text()==opening
                assert page.locator('#item-name').inner_text()==day['visits'][0]['item']['name']
                assert page.locator('#customer-name').inner_text()==day['visits'][0]['customer']['name']
                assert page.locator('.shop').get_attribute('data-day-seed')==str(day['seed'])
                gen_shot(kind+'-replay')
            print(f"PASS generated simple, mixed invoice and successive days; 24 exact trades, seeded replay, receipt refunds and rent {width}x{height}")
        # Full animation path (not reduced-motion): allow the actual arrival, handoff,
        # departure, and resize cancellation to run after a real settlement.
        animated=browser.new_page(viewport={"width":1366,"height":768},reduced_motion="no-preference")
        animated.goto(f"http://127.0.0.1:{server.server_port}/")
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='ready'")
        animated.locator('.talk-next').click()
        animated.locator('.talk-next').click()
        animated.locator('#price').fill('2.50')
        animated.locator('.confirm').click()
        assert animated.locator('.drawer strong').inner_text()=='$97.50'
        animated.locator('.talk-next').click()
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='departing'")
        animated.locator('.talk-next').click(force=True)
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='presenting'")
        animated.screenshot(path=str(OUT/"customer-handoff.png"))
        animated.set_viewport_size({"width":1024,"height":768})
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && document.querySelector('.talk-next').getAttribute('aria-disabled')==='false'")
        assert animated.locator('.window').get_attribute('data-customer')=='jun'
        assert animated.locator('#price').input_value()==''
        assert animated.locator('#handoff-layer svg').count()==0
        assert animated.locator('.tray .art').is_visible()
        assert animated.locator('.drawer strong').inner_text()=='$97.50'
        print("PASS animated arrival/departure/handoff and resize cancellation")
        # Exercise record-only receipt return with normal motion enabled.
        animated.locator('[data-preview=rent]').click()
        animated.locator('.shift-page-turn').click()
        animated.locator('[data-shift-id="10"]').click()
        animated.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
        animated.locator('#price').fill('30.00')
        animated.locator('.confirm').click()
        assert animated.locator('#receipt-status').inner_text()=='RECORDED'
        assert animated.locator('#handoff-layer .handoff-art').count()==1
        assert animated.locator('#handoff-layer .handoff-coin').count()==0
        animated.wait_for_function("document.querySelector('.talk-next').getAttribute('aria-disabled')==='false'")
        assert animated.locator('#handoff-layer svg').count()==0
        print("PASS animated record-only receipt return without coin exchange")
        assert not errors, errors
        touch = browser.new_page(viewport={"width":844,"height":390}, has_touch=True, is_mobile=True, reduced_motion="reduce")
        touch.goto(f"http://127.0.0.1:{server.server_port}/")
        touch.locator("[data-preview=sprig]").tap()
        assert touch.locator("#object-workbench").is_visible()
        touch.locator("[data-preview=ledger]").tap()
        assert touch.locator("[aria-expanded=true]").count() == 1
        assert touch.locator("[data-preview=ledger]").get_attribute("aria-expanded") == "true"
        touch.locator("[data-preview=policy]").tap()
        touch.locator("[data-guide-page=supplies]").tap()
        assert touch.locator("[data-guide-page=supplies]").get_attribute("aria-pressed") == "true"
        touch.locator("#price").tap()
        touch.locator("#price").fill("2.50")
        assert touch.locator("#object-workbench").is_visible()
        touch.locator(".object-close").tap()
        assert touch.locator("#object-workbench").is_hidden()
        assert touch.locator("#price").input_value() == "2.50"
        touch.locator("[data-preview=item]").tap()
        touch.locator("[data-preview=item]").tap()
        assert touch.locator("#object-workbench").is_hidden()
        touch.locator('.talk-next').tap()
        assert touch.locator('.window').get_attribute('data-beat')=='1'
        touch.locator('.talk-prev').tap()
        assert touch.locator('.window').get_attribute('data-beat')=='0'
        assert touch.locator('#price').input_value()=='2.50'
        touch.locator('[data-calc="5"]').tap()
        touch.locator('[data-calc="*"]').tap()
        touch.locator('[data-calc="2"]').tap()
        touch.locator('[data-calc="="]').tap()
        assert touch.locator('.calc-value').inner_text()=='10'
        touch.locator('.confirm').tap()
        assert touch.locator('.drawer strong').inner_text()=='$97.50'
        assert touch.locator('.confirm').is_disabled()
        touch.locator('[data-preview=stock-compost-only]').tap()
        assert touch.locator('.lot-count').inner_text()=='Lot ×1 · Compost only'
        touch.locator('.object-close').tap()
        touch.locator('[data-preview=stock-seeds]').tap()
        touch.locator('[data-lot-step]').tap()
        assert touch.locator('.hanging-tag').get_attribute('data-lot-id')=='seeds-heritage'
        touch.locator('.object-close').tap()
        touch.locator('.talk-next').tap()
        touch.wait_for_function("document.querySelector('.window').dataset.customer==='jun' && document.querySelector('.window').dataset.phase==='ready'")
        touch.locator('[data-preview=rent]').tap()
        touch.locator('.shift-page-turn').tap()
        touch.locator('[data-shift-id="11"]').tap()
        touch.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
        touch.locator('[data-preview=item]').tap()
        assert touch.locator('.document-target dd').inner_text()=='?'
        touch.locator('.object-close').tap()
        touch.locator('#price').fill('40.00')
        touch.locator('.confirm').tap()
        assert touch.locator('#receipt-status').inner_text()=='RECORDED'
        touch.locator('[data-preview=rent]').tap()
        touch.locator('[data-economy-menu]').tap()
        touch.locator('[data-shift-id=economy-tight]').tap()
        touch.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
        touch.locator('[data-preview=rent]').tap()
        assert touch.locator('[data-rent-status=open]').is_visible()
        touch.locator('.object-close').tap()
        touch.locator('#price').fill('90.00')
        touch.locator('.confirm').tap()
        touch.locator('.talk-next').tap()
        touch.wait_for_function("document.querySelector('.shop').dataset.shift==='failed'")
        assert touch.locator('[data-rent-status=failed]').is_visible()
        print("PASS keyboard, switching, outside dismissal, resize, price retention and emulated touch")
        # Trust failure ends play; replay resets the entire shift.
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        for k in range(8):
            page.locator('#price').fill(str(10+k))
            page.locator('.confirm').click()
        assert page.locator('.shop').get_attribute('data-shift')=='failed'
        assert page.locator('.confirm').is_disabled()
        assert page.locator('.drawer strong').inner_text()=='$100.00'
        page.locator('.talk-next').click()
        page.wait_for_function("document.querySelector('.window').dataset.phase==='ready'")
        assert page.locator('.shop').get_attribute('data-shift')=='trading'
        assert page.locator('[data-preview=trust]').get_attribute('aria-label')=='Community plant, trust 80 percent'
        assert not errors, errors
        browser.close()
finally:
    server.shutdown()
print("PASS scene checks; screenshots are evidence for human review, not a visual approval.")
