// PR18A campaign onboarding: teacher class code, Sprig's shop tour and the
// derived "day not yet opened" rule. Pure apart from the small storage helpers;
// nothing here changes the campaign save.
export const CLASS_KEY='sunpatch.classcode.v1';
export const TOUR_KEY='sunpatch.tutorial.v1';
export const MAX_CODE=4294967295;
// Same rule the visible seed used: digits only, 0–4294967295, no signs or spaces.
export function parseClassCode(raw){
  if(typeof raw!=='string'||!/^\d{1,10}$/.test(raw))return null;
  const n=Number(raw);return n<=MAX_CODE?n:null;
}
export function readClassCode(storage){try{return parseClassCode(storage().getItem(CLASS_KEY));}catch{return null;}}
export function writeClassCode(storage,raw){
  const code=parseClassCode(raw);if(code===null)return false;
  try{storage().setItem(CLASS_KEY,String(code));return true;}catch{return false;}
}
export function clearClassCode(storage){try{storage().removeItem(CLASS_KEY);return true;}catch{return false;}}
// The class code is the seed when set; otherwise a fresh random seed every start.
export function startSeed(storage,random){const code=readClassCode(storage);return code===null?random():code;}

// A campaign day is "not yet opened" until its first trade is submitted. Derived
// from the replayable event list, so the save format stays unchanged.
export function dayNotOpened(campaign){
  if(!campaign||campaign.shift.phase!=='trading'||campaign.shift.index!==0)return false;
  return !campaign.events.some(e=>e.day===campaign.day&&e.type!=='rollover');
}

// Sprig's tour: each beat points at one real object in the shop.
export const TOUR=Object.freeze([
  {target:'sprig',tag:'Hello!',line:'Welcome to your own shop! I’ll show you around before we open.'},
  {target:'clock',tag:'Clock',line:'This is day 1. Each day you pay the rent, the shop survives another day.'},
  {target:'shelves',tag:'Stock',line:'Our stock. Tags show how many we have. We can only sell what’s on the shelf.'},
  {target:'policy',tag:'Price guide',line:'Today’s price rules: conditions, discounts and shop tax.'},
  {target:'calculator',tag:'Calculator',line:'Work prices out here, or in your head. Your choice.'},
  {target:'till',tag:'Till',line:'Type the amount, then press the tick. The till says buy, sell, refund or record.'},
  {target:'drawer',tag:'Cash',line:'Cash in the till. Tax we collect is set aside. It isn’t ours to spend.'},
  {target:'rent',tag:'Rent',line:'Rent is due when we close. If we can’t pay it, the campaign ends.'},
  {target:'trust',tag:'Trust',line:'Trust. Fair prices help it grow; mistakes make it droop.'},
  {target:'ledger',tag:'Ledger',line:'Every receipt goes here. The shop saves itself after each trade and day.'},
  {target:'sign',tag:'Flip the sign',line:'Ready? Flip the sign to OPEN!',waitFor:'open'},
  {target:'window',tag:'First customer',line:'Here’s our first customer. Read the request, work out the price, then ring the bell.'}
].map(Object.freeze));
const OPEN_BEAT=TOUR.findIndex(b=>b.waitFor==='open');
export function readTourDone(storage){try{return ['campaign-tour:done','campaign-tour:skipped'].includes(storage().getItem(TOUR_KEY));}catch{return false;}}
export function writeTourDone(storage,how='done'){try{storage().setItem(TOUR_KEY,how==='skipped'?'campaign-tour:skipped':'campaign-tour:done');return true;}catch{return false;}}
export function resetTour(storage){try{storage().removeItem(TOUR_KEY);return true;}catch{return false;}}
export function createTour(){return {active:true,beat:0,paused:false,finished:null};}
// Pure transitions. The tour never opens the shop itself: the player flips the sign.
export function tourEvent(t,event){
  if(!t||!t.active)return t;
  switch(event.type){
    case 'next':
      if(TOUR[t.beat].waitFor)return t;
      return t.beat>=TOUR.length-1?{...t,active:false,finished:'done'}:{...t,beat:t.beat+1,paused:false};
    case 'back':return t.beat>0&&t.beat!==OPEN_BEAT+1?{...t,beat:t.beat-1,paused:false}:t;
    case 'skip':return {...t,active:false,finished:'skipped'};
    case 'pause':return {...t,paused:true};
    case 'resume':return {...t,paused:false};
    // Opening early (sign flipped before the sign beat) jumps straight to the window beat.
    case 'opened':return t.beat<=OPEN_BEAT?{...t,beat:OPEN_BEAT+1,paused:false}:t;
    default:return t;
  }
}
export function tourView(t){
  if(!t||!t.active)return null;
  const b=TOUR[t.beat];
  return {...b,step:t.beat+1,total:TOUR.length,canBack:t.beat>0&&t.beat!==OPEN_BEAT+1,canNext:!b.waitFor,last:t.beat===TOUR.length-1};
}
