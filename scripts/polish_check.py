"""PR17 polish journeys and audits; run inside each inherited viewport shard.

Sound is checked with a recording AudioContext stub (no real audio in CI).
Accessibility uses the pinned axe-core dev dependency, injected only here.
Gates: zero serious/critical axe violations, instructional text thresholds
(16px at heights of 700px or more, 14px below: owner decision 5), 44px targets
on new and reworked controls, no page scroll, and the carried polish notes."""
import json
from onboarding_setup import class_code,skip_tour,open_day
from pathlib import Path
from urllib.parse import urljoin
ROOT=Path(__file__).resolve().parents[1]
AXE=(ROOT/'node_modules'/'axe-core'/'axe.min.js').read_text()
SOUND='sunpatch.sound.v1'
SHIFT1=['2.40','7.50','4.80','8.80','10.00','3.30']
ECONOMY=['2.50','66.00','33.00','66.00','18.00','20.00']
STUB="""(()=>{window.__cues=[];class Ctx{constructor(){this.state='running';this.currentTime=0;this.destination={};}resume(){return Promise.resolve();}
createGain(){const dest=this.destination;return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(t){if(t===dest)window.__cues.push({f:[]});}};}
createOscillator(){return {type:'',frequency:{setValueAtTime(f){const c=window.__cues[window.__cues.length-1];if(c)c.f.push(f);}},connect(){},start(){},stop(){}};}}
window.AudioContext=Ctx;window.webkitAudioContext=Ctx;})()"""
CUE_NAMES="""async()=>{const {CUES}=await import('/sound.js');const by=new Map(Object.entries(CUES).map(([k,t])=>[t[0][0],k]));return window.__cues.map(c=>by.get(c.f[0])||'?');}"""
INSTRUCTIONAL={'dialogue':'#customer-line','till feedback':'#receipt-status,#price-label','item condition':'.item-ticket .condition',
 'coach line':'.coach-message p,.coach-formula,.coach-actions button','working':'.working-note p,.successive-correction','price guide':'.rule-list dt,.rule-list dd',
 'slips':'.campaign-slip p,.campaign-slip small,.campaign-slip button,.generated-slip label,.generated-slip button,.generated-slip select,.generated-slip input',
 'radio':'.radio-settings button,.radio-status','storefront panel':'#panel-body p,#panel-body button,#panel-body li'}
LABELS='.stock-tag,.plant-tag,.day-tag,.robot-plate,.till-brand,.brand small,.ledger-page small,.coach-message small,.shelf button span,.door small,.key span,.slot-name'
MIN_FONT="""(groups)=>{const r={};for(const [g,sel] of Object.entries(groups)){let min=99,txt='';for(const n of document.querySelectorAll(sel)){const rc=n.getBoundingClientRect(),cs=getComputedStyle(n);
 if(!rc.width||!rc.height||cs.visibility==='hidden'||!(n.innerText||n.value||'').trim())continue;const f=parseFloat(cs.fontSize);if(f<min){min=f;txt=(n.innerText||n.value).trim().slice(0,20);}}if(min<99)r[g]=[min,txt];}return r}"""
TASK_GEOMETRY="""()=>Object.fromEntries(['.calculator','.register','.keys','.calc-screen','#price','.confirm','.talk-next','.item-ticket','[data-preview=trust]','[data-preview=sprig]'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [s,[r.x,r.y,r.width,r.height].map(n=>Math.round(n))];}))"""
SELECT_FIT="""()=>[...document.querySelectorAll('select')].filter(s=>s.getBoundingClientRect().width).filter(s=>{const cs=getComputedStyle(s),c=document.createElement('canvas').getContext('2d');c.font=cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily;
 const need=Math.max(...[...s.options].map(o=>c.measureText(o.text).width))+parseFloat(cs.paddingLeft)+(cs.appearance==='none'?parseFloat(cs.paddingRight):22);return need>s.clientWidth+.5}).map(s=>s.outerHTML.slice(0,60))"""
