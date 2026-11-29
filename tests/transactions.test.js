import test from 'node:test';
import assert from 'node:assert/strict';
import {createShift,submitPrice,advanceShift,stockSummary} from '../transactions.js';
import {createCalculator} from '../calculator.js';
import {VISITS} from '../visits.js';
const ids=VISITS.map(v=>v.id),answers=['2.50','7.50','18','2.40'];
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);for(const x of Object.values(o))freeze(x);}return o;};
test('all four trades commit once, cash and lot changes reconcile',()=>{
 let state=createShift();
 const balances=[9750,10500,8700,8460];
 for(let i=0;i<ids.length;i++){
   const old=freeze(state);
   const r=submitPrice(old,ids[i],answers[i]);
   assert.equal(r.status,'correct');state=r.state;
   assert.equal(state.cashCents,balances[i]);assert.equal(state.records.length,i+1);
   assert.equal(old.records.length,i);assert.equal(state.trust,82+2*i);
   assert.equal(submitPrice(state,ids[i],answers[i]).status,'ignored');
   assert.strictEqual(submitPrice(state,ids[i],answers[i]).state,state);
   state=advanceShift(state,ids[i]);
 }
 assert.equal(state.phase,'complete');assert.equal(state.firstAttemptCorrect,4);
 assert.equal(state.cashCents,10000+state.records.reduce((s,r)=>s+r.cashDelta,0));
 assert.deepEqual(stockSummary(state,'apple'),{quantity:8,total:9,conditions:'8 fresh · 1 compost-only'});
 assert.equal(stockSummary(state,'seeds').quantity,4);
 assert.equal(stockSummary(state,'spade').quantity,3);
 assert.equal(stockSummary(state,'carrot').quantity,7);
 assert.equal(state.lots.find(l=>l.id==='seeds-heritage').quantity,0);
 assert.equal(state.lots.find(l=>l.id==='acquired-nia-spade').condition,'Refurbished equipment');
 assert.equal(state.lots.find(l=>l.id==='acquired-rafi-carrot').condition,'Certified organic');
 assert.equal(createShift().cashCents,10000);
});
test('incorrect, malformed, duplicate and stale submissions have no economic side effects',()=>{
 const start=freeze(createShift());
 for(const raw of ['', '2.500','bad','-1']){
   const r=submitPrice(start,ids[0],raw);assert.equal(r.status,'invalid');assert.strictEqual(r.state,start);
 }
 assert.strictEqual(advanceShift(start,ids[0]),start);
 assert.strictEqual(submitPrice(start,ids[1],answers[1]).state,start);
 let r=submitPrice(start,ids[0],'2');assert.equal(r.status,'incorrect');assert.equal(r.direction,'too-low');
 assert.equal(r.solution.answerCents,250);assert.equal(r.state.trust,70);
 assert.strictEqual(r.state.lots,start.lots);assert.strictEqual(r.state.records,start.records);assert.equal(r.state.cashCents,start.cashCents);
 const dup=submitPrice(r.state,ids[0],'2.00');assert.equal(dup.counted,false);assert.strictEqual(dup.state,r.state);
 r=submitPrice(r.state,ids[0],'3');assert.equal(r.direction,'too-high');assert.equal(r.state.trust,60);
 const corrected=submitPrice(r.state,ids[0],answers[0]);assert.equal(corrected.status,'correct');assert.equal(corrected.state.trust,62);assert.equal(corrected.state.firstAttemptCorrect,0);
 assert.equal(corrected.state.wrongAttempts,2);
 const next=advanceShift(corrected.state,ids[0]);assert.equal(next.index,1);assert.equal(next.currentMistakes,0);
 assert.strictEqual(submitPrice(next,ids[0],answers[0]).state,next);
});
test('insufficient funds or missing exact lot block without mutation',()=>{
 const poor={...createShift(),cashCents:249};
 assert.strictEqual(submitPrice(poor,ids[0],answers[0]).state,poor);
 assert.equal(submitPrice(poor,ids[0],answers[0]).reason,'funds');
 const s=advanceShift(submitPrice(createShift(),ids[0],answers[0]).state,ids[0]);
 const missing={...s,lots:s.lots.map(l=>l.id==='seeds-heritage'?{...l,quantity:0,costCents:0}:l)};
 const blocked=submitPrice(missing,ids[1],answers[1]);assert.equal(blocked.reason,'stock');assert.strictEqual(blocked.state,missing);
});
test('trust zero ends shift without mutation or further trades',()=>{
 let s=createShift();
 for(let i=0;i<8;i++)s=submitPrice(s,ids[0],String(i+10)).state;
 assert.equal(s.trust,0);assert.equal(s.phase,'failed');assert.equal(s.cashCents,10000);assert.equal(s.records.length,0);
 assert.strictEqual(submitPrice(s,ids[0],answers[0]).state,s);
 assert.strictEqual(advanceShift(s,ids[0]),s);
 assert.equal(createShift().trust,80);
});
function calc(keys){const c=createCalculator();for(const k of keys)c.press(k);return c.snapshot();}
test('calculator exact decimals, four operators, immediate execution and operator replacement',()=>{
 assert.equal(calc(['0','.','1','+','0','.','2','=']).display,'0.3');
 assert.equal(calc(['5','*','0','.','5','=']).display,'2.5');
 assert.equal(calc(['3','-','8','=']).display,'-5');
 assert.equal(calc(['8','/','4','=']).display,'2');
 assert.equal(calc(['2','+','3','*','4','=']).display,'20');
 assert.equal(calc(['2','+','*','3','=']).display,'6');
 assert.equal(calc(['2','+','=']).display,'2');
 assert.equal(calc(['3','+','2','=','=']).display,'5');
 assert.equal(calc(['2','.','.','5']).display,'2.5');
});
test('calculator approximate display retains exact value and supports clear/backspace/errors',()=>{
 const c=createCalculator();for(const k of ['1','/','3','='])c.press(k);
 assert.equal(c.snapshot().approx,true);assert.equal(c.snapshot().display,'0.3333333333');
 for(const k of ['*','3','='])c.press(k);
 assert.equal(c.snapshot().display,'1');assert.equal(c.snapshot().approx,false);
 assert.equal(calc(['1','2','Backspace','3']).display,'13');
 assert.equal(calc(['1','C']).display,'0');
 assert.equal(calc(['1','/','0','=']).error,'Divide by zero');
 assert.equal(calc(['1','/','0','=','7']).display,'7');
 assert.equal(calc(['9','9','9','9','9','9','9','9','9','9','9','*','9','=']).error,'Out of range');
 assert.equal(calc(['9','9','9','9','9','9','9','9','9','9','9','9']).display,'99999999999');
});

// Import the presentation module in Node as a syntax/linkage regression guard.
import {mountCustomers} from '../customers.js';
test('customer module imports without DOM side effects',()=>assert.equal(typeof mountCustomers,'function'));
