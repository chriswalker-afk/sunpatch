"""Read-only review sheets from actual Chromium PNGs. Original files remain unchanged.
Log-encoded JPEGs allow visual inspection if the ZIP is too large to extract locally."""
import base64
import hashlib
import io
import os
from pathlib import Path
from PIL import Image, ImageDraw

root = Path("artifacts/scene")
size = os.environ["SCENE_VIEWPORT"]
w,h=map(int,size.split("x"))
def emit(label, names, crop=None, thumbw=520, columns=3):
    images=[]
    for name in names:
        path=root / (size+"-"+(name if name.startswith(("inventory-","economy-","generated-","community-","campaign-","storefront-","rewards-","polish-","onboarding-")) else "advanced-"+name)+".png")
        if not path.exists():
            print("QA_MISSING",label,name)
            continue
        with Image.open(path) as raw:
            assert raw.size==(w,h)
            im=raw.convert("RGB")
        if crop:
            im=im.crop(tuple(int(v*n) for v,n in zip(crop,(w,h,w,h))))
        im.thumbnail((thumbw,560),Image.Resampling.LANCZOS)
        images.append((name,im))
    if not images: return
    rh=max(im.height for _,im in images)+23
    sheet=Image.new("RGB",(thumbw*columns,((len(images)+columns-1)//columns)*rh),"#efe5ce")
    draw=ImageDraw.Draw(sheet)
    for k,(name,im) in enumerate(images):
        x=k%columns*thumbw;y=k//columns*rh
        draw.text((x+4,y+4),size+" "+name,fill="#4b4030")
        sheet.paste(im,(x,y+23))
    out=io.BytesIO();sheet.save(out,format="JPEG",quality=69,optimize=True)
    raw=out.getvalue();data=base64.b64encode(raw).decode()
    print("QA_START",label,len(data),hashlib.sha256(raw).hexdigest(),flush=True)
    for k in range(0,len(data),3000):
        print("QA_B64",label,k//3000,data[k:k+3000],flush=True)
    print("QA_END",label,flush=True)

emit("overview",["12-selector-first","12-selector"]+[str(n)+"-document-0" for n in range(8,12)]+["12-forward-0","12-forward-1","12-document-2","12-document-4"]+[str(n)+"-complete" for n in range(8,13)],thumbw=610)
crop=(.105,0,.49,.54) if w==844 else (.12,0,.48,.69)
for n in range(8,12):
    emit("shift-"+str(n),[str(n)+"-"+s for s in ("document-0","document-1","guide-0","guide-1","multiplier-0","multiplier-1","calculate-0","calculate-1","independent-2","correction")],crop,thumbw=450)
emit("mixed",["12-"+s for s in ("document-2","document-3","document-4","document-5","independent-0","independent-2","correction")],crop,thumbw=450)

emit("inventory",["inventory-"+n for n in ("seeds-standard","seeds-heritage","compost-only","fresh-apples","seeds-after-sale","sold-out","spade-new","spade-repaired","carrot-fresh","carrot-organic")],thumbw=610)

emit("economy",["economy-"+n for n in ("selector","menu","rent-due","tax-sale","tax-ledger","sale-receipt","return-receipt","refund-ledger","closing-ledger","rent-paid","rent-failed")],thumbw=610)

# PR12 generated visits: original captures plus detail crops when needed.
for kind in ("simple","invoice","successive"):
    names=["menu","first","guide","correction","return","ledger","replay"]
    if kind!="simple": names+=["record",kind]
    emit("generated-"+kind,["generated-"+kind+"-"+n for n in names],thumbw=610)

emit("generated-seeds",["generated-long-seed","generated-invalid-seed"],thumbw=610,columns=2)

# PR13: actual community captures, no synthetic rendering.
emit("community-plant",["community-"+n for n in ("healthy","reassured","closing-plant","thriving","struggling","critical")],thumbw=610)
emit("community-journeys",["community-"+n for n in ("correction","closing-ledger","trust-failed","rent-not-settled","replay")],thumbw=610)

# PR14 captures from the actual five-shard browser campaign journeys.
emit("campaign-entry",["campaign-"+n for n in ("entry","confirm","opening","mistake-reload","settled-reload")],thumbw=610)
emit("campaign-progression",["campaign-"+n for n in ("close","close-reload","next-opening","history","archive")],thumbw=610)
emit("campaign-recovery",["campaign-"+n for n in ("failure","corrupt","unsaved")],thumbw=610)

emit("storefront-home",["storefront-"+n for n in ("empty","saved","corrupt","returned","return-sign")],thumbw=610)
emit("storefront-objects",["storefront-"+n for n in ("training","handbook-second","handbook-extra","progress","album","settings","motion-on","guide")],thumbw=610)
emit("storefront-entry",["storefront-"+n for n in ("setup","confirmation","replacement-confirmation","resumed","unsaved-sign","unavailable-sign")],thumbw=610)
emit("rewards-earn",["rewards-"+n for n in ("ledger-two-stars","unlock","storefront-new","handbook-stars","campaign-unlock")],thumbw=610)
emit("rewards-album",["rewards-"+n for n in ("album-campaign","album-stars","album-keepsakes","album-equipped","album-set-a","album-set-b","album-invalid","album-clear-confirm","album-unavailable")],thumbw=610)
emit("rewards-cosmetics",["rewards-"+n for n in ("storefront-sage","storefront-set-a","storefront-set-b","guide-set-a","shop-set-a","shop-set-b","sprig-set-a","sprig-set-b")],thumbw=610)
emit("polish-sound-ticks",["polish-"+n for n in ("radio-on","storefront-radio","handbook-ticks","resume-no-hint","keyboard-correction","album-captions")],thumbw=610)
emit("polish-slips",["polish-slip-"+n for n in ("status-open","menu","plan","confirm","status-closed")],thumbw=610)
if size=="1366x768":
    emit("polish-a11y",["polish-"+n for n in ("text-spacing","text-spacing-guide","forced-colors","forced-colors-storefront")],thumbw=610)
emit("onboarding-tour",["onboarding-"+n for n in ("plan","tour-01-sprig","tour-03-shelves","tour-07-drawer","tour-11-sign","tour-12-window","open-first-customer","day2-closed","class-code")],thumbw=610)
