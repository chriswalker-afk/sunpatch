import test from 'node:test';
import assert from 'node:assert/strict';
import {getShift,getVisitPolicies,effectiveSkill,TRAINING_SHIFTS} from '../training-shifts.js';
import {problemForVisit,documentView} from '../visit-pricing.js';
import {solveProblem,publicProblem,formatMoney} from '../percentage-engine.js';
import {createShift,submitPrice,advanceShift} from '../transactions.js';
import {createTutorial,tutorialEvent,tutorialView} from '../tutorial.js';
import {readFileSync} from 'node:fs';
const expected=[[3600,3500,2640,4750,2160,6000],[3200,3400,2200,5100,1280,2550],[3000,3500,2200,3800,1800,5000],[4000,5400,2750,6000,1600,3000],[1980,1200,3500,2160,3300,4200]];
const art=readFileSync(new URL('../assets/objects.svg',import.meta.url),'utf8');
for(const [i,answers] of expected.entries())test('Advanced shift '+(i+8)+' six independent exact-cent encounters',()=>{
 const shift=getShift(String(i+8)),initial=createShift(shift.id);let state=initial;
 assert.equal(shift.visits.length,6);
 const ids=new Set();
 for(const [j,v] of shift.visits.entries()){
  assert.ok(!ids.has(v.id));ids.add(v.id);assert.equal(v.shiftId,shift.id);assert.equal(v.skill,i+8);
  const problem=problemForVisit(v),solution=solveProblem(problem),p=publicProblem(problem),k=effectiveSkill(v),doc=documentView(v);
  assert.equal(solution.answerCents,answers[j]);
  assert.ok(!solution.steps.some(x=>x.kind==='round'));
  if(k>=8){
    assert.ok(doc);assert.ok(!Object.hasOwn(v.item,'baseCents'));
    assert.ok(!Object.hasOwn(p.given,'baseCents'));
    assert.deepEqual(Object.keys(v.item.document),[k<=9?'changeCents':'finalCents']);
    assert.equal(doc.targetLabel,k<=9?'Total due':'Original price');
    assert.equal(doc.record,k>=10);
    assert.equal(v.item.direction==='record',k>=10);
    assert.ok(!JSON.stringify(doc).includes(formatMoney(answers[j])));
    assert.notEqual(doc.givenValue,formatMoney(answers[j]));
    assert.ok(!Object.hasOwn(doc,'skill'));assert.ok(!Object.hasOwn(doc,'answerCents'));
  }else assert.equal(doc,null);
  assert.ok(art.includes('id="'+v.item.art+'"'));
  for(const b of v.beats)assert.ok(art.includes('id="'+b.face+'"'));
  const invalid=submitPrice(state,v.id,'');
  assert.strictEqual(invalid.state,state);assert.equal(invalid.status,'invalid');assert.ok(!('solution' in invalid));
  const wrong=submitPrice(state,v.id,'0');
  assert.equal(wrong.status,'incorrect');assert.equal(wrong.solution.answerCents,answers[j]);
  assert.strictEqual(wrong.state.lots,state.lots);assert.equal(wrong.state.cashCents,state.cashCents);
  const r=submitPrice(state,v.id,formatMoney(answers[j]).slice(1));
  assert.equal(r.status,'correct');assert.equal(r.record.cashDelta,0);assert.equal(r.state.records.length,j+1);
  assert.strictEqual(r.state.lots,initial.lots);assert.equal(r.state.cashCents,initial.cashCents);
  if(doc)assert.equal(r.record.target,solution.target);
  assert.strictEqual(submitPrice(r.state,v.id,'0').state,r.state);
  state=advanceShift(r.state,v.id);
 }
 assert.equal(state.phase,'complete');assert.equal(state.firstAttemptCorrect,6);
});
test('documents reject base leakage, wrong direction, extra amount and rate mismatch',()=>{
 const v=getShift('8').visits[0],r=getShift('10').visits[0];
 assert.throws(()=>problemForVisit({...v,item:{...v.item,baseCents:3000}}),/known amount/);
 assert.throws(()=>problemForVisit({...v,item:{...v.item,document:{changeCents:600,finalCents:3600}}}),/known amount/);
 assert.throws(()=>problemForVisit({...r,item:{...r.item,direction:'buy'}}),/direction/);
 assert.throws(()=>problemForVisit({...v,item:{...v.item,policy:'missing'}}),/unavailable/);
});
test('inverse hints fade and never evaluate the missing amount',()=>{
 for(const id of ['8','9','10','11']){
  const [v,v2,v3]=getShift(id).visits;
  const e=(s,type,visit=v,extra={})=>tutorialEvent(s,{type,...extra},visit);
  let s=e(createTutorial(),'start');s=e(s,'inspect');s=e(s,'guide',v,{page:'produce'});
  assert.equal(s.step,'multiplier');
  assert.ok(tutorialView(s,v).formula);
  s=e(s,'calculate');
  const view=tutorialView(s,v),answer=solveProblem(problemForVisit(v)).answerCents;
  assert.match(view.formula,/÷.*= \?/);
  assert.ok(!view.formula.includes(formatMoney(answer)));
  assert.equal(e(s,'equals',v,{display:'0'}).step,'calculator');
  assert.equal(e(s,'equals',v,{display:formatMoney(answer).slice(1)}).step,'till');
  s=e(s,'visit',v2,{index:1});s=e(s,'inspect',v2);s=e(s,'guide',v2,{page:'supplies'});
  assert.equal(tutorialView(s,v2).formula,'');s=e(s,'calculate',v2);assert.equal(tutorialView(s,v2).formula,'');
  s=e(s,'visit',v3,{index:2});assert.equal(tutorialView(s,v3).target,null);
 }
});
test('mixed shift wraps six distinct methods and is independent on every visit until requested',()=>{
 const mixed=getShift('12');assert.deepEqual(mixed.visits.map(effectiveSkill),[4,7,8,9,10,11]);
 for(const [index,v] of mixed.visits.entries()){
  const p=problemForVisit(v);assert.equal(p.skill,12);assert.equal(p.problem.skill,effectiveSkill(v));
  const s=tutorialEvent(createTutorial(0,true),{type:'visit',index},v);
  assert.equal(s.enabled,false);assert.equal(tutorialView(s,v).target,null);assert.equal(tutorialView(s,v).formula,'');
  const started=tutorialEvent(s,{type:'start'},v);assert.equal(started.full,true);
 }
 assert.equal(TRAINING_SHIFTS.length,12);
});
