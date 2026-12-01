"""PR15 real storefront journeys; run inside each inherited viewport shard."""
from urllib.parse import urljoin
from onboarding_setup import class_code,skip_tour,open_day
def run_storefront(browser,url,sizes,out):
    for w,h in sizes:
        ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=w==844,reduced_motion='reduce')
        skip_tour(ctx)
        p=ctx.new_page()
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        home=urljoin(url,'index.html')
        def shot(name):
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight'),name
            if p.locator('.storefront').count():
                assert p.locator('.storefront > button, .shelf button').evaluate_all("""ns=>ns.every(n=>{const r=n.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})"""),(w,h,name,'targets')
                assert p.locator('dialog[open],dialog[open] #panel-body').evaluate_all("(ns)=>ns.every(n=>n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1)"),(w,h,name,'panel overflow')
                assert p.locator('dialog[open] button').evaluate_all("(ns)=>ns.every(n=>n.getBoundingClientRect().height>=44)"),(w,h,name,'dialog targets')
            p.screenshot(path=str(out/f'{w}x{h}-storefront-{name}.png'),animations='disabled')
        def click(sel):
            target=p.locator(sel)
            if w==844: target.tap()
            else: target.click()
        def saved(): return p.evaluate("localStorage.getItem('sunpatch.campaign.v1')")
        def back():
            p.goto(home)
            p.locator('#continue').wait_for()
        p.goto(url)
        assert p.locator('#continue').is_disabled()
        assert saved() is None
        shot('empty')
        for name in ('progress','settings','guide','training'):
            click('#'+name);assert p.locator('dialog').is_visible();shot(name)
            if name=='settings':
                toggle=p.locator('button:has-text("Reduce motion")')
                toggle.press('Enter');assert toggle.get_attribute('aria-pressed')=='true'
                assert p.evaluate("localStorage.getItem('sunpatch.motion.v1')")=='reduced'
                shot('motion-on')
            p.keyboard.press('Escape');assert p.locator('#'+name).evaluate('(e)=>e===document.activeElement')
            assert saved() is None
        click('#training')
        click('button:has-text("Shifts 7–12")');shot('handbook-second')
        click('button:has-text("Other practice")');shot('handbook-extra')
        p.keyboard.press('Escape')
        click('#new');p.locator('[data-start-generated]').wait_for();shot('setup')
        click('[data-start-generated]');p.locator('[data-campaign-confirm]').wait_for();shot('confirmation')
        click('[data-campaign-cancel]');assert saved() is None
        back();class_code(p,41);click('#new');click('[data-start-generated]');click('[data-campaign-confirm]')
        p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        raw=saved();assert raw
        assert p.evaluate("JSON.parse(localStorage.getItem('sunpatch.campaign.v1')).settings.seed")==41
        assert p.locator('.shop').get_attribute('data-motion')=='reduced'
        back();assert saved()==raw;shot('saved')
        click('#progress');shot('album');p.keyboard.press('Escape')
        click('#continue');p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        assert saved()==raw;shot('resumed')
        # PR18A: a closed day leaves via Sprig; the open shop's sign keeps its exit.
        click('[data-preview=sprig]');p.locator('.coach-note [data-storefront]').wait_for()
        click('.coach-note [data-storefront]');p.locator('#continue').wait_for();assert saved()==raw
        click('#continue');p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        open_day(p,tap=w==844);assert saved()==raw
        click('[data-preview=sign]');p.locator('[data-storefront]').wait_for();shot('return-sign')
        click('[data-storefront]');p.locator('#continue').wait_for();assert saved()==raw;shot('returned')
        p.go_back();p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'");assert saved()==raw
        back();click('#new');click('[data-start-generated]');click('[data-campaign-cancel]');assert saved()==raw
        back()
        # Cross-tab lease: a real second storefront Continue must not write.
        click('#continue');p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        other=ctx.new_page()
        other.goto(home);other.locator('#continue').click()
        other.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='conflict'")
        assert saved()==raw
        # The resumed day has not opened yet, so leave through Sprig's closed-shop exit.
        other.locator('[data-preview=sprig]').click()
        other.once('dialog',lambda d:d.dismiss())
        other.locator('.coach-note [data-storefront]').click()
        assert 'shop.html' in other.url and saved()==raw
        other.once('dialog',lambda d:d.accept())
        other.locator('.coach-note [data-storefront]').click()
        other.locator('#continue').wait_for()
        assert saved()==raw
        other.close()
        back()
        # Explicit replacement with a different deterministic seed.
        class_code(p,42);click('#new');click('[data-start-generated]')
        assert saved()==raw
        assert 'replaces' in p.locator('.campaign-slip').inner_text()
        shot('replacement-confirmation')
        click('[data-campaign-confirm]')
        p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        replacement=saved();assert replacement!=raw
        assert p.evaluate("JSON.parse(localStorage.getItem('sunpatch.campaign.v1')).settings.seed")==42
        raw=replacement
        back()
        for page in (0,1,2):
            count=6 if page<2 else 4
            for i in range(count):
                click('#training')
                if page==1: click('button:has-text("Shifts 7–12")')
                if page==2: click('button:has-text("Other practice")')
                target=p.locator('.choices').first.locator('button').nth(i)
                if w==844:target.tap()
                else:target.click()
                intent=str(page*6+i+1) if page<2 else ('practice','economy','economy-tight','generated')[i]
                p.wait_for_url('**/shop.html?entry='+intent)
                if intent=='generated':
                    p.locator('[data-start-generated]').wait_for()
                    assert 'Plan a shop day' in p.locator('#object-title').inner_text()
                    assert p.locator('.shop').get_attribute('data-campaign-day') is None
                else:
                    p.wait_for_function("(id)=>document.querySelector('.shop')?.dataset.trainingShift===id&&!document.querySelector('.confirm').disabled",arg=intent)
                    assert p.locator('.shop').get_attribute('data-campaign-day') is None
                assert saved()==raw
                back()
        for query in ('entry=13','entry=resume&entry=new','entry=new&state=x','entry=%3Cscript%3E'):
            p.goto(urljoin(url,'shop.html?'+query))
            p.wait_for_function("document.querySelector('.shop')?.dataset.trainingShift==='practice'&&!document.querySelector('.confirm').disabled")
            assert p.locator('.shop').get_attribute('data-campaign-day') is None
            assert saved()==raw
        back()
        # An incompatible schema must be treated as unreadable without mutation.
        incompatible=p.evaluate("raw=>{const x=JSON.parse(raw);x.schema=99;const v=JSON.stringify(x);localStorage.setItem('sunpatch.campaign.v1',v);return v}",raw)
        p.reload();assert p.locator('#continue').is_disabled()
        assert 'incompatible' in p.locator('#slot-status').inner_text()
        assert saved()==incompatible
        p.evaluate("localStorage.setItem('sunpatch.campaign.v1','broken')")
        p.reload();assert p.locator('#continue').is_disabled();shot('corrupt')
        click('#new');click('[data-start-generated]');click('[data-campaign-cancel]')
        assert saved()=='broken'
        assert not errors,errors
        ctx.close()
        for unavailable in (False,True):
            isolated=browser.new_context(viewport={'width':w,'height':h},reduced_motion='reduce')
            skip_tour(isolated)
            q=isolated.new_page()
            q.add_init_script("Storage.prototype.getItem=function(){throw new DOMException('blocked','SecurityError')}" if unavailable else "Storage.prototype.setItem=function(){throw new DOMException('quota','QuotaExceededError')}")
            q.goto(home)
            assert q.locator('#continue').is_disabled()
            assert ('Storage unavailable' if unavailable else 'No saved campaign') in q.locator('#slot-status').inner_text()
            q.locator('#new').click()  # storage cannot hold a class code here; the seed is random
            q.locator('[data-start-generated]').click();q.locator('[data-campaign-confirm]').click()
            expected='unavailable' if unavailable else 'unsaved'
            q.wait_for_function("(s)=>document.querySelector('.shop')?.dataset.campaignSave===s",arg=expected)
            if not unavailable:assert q.evaluate("localStorage.getItem('sunpatch.campaign.v1')") is None
            open_day(q)
            q.locator('[data-preview=sign]').click()
            q.screenshot(path=str(out/f'{w}x{h}-storefront-{expected}-sign.png'),animations='disabled')
            q.once('dialog',lambda d:d.dismiss());q.locator('[data-storefront]').click()
            assert 'shop.html' in q.url
            q.once('dialog',lambda d:d.accept());q.locator('[data-storefront]').click()
            q.locator('#continue').wait_for();assert q.locator('#continue').is_disabled()
            isolated.close()
        print(f'PR15 storefront journeys (root, exact destinations, motion, malformed routes, incompatible slot, safety) {w}x{h} passed',flush=True)
