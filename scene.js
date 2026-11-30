import {economySummary} from './economy.js';
import {trustBand,communitySummary,customerReaction} from './community.js';
import {createTutorial,tutorialEvent,tutorialView} from './tutorial.js';
import {createShift,activeShift,submitPrice,advanceShift,stockSummary,STOCK,signedMoney} from './transactions.js';
import {generateDay,validSeed} from './customer-generator.js';
import {lotsForShelf,compostLots,quantityOf} from './inventory.js';
import {mountCalculator} from './calculator.js';
import {SHIFTS,rulesForShift,effectiveSkill} from './training-shifts.js';
import {mountCustomers} from './customers.js';
import {documentView} from './visit-pricing.js';
import {VISITS,dollars} from './visits.js';
// PR03: one non-modal object at a time; customer visits drive the inspection details.
const shop = document.querySelector('.shop');
const wall = document.querySelector('.backwall');
const workbench = document.querySelector('#object-workbench');
const title = document.querySelector('#object-title');
const body = document.querySelector('#object-body');
const closeKey = workbench.querySelector('.object-close');
const pageTurn=workbench.querySelector('.shift-page-turn');
let shiftPage=0, rentView='shifts', ledgerView='accounts';
const triggers = [...shop.querySelectorAll('[data-preview]')];
const byId = new Map(triggers.map(trigger => [trigger.dataset.preview, trigger]));
let active = null;
let lotPage=0;
let guidePage = 'produce';
let motion = 'system';
let currentVisit = VISITS[0];
let shift=createShift(), ready=false, working=null, receiptPage=0, tutorial=createTutorial();
const price=shop.querySelector('#price'), confirm=shop.querySelector('.confirm'), receiptStatus=shop.querySelector('#receipt-status');
const calculator=mountCalculator(shop.querySelector('.calculator'),{onPress(key,result){if(key==='=')guideEvent({type:'equals',...result});}});
let customerController;

