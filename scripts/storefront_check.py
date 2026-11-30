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
        print(f'PR15 storefront journeys {w}x{h} passed',flush=True)
