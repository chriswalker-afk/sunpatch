"""PR16 rewards and cosmetics journeys; run inside each inherited viewport shard.

Stars and the first keepsakes are earned only through real play. Further unlock
states come from a validated progress record written to storage before load
(never by URL). Cosmetics must not move or restyle any task control."""
from urllib.parse import urljoin
from onboarding_setup import class_code,skip_tour,open_day
PKEY='sunpatch.progress.v1'
CKEY='sunpatch.campaign.v1'
SHIFT1=['2.40','7.50','4.80','8.80','10.00','3.30']
SHIFT2=['2.50','18.00','4.20','1.75','27.00','2.80']
SET_A={'sign':'sage-enamel','shell':'moss-shell','calculator':'reclaimed-timber','window':'sunflowers'}
SET_B={'sign':'terracotta','shell':'brass-shell','calculator':'solar-cream','window':'heritage-tomatoes'}
GEOMETRY="""()=>Object.fromEntries(['.calculator','.register','.keys','.calc-screen','[data-preview=sprig]','.brand','[data-preview=sign]','.window','[data-preview=trust]'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [s,[r.x,r.y,r.width,r.height].map(n=>Math.round(n*2)/2)];}))"""
STYLES="""()=>{const k=getComputedStyle(document.querySelector('.keys button')),d=getComputedStyle(document.querySelector('.calc-screen')),t=getComputedStyle(document.querySelector('.register-display')),o=getComputedStyle(document.querySelector('.open-sign'));
  return {key:[k.color,k.backgroundImage,k.fontSize],screen:[d.color,d.backgroundImage,d.backgroundColor],till:[t.backgroundImage,t.backgroundColor],sign:[o.color,o.backgroundImage,o.backgroundColor]};}"""
FIXTURE="""async()=>{const m=await import('/progress.js');let r=m.emptyProgress();
  for(const id of m.SHIFT_IDS)r=m.awardShift(r,{shiftId:id,phase:'complete',completed:6,visits:6,firstAttemptCorrect:6}).record;
  r=m.awardCampaign(r,{phase:'complete',saved:'ok',daysSurvived:10,trust:95}).record;
  const raw=m.encodeProgress(r);localStorage.setItem('sunpatch.progress.v1',raw);return raw;}"""

