import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDay,validSeed,seededRandom,validateCandidate,DAY_LENGTH,MAX_DAY_ATTEMPTS} from '../customer-generator.js';
import {createShift,activeShift,submitPrice,advanceShift} from '../transactions.js';
import {getVisitPolicies,effectiveSkill,TRAINING_SHIFTS} from '../training-shifts.js';
import {problemForVisit,documentView,economyTransactionForVisit} from '../visit-pricing.js';
import {solveProblem} from '../percentage-engine.js';
import {createEconomy,assertEconomy,economySummary,refundQuote,applyEconomy} from '../economy.js';
import {createInventory} from '../inventory.js';
const clone=x=>structuredClone(x);
const answer=v=>solveProblem(problemForVisit(v)).answerCents;
const money=n=>(n/100).toFixed(2);
const plan=(seed,maths='mixed',cashLevel='standard',extra={})=>{
  const r=generateDay({seed,maths,cashLevel,...extra});
  assert.equal(r.status,'ok',JSON.stringify({seed,maths,cashLevel,reason:r.reason}));
  return r.shift;
};
test('seed normalization, reproducible PRNG, boundary values, invalid settings',()=>{
  for(const [raw,want] of [[0,0],['0000',0],[4294967295,4294967295],['4294967295',4294967295],['',null],['-1',null],[NaN,null],[true,null],[4294967296,null],[1.5,null],['1e3',null],['<script>',null]]){
    assert.equal(validSeed(raw),want);
  }
  const a=seededRandom(42),b=seededRandom(42),c=seededRandom(43);
  const av=Array.from({length:100},a),bv=Array.from({length:100},b),cv=Array.from({length:100},c);
  assert.deepEqual(av,bv);assert.notDeepEqual(av,cv);assert.ok(av.every(n=>n>=0&&n<1));
  for(const settings of [{seed:-1},{seed:1,maths:'unknown'},{seed:1,cashLevel:'unknown'},{seed:1,maxAttempts:0},{seed:1,maxAttempts:MAX_DAY_ATTEMPTS+1}]){
    assert.equal(generateDay(settings).status,'unavailable');assert.equal(generateDay(settings).attempts,0);
  }
});
test('identical seed/settings replay immutable, distinct seeds vary, independent maths/cash choices',()=>{
  const signatures=new Set();
  for(const seed of [0,1,42,99,1234567890,4294967295]){
    const a=plan(seed),b=plan(String(seed));
    assert.deepEqual(a,b);assert.ok(Object.isFrozen(a)&&Object.isFrozen(a.visits)&&Object.isFrozen(a.visits[0].item));
    signatures.add(JSON.stringify(a.visits.map(v=>[v.customer.id,v.item.stockKey,v.item.direction,v.item.baseCents,v.item.stock?.quantity,v.economyPolicies])));
  }
  assert.equal(signatures.size,6);
  for(const maths of ['simple','mixed'])for(const cashLevel of ['standard','lean']){
    const day=plan(42,maths,cashLevel);
    assert.equal(day.opening.cashCents,cashLevel==='standard'?10000:4000);
    assert.equal(day.opening.rentCents,2500);
    assert.ok(day.visits.every(v=>maths==='simple'?[1,2].includes(v.skill):v.skill===12));
  }
});
// Independent integer/rational answer check for generated cases. Rates have at
// most one decimal place; apply all ordered factors, then round once.
function independentAnswer(v){
  const s=effectiveSkill(v),i=v.item,rules=getVisitPolicies(v);
  const rate=p=>BigInt(Math.round(Number(p.percent)*100));
  if(s<=7){
    let n=BigInt(i.baseCents),d=1n;
    for(const p of rules){const r=rate(p);n*=10000n+(p.direction==='increase'?r:-r);d*=10000n;}
    return Number((2n*n+d)/(2n*d));
  }
  const r=rate(rules[0]),inc=rules[0].direction==='increase',factor=10000n+(inc?r:-r);
  const n=BigInt(s<=9?i.document.changeCents:i.document.finalCents)*(s<=9?factor:10000n);
  const d=s<=9?r:factor;assert.equal(n%d,0n);
  return Number(n/d);
}
test('256 generated day playthroughs: exact maths, all stock/cash/receipt invariants, profitable closure',()=>{
  const kinds=new Set(),goods=new Set(),people=new Set(),orders=new Set(),skills=new Set();
  for(const maths of ['simple','mixed'])for(const cashLevel of ['standard','lean'])for(let seed=0;seed<64;seed++){
    const day=plan(seed,maths,cashLevel);
    assert.equal(day.visits.length,DAY_LENGTH);
    assert.equal(new Set(day.visits.map(v=>v.id)).size,DAY_LENGTH);
    const sequence=day.visits.map(v=>v.item.direction).join(',');
    orders.add(sequence);
    let state=createShift('generated',{definition:day});
    assert.equal(activeShift(state),day);
    const beforeOpening=JSON.stringify(day.opening);
    for(const visit of day.visits){
      const item=visit.item;skills.add(effectiveSkill(visit));kinds.add(item.direction);goods.add(item.stockKey);people.add(visit.customer.id);
      const n=answer(visit);assert.equal(n,independentAnswer(visit));assert.ok(n>0);
      assert.ok(visit.beats.every(b=>typeof b.line==='string'&&b.line.length<=90));
      assert.equal(item.condition,getVisitPolicies(visit).map(p=>p.label).join(' → '));
      if(item.document){
        assert.equal(Object.hasOwn(item,'baseCents'),false);
        assert.deepEqual(Object.keys(item.document),[effectiveSkill(visit)<=9?'changeCents':'finalCents']);
        const view=documentView(visit);assert.ok(view);assert.equal(Object.hasOwn(view,'answerCents'),false);
      }
      if(item.direction==='sell'){
        const lot=state.lots.find(x=>x.id===item.stock.lotId);
        assert.ok(lot.available&&lot.key===item.stockKey&&lot.condition===item.stock.condition&&lot.quantity>=item.stock.quantity);
      }
      if(item.direction==='return'){
        const quote=refundQuote(state,{receiptId:item.receiptId,customerId:visit.customer.id,quantity:item.returnQuantity});
        assert.ok(quote);assert.equal(quote.amountCents,n);
        assert.equal(quote.receipt.grossCents,item.baseCents);
      }
      const snapshot=JSON.stringify(state),check=validateCandidate(state,visit);
      assert.equal(check.status,'ok');
      assert.equal(JSON.stringify(state),snapshot);
      const wrong=submitPrice(state,visit.id,money(n+1));assert.equal(wrong.status,'incorrect');
      assert.deepEqual(economySummary(wrong.state),economySummary(state));
      assert.deepEqual(wrong.state.lots,state.lots);assert.deepEqual(wrong.state.sales,state.sales);
      const submitted=submitPrice(state,visit.id,money(n));assert.equal(submitted.status,'correct');
      assert.equal(submitted.state.phase,'settled');assertEconomy(submitted.state);
      assert.deepEqual(economySummary(submitted.state),economySummary(check.state));
      if(item.direction==='record')assert.deepEqual(economySummary(submitted.state),economySummary(state));
      assert.equal(submitPrice(submitted.state,visit.id,money(n)).state,submitted.state);
      assert.ok(economySummary(submitted.state).availableCents>=state.rentCents);
      state=advanceShift(submitted.state,visit.id);
    }
    assert.equal(state.phase,'complete');
    assert.equal(state.rentPaidCents,2500);
    assert.ok(economySummary(state).profitCents>=0);
    assert.equal(state.records.length,DAY_LENGTH);
    assert.equal(JSON.stringify(day.opening),beforeOpening);
    const replay=createShift('generated',{definition:day});
    assert.equal(activeShift(replay),day);assert.equal(replay.cashCents,day.opening.cashCents);
    assert.deepEqual(replay.lots,day.opening.lots);assert.equal(replay.records.length,0);
  }
  assert.deepEqual([...kinds].sort(),['buy','record','return','sell']);
  assert.ok(goods.size>=6);assert.equal(people.size,4);assert.ok(orders.size>10);
  assert.ok([1,2,3,4,5,6,7,8,9,10,11].every(s=>skills.has(s)),[...skills].join(','));
});
test('candidate validation rejects unavailable/compost stock, invalid maths, unaffordable buys and invalid receipts without mutation',()=>{
  const day=plan(31,'mixed','lean'),state=createEconomy(day.opening),snapshot=JSON.stringify(state);
  const sale=clone(day.visits[0]);
  assert.equal(sale.item.direction,'sell');
  const unavailable=clone(sale);unavailable.item.stock.quantity=999;
  assert.equal(validateCandidate(state,unavailable).status,'blocked');
  const wrongLot=clone(sale);wrongLot.item.stock.lotId='absent';assert.equal(validateCandidate(state,wrongLot).status,'blocked');
  const brokenMath=clone(sale);brokenMath.economyPolicies[0].percent='0';assert.equal(validateCandidate(state,brokenMath).status,'blocked');
  const compost=clone(state);const target=compost.lots.find(l=>l.id===sale.item.stock.lotId);target.available=false;target.short='compost-only';
  assert.equal(validateCandidate(compost,sale).status,'blocked');
  const expensive=clone(day.visits.find(v=>v.item.direction==='buy'&&!v.item.document));
  expensive.item.baseCents=100000;
  assert.equal(validateCandidate(state,expensive).status,'blocked');
  const invalidReturn=clone(day.visits.find(v=>v.item.direction==='return'));
  assert.equal(validateCandidate(state,invalidReturn).status,'blocked');
  const first=validateCandidate(state,sale);assert.equal(first.status,'ok');
  invalidReturn.item.receiptId='not-a-receipt';assert.equal(validateCandidate(first.state,invalidReturn).status,'blocked');
  assert.equal(validateCandidate(state,null).status,'blocked');
  assert.equal(JSON.stringify(state),snapshot);
});
test('bounded impossible days, malformed opening state, graceful exhaustion; authored shifts untouched',()=>{
  const empty={cashCents:10000,rentCents:2500,lots:[]},snapshot=JSON.stringify(empty);
  const exhausted=generateDay({seed:1,opening:empty,maxAttempts:3});
  assert.deepEqual(exhausted,{status:'unavailable',reason:'exhausted',attempts:3});
  assert.equal(JSON.stringify(empty),snapshot);
  assert.equal(generateDay({seed:0,opening:{cashCents:2499,rentCents:2500,lots:createInventory()}}).reason,'rent-reserve');
  assert.equal(generateDay({seed:0,opening:{cashCents:-1}}).reason,'opening');
  assert.equal(TRAINING_SHIFTS.length,12);
  assert.equal(TRAINING_SHIFTS.flatMap(s=>s.visits).length,72);
  assert.equal(activeShift(createShift('practice')).visits.length,4);
  assert.equal(activeShift(createShift('economy')).visits.length,6);
  assert.equal(activeShift(createShift('economy-tight')).visits.length,1);
});