TIP_OVERLAP="""()=>{const layer=document.getElementById('scene-hint');
 const tips=layer&&document.querySelector('.shop[data-hint-layer]')?(layer.hidden?[]:[[layer,document.querySelector(`.prop[data-preview="${layer.dataset.for}"]`)]])
  :[...document.querySelectorAll('.prop-tip')].filter(t=>getComputedStyle(t).visibility==='visible'&&+getComputedStyle(t).opacity>0).map(t=>[t,t.closest('.prop')]);
 const hit=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
 return tips.flatMap(([t,own])=>{const r=t.getBoundingClientRect();return [...document.querySelectorAll('.prop')].filter(p=>p!==own&&hit(r,p.getBoundingClientRect())).map(p=>own?.dataset.preview+' tip covers '+p.dataset.preview);});}"""

def run_polish(browser,url,sizes,out,answer,money):
    new_context=getattr(browser,'_plain_new_context',browser.new_context)
    home=urljoin(url,'index.html');shop=urljoin(url,'shop.html')
    for w,h in sizes:
        threshold=16 if h>=700 else 14
        ctx=new_context(viewport={'width':w,'height':h},has_touch=w==844,reduced_motion='reduce')
        ctx.add_init_script(STUB)
        skip_tour(ctx)
        p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        def ready(page=p):open_day(page);page.wait_for_function("document.querySelector('.window').dataset.phase==='ready'&&!document.querySelector('.confirm').disabled")
        def phase(v,page=p):page.wait_for_function('(v)=>document.querySelector(".shop").dataset.shift===v',arg=v)
        def no_scroll(page=p):assert page.evaluate('document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight'),(w,h,'page scroll')
        def shot(name,page=p):no_scroll(page);page.screenshot(path=str(out/f'{w}x{h}-polish-{name}.png'),animations='disabled')
        def cues():return p.evaluate(CUE_NAMES)
        def clear_cues():p.evaluate('window.__cues.length=0')
        def axe(name,page=p,rules=None):
            if not page.evaluate('!!window.axe'):page.add_script_tag(content=AXE)
            opts={'resultTypes':['violations','incomplete']}
            if rules:opts['runOnly']=rules
            r=page.evaluate("async(o)=>{const r=await axe.run(document,o);return {v:r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,t:v.nodes[0].target.join(' ')})),i:r.incomplete.length}}",opts)
            bad=[v for v in r['v'] if v['impact'] in ('serious','critical')]
            assert not bad,(w,h,name,bad)
            moderate=[v for v in r['v'] if v['impact'] not in ('serious','critical')]
            if moderate:print('AXE_MODERATE',f'{w}x{h}',name,json.dumps(moderate),flush=True)
            return r
        inventory={}
        def measure(page=p):
            for g,v in page.evaluate(MIN_FONT,INSTRUCTIONAL).items():
                if g not in inventory or v[0]<inventory[g][0]:inventory[g]=v
        # --- Sound: off by default, real economy day with a recording stub ---
        p.goto(shop+'?entry=economy');ready()
        assert p.evaluate('(k)=>localStorage.getItem(k)',SOUND) is None
        p.locator('#price').fill(ECONOMY[0]);p.locator('#price').press('Enter');phase('settled')
        assert cues()==[],'sound must be off by default'
        p.locator('[data-preview=radio]').click()
        switch=p.locator('.sound-switch');assert switch.get_attribute('aria-pressed')=='false'
        assert all(b['height']>=44 for b in [p.locator(s).bounding_box() for s in ['.sound-switch','.volume-key >> nth=0','.motion-switch']])
        assert p.locator('.radio-settings button').evaluate_all("(ns)=>ns.every(n=>n.scrollWidth<=n.clientWidth+1)"),(w,h,'radio key text clipped')
        assert p.locator('#object-workbench').evaluate("(n)=>[n,...n.querySelectorAll('*:not(.sr-only)')].every(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1)"),(w,h,'radio overflow')
        switch.press('Enter');assert p.locator('.sound-switch').get_attribute('aria-pressed')=='true'
        assert p.evaluate('(k)=>localStorage.getItem(k)',SOUND)=='on:medium'
        p.locator('[data-volume=quiet]').click();assert p.evaluate('(k)=>localStorage.getItem(k)',SOUND)=='on:quiet'
        assert p.evaluate("document.documentElement.dataset.sound")=='quiet'
        measure();axe('shop-radio-on');shot('radio-on');p.locator('.object-close').click()
        directions=p.evaluate("async()=>{const m=await import('/economy-demo.js');const s=Object.values(m).flat().find(x=>x&&x.id==='economy');return s.visits.map(v=>v.item.direction)}")
        clear_cues()
        expected=[]
        for i,a in enumerate(ECONOMY[1:],start=1):
            # Pace like a person: the limiter rightly drops bursts faster than 400 ms.
            p.wait_for_timeout(450);p.locator('.talk-next').click();ready();expected.append('bell');p.wait_for_timeout(450)
            if i==1:
                p.locator('#price').fill('999.00');p.locator('#price').press('Enter');expected+=['confirm','mistake']
                p.wait_for_timeout(450)
            p.locator('#price').fill(a);p.locator('#price').press('Enter');phase('settled')
            expected+=['confirm','correct','paper' if directions[i]=='record' else 'coin']
        p.wait_for_timeout(450);p.locator('.talk-next').click();phase('complete');expected.append('close')
        got=[c for c in cues() if not c.startswith('plant-')]
        assert got==expected,(w,h,got,expected)
        assert 'record' in directions and set(directions)>={'buy','sell','return','record'},directions
        record_index=[i for i,c in enumerate(cues()) if c=='paper']
        assert record_index and all(cues()[i+1:i+2]!=['coin'] for i in record_index)
        assert p.evaluate("JSON.parse(localStorage.getItem('sunpatch.completions.v1')).done")==['economy']
        # Hidden tab: nothing plays.
        p.evaluate("Object.defineProperty(document,'visibilityState',{get:()=>'hidden',configurable:true})")
        clear_cues();p.goto(shop+'?entry=economy');ready()
        p.evaluate("Object.defineProperty(document,'visibilityState',{get:()=>'hidden',configurable:true})")
        p.locator('#price').fill(ECONOMY[0]);p.locator('#price').press('Enter');phase('settled')
        assert cues()==[],'hidden tab must stay silent'
        # Keepsake cue after a real unlock: 5 stars stored, then a perfect Shift 1.
        p.evaluate("async()=>{const m=await import('/progress.js');let r=m.emptyProgress();for(const id of ['2','3','4','5','6'])r=m.awardShift(r,{shiftId:id,phase:'complete',completed:6,visits:6,firstAttemptCorrect:0}).record;localStorage.setItem('sunpatch.progress.v1',m.encodeProgress(r));}")
        p.goto(shop+'?entry=1')
        p.wait_for_function("document.querySelector('.shop')?.dataset.trainingShift==='1'&&!document.querySelector('.confirm').disabled")
        for a in SHIFT1:
            ready();p.locator('#price').fill(a);p.locator('#price').press('Enter');phase('settled');p.wait_for_timeout(450);clear_cues();p.locator('.talk-next').click()
        phase('complete');p.wait_for_function("document.querySelector('.shop').dataset.keepsakeNews==='true'")
        assert cues()==['close','keepsake'],(w,h,cues(),p.evaluate("[document.querySelector('.shop').dataset.progressSave,document.querySelector('.shop').dataset.keepsakeNews,localStorage.getItem('sunpatch.progress.v1')]"))
        # Shared setting across storefront and another tab.
        p.goto(home);p.locator('#continue').wait_for();p.click('#settings')
        assert p.locator('.sound-switch').get_attribute('aria-pressed')=='true' and p.locator('[data-volume=quiet]').get_attribute('aria-pressed')=='true'
        other=ctx.new_page();other.goto(shop);other.wait_for_function("document.documentElement.dataset.sound==='quiet'")
        p.locator('.sound-switch').click();other.wait_for_function("!('sound' in document.documentElement.dataset)")
        other.close();measure();shot('storefront-radio');p.keyboard.press('Escape')
        # Completion ticks (option C): shown on the handbook's third page only.
        p.click('#training');p.locator('button:has-text("Other practice")').click()
        tick=p.locator('[data-completion=economy]')
        assert '✓' in tick.inner_text() and tick.evaluate("(n)=>n.querySelector('.sr-only').textContent")==', completed'
        assert p.locator('[data-completion=practice] .tick').count()==0
        measure();axe('storefront-handbook-ticks');shot('handbook-ticks');p.keyboard.press('Escape')
        # --- Carried note 1: no hint covers a task label after reload or resume ---
        p.goto(shop+'?entry=new');p.locator('[data-start-generated]').wait_for();class_code(p,42)
        p.locator('[data-start-generated]').click();p.locator('[data-campaign-confirm]').click()
        p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'")
        p.goto(home);p.locator('#continue').click();p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'");ready()
        p.mouse.move(1,1);assert p.evaluate(TIP_OVERLAP)==[],(w,h,p.evaluate(TIP_OVERLAP))
        p.reload();ready();p.mouse.move(1,1);assert p.evaluate(TIP_OVERLAP)==[]
        shot('resume-no-hint')
        # Keyboard focus still shows the hint for the focused object.
        p.locator('#price').focus();p.keyboard.press('Shift+Tab')
        focused=p.evaluate("document.activeElement.closest('.prop')?.dataset.preview||''")
        if focused:
            assert p.evaluate("getComputedStyle(document.activeElement.closest('.prop').querySelector('.prop-tip')||document.body).visibility")=='visible'
            p.wait_for_function("(id)=>!document.getElementById('scene-hint').hidden&&document.getElementById('scene-hint').dataset.for===id",arg=focused)
        # --- Carried note 2: campaign and planning slips (text, targets, fit) ---
        def slip(name):
            assert p.locator('#object-workbench').evaluate("(n)=>[n,...n.querySelectorAll('*:not(.sr-only)')].every(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1)"),(w,h,name,'slip overflow')
            small=p.locator('.campaign-slip p,.campaign-slip small,.campaign-slip button,.generated-slip label,.generated-slip button,.generated-slip select,.generated-slip input').evaluate_all("(ns,t)=>ns.filter(n=>n.getBoundingClientRect().width&&getComputedStyle(n).visibility!=='hidden').filter(n=>parseFloat(getComputedStyle(n).fontSize)<t-.01||(['BUTTON','SELECT','INPUT'].includes(n.tagName)&&n.getBoundingClientRect().height<44)).map(n=>n.tagName+':'+(n.innerText||n.value).slice(0,16))",threshold)
            assert not small,(w,h,name,small)
            assert p.evaluate(SELECT_FIT)==[],(w,h,name,'select value clipped',p.evaluate(SELECT_FIT))
            measure();axe('slip-'+name);shot('slip-'+name)
        p.locator('[data-preview=rent]').click();slip('status-open')
        p.locator('[data-campaign-menu]').click();slip('menu')
        p.locator('[data-campaign-new]').click();p.locator('[data-start-generated]').wait_for();slip('plan')
        p.locator('[data-start-generated]').click();p.locator('[data-campaign-confirm]').wait_for();slip('confirm')
        p.locator('[data-campaign-cancel]').click()
        # Close a real campaign day with the keyboard only (no pointer actions).
        p.goto(shop+'?entry=resume');p.wait_for_function("document.querySelector('.shop')?.dataset.campaignSave==='ok'");ready()
        def tab_to(pred,limit=90):
            for _ in range(limit):
                p.keyboard.press('Tab')
                if p.evaluate(pred):
                    # Focus not obscured: the focused control is the topmost element at its centre.
                    assert p.evaluate("(()=>{const e=document.activeElement,r=e.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return true;const t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !t||e.contains(t)||t.contains(e)})()"),(w,h,'focus obscured',p.evaluate('document.activeElement.outerHTML.slice(0,80)'))
                    return
            raise AssertionError((w,h,'not reachable by Tab',pred))
        current="""async()=>{const {decodeSave}=await import('/campaign-save.js');const c=decodeSave(localStorage.getItem('sunpatch.campaign.v1')).campaign;return c.shift.generatedDay.visits[c.shift.index];}"""
        for i in range(8):
            ready();tab_to("document.activeElement.id==='price'")
            p.keyboard.press('Control+A');p.keyboard.type(money(answer(p.evaluate(current))));p.keyboard.press('Enter');phase('settled')
            tab_to("document.activeElement.classList.contains('talk-next')");p.keyboard.press('Enter')
        phase('complete');p.locator('[data-campaign-next]').wait_for()
        slip('status-closed')
        # Keyboard-only training shift with one correction.
        p.goto(shop+'?entry=1');p.wait_for_function("document.querySelector('.shop')?.dataset.trainingShift==='1'&&!document.querySelector('.confirm').disabled")
        for j,a in enumerate(SHIFT1):
            ready();tab_to("document.activeElement.id==='price'")
            if j==0:
                p.keyboard.type('0.01');p.keyboard.press('Enter');phase('trading')
                assert p.locator('#price').evaluate('(n)=>n===document.activeElement')
                measure();axe('correction');shot('keyboard-correction')
                p.keyboard.press('Control+A')
            p.keyboard.type(a);p.keyboard.press('Enter');phase('settled')
            tab_to("document.activeElement.classList.contains('talk-next')");p.keyboard.press('Enter')
        phase('complete');measure()
        # Keyboard-only settings change and album equip on the storefront.
        p.goto(home);p.locator('#continue').wait_for()
        tab_to("document.activeElement.id==='settings'");p.keyboard.press('Enter')
        tab_to("document.activeElement.classList.contains('sound-switch')");p.keyboard.press('Enter')
        assert p.evaluate('(k)=>localStorage.getItem(k)',SOUND).startswith('on:');p.keyboard.press('Escape')
        assert p.evaluate("document.activeElement.id")=='settings'
        tab_to("document.activeElement.id==='progress'");p.keyboard.press('Enter')
        tab_to("document.activeElement.textContent==='Keepsakes'");p.keyboard.press('Enter')
        tab_to("document.activeElement.closest('[data-keepsake]')?.dataset.keepsake==='sage-enamel'");p.keyboard.press('Enter')
        assert p.evaluate("document.documentElement.dataset.keepsakeSign")=='sage-enamel'
        # --- Carried note 3: locked-keepsake captions use at most two lines ---
        p.evaluate("async()=>{localStorage.removeItem('sunpatch.progress.v1')}");p.keyboard.press('Escape');p.reload()
        p.click('#progress');p.locator('.pager button',has_text='Keepsakes').click()
        lines=p.locator('.keepsake-grid .earn').evaluate_all("(ns)=>ns.map(e=>Math.round(e.getBoundingClientRect().height/(parseFloat(getComputedStyle(e).lineHeight)||parseFloat(getComputedStyle(e).fontSize)*1.2)))")
        assert len(lines)==8 and max(lines)<=2,(w,h,lines)
        measure();axe('album-keepsakes');shot('album-captions');p.keyboard.press('Escape')
        # --- Contrast with every keepsake set equipped, storefront and shop ---
        for name,keepsakes in (('a',{'sign':'sage-enamel','shell':'moss-shell','calculator':'reclaimed-timber','window':'sunflowers'}),('b',{'sign':'terracotta','shell':'brass-shell','calculator':'solar-cream','window':'heritage-tomatoes'})):
            p.evaluate("""async(eq)=>{const m=await import('/progress.js');let r=m.emptyProgress();for(const id of m.SHIFT_IDS)r=m.awardShift(r,{shiftId:id,phase:'complete',completed:6,visits:6,firstAttemptCorrect:6}).record;r=m.awardCampaign(r,{phase:'complete',saved:'ok',daysSurvived:10,trust:95}).record;for(const [s,id] of Object.entries(eq))r=m.equip(r,s,id);localStorage.setItem('sunpatch.progress.v1',m.encodeProgress(r));}""",keepsakes)
            p.goto(home);p.locator('#continue').wait_for();axe('storefront-contrast-'+name,rules=['color-contrast'])
            p.goto(shop);ready();r=axe('shop-contrast-'+name,rules=['color-contrast'])
            print(f'CONTRAST {w}x{h} set-{name}: 0 violations, {r["i"]} needing manual review (gradients/images)',flush=True)
        # --- Remaining axe states and the text inventory ---
        p.evaluate("localStorage.removeItem('sunpatch.progress.v1')");p.goto(shop);ready();axe('shop-default');measure()
        for o in ['policy','ledger','item','trust','sprig','clock','sign','rent']:
            p.locator(f'[data-preview={o}]').click();axe('shop-'+o);measure();p.locator('.object-close').click()
        p.goto(home);p.locator('#continue').wait_for();axe('storefront')
        for o in ('training','progress','settings','guide'):
            p.click('#'+o);axe('storefront-'+o);measure();p.keyboard.press('Escape')
        low={g:v for g,v in inventory.items() if v[0]<threshold-.01}
        print('TEXT_INVENTORY',f'{w}x{h}',f'threshold {threshold}px',json.dumps({g:v[0] for g,v in sorted(inventory.items())}),flush=True)
        labels=p.evaluate(MIN_FONT,{'object labels (exception)':LABELS})
        print('TEXT_EXCEPTIONS',f'{w}x{h}','short embedded object labels and small-caps headings per VISUAL_CONTRACT',json.dumps(labels),flush=True)
        assert not low,(w,h,'instructional text below threshold',low)
        assert not errors,errors
        ctx.close()
        # --- Without Web Audio: the game runs and the radio still works ---
        bare=new_context(viewport={'width':w,'height':h},reduced_motion='reduce')
        bare.add_init_script("delete window.AudioContext;delete window.webkitAudioContext;try{localStorage.setItem('sunpatch.sound.v1','on:clear')}catch{}")
        q=bare.new_page();q_errors=[];q.on('pageerror',lambda e:q_errors.append(str(e)))
        q.goto(shop+'?entry=economy');ready(q);q.locator('#price').fill(ECONOMY[0]);q.locator('#price').press('Enter');phase('settled',q)
        q.locator('.talk-next').click();ready(q);assert not q_errors,q_errors;bare.close()
        # --- Motion: both reduced settings stop everything; allowed motion never moves task controls ---
        for system in (True,False):
            m=new_context(viewport={'width':w,'height':h},reduced_motion='reduce' if system else 'no-preference')
            mp=m.new_page()
            if not system:mp.add_init_script("try{localStorage.setItem('sunpatch.motion.v1','reduced')}catch{}")
            mp.goto(home);mp.locator('#continue').wait_for()
            assert mp.evaluate("document.getAnimations().filter(a=>a.playState==='running').length")==0,(w,h,'storefront motion',system)
            mp.goto(shop);ready(mp)
            mp.evaluate("document.querySelector('[data-preview=trust]').dataset.grow='up';document.querySelector('.shop').dataset.keepsakeNews='true'")
            assert mp.evaluate("document.getAnimations().filter(a=>a.playState==='running').length")==0,(w,h,'shop motion',system)
            m.close()
        live=new_context(viewport={'width':w,'height':h},reduced_motion='no-preference');lp=live.new_page()
        lp.goto(home);lp.locator('#continue').wait_for()
        assert lp.evaluate("document.getAnimations().filter(a=>a.playState==='running').length")>=3,'storefront ambient sway'
        before=lp.evaluate("[...document.querySelectorAll('.storefront > button,.shelf button')].map(n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)})")
        lp.wait_for_timeout(900)
        assert lp.evaluate("[...document.querySelectorAll('.storefront > button,.shelf button')].map(n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)})")==before
        lp.goto(shop);ready(lp);base=lp.evaluate(TASK_GEOMETRY)
        lp.evaluate("document.querySelector('[data-preview=trust]').dataset.grow='up';document.querySelector('.shop').dataset.keepsakeNews='true'")
        for _ in range(4):
            assert lp.evaluate(TASK_GEOMETRY)==base,(w,h,'motion moved a task control');lp.wait_for_timeout(250)
        live.close()
        print(f'PR17 polish journeys (sound cues/settings/hidden/no-audio, completion ticks, hint after resume, slips, keyboard-only shift/campaign/album/settings, captions, contrast, axe, text inventory, motion) {w}x{h} passed',flush=True)

