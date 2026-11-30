// Pure campaign controller. Only canonical events are persisted; no DOM, timers,
// arbitrary receipts, cash or inventory are loaded from storage.
import {generateCampaignDay,validSeed,CAMPAIGN_GENERATOR_VERSION,MATHS_LEVELS,CASH_LEVELS} from './customer-generator.js';
import {createShift,submitPrice,advanceShift} from './transactions.js';
import {economySummary} from './economy.js';
import {communitySummary} from './community.js';
import {parseMoneyInput,MAX_CENTS} from './percentage-engine.js';
export const MAX_CAMPAIGN_DAYS=100;
export const MAX_CAMPAIGN_EVENTS=3500;
export {CAMPAIGN_GENERATOR_VERSION};
const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.freeze(x);for(const v of Object.values(x))freeze(v);}return x;};
export function campaignSettings(s){
  const seed=validSeed(s?.seed);
  if(seed===null||!MATHS_LEVELS.includes(s?.maths)||!CASH_LEVELS.includes(s?.cashLevel))throw new RangeError('Invalid campaign settings');
  return freeze({seed,maths:s.maths,cashLevel:s.cashLevel});
}
export function daySeed(seed,day){
  if(validSeed(seed)===null||!Number.isInteger(day)||day<1||day>MAX_CAMPAIGN_DAYS)throw new RangeError('Invalid campaign day');
  let x=(Number(seed)+Math.imul(day,0x9e3779b9))>>>0;
  x=Math.imul(x^(x>>>16),0x85ebca6b);x=Math.imul(x^(x>>>13),0xc2b2ae35);
  return (x^(x>>>16))>>>0;
}
function prepare(settings,day,opening,trust){
  const seed=daySeed(settings.seed,day),p=generateCampaignDay({...settings,seed,day,opening});
  if(p.status!=='ok')return p;
  return {status:'ok',shift:{...createShift('generated',{definition:p.shift}),trust}};
}
export function createCampaign(raw){
  const settings=campaignSettings(raw),p=prepare(settings,1,undefined,80);
  if(p.status!=='ok')return p;
  return {status:'ok',campaign:freeze({settings,day:1,shift:p.shift,history:[],events:[]})};
}
const append=(c,shift,event,extra={})=>freeze({...c,...extra,shift,events:[...c.events,event]});
const current=c=>c.shift.generatedDay.visits[c.shift.index];
export function campaignSubmit(c,visitId,raw){
  const result=submitPrice(c.shift,visitId,raw);
  if(result.state===c.shift)return {...result,campaign:c};
  const parsed=parseMoneyInput(raw);
  if(!parsed.ok)throw new Error('Unparseable committed amount');
  const campaign=append(c,result.state,{type:'submit',day:c.day,visitId,cents:parsed.cents});
  return {...result,state:campaign.shift,campaign};
}
export function campaignAdvance(c,visitId){
  const shift=advanceShift(c.shift,visitId);
  return shift===c.shift?c:append(c,shift,{type:'advance',day:c.day,visitId});
}
export function dailySummary(c,{remitted=false}={}){
  const s=c.shift,e=economySummary(s),community=communitySummary(s);
  return freeze({day:c.day,seed:s.generatedDay.seed,opening:s.generatedDay.opening,
    ...e,...community,phase:s.phase,failureReason:s.failureReason,
    taxRemittedCents:remitted?e.taxCents:0,records:s.records,sales:s.sales});
}
export function campaignSummary(c){
  const days=[...c.history,dailySummary(c)];
  const total=k=>days.reduce((n,d)=>n+d[k],0);
  return {daysSurvived:c.history.length+(c.shift.phase==='complete'?1:0),completed:total('completed'),
    firstAttemptCorrect:total('firstAttemptCorrect'),satisfied:total('satisfied'),reassured:total('reassured'),wrongAttempts:total('wrongAttempts')};
}
export function campaignRollover(c){
  const s=c.shift,e=economySummary(s);
  if(s.phase!=='complete'||e.status!=='closed'||e.rentPaidCents!==e.rentCents)return {status:'blocked',reason:s.failureReason||'not-closed',campaign:c};
  if(c.day>=MAX_CAMPAIGN_DAYS||c.events.length>=MAX_CAMPAIGN_EVENTS-100)return {status:'unavailable',reason:'save-limit',campaign:c};
  // Tax remittance is atomic with a successfully generated next opening.
  // Today's ledger stays intact and archived. No tax reserve is released.
  const opening={cashCents:e.availableCents,rentCents:s.rentCents,lots:structuredClone(s.lots)};
  const p=prepare(c.settings,c.day+1,opening,s.trust);
  if(p.status!=='ok')return {...p,campaign:c};
  const campaign=append(c,p.shift,{type:'rollover',day:c.day},{day:c.day+1,history:[...c.history,dailySummary(c,{remitted:true})]});
  return {status:'ok',campaign};
}
const exactKeys=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const decimal=n=>String(Math.floor(n/100))+'.'+String(n%100).padStart(2,'0');
export function replayCampaign(settings,events){
  if(!exactKeys(settings,['seed','maths','cashLevel'])||typeof settings.seed!=='number'||!Array.isArray(events)||events.length>MAX_CAMPAIGN_EVENTS)throw new RangeError('Invalid campaign replay');
  let result=createCampaign(settings);
  if(result.status!=='ok')throw new RangeError('Unavailable opening');
  let c=result.campaign;
  for(const event of events){
    if(!event||event.day!==c.day)throw new RangeError('Invalid day boundary');
    let next;
    if(event.type==='submit'&&exactKeys(event,['type','day','visitId','cents'])&&event.visitId===current(c).id&&Number.isSafeInteger(event.cents)&&event.cents>=0&&event.cents<=MAX_CENTS){
      next=campaignSubmit(c,event.visitId,decimal(event.cents)).campaign;
    }else if(event.type==='advance'&&exactKeys(event,['type','day','visitId'])&&event.visitId===current(c).id){
      next=campaignAdvance(c,event.visitId);
    }else if(event.type==='rollover'&&exactKeys(event,['type','day'])){
      next=campaignRollover(c).campaign;
    }else throw new RangeError('Invalid event');
    if(!next||next===c)throw new RangeError('No-op or blocked event in save');
    c=next;
  }
  return c;
}
