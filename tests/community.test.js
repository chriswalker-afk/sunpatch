import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommunity,communityEvent,communitySummary,trustBand,customerReaction} from '../community.js';
import {createShift,activeShift,submitPrice,advanceShift} from '../transactions.js';
import {generateDay} from '../customer-generator.js';
import {solveProblem} from '../percentage-engine.js';
import {problemForVisit} from '../visit-pricing.js';
import {economySummary} from '../economy.js';
const money=n=>(n/100).toFixed(2),answer=v=>solveProblem(problemForVisit(v)).answerCents;
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);for(const v of Object.values(o))freeze(v);}return o;};
const incorrect=(s,cents,extra={})=>communityEvent(s,{type:'incorrect',visitId:'a',direction:'too-low',cents,...extra});
test('community policy clamps, distinguishes bands, ignores non-events and duplicate settlements',()=>{
 let s=freeze({...createCommunity(),phase:'trading',trust:99});
 for(const type of ['hint','invalid','blocked','navigation','next'])assert.strictEqual(communityEvent(s,{type}),s);
 assert.strictEqual(incorrect(s,-1),s);assert.strictEqual(incorrect(s,NaN),s);
 s=communityEvent(s,{type:'settled',visitId:'a'});
 assert.equal(s.trust,100);assert.equal(s.communityEvents[0].delta,1);
 assert.equal(s.communityEvents[0].reason,'first-attempt');
 assert.strictEqual(communityEvent(s,{type:'settled',visitId:'a'}),s);
 assert.strictEqual(incorrect(s,10),s);
 assert.deepEqual([0,24,25,59,60,89,90,100].map(trustBand),['critical','critical','struggling','struggling','healthy','healthy','thriving','thriving']);
 const low=incorrect({...createCommunity(),phase:'trading',trust:3},5);
 assert.equal(low.trust,0);assert.equal(low.failureReason,'trust');assert.equal(low.communityEvents[0].delta,-3);
});
test('nonconsecutive duplicate amounts do not penalise; correction is not first-attempt success',()=>{
 let s=freeze(createShift()),id=activeShift(s).visits[0].id;
 for(const raw of ['2','3'])s=submitPrice(s,id,raw).state;
 for(const raw of ['2.00','3.0','bad',''])assert.strictEqual(submitPrice(s,id,raw).state,s);
 assert.equal(s.trust,60);assert.equal(s.wrongAttempts,2);
 assert.deepEqual(s.currentWrongCents,[200,300]);
 const settled=submitPrice(s,id,'2.50');
 assert.equal(settled.corrected,true);s=settled.state;
 assert.deepEqual(communitySummary(s),{trust:62,band:'healthy',completed:1,firstAttemptCorrect:0,satisfied:0,reassured:1,mood:'reassured',wrongAttempts:2});
 assert.equal(s.communityEvents.at(-1).reason,'corrected');
 assert.strictEqual(submitPrice(s,id,'2.50').state,s);
 s=advanceShift(s,id);assert.deepEqual(s.currentWrongCents,[]);
 const next=activeShift(s).visits[1];s=submitPrice(s,next.id,'2').state;
 assert.equal(s.trust,52);assert.equal(s.currentMistakes,1);
 s=submitPrice(s,next.id,money(answer(next))).state;
 assert.equal(s.completedVisits,2);assert.equal(s.reassuredCustomers,2);
});
test('blocked funds, stock and receipts do not penalise even on a wrong entered amount',()=>{
 const start=createShift(),first=activeShift(start).visits[0];
 const poor=freeze({...start,cashCents:0});
 for(const raw of ['2.50','1']){const x=submitPrice(poor,first.id,raw);assert.equal(x.status,'blocked');assert.strictEqual(x.state,poor);}
 let s=advanceShift(submitPrice(start,first.id,'2.50').state,first.id),v=activeShift(s).visits[1];
 const empty=freeze({...s,lots:s.lots.map(l=>({...l,quantity:0,costCents:0}))});
 assert.strictEqual(submitPrice(empty,v.id,'1').state,empty);
 s=createShift('generated',{definition:generateDay({seed:42}).shift});
 while(activeShift(s).visits[s.index].item.direction!=='return'){
   v=activeShift(s).visits[s.index];s=advanceShift(submitPrice(s,v.id,money(answer(v))).state,v.id);
 }
 // Keep the economy internally valid; only the requested receipt reference is invalid.
 const definition=structuredClone(activeShift(s));
 definition.visits[s.index].item.receiptId='not-an-existing-receipt';
 v=definition.visits[s.index];const noReceipt=freeze({...s,generatedDay:definition});
 for(const raw of [money(answer(v)),money(answer(v)+1)]){const x=submitPrice(noReceipt,v.id,raw);assert.equal(x.status,'blocked');assert.equal(x.reason,'receipt');assert.strictEqual(x.state,noReceipt);}
});
test('all four customers and every direction have distinct appropriate low/high reactions without numeric answers',()=>{
 for(const direction of ['buy','sell','return','record']){
   const all=new Set();
   for(const id of ['milo','jun','nia','rafi']){
     const low=customerReaction(id,direction,'incorrect',{errorDirection:'too-low'}),high=customerReaction(id,direction,'incorrect',{errorDirection:'too-high'});
     assert.notEqual(low,high);
     for(const line of [low,high]){
       assert.ok(line.length<=55);assert.doesNotMatch(line,/[0-9%$]/);all.add(line);
     }
     assert.notEqual(customerReaction(id,direction,'correct'),customerReaction(id,direction,'correct',{corrected:true}));
   }
   assert.equal(all.size,8);
 }
 assert.match(customerReaction('milo','buy','incorrect',{errorDirection:'too-low'}),/pay me/);
 assert.match(customerReaction('milo','sell','incorrect',{errorDirection:'too-high'}),/costs more/);
 assert.match(customerReaction('milo','return','incorrect',{errorDirection:'too-low'}),/refund.*small/);
 assert.match(customerReaction('milo','record','incorrect',{errorDirection:'too-high'}),/entry.*high/);
});
test('generated days: corrected completion, zero-trust failure after settlement, exact same-seed replay and rent separation',()=>{
 for(const maths of ['simple','mixed'])for(const cashLevel of ['standard','lean']){
   const day=generateDay({seed:42,maths,cashLevel}).shift,opening=freeze(createShift('generated',{definition:day}));
   let s=opening;
   for(const [i,v] of day.visits.entries()){
     if(i===0){const wrong=submitPrice(s,v.id,money(answer(v)+1));assert.deepEqual(economySummary(wrong.state),economySummary(s));s=wrong.state;}
     s=advanceShift(submitPrice(s,v.id,money(answer(v))).state,v.id);
   }
   assert.equal(s.phase,'complete');assert.equal(s.rentPaidCents,2500);assert.equal(s.trust,86);
   assert.equal(s.completedVisits,8);assert.equal(s.firstAttemptCorrect,7);assert.equal(s.satisfiedCustomers,7);assert.equal(s.reassuredCustomers,1);
   assert.equal(s.failureReason,null);assert.deepEqual(createShift('generated',{definition:day}),opening);
   const first=day.visits[0];s=advanceShift(submitPrice(opening,first.id,money(answer(first))).state,first.id);
   const before=economySummary(s),second=day.visits[1];
   for(let k=1;k<=9;k++)s=submitPrice(s,second.id,money(answer(second)+k)).state;
   assert.equal(s.trust,0);assert.equal(s.phase,'failed');assert.equal(s.failureReason,'trust');assert.equal(s.economyStatus,'open');
   assert.equal(s.rentPaidCents,0);assert.equal(s.records.length,1);assert.deepEqual(economySummary(s),before);
   assert.strictEqual(advanceShift(s,second.id),s);assert.strictEqual(submitPrice(s,second.id,money(answer(second))).state,s);
   assert.deepEqual(createShift('generated',{definition:day}),opening);
 }
 let s=createShift('economy-tight'),v=activeShift(s).visits[0];
 s=advanceShift(submitPrice(s,v.id,money(answer(v))).state,v.id);
 assert.equal(s.phase,'failed');assert.equal(s.failureReason,'rent');assert.equal(s.trust,82);
});
test('training remains independent and nonblocking even at zero trust',()=>{
 let s=createShift('1'),v=activeShift(s).visits[0];
 for(let k=1;k<=10;k++)s=submitPrice(s,v.id,money(answer(v)+k)).state;
 assert.equal(s.phase,'trading');assert.equal(s.trust,0);assert.equal(s.failureReason,null);
 s=submitPrice(s,v.id,money(answer(v))).state;assert.equal(s.trust,2);assert.equal(s.reassuredCustomers,1);
 assert.equal(createShift('12').trust,80);
});
