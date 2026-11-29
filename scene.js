import {createShift,submitPrice,advanceShift,stockSummary,STOCK,signedMoney} from './transactions.js';
import {mountCalculator} from './calculator.js';
import {guideRules} from './pricing-policies.js';
import {mountCustomers} from './customers.js';
import {VISITS,dollars} from './visits.js';
// PR03: one non-modal object at a time; customer visits drive the inspection details.
const shop = document.querySelector('.shop');
const wall = document.querySelector('.backwall');
const workbench = document.querySelector('#object-workbench');
const title = document.querySelector('#object-title');
const body = document.querySelector('#object-body');
const closeKey = workbench.querySelector('.object-close');
const triggers = [...shop.querySelectorAll('[data-preview]')];
const byId = new Map(triggers.map(trigger => [trigger.dataset.preview, trigger]));
let active = null;
let guidePage = 'produce';
let motion = 'system';
let currentVisit = VISITS[0];
let shift=createShift(), ready=false, working=null, receiptPage=0;
const price=shop.querySelector('#price'), confirm=shop.querySelector('.confirm'), receiptStatus=shop.querySelector('#receipt-status');
const calculator=mountCalculator(shop.querySelector('.calculator'));
let customerController;

const rules = guideRules();
const art = id => '<svg class="art detail-art" aria-hidden="true" focusable="false"><use href="assets/objects.svg#'+id+'"/></svg>';
const fact = (label, value) => '<div class="detail-fact"><span>'+label+'</span><strong>'+value+'</strong></div>';
const paper = (label, value, note) => '<div class="notice-detail"><span>'+label+'</span><strong>'+value+'</strong><p>'+note+'</p></div>';
function rulePage() {
  return '<div class="guide-page"><div class="guide-tabs" role="group" aria-label="Price guide pages">'+
    Object.keys(rules).map(key => '<button type="button" class="paper-tab" data-guide-page="'+key+'" aria-pressed="'+(guidePage===key)+'">'+(key==='produce'?'Produce':'Supplies')+'</button>').join('')+
    '</div><dl class="rule-list">'+rules[guidePage].map(([label,value,kind])=>'<div><dt>'+label+'</dt><dd class="'+kind+'">'+value+'</dd></div>').join('')+'</dl></div>';
}
function describe(id) {
  if (id.startsWith('stock-')) {
    const key = id.slice(6);
    const item = STOCK[key], summary=stockSummary(shift,key);
    return {kind:'stock', title:item.name, html:'<div class="stock-detail"><div class="woven-basket">'+art(key)+'</div><div class="hanging-tag">'+fact('On shelf',summary.quantity)+fact('Base retail',dollars(item.retail))+fact('Lots',summary.conditions)+'</div></div>'};
  }
  switch (id) {
    case 'policy': return {kind:'guide',title:'Price guide',html:rulePage()};
    case 'ledger': {
      const records=shift.records;
      const record=records[receiptPage];
      const journal=record?'<small>RECEIPT '+(receiptPage+1)+'/'+records.length+'</small><strong>'+record.item+'</strong><b class="ledger-delta">'+signedMoney(record.cashDelta)+'</b><div class="ledger-pages"><button type="button" class="ledger-key" data-receipt="-1" aria-label="Previous receipt" '+(receiptPage===0?'disabled':'')+'>‹</button><button type="button" class="ledger-key" data-receipt="1" aria-label="Next receipt" '+(receiptPage===records.length-1?'disabled':'')+'>›</button></div>':'<small>TRANSACTIONS</small><p>No entries yet.</p><span class="ledger-rule"></span>';
      return {kind:'ledger',title:'Shop ledger',html:'<div class="ledger-spread"><div class="ledger-page"><small>PRACTICE</small><strong>Cash</strong><b>'+dollars(shift.cashCents)+'</b><span class="ledger-rule"></span><strong>Trades</strong><b>'+records.length+'/4</b></div><div class="ledger-page journal">'+journal+'</div></div>'};
    }
    case 'item': {
      const i=currentVisit.item;
      return {kind:'inspect',title:'Closer look',html:'<div class="inspection-detail"><div class="magnifier">'+art(i.art)+'</div><div class="inspection-label">'+fact(i.name+' · '+i.direction,dollars(i.baseCents)+' base')+'<strong>'+i.condition+'</strong><p>'+i.detail+'</p></div></div>'};
    }
    case 'sprig': {
      // Show authoritative working only after a mathematical mistake.
      if(working){
        const equations=working.steps.filter(s=>s.kind!=='answer').map(s=>s.equation.split('; multiplier = ')[0]);
        return {kind:'working',title:'Sprig',html:'<div class="working-note"><small>Check the price</small>'+equations.map(e=>'<p>'+e+'</p>').join('')+'</div>'};
      }
      return {kind:'sprig',title:'Sprig',html:'<div class="sprig-detail">'+art('sprig')+'<div class="sprig-balloon"><p>'+currentVisit.item.help+'</p><span class="sprig-spark" aria-hidden="true">✦</span></div></div>'};
    }
    case 'trust': return {kind:'trust',title:'Community plant',html:'<div class="plant-detail">'+art('potplant')+'<div class="plant-note">'+fact('Community trust',shift.trust+'%')+'<strong>'+trustLabel()+'</strong><p>A gift from the neighbourhood.</p></div></div>'};
    case 'clock': return {kind:'clock',title:'Shop clock',html:paper('Day 1','9:00 am','The morning shift begins.')};
    case 'rent': return {kind:'rent',title:'Practice shift',html:paper('Rent today','$0.00','Serve four visitors.')};
    case 'sign': return {kind:'sign',title:'Shop sign',html:'<div class="sign-detail"><span class="open-sign">'+(isClosed()?'CLOSED':'OPEN')+'</span><p>'+(isClosed()?'Ring the bell to replay.':'Ready to welcome the community.')+'</p></div>'};
    case 'radio': return {kind:'radio',title:'Workshop radio',html:'<div class="radio-detail"><div class="radio-face"><span class="radio-grille"></span><span class="radio-dial" aria-hidden="true">♫</span></div><div class="radio-settings"><p>Radio is quiet.</p><button type="button" class="motion-switch" aria-pressed="'+(motion==='reduced')+'">Reduce motion <span class="switch-state">'+(motion==='reduced'?'On':'System')+'</span></button></div></div>'};
    default: throw new Error('Unknown scene object: '+id);
  }
}
function render() {
  const content = describe(active);
  workbench.dataset.kind = content.kind;
  title.textContent = content.title;
  body.innerHTML = content.html; // Trusted, local fixtures only; never insert player input here.
}
function closeObject({restore=true}={}) {
  if (!active) return;
  const trigger = byId.get(active);
  const focusWasInside = workbench.contains(document.activeElement) || document.activeElement === document.body;
  trigger.setAttribute('aria-expanded','false');
  trigger.removeAttribute('data-active');
  active = null;
  workbench.hidden = true;
  delete wall.dataset.expanded;
  if (restore && focusWasInside && trigger.getClientRects().length) trigger.focus({preventScroll:true});
}
function openObject(id,{focus=true,toggle=true}={}) {
  if (active === id) { if(toggle)closeObject();else render();return; }
  closeObject({restore:false});
  active = id;
  if (id==='policy') guidePage='produce';
  if (id==='ledger') receiptPage=Math.max(0,shift.records.length-1);
  const trigger = byId.get(id);
  trigger.setAttribute('aria-expanded','true');
  trigger.dataset.active = 'true';
  render();
  wall.dataset.expanded = id;
  workbench.hidden = false;
  if(focus)title.focus({preventScroll:true});
}
for (const trigger of triggers) {
  trigger.setAttribute('aria-controls','object-workbench');
  trigger.setAttribute('aria-expanded','false');
  trigger.addEventListener('click', () => openObject(trigger.dataset.preview));
}
closeKey.addEventListener('click', () => closeObject());
body.addEventListener('click', event => {
  const ledgerKey=event.target.closest('[data-receipt]');
  if(ledgerKey&&active==='ledger'&&!ledgerKey.disabled){receiptPage+=Number(ledgerKey.dataset.receipt);render();const key=body.querySelector('[data-receipt="'+ledgerKey.dataset.receipt+'"]');(key.disabled?body.querySelector('[data-receipt]:not(:disabled)')||title:key).focus({preventScroll:true});}
  const tab = event.target.closest('[data-guide-page]');
  if (tab && active==='policy') {
    guidePage = tab.dataset.guidePage;
    render();
    body.querySelector('[data-guide-page="'+guidePage+'"]').focus({preventScroll:true});
  }
  const toggle = event.target.closest('.motion-switch');
  if (toggle && active==='radio') {
    motion = motion==='reduced'?'system':'reduced';
    shop.dataset.motion = motion;
    render();
    body.querySelector('.motion-switch').focus({preventScroll:true});
  }
});
document.addEventListener('click', event => {
  // A tab/settings action can re-render its DOM before the event reaches document.
  // Use the original propagation path rather than the now-detached target.
  if (!active || event.composedPath().some(node => node instanceof Element && node.matches('#object-workbench,[data-preview],[data-core="calculator"],[data-core="register"],[data-core="inspection"],.talk-key'))) return;
  closeObject();
});
document.addEventListener('keydown', event => {
  if (event.key==='Escape' && active) { event.preventDefault(); closeObject(); }
});