const chosen=()=>activeShift(shift);
const freshSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
let daySettings={seed:freshSeed(),maths:'mixed',cashLevel:'standard'};
const art = id => '<svg class="art detail-art" aria-hidden="true" focusable="false"><use href="assets/objects.svg#'+id+'"/></svg>';
const fact = (label, value) => '<div class="detail-fact"><span>'+label+'</span><strong>'+value+'</strong></div>';
const paper = (label, value, note) => '<div class="notice-detail"><span>'+label+'</span><strong>'+value+'</strong><p>'+note+'</p></div>';
function rulePage() {
  const rules=rulesForShift(shift.shiftId,currentVisit);
  return '<div class="guide-page"><div class="guide-tabs" role="group" aria-label="Price guide pages">'+
    Object.keys(rules).map(key => '<button type="button" class="paper-tab" data-guide-page="'+key+'" aria-pressed="'+(guidePage===key)+'">'+(key==='produce'?'Produce':'Supplies')+'</button>').join('')+
    '</div><dl class="rule-list">'+rules[guidePage].map(([label,value,kind])=>'<div><dt>'+label+'</dt><dd class="'+kind+'">'+value+'</dd></div>').join('')+'</dl>'+((chosen().generated?effectiveSkill(currentVisit)>=5&&effectiveSkill(currentVisit)<=7:chosen().skill>=5&&chosen().skill<=7)?'<p class="successive-guide-note">Each rule uses the new price. Follow the item’s order.</p>':'')+'</div>';
}
const moneySigned=n=>n<0?'−'+dollars(-n):dollars(n);
const account=(label,n,key)=>'<div class="account-line" data-account="'+key+'"><span>'+label+'</span><b>'+moneySigned(n)+'</b></div>';
function economyLedger(){
  const e=economySummary(shift),record=shift.records[receiptPage];
  if(ledgerView==='receipts'){
    const heading='<div class="economy-receipt-heading">'+(record?'<small>'+record.direction.toUpperCase()+' · '+record.id+'</small><strong>'+record.item+'</strong>':'<strong>No entries yet</strong>')+'<small>'+(shift.records.length?receiptPage+1:0)+'/'+shift.records.length+'</small></div>';
    const nav='<div class="ledger-pages"><button type="button" class="ledger-key" data-receipt="-1" aria-label="Previous receipt" '+(receiptPage===0?'disabled':'')+'>‹</button>'+heading+'<button type="button" class="ledger-key" data-receipt="1" aria-label="Next receipt" '+(receiptPage>=shift.records.length-1?'disabled':'')+'>›</button></div>';
    const rows=record?'<div class="account-receipt">'+
      account(record.direction==='record'?'Recorded':'Cash change',record.direction==='record'?record.amountCents:record.cashDelta,'receipt-amount')+
      (record.direction==='record'?'<small>No payment</small>':account('Tax change',record.taxDelta||0,'receipt-tax')+account('Stock cost',record.cogsDelta||0,'receipt-cogs'))+
      (record.direction==='return'?'<small>Original: '+record.receiptId+'</small>':'')+'</div>':'';
    return {kind:'ledger',title:'Receipts',html:'<div class="ledger-page economy-journal">'+nav+rows+'</div>'};
  }
  return {kind:'ledger',title:'Day ledger',html:'<div class="ledger-spread economy-accounts"><div class="ledger-page">'+
    account('Cash in till',e.cashCents,'cash')+account('Available',e.availableCents,'available')+account('Tax owed',e.taxCents,'tax')+account('Stock value',e.inventoryCents,'inventory')+
    '</div><div class="ledger-page">'+account('Net sales',e.revenueCents,'revenue')+account('Cost of sales',e.cogsCents,'cogs')+
    account('Rent paid',e.rentPaidCents,'rent')+account('Profit',e.profitCents,'profit')+'</div></div>'};
}
function rentNotice(){
  const e=economySummary(shift),state=shift.failureReason==='trust'?'NOT SETTLED':e.status==='closed'?'PAID':e.status==='failed'?'UNPAID':'DUE AT CLOSE';
  return {kind:'rent-bill',title:chosen().generated?'Rent · '+chosen().seed:'Rent notice',html:'<div class="rent-bill document-sheet"><div class="rent-stamp" data-rent-status="'+e.status+'">'+state+'</div>'+
    '<dl class="document-lines"><div><dt>Daily rent</dt><dd>'+dollars(e.rentCents)+'</dd></div><div><dt>Available</dt><dd>'+dollars(e.availableCents)+'</dd></div></dl>'+
    '<small>'+(shift.failureReason==='trust'?'Closed for lost trust. Rent was not attempted.':e.status==='failed'?'Not enough available cash. Shop closed.':e.status==='closed'?'Settled once. Tax remains reserved.':'Tax is reserved. Ring bell at close.')+'</small>'+
    '<button type="button" class="economy-paper-key" data-shift-menu>Shift choices</button></div>'};
}
function describe(id) {
  if (id.startsWith('stock-')) {
    const key=id.slice(6), bin=key==='compost-only';
    const item=bin?{name:'Compost-only bin'}:STOCK[key];
    const lots=bin?compostLots(shift.lots):lotsForShelf(shift.lots,key);
    lotPage=Math.min(lotPage,Math.max(0,lots.length-1));
    const lot=lots[lotPage], training=chosen().training;
    const total=quantityOf(lots);
    const nav=lots.length>1?'<button type="button" class="lot-turn" data-lot-step aria-label="Inspect next lot; lot '+(lotPage+1)+' of '+lots.length+'">Lot '+(lotPage+1)+'/'+lots.length+' ›</button>':'';
    const basket='<div class="lot-basket"><div class="woven-basket'+(bin?' compost-basket':'')+'">'+(lot?art(lot.art):'<span class="empty-basket">Empty</span>')+'</div>'+nav+'</div>';
    const details=lot?'<strong class="lot-condition">'+lot.condition+'</strong><p class="lot-count">Lot ×'+lot.quantity+' · '+(bin?'Compost only':lot.quantity?'Saleable':'Sold out')+'</p>'+(!training?'<p class="lot-cost">Cost '+dollars(lot.costCents)+'</p>':''):'<strong class="lot-condition">'+(bin?'No damaged stock':'Out of stock')+'</strong>';
    const tag='<div class="hanging-tag" data-lot-id="'+(lot?.id||'')+'">'+fact(bin?'Compost only':'On shelf',total)+details+'</div>';
    return {kind:'stock',title:item.name,html:'<div class="stock-detail inventory-detail">'+basket+tag+'</div>'};
  }
  switch (id) {
    case 'policy': return {kind:'guide',title:'Price guide',html:rulePage()};
    case 'ledger': {
      if(chosen().economy)return economyLedger();
      const records=shift.records;
      const record=records[receiptPage], training=chosen().training;
      const journal=record?'<small>'+(record.direction==='record'?'RECORD ':'RECEIPT ')+(receiptPage+1)+'/'+records.length+'</small><strong>'+record.item+'</strong><b class="ledger-delta">'+(training?dollars(record.amountCents):signedMoney(record.cashDelta))+'</b><div class="ledger-pages"><button type="button" class="ledger-key" data-receipt="-1" aria-label="Previous receipt" '+(receiptPage===0?'disabled':'')+'>‹</button><button type="button" class="ledger-key" data-receipt="1" aria-label="Next receipt" '+(receiptPage===records.length-1?'disabled':'')+'>›</button></div>':'<small>TRANSACTIONS</small><p>No entries yet.</p><span class="ledger-rule"></span>';
      return {kind:'ledger',title:'Shop ledger',html:'<div class="ledger-spread"><div class="ledger-page"><small>'+(training?'SHIFT '+chosen().id:'PRACTICE')+'</small><strong>'+(training?'First try':'Cash')+'</strong><b>'+(training?shift.firstAttemptCorrect+'/'+records.length:dollars(shift.cashCents))+'</b><span class="ledger-rule"></span><strong>'+(chosen().skill>=8?'Visits':'Trades')+'</strong><b>'+records.length+'/'+chosen().visits.length+'</b></div><div class="ledger-page journal">'+journal+'</div></div>'};
    }
    case 'item': {
      const i=currentVisit.item,doc=documentView(currentVisit);
      if(i.direction==='return'){
        const sale=shift.sales.find(x=>x.id===i.receiptId);
        if(!sale)throw new Error('Return receipt missing');
        return {kind:'document',title:'Original receipt',html:'<div class="document-sheet return-sheet"><div class="document-heading"><small>RECEIPT '+sale.id+'</small><strong>'+(currentVisit.generated?(shift.records.find(r=>r.id===i.receiptId)?.item||i.name):'Spades')+' · '+currentVisit.customer.name+'</strong></div><dl class="document-lines"><div><dt>Original order</dt><dd>'+sale.quantity+'</dd></div><div><dt>Paid incl. tax</dt><dd>'+dollars(sale.grossCents)+'</dd></div><div><dt>Returning</dt><dd>'+i.returnQuantity+'</dd></div><div class="document-target"><dt>Refund due</dt><dd>?</dd></div></dl></div>'};
      }
      if(doc)return {kind:'document',title:doc.heading,html:'<div class="document-sheet"><div class="document-heading"><small>SUNPATCH · '+i.name+'</small><strong>'+doc.condition+'</strong></div><dl class="document-lines"><div><dt>'+doc.givenLabel+'</dt><dd>'+doc.givenValue+'</dd></div><div><dt>Rate</dt><dd>'+doc.rate+'</dd></div><div class="document-target"><dt>'+doc.targetLabel+'</dt><dd>?</dd></div></dl>'+(doc.record?'<small class="document-no-payment">Record only · no payment</small>':'')+'</div>'};
      return {kind:'inspect',title:'Closer look',html:'<div class="inspection-detail"><div class="magnifier">'+art(i.art)+'</div><div class="inspection-label">'+fact(i.name+' · '+i.direction,dollars(i.baseCents)+' base')+'<strong>'+i.condition+'</strong><p>'+i.detail+'</p></div></div>'};
    }
    case 'sprig': {
      // Show authoritative working only after a mathematical mistake.
      if(working){
        const skill=effectiveSkill(currentVisit),successive=skill>=5&&skill<=7,doc=documentView(currentVisit);
        const equations=working.steps.filter(s=>successive?s.kind==='apply'||s.kind==='round':s.kind!=='answer').map(s=>s.equation.split('; multiplier = ')[0]);
        const note=successive?'Don’t add rates. Each change uses the new price.':doc?(skill<=9?'Divide the change by its rate first.':'Divide by the price multiplier.'):'';
        return {kind:'working',title:'Sprig',html:'<div class="working-note'+(successive||doc?' successive-working':'')+'"><small>Check the price · try again</small>'+(note?'<div class="successive-correction">'+note+'</div>':'')+equations.map(e=>'<p>'+e+'</p>').join('')+'</div>'};
      }
      const v=tutorialView(tutorial,currentVisit,shift.phase);
      const action=v.action?'<button type="button" class="coach-button" data-coach-action="'+v.action+'">'+v.label+'</button>':'';
      const pause=tutorial.enabled&&shift.phase==='trading'?'<button type="button" class="coach-pause" data-coach-action="pause" aria-label="Pause guided tutorial" title="Pause guidance">Ⅱ</button>':'';
      const mental=tutorial.step==='calculator'?'<button type="button" class="coach-mental" data-coach-action="mental">I worked it out</button>':'';
      return {kind:'coach',title:'Sprig',html:'<div class="coach-note"><div class="coach-message">'+art('sprig-point-right')+'<div><small>'+v.level+'</small><p>'+v.line+'</p></div></div>'+(v.formula?'<p class="coach-formula">'+v.formula+'</p>':'')+'<div class="coach-actions">'+action+mental+pause+'</div></div>'};
    }
    case 'trust': {
      const c=communitySummary(shift);
      return {kind:'trust',title:'Community plant',html:'<div class="plant-detail" data-health="'+c.band+'">'+art(plantArt())+'<div class="plant-note">'+fact('Community trust',c.trust+'% · '+trustLabel())+'<p data-community="accuracy">First try '+c.firstAttemptCorrect+'/'+c.completed+'</p><p data-community="completion">Served '+c.completed+'/'+chosen().visits.length+'</p><p data-community="satisfaction">Happy '+c.satisfied+' · Reassured '+c.reassured+'</p></div></div>'};
    }
    case 'clock': return {kind:'clock',title:'Shop clock',html:paper('Day 1','9:00 am','The morning shift begins.')};
    case 'rent': {
      if(rentView==='rent')return rentNotice();
      if(rentView==='economy')return {kind:'economy-menu',title:'Shop economy',html:'<div class="economy-menu"><p>Real cash · tax · rent</p><div class="economy-choices"><button class="economy-paper-key" type="button" data-shift-id="economy">Shop day</button><button class="economy-paper-key" type="button" data-shift-id="economy-tight">Cash-short day</button><button class="economy-paper-key generated-key" type="button" data-generated-menu>Generated day</button><button type="button" class="economy-paper-key" data-shift-menu>Training shifts</button></div></div>'};
      if(rentView==='generated')return {kind:'generated-menu',title:'Plan a shop day',html:'<div class="generated-slip"><div class="seed-row"><label>Seed <input type="text" inputmode="numeric" aria-describedby="day-error" maxlength="10" pattern="[0-9]{1,10}" data-day-seed value="'+daySettings.seed+'" aria-label="Day seed, 0 to 4294967295"></label><button type="button" class="economy-paper-key" data-new-seed aria-label="Choose a new random seed">New seed</button></div><div class="day-levels"><label>Maths <select data-maths-level><option value="simple"'+(daySettings.maths==='simple'?' selected':'')+'>Simple</option><option value="mixed"'+(daySettings.maths==='mixed'?' selected':'')+'>Mixed</option></select></label><label>Cash <select data-cash-level><option value="standard"'+(daySettings.cashLevel==='standard'?' selected':'')+'>$100</option><option value="lean"'+(daySettings.cashLevel==='lean'?' selected':'')+'>$40</option></select></label></div><div class="day-actions"><button type="button" class="economy-paper-key" data-generated-back>Back</button><button type="button" class="economy-paper-key generated-key" data-start-generated>Open shop</button></div><small class="day-error" id="day-error" data-day-error role="status" aria-live="polite" hidden></small></div>'};
      return {kind:'shifts',title:'Training shifts',html:'<div class="shift-picker"><p>'+(shiftPage===0?'New shift · shop day on page 2':'Choose a shift · restarts play')+'</p><div class="shift-options">'+SHIFTS.slice(shiftPage===0?0:8,shiftPage===0?8:13).map(x=>'<button type="button" class="shift-card" data-shift-id="'+x.id+'" aria-label="'+(x.training?'Shift '+x.id+': '+x.title:x.title)+'" aria-pressed="'+(x.id===shift.shiftId)+'"><b>'+(x.training?x.id:'✦')+'</b><span>'+x.short+'</span></button>').join('')+(shiftPage===1?'<button type="button" class="economy-card" data-economy-menu aria-label="Shop economy demonstrations"><b>$</b><span>Shop economy</span></button>':'')+'</div></div>'};
    }
    case 'sign': return {kind:'sign',title:'Shop sign',html:'<div class="sign-detail"><span class="open-sign">'+(isClosed()?'CLOSED':'OPEN')+'</span><p>'+(shift.failureReason==='trust'?'Trust lost. Ring to replay.':shift.failureReason==='rent'?'Rent unpaid. Ring to replay.':isClosed()?'Ring the bell to replay.':'Ready to welcome the community.')+'</p></div>'};
    case 'radio': return {kind:'radio',title:'Workshop radio',html:'<div class="radio-detail"><div class="radio-face"><span class="radio-grille"></span><span class="radio-dial" aria-hidden="true">♫</span></div><div class="radio-settings"><p>Radio is quiet.</p><button type="button" class="motion-switch" aria-pressed="'+(motion==='reduced')+'">Reduce motion <span class="switch-state">'+(motion==='reduced'?'On':'System')+'</span></button></div></div>'};
    default: throw new Error('Unknown scene object: '+id);
  }
}
function render() {
  const content = describe(active);
  workbench.dataset.kind = content.kind;
  title.textContent = content.title;
  const ledgerTurn=active==='ledger'&&chosen().economy;
  pageTurn.hidden=content.kind!=='shifts'&&!ledgerTurn;
  if(ledgerTurn){
    pageTurn.textContent=ledgerView==='accounts'?'Receipts ›':'‹ Accounts';
    pageTurn.setAttribute('aria-label',ledgerView==='accounts'?'Show economy receipts':'Show economy accounts');
    delete workbench.dataset.shiftPage;
  }else if(!pageTurn.hidden){
    pageTurn.textContent=shiftPage===0?'8–12 ›':'‹ 1–7';
    pageTurn.setAttribute('aria-label',shiftPage===0?'Show training shifts 8 to 12':'Show practice and training shifts 1 to 7');
    workbench.dataset.shiftPage=String(shiftPage+1);
  }else delete workbench.dataset.shiftPage;
  body.innerHTML = content.html; // Trusted, local fixtures only; never insert player input here.
  if(content.kind==='generated-menu'){
    const normal=document.createElement('span');normal.dataset.dayTitle='';normal.textContent=content.title;
    const status=body.querySelector('[data-day-error]');title.replaceChildren(normal,status);
  }
}
function closeObject({restore=true}={}) {
  if (!active) return;
  const trigger = byId.get(active);
  const focusWasInside = workbench.contains(document.activeElement) || document.activeElement === document.body;
  trigger.setAttribute('aria-expanded','false');
  trigger.removeAttribute('data-active');
  active = null;
  workbench.hidden = true;
  body.replaceChildren();
  delete wall.dataset.expanded;
  if (restore && focusWasInside && trigger.getClientRects().length) trigger.focus({preventScroll:true});
}
function openObject(id,{focus=true,toggle=true}={}) {
  if (active === id) { if(toggle)closeObject();else render();return; }
  closeObject({restore:false});
  active = id;
  lotPage=0;
  if (id==='policy') guidePage='produce';
  if (id==='rent'){shiftPage=Number(shift.shiftId)>=8?1:0;rentView=chosen().economy?'rent':'shifts';}
  if (id==='ledger'){receiptPage=Math.max(0,shift.records.length-1);ledgerView='accounts';}
  const trigger = byId.get(id);
  trigger.setAttribute('aria-expanded','true');
  trigger.dataset.active = 'true';
  render();
  wall.dataset.expanded = id;
  workbench.hidden = false;
  if(id==='item')guideEvent({type:'inspect'});
  if(id==='policy')guideEvent({type:'guide',page:guidePage});
  if(focus)title.focus({preventScroll:true});
}
for (const trigger of triggers) {
  trigger.setAttribute('aria-controls','object-workbench');
  trigger.setAttribute('aria-expanded','false');
  trigger.addEventListener('click', () => openObject(trigger.dataset.preview));
}
closeKey.addEventListener('click', () => closeObject());
pageTurn.addEventListener('click',()=>{if(active==='rent'&&rentView==='shifts')shiftPage=1-shiftPage;else if(active==='ledger'&&chosen().economy)ledgerView=ledgerView==='accounts'?'receipts':'accounts';else return;render();pageTurn.focus({preventScroll:true});});
function setDayError(message=''){
  const status=title.querySelector('[data-day-error]'),normal=title.querySelector('[data-day-title]');
  if(!status||!normal)return;
  status.textContent=message;status.hidden=!message;normal.hidden=!!message;
}
body.addEventListener('input',event=>{
  if(active==='rent'&&rentView==='generated'&&event.target.matches('[data-day-seed]')){
    event.target.removeAttribute('aria-invalid');setDayError();
  }
});
body.addEventListener('click', event => {
  if(event.target.closest('[data-lot-step]')&&active?.startsWith('stock-')){
    const key=active.slice(6), lots=key==='compost-only'?compostLots(shift.lots):lotsForShelf(shift.lots,key);
    if(lots.length>1){lotPage=(lotPage+1)%lots.length;render();body.querySelector('[data-lot-step]').focus({preventScroll:true});}return;
  }
  if(active==='rent'&&event.target.closest('[data-economy-menu]')){rentView='economy';render();title.focus({preventScroll:true});return;}
  if(active==='rent'&&event.target.closest('[data-shift-menu]')){rentView='shifts';shiftPage=0;render();title.focus({preventScroll:true});return;}
  if(active==='rent'&&event.target.closest('[data-generated-menu]')){
    if(chosen().generated)daySettings={seed:chosen().seed,maths:chosen().maths,cashLevel:chosen().cashLevel};
    rentView='generated';render();title.focus({preventScroll:true});return;
  }
  if(active==='rent'&&event.target.closest('[data-generated-back]')){rentView='economy';render();title.focus({preventScroll:true});return;}
  if(active==='rent'&&rentView==='generated'&&event.target.closest('[data-new-seed]')){
    let next=freshSeed();if(next===validSeed(body.querySelector('[data-day-seed]').value))next=(next+1)>>>0;
    body.querySelector('[data-day-seed]').value=String(next);body.querySelector('[data-day-seed]').removeAttribute('aria-invalid');setDayError();
    body.querySelector('[data-day-seed]').focus({preventScroll:true});return;
  }
  if(active==='rent'&&rentView==='generated'&&event.target.closest('[data-start-generated]')){
    const input=body.querySelector('[data-day-seed]'),seed=validSeed(input.value);
    if(seed===null){setDayError('Seed: 0–4294967295');input.setAttribute('aria-invalid','true');input.focus({preventScroll:true});return;}
    input.removeAttribute('aria-invalid');
    daySettings={seed,maths:body.querySelector('[data-maths-level]').value,cashLevel:body.querySelector('[data-cash-level]').value};
    const result=generateDay(daySettings);
    if(result.status!=='ok'){setDayError('Try a new seed');return;}
    chooseShift('generated',{definition:result.shift});return;
  }
  const selection=event.target.closest('[data-shift-id]');
  if(selection&&active==='rent'){chooseShift(selection.dataset.shiftId);return;}
  const coach=event.target.closest('[data-coach-action]');
  if(coach&&active==='sprig'){coachAction(coach.dataset.coachAction);return;}
  const ledgerKey=event.target.closest('[data-receipt]');
  if(ledgerKey&&active==='ledger'&&!ledgerKey.disabled){receiptPage+=Number(ledgerKey.dataset.receipt);render();const key=body.querySelector('[data-receipt="'+ledgerKey.dataset.receipt+'"]');(key.disabled?body.querySelector('[data-receipt]:not(:disabled)')||title:key).focus({preventScroll:true});}
  const tab = event.target.closest('[data-guide-page]');
  if (tab && active==='policy') {
    guidePage = tab.dataset.guidePage;
    guideEvent({type:'guide',page:guidePage});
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

function guideEvent(event){
  const next=tutorialEvent(tutorial,event,currentVisit);
  if(next===tutorial)return;
  tutorial=next;
  syncCoach();
  if(active==='sprig'&&!working)render();
}
function syncCoach(){
  const v=tutorialView(tutorial,currentVisit,shift.phase);
  shop.dataset.tutorial=tutorial.step;
  const robot=byId.get('sprig'), tag=robot.querySelector('.coach-tag');
  const target=v.target&&({sprig:robot,item:byId.get('item'),policy:byId.get('policy'),calculator:shop.querySelector('.calculator'),till:shop.querySelector('.register'),bell:shop.querySelector('.talk-next')}[v.target]);
  // The pointing pose and light are visual cues, not overlays or hit targets.
  for(const el of shop.querySelectorAll('[data-coach-target]'))el.removeAttribute('data-coach-target');
  if(target)target.dataset.coachTarget='true';
  tag.hidden=!v.target;
  tag.textContent=v.tag;
  robot.setAttribute('aria-label','Sprig, helper robot'+(v.target?', '+v.tag:''));
  robot.querySelector('.art use').setAttribute('href','assets/objects.svg#'+(v.target==='policy'?'sprig-point-up':v.target&&v.target!=='sprig'?'sprig-point-right':'sprig'));
  const live=shop.querySelector('#coach-live');
  const msg=v.target?'Sprig: '+v.line:'';
  if(live.textContent!==msg)live.textContent=msg;
}
function coachAction(action){
  if(shift.phase!=='trading')return;
  if(action==='start'){guideEvent({type:'start'});title.focus({preventScroll:true});}
  else if(action==='pause'){guideEvent({type:'pause'});closeObject();}
  else if(action==='inspect')openObject('item');
  else if(action==='guide')openObject('policy');
  else if(action==='calculate'){guideEvent({type:'calculate'});shop.querySelector('.calc-screen').focus({preventScroll:true});}
  else if(action==='focus-calc')shop.querySelector('.calc-screen').focus({preventScroll:true});
  else if(action==='mental'){guideEvent({type:'mental'});price.focus({preventScroll:true});}
  else if(action==='focus-till')price.focus({preventScroll:true});
}
function chooseShift(id,options={}){
  if(!customerController?.canSwitch())return;
  shift=createShift(id,options);const next=activeShift(shift);
  tutorial=createTutorial();working=null;receiptPage=0;ready=false;
  closeObject({restore:false});
  customerController.switchVisits(next.visits);
  byId.get('rent').focus({preventScroll:true});
}
function isClosed(){return shift.phase==='complete'||shift.phase==='failed';}
function trustLabel(){const band=trustBand(shift.trust);return band[0].toUpperCase()+band.slice(1);}
function plantArt(){const band=trustBand(shift.trust);return band==='healthy'?'potplant':'potplant-'+band;}
function sync(){
  shop.dataset.shift=shift.phase;
  if(shift.failureReason)shop.dataset.failure=shift.failureReason;else delete shop.dataset.failure;
  shop.dataset.trainingShift=shift.shiftId;
  if(chosen().generated){shop.dataset.daySeed=String(chosen().seed);shop.dataset.dayMaths=chosen().maths;shop.dataset.dayCash=chosen().cashLevel;}
  else{delete shop.dataset.daySeed;delete shop.dataset.dayMaths;delete shop.dataset.dayCash;}
  const selected=chosen(), training=selected.training, economy=selected.economy;
  shop.querySelector('.drawer strong').textContent=training?shift.records.length+'/'+selected.visits.length:dollars(economy?economySummary(shift).availableCents:shift.cashCents);
  shop.querySelector('.drawer > span').textContent=training?'Served':economy?'Available':'Cash';
  const notice=byId.get('rent');
  notice.querySelector('.rent-paper > span').textContent=training?'Shift '+selected.id:economy?'Rent':'Practice';
  notice.querySelector('.rent-paper strong').textContent=economy?'$25':'No rent';
  notice.querySelector('.rent-paper small').textContent=economy?(shift.failureReason==='trust'?'Not settled':{open:'Due at close',closed:'Paid',failed:'Unpaid'}[shift.economyStatus]):training?shift.records.length+'/'+selected.visits.length+' visitors':'4 visitors';
  notice.setAttribute('aria-label',economy?'Rent notice, '+dollars(shift.rentCents)+', '+shift.economyStatus:'Choose training shift; '+selected.title+', '+shift.records.length+' of '+selected.visits.length+' visitors served; no rent');
  notice.querySelector('.prop-tip').textContent=economy?'Rent and shift choices':'Choose a training shift';
  const plant=shop.querySelector('[data-preview=trust]');
  plant.setAttribute('aria-label','Community plant, trust '+shift.trust+' percent');
  plant.dataset.health=trustBand(shift.trust);
  plant.querySelector('.art use').setAttribute('href','assets/objects.svg#'+plantArt());
  plant.querySelector('.plant-tag').textContent='Trust '+shift.trust+'%';
  const trustLive=shop.querySelector('#trust-live');
  const latest=shift.communityEvents.at(-1);
  const announcement='Community trust '+shift.trust+' percent, '+trustLabel()+'.'+(shift.failureReason==='trust'?' Shop closed because trust was lost.':latest&&latest.delta!==0?' '+(latest.delta>0?'Gained ':'Lost ')+Math.abs(latest.delta)+' points.':'');
  if(trustLive.textContent!==announcement)trustLive.textContent=announcement;
  if(active==='trust')render();
  const sign=shop.querySelector('[data-preview=sign]');
  sign.querySelector('.open-sign').textContent=isClosed()?'CLOSED':'OPEN';
  sign.setAttribute('aria-label',isClosed()?'Shop closed sign':'Shop open sign');
  for(const key of Object.keys(STOCK)){
    const summary=stockSummary(shift,key),el=shop.querySelector('[data-preview=stock-'+key+']');
    el.querySelector('.stock-tag b').textContent='×'+summary.quantity;
    el.setAttribute('aria-label',STOCK[key].name+', '+summary.quantity+' in stock');
    el.querySelector('.prop-tip').textContent=STOCK[key].name+' · '+summary.quantity+' on shelf';
  }
  const bin=byId.get('stock-compost-only'), discarded=quantityOf(compostLots(shift.lots));
  bin.querySelector('b').textContent='×'+discarded;
  bin.setAttribute('aria-label','Compost-only bin, '+discarded+' items, not for sale');
  confirm.disabled=!ready||shift.phase!=='trading';
  price.readOnly=shift.phase!=='trading'||!ready;
  syncCoach();
}
function setReceipt(kind,text){
  shop.querySelector('.register').dataset.receipt=kind;
  receiptStatus.textContent=text;
}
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
    setReceipt('invalid',result.reason==='funds'?'Not enough available cash.':result.reason==='receipt'?'Return receipt invalid.':result.reason==='amount'?'Receipt amount mismatch.':'Stock unavailable.');return;
  }
  if(result.status==='incorrect'){
    price.setAttribute('aria-invalid','true');
    working=result.solution;
    const failed=shift.phase==='failed';
    guideEvent({type:failed?'failed':'mistake'});
    setReceipt('wrong',failed?'Trust lost. Replay.':'Check the price.');
    const line=customerReaction(currentVisit.customer.id,currentVisit.item.direction,'incorrect',{errorDirection:result.direction,failed});
    customerController.react({kind:failed?'failed':'incorrect',face:currentVisit.customer.id+'-concerned',line});
    openObject('sprig',{focus:false,toggle:false});
    if(!failed)price.focus({preventScroll:true});
    else shop.querySelector('.talk-next').focus({preventScroll:true});
    return;
  }
  if(result.status==='correct'){
    working=null;guideEvent({type:'settled'});price.removeAttribute('aria-invalid');
    price.value=dollars(result.record.amountCents).slice(1);
    setReceipt('paid',currentVisit.item.direction==='record'?'RECORDED':currentVisit.item.direction==='buy'?'PAID':currentVisit.item.direction==='return'?'REFUNDED':'RECEIVED');
    receiptPage=shift.records.length-1;
    if(active==='sprig')closeObject({restore:false});
    else if(active==='ledger'||active?.startsWith('stock-')||active==='trust')render();
    customerController.react({kind:'correct',face:currentVisit.customer.id,line:customerReaction(currentVisit.customer.id,currentVisit.item.direction,'correct',{corrected:result.corrected})});
    // The next bell is available after the receipt/coin motion; state already committed.
    const receipt=shop.querySelector('.receipt');
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&shop.dataset.motion!=='reduced'){
      receipt.animate([{transform:'translateY(4px)',opacity:.65},{transform:'none',opacity:1}],{duration:220,easing:'ease-out'});
    }
    void customerController.exchange(['buy','return'].includes(currentVisit.item.direction));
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
  onVisitChange(visit){currentVisit=visit;working=null;tutorial=tutorialEvent(tutorial,{type:'visit',index:shift.index},visit);calculator.reset();price.removeAttribute('aria-invalid');setReceipt('','');if(active==='item'||active==='sprig'||active==='policy'||active?.startsWith('stock-'))render();sync();},
  onReady(value){ready=value;sync();},
  onNext(visit){shift=advanceShift(shift,visit.id);if(isClosed()){guideEvent({type:shift.phase==='failed'?'failed':'complete'});setReceipt(shift.phase==='failed'?'wrong':'paid',shift.phase==='failed'?(shift.failureReason==='trust'?'TRUST LOST':'RENT UNPAID'):chosen().economy?'RENT PAID':'SHIFT COMPLETE');if(active==='sprig'||active==='item')closeObject({restore:false});}if(active==='sign'||active==='ledger'||active==='rent')render();sync();if(shift.phase==='complete'&&(chosen().training||chosen().economy)){ledgerView='accounts';openObject('ledger',{focus:false,toggle:false});}if(shift.phase==='failed'&&shift.failureReason==='rent'){rentView='rent';openObject('rent',{focus:false,toggle:false});}return shift.phase;},
  onReplay(){shift=createShift(shift.shiftId,{definition:shift.generatedDay});working=null;tutorial=createTutorial();receiptPage=0;closeObject({restore:false});sync();}
});
sync();

