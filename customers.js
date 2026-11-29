import {VISITS,dollars,advanceVisit} from './visits.js';

const href = id => 'assets/objects.svg#'+id;
export function mountCustomers(shop,{onVisitChange=()=>{}}={}) {
  const stage = shop.querySelector('.window');
  const portrait = stage.querySelector('.customer');
  const speech = stage.querySelector('.speech');
  const line = stage.querySelector('#customer-line');
  const prev = stage.querySelector('.talk-prev');
  const next = stage.querySelector('.talk-next');
  const trayArt = shop.querySelector('.tray .art');
  const inspection = shop.querySelector('[data-preview=item]');
  const input = shop.querySelector('#price');
  const flightLayer = shop.querySelector('#handoff-layer');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let visitIndex=0, beat=0, busy=false, animations=new Set();
  const visit = () => VISITS[visitIndex];
  const motionOK = () => !reduced.matches && shop.dataset.motion!=='reduced' && shop.getClientRects().length>0;
  function cancelAnimations() { for (const a of animations) a.cancel(); }
  reduced.addEventListener('change',cancelAnimations);
  new MutationObserver(cancelAnimations).observe(shop,{attributes:true,attributeFilter:['data-motion']});
  window.addEventListener('resize',cancelAnimations);
  async function animate(node,frames,options) {
    if (!motionOK() || !node.animate) return;
    const a=node.animate(frames,options); animations.add(a);
    try { await a.finished; } catch { /* resize or motion preference changed */ }
    finally { animations.delete(a); a.cancel(); }
  }
  function updateBeat() {
    const v=visit(), b=v.beats[beat], last=beat===v.beats.length-1;
    portrait.querySelector('use').setAttribute('href',href(b.face));
    line.textContent=b.line;
    stage.dataset.customer=v.customer.id;
    stage.dataset.beat=String(beat);
    stage.dataset.expression=b.face;
    prev.setAttribute('aria-disabled',String(busy||beat===0));
    next.setAttribute('aria-disabled',String(busy));
    next.dataset.last=String(last);
    next.setAttribute('aria-label',last?'Preview next visitor (clears draft price; no trade)':'Next dialogue line');
    next.title=last?'Next visitor · preview only; clears draft price':'Next line';
  }
  function showVisit({clearDraft=false}={}) {
    const v=visit(), i=v.item, action=i.direction==='buy'?'Pay customer':'Charge customer';
    stage.querySelector('#customer-name').textContent=v.customer.name;
    stage.querySelector('#customer-role').textContent=v.customer.role;
    speech.setAttribute('aria-label',v.customer.name+', '+v.customer.role);
    trayArt.querySelector('use').setAttribute('href',href(i.art));
    inspection.setAttribute('aria-label','Inspect '+i.name+', '+i.condition+', base '+(i.direction==='buy'?'purchase':'retail')+' value '+dollars(i.baseCents));
    shop.querySelector('#item-name').textContent=i.name;
    shop.querySelector('#item-direction').textContent='· '+i.direction;
    shop.querySelector('#item-base').textContent=dollars(i.baseCents);
    shop.querySelector('.item-ticket .condition').textContent=i.condition;
    shop.querySelector('#receipt-item').textContent=i.direction.toUpperCase()+' · '+i.name.toUpperCase();
    shop.querySelector('#price-label').textContent=action;
    input.setAttribute('aria-label',i.direction==='buy'?'Amount to pay customer in dollars':'Amount to charge customer in dollars');
    if(clearDraft) input.value='';
    updateBeat();
    onVisitChange(v);
  }
  async function handoff() {
    // A seller brings the item forward; for a purchase the shopkeeper puts
    // requested stock on the tray. Motion is decorative; the ticket is authoritative.
    if(!motionOK()) return;
    const a=trayArt.getBoundingClientRect(), p=portrait.getBoundingClientRect();
    const start=visit().item.direction==='buy'
      ? {x:p.left+p.width*.50,y:p.top+p.height*.82}
      : (()=>{const s=shop.querySelector('[data-preview=stock-seeds]').getBoundingClientRect();return {x:s.left+s.width*.5,y:s.top+s.height*.5};})();
    if(!a.width||!a.height) return;
    const size=Math.min(a.width,a.height,95);
    const end={x:a.left+a.width/2,y:a.top+a.height/2};
    const rect=shop.getBoundingClientRect();
    const node=trayArt.cloneNode(true);
    node.classList.add('handoff-art');
    Object.assign(node.style,{width:size+'px',height:size+'px',left:(end.x-rect.left-size/2)+'px',top:(end.y-rect.top-size/2)+'px'});
    flightLayer.append(node);
    trayArt.style.visibility='hidden';
    try {
      await animate(node,[
        {transform:'translate('+(start.x-end.x)+'px,'+(start.y-end.y)+'px) rotate(-12deg) scale(.7)',opacity:.9},
        {transform:'translate('+((start.x-end.x)*.52)+'px,'+((start.y-end.y)*.4-25)+'px) rotate(5deg) scale(.9)',opacity:1,offset:.55},
        {transform:'translate(0,0) rotate(0) scale(1)',opacity:1}
      ],{duration:460,easing:'ease-in-out'});
    } finally {node.remove();trayArt.style.visibility='';}
  }
  async function arrive() {
    stage.dataset.phase='arriving';
    await animate(portrait,[{transform:'translateX(48%) translateY(8%) scale(.88)',opacity:0},{transform:'translateX(16%) translateY(-2%) scale(.96)',opacity:1,offset:.6},{transform:'none',opacity:1}],{duration:430,easing:'ease-out'});
    stage.dataset.phase='presenting';
    await handoff();
    stage.dataset.phase='ready';
  }
  async function changeVisit() {
    if(busy) return;
    busy=true; updateBeat();
    stage.dataset.phase='departing';
    await animate(portrait,[{transform:'none',opacity:1},{transform:'translateX(45%) translateY(8%) scale(.9)',opacity:0}],{duration:300,easing:'ease-in'});
    visitIndex=advanceVisit(visitIndex); beat=0;
    showVisit({clearDraft:true});
    await arrive();
    busy=false; updateBeat();
  }
  prev.addEventListener('click',()=>{
    if(busy||beat===0)return;
    beat--; updateBeat();
  });
  next.addEventListener('click',()=>{
    if(busy)return;
    if(beat===visit().beats.length-1){void changeVisit();return;}
    beat++; updateBeat();
    void animate(portrait,[{transform:'none'},{transform:'translateY(-1.1%) rotate(.35deg)'},{transform:'none'}],{duration:220,easing:'ease-in-out'});
  });
  showVisit();
  // First scene arrives too. No timing dependency when reduced motion is selected.
  if(motionOK()){
    busy=true;updateBeat();void arrive().then(()=>{busy=false;updateBeat();});
  }else stage.dataset.phase='ready';
  return {currentVisit:visit};
}
