import test from 'node:test';
import assert from 'node:assert/strict';
import {TRAINING_SHIFTS,getShift,rulesForShift,getVisitPolicy,getVisitPolicies} from '../training-shifts.js';
import {problemForVisit} from '../visit-pricing.js';
import {solveProblem,formatMoney} from '../percentage-engine.js';
import {createShift,submitPrice,advanceShift} from '../transactions.js';
import {createTutorial,tutorialEvent,tutorialView} from '../tutorial.js';
import {readFileSync} from 'node:fs';
const expected=[[240,750,480,880,1000,330],[250,1800,420,175,2700,280],[282,990,940,1350,1620,405],[550,1980,444,1188,2970,703],[660,1150,528,2300,990,3450],[360,1275,720,2040,540,2550],[540,920,810,1840,432,1380]];
const art=readFileSync(new URL('../assets/objects.svg',import.meta.url),'utf8');
for(const [i,shift] of TRAINING_SHIFTS.slice(0,7).entries())test('Shift '+shift.id+' six coherent exact-cent fixtures and independent scoring',()=>{
  assert.equal(shift.visits.length,6);
  const ids=new Set();
  let state=createShift(shift.id);
  const start=state;
  for(const [j,v] of shift.visits.entries()){
    assert.equal(v.skill,i+1);assert.equal(v.shiftId,shift.id);assert.ok(!ids.has(v.id));ids.add(v.id);
    const p=problemForVisit(v),sol=solveProblem(p),policies=getVisitPolicies(v);
    assert.equal(sol.answerCents,expected[i][j]);
    assert.ok(!sol.steps.some(s=>s.kind==='round'));
    assert.equal(v.item.condition,policies.map(r=>r.label).join(' → '));
    assert.equal(p.adjustments.length,i>=4?2:1);
    for(const policy of policies)assert.ok(rulesForShift(shift.id)[policy.page].some(r=>r[0]===policy.label&&r[1]===(policy.direction==='increase'?'+':'−')+policy.percent+'%'));
    if(i>=4){
      const sum=policies.reduce((a,r)=>a+(r.direction==='increase'?1:-1)*Number(r.percent),0);
      const naive=v.item.baseCents*(100+sum)/100;
      assert.notEqual(sol.answerCents,naive,'adding rates must not give the right answer');
      assert.equal(submitPrice(state,v.id,formatMoney(naive).slice(1)).status,'incorrect');
      assert.equal(sol.steps.filter(s=>s.kind==='apply').length,2);
    }
    assert.ok(art.includes('id="'+v.item.art+'"'));
    for(const b of v.beats)assert.ok(art.includes('id="'+b.face+'"'));
    const r=submitPrice(state,v.id,formatMoney(expected[i][j]).slice(1));
    assert.equal(r.status,'correct');assert.equal(r.state.records.length,j+1);
    assert.equal(r.state.cashCents,start.cashCents);assert.strictEqual(r.state.lots,start.lots);
    assert.strictEqual(submitPrice(r.state,v.id,'0').state,r.state);
    state=advanceShift(r.state,v.id);
  }
  assert.equal(state.phase,'complete');assert.equal(state.firstAttemptCorrect,6);
  assert.equal(createShift(shift.id).records.length,0);
});
test('training is non-failing, invalid and stale prices do not affect scoring',()=>{
  let s=createShift('4');const start=s;const v=getShift('4').visits[0];
  assert.strictEqual(submitPrice(s,'1-1','1').state,s);
  assert.strictEqual(submitPrice(s,v.id,'bad').state,s);
  for(let k=0;k<10;k++)s=submitPrice(s,v.id,String(100+k)).state;
  assert.equal(s.trust,0);assert.equal(s.phase,'trading');
  const correct=submitPrice(s,v.id,'5.50');
  assert.equal(correct.status,'correct');assert.equal(correct.state.firstAttemptCorrect,0);
  assert.strictEqual(correct.state.lots,start.lots);assert.equal(correct.state.cashCents,start.cashCents);
});
test('harder shift guide drives Sprig and no answer is filled',()=>{
 const v=getShift('3').visits[0];let s=createTutorial();
 s=tutorialEvent(s,{type:'start'},v);s=tutorialEvent(s,{type:'inspect'},v);
 s=tutorialEvent(s,{type:'guide',page:'produce'},v);
 assert.match(tutorialView(s,v).formula,/17\.5%/);
 s=tutorialEvent(s,{type:'calculate'},v);
 assert.equal(tutorialView(s,v).formula,'2.40 × 1.175 = ?');
 assert.equal(tutorialEvent(s,{type:'equals',display:'2.82'},v).step,'till');
});

test('successive tutorials teach ordered multipliers, fade and never supply final price before attempt',()=>{
 for(const id of ['5','6','7']){
  const [first,second,third]=getShift(id).visits;
  const event=(s,type,v=first,extra={})=>tutorialEvent(s,{type,...extra},v);
  let s=event(createTutorial(),'start');
  s=event(s,'inspect');s=event(s,'guide',first,{page:'produce'});
  assert.equal(s.step,'multiplier');
  const view=tutorialView(s,first);
  assert.match(view.line,/Never add/);
  assert.equal(view.formula.split('→').length,3);
  s=event(s,'calculate');
  const calc=tutorialView(s,first);
  assert.match(calc.formula,/×.*×.*= \?/);
  assert.match(calc.line,/new price/);
  assert.equal(event(s,'equals',first,{display:'0'}).step,'calculator');
  assert.equal(event(s,'equals',first,{display:formatMoney(expected[Number(id)-1][0]).slice(1)}).step,'till');
  s=event(s,'visit',second,{index:1});s=event(s,'inspect',second);s=event(s,'guide',second,{page:'supplies'});
  assert.equal(tutorialView(s,second).formula,'');
  s=event(s,'calculate',second);assert.equal(tutorialView(s,second).formula,'');
  s=event(s,'visit',third,{index:2});assert.equal(tutorialView(s,third).target,null);
  s=event(s,'start',third);assert.equal(s.full,true);
 }
});
test('ordered condition display and shift rules cannot diverge',()=>{
 const v=getShift('7').visits[1];
 assert.deepEqual(problemForVisit(v).adjustments,[{direction:'decrease',percent:'20'},{direction:'increase',percent:'15'}]);
 assert.throws(()=>problemForVisit({...v,item:{...v.item,policies:[...v.item.policies].reverse()}}),/conditions/);
 assert.throws(()=>problemForVisit({...v,item:{...v.item,policies:['torn','torn']}}),/condition/);
 assert.throws(()=>problemForVisit({...v,item:{...v.item,policies:['torn','missing']}}),/unavailable/);
});
