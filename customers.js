import {VISITS,dollars} from './visits.js';
import {documentView} from './visit-pricing.js';

const href = id => 'assets/objects.svg#'+id;
const stockKey = v => v.item.stockKey;
export function mountCustomers(shop,{onVisitChange=()=>{},onReady=()=>{},onNext=()=>{},onReplay=()=>{},onClosed=()=>false}={}) {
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
  let visits=VISITS, visitIndex=0, beat=0, busy=false, animations=new Set(), outcome=null, finished=false, closingFailed=false;
  const visit = () => visits[visitIndex];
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
    const settled=outcome?.kind==='correct',failed=outcome?.kind==='failed';
    const bell=settled||failed||finished;
    const face=outcome?.face||b.face;
    portrait.querySelector('use').setAttribute('href',href(face));
    const campaign=!!shop.dataset.campaignDay;
    line.textContent=finished&&campaign?(closingFailed?'Campaign ended. Ring for choices.':'Day closed. Ring for next day.'):finished?(closingFailed?(shop.dataset.failure==='trust'?'Trust lost. Ring to replay.':'Rent unpaid. Ring to replay.'):v.economy?'Shop closed. Ring to replay.':'Shift complete! Ring to replay.'):outcome?.line||b.line;
    stage.dataset.customer=v.customer.id;
    stage.dataset.beat=String(beat);
    stage.dataset.expression=face;
    stage.dataset.outcome=finished?(closingFailed?'failed':'complete'):outcome?.kind||'none';
    prev.setAttribute('aria-disabled',String(busy||bell||(!outcome&&beat===0)));
    next.setAttribute('aria-disabled',String(busy||(!bell&&last&&!outcome)));
    next.dataset.last=String(bell||last);
    next.querySelector('.talk-bell span').textContent=finished||failed?(campaign?'Choices':'Replay'):settled&&visitIndex===visits.length-1?'Close':settled?'Next':last?'Trade':'Next';
    const label=finished||failed?(campaign?'Campaign choices':v.economy?'Replay shop day':v.shiftId?'Replay training shift':'Replay practice shift'):settled?(visitIndex===visits.length-1?(v.economy?'Close shop and settle rent':v.shiftId?'Close training shift':'Close practice shift'):'Call next customer'):last&&!outcome?'Confirm price on the till first':'Next dialogue line';
    next.setAttribute('aria-label',label);next.title=label;
  }
  function showVisit({clearDraft=false}={}) {
    outcome=null;finished=false;closingFailed=false;portrait.style.visibility='';trayArt.style.visibility='';
    const v=visit(), i=v.item, doc=documentView(v),action=doc?doc.action:i.direction==='buy'?'Pay customer':i.direction==='return'?'Refund customer':'Charge customer';
    stage.querySelector('#customer-name').textContent=v.customer.name;
    stage.querySelector('#customer-role').textContent=v.customer.role;
    speech.setAttribute('aria-label',v.customer.name+', '+v.customer.role);
    trayArt.querySelector('use').setAttribute('href',href(i.art));
    if(doc){
      shop.dataset.document=doc.kind;
      inspection.setAttribute('aria-label','Inspect '+doc.heading+', '+i.name+', '+doc.condition+', '+doc.givenLabel+' '+doc.givenValue+', rate '+doc.rate+', find '+doc.targetLabel+(doc.record?', no payment':''));
    }else{
      delete shop.dataset.document;
      inspection.setAttribute('aria-label','Inspect '+i.name+', '+i.condition+', base '+(i.direction==='buy'?'purchase':i.direction==='return'?'receipt paid':'retail')+' value '+dollars(i.baseCents));
    }
    shop.querySelector('#item-name').textContent=i.name;
    shop.querySelector('#item-direction').textContent='· '+(doc?doc.kind:i.direction);
    shop.querySelector('.ticket-price small').textContent=doc?doc.givenLabel:i.direction==='return'?'Paid':i.taxBps?'Before tax':'Base';
    shop.querySelector('#item-base').textContent=doc?doc.givenValue:dollars(i.baseCents);
    shop.querySelector('.item-ticket .condition').textContent=doc?doc.condition+' · '+doc.rate:i.condition;
    shop.querySelector('#receipt-item').textContent=i.direction.toUpperCase()+' · '+i.name.toUpperCase();
    shop.querySelector('#price-label').textContent=action;
    input.setAttribute('aria-label',doc?doc.action+' in dollars':i.direction==='buy'?'Amount to pay customer in dollars':i.direction==='return'?'Amount to refund customer in dollars':'Amount to charge customer in dollars');
    shop.querySelector('.confirm').setAttribute('aria-label',doc?.record?'Confirm original price record':'Confirm price');
    if(clearDraft) input.value='';
    updateBeat();
    onVisitChange(v);
  }
  async function handoff() {
    // A seller brings the item forward; for a purchase the shopkeeper puts
    // requested stock on the tray. Motion is decorative; the ticket is authoritative.
    if(!motionOK()) return;
    const a=trayArt.getBoundingClientRect(), p=portrait.getBoundingClientRect();
    const start=visit().item.document||['buy','return'].includes(visit().item.direction)
      ? {x:p.left+p.width*.50,y:p.top+p.height*.82}
      : (()=>{const s=shop.querySelector('[data-preview=stock-'+stockKey(visit())+']').getBoundingClientRect();return {x:s.left+s.width*.5,y:s.top+s.height*.5};})();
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
  async function changeVisit(replay=false) {
    if(busy) return;
    busy=true;updateBeat();onReady(false);
    if(!finished){
      stage.dataset.phase='departing';
      await animate(portrait,[{transform:'none',opacity:1},{transform:'translateX(45%) translateY(8%) scale(.9)',opacity:0}],{duration:300,easing:'ease-in'});
    }
    if(replay){onReplay();visitIndex=0;}
    else{
      const phase=onNext(visit());
      if(phase==='complete'||phase==='failed'){
        closingFailed=phase==='failed';finished=true;outcome=null;portrait.style.visibility='hidden';trayArt.style.visibility='hidden';
        stage.dataset.phase=phase;busy=false;updateBeat();return;
      }
      if(phase!=='trading'){stage.dataset.phase='ready';busy=false;updateBeat();return;}
      visitIndex++;
    }
    beat=0;showVisit({clearDraft:true});
    await arrive();busy=false;updateBeat();onReady(true);
  }
  prev.addEventListener('click',()=>{
    if(busy||finished||outcome?.kind==='correct'||outcome?.kind==='failed')return;
    if(outcome){outcome=null;updateBeat();return;}
    if(beat===0)return;beat--;updateBeat();
  });
  next.addEventListener('click',()=>{
    if(busy)return;
    if(finished||outcome?.kind==='failed'){if(!onClosed())void changeVisit(true);return;}
    if(outcome?.kind==='correct'){void changeVisit();return;}
    if(outcome){outcome=null;updateBeat();return;}
    if(beat===visit().beats.length-1)return;
    beat++;updateBeat();
    void animate(portrait,[{transform:'none'},{transform:'translateY(-1.1%) rotate(.35deg)'},{transform:'none'}],{duration:220,easing:'ease-in-out'});
  });
  showVisit();
  if(motionOK()){
    busy=true;updateBeat();void arrive().then(()=>{busy=false;updateBeat();onReady(true);});
  }else{stage.dataset.phase='ready';onReady(true);}
  return {
    currentVisit:visit,
    canSwitch(){return !busy;},
    switchVisits(nextVisits,restore=null){
      if(busy||!Array.isArray(nextVisits)||!nextVisits.length)return false;
      cancelAnimations();busy=true;onReady(false);visits=nextVisits;visitIndex=restore?.index||0;beat=0;
      showVisit({clearDraft:true});
      if(restore){
        outcome=restore.reaction||null;beat=outcome?visit().beats.length-1:0;
        finished=restore.phase==='complete'||(restore.phase==='failed'&&!restore.trustFailed);
        closingFailed=restore.phase==='failed';
        if(finished)portrait.style.visibility='hidden';
        if(finished||restore.phase==='settled')trayArt.style.visibility='hidden';
        stage.dataset.phase=finished?restore.phase:'ready';busy=false;updateBeat();onReady(true);return true;
      }
      updateBeat();
      void arrive().then(()=>{busy=false;updateBeat();onReady(true);});
      return true;
    },
    react(value){outcome=value;updateBeat();void animate(portrait,[{transform:'none'},{transform:'rotate('+(value.kind==='correct'?1.2:-1.2)+'deg) translateY(-1%)'},{transform:'none'}],{duration:240,easing:'ease-in-out'});},
    clearReaction(){if(outcome?.kind==='incorrect'){outcome=null;updateBeat();}},
    async exchange(buying){
      // Animate the item out of the tray and a coin in the opposite direction.
      // No state mutation here; settlement has already committed.
      const a=trayArt.getBoundingClientRect(),p=portrait.getBoundingClientRect(),drawer=shop.querySelector('.drawer').getBoundingClientRect(),rect=shop.getBoundingClientRect();
      const from={x:a.left+a.width/2,y:a.top+a.height/2};
      const shelf=shop.querySelector('[data-preview=stock-'+stockKey(visit())+']').getBoundingClientRect();
      const person={x:p.left+p.width*.5,y:p.top+p.height*.82};
      const till={x:drawer.left+drawer.width/2,y:drawer.top+drawer.height/2};
      trayArt.style.visibility='hidden';
      if(!motionOK())return;
      busy=true;updateBeat();
      function fly(node,start,end,size){
        Object.assign(node.style,{width:size+'px',height:size+'px',left:(start.x-rect.left-size/2)+'px',top:(start.y-rect.top-size/2)+'px'});
        flightLayer.append(node);
        return animate(node,[{transform:'none',opacity:1},{transform:'translate('+((end.x-start.x)*.55)+'px,'+((end.y-start.y)*.55-22)+'px) rotate(8deg)',opacity:1,offset:.55},{transform:'translate('+(end.x-start.x)+'px,'+(end.y-start.y)+'px) scale(.65)',opacity:0}],{duration:440,easing:'ease-in-out'}).finally(()=>node.remove());
      }
      const item=trayArt.cloneNode(true);item.style.visibility='';item.classList.add('handoff-art');
      const coin=document.createElement('span');coin.className='handoff-coin';coin.textContent=String.fromCharCode(36);
      // Damaged apple is placed in compost storage, not onto fresh stock.
      const compostOnly=visit().item.stock?.available===false||['insect-damage','insect'].includes(visit().item.policy);
      const bin=shop.querySelector('[data-preview=stock-compost-only]').getBoundingClientRect();
      const destination=compostOnly?{x:bin.left+bin.width*.5,y:bin.top+bin.height*.5}:{x:shelf.left+shelf.width*.5,y:shelf.top+shelf.height*.5};
      try {
        if(visit().item.direction==='record')await fly(item,from,person,Math.min(a.width,a.height,80));
        else await Promise.all([fly(item,from,visit().item.document?person:buying?destination:person,Math.min(a.width,a.height,80)),fly(coin,buying?till:person,buying?person:till,30)]);
      }
      finally { busy=false;updateBeat(); }
    }
  };
}
