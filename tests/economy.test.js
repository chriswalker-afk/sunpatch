import test from 'node:test';
import assert from 'node:assert/strict';
import {createEconomy,applyEconomy,economySummary,refundQuote,settleRent,taxOn,assertEconomy} from '../economy.js';
import {getShift,TRAINING_SHIFTS} from '../training-shifts.js';
import {createShift,submitPrice,advanceShift,stockSummary} from '../transactions.js';
import {problemForVisit} from '../visit-pricing.js';
import {solveProblem} from '../percentage-engine.js';
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);for(const x of Object.values(o))freeze(x);}return o;};
const stock=(key,quantity,condition,short,art)=>({key,quantity,condition,short,art,available:true});
const sale={id:'sale',direction:'sell',customerId:'jun',stock:stock('spade',2,'New','new','spade'),netCents:6000,taxBps:1000,amountCents:6600};
const ret={id:'return-1',direction:'return',receiptId:'sale',customerId:'jun',quantity:1,amountCents:3300};
const buy={id:'supplier',direction:'buy',stock:stock('apple',1,'Fresh','fresh','apple'),amountCents:100};
function post(s,tx){const r=applyEconomy(freeze(s),tx);assert.equal(r.status,'ok',r.reason);return r.state;}
function blocked(s,tx,reason){const r=applyEconomy(freeze(s),tx);assert.equal(r.reason,reason);assert.strictEqual(r.state,s);}
test('opening funds, inventory, exact tax, record-only neutrality',()=>{
 const s=createEconomy();assert.equal(economySummary(s).inventoryCents,18080);
 assert.equal(economySummary(s).availableCents,10000);assert.equal(economySummary(s).profitCents,0);
 assert.equal(taxOn(5,1000),1);assert.equal(taxOn(4,1000),0);assert.equal(taxOn(101,1000),10);
 assert.throws(()=>taxOn(10,-1));assert.throws(()=>taxOn(1.5,1000));
 assert.strictEqual(applyEconomy(freeze(s),{id:'record',direction:'record',amountCents:500}).state,s);
});
test('sale and receipt-backed partial returns reconcile all accounts',()=>{
 const initial=createEconomy(),s=post(initial,sale);
 assert.deepEqual(economySummary(s),{cashCents:16600,availableCents:16000,taxCents:600,inventoryCents:14480,revenueCents:6000,cogsCents:3600,grossProfitCents:2400,rentCents:2500,rentPaidCents:0,profitCents:2400,status:'open'});
 blocked(s,sale,'duplicate');blocked(s,{...buy,amountCents:16001},'funds');blocked(s,{...sale,id:'more'},'stock');
 blocked(s,{...ret,receiptId:'missing'},'receipt');blocked(s,{...ret,customerId:'milo'},'receipt');
 blocked(s,{...ret,quantity:3},'receipt');blocked(s,{...ret,amountCents:3000},'amount');
 const q=refundQuote(s,ret);assert.equal(q.amountCents,3300);assert.equal(q.cogsCents,1800);
 const partial=post(s,ret);assert.equal(partial.sales[0].remainingQuantity,1);
 assert.equal(partial.cashCents,13300);assert.equal(partial.taxCents,300);assert.equal(partial.cogsCents,1800);
 assert.equal(stockSummary(partial,'spade').quantity,1);blocked(partial,ret,'duplicate');
 const full=post(partial,{...ret,id:'return-2'});
 assert.equal(full.cashCents,initial.cashCents);assert.equal(full.taxCents,0);assert.equal(full.cogsCents,0);
 assert.deepEqual(full.lots,initial.lots);blocked(full,{...ret,id:'return-3'},'receipt');
});
test('remainder cents and multi-lot partial refunds reconcile exactly',()=>{
 let s=createEconomy();const custom=stock('apple',2,'Special','special','apple');
 s=post(s,{...buy,id:'one',stock:custom,amountCents:101});
 s=post(s,{...buy,id:'two',stock:{...custom,quantity:1},amountCents:53});
 const before=s;s=post(s,{...sale,id:'odd',stock:{...custom,quantity:3},netCents:101,amountCents:111});
 let total=0;
 for(let i=0;i<3;i++){
  const tx={...ret,id:'odd-refund-'+i,receiptId:'odd',quantity:1};
  const q=refundQuote(s,tx);total+=q.amountCents;s=post(s,{...tx,amountCents:q.amountCents});
 }
 assert.equal(total,111);assert.equal(s.cashCents,before.cashCents);assert.equal(s.taxCents,0);
 assert.equal(s.revenueCents,0);assert.equal(s.cogsCents,0);assert.deepEqual(s.lots,before.lots);assertEconomy(s);
});
test('ring-fenced tax cannot fund purchases, returns or rent; closure terminal',()=>{
 let s=post(createEconomy({cashCents:0,rentCents:100}),sale);
 s=post(s,{...buy,amountCents:5950});assert.equal(s.cashCents,650);assert.equal(s.taxCents,600);
 blocked(s,{...buy,id:'extra',amountCents:51},'funds');blocked(s,ret,'funds');
 const failed=settleRent(freeze(s));assert.equal(failed.economyStatus,'failed');assert.equal(failed.cashCents,650);
 assert.strictEqual(settleRent(failed),failed);blocked(failed,{...buy,id:'late'},'closed');
 const paid=settleRent(createEconomy({cashCents:2500}));
 assert.equal(paid.cashCents,0);assert.equal(paid.rentPaidCents,2500);assert.equal(economySummary(paid).profitCents,-2500);
 assert.strictEqual(settleRent(paid),paid);blocked(paid,{...buy,id:'late'},'closed');
});
test('deterministic happy and cash-short days reconcile each visit',()=>{
 for(const [id,answers] of [['economy',[250,6600,3300,6600,1800,2000]],['economy-tight',[9000]]]){
  let s=createShift(id);const visits=getShift(id).visits;
  for(const [i,v] of visits.entries()){
   assert.equal(solveProblem(problemForVisit(v)).answerCents,answers[i]);
   assert.strictEqual(submitPrice(s,v.id,'').state,s);
   const wrong=submitPrice(freeze(s),v.id,'0');
   assert.equal(wrong.status,'incorrect');assert.equal(wrong.state.cashCents,s.cashCents);assert.strictEqual(wrong.state.lots,s.lots);
   const result=submitPrice(freeze(s),v.id,(answers[i]/100).toFixed(2));assert.equal(result.status,'correct',result.reason);
   if(v.item.direction==='record'){
    assert.deepEqual(economySummary(result.state),economySummary(s));assert.strictEqual(result.state.lots,s.lots);
    assert.strictEqual(result.state.sales,s.sales);assert.equal(result.record.cashDelta,0);
   }
   assert.strictEqual(submitPrice(result.state,v.id,'0').state,result.state);
   s=advanceShift(result.state,v.id);assertEconomy(s);
  }
  if(id==='economy'){
   assert.equal(s.phase,'complete');assert.equal(s.cashCents,15350);assert.equal(s.taxCents,900);
   assert.equal(economySummary(s).availableCents,14450);assert.equal(economySummary(s).profitCents,1500);
   assert.equal(economySummary(s).inventoryCents,15130);assert.equal(s.cogsCents,5000);
   assert.equal(stockSummary(s,'apple').quantity,0);assert.equal(stockSummary(s,'spade').quantity,2);
  }else{
   assert.equal(s.phase,'failed');assert.equal(s.economyStatus,'failed');assert.equal(s.cashCents,1000);assert.equal(s.rentPaidCents,0);
  }
  assert.strictEqual(advanceShift(s,visits.at(-1).id),s);assert.equal(createShift(id).cashCents,10000);
 }
});
test('practice and all 72 training visits retain original financial isolation',()=>{
 for(const id of ['practice',...TRAINING_SHIFTS.map(s=>s.id)]){
  let s=createShift(id);assert.equal(s.economyStatus,undefined);assert.equal(s.taxCents,undefined);
  if(id==='practice')continue;
  const initial=s;assert.equal(getShift(id).visits.length,6);
  for(const v of getShift(id).visits){
   const answer=solveProblem(problemForVisit(v)).answerCents;
   const result=submitPrice(s,v.id,(answer/100).toFixed(2));assert.equal(result.status,'correct');
   assert.equal(result.state.cashCents,initial.cashCents);assert.strictEqual(result.state.lots,initial.lots);
   assert.equal(result.state.taxCents,undefined);s=advanceShift(result.state,v.id);
  }
  assert.equal(s.phase,'complete');
 }
});
