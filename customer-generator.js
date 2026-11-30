// PR12: pure, bounded seeded planning. The real transaction service remains
// authoritative; generation never commits money, stock, trust or receipts.
import {VISITS} from './visits.js';
import {STOCK} from './inventory.js';
import {createEconomy,applyEconomy,assertEconomy,economySummary,settleRent,refundQuote} from './economy.js';
import {problemForVisit,economyTransactionForVisit} from './visit-pricing.js';
import {solveProblem,formatMoney} from './percentage-engine.js';

export const GENERATOR_VERSION=1;
export const DAY_LENGTH=8;
export const MAX_DAY_ATTEMPTS=48;
export const MATHS_LEVELS=['simple','mixed'];
export const CASH_LEVELS=['standard','lean'];
const people=VISITS.map(v=>v.customer);
const produce=new Set(['apple','carrot','lettuce']);
const labels={apple:'apples',carrot:'carrots',lettuce:'lettuce',seeds:'seed packs',gloves:'gloves',can:'watering cans',spade:'spades',compost:'compost'};
const singular={apple:'Apple',carrot:'Carrot',lettuce:'Lettuce',seeds:'Seed pack',gloves:'Gloves',can:'Watering can',spade:'Spade',compost:'Compost'};
const pricePage=key=>produce.has(key)?'produce':'supplies';
const name=(key,q)=>q===1?singular[key]:q+' '+labels[key];
const rule=(id,label,page,direction,percent)=>({id,label,page,direction,percent:String(percent)});
const face={milo:'milo-thoughtful',jun:'jun-excited',nia:'nia-thoughtful',rafi:'rafi-proud'};
const deepFreeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);for(const x of Object.values(value))deepFreeze(x);}return value;};
export function validSeed(raw){
  if(typeof raw==='string'&&/^\d{1,10}$/.test(raw))raw=Number(raw);
  return Number.isInteger(raw)&&raw>=0&&raw<=0xffffffff?raw:null;
}
// Mulberry32 with unsigned 32-bit arithmetic, independent of Math.random.
export function seededRandom(seed){
  if(validSeed(seed)===null)throw new RangeError('Invalid seed');
  let n=Number(seed)>>>0;
  return ()=>{n=(n+0x6D2B79F5)>>>0;let t=n;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
const pick=(a,rng)=>a[Math.floor(rng()*a.length)];
function shuffled(a,rng){const out=[...a];for(let i=out.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;}
const percentBps=p=>Math.round(Number(p)*100);
function visit(id,customer,skill,item,rules,lines,maths){
  const ordered=rules.map(p=>p.label).join(' → ');
  return {id,economy:true,generated:true,skill:maths==='mixed'?12:skill,...(maths==='mixed'?{underlyingSkill:skill}:{}),customer:{...customer},
    economyPolicies:rules.map(p=>({...p})),item:{...item,condition:ordered,policy:rules[0].id,help:'Read the item and price guide before deciding.'},
    beats:lines.map((line,i)=>({line,face:i===1?face[customer.id]:customer.id}))};
}
// Only valid, exact-engine-compatible encounters which can actually settle are
// admitted. Keep rent ring-fenced in the planner without changing PR11 accounts.
export function validateCandidate(state,candidate){
  try{
    if(!candidate?.generated||!candidate.economy)return {status:'blocked',reason:'schema'};
    const item=candidate.item, rules=candidate.economyPolicies;
    if(!Array.isArray(rules)||!rules.length||rules.some(r=>!['produce','supplies'].includes(r.page))||
       new Set(rules.map(r=>r.id)).size!==rules.length||new Set(rules.map(r=>r.page)).size!==1||
       !people.some(p=>p.id===candidate.customer?.id)||!Array.isArray(candidate.beats)||!candidate.beats.length)
      return {status:'blocked',reason:'schema'};
    if(!item||!Object.hasOwn(STOCK,item.stockKey)||
       (['buy','sell'].includes(item.direction)&&item.stock?.key!==item.stockKey))
      return {status:'blocked',reason:'schema'};
    if(item.direction==='return'){
      const quote=refundQuote(state,{receiptId:item.receiptId,customerId:candidate.customer.id,quantity:item.returnQuantity});
      if(!quote||quote.receipt.grossCents!==item.baseCents||
         item.returnQuantity*2!==quote.receipt.quantity||
         quote.movements.some(m=>state.lots.find(l=>l.id===m.lotId)?.key!==item.stockKey))
        return {status:'blocked',reason:'receipt'};
    }
    const solution=solveProblem(problemForVisit(candidate));
    if(solution.answerCents<=0)return {status:'blocked',reason:'zero'};
    const result=applyEconomy(state,economyTransactionForVisit(candidate,solution.answerCents));
    if(result.status!=='ok')return result;
    const summary=economySummary(result.state);
    if(summary.availableCents<state.rentCents)return {status:'blocked',reason:'rent-reserve'};
    if(item.direction==='sell'&&result.details.cogsDelta>item.baseCents)return {status:'blocked',reason:'loss-sale'};
    return {status:'ok',state:result.state,solution};
  }catch(error){return {status:'blocked',reason:'invalid-candidate'};}
}
function saleCandidates(state,id,rng,maths,tax,returnable){
  const all=[];
  for(const lot of state.lots){
    if(!lot.available||!lot.quantity)continue;
    const key=lot.key;
    for(let q=1;q<=Math.min(lot.quantity,6);q++){
      if(returnable&&(q<2||q%2))continue;
      const baseCents=STOCK[key].retail*q,taxBps=percentBps(tax);
      // Refundable half orders must allocate exact net and tax cents, avoiding
      // a rounded percentage that disagrees with the original receipt.
      if(returnable&&(baseCents%2||baseCents*taxBps%20000))continue;
      const customer=pick(people,rng),policy=rule('generated-tax-'+pricePage(key),'Shop tax',pricePage(key),'increase',tax);
      const item={name:name(key,q),stockKey:key,art:lot.art,direction:'sell',baseCents,taxBps,
        stock:{key,quantity:q,condition:lot.condition,short:lot.short,available:true,art:lot.art,lotId:lot.id},
        detail:q+' · '+lot.condition+' · order before tax.'};
      all.push(visit(id,customer,maths==='simple'?1:3,item,[policy],
        [pick(['Hello! A garden order today.','Good morning! Restocking our garden.','Could I buy a few things?'],rng),
         item.name+' · '+lot.condition+'.','What is the total with shop tax?'],maths));
    }
  }
  // Larger profitable orders keep the day viable without pricing below cost.
  return shuffled(all,rng).sort((a,b)=>{
    const margin=v=>{const l=state.lots.find(x=>x.id===v.item.stock.lotId);return v.item.baseCents-Math.floor(l.costCents*v.item.stock.quantity/l.quantity);};
    return Math.floor(margin(b)/700)-Math.floor(margin(a)/700);
  });
}
function buyCandidates(id,rng,maths,mode){
  const templates=[
    {key:'apple',art:'damaged-apple',condition:'Insect damage',short:'compost-only',available:false,base:500,dir:'decrease',simple:50,mixed:37.5,customer:people[0]},
    {key:'carrot',art:'organic-carrot',condition:'Certified organic',short:'organic',available:true,base:200,dir:'increase',simple:20,mixed:17.5,customer:people[3]},
    {key:'spade',art:'repaired-spade',condition:'Refurbished equipment',short:'repaired',available:true,base:2000,dir:'decrease',simple:10,mixed:12.5,customer:people[2]},
    {key:'seeds',art:'heritage-seeds',condition:'Heritage seeds',short:'heritage',available:true,base:400,dir:'increase',simple:25,mixed:12.5,customer:people[1]}
  ];
  const result=[];
  for(const t of shuffled(templates,rng))for(const q of shuffled([1,2,3],rng)){
    const page=pricePage(t.key),rate=maths==='simple'?t.simple:t.mixed,inc=t.dir==='increase';
    const p=rule('generated-'+t.key,t.condition,page,t.dir,rate);
    // A whole-dollar order keeps fractional-rate inverse tasks exact.
    const baseCents=t.base*q+pick([0,200,400],rng);
    const stock={key:t.key,quantity:q,condition:t.condition,short:t.short,available:t.available,art:t.art};
    const item={name:name(t.key,q),stockKey:t.key,stock,art:t.art,direction:'buy',baseCents,
      detail:t.available?q+' · '+t.condition+'.':q+' · Compost only, not for sale.'};
    let rules=[p],skill=inc?(maths==='simple'?1:3):(maths==='simple'?2:4);
    let lines=[pick(['A delivery for the shop.','I brought some goods today.','Could you take this delivery?'],rng),item.name+' · '+(t.available?t.condition:'compost only')+'.','Could you work out the payment?'];
    if(maths==='mixed'&&mode==='successive'){
      const extraDir=pick(['increase','decrease'],rng);
      const extra=rule('generated-crate-'+page,extraDir==='increase'?'Local premium':'Bulk allowance',page,extraDir,10);
      rules=[p,extra];skill=inc&&extraDir==='increase'?5:!inc&&extraDir==='decrease'?6:7;
      item.detail=(t.available?'Supplier order.':'Compost only.')+' Apply rules in order.';
    }else if(maths==='mixed'&&mode==='invoice'){
      const change=baseCents*percentBps(rate)/10000;
      if(!Number.isSafeInteger(change)||change<=0)continue;
      skill=inc?8:9;delete item.baseCents;item.art='training-invoice';item.document={changeCents:change};
      lines=['A delivery with a supplier invoice.',t.available?'The change and rate are on it.':'Compost only. The discount is on the invoice.','Could you settle the total due?'];
    }
    result.push(visit(id,t.customer,skill,item,rules,lines,maths));
  }
  return result;
}
function returnCandidate(state,id,sale,maths){
  if(!sale)return null;
  const item=sale.item,q=item.stock.quantity/2,quote=refundQuote(state,{receiptId:sale.id,customerId:sale.customer.id,quantity:q});
  if(!quote||quote.amountCents*2!==quote.receipt.grossCents)return null;
  const p=rule('generated-half-return-'+pricePage(item.stockKey),'Half returned',pricePage(item.stockKey),'decrease',50);
  return visit(id,sale.customer,2,{name:name(item.stockKey,q),stockKey:item.stockKey,art:item.art,direction:'return',
    baseCents:quote.receipt.grossCents,receiptId:sale.id,returnQuantity:q,detail:'Half the original order, unused.'},[p],
    ['We only needed half the order.','Here is the original receipt.','Could I have the refund?'],maths);
}
function recordCandidates(id,rng,maths){
  const out=[];
  for(const src of shuffled([VISITS[1],VISITS[2],VISITS[3]],rng)){
    const inc=src.item.direction==='sell'||src.customer.id==='rafi',rate=inc?pick([12.5,20,25],rng):pick([10,12.5,15],rng);
    const base=pick([1600,2000,2400,3200,4000],rng),final=base*(10000+(inc?1:-1)*percentBps(rate))/10000;
    if(!Number.isSafeInteger(final))continue;
    const p=rule('generated-archive-'+src.item.stockKey,inc?'Old premium':'Old discount',pricePage(src.item.stockKey),inc?'increase':'decrease',rate);
    out.push(visit(id,src.customer,inc?10:11,{name:src.item.name,stockKey:src.item.stockKey,art:'training-receipt',direction:'record',
      document:{finalCents:final},detail:'Archive receipt; no payment.'},[p],['I am sorting out old receipts.','The paid price and rate are shown.','Could you record the original price?'],maths));
  }
  return out;
}
// Generate against a shadow economy. Each accepted prefix is actually settled
// using the production accounting service; the live day starts from a fresh copy.
export function generateDay({seed,maths='mixed',cashLevel='standard',opening,maxAttempts=MAX_DAY_ATTEMPTS}={}){
  seed=validSeed(seed);
  if(seed===null||!MATHS_LEVELS.includes(maths)||!CASH_LEVELS.includes(cashLevel)||!Number.isInteger(maxAttempts)||maxAttempts<1||maxAttempts>MAX_DAY_ATTEMPTS)
    return {status:'unavailable',reason:'settings',attempts:0};
  let start;
  try{start=createEconomy(opening===undefined?{cashCents:cashLevel==='lean'?4000:10000}:structuredClone(opening));assertEconomy(start);}
  catch{return {status:'unavailable',reason:'opening',attempts:0};}
  if(economySummary(start).availableCents<start.rentCents)return {status:'unavailable',reason:'rent-reserve',attempts:0};
  const rng=seededRandom(seed);
  for(let attempt=1;attempt<=maxAttempts;attempt++){
    let shadow=start,reference=null;
    const visits=[],tax=maths==='simple'?pick([5,10,20],rng):pick([7.5,12.5,17.5],rng);
    const slots=['returnable',...shuffled(['buy','sale','return','sale',maths==='mixed'?pick(['successive','invoice'],rng):'buy','sale',maths==='mixed'?'record':'sale'],rng)];
    // Guarantee the return follows its originating sale, but vary all other visits.
    for(const slot of slots){
      const id='day-'+(visits.length+1);
      const candidates=slot==='returnable'||slot==='sale'?saleCandidates(shadow,id,rng,maths,tax,slot==='returnable'):
        slot==='return'?[returnCandidate(shadow,id,reference,maths)].filter(Boolean):
        slot==='record'?recordCandidates(id,rng,maths):buyCandidates(id,rng,maths,slot);
      let accepted=null;
      for(const candidate of candidates){const check=validateCandidate(shadow,candidate);if(check.status==='ok'){accepted={candidate,state:check.state};break;}}
      if(!accepted)break;
      visits.push(accepted.candidate);shadow=accepted.state;
      if(slot==='returnable')reference=accepted.candidate;
    }
    if(visits.length!==DAY_LENGTH)continue;
    const closed=settleRent(shadow),summary=economySummary(closed);
    if(closed.economyStatus!=='closed'||summary.profitCents<0)continue;
    return {status:'ok',attempts:attempt,shift:deepFreeze({id:'generated',title:'Generated shop day',short:'Generated day',economy:true,training:false,generated:true,
      version:GENERATOR_VERSION,seed,maths,cashLevel,opening:{cashCents:start.cashCents,rentCents:start.rentCents,lots:structuredClone(start.lots)},visits})};
  }
  return {status:'unavailable',reason:'exhausted',attempts:maxAttempts};
}


// Campaign planning is deliberately separate: standalone seed/version fixtures
// must remain byte-for-byte reproducible. Every prefix uses the same service.
export const CAMPAIGN_GENERATOR_VERSION=1;
function replenishment(id,rng,maths){
  const templates=[
    {key:'spade',art:'repaired-spade',condition:'Refurbished equipment',short:'repaired',base:2000,dir:'decrease',simple:20,mixed:12.5,customer:people[2]},
    {key:'can',art:'can',condition:'New equipment',short:'new',base:1000,dir:'increase',simple:20,mixed:12.5,customer:people[1]},
    {key:'gloves',art:'gloves',condition:'New gloves',short:'new',base:600,dir:'increase',simple:25,mixed:12.5,customer:people[3]}
  ];
  const out=[];
  for(const q of [4,3,2])for(const t of shuffled(templates,rng)){
    const rate=maths==='simple'?t.simple:t.mixed,inc=t.dir==='increase';
    const baseCents=t.base*q, page=pricePage(t.key);
    const p=rule('campaign-'+t.key,t.condition,page,t.dir,rate);
    const item={name:name(t.key,q),stockKey:t.key,art:t.art,direction:'buy',baseCents,
      stock:{key:t.key,quantity:q,condition:t.condition,short:t.short,available:true,art:t.art},
      detail:q+' · '+t.condition+'.'};
    let skill=inc?(maths==='simple'?1:3):(maths==='simple'?2:4);
    let rules=[p],lines=['A delivery for the shop.',item.name+' · '+t.condition+'.','Could you work out the payment?'];
    if(maths==='mixed'&&rng()<.35){
      const change=baseCents*percentBps(rate)/10000;
      if(Number.isSafeInteger(change)&&change>0){
        skill=inc?8:9;delete item.baseCents;item.document={changeCents:change};item.art='training-invoice';
        lines=['A supplier invoice today.','The change and rate are on it.','Could you settle the total due?'];
      }
    }else if(maths==='mixed'&&rng()<.45){
      rules=[p,rule('campaign-crate-'+page,'Bulk allowance',page,'decrease',10)];
      skill=inc?7:6;item.detail='Supplier order. Apply rules in order.';
    }
    out.push(visit(id,t.customer,skill,item,rules,lines,maths));
  }
  return out;
}
export function generateCampaignDay({seed,day,maths='mixed',cashLevel='standard',opening}={}){
  seed=validSeed(seed);
  if(seed===null||!Number.isInteger(day)||day<1||day>100||!MATHS_LEVELS.includes(maths)||!CASH_LEVELS.includes(cashLevel))
    return {status:'unavailable',reason:'settings'};
  let start;
  try{start=createEconomy(opening===undefined?{cashCents:cashLevel==='lean'?4000:10000}:structuredClone(opening));}
  catch{return {status:'unavailable',reason:'opening'};}
  if(economySummary(start).availableCents<start.rentCents)return {status:'unavailable',reason:'rent-reserve'};
  const rng=seededRandom(seed);
  // Stock-neutral replenishment cycles, or bootstrap using a genuine opening sale.
  // Try alternate suppliers/lots and rates in bounded deterministic order.
  for(let attempt=1;attempt<=MAX_DAY_ATTEMPTS;attempt++){
    const bootstrap=attempt%2===0;
    const slots=bootstrap?['returnable','return','buy','sale','buy','sale','buy','sale']:
      ['buy','returnable','return',maths==='mixed'&&attempt%3===1?'record':'sale','buy','sale','buy','sale'];
    const tax=maths==='simple'?pick([5,10,20],rng):pick([5,10,12.5,15,20],rng);
    let shadow=start,reference=null,preferred=null;
    const visits=[];
    for(const slot of slots){
      const id='d'+day+'-v'+(visits.length+1);
      let candidates;
      if(slot==='buy') candidates=replenishment(id,rng,maths);
      else if(slot==='return') candidates=[returnCandidate(shadow,id,reference,maths)].filter(Boolean);
      else if(slot==='record') candidates=recordCandidates(id,rng,maths);
      else{
        candidates=saleCandidates(shadow,id,rng,maths,tax,slot==='returnable');
        // Prefer selling newly purchased lots, then alternate eligible lots.
        // Full-lot orders first, so repeated days do not drain all initial stock.
        const rank=v=>{const l=shadow.lots.find(x=>x.id===v.item.stock.lotId);
          return (l.id===preferred?1000000:0)+(l.quantity===v.item.stock.quantity?10000:0)+v.item.baseCents-Math.floor(l.costCents*v.item.stock.quantity/l.quantity);};
        candidates.sort((a,b)=>rank(b)-rank(a));
      }
      let accepted=null;
      for(const candidate of candidates){
        const check=validateCandidate(shadow,candidate);
        if(check.status==='ok'){accepted={candidate,state:check.state};break;}
      }
      if(!accepted)break;
      visits.push(accepted.candidate);shadow=accepted.state;
      if(slot==='buy')preferred='acquired-'+id;
      if(slot==='returnable'){reference=accepted.candidate;preferred=reference.item.stock.lotId;}
    }
    if(visits.length!==DAY_LENGTH)continue;
    const closed=settleRent(shadow), summary=economySummary(closed);
    // Positive net cash after rent as well as accounting profit, not merely
    // a viable queue which systematically consumes the working capital.
    if(closed.economyStatus!=='closed'||summary.profitCents<=0||summary.availableCents<start.cashCents)continue;
    return {status:'ok',attempts:attempt,shift:deepFreeze({id:'generated',title:'Campaign day '+day,short:'Campaign',economy:true,training:false,generated:true,
      version:CAMPAIGN_GENERATOR_VERSION,campaignDay:day,seed,maths,cashLevel,
      opening:{cashCents:start.cashCents,rentCents:start.rentCents,lots:structuredClone(start.lots)},visits})};
  }
  return {status:'unavailable',reason:'exhausted',attempts:MAX_DAY_ATTEMPTS};
}
