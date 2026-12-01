"""PR18 final-QA browser journeys: states never captured before, the release
version line, and very-large-screen label proportions (decision 6).

Campaign states are produced by really playing the engine in the page (every
visit answered by the engine's own correct amount, or deliberately wrong to
lose trust), then saved through the real campaign-save encoder and resumed
through the storefront. Nothing is injected by URL."""
from urllib.parse import urljoin
from onboarding_setup import class_code, skip_tour

PLAY_DAYS = """async({days,fail,keepsakes})=>{
  const C=await import('/campaign.js'),S=await import('/campaign-save.js'),V=await import('/visit-pricing.js'),E=await import('/percentage-engine.js');
  let c=C.createCampaign({seed:7,maths:'mixed',cashLevel:'standard'}).campaign;
  const money=n=>(n/100).toFixed(2);
  for(let day=1;day<=days;day++){
    for(const v of c.shift.generatedDay.visits){
      const right=E.solveProblem(V.problemForVisit(v)).answerCents;
      if(fail){let k=0;while(c.shift.phase==='trading'&&k<20){c=C.campaignSubmit(c,v.id,money(right+101+k)).campaign;k++;}break;}
      c=C.campaignSubmit(c,v.id,money(right)).campaign;c=C.campaignAdvance(c,v.id);
    }
    if(fail||day===days)break;
    c=C.campaignRollover(c).campaign;
  }
  localStorage.setItem(S.SAVE_KEY,S.encodeSave(c,1));
  if(keepsakes){const m=await import('/progress.js');let r=m.emptyProgress();for(const id of m.SHIFT_IDS)r=m.awardShift(r,{shiftId:id,phase:'complete',completed:6,visits:6,firstAttemptCorrect:6}).record;
    r=m.awardCampaign(r,{phase:'complete',saved:'ok',daysSurvived:10,trust:95}).record;
    for(const [s,id] of Object.entries(keepsakes))r=m.equip(r,s,id);localStorage.setItem(m.PROGRESS_KEY,m.encodeProgress(r));}
  return {day:c.day,phase:c.shift.phase,trust:c.shift.trust,failure:c.shift.failureReason};}"""
RATIO = "()=>['h1','.door span','.key span','.shelf button span'].map(s=>parseFloat(getComputedStyle(document.querySelector(s)).fontSize)/innerWidth)"
SET_A = {'sign': 'sage-enamel', 'shell': 'moss-shell', 'calculator': 'reclaimed-timber', 'window': 'sunflowers'}