def run_progress(browser,url,sizes,out,answer,money):
    for w,h in sizes:
        ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=w==844,reduced_motion='reduce')
        skip_tour(ctx)
        p=ctx.new_page()
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        home=urljoin(url,'index.html');shop=urljoin(url,'shop.html')
        def stored(key=PKEY):return p.evaluate('(k)=>localStorage.getItem(k)',key)
        def record():return p.evaluate('(k)=>JSON.parse(localStorage.getItem(k))',PKEY)
        def no_scroll(page=p):
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight'),(w,h,'page scroll')
        def panel_fits(name):
            if p.locator('#object-workbench').is_visible():
                assert p.locator('#object-workbench,#object-workbench .object-body,.ledger-spread,.campaign-slip').evaluate_all('(ns)=>ns.every(n=>n.scrollHeight<=n.clientHeight+1&&n.scrollWidth<=n.clientWidth+1)'),(w,h,name,'workbench overflow')
            if p.locator('dialog[open]').count():
                assert p.locator('dialog[open],dialog[open] #panel-body').evaluate_all('(ns)=>ns.every(n=>n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1)'),(w,h,name,'panel overflow')
                assert p.locator('dialog[open] button').evaluate_all('(ns)=>ns.every(n=>{const r=n.getBoundingClientRect();return r.height>=44&&r.width>=44})'),(w,h,name,'dialog targets')
        def shot(name):
            no_scroll();panel_fits(name)
            p.screenshot(path=str(out/f'{w}x{h}-rewards-{name}.png'),animations='disabled')
        def click(target):
            loc=p.locator(target) if isinstance(target,str) else target
            if w==844:loc.tap()
            else:loc.click()
        def ready():
            open_day(p,tap=w==844)
            p.wait_for_function("document.querySelector('.window').dataset.phase==='ready'&&!document.querySelector('.confirm').disabled")
        def phase(v):p.wait_for_function('(v)=>document.querySelector(".shop").dataset.shift===v',arg=v)
        def play(shift,answers,mistakes):
            p.goto(shop+'?entry='+shift)
            p.wait_for_function("(id)=>document.querySelector('.shop')?.dataset.trainingShift===id&&!document.querySelector('.confirm').disabled",arg=shift)
            for j,a in enumerate(answers):
                ready()
                if j<mistakes:
                    p.locator('#price').fill('0.01');click('.confirm');phase('trading')
                p.locator('#price').fill(a);click('.confirm');phase('settled')
                click('.talk-next')
            phase('complete')
            assert p.locator('#object-workbench').get_attribute('data-kind')=='ledger'
        def open_album(page_name=None):
            click('#progress');p.locator('dialog[open]').wait_for()
            if page_name:
                target=p.locator('.pager button',has_text=page_name)
                if w==844:target.tap()
                else:target.press('Enter')
        def close_dialog():
            p.keyboard.press('Escape');assert p.locator('dialog[open]').count()==0
        # Baseline task-control geometry and styles with no progress record.
        p.goto(shop);ready()
        assert stored() is None and p.evaluate('Object.keys(document.documentElement.dataset).filter(k=>k.startsWith("keepsake")).length')==0
        base_geometry=p.evaluate(GEOMETRY);base_styles=p.evaluate(STYLES)
        # Real play: two corrected mistakes -> two stars; perfect replay -> three; poor replay keeps three.
        play('1',SHIFT1,2)
        assert p.locator('.ledger-stars').get_attribute('data-stars')=='2'
        assert p.locator('[data-keepsake-note]').count()==0
        r=record();assert r['stars']['1']==2 and r['unlocks']==[]
        assert stored(CKEY) is None
        ledger_geometry=p.evaluate(GEOMETRY)
        shot('ledger-two-stars')
        play('1',SHIFT1,0);assert p.locator('.ledger-stars').get_attribute('data-stars')=='3';assert record()['stars']['1']==3
        before=stored()
        play('1',SHIFT1,3);assert p.locator('.ledger-stars').get_attribute('data-stars')=='1'
        assert record()['stars']['1']==3 and stored()==before,'replay must never lower stars'
        # Six stars earns the first keepsake: ledger line plus one Sprig beat, no modal.
        play('2',SHIFT2,0)
        # Compact ledgers show a short line; the name is announced by Sprig and shown in the album.
        assert ('New keepsake!' if h<=440 else 'Sage enamel') in p.locator('[data-keepsake-note]').inner_text()
        tag=p.locator('[data-preview=sprig] .coach-tag');assert tag.is_visible() and tag.inner_text()=='New keepsake!'
        assert 'Sage enamel' in p.locator('#coach-live').inner_text()
        assert record()['unlocks']==['sage-enamel'] and record()['equipped']['sign']=='default'
        assert p.evaluate(GEOMETRY)==ledger_geometry,'unlock beat must not move task controls'
        shot('unlock')
        # Storefront: new-keepsake marker, handbook stars, album pages, equip and focus return.
        p.goto(home);p.locator('#continue').wait_for()
        assert p.locator('#album-new').is_visible();assert 'new keepsake' in p.locator('#progress').get_attribute('aria-label')
        shot('storefront-new')
        click('#training')
        labels=p.locator('.choices').first.locator('button').evaluate_all('(ns)=>ns.map(n=>n.getAttribute("aria-label"))')
        assert labels[0].endswith('3 of 3 stars') and labels[1].endswith('3 of 3 stars') and labels[2].endswith('0 of 3 stars'),labels
        assert '★★★' in p.locator('.choices').first.locator('button').first.inner_text()
        shot('handbook-stars');close_dialog()
        open_album();assert not p.locator('#album-new').is_visible();shot('album-campaign')
        target=p.locator('.pager button',has_text='Training stars')
        if w==844:target.tap()
        else:target.press('Enter')
        assert p.locator('.star-grid li').count()==12;assert p.locator('.star-grid li').first.get_attribute('aria-label')=='Shift 1, 3 of 3 stars'
        shot('album-stars')
        target=p.locator('.pager button',has_text='Keepsakes')
        if w==844:target.tap()
        else:target.press('Enter')
        assert p.locator('.keepsake-grid li[data-state=locked]').count()==7
        assert p.locator('[data-keepsake=sage-enamel]').get_attribute('data-state')=='unlocked'
        assert 'Locked' not in p.locator('[data-keepsake=sage-enamel]').inner_text()
        shot('album-keepsakes')
        equip=p.locator('[data-keepsake=sage-enamel] button');click(equip)
        assert p.locator('[data-keepsake=sage-enamel] button').get_attribute('aria-pressed')=='true'
        assert p.locator('[data-keepsake=sage-enamel] button').evaluate('(n)=>n===document.activeElement')
        assert p.evaluate('document.documentElement.dataset.keepsakeSign')=='sage-enamel'
        assert record()['equipped']['sign']=='sage-enamel'
        shot('album-equipped');close_dialog()
        assert p.locator('#progress').evaluate('(n)=>n===document.activeElement'),'focus returns to the album'
        shot('storefront-sage')
        p.reload();p.locator('#continue').wait_for();assert p.evaluate('document.documentElement.dataset.keepsakeSign')=='sage-enamel'
        # Equip persists into the shop; another tab's change applies live there.
        other=ctx.new_page();other.goto(shop)
        other.wait_for_function("document.documentElement.dataset.keepsakeSign==='sage-enamel'")
        open_album('Keepsakes');click('[data-keepsake=sage-enamel] button')
        assert record()['equipped']['sign']=='default'
        other.wait_for_function("!('keepsakeSign' in document.documentElement.dataset)")
        other.close();close_dialog()
        # Validated fixture: every keepsake unlocked; equip whole sets through the album UI.
        assert stored(CKEY) is None
        p.evaluate(FIXTURE);p.reload();p.locator('#continue').wait_for()
        for name,keepsakes in (('a',SET_A),('b',SET_B)):
            open_album('Keepsakes')
            assert p.locator('.keepsake-grid li[data-state=unlocked]').count()==8
            for slot,kid in keepsakes.items():
                button=p.locator(f'[data-keepsake={kid}] button')
                if button.get_attribute('aria-pressed')!='true':click(button)
                assert record()['equipped'][slot]==kid
            shot(f'album-set-{name}');close_dialog();shot(f'storefront-set-{name}')
            assert p.locator('.window use').evaluate_all('(ns)=>ns.map(n=>n.getAttribute("href"))')==['assets/keepsakes.svg#'+('sunflower-pot' if name=='a' else 'tomato-pot')]*3
            click('#guide');shot(f'guide-set-{name}');close_dialog()
            p.goto(shop);ready()
            dataset=p.evaluate('({...document.documentElement.dataset})')
            assert dataset['keepsakeSign']==keepsakes['sign'] and dataset['keepsakeCalculator']==keepsakes['calculator'] and dataset['keepsakeShell']==keepsakes['shell']
            assert keepsakes['shell'].split('-')[0] in p.locator('[data-preview=sprig] .art use').get_attribute('href')
            assert p.evaluate(GEOMETRY)==base_geometry,(w,h,name,'cosmetics moved a task control')
            assert p.evaluate(STYLES)==base_styles,(w,h,name,'cosmetics restyled keys, display, till or status sign')
            shot(f'shop-set-{name}')
            p.locator('[data-preview=sprig]').click();p.locator('.coach-note').wait_for()
            assert keepsakes['shell'].split('-')[0] in p.locator('.coach-message use').get_attribute('href')
            shot(f'sprig-set-{name}');p.locator('.object-close').click()
            p.goto(home);p.locator('#continue').wait_for()
        # A new campaign keeps keepsakes, and a real paid close at high trust earns a campaign keepsake.
        p.evaluate("async()=>{const m=await import('/progress.js');let r=m.emptyProgress();for(const id of ['1','2'])r=m.awardShift(r,{shiftId:id,phase:'complete',completed:6,visits:6,firstAttemptCorrect:6}).record;r=m.equip(r,'sign','sage-enamel');localStorage.setItem('sunpatch.progress.v1',m.encodeProgress(r));}")
        p.reload();p.locator('#continue').wait_for()
        kept=stored()
        click('#new');class_code(p,42)
        p.locator('[data-maths-level]').select_option('mixed');p.locator('[data-cash-level]').select_option('lean')
        click('[data-start-generated]');click('[data-campaign-confirm]')
        p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        assert stored()==kept,'starting a campaign must not touch progress'
        def current():
            return p.evaluate("""async key=>{const {decodeSave}=await import('/campaign-save.js');const c=decodeSave(localStorage.getItem(key)).campaign;return c.shift.generatedDay.visits[c.shift.index];}""",CKEY)
        for i in range(8):
            ready();p.locator('#price').fill(money(answer(current())));p.locator('#price').press('Enter');phase('settled')
            click('.talk-next')
        phase('complete')
        p.wait_for_function("document.querySelector('.shop').dataset.progressSave==='ok'")
        assert ('New keepsake!' if h<=440 else 'Sunflowers') in p.locator('[data-keepsake-note]').inner_text()
        assert 'Sunflowers' in p.locator('#coach-live').inner_text()
        assert record()['unlocks']==['sage-enamel','sunflowers'] and record()['equipped']['sign']=='sage-enamel'
        assert p.locator('[data-preview=trust]').get_attribute('aria-label')=='Community plant, trust 96 percent'
        shot('campaign-unlock')
        campaign_raw=stored(CKEY)
        # Corrupt progress: explained, never overwritten by play, cleared only by explicit confirmation.
        p.evaluate("localStorage.setItem('sunpatch.progress.v1','broken')")
        play('3',['2.82','9.90','9.40','13.50','16.20','4.05'],0)
        assert stored()=='broken' and p.locator('[data-keepsake-note]').count()==0
        p.goto(home);p.locator('#continue').wait_for();assert not p.evaluate("'keepsakeSign' in document.documentElement.dataset")
        open_album('Training stars');assert 'couldn’t be read' in p.locator('.progress-note').inner_text();shot('album-invalid')
        click('.clear-progress');assert 'Your campaign is not affected' in p.locator('#panel-body').inner_text();shot('album-clear-confirm')
        click('[data-clear-cancel]');assert stored()=='broken'
        click('.clear-progress');click('[data-clear-confirm]');assert stored() is None
        assert stored(CKEY)==campaign_raw,'clearing keepsakes must not touch the campaign'
        close_dialog()
        assert not errors,errors
        ctx.close()
        # Unavailable storage: explained, no errors, nothing written.
        off=browser.new_context(viewport={'width':w,'height':h},reduced_motion='reduce')
        q=off.new_page();q_errors=[];q.on('pageerror',lambda e:q_errors.append(str(e)))
        q.add_init_script("Storage.prototype.getItem=function(){throw new DOMException('blocked','SecurityError')}")
        q.goto(home);q.locator('#progress').click();q.locator('.pager button',has_text='Keepsakes').click()
        assert 'Not saved' in q.locator('.progress-note').inner_text()
        assert q.locator('.keepsake-grid li[data-state=locked]').count()==8
        no_scroll(q)
        q.screenshot(path=str(out/f'{w}x{h}-rewards-album-unavailable.png'),animations='disabled')
        assert not q_errors,q_errors
        off.close()
        print(f'PR16 rewards journeys (real stars, replay best, unlock beat, album, equip, cross-tab, campaign keepsake, corrupt/clear, unavailable, fixed task geometry) {w}x{h} passed',flush=True)
