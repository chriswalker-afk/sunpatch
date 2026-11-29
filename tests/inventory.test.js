import test from 'node:test';
import assert from 'node:assert/strict';
import {createInventory,assertInventory,applyInventory,lotsForShelf,compostLots,quantityOf,summarizeStock} from '../inventory.js';
import {createShift,submitPrice,advanceShift} from '../transactions.js';
import {TRAINING_SHIFTS} from '../training-shifts.js';
import {problemForVisit} from '../visit-pricing.js';
import {solveProblem,formatMoney} from '../percentage-engine.js';
const freeze=lots=>Object.freeze(lots.map(l=>Object.freeze(l)));
const purchase=(id,stock,amountCents)=>({id,direction:'buy',stock,amountCents});
const sale=(id,stock,amountCents=100)=>({id,direction:'sell',stock,amountCents});
const stock=(key,condition,quantity,available=true,short='fresh',art=key)=>({key,condition,quantity,available,short,art});
const cost=lots=>lots.reduce((sum,l)=>sum+l.costCents,0);
test('opening inventory stable identifiers, independent objects and integer costs',()=>{
 const a=createInventory(),b=createInventory();
 assert.deepEqual(a,b);assert.notStrictEqual(a,b);assert.notStrictEqual(a[0],b[0]);
 assert.strictEqual(assertInventory(a),a);assert.equal(new Set(a.map(l=>l.id)).size,a.length);
 assert.equal(quantityOf(lotsForShelf(a,'seeds')),5);assert.equal(compostLots(a).length,0);
 for(const broken of [{...a[0],quantity:-1},{...a[0],quantity:1.5},{...a[0],costCents:-1},{...a[0],costCents:0.1},{...a[0],quantity:0},{...a[0],short:'compost-only'}]){
   assert.throws(()=>assertInventory([broken]),/Invalid inventory lot/);
 }
 assert.throws(()=>assertInventory([a[0],a[0]]),/Invalid inventory lot/);
});
test('arbitrary purchases preserve separate lots, eligibility and total cost',()=>{
 const opening=freeze(createInventory());
 const damaged=stock('apple','Insect damage',3,false,'compost-only','damaged-apple');
 const r=applyInventory(opening,purchase('any-order',damaged,701));
 assert.equal(r.status,'ok');assert.notStrictEqual(r.lots,opening);
 assert.equal(r.lots.at(-1).id,'acquired-any-order');assert.equal(r.lots.at(-1).costCents,701);
 assert.equal(cost(r.lots),cost(opening)+701);
 assert.equal(quantityOf(compostLots(r.lots)),3);assert.equal(summarizeStock(r.lots,'apple').quantity,8);
 const dup=applyInventory(r.lots,purchase('any-order',damaged,701));
 assert.equal(dup.reason,'duplicate');assert.strictEqual(dup.lots,r.lots);
 const bad=applyInventory(r.lots,sale('no-damage',stock('apple','Insect damage',1)));
 assert.equal(bad.reason,'stock');assert.strictEqual(bad.lots,r.lots);
});
test('multi-lot condition-aware FIFO sales and exact cent reconciliation',()=>{
 const opening=freeze(createInventory());
 const r=applyInventory(opening,purchase('more-heritage',stock('seeds','Heritage seeds',3,true,'heritage','heritage-seeds'),100));
 const lots=freeze(r.lots);
 const insufficient=applyInventory(lots,sale('too-many',stock('seeds','Heritage seeds',5)));
 assert.equal(insufficient.reason,'stock');assert.strictEqual(insufficient.lots,lots);
 const exact=applyInventory(lots,sale('specific',{...stock('seeds','Heritage seeds',2),lotId:'seeds-heritage'}));
 assert.equal(exact.reason,'stock');assert.strictEqual(exact.lots,lots);
 const r2=applyInventory(lots,sale('first-sale',stock('seeds','Heritage seeds',2)));
 assert.deepEqual(r2.movements,[{lotId:'seeds-heritage',quantity:-1,costCents:-400},{lotId:'acquired-more-heritage',quantity:-1,costCents:-33}]);
 assert.equal(r2.lots.find(l=>l.id==='seeds-standard').quantity,4);
 assert.equal(r2.lots.find(l=>l.id==='acquired-more-heritage').costCents,67);
 const r3=applyInventory(r2.lots,sale('last-sale',stock('seeds','Heritage seeds',2)));
 assert.equal(r3.movements[0].costCents,-67);assert.equal(r3.lots.at(-1).quantity,0);
 assert.equal(r3.lots.at(-1).costCents,0);assert.equal(cost(r3.lots),cost(lots)-500);
 assert.equal(summarizeStock(r3.lots,'seeds').quantity,4);
 assert.strictEqual(applyInventory(r3.lots,{direction:'record'}).lots,r3.lots);
});
test('invalid requests and failed stock transactions cannot alter frozen inputs',()=>{
 const lots=freeze(createInventory());
 for(const quantity of [0,-1,1.5,Infinity,NaN]){
   assert.throws(()=>applyInventory(lots,purchase('bad',stock('apple','Fresh',quantity),100)),/Invalid inventory transaction/);
 }
 assert.throws(()=>applyInventory(lots,purchase('bad',stock('apple','Fresh',1),-1)));
 assert.throws(()=>applyInventory(lots,purchase('bad',stock('missing','Fresh',1),100)));
 assert.throws(()=>applyInventory(lots,purchase('bad',stock('apple','Insect damage',1,true,'compost-only'),100)));
 assert.strictEqual(applyInventory(lots,sale('wrong-condition',stock('apple','Organic',1))).lots,lots);
});
test('practice receipts reconcile inventory and reject stale, wrong and duplicate settlements',()=>{
 let s=createShift();
 const a=submitPrice(s,'milo-apple','2.50');
 assert.deepEqual(a.record.stockMovements,[{lotId:'acquired-milo-apple',quantity:1,costCents:250}]);
 assert.strictEqual(submitPrice(a.state,'milo-apple','2.50').state,a.state);
 s=advanceShift(a.state,'milo-apple');
 const wrong=submitPrice(s,'jun-seeds','1');
 assert.strictEqual(wrong.state.lots,s.lots);assert.equal(wrong.state.cashCents,s.cashCents);
 const b=submitPrice(wrong.state,'jun-seeds','7.50');
 assert.deepEqual(b.record.stockMovements,[{lotId:'seeds-heritage',quantity:-1,costCents:-400}]);
 assert.equal(cost(b.state.lots),cost(s.lots)-400);
 assert.strictEqual(submitPrice({...b.state,phase:'trading'},'jun-seeds','7.50').status,'ignored');
});
test('all 72 simulated encounters preserve inventory identity, cost and cash',()=>{
 let n=0;
 for(const chosen of TRAINING_SHIFTS){
   let s=createShift(chosen.id);const initial=freeze(s.lots),cash=s.cashCents;
   s={...s,lots:initial};
   for(const v of chosen.visits){
     const answer=formatMoney(solveProblem(problemForVisit(v)).answerCents).slice(1);
     const r=submitPrice(s,v.id,answer);
     assert.equal(r.status,'correct');assert.strictEqual(r.state.lots,initial);
     assert.equal(r.record.cashDelta,0);assert.equal(r.state.cashCents,cash);
     assert.ok(!('stockMovements' in r.record));n++;
     s=advanceShift(r.state,v.id);
   }
   assert.equal(s.phase,'complete');
 }
 assert.equal(n,72);
});
