"""PR14 real-browser journeys, using independent Fraction answer oracle supplied
by scene_check. Only genuine UI actions mutate gameplay; read replayed state for
invariants. The storage failure cases deliberately exercise browser storage."""
KEY="sunpatch.campaign.v1"
from onboarding_setup import class_code,skip_tour,open_day

def run_campaign(browser, url, sizes, out, answer, money, assert_expanded_layout):
    for width,height in sizes:
        errors=[]
        context=browser.new_context(viewport={"width":width,"height":height},reduced_motion="reduce",has_touch=width==844)
        skip_tour(context)
        p=context.new_page()
        p.on("pageerror",lambda e:errors.append(str(e)))
        def ready():
            open_day(p,tap=width==844)
            p.wait_for_function("document.querySelector('.window').dataset.phase==='ready' && !document.querySelector('.confirm').disabled")
        def phase(value):
            p.wait_for_function("(v)=>document.querySelector('.shop').dataset.shift===v",arg=value)
        def saved():
            return p.evaluate("(key)=>localStorage.getItem(key)",KEY)
        def replay():
            return p.evaluate("""async key=>{
              const {decodeSave}=await import('/campaign-save.js');
              return decodeSave(localStorage.getItem(key)).campaign;
            }""",KEY)
        def close_panel():
            if p.locator('#object-workbench').is_visible():p.locator('.object-close').click()
        def menu():
            close_panel()
            p.locator('[data-preview=rent]').click()
            if p.locator('[data-shift-menu]').count():p.locator('[data-shift-menu]').click()
            if not p.locator('[data-economy-menu]').count():p.locator('.shift-page-turn').click()
            p.locator('[data-economy-menu]').click()
            p.locator('[data-campaign-menu]').click()
        def settings():
            p.locator('[data-campaign-new]').click()
            class_code(p,42)
            p.locator('[data-maths-level]').select_option('mixed')
            p.locator('[data-cash-level]').select_option('lean')
            p.locator('[data-start-generated]').press('Enter')
        def resume(expected_phase='trading'):
            menu()
            p.locator('[data-campaign-resume]').press('Enter')
            p.wait_for_function("document.querySelector('.shop').hasAttribute('data-campaign-day')")
            phase(expected_phase)
            if expected_phase=='trading':ready()
        def assert_resume(expected_phase):
            p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
            phase(expected_phase)
            if expected_phase=='trading':ready()
        def direct_reload(expected_phase='trading'):
            # Re-enter the direct gameplay URL, then really reload it while the
            # campaign is active. The legacy route must still open practice.
            raw=saved()
            p.goto(url);ready();resume(expected_phase);assert_resume(expected_phase)
            assert saved()==raw
            p.reload();ready()
            assert p.locator('.shop').get_attribute('data-campaign-day') is None
            resume(expected_phase);assert_resume(expected_phase)
            assert saved()==raw
        def home_resume(expected_phase='trading'):
            raw=saved()
            p.goto(url.replace('shop.html','index.html'))
            assert saved()==raw
            p.locator('#continue').click()
            assert_resume(expected_phase)
            assert saved()==raw
            # Unlike direct gameplay, the explicit resume URL auto-restores.
            p.reload();assert_resume(expected_phase)
            assert saved()==raw
        def shot(name):
            p.screenshot(path=str(out/f"{width}x{height}-campaign-{name}.png"),animations="disabled")
            assert p.evaluate("document.documentElement.scrollWidth===innerWidth && document.documentElement.scrollHeight===innerHeight")
            for sel in ['.campaign-slip','.campaign-actions','.campaign-history','.campaign-accounts','.object-workbench:not([hidden])','.object-workbench:not([hidden]) .object-body','.speech p','.drawer']:
                assert p.locator(sel).evaluate_all("(ns)=>ns.every(n=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1)"),(width,height,name,sel)
            if p.locator('#object-workbench').is_visible():
                assert_expanded_layout(p,width,height,'campaign-'+name,p.locator('#price').input_value())
        def submit(n):
            p.locator('#price').fill(money(n));p.locator('#price').press('Enter')
        def current_answer():
            c=replay();return answer(c['shift']['generatedDay']['visits'][c['shift']['index']])
        try:
            p.goto(url);ready();menu();shot('entry')
            assert p.locator('[data-campaign-resume]').is_disabled()
            settings();shot('confirm');p.locator('[data-campaign-cancel]').click()
            assert saved() is None
            settings();p.locator('[data-campaign-confirm]').click();p.wait_for_function("document.querySelector('.shop').hasAttribute('data-campaign-day')");ready()
            p.wait_for_function("document.querySelector('.shop').dataset.campaignSave==='ok'")
            assert replay()['day']==1;shot('opening')
            c=replay();opening=c['shift']['cashCents'];n=current_answer()
            before=saved();submit(n+1);assert replay()['shift']['trust']==70
            once=saved();assert once!=before
            submit(n+1);assert saved()==once
            direct_reload();assert saved()==once
            home_resume();assert saved()==once
            assert p.locator('.plant-tag').inner_text()=='Trust 70%'
            assert p.locator('#price').input_value()==money(n+1);shot('mistake-reload')
            submit(n);phase('settled');settled=saved()
            assert replay()['shift']['trust']==72
            direct_reload('settled');home_resume('settled')
            assert saved()==settled and p.locator('.confirm').is_disabled()
            assert p.locator('#price').input_value()==money(n);shot('settled-reload')
            p.locator('.talk-next').click();ready()
            assert replay()['shift']['index']==1
            for i in range(1,8):
                submit(current_answer());phase('settled')
                p.locator('.talk-next').click()
                if i<7:ready()
            phase('complete')
            c=replay();closed=c['shift'];assert closed['rentPaidCents']==2500
            assert closed['trust']==86
            assert p.locator('[data-campaign-result]').inner_text()=='Rent paid · day survived'
            shot('close')
            closed_save=saved();direct_reload('complete');home_resume('complete');assert saved()==closed_save
            p.locator('.talk-next').click();shot('close-reload')
            assert p.locator('[data-campaign-next]').is_visible()
            p.locator('[data-campaign-next]').click();ready()
            c=replay();assert c['day']==2
            assert c['shift']['cashCents']==closed['cashCents']-closed['taxCents']
            assert c['shift']['trust']==closed['trust'] and c['shift']['lots']==closed['lots']
            assert c['history'][0]['taxRemittedCents']==closed['taxCents']
            assert c['shift']['taxCents']==0 and c['shift']['rentPaidCents']==0
            assert p.locator('.day-tag').inner_text()=='Day 2';shot('next-opening')
            p.locator('[data-preview=ledger]').click()
            p.locator('.shift-page-turn').click();p.locator('.shift-page-turn').click()
            p.locator('[data-history-step="-1"]').click()
            assert 'Day 1' in p.locator('[data-history-day]').inner_text()
            assert p.locator('[data-account=history-tax] b').inner_text()=='$'+money(closed['taxCents'])
            shot('history');p.locator('.shift-page-turn').click();shot('archive')
            close_panel()
            p.locator('[data-preview=rent]').click();p.locator('[data-campaign-leave]').click();ready()
            unchanged=saved()
            submit(250);phase('settled');assert saved()==unchanged
            # Training selection and one training trade leave the campaign intact.
            p.locator('[data-preview=rent]').click()
            p.locator('[data-shift-id="1"]').click();ready()
            submit(250);assert saved()==unchanged
            direct_reload();home_resume();assert saved()==unchanged
            assert p.locator('.day-tag').inner_text()=='Day 2'
            # A second tab cannot overwrite the active slot, even with valid data.
            other=context.new_page()
            try:
                other.goto(url)
                other.wait_for_function("!document.querySelector('.confirm').disabled")
                other.locator('[data-preview=rent]').click()
                other.locator('.shift-page-turn').click()
                other.locator('[data-economy-menu]').click()
                other.locator('[data-campaign-menu]').click()
                other.locator('[data-campaign-resume]').click()
                other.wait_for_function("document.querySelector('.shop').dataset.campaignSave==='conflict'")
                open_day(other)
                other.locator('#price').fill(money(current_answer()+1));other.locator('.confirm').click()
                assert saved()==unchanged
            finally:other.close()
            # Lose trust using distinct genuine wrong amounts; rent/cash stay unchanged.
            n=current_answer();trust=replay()['shift']['trust']
            for i in range(1,(trust+9)//10+1):submit(n+i)
            phase('failed');c=replay();assert c['shift']['failureReason']=='trust'
            assert c['shift']['rentPaidCents']==0
            failure_save=saved();direct_reload('failed');home_resume('failed');assert saved()==failure_save
            p.locator('.talk-next').click()
            assert 'Trust lost' in p.locator('[data-campaign-result]').inner_text()
            assert not p.locator('[data-campaign-next]').count();shot('failure')
            p.locator('[data-campaign-leave]').click();ready()
            p.evaluate("(key)=>localStorage.setItem(key,'broken save')",KEY)
            p.goto(url);ready();p.reload();ready();menu()
            assert 'unreadable' in p.locator('[data-save-status]').inner_text();shot('corrupt')
            settings();p.locator('[data-campaign-cancel]').click()
            assert saved()=='broken save'
            settings();p.locator('[data-campaign-confirm]').click();p.wait_for_function("document.querySelector('.shop').hasAttribute('data-campaign-day')");ready()
            p.wait_for_function("document.querySelector('.shop').dataset.campaignSave==='ok'")
            assert replay()['day']==1
            print(f"PASS campaign progression, direct and resume-route reload boundaries, tax, history, isolation, conflict, trust failure, recovery {width}x{height}")
            assert not errors,errors
        finally:context.close()
        # Quota failure: the player can play, but the UI must never claim saved.
        p=browser.new_page(viewport={"width":width,"height":height},reduced_motion="reduce")
        try:
            skip_tour(p)
            p.add_init_script("Storage.prototype.setItem=function(){throw new DOMException('quota','QuotaExceededError')}")
            p.goto(url);ready();menu();settings();p.locator('[data-campaign-confirm]').click();p.wait_for_function("document.querySelector('.shop').hasAttribute('data-campaign-day')");ready()
            p.wait_for_function("document.querySelector('.shop').dataset.campaignSave==='unsaved'")
            assert saved() is None
            p.locator('[data-preview=rent]').click();assert 'Not saved' in p.locator('[data-save-status]').inner_text();shot('unsaved')
            print(f"PASS campaign quota failure reports unsaved {width}x{height}")
        finally:p.close()
