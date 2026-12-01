"""PR18A campaign onboarding journeys; run inside each viewport shard.

No seed for players (random each start; teacher class code reproduces days);
every campaign day starts CLOSED with an empty window until the player flips
the sign; Sprig's twelve-beat shop tour points at real objects, runs once per
device, can be skipped or replayed. Real clicks, keys and taps only."""
from urllib.parse import urljoin
from onboarding_setup import class_code

TOUR_TARGETS = ['sprig', 'clock', 'shelves', 'policy', 'calculator', 'till', 'drawer', 'rent', 'trust', 'ledger', 'sign', 'window']
CLOSED = """()=>{const s=document.querySelector('.shop');const vis=q=>getComputedStyle(document.querySelector(q)).visibility;
  return {closed:s.dataset.shopClosed==='true',customer:vis('.customer'),speech:vis('.speech'),tray:vis('.tray .art'),ticket:vis('.item-ticket .ticket-name'),receipt:vis('#receipt-item'),
  till:document.querySelector('.confirm').disabled,sign:document.querySelector('[data-preview=sign] .open-sign').textContent}}"""


def run_onboarding(browser, url, sizes, out, answer, money):
    plain = getattr(browser, '_plain_new_context', browser.new_context)
    home, shop = urljoin(url, 'index.html'), urljoin(url, 'shop.html')
    for w, h in sizes:
        ctx = plain(viewport={'width': w, 'height': h}, reduced_motion='reduce', has_touch=w == 844)
        p = ctx.new_page()
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))

        def press(sel):
            loc = p.locator(sel)
            loc.tap() if w == 844 else loc.click()

        def fits(name):
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight'), (w, h, name, 'page scroll')
            if p.locator('#object-workbench:not([hidden])').count():
                assert p.locator('#object-workbench').evaluate("(n)=>[n,...n.querySelectorAll('*:not(.sr-only)')].every(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1)"), (w, h, name, 'workbench overflow')
            small = p.locator('#object-workbench:not([hidden]) button').evaluate_all("(ns)=>ns.filter(n=>{const r=n.getBoundingClientRect();return r.width&&r.height<44}).map(n=>n.textContent)")
            assert not small, (w, h, name, 'targets under 44px', small)

        def shot(name):
            fits(name)
            p.screenshot(path=str(out / f'{w}x{h}-onboarding-{name}.png'), animations='disabled')

        def saved_seed():
            return p.evaluate("JSON.parse(localStorage.getItem('sunpatch.campaign.v1')).settings.seed")

        def new_campaign(maths='mixed', cash='standard'):
            p.goto(home)
            p.locator('#new').click()
            p.locator('[data-start-generated]').wait_for()
            assert p.locator('[data-day-seed],[data-new-seed]').count() == 0, 'no seed for players'
            p.locator('[data-maths-level]').select_option(maths)
            p.locator('[data-cash-level]').select_option(cash)
            press('[data-start-generated]')
            press('[data-campaign-confirm]')
            p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")

        # 1. First campaign on this device: planning slip has no seed; the shop is closed and empty.
        p.goto(home)
        p.locator('#new').click()
        p.locator('[data-start-generated]').wait_for()
        assert p.locator('[data-class-note]').count() == 0
        st = p.evaluate(CLOSED)
        assert st['closed'] and st['customer'] == 'hidden' and st['speech'] == 'hidden', ('nobody at the window behind the plan', st)
        shot('plan')
        press('[data-start-generated]')
        press('[data-campaign-confirm]')
        p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        first_seed = saved_seed()
        st = p.evaluate(CLOSED)
        assert st == {'closed': True, 'customer': 'hidden', 'speech': 'hidden', 'tray': 'hidden', 'ticket': 'hidden', 'receipt': 'hidden', 'till': True, 'sign': 'CLOSED'}, (w, h, st)
        assert p.locator('[data-preview=sign]').get_attribute('aria-label') == 'Shop closed sign, flip to open the shop'
        # 2. Sprig's tour starts automatically; each beat highlights its real object and is announced.
        p.locator('.tour-note').wait_for()
        for i, target in enumerate(TOUR_TARGETS):
            note = p.locator('.tour-note')
            assert note.get_attribute('data-tour-step') == str(i + 1) and note.get_attribute('data-tour-target') == target, (i, note.get_attribute('data-tour-target'))
            lit = p.evaluate("document.querySelectorAll('[data-coach-target=true]').length")
            assert lit == 1, (target, 'one highlighted object')
            assert p.locator('#coach-live').inner_text().startswith('Sprig: '), target
            shot(f'tour-{i + 1:02d}-{target}')
            if i == 1:
                press('[data-tour-action=back]')
                assert p.locator('.tour-note').get_attribute('data-tour-target') == 'sprig'
                press('[data-tour-action=next]')
            if target == 'sign':
                assert p.locator('[data-tour-action=next]').count() == 0, 'the tour waits for the player to open'
                assert p.evaluate(CLOSED)['closed']
                if w == 844:
                    p.locator('[data-preview=sign]').tap()
                else:
                    p.locator('[data-preview=sign]').focus()
                    p.keyboard.press('Enter')
                p.wait_for_function("!document.querySelector('.shop').dataset.shopClosed")
                p.wait_for_function("document.querySelector('.window').dataset.phase==='ready'&&!document.querySelector('.confirm').disabled")
                assert p.evaluate("document.querySelector('[data-preview=sign] .open-sign').textContent") == 'OPEN'
                continue
            if target == 'window':
                press('[data-tour-action=next]')
                break
            press('[data-tour-action=next]')
        assert p.evaluate("localStorage.getItem('sunpatch.tutorial.v1')") == 'campaign-tour:done'
        assert p.locator('.tour-note').count() == 0
        shot('open-first-customer')
        # 3. Reload mid-day stays open; a closed day rolls over to a CLOSED next day.
        current = """async()=>{const {decodeSave}=await import('/campaign-save.js');const c=decodeSave(localStorage.getItem('sunpatch.campaign.v1')).campaign;return c.shift.generatedDay.visits[c.shift.index];}"""
        p.locator('#price').fill(money(answer(p.evaluate(current))))
        p.locator('#price').press('Enter')
        p.wait_for_function("document.querySelector('.shop').dataset.shift==='settled'")
        p.goto(home)
        press('#continue')
        p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        assert not p.evaluate(CLOSED)['closed'], 'resuming a day in progress opens directly'
        assert p.locator('.tour-note').count() == 0, 'no automatic tour after the first campaign'
        p.locator('.talk-next').click()
        for _ in range(7):
            p.wait_for_function("document.querySelector('.window').dataset.phase==='ready'&&!document.querySelector('.confirm').disabled")
            p.locator('#price').fill(money(answer(p.evaluate(current))))
            p.locator('#price').press('Enter')
            p.wait_for_function("document.querySelector('.shop').dataset.shift==='settled'")
            p.locator('.talk-next').click()
        p.wait_for_function("document.querySelector('.shop').dataset.shift==='complete'")
        press('[data-campaign-next]')
        p.wait_for_function("document.querySelector('.shop').dataset.campaignDay==='2'")
        st = p.evaluate(CLOSED)
        assert st['closed'] and st['customer'] == 'hidden' and st['till'], ('day 2 starts closed', st)
        assert p.locator('[data-preview=sprig] .coach-tag').inner_text() == 'Flip the sign'
        shot('day2-closed')
        # Sprig offers the tour again on request while closed; Skip leaves it done.
        press('[data-preview=sprig]')
        assert 'Flip the sign' in p.locator('.coach-note').inner_text()
        press('[data-tour-action=start]')
        assert p.locator('.tour-note').get_attribute('data-tour-step') == '1'
        press('[data-tour-action=skip]')
        assert p.locator('.tour-note').count() == 0
        assert p.evaluate("localStorage.getItem('sunpatch.tutorial.v1')") == 'campaign-tour:skipped'
        # Reload before opening: still CLOSED (derived, not saved).
        before = p.evaluate("localStorage.getItem('sunpatch.campaign.v1')")
        p.goto(home)
        press('#continue')
        p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        assert p.evaluate(CLOSED)['closed'] and p.evaluate("localStorage.getItem('sunpatch.campaign.v1')") == before
        press('[data-preview=sign]')
        p.wait_for_function("document.querySelector('.window').dataset.phase==='ready'&&!document.querySelector('.confirm').disabled")
        shot('day2-open')
        # 4. Random seeds: two campaigns without a class code differ.
        new_campaign()
        second_seed = saved_seed()
        assert second_seed != first_seed, 'fresh random seed each start'
        # Teacher class code: the same code + settings gives identical days on two devices.
        p.goto(home)
        p.locator('#settings').click()
        p.locator('#class-code').fill('2468')
        p.locator('[data-class-save]').click()
        assert '2468' in p.locator('#class-code-note').inner_text()
        shot('class-code')
        p.keyboard.press('Escape')
        new_campaign()
        assert saved_seed() == 2468
        a = p.evaluate("JSON.parse(localStorage.getItem('sunpatch.campaign.v1')).snapshot")
        other = plain(viewport={'width': w, 'height': h}, reduced_motion='reduce')
        q = other.new_page()
        q.goto(home)
        class_code(q, 2468)
        q.goto(shop + '?entry=new')
        q.locator('[data-start-generated]').wait_for()
        assert q.locator('[data-class-note]').inner_text().startswith('Class code 2468')
        q.locator('[data-start-generated]').click()
        q.locator('[data-campaign-confirm]').click()
        q.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        assert q.evaluate("JSON.parse(localStorage.getItem('sunpatch.campaign.v1')).snapshot") == a, 'class code reproduces the day'
        assert q.locator('.tour-note').count() == 1, 'a new device gets the tour'
        other.close()
        # Standalone generated days are also seedless and keep their pre-trade window (not campaign).
        p.goto(shop + '?entry=generated')
        p.locator('[data-start-generated]').wait_for()
        assert p.locator('[data-day-seed]').count() == 0
        press('[data-start-generated]')
        p.wait_for_function("document.querySelector('.shop').dataset.trainingShift==='generated'&&!document.querySelector('.confirm').disabled")
        assert p.locator('.shop').get_attribute('data-day-seed') == '2468'
        assert not p.evaluate(CLOSED)['closed'], 'closed start is campaign only'
        # Replay from the storefront guide.
        p.evaluate("localStorage.removeItem('sunpatch.classcode.v1')")
        p.goto(home)
        p.locator('#guide').click()
        press('[data-replay-tour]')
        assert p.evaluate("localStorage.getItem('sunpatch.tutorial.v1')") is None
        shot('guide-replay')
        assert not errors, errors
        ctx.close()
        # Sound on: the flip rings the bell once, and nothing plays while closed.
        s = plain(viewport={'width': w, 'height': h}, reduced_motion='reduce')
        s.add_init_script("""window.__cues=[];class C{constructor(){this.state='running';this.currentTime=0;this.destination={};}resume(){return Promise.resolve()}
          createGain(){const d=this.destination;return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(t){if(t===d)window.__cues.push([])}}}
          createOscillator(){return {type:'',frequency:{setValueAtTime(f){const c=window.__cues.at(-1);if(c)c.push(f)}},connect(){},start(){},stop(){}}}};window.AudioContext=C;
          try{localStorage.setItem('sunpatch.sound.v1','on:quiet');localStorage.setItem('sunpatch.tutorial.v1','campaign-tour:done')}catch(e){}""")
        r = s.new_page()
        r.goto(shop + '?entry=new')
        r.locator('[data-start-generated]').wait_for()
        r.locator('[data-start-generated]').click()
        r.locator('[data-campaign-confirm]').click()
        r.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        assert r.evaluate('window.__cues.length') == 0
        r.locator('[data-preview=sign]').click()
        r.wait_for_function("!document.querySelector('.shop').dataset.shopClosed")
        cues = r.evaluate("async()=>{const {CUES}=await import('/sound.js');const by=new Map(Object.entries(CUES).map(([k,t])=>[t[0][0],k]));return window.__cues.map(c=>by.get(c[0]))}")
        assert cues == ['bell'], cues
        s.close()
        print(f'PR18A onboarding journeys (no seed, class code, closed empty start, sign flip, 12-beat tour, skip/replay, rollover closed, reload, sound) {w}x{h} passed', flush=True)
