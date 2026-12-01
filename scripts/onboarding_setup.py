"""PR18A test setup shared by inherited journeys (assertions unchanged).

Players no longer type a seed: a teacher class code (storefront Settings,
key sunpatch.classcode.v1) makes a campaign or shop day reproducible, so
journeys that used to type a seed set the class code instead. Journeys that
are not about Sprig's shop tour mark it done first. A fresh campaign day
starts CLOSED; `open_day` flips the sign the way a player does."""
TOUR_DONE = "try{localStorage.setItem('sunpatch.tutorial.v1','campaign-tour:done')}catch(e){}"


def class_code(page, code):
    # Storage that refuses writes (quota/unavailable journeys) simply keeps a random seed.
    page.evaluate("(c)=>{try{localStorage.setItem('sunpatch.classcode.v1',String(c))}catch(e){}}", code)


def skip_tour(context_or_page):
    context_or_page.add_init_script(TOUR_DONE)


def open_day(page, tap=False):
    """Flip the sign if this campaign day has not opened yet; then wait for the customer."""
    if page.evaluate("document.querySelector('.shop')?.dataset.shopClosed==='true'"):
        sign = page.locator('[data-preview=sign]')
        if tap and page.evaluate("navigator.maxTouchPoints>0"):
            sign.tap()
        else:
            sign.click()
        page.wait_for_function("!document.querySelector('.shop').dataset.shopClosed")
        # Move the pointer off the sign so its hover hint is not left showing for later checks.
        page.mouse.move(1, 1)
