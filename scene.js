import {entryIntent,readMotion,writeMotion} from './navigation.js';
import {economySummary} from './economy.js';
import {createCampaign,campaignSubmit,campaignAdvance,campaignRollover,campaignSummary,dailySummary} from './campaign.js';
import {localCampaignStore,SAVE_KEY} from './campaign-save.js';
import {problemForVisit} from './visit-pricing.js';
import {solveProblem} from './percentage-engine.js';
import {trustBand,communitySummary,customerReaction} from './community.js';
import {createTutorial,tutorialEvent,tutorialView} from './tutorial.js';
import {createShift,activeShift,submitPrice,advanceShift,stockSummary,STOCK,signedMoney} from './transactions.js';
import {generateDay} from './customer-generator.js';
import {lotsForShelf,compostLots,quantityOf} from './inventory.js';
import {mountCalculator} from './calculator.js';
import {SHIFTS,rulesForShift,effectiveSkill} from './training-shifts.js';
import {mountCustomers} from './customers.js';
import {documentView} from './visit-pricing.js';
import {VISITS,dollars} from './visits.js';
import {localProgressStore,PROGRESS_KEY,awardShift,awardCampaign,starsFor,starText,starLabel,keepsake} from './progress.js';
import {applyKeepsakes,sprigHref,flagNewKeepsake} from './keepsakes.js';
import {createSoundPlayer,cuesFor,readSound,writeSound,SOUND_KEY} from './sound.js';
import {localCompletions,completionFor} from './completions.js';
import {readClassCode,startSeed,dayNotOpened,createTour,tourEvent,tourView,readTourDone,writeTourDone} from './onboarding.js';
import {VERSION_LABEL} from './version.js';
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
let motion = readMotion(()=>window.localStorage);
shop.dataset.motion=motion;
let currentVisit = VISITS[0];
let shift=createShift(), ready=false, working=null, receiptPage=0, tutorial=createTutorial();
// PR18A: a campaign day starts CLOSED with an empty window until the player flips the sign.
let awaitingCampaign=['new','resume'].includes(entryIntent(location.search)), openedDay=0, tour=null;
const shopClosedNow=()=>awaitingCampaign||(!!campaign&&dayNotOpened(campaign)&&openedDay!==campaign.day);
if(awaitingCampaign)shop.dataset.shopClosed='true';
const price=shop.querySelector('#price'), confirm=shop.querySelector('.confirm'), receiptStatus=shop.querySelector('#receipt-status');
const calculator=mountCalculator(shop.querySelector('.calculator'),{onPress(key,result){sound.event({type:'key'});if(key==='=')guideEvent({type:'equals',...result});}});
let customerController;
const store=localCampaignStore(()=>window.localStorage);
// PR16: rewards live in a separate record; the campaign slot is never touched here.
const progressStore=localProgressStore(()=>window.localStorage);
let progress=progressStore.read(), keepsakeNews=[], keepsakeNoteOpen=false;
applyKeepsakes(document.documentElement,progress.record);
// PR17: audio (off by default) and exploratory completion ticks; both cosmetic.
const sound=createSoundPlayer({storage:()=>window.localStorage});
const completions=localCompletions(()=>window.localStorage);
const BANDS=['critical','struggling','healthy','thriving'];
function syncSoundState(){const s=readSound(()=>window.localStorage);if(s.on)document.documentElement.dataset.sound=s.volume;else delete document.documentElement.dataset.sound;const r=shop.querySelector('[data-preview=radio]');r?.setAttribute('aria-label','Radio and settings, sound '+(s.on?'on':'off'));}
// Hints show on hover, tap and user keyboard focus; programmatic focus
// restoration keeps the outline but never pops a hint over neighbours.
let navKeyAt=-1e9;
document.addEventListener('keydown',e=>{if(e.key==='Tab'||e.key.startsWith('Arrow'))navKeyAt=performance.now();},true);
document.addEventListener('focusin',e=>{const prop=e.target.closest?.('.prop');if(prop&&performance.now()-navKeyAt>300)prop.dataset.quietFocus='true';},true);
document.addEventListener('focusout',e=>{e.target.closest?.('.prop')?.removeAttribute('data-quiet-focus');},true);
document.addEventListener('pointerdown',e=>{e.target.closest?.('.prop')?.removeAttribute('data-quiet-focus');},true);
let slot=store.read(), campaign=null, parked=slot.campaign||null, saveStatus=slot.status, campaignMessage='';
let historyIndex=0, archiveIndex=0, leaseRelease=null, lease=false, leasePending=false, leaseUnavailable=false;
const saveLabels={ok:'Saved on this device',empty:'No saved campaign',invalid:'Save unreadable',unavailable:'Storage unavailable',unsaved:'Not saved',conflict:'Save in use or changed'};
function saveLabel(){return saveLabels[saveStatus]||'Not saved';}
// Keep an exclusive Web Lock while this tab plays the slot. The store also
// compares the previous raw value/revision before every synchronous commit.
async function acquireCampaignLease(){
  if(lease)return true;
  if(leasePending)return false;
  if(!navigator.locks?.request){leaseUnavailable=true;return false;}
  leasePending=true;
  return new Promise(resolve=>{
    navigator.locks.request(SAVE_KEY,{mode:'exclusive',ifAvailable:true},lock=>{
      leasePending=false;
      if(!lock){resolve(false);return;}
      lease=true;resolve(true);
      return new Promise(done=>{leaseRelease=done;});
    }).catch(()=>{leasePending=false;resolve(false);});
  });
}
function releaseCampaignLease(){
  lease=false;if(leaseRelease){const release=leaseRelease;leaseRelease=null;release();}
}
function saveCampaign({reset=false}={}){
  parked=campaign;
  if(!lease){saveStatus=leaseUnavailable?'unavailable':'conflict';return;}
  const next=store.write(campaign,slot,{reset});
  saveStatus=next.status;
  if(next.status==='ok')slot=next;
}
window.addEventListener('storage',e=>{
  if(e.key!==SAVE_KEY&&e.key!==null)return;
  if(campaign||parked){if(e.newValue!==slot.token){saveStatus='conflict';if(campaign)sync();if(active==='rent')render();}}
  else{slot=store.read();parked=slot.campaign||null;saveStatus=slot.status;if(active==='rent')render();}
});

