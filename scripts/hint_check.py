"""Object hints are never painted over by the scene.

For every reachable scene object, in a practice shift and in a closed campaign
day, hover it and keyboard-focus it, then check the one visible hint (the
top-level #scene-hint layer) is for that object, matches the object's own
accessible hint text, sits fully inside the viewport, does not cover its own
object, and is the topmost element at five points inside it. A hint that
another object, panel or container paints over or clips fails here."""
from urllib.parse import urljoin
from onboarding_setup import class_code, skip_tour

HINT = """(sel)=>{const p=document.querySelector(sel),t=document.getElementById('scene-hint'),own=p.querySelector('.prop-tip');
 if(!t||t.hidden)return 'no hint';if(t.dataset.for!==p.dataset.preview)return 'hint for '+t.dataset.for;
 if(!own||t.textContent!==own.textContent)return 'text differs from the object hint';
 const painted=[...document.querySelectorAll('.prop-tip')].filter(x=>{const r=x.getBoundingClientRect();return getComputedStyle(x).clipPath==='none'&&getComputedStyle(x).visibility==='visible'&&r.width>2;});
 if(painted.length)return 'in-object hint still painted';
 const r=t.getBoundingClientRect(),o=p.getBoundingClientRect();
 if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)return 'outside viewport';
 if(r.left<o.right-1&&o.left<r.right-1&&r.top<o.bottom-1&&o.top<r.bottom-1)return 'covers its own object';
 const pe=t.style.pointerEvents;t.style.pointerEvents='auto';const bad=[];
 for(const [fx,fy] of [[.08,.5],[.5,.5],[.92,.5],[.5,.15],[.5,.85]]){const e=document.elementFromPoint(r.left+r.width*fx,r.top+r.height*fy);
  if(!e||!(e===t||t.contains(e)))bad.push(String(e&&(e.closest('[data-preview]')?.dataset.preview||e.className||e.tagName)).slice(0,30));}
 t.style.pointerEvents=pe;return bad.length?'painted over by '+[...new Set(bad)].join(','):'ok'}"""
IDS = "[...document.querySelectorAll('.shop [data-preview]')].filter(n=>!n.closest('[inert]')&&n.getBoundingClientRect().width&&n.querySelector('.prop-tip')).map(n=>n.dataset.preview)"
SHOTS = {'sign', 'clock', 'ledger', 'radio', 'policy'}


def run_hints(browser, url, sizes, out):
    plain = getattr(browser, '_plain_new_context', browser.new_context)
    home = urljoin(url, 'index.html')
    shop = urljoin(url, 'shop.html')
    for w, h in sizes:
        ctx = plain(viewport={'width': w, 'height': h}, reduced_motion='reduce')
        skip_tour(ctx)
        p = ctx.new_page()
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        failures, checked = [], 0
        for state in ('practice', 'closed'):
            if state == 'practice':
                p.goto(shop)
                p.wait_for_function("document.querySelector('.window').dataset.phase==='ready'")
            else:
                p.goto(home)
                class_code(p, 42)
                p.goto(shop + '?entry=new')
                p.locator('[data-start-generated]').click()
                p.locator('[data-campaign-confirm]').click()
                p.wait_for_function("document.querySelector('.shop')?.dataset.shopClosed==='true'")
                if p.locator('#object-workbench:not([hidden])').count():
                    p.locator('.object-close').click()
            for i in p.evaluate(IDS):
                sel = f'[data-preview="{i}"]'
                p.evaluate("document.activeElement?.blur()")
                p.mouse.move(1, 1)
                p.locator(sel).hover()
                p.wait_for_timeout(60)
                res = p.evaluate(HINT, sel)
                if res != 'ok':
                    failures.append((state, i, 'hover', res))
                elif state == 'closed' and i in SHOTS:
                    p.screenshot(path=str(out / f'{w}x{h}-hint-{i}.png'), animations='disabled')
                p.mouse.move(1, 1)
                p.locator(sel).focus()
                p.keyboard.press('Shift+Tab')
                p.keyboard.press('Tab')
                p.wait_for_timeout(60)
                if p.evaluate(f"document.activeElement.matches('{sel}')"):
                    res = p.evaluate(HINT, sel)
                    if res != 'ok':
                        failures.append((state, i, 'focus', res))
                checked += 1
            # Keyboard focus on one object while the pointer is over another: the pointed-at hint shows.
            ids = p.evaluate(IDS)
            p.mouse.move(1, 1)
            p.locator(f'[data-preview="{ids[0]}"]').focus()
            p.keyboard.press('Shift+Tab')
            p.keyboard.press('Tab')
            p.locator(f'[data-preview="{ids[-1]}"]').hover()
            p.wait_for_timeout(60)
            assert p.evaluate(HINT, f'[data-preview="{ids[-1]}"]') == 'ok', (w, h, state, 'focus elsewhere', p.evaluate(HINT, f'[data-preview="{ids[-1]}"]'))
            # Nothing pointed at or focused: no hint at all.
            p.evaluate("document.activeElement?.blur()")
            p.mouse.move(1, 1)
            p.wait_for_timeout(60)
            assert p.evaluate("document.getElementById('scene-hint').hidden"), (w, h, state, 'hint left showing')
        assert not failures, (w, h, failures)
        assert checked >= 20, (w, h, checked)
        assert not errors, errors
        ctx.close()
        print(f'Hint stacking: {checked} object hints on top of the scene (hover and focus, practice and closed day) {w}x{h} passed', flush=True)