def run_final(browser, url, sizes, out):
    plain = getattr(browser, '_plain_new_context', browser.new_context)
    home = urljoin(url, 'index.html')
    shop = urljoin(url, 'shop.html')
    for w, h in sizes:
        ctx = plain(viewport={'width': w, 'height': h}, reduced_motion='reduce', has_touch=w == 844)
        skip_tour(ctx)
        p = ctx.new_page()
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))

        def shot(name, page=p):
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight'), (w, h, name, 'page scroll')
            if page.locator('dialog[open]').count():
                assert page.locator('dialog[open],#panel-body').evaluate_all('(ns)=>ns.every(n=>n.scrollHeight<=n.clientHeight+1&&n.scrollWidth<=n.clientWidth+1)'), (w, h, name, 'panel overflow')
            if page.locator('#object-workbench:not([hidden])').count():
                assert page.locator('#object-workbench').evaluate("(n)=>[n,...n.querySelectorAll('*:not(.sr-only)')].every(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1)"), (w, h, name, 'workbench overflow')
            page.screenshot(path=str(out / f'{w}x{h}-final-{name}.png'), animations='disabled')

        def ready():
            p.wait_for_function("document.querySelector('.window').dataset.phase==='ready'&&!document.querySelector('.confirm').disabled")

        # 1. Day 10 of a real campaign with every keepsake slot equipped, resumed from the storefront.
        p.goto(home)
        state = p.evaluate(PLAY_DAYS, {'days': 10, 'fail': False, 'keepsakes': SET_A})
        assert state['day'] == 10 and state['phase'] == 'complete', state
        p.reload()
        p.locator('#continue').wait_for()
        assert p.locator('#slot-status').inner_text().startswith('Day 10'), p.locator('#slot-status').inner_text()
        shot('storefront-day10')
        p.locator('#continue').click()
        p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'&&document.querySelector('.shop').dataset.campaignDay==='10'")
        assert p.evaluate("document.documentElement.dataset.keepsakeSign") == 'sage-enamel'
        shot('campaign-day10')
        if p.locator('#object-workbench:not([hidden])').count():
            p.locator('.object-close').click()
        p.locator('[data-preview=ledger]').click()
        p.locator('.shift-page-turn').click()
        p.locator('.shift-page-turn').click()
        assert 'Day 10' in p.locator('[data-history-day]').inner_text()
        shot('campaign-day10-history')
        # 2. An ended campaign: the storefront says so and the album explains it.
        p.goto(home)
        state = p.evaluate(PLAY_DAYS, {'days': 1, 'fail': True, 'keepsakes': None})
        assert state['phase'] == 'failed' and state['failure'] == 'trust', state
        p.reload()
        p.locator('#continue').wait_for()
        assert 'Ended' in p.locator('#slot-status').inner_text()
        shot('storefront-ended')
        p.locator('#progress').click()
        assert 'Campaign ended' in p.locator('#panel-body').inner_text()
        shot('album-ended')
        p.keyboard.press('Escape')
        # 3. A lean-cash standalone generated day, mid-trade, with the day ledger open.
        class_code(p, 7)
        p.goto(shop + '?entry=generated')
        p.locator('[data-maths-level]').select_option('simple')
        p.locator('[data-cash-level]').select_option('lean')
        p.locator('[data-start-generated]').click()
        ready()
        for k in range(2):
            ready()
            cents = p.evaluate("""async(k)=>{const G=await import('/customer-generator.js'),V=await import('/visit-pricing.js'),E=await import('/percentage-engine.js');
              return E.solveProblem(V.problemForVisit(G.generateDay({seed:7,maths:'simple',cashLevel:'lean'}).shift.visits[k])).answerCents;}""", k)
            p.locator('#price').fill(f"{cents // 100}.{cents % 100:02d}")
            p.locator('#price').press('Enter')
            p.wait_for_function("document.querySelector('.shop').dataset.shift==='settled'")
            p.locator('.talk-next').click()
        ready()
        p.locator('[data-preview=ledger]').click()
        assert p.locator('[data-account=available]').count() == 1
        shot('generated-lean-midtrade')
        p.locator('.object-close').click()
        # 4. Sound on with reduced motion, and the release version line.
        p.evaluate("localStorage.setItem('sunpatch.sound.v1','on:clear');localStorage.setItem('sunpatch.motion.v1','reduced')")
        p.goto(shop)
        ready()
        p.locator('[data-preview=radio]').click()
        assert p.locator('.sound-switch').get_attribute('aria-pressed') == 'true'
        assert p.locator('.motion-switch').get_attribute('aria-pressed') == 'true'
        assert p.evaluate("document.getAnimations().filter(a=>a.playState==='running').length") == 0
        if h >= 700:
            assert p.locator('.radio-settings .version').inner_text() == 'Sunpatch v1.0'
        shot('radio-sound-reduced')
        p.goto(home)
        p.locator('#settings').click()
        assert p.locator('#panel-body .version').inner_text() == 'Sunpatch v1.0'
        # No browser tap highlight on storefront or shop controls (it drew a grey box over dialogs on touch).
        assert p.evaluate("[...document.querySelectorAll('button')].every(b=>getComputedStyle(b).webkitTapHighlightColor==='rgba(0, 0, 0, 0)')"), 'storefront tap highlight'
        shot('storefront-version')
        assert not errors, errors
        ctx.close()
        print(f'PR18 final journeys (day-10 resume with keepsakes, ended campaign, lean generated mid-trade, sound+reduced motion, version line) {w}x{h} passed', flush=True)
    # 5. Very large screens keep the 1920x1080 label proportions (decision 6).
    if (1920, 1080) in sizes:
        ratios = {}
        for w, h in ((1920, 1080), (2560, 1440), (3840, 2160)):
            c = plain(viewport={'width': w, 'height': h}, reduced_motion='reduce')
            q = c.new_page()
            q.goto(home)
            q.locator('#continue').wait_for()
            ratios[w] = q.evaluate(RATIO)
            if w > 1920:
                q.screenshot(path=str(out / f'{w}x{h}-final-large-storefront.png'), animations='disabled')
                q.locator('#settings').click()
                assert q.locator('dialog[open],#panel-body').evaluate_all('(ns)=>ns.every(n=>n.scrollHeight<=n.clientHeight+1&&n.scrollWidth<=n.clientWidth+1)')
                q.screenshot(path=str(out / f'{w}x{h}-final-large-settings.png'), animations='disabled')
            c.close()
        for w in (2560, 3840):
            for a, b in zip(ratios[1920], ratios[w]):
                assert abs(a - b) / a < 0.03, ('large-screen label proportion', w, ratios)
        print('PR18 large-screen storefront proportions (2560x1440, 3840x2160) passed', flush=True)