window.addEventListener('storage',e=>{if(e.key===SOUND_KEY||e.key===null){syncSoundState();if(active==='radio')render();}if(e.key!==PROGRESS_KEY&&e.key!==null)return;progress=progressStore.read();applyKeepsakes(document.documentElement,progress.record);syncCoach();});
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
function campaignLedger(){
  const days=[...campaign.history,dailySummary(campaign)];
  historyIndex=Math.min(historyIndex,days.length-1);
  const d=days[historyIndex],c=campaignSummary(campaign),past=historyIndex<days.length-1;
  if(ledgerView==='archive'){
    archiveIndex=Math.min(archiveIndex,Math.max(0,d.records.length-1));
    const record=d.records[archiveIndex];
    return {kind:'ledger',title:'Day '+d.day+' receipts',html:'<div class="ledger-page economy-journal"><div class="ledger-pages"><button type="button" class="ledger-key" data-archive-step="-1" aria-label="Previous archived receipt" '+(archiveIndex===0?'disabled':'')+'>‹</button><div class="economy-receipt-heading"><small>READ ONLY · '+(d.records.length?archiveIndex+1:0)+'/'+d.records.length+'</small><strong>'+(record?record.item:'No entries')+'</strong></div><button type="button" class="ledger-key" data-archive-step="1" aria-label="Next archived receipt" '+(archiveIndex>=d.records.length-1?'disabled':'')+'>›</button></div>'+(record?'<div class="account-receipt">'+account(record.direction==='record'?'Recorded':'Cash change',record.direction==='record'?record.amountCents:record.cashDelta,'archive-cash')+account('Tax change',record.taxDelta||0,'archive-tax')+'<small>'+record.id+'</small></div>':'')+'</div>'};
  }
  return {kind:'ledger',title:'History',html:'<div class="ledger-page campaign-history"><div class="ledger-pages"><button type="button" class="ledger-key" data-history-step="-1" aria-label="Previous day" '+(historyIndex===0?'disabled':'')+'>‹</button><strong data-history-day>Day '+d.day+' · '+c.daysSurvived+' survived</strong><button type="button" class="ledger-key" data-history-step="1" aria-label="Next day" '+(historyIndex===days.length-1?'disabled':'')+'>›</button></div><div class="campaign-accounts">'+account('Available',d.availableCents,'history-cash')+account(past?'Tax sent':'Tax owed',past?d.taxRemittedCents:d.taxCents,'history-tax')+account('Profit',d.profitCents,'history-profit')+account('Rent paid',d.rentPaidCents,'history-rent')+'</div><small data-campaign-totals>All: first try '+c.firstAttemptCorrect+'/'+c.completed+' · Happy '+c.satisfied+' · Reassured '+c.reassured+'</small></div>'};
}
const campaignButton=(attr,label,disabled=false)=>'<button type="button" class="economy-paper-key" '+attr+(disabled?' disabled':'')+'>'+label+'</button>';
function campaignPanel(){
  const status=saveLabel();
  const actions=(...items)=>'<div class="campaign-actions">'+items.join('')+'</div>';
  const slip=(title,html)=>({kind:'campaign-menu',title,html:'<div class="campaign-slip">'+html+'</div>'});
  if(rentView==='campaign-confirm'){
    const message=slot.status==='empty'?'Open a new shop? Begin your campaign.':slot.status==='unavailable'?'Storage unavailable. This shop may not save.':slot.status==='invalid'?'Start a new shop? This replaces the unreadable save.':'Start a new shop? This replaces the saved campaign.';
    return slip('New campaign?', '<p>'+message+'</p>'+actions(campaignButton('data-campaign-cancel','Cancel'),campaignButton('data-campaign-confirm','Start new')));
  }
  if(rentView==='campaign-status'&&campaign){
    const s=campaign.shift,e=economySummary(s),closed=s.phase==='complete',failed=s.phase==='failed';
    const headline=failed?(s.failureReason==='trust'?'Trust lost · rent not settled':'Rent unpaid · campaign ended'):closed?'Rent paid · day survived':'Shop open · rent '+dollars(e.rentCents);
    const note=campaignMessage||(closed?'Next day sends tax '+dollars(e.taxCents):failed?'No automatic replay.':'Available '+dollars(e.availableCents));
    return slip('Campaign · Day '+campaign.day,'<p class="campaign-status-line" data-campaign-result>'+headline+'</p><p data-campaign-note>'+note+'</p>'+actions(
      closed?campaignButton('data-campaign-next','Next day'):campaignButton('data-campaign-rent','Rent notice'),
      campaignButton('data-campaign-leave','Leave to shifts'),campaignButton('data-campaign-menu','Campaign choices'))+'<small role="status" data-save-status>'+status+'</small>'+(keepsakeNews.length&&closed?keepsakeNote('small'):''));
  }
  const resume=campaign||parked;
  return slip('Campaign shop','<p data-save-status role="status">'+status+(resume?' · Day '+resume.day:'')+'</p>'+actions(
    campaignButton('data-campaign-resume',resume?'Resume Day '+resume.day:'Resume',!resume),
    campaignButton('data-campaign-new','New campaign'),
    campaignButton('data-campaign-reload','Load saved slot',saveStatus!=='conflict'&&saveStatus!=='unsaved'&&saveStatus!=='unavailable'),
    campaignButton('data-campaign-back','Back')));
}
function economyLedger(){
  if(campaign&&['history','archive'].includes(ledgerView))return campaignLedger();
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
    '<button type="button" class="economy-paper-key" '+(campaign?'data-campaign-status>Campaign':'data-shift-menu>Shift choices')+'</button></div>'};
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
      return {kind:'ledger',title:'Shop ledger',html:'<div class="ledger-spread"><div class="ledger-page"><small>'+(training?'SHIFT '+chosen().id:'PRACTICE')+'</small><strong>'+(training?'First try':'Cash')+'</strong><b>'+(training?shift.firstAttemptCorrect+'/'+records.length:dollars(shift.cashCents))+'</b><span class="ledger-rule"></span><strong>'+(chosen().skill>=8?'Visits':'Trades')+'</strong><b>'+records.length+'/'+chosen().visits.length+'</b>'+(training&&shift.phase==='complete'?ledgerStars():'')+'</div><div class="ledger-page journal"'+(training&&keepsakeNoteOpen?' data-keepsake-open':'')+'>'+(training&&keepsakeNoteOpen?journal.replace('<div class="ledger-pages">',keepsakeNote('p')+'<div class="ledger-pages">'):journal)+'</div></div>'};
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
      const tv=tourView(tour);
      if(tv){
        const key=(a,label,cls)=>'<button type="button" class="'+cls+'" data-tour-action="'+a+'">'+label+'</button>';
        return {kind:'coach',title:'Sprig',html:'<div class="coach-note tour-note" data-tour-step="'+tv.step+'" data-tour-target="'+tv.target+'"><div class="coach-message"><svg class="art detail-art" aria-hidden="true" focusable="false"><use href="'+sprigHref(progress.record,tv.target==='sprig'?'sprig':'sprig-point-right')+'"/></svg><div><small>Shop tour · '+tv.step+'/'+tv.total+'</small><p>'+tv.line+'</p></div></div><div class="coach-actions">'+(tv.canBack?key('back','Back','coach-mental'):'')+(tv.canNext?key('next',tv.last?'Let’s trade':'Next','coach-button'):'')+key('skip','Skip tour','coach-mental')+'</div></div>'};
      }
      if(campaign&&shopClosedNow())return {kind:'coach',title:'Sprig',html:'<div class="coach-note"><div class="coach-message"><svg class="art detail-art" aria-hidden="true" focusable="false"><use href="'+sprigHref(progress.record,'sprig-point-right')+'"/></svg><div><small>Before we open</small><p>The shop is closed. Flip the sign to open it.</p></div></div><div class="coach-actions"><button type="button" class="coach-button" data-tour-action="start">Shop tour</button><button type="button" class="coach-mental" data-storefront>Back to storefront</button></div></div>'};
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
      return {kind:'coach',title:'Sprig',html:'<div class="coach-note"><div class="coach-message"><svg class="art detail-art" aria-hidden="true" focusable="false"><use href="'+sprigHref(progress.record,'sprig-point-right')+'"/></svg>'+'<div><small>'+v.level+'</small><p>'+v.line+'</p></div></div>'+(v.formula?'<p class="coach-formula">'+v.formula+'</p>':'')+'<div class="coach-actions">'+action+mental+pause+'</div></div>'};
    }
    case 'trust': {
      const c=communitySummary(shift);
      return {kind:'trust',title:'Community plant',html:'<div class="plant-detail" data-health="'+c.band+'">'+art(plantArt())+'<div class="plant-note">'+fact('Community trust',c.trust+'% · '+trustLabel())+'<p data-community="accuracy">First try '+c.firstAttemptCorrect+'/'+c.completed+'</p><p data-community="completion">Served '+c.completed+'/'+chosen().visits.length+'</p><p data-community="satisfaction">Happy '+c.satisfied+' · Reassured '+c.reassured+'</p></div></div>'};
    }
    case 'clock': return {kind:'clock',title:'Shop clock',html:paper('Day '+(campaign?.day||1),isClosed()&&campaign?'Closed':'9:00 am',campaign?saveLabel():'The morning shift begins.')};
    case 'rent': {
      if(['campaign-menu','campaign-status','campaign-confirm'].includes(rentView))return campaignPanel();
      if(rentView==='rent')return rentNotice();
      if(rentView==='economy')return {kind:'economy-menu',title:'Shop economy',html:'<div class="economy-menu"><p>Real cash · tax · rent</p><div class="economy-choices"><button class="economy-paper-key" type="button" data-shift-id="economy">Shop day</button><button class="economy-paper-key" type="button" data-shift-id="economy-tight">Cash-short day</button><button class="economy-paper-key generated-key" type="button" data-generated-menu>Generated day</button><button type="button" class="economy-paper-key" data-campaign-menu>Campaign</button><button type="button" class="economy-paper-key" data-shift-menu>Training shifts</button></div></div>'};
      if(['generated','campaign-settings'].includes(rentView))return {kind:'generated-menu',title:rentView==='campaign-settings'?'Plan a campaign':'Plan a shop day',html:'<div class="generated-slip">'+classNote()+'<div class="day-levels"><label>Maths <select data-maths-level><option value="simple"'+(daySettings.maths==='simple'?' selected':'')+'>Simple</option><option value="mixed"'+(daySettings.maths==='mixed'?' selected':'')+'>Mixed</option></select></label><label>Cash <select data-cash-level><option value="standard"'+(daySettings.cashLevel==='standard'?' selected':'')+'>$100</option><option value="lean"'+(daySettings.cashLevel==='lean'?' selected':'')+'>$40</option></select></label></div><div class="day-actions"><button type="button" class="economy-paper-key" data-generated-back>Back</button><button type="button" class="economy-paper-key generated-key" data-start-generated>'+(rentView==='campaign-settings'?'Review start':'Open shop')+'</button></div><small class="day-error" id="day-error" data-day-error role="status" aria-live="polite" hidden></small></div>'};
      return {kind:'shifts',title:'Training shifts',html:'<div class="shift-picker"><p>'+(shiftPage===0?'New shift · shop day on page 2':'Choose a shift · restarts play')+'</p><div class="shift-options">'+SHIFTS.slice(shiftPage===0?0:8,shiftPage===0?8:13).map(x=>'<button type="button" class="shift-card" data-shift-id="'+x.id+'" aria-pressed="'+(x.id===shift.shiftId)+'"><b>'+(x.training?x.id:'✦')+'</b><span>'+x.short+'</span><span class="sr-only">'+(x.training?', Shift '+x.id+': '+x.title:', '+x.title)+'</span></button>').join('')+(shiftPage===1?'<button type="button" class="economy-card" data-economy-menu aria-label="Shop economy demonstrations"><b>$</b><span>Shop economy</span></button>':'')+'</div></div>'};
    }
    case 'sign': return {kind:'sign',title:'Shop sign',html:'<div class="sign-detail"><span class="open-sign">'+(isClosed()?'CLOSED':'OPEN')+'</span><p>'+(campaign&&isClosed()?'Campaign closed. Ring for choices.':shift.failureReason==='trust'?'Trust lost. Ring to replay.':shift.failureReason==='rent'?'Rent unpaid. Ring to replay.':isClosed()?'Ring the bell to replay.':'Ready to welcome the community.')+'</p><button type="button" class="economy-paper-key" data-storefront>Return to storefront</button></div>'};
    case 'radio': return {kind:'radio',title:'Workshop radio',html:'<div class="radio-detail"><div class="radio-face"><span class="radio-grille"></span><span class="radio-dial" aria-hidden="true">♫</span></div><div class="radio-settings">'+soundControls()+'<button type="button" class="motion-switch" aria-pressed="'+(motion==='reduced')+'">Reduce motion <span class="switch-state">'+(motion==='reduced'?'On':'System')+'</span></button></div></div>'};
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
    const tab=ledgerView==='accounts'?['Receipts ›','Show economy receipts']:campaign&&ledgerView==='receipts'?['History ›','Show campaign history']:campaign&&ledgerView==='history'?['Archive ›','Show archived receipts']:['‹ Accounts','Show economy accounts'];
    pageTurn.textContent=tab[0];pageTurn.setAttribute('aria-label',tab[0].replace(/[‹›]/g,'').trim()+', '+tab[1].toLowerCase());
    delete workbench.dataset.shiftPage;
  }else if(!pageTurn.hidden){
    pageTurn.textContent=shiftPage===0?'8–12 ›':'‹ 1–7';
    pageTurn.setAttribute('aria-label',shiftPage===0?'8–12, show training shifts 8 to 12':'1–7, show practice and training shifts 1 to 7');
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
  if (id==='rent'){shiftPage=Number(shift.shiftId)>=8?1:0;rentView=campaign?'campaign-status':chosen().economy?'rent':'shifts';}
  if (id==='ledger'){receiptPage=Math.max(0,shift.records.length-1);ledgerView='accounts';historyIndex=campaign?.history.length||0;archiveIndex=0;}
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
byId.get('sign').addEventListener('click',event=>{if(campaign&&shopClosedNow()){event.stopImmediatePropagation();openShop();}},true);
// Object hints are drawn in one top-level layer so neighbouring objects and their
// containers can never paint over or clip them. Each object's own .prop-tip still
// decides when a hint shows (hover, keyboard focus, quiet focus, open object) and
// remains its accessible description; this layer only mirrors the visible one.
const sceneHint=document.getElementById('scene-hint');
let hintFrame=0;
function placeHint(){
  hintFrame=0;
  // Several can be showing at once (keyboard focus on one object, pointer over another):
  // the object under the pointer wins, as the most recent thing the player reached for.
  const shown=[...shop.querySelectorAll('.prop .prop-tip')].filter(t=>{const cs=getComputedStyle(t);return cs.visibility==='visible'&&+cs.opacity>0&&!t.closest('[inert]');});
  const tip=shown.find(t=>t.closest('.prop').matches(':hover'))||shown[0];
  if(!tip){if(!sceneHint.hidden)sceneHint.hidden=true;delete sceneHint.dataset.for;return;}
  const owner=tip.closest('.prop'),r=owner.getBoundingClientRect();
  if(sceneHint.textContent!==tip.textContent)sceneHint.textContent=tip.textContent;
  sceneHint.dataset.for=owner.dataset.preview||'';sceneHint.hidden=false;
  const w=sceneHint.offsetWidth,h=sceneHint.offsetHeight,gap=6,edge=4;
  // Prefer above the object, then below, then beside it; always inside the window.
  let top=r.top-h-gap;
  if(top<edge)top=r.bottom+gap;
  if(top+h>innerHeight-edge)top=Math.max(edge,Math.min(innerHeight-h-edge,r.top+(r.height-h)/2));
  let left=r.left+(r.width-w)/2;
  if(top<r.bottom&&top+h>r.top)left=r.right+gap+w<=innerWidth-edge?r.right+gap:r.left-gap-w;
  left=Math.max(edge,Math.min(innerWidth-w-edge,left));
  sceneHint.style.left=Math.round(left)+'px';sceneHint.style.top=Math.round(top)+'px';
}
const refreshHint=()=>{if(!hintFrame)hintFrame=requestAnimationFrame(placeHint);};
for(const type of ['pointerover','pointerout','focusin','focusout','keydown','click'])document.addEventListener(type,refreshHint,true);
window.addEventListener('resize',refreshHint);
new MutationObserver(list=>{if(list.some(m=>!sceneHint.contains(m.target)))refreshHint();}).observe(shop,{subtree:true,attributes:true,attributeFilter:['data-active','data-quiet-focus','aria-expanded','inert','hidden'],characterData:true,childList:true});
shop.dataset.hintLayer='on';
closeKey.addEventListener('click', () => closeObject());
pageTurn.addEventListener('click',()=>{if(active==='rent'&&rentView==='shifts')shiftPage=1-shiftPage;else if(active==='ledger'&&chosen().economy)ledgerView=ledgerView==='accounts'?'receipts':campaign&&ledgerView==='receipts'?'history':campaign&&ledgerView==='history'?'archive':'accounts';else return;render();pageTurn.focus({preventScroll:true});});
function setDayError(message=''){
  const status=title.querySelector('[data-day-error]'),normal=title.querySelector('[data-day-title]');
  if(!status||!normal)return;
  status.textContent=message;status.hidden=!message;normal.hidden=!!message;
}
async function enterCampaign(c,{start=false}={}){
  if(!customerController?.canSwitch()||leasePending)return;
  const view=rentView;
  const locked=await acquireCampaignLease();
  if(active!=='rent'||rentView!==view||!customerController.canSwitch()){if(!campaign)releaseCampaignLease();return;}
  campaign=c;parked=c;campaignMessage='';
  if(!locked)saveStatus=leaseUnavailable?'unavailable':'conflict';
  if(start)saveCampaign({reset:true});
  else if(locked&&slot.token!==undefined){
    // Reloading into the scene does not create a revision.
    try{if(window.localStorage.getItem(SAVE_KEY)!==slot.token)saveStatus='conflict';}catch{saveStatus='unavailable';}
  }
  shift=c.shift;tutorial=createTutorial();working=null;receiptPage=Math.max(0,shift.records.length-1);ready=false;
  closeObject({restore:false});sync();
  const v=chosen().visits[shift.index], settled=shift.phase==='settled', failed=shift.phase==='failed', trustFailed=failed&&shift.failureReason==='trust';
  const incorrect=shift.currentMistakes>0&&!settled&&(shift.phase==='trading'||trustFailed);
  const direction=incorrect&&shift.lastWrongCents<solveProblem(problemForVisit(v)).answerCents?'too-low':'too-high';
  const reaction=settled?{kind:'correct',face:v.customer.id,line:customerReaction(v.customer.id,v.item.direction,'correct',{corrected:shift.currentMistakes>0})}:incorrect?{kind:trustFailed?'failed':'incorrect',face:v.customer.id+'-concerned',line:customerReaction(v.customer.id,v.item.direction,'incorrect',{errorDirection:direction,failed:trustFailed})}:null;
  customerController.switchVisits(chosen().visits,{index:shift.index,phase:shift.phase,reaction,trustFailed});
  if(settled){price.value=dollars(shift.records.at(-1).amountCents).slice(1);setReceipt('paid',v.item.direction==='record'?'RECORDED':v.item.direction==='buy'?'PAID':v.item.direction==='return'?'REFUNDED':'RECEIVED');}
  else if(incorrect){working=solveProblem(problemForVisit(v));price.value=dollars(shift.lastWrongCents).slice(1);price.setAttribute('aria-invalid','true');setReceipt('wrong',trustFailed?'Campaign ended.':'Check the price.');}
  else if(isClosed())setReceipt(failed?'wrong':'paid',failed?'RENT UNPAID':'RENT PAID');
  awaitingCampaign=false;
  if(dayNotOpened(c)&&!readTourDone(()=>window.localStorage)&&!tour)tour=createTour();
  sync();syncCoach();
  if(tour?.active)showTour();else byId.get('rent').focus({preventScroll:true});
}
// Sprig's shop tour is shown in Sprig's own panel; the real object is highlighted.
function showTour(){openObject('sprig',{focus:false,toggle:false});const key=body.querySelector('[data-tour-action=next]')||body.querySelector('[data-tour-action=skip]');key?.focus({preventScroll:true});}
function finishTour(how){writeTourDone(()=>window.localStorage,how);tour=null;closeObject({restore:false});syncCoach();byId.get('sprig').focus({preventScroll:true});}
function tourAction(action){
  if(action==='start'){tour=createTour();showTour();syncCoach();return;}
  if(!tour)return;
  tour=tourEvent(tour,{type:action});
  if(!tour.active){finishTour(tour.finished);return;}
  render();syncCoach();(body.querySelector('[data-tour-action='+action+']')||body.querySelector('[data-tour-action=next]')||body.querySelector('[data-tour-action=skip]'))?.focus({preventScroll:true});
}
// Flipping the sign opens the day: the first customer walks up to the window.
function openShop(){
  if(!campaign||!shopClosedNow()||!customerController.canSwitch())return;
  openedDay=campaign.day;
  const card=byId.get('sign').querySelector('.open-sign');card.dataset.flip='true';setTimeout(()=>delete card.dataset.flip,700);
  sound.play(['bell']);
  if(tour)tour=tourEvent(tour,{type:'opened'});
  if(active==='sign')closeObject({restore:false});
  ready=false;sync();customerController.switchVisits(chosen().visits);syncCoach();
  if(tour?.active&&active==='sprig')render();
}
function showCampaignStatus(){
  if(active!=='rent')openObject('rent',{focus:false,toggle:false});
  rentView='campaign-status';render();title.focus({preventScroll:true});
}
body.addEventListener('click', event => {
  if(event.target.closest('[data-storefront]')){if(!customerController.canSwitch()||leasePending)return;if(campaign&&saveStatus!=='ok'&&!window.confirm('Leave without saving this campaign copy?'))return;leavingForHome=true;releaseCampaignLease();location.assign('./index.html');return;}
  if(active==='rent'){
    const action=event.target.closest('button');
    if(action?.hasAttribute('data-campaign-menu')){rentView='campaign-menu';render();title.focus({preventScroll:true});return;}
    if(action?.hasAttribute('data-campaign-status')){showCampaignStatus();return;}
    if(action?.hasAttribute('data-campaign-back')){rentView=campaign?'campaign-status':'economy';render();title.focus({preventScroll:true});return;}
    if(action?.hasAttribute('data-campaign-new')){
      daySettings={seed:freshSeed(),maths:parked?.settings.maths||'mixed',cashLevel:parked?.settings.cashLevel||'standard'};
      rentView='campaign-settings';render();title.focus({preventScroll:true});return;
    }
    if(action?.hasAttribute('data-campaign-cancel')){rentView='campaign-menu';render();title.focus({preventScroll:true});return;}
    if(action?.hasAttribute('data-campaign-confirm')){
      const result=viable(seed=>{const r=createCampaign({...daySettings,seed});if(r.status==='ok')daySettings={...daySettings,seed};return r;});
      if(result)void enterCampaign(result.campaign,{start:true});
      else {rentView='campaign-settings';render();setDayError('No campaign for this class code');}
      return;
    }
    if(action?.hasAttribute('data-campaign-reload')){
      // Explicit recovery abandons an unsaved copy, never silently replaces it.
      if((campaign||parked)&&!window.confirm('Load saved slot? Unsaved campaign changes will be discarded.'))return;
      if(campaign){chooseShift('practice');openObject('rent',{focus:false,toggle:false});}
      slot=store.read();parked=slot.campaign||null;saveStatus=slot.status;
      rentView='campaign-menu';render();title.focus({preventScroll:true});return;
    }
    if(action?.hasAttribute('data-campaign-resume')){if(campaign)showCampaignStatus();else if(parked)void enterCampaign(parked);return;}
    if(action?.hasAttribute('data-campaign-rent')){rentView='rent';render();title.focus({preventScroll:true});return;}
    if(action?.hasAttribute('data-campaign-leave')){chooseShift('practice');return;}
    if(action?.hasAttribute('data-campaign-next')&&campaign&&customerController.canSwitch()){
      const result=campaignRollover(campaign);
      if(result.status!=='ok'){campaignMessage=result.reason==='save-limit'?'Campaign limit reached. Leave or start new.':'No viable next day. Closed day kept.';render();title.focus({preventScroll:true});return;}
      campaign=result.campaign;shift=campaign.shift;saveCampaign();campaignMessage='';
      tutorial=createTutorial();working=null;receiptPage=0;ready=false;
      closeObject({restore:false});sync();customerController.switchVisits(chosen().visits);syncCoach();byId.get('sign').focus({preventScroll:true});return;
    }
  }
  if(active==='ledger'&&campaign){
    const step=event.target.closest('[data-history-step],[data-archive-step]');
    if(step&&!step.disabled){
      const key=step.hasAttribute('data-history-step')?'history':'archive';
      if(key==='history'){historyIndex+=Number(step.dataset.historyStep);archiveIndex=0;}
      else archiveIndex+=Number(step.dataset.archiveStep);
      const attr='data-'+key+'-step',dir=step.getAttribute(attr);render();
      (body.querySelector('['+attr+'="'+dir+'"]:not(:disabled)')||body.querySelector('['+attr+']:not(:disabled)')||title).focus({preventScroll:true});return;
    }
  }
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
  if(active==='rent'&&event.target.closest('[data-generated-back]')){rentView=rentView==='campaign-settings'?'campaign-menu':'economy';render();title.focus({preventScroll:true});return;}
  if(active==='rent'&&['generated','campaign-settings'].includes(rentView)&&event.target.closest('[data-start-generated]')){
    daySettings={seed:pickSeed(),maths:body.querySelector('[data-maths-level]').value,cashLevel:body.querySelector('[data-cash-level]').value};
    if(rentView==='campaign-settings'){rentView='campaign-confirm';render();title.focus({preventScroll:true});return;}
    const result=viable(seed=>{const r=generateDay({...daySettings,seed});if(r.status==='ok')daySettings={...daySettings,seed};return r;});
    if(!result){setDayError('No shop day for this class code');return;}
    chooseShift('generated',{definition:result.shift});return;
  }
  const selection=event.target.closest('[data-shift-id]');
  if(selection&&active==='rent'){chooseShift(selection.dataset.shiftId);return;}
  const tourKey=event.target.closest('[data-tour-action]');
  if(tourKey&&active==='sprig'){tourAction(tourKey.dataset.tourAction);return;}
  const coach=event.target.closest('[data-coach-action]');
  if(coach&&active==='sprig'){coachAction(coach.dataset.coachAction);return;}
  const ledgerKey=event.target.closest('[data-receipt]');
  if(ledgerKey&&active==='ledger'&&!ledgerKey.disabled){keepsakeNoteOpen=false;receiptPage+=Number(ledgerKey.dataset.receipt);render();const key=body.querySelector('[data-receipt="'+ledgerKey.dataset.receipt+'"]');(key.disabled?body.querySelector('[data-receipt]:not(:disabled)')||title:key).focus({preventScroll:true});}
  const tab = event.target.closest('[data-guide-page]');
  if (tab && active==='policy') {
    guidePage = tab.dataset.guidePage;
    guideEvent({type:'guide',page:guidePage});
    render();
    body.querySelector('[data-guide-page="'+guidePage+'"]').focus({preventScroll:true});
  }
  const soundKey=event.target.closest('.sound-switch,.volume-key');
  if(soundKey&&active==='radio'){
    const s=readSound(()=>window.localStorage),next=soundKey.classList.contains('sound-switch')?{...s,on:!s.on}:{on:s.on,volume:soundKey.dataset.volume};
    writeSound(()=>window.localStorage,next);syncSoundState();render();
    body.querySelector(soundKey.classList.contains('sound-switch')?'.sound-switch':'[data-volume="'+next.volume+'"]')?.focus({preventScroll:true});
    if(next.on)sound.play(['key']);
    return;
  }
  const toggle = event.target.closest('.motion-switch');
  if (toggle && active==='radio') {
    motion = motion==='reduced'?'system':'reduced';
    shop.dataset.motion = motion;writeMotion(()=>window.localStorage,motion);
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
  const tv=tourView(tour),closedNow=campaign&&shopClosedNow();
  // During the tour (or while closed) Sprig points at real objects instead of the trade helper.
  const v=tv?{target:tv.target,tag:tv.tag,line:tv.line}:closedNow?{target:'sign',tag:'Flip the sign',line:'The shop is closed. Flip the sign to open it.'}:tutorialView(tutorial,currentVisit,shift.phase);
  shop.dataset.tutorial=tutorial.step;
  const robot=byId.get('sprig'), tag=robot.querySelector('.coach-tag');
  const target=v.target&&({sprig:robot,item:byId.get('item'),policy:byId.get('policy'),calculator:shop.querySelector('.calculator'),till:shop.querySelector('.register'),clock:byId.get('clock'),shelves:shop.querySelector('.shelves'),drawer:shop.querySelector('.drawer'),rent:byId.get('rent'),trust:byId.get('trust'),ledger:byId.get('ledger'),sign:byId.get('sign'),window:shop.querySelector('.window'),bell:shop.querySelector('.talk-next')}[v.target]);
  // The pointing pose and light are visual cues, not overlays or hit targets.
  for(const el of shop.querySelectorAll('[data-coach-target]'))el.removeAttribute('data-coach-target');
  if(target)target.dataset.coachTarget='true';
  tag.hidden=!v.target;
  tag.textContent=v.tag;
  robot.setAttribute('aria-label','Sprig, helper robot'+(v.target?', '+v.tag:''));
  robot.querySelector('.art use').setAttribute('href',sprigHref(progress.record,v.target==='policy'?'sprig-point-up':v.target&&v.target!=='sprig'?'sprig-point-right':'sprig'));
  const live=shop.querySelector('#coach-live');
  let msg=v.target?'Sprig: '+v.line:'';
  // PR16 unlock beat: one short Sprig line, never a modal or focus change.
  if(keepsakeNews.length&&isClosed()&&!v.target){tag.hidden=false;tag.textContent='New keepsake!';robot.setAttribute('aria-label','Sprig, helper robot, New keepsake!');shop.dataset.keepsakeNews='true';msg='Sprig: '+keepsakeLine();}
  else delete shop.dataset.keepsakeNews;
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
  if(campaign){parked=campaign;campaign=null;releaseCampaignLease();}
  shift=createShift(id,options);const next=activeShift(shift);keepsakeNews=[];awaitingCampaign=false;tour=null;
  tutorial=createTutorial();working=null;receiptPage=0;ready=false;
  closeObject({restore:false});
  customerController.switchVisits(next.visits);
  byId.get('rent').focus({preventScroll:true});
}
// PR18A: players never see a seed; a teacher's class code (storefront Settings) makes days shared.
function classNote(){const code=readClassCode(()=>window.localStorage);return code===null?'':'<p class="class-note" data-class-note>Class code '+code+' · same days as your class</p>';}
const pickSeed=()=>startSeed(()=>window.localStorage,freshSeed);
// Without a class code, an unviable random seed is silently replaced by another.
function viable(make){const fixed=readClassCode(()=>window.localStorage)!==null;for(let i=0;i<(fixed?1:12);i++){const result=make(i===0?daySettings.seed:freshSeed());if(result.status==='ok')return result;}return null;}
function soundControls(){
  const s=readSound(()=>window.localStorage);
  return '<p class="radio-status" data-sound-status>'+(s.on?'Sound on · '+s.volume:'Radio is quiet.')+'</p><button type="button" class="sound-switch" aria-pressed="'+s.on+'">Sound <span class="switch-state">'+(s.on?'On':'Off')+'</span></button><div class="volume-keys" role="group" aria-label="Volume">'+['quiet','medium','clear'].map(v=>'<button type="button" class="volume-key" data-volume="'+v+'" aria-pressed="'+(s.volume===v)+'">'+v[0].toUpperCase()+v.slice(1)+'</button>').join('')+'</div><small class="version">'+VERSION_LABEL+'</small>';
}
function keepsakeLine(){return 'New keepsake: '+keepsakeNews.map(id=>keepsake(id).name).join(', ')+'. Equip it in the album.';}
function keepsakeNote(tag){return '<'+tag+' class="keepsake-note" data-keepsake-note><span class="keepsake-full">New keepsake: <b>'+keepsakeNews.map(id=>keepsake(id).name).join(', ')+'</b><span class="keepsake-hint">. Equip it in the album.</span></span><span class="keepsake-short" aria-hidden="true">New keepsake'+(keepsakeNews.length>1?'s':'')+'!</span></'+tag+'>';}
function ledgerStars(){const n=starsFor({phase:shift.phase,completed:shift.completedVisits,firstAttemptCorrect:shift.firstAttemptCorrect,visits:chosen().visits.length});return '<span class="ledger-stars" data-stars="'+n+'" aria-label="'+starLabel(n)+'">'+starText(n)+'</span>';}
// Award once at a closed boundary from authoritative state; failures award nothing.
function awardProgress(){
  let result=null;
  if(!campaign&&chosen().training&&shift.phase==='complete')result=progressStore.update(r=>awardShift(r,{shiftId:chosen().id,phase:shift.phase,completed:shift.completedVisits,firstAttemptCorrect:shift.firstAttemptCorrect,visits:chosen().visits.length}).record);
  else if(campaign&&shift.phase==='complete')result=progressStore.update(r=>awardCampaign(r,{phase:shift.phase,saved:saveStatus,daysSurvived:campaignSummary(campaign).daysSurvived,trust:shift.trust}).record);
  if(!result)return;
  progress=result;keepsakeNews=result.newUnlocks||[];keepsakeNoteOpen=keepsakeNews.length>0;
  shop.dataset.progressSave=result.status;
  if(keepsakeNews.length)flagNewKeepsake();
}
function isClosed(){return shift.phase==='complete'||shift.phase==='failed';}
function trustLabel(){const band=trustBand(shift.trust);return band[0].toUpperCase()+band.slice(1);}
function plantArt(){const band=trustBand(shift.trust);return band==='healthy'?'potplant':'potplant-'+band;}
function sync(){
  shop.dataset.shift=shift.phase;
  if(campaign){shop.dataset.campaignDay=String(campaign.day);shop.dataset.campaignSave=saveStatus;}
  else{delete shop.dataset.campaignDay;delete shop.dataset.campaignSave;}
  const clock=byId.get('clock');clock.querySelector('.day-tag').textContent='Day '+(campaign?.day||1);clock.setAttribute('aria-label','Wall clock, day '+(campaign?.day||1));
  const campaignLive=shop.querySelector('#campaign-live');const msg=campaign?'Campaign day '+campaign.day+'. '+saveLabel()+'.':'';if(campaignLive.textContent!==msg)campaignLive.textContent=msg;
  if(shift.failureReason)shop.dataset.failure=shift.failureReason;else delete shop.dataset.failure;
  shop.dataset.trainingShift=shift.shiftId;
  if(chosen().generated){shop.dataset.daySeed=String(chosen().seed);shop.dataset.dayMaths=chosen().maths;shop.dataset.dayCash=chosen().cashLevel;}
  else{delete shop.dataset.daySeed;delete shop.dataset.dayMaths;delete shop.dataset.dayCash;}
  const selected=chosen(), training=selected.training, economy=selected.economy;
  shop.querySelector('.drawer strong').textContent=training?shift.records.length+'/'+selected.visits.length:dollars(economy?economySummary(shift).availableCents:shift.cashCents);
  shop.querySelector('.drawer > span').textContent=training?'Served':economy?'Available':'Cash';
  const notice=byId.get('rent');
  notice.querySelector('.rent-paper > span').textContent=campaign?'Day '+campaign.day:training?'Shift '+selected.id:economy?'Rent':'Practice';
  notice.querySelector('.rent-paper strong').textContent=economy?'$25':'No rent';
  notice.querySelector('.rent-paper small').textContent=campaign&&saveStatus!=='ok'?'Not saved':economy?(shift.failureReason==='trust'?'Not settled':{open:'Due at close',closed:'Paid',failed:'Unpaid'}[shift.economyStatus]):training?shift.records.length+'/'+selected.visits.length+' visitors':'4 visitors';
  // Name comes from the visible notice text; the detail is visually hidden (WCAG 2.5.3).
  notice.querySelector('.rent-detail').textContent='. '+(campaign?'Campaign day '+campaign.day+', '+saveLabel()+', rent '+shift.economyStatus:economy?'Rent notice, '+dollars(shift.rentCents)+', '+shift.economyStatus:'Choose training shift; '+selected.title+', '+shift.records.length+' of '+selected.visits.length+' visitors served; no rent');
  notice.querySelector('.prop-tip').textContent=economy?'Rent and shift choices':'Choose a training shift';
  const plant=shop.querySelector('[data-preview=trust]');
  plant.setAttribute('aria-label','Community plant, trust '+shift.trust+' percent');
  plant.dataset.health=trustBand(shift.trust);
  plant.querySelector('.art use').setAttribute('href','assets/objects.svg#'+plantArt());
  plant.querySelector('.plant-tag').textContent='Trust '+shift.trust+'%';
  const trustLive=shop.querySelector('#trust-live');
  const announcement='Community trust '+shift.trust+' percent, '+trustLabel()+'.'+(shift.failureReason==='trust'?' Shop closed because trust was lost.':'');
  if(trustLive.textContent!==announcement)trustLive.textContent=announcement;
  if(active==='trust')render();
  const sign=shop.querySelector('[data-preview=sign]');
  sign.querySelector('.open-sign').textContent=isClosed()?'CLOSED':'OPEN';
  sign.setAttribute('aria-label',isClosed()?'Shop closed sign':'Shop open sign');
  for(const key of Object.keys(STOCK)){
    const summary=stockSummary(shift,key),el=shop.querySelector('[data-preview=stock-'+key+']');
    el.querySelector('.stock-tag b').textContent='×'+summary.quantity;
    const tagName=el.querySelector('.stock-tag').firstChild.textContent.trim(), sameName=STOCK[key].name.toLowerCase().includes(tagName.toLowerCase());
    el.setAttribute('aria-label',(sameName?STOCK[key].name:tagName)+', '+summary.quantity+' in stock'+(sameName?'':', '+STOCK[key].name.toLowerCase()));
    el.querySelector('.prop-tip').textContent=STOCK[key].name+' · '+summary.quantity+' on shelf';
  }
  const bin=byId.get('stock-compost-only'), discarded=quantityOf(compostLots(shift.lots));
  bin.querySelector('b').textContent='×'+discarded;
  bin.setAttribute('aria-label','Compost-only bin, '+discarded+' items, not for sale');
  const closedNow=shopClosedNow();
  if(closedNow)shop.dataset.shopClosed='true';else delete shop.dataset.shopClosed;
  for(const el of [shop.querySelector('.speech'),byId.get('item'),shop.querySelector('.item-ticket'),shop.querySelector('.register')])el.inert=closedNow;
  if(closedNow){sign.querySelector('.open-sign').textContent='CLOSED';sign.setAttribute('aria-label',campaign?'Shop closed sign, flip to open the shop':'Shop closed sign');sign.querySelector('.prop-tip').textContent=campaign?'Flip to open':'Shop closed';}
  else sign.querySelector('.prop-tip').textContent='Check opening sign';
  confirm.disabled=!ready||shift.phase!=='trading'||closedNow;
  price.readOnly=shift.phase!=='trading'||!ready;
  syncCoach();
}
function setReceipt(kind,text){
  shop.querySelector('.register').dataset.receipt=kind;
  receiptStatus.textContent=text;
}
function submit(){
  if(!ready||shift.phase!=='trading')return;
  const previous=campaign;
  const result=campaign?campaignSubmit(campaign,currentVisit.id,price.value):submitPrice(shift,currentVisit.id,price.value);
  if(campaign&&result.campaign!==previous){campaign=result.campaign;saveCampaign();}
  const bandBefore=trustBand(shift.trust);
  shift=result.state;
  sync();
  const bandAfter=trustBand(shift.trust),up=BANDS.indexOf(bandAfter)>BANDS.indexOf(bandBefore);
  sound.play(['confirm',...cuesFor(result.status==='correct'?{type:'correct',direction:currentVisit.item.direction}:{type:result.status}),...cuesFor({type:'band',from:bandBefore,to:bandAfter,up})]);
  if(bandAfter!==bandBefore){const plantEl=byId.get('trust');plantEl.dataset.grow=up?'up':'down';setTimeout(()=>{if(plantEl.dataset.grow===(up?'up':'down'))delete plantEl.dataset.grow;},1300);}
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
    setReceipt('wrong',failed?(campaign?'Campaign ended.':'Trust lost. Replay.'):'Check the price.');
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
  onNext(visit){if(campaign){const next=campaignAdvance(campaign,visit.id);if(next!==campaign){campaign=next;saveCampaign();}shift=campaign.shift;}else shift=advanceShift(shift,visit.id);if(!isClosed())sound.play(['bell']);if(isClosed()){awardProgress();const tick=completionFor({shiftId:chosen().id,phase:shift.phase,failureReason:shift.failureReason,campaign:!!campaign});if(tick)completions.record(tick);sound.play([...cuesFor({type:'close',phase:shift.phase}),...(keepsakeNews.length?['keepsake']:[])]);guideEvent({type:shift.phase==='failed'?'failed':'complete'});setReceipt(shift.phase==='failed'?'wrong':'paid',shift.phase==='failed'?(shift.failureReason==='trust'?'TRUST LOST':'RENT UNPAID'):chosen().economy?'RENT PAID':'SHIFT COMPLETE');if(active==='sprig'||active==='item')closeObject({restore:false});}if(active==='sign'||active==='ledger'||active==='rent')render();sync();if(campaign&&isClosed()){showCampaignStatus();}else if(shift.phase==='complete'&&(chosen().training||chosen().economy)){ledgerView='accounts';openObject('ledger',{focus:false,toggle:false});}if(!campaign&&shift.phase==='failed'&&shift.failureReason==='rent'){rentView='rent';openObject('rent',{focus:false,toggle:false});}return shift.phase;},
  onClosed(){if(campaign){showCampaignStatus();return true;}return false;},
  onReplay(){shift=createShift(shift.shiftId,{definition:shift.generatedDay});working=null;tutorial=createTutorial();receiptPage=0;closeObject({restore:false});sync();}
});
sync();syncSoundState();


const entry=entryIntent(location.search);
if(entry!=='practice'){
 const launch=()=>{if(!customerController.canSwitch()){setTimeout(launch,50);return;}
 if(entry==='resume'||entry==='new'||entry==='generated'){
  openObject('rent',{toggle:false});rentView=entry==='generated'?'generated':'campaign-menu';render();
  if(entry==='resume'&&parked)void enterCampaign(parked);
  if(entry==='new')body.querySelector('[data-campaign-new]')?.click();
 }else chooseShift(entry);
 };launch();
}
let leavingForHome=false;
window.addEventListener('pagehide',()=>releaseCampaignLease());
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
window.addEventListener('beforeunload',event=>{if(!leavingForHome&&campaign&&saveStatus!=='ok'){event.preventDefault();event.returnValue='';}});
