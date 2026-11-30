"""PR15 real storefront journeys; run inside each inherited viewport shard."""
from urllib.parse import urljoin
def run_storefront(browser,url,sizes,out):
    for w,h in sizes:
        ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=w==844,reduced_motion='reduce')
        p=ctx.new_page()
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        home=urljoin(url,'index.html')
        def shot(name):
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight'),name
            p.screenshot(path=str(out/f'{w}x{h}-storefront-{name}.png'))
        def click(sel):
            target=p.locator(sel)
            if w==844: target.tap()
            else: target.click()
        def saved(): return p.evaluate("localStorage.getItem('sunpatch.campaign.v1')")
        def back():
            p.goto(home)
            p.locator('#continue').wait_for()
        p.goto(home)
        assert p.locator('#continue').is_disabled()
        assert saved() is None
        shot('empty')
        for name in ('progress','settings','guide','training'):
            click('#'+name);assert p.locator('dialog').is_visible();shot(name)
            p.keyboard.press('Escape');assert p.locator('#'+name).evaluate('(e)=>e===document.activeElement')
            assert saved() is None
        click('#training')
        click('button:has-text("Shifts 7–12")');shot('handbook-second')
        click('button:has-text("Other practice")');shot('handbook-extra')
        p.keyboard.press('Escape')
        click('#new');p.locator('[data-start-generated]').wait_for();shot('setup')
        click('[data-start-generated]');p.locator('[data-campaign-confirm]').wait_for();shot('confirmation')
        click('[data-campaign-cancel]');assert saved() is None
        back();click('#new');click('[data-start-generated]');click('[data-campaign-confirm]')
        p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        raw=saved();assert raw
        back();assert saved()==raw;shot('saved')
        click('#progress');shot('album');p.keyboard.press('Escape')
        click('#continue');p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        assert saved()==raw;shot('resumed')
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
        other.locator('[data-preview=sign]').click()
        other.once('dialog',lambda d:d.dismiss())
        other.locator('[data-storefront]').click()
        assert 'shop.html' in other.url and saved()==raw
        other.once('dialog',lambda d:d.accept())
        other.locator('[data-storefront]').click()
        other.locator('#continue').wait_for()
        assert saved()==raw
        other.close()
        back()
        # Explicit replacement with a different deterministic seed.
        click('#new');p.locator('[data-day-seed]').fill('42');click('[data-start-generated]')
        assert saved()==raw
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
                p.wait_for_url('**/shop.html?entry=*')
                assert saved()==raw
                back()
        p.evaluate("localStorage.setItem('sunpatch.campaign.v1','broken')")
        p.reload();assert p.locator('#continue').is_disabled();shot('corrupt')
        click('#new');click('[data-start-generated]');click('[data-campaign-cancel]')
        assert saved()=='broken'
        assert not errors,errors
        ctx.close()
        for unavailable in (False,True):
            isolated=browser.new_context(viewport={'width':w,'height':h},reduced_motion='reduce')
            q=isolated.new_page()
            q.add_init_script("Storage.prototype.getItem=function(){throw new DOMException('blocked','SecurityError')}" if unavailable else "Storage.prototype.setItem=function(){throw new DOMException('quota','QuotaExceededError')}")
            q.goto(home)
            assert q.locator('#continue').is_disabled()
            assert ('Storage unavailable' if unavailable else 'No saved campaign') in q.locator('#slot-status').inner_text()
            q.locator('#new').click();q.locator('[data-day-seed]').fill('42')
            q.locator('[data-start-generated]').click();q.locator('[data-campaign-confirm]').click()
            q.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave!=='ok' && document.querySelector('.shop')?.hasAttribute('data-campaign-day')")
            q.locator('[data-preview=sign]').click()
            q.once('dialog',lambda d:d.dismiss());q.locator('[data-storefront]').click()
            assert 'shop.html' in q.url
            q.once('dialog',lambda d:d.accept());q.locator('[data-storefront]').click()
            q.locator('#continue').wait_for();assert q.locator('#continue').is_disabled()
            isolated.close()
        print(f'PR15 storefront journeys {w}x{h} passed',flush=True)