function isClosed(){return shift.phase==='complete'||shift.phase==='failed';}
function trustLabel(){return shift.trust>=90?'Thriving':shift.trust>=60?'Healthy':shift.trust>=25?'Struggling':'Critical';}
function sync(){
  shop.dataset.shift=shift.phase;
  shop.querySelector('.drawer strong').textContent=dollars(shift.cashCents);
  const plant=shop.querySelector('[data-preview=trust]');
  plant.setAttribute('aria-label','Community plant, trust '+shift.trust+' percent');
  plant.dataset.health=trustLabel().toLowerCase();
  const sign=shop.querySelector('[data-preview=sign]');
  sign.querySelector('.open-sign').textContent=isClosed()?'CLOSED':'OPEN';
  sign.setAttribute('aria-label',isClosed()?'Shop closed sign':'Shop open sign');
  for(const key of Object.keys(STOCK)){
    const summary=stockSummary(shift,key),el=shop.querySelector('[data-preview=stock-'+key+']');
    el.querySelector('.stock-tag b').textContent='×'+summary.quantity;
    el.setAttribute('aria-label',STOCK[key].name+', '+summary.quantity+' in stock');
    el.querySelector('.prop-tip').textContent=STOCK[key].name+' · '+summary.quantity+' on shelf';
  }
  confirm.disabled=!ready||shift.phase!=='trading';
  price.readOnly=shift.phase!=='trading'||!ready;
}
function setReceipt(kind,text){
  shop.querySelector('.register').dataset.receipt=kind;
  receiptStatus.textContent=text;
}
const responses={
  milo:{correct:'That’s fair. Thank you!',low:'I hoped for a little more.',high:'That’s too much for this apple.'},
  jun:{correct:'Brilliant! Thanks so much.',low:'That seems a little low.',high:'That seems a little steep.'},
  nia:{correct:'Lovely. It’ll find a new home.',low:'I can’t let it go for that.',high:'No need to pay me that much.'},
  rafi:{correct:'Perfect! See you again.',low:'Could you check my price?',high:'That’s a bit generous.'},
};
function submit(){
  if(!ready||shift.phase!=='trading')return;
  const result=submitPrice(shift,currentVisit.id,price.value);
  shift=result.state;
  sync();
  if(result.status==='invalid'){
    setReceipt('invalid',result.reason==='precision'?'Use two decimal places.':'Enter a valid amount.');
    price.setAttribute('aria-invalid','true');price.focus({preventScroll:true});return;
  }
  if(result.status==='blocked'){
    setReceipt('invalid',result.reason==='funds'?'Not enough cash.':'Stock unavailable.');return;
  }
  if(result.status==='incorrect'){
    price.setAttribute('aria-invalid','true');
    working=result.solution;
    const failed=shift.phase==='failed';
    setReceipt('wrong',failed?'Trust lost. Replay.':'Check the price.');
    const reaction=responses[currentVisit.customer.id];
    customerController.react({kind:failed?'failed':'incorrect',face:currentVisit.customer.id+'-concerned',line:failed?'I think we’ll close for today.':result.direction==='too-low'?reaction.low:reaction.high});
    openObject('sprig',{focus:false,toggle:false});
    if(!failed)price.focus({preventScroll:true});
    else shop.querySelector('.talk-next').focus({preventScroll:true});
    return;
  }
  if(result.status==='correct'){
    working=null;price.removeAttribute('aria-invalid');
    price.value=dollars(result.record.amountCents).slice(1);
    setReceipt('paid',currentVisit.item.direction==='buy'?'PAID':'RECEIVED');
    receiptPage=shift.records.length-1;
    if(active==='sprig')closeObject({restore:false});
    else if(active==='ledger'||active?.startsWith('stock-')||active==='trust')render();
    customerController.react({kind:'correct',face:currentVisit.customer.id,line:responses[currentVisit.customer.id].correct});
    // The next bell is available after the receipt/coin motion; state already committed.
    const receipt=shop.querySelector('.receipt');
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&shop.dataset.motion!=='reduced'){
      receipt.animate([{transform:'translateY(4px)',opacity:.65},{transform:'none',opacity:1}],{duration:220,easing:'ease-out'});
    }
    void customerController.exchange(currentVisit.item.direction==='buy');
    shop.querySelector('.talk-next').focus({preventScroll:true});
  }
}
confirm.addEventListener('click',submit);
price.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!e.repeat)submit();}});
price.addEventListener('input',()=>{
  if(shift.phase!=='trading')return;
  price.removeAttribute('aria-invalid');
  setReceipt('','');
  customerController?.clearReaction();
});
customerController=mountCustomers(shop,{
  onVisitChange(visit){currentVisit=visit;working=null;calculator.reset();price.removeAttribute('aria-invalid');setReceipt('','');if(active==='item'||active==='sprig')render();sync();},
  onReady(value){ready=value;sync();},
  onNext(visit){shift=advanceShift(shift,visit.id);if(shift.phase==='complete'){setReceipt('paid','SHIFT COMPLETE');if(active==='sprig'||active==='item')closeObject({restore:false});}if(active==='sign'||active==='ledger')render();sync();return shift.phase;},
  onReplay(){shift=createShift();working=null;receiptPage=0;closeObject({restore:false});sync();}
});
sync();