def run_audit_sizes(browser,url,out):
    """Zoom targets are supported (gated); other sizes are recorded, failing only if broken."""
    new_context=getattr(browser,'_plain_new_context',browser.new_context)
    home=urljoin(url,'index.html');shop=urljoin(url,'shop.html')
    for (w,h),kind in [((911,512),'zoom 150% at 1366x768'),((960,540),'zoom 200% at 1920x1080'),((1600,900),'audit'),((1440,900),'audit'),((1536,864),'audit'),((2560,1440),'audit'),((1180,820),'audit'),((932,430),'audit')]:
        c=new_context(viewport={'width':w,'height':h},reduced_motion='reduce');p=c.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
        p.goto(shop);p.wait_for_function("document.querySelector('.window').dataset.phase==='ready'&&!document.querySelector('.confirm').disabled")
        row={'scroll':not p.evaluate('document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight')}
        row['offscreen']=p.evaluate("['.calculator','.register','#price','.confirm','.talk-next','.item-ticket','[data-preview=rent]','[data-preview=trust]'].filter(s=>{const r=document.querySelector(s).getBoundingClientRect();return r.left<0||r.top<0||r.right>innerWidth+1||r.bottom>innerHeight+1})")
        overflow=[]
        for o in ['policy','ledger','radio','rent']:
            p.locator(f'[data-preview={o}]').click()
            if not p.locator('#object-workbench').evaluate("(n)=>[n,...n.querySelectorAll('*:not(.sr-only)')].every(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1)"):overflow.append(o)
            p.locator('.object-close').click()
        p.goto(shop+'?entry=generated');p.locator('[data-start-generated]').wait_for()
        if p.evaluate(SELECT_FIT):overflow.append('generated-select')
        row['panel overflow']=overflow
        p.goto(home);p.locator('#continue').wait_for();row['storefront scroll']=not p.evaluate('document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight')
        p.screenshot(path=str(out/f'{w}x{h}-polish-audit-storefront.png'),animations='disabled')
        p.goto(shop);p.wait_for_function("!document.querySelector('.confirm').disabled");p.screenshot(path=str(out/f'{w}x{h}-polish-audit-shop.png'),animations='disabled')
        print('AUDIT_SIZE',f'{w}x{h}',kind,json.dumps(row),flush=True)
        broken=row['scroll'] or row['offscreen'] or row['storefront scroll'] or errs or (kind!='audit' and row['panel overflow'])
        assert not broken,(w,h,kind,row,errs)
        c.close()
    # Below the minimum: a friendly prompt, never a broken scene.
    for w,h in [(843,390),(844,389),(800,380)]:
        c=new_context(viewport={'width':w,'height':h});p=c.new_page()
        for page,main in ((shop,'.shop'),(home,'.storefront')):
            p.goto(page);assert not p.locator(main).is_visible() and p.locator('.rotate').is_visible(),(w,h,page)
            assert 'larger' in p.locator('.rotate').inner_text()
        c.close()
    # WCAG 1.4.12 text spacing and forced colours at 1366x768 (captured for review).
    c=new_context(viewport={'width':1366,'height':768},reduced_motion='reduce');p=c.new_page()
    p.goto(shop);p.wait_for_function("!document.querySelector('.confirm').disabled")
    p.add_style_tag(content='*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}')
    clipped=p.evaluate("['#customer-line','#price-label','.item-ticket .ticket-name','.item-ticket .condition','.drawer','#receipt-item'].filter(s=>{const n=document.querySelector(s);return n&&(n.scrollWidth>n.clientWidth+1)})")
    print('TEXT_SPACING 1366x768 horizontally clipped task text:',json.dumps(clipped),flush=True)
    assert not clipped,clipped
    p.screenshot(path=str(out/'1366x768-polish-text-spacing.png'),animations='disabled')
    p.locator('[data-preview=policy]').click();p.screenshot(path=str(out/'1366x768-polish-text-spacing-guide.png'),animations='disabled');c.close()
    c=new_context(viewport={'width':1366,'height':768},reduced_motion='reduce',forced_colors='active');p=c.new_page()
    p.goto(shop);p.wait_for_function("!document.querySelector('.confirm').disabled")
    p.locator('#price').focus();p.keyboard.press('Shift+Tab')
    style=p.evaluate("(()=>{const s=getComputedStyle(document.activeElement);return [s.outlineStyle,s.outlineWidth]})()")
    assert style[0]!='none' and style[1]!='0px',('forced colors focus',style)
    p.screenshot(path=str(out/'1366x768-polish-forced-colors.png'),animations='disabled')
    p.goto(home);p.locator('#continue').wait_for();p.screenshot(path=str(out/'1366x768-polish-forced-colors-storefront.png'),animations='disabled');c.close()
    print('PR17 audit sizes, zoom targets, below-minimum prompt, text spacing and forced colours passed',flush=True)
