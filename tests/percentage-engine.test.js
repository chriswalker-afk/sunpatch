import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_CENTS,ProblemError,solveProblem,publicProblem,parseMoneyInput,validateAnswer,formatMoney} from '../percentage-engine.js';
import {POLICIES,getPolicy,policyAdjustment,guideRules} from '../pricing-policies.js';
import {VISITS,dollars} from '../visits.js';
import {problemForVisit} from '../visit-pricing.js';
const up=percent=>({direction:'increase',percent:String(percent)});
const down=percent=>({direction:'decrease',percent:String(percent)});
const f=(skill,baseCents,adjustments,extra={})=>({skill,baseCents,adjustments,...extra});
const fixtures=[
  [f(1,2000,[up(10)]),2200],[f(2,4000,[down(25)]),3000],
  [f(3,2400,[up('17.5')]),2820],[f(4,3600,[down(12)]),3168],
  [f(5,5000,[up(10),up(20)]),6600],[f(6,5000,[down(10),down(20)]),3600],
  [f(7,5000,[up(20),down(10)]),5400],
  [{skill:8,changeCents:600,percent:'20'},3600],
  [{skill:9,changeCents:800,percent:'20'},3200],
  [{skill:10,finalCents:3600,percent:'20'},3000],
  [{skill:11,finalCents:3200,percent:'20'},4000],
  [{skill:12,problem:{skill:11,finalCents:3200,percent:'20'}},4000],
];
for(const [problem,answer] of fixtures) test('curriculum shift '+problem.skill+' fixture',()=>{
  const result=solveProblem(problem);
  assert.equal(result.skill,problem.skill);
  assert.equal(result.answerCents,answer);
  assert.equal(result.steps.at(-1).kind,'answer');
  assert.deepEqual(result.steps.at(-1).result,{numerator:String(answer),denominator:'1',unit:'cents'});
  assert.equal(result.steps.at(-1).equation,formatMoney(answer));
  assert.equal(validateAnswer(problem,formatMoney(answer).slice(1)).status,'correct');
  assert.doesNotThrow(()=>JSON.stringify(result));
});
test('successive changes compound, never add; no intermediate rounding',()=>{
  assert.equal(solveProblem(f(7,10000,[up(20),down(20)])).answerCents,9600);
  assert.equal(solveProblem(f(5,5000,[up(10),up(20)])).answerCents,6600);
  assert.equal(solveProblem(f(6,5000,[down(10),down(20)])).answerCents,3600);
  const s=solveProblem(f(5,5,[up(10),up(10)]));
  assert.equal(s.answerCents,6); // 5.5c -> 6.05c, not 6c -> 6.6c -> 7c
  assert.deepEqual(s.steps.filter(s=>s.kind==='apply').map(s=>s.result),[
    {numerator:'11',denominator:'2',unit:'cents'},{numerator:'121',denominator:'20',unit:'cents'}
  ]);
  assert.equal(s.steps.filter(s=>s.kind==='round').length,1);
});
test('decimal percent, half-up boundaries, zero and complete reduction',()=>{
  for(const [p,n] of [
    [f(3,10000,[up('0.0001')]),10000],
    [f(3,10000,[up('0.005')]),10001],
    [f(3,10000,[up('0.0049')]),10000],
    [f(2,1,[down(50)]),1],
    [f(4,1,[down('50.0001')]),0],
    [f(1,0,[up(10)]),0],
    [f(2,12345,[down(100)]),0],
    [{skill:9,changeCents:12345,percent:'100'},0],
    [{skill:10,finalCents:0,percent:'20'},0],
  ]) assert.equal(solveProblem(p).answerCents,n);
});
test('quantity before adjustment and separately rounded tax',()=>{
  const r=solveProblem(f(1,5,[up(10)],{quantity:1,taxPercent:'10'}));
  assert.equal(r.subtotalCents,6);assert.equal(r.taxCents,1);assert.equal(r.answerCents,7);
  assert.deepEqual(r.steps.map(x=>x.kind),['multiplier','apply','round','tax','round-tax','total','answer']);
  const bulk=solveProblem(f(2,5,[down(10)],{quantity:3,taxPercent:'10'}));
  assert.equal(bulk.subtotalCents,14);assert.equal(bulk.taxCents,1);assert.equal(bulk.answerCents,15);
  assert.equal(bulk.steps[0].kind,'quantity');
  assert.equal(solveProblem(f(2,100,[down(10)],{taxPercent:'0'})).taxCents,0);
  assert.equal(solveProblem(f(1,100,[up(10)])).taxCents,0);
});
test('difference and reverse problems use different divisors and targets',()=>{
  const a=solveProblem({skill:8,changeCents:600,percent:'20'});
  const b=solveProblem({skill:10,finalCents:3600,percent:'20'});
  assert.equal(a.target,'final');assert.equal(b.target,'base');
  assert.equal(a.steps[0].equation,'$6.00 ÷ 0.20 = $30.00');
  assert.equal(a.steps[1].equation,'$30.00 + $6.00 = $36.00');
  assert.equal(b.steps[1].equation,'$36.00 ÷ 1.20 = $30.00');
  assert.equal(solveProblem({skill:9,changeCents:800,percent:'20'}).steps[1].equation,'$40.00 − $8.00 = $32.00');
  assert.equal(solveProblem({skill:11,finalCents:3200,percent:'20'}).steps[1].equation,'$32.00 ÷ 0.80 = $40.00');
  assert.equal(solveProblem({skill:8,changeCents:525,percent:'17.5'}).answerCents,3525);
  assert.equal(solveProblem({skill:11,finalCents:2835,percent:'12.5'}).answerCents,3240);
});
test('explanations preserve exact intermediate money, factors and signed operations',()=>{
  const r=solveProblem(f(7,5000,[up(20),down(10)]));
  assert.deepEqual(r.steps.map(x=>x.equation),[
    '100% + 20% = 120%; multiplier = 1.20','$50.00 × 1.20 = $60.00',
    '100% − 10% = 90%; multiplier = 0.90','$60.00 × 0.90 = $54.00','$54.00'
  ]);
  assert.equal(solveProblem(f(1,5,[up(10)])).steps[1].equation,'$0.05 × 1.10 = $0.055');
  assert.equal(solveProblem(f(1,5,[up(10)])).steps[2].equation,'$0.055 → $0.06');
  for(const s of r.steps) assert.ok(s.explanation.length>0);
});
test('all eleven underlying skills available in mixed mode; public givens contain no hidden result',()=>{
  for(const [p,n] of fixtures.slice(0,11)){
    const mixed={skill:12,problem:p};
    const result=solveProblem(mixed);
    assert.equal(result.underlyingSkill,p.skill);assert.equal(result.answerCents,n);
    assert.deepEqual(publicProblem(mixed),publicProblem(p));
    const view=publicProblem(mixed);
    assert.deepEqual(Object.keys(view).sort(),['given','target']);
    for(const key of ['skill','answerCents','steps','underlyingSkill']) assert.ok(!Object.hasOwn(view.given,key));
    if(p.skill>=8) assert.ok(!Object.hasOwn(view.given,'baseCents'));
    if(p.skill===8||p.skill===9) assert.ok(!Object.hasOwn(view.given,'finalCents'));
  }
  const p=f(1,2000,[up(10)]),v=publicProblem(p);
  v.given.adjustments[0].percent='99';
  assert.equal(solveProblem(p).answerCents,2200);
});
test('invalid problem schemas and domains are rejected',()=>{
  const invalid=[
    null,{},[],{skill:0},{skill:13},{skill:'1'},
    f(1,-1,[up(10)]),f(1,1.2,[up(10)]),f(1,NaN,[up(10)]),f(1,Infinity,[up(10)]),f(1,MAX_CENTS+1,[up(10)]),
    f(1,100,[]),f(1,100,Array(13).fill(up(10))),f(1,100,[down(10)]),f(2,100,[up(10)]),
    f(3,100,[up(10),up(20)]),f(4,100,[up(10)]),f(5,100,[up(10)]),f(5,100,[up(10),down(10)]),f(6,100,[up(10),down(10)]),f(7,100,[up(10),up(20)]),
    f(1,100,[{direction:'increase',percent:10}]),f(1,100,[up('0')]),f(1,100,[up('-10')]),f(1,100,[up('1e2')]),f(1,100,[up('10.00001')]),f(1,100,[up('10001')]),
    f(2,100,[down('100.0001')]),f(1,100,[{direction:'multiply',percent:'10'}]),f(1,100,[{direction:'increase',percent:'10',hidden:true}]),f(1,100,new Array(1)),
    f(1,100,[up(10)],{quantity:0}),f(1,100,[up(10)],{quantity:1.1}),f(1,100,[up(10)],{quantity:100001}),
    f(1,100,[up(10)],{taxPercent:'101'}),f(1,100,[up(10)],{taxPercent:'-1'}),f(1,MAX_CENTS,[up(10)]),
    {skill:8,changeCents:1,percent:'30'}, {skill:9,changeCents:100,percent:'0'}, {skill:9,changeCents:100,percent:'101'},
    {skill:10,finalCents:100,percent:'20'}, {skill:11,finalCents:100,percent:'100'}, {skill:11,finalCents:1,percent:'30'},
    {skill:10,finalCents:120,percent:'20',baseCents:100}, {skill:8,changeCents:20,percent:'20',finalCents:120},
    {skill:11,finalCents:3200,percent:'20',taxPercent:'10'}, {skill:12,problem:{skill:12,problem:fixtures[0][0]}},
    {skill:12,problem:fixtures[0][0],answerCents:2200}, {skill:12},
  ];
  for(const p of invalid) assert.throws(()=>solveProblem(p),ProblemError,JSON.stringify(p));
});
test('strict till parsing and correct/incorrect/invalid classification',()=>{
  for(const [raw,n] of [['2.5',250],['2.50',250],[' 2.50 ',250],['.5',50],['0002.50',250],['0',0],['0.00',0],['10000000000.00',MAX_CENTS]]) assert.deepEqual(parseMoneyInput(raw),{ok:true,cents:n});
  for(const raw of ['', '   ', 'NaN', 'Infinity', '-2.50','+2.50','2.','2..5','2.500','.001','1e2','$2.50','1,000','2 50','10000000000.01',null,undefined,250,[],{}]) assert.equal(parseMoneyInput(raw).ok,false,String(raw));
  const p=f(2,500,[down(50)]);
  assert.deepEqual(validateAnswer(p,'2.5'),{status:'correct',submittedCents:250});
  assert.deepEqual(validateAnswer(p,'2.00'),{status:'incorrect',submittedCents:200,direction:'too-low',differenceCents:-50});
  assert.deepEqual(validateAnswer(p,'3.00'),{status:'incorrect',submittedCents:300,direction:'too-high',differenceCents:50});
  assert.deepEqual(validateAnswer(p,'2.500'),{status:'invalid',reason:'precision'});
  assert.deepEqual(validateAnswer(p,''),{status:'invalid',reason:'blank'});
  assert.equal(validateAnswer(p,'0').status,'incorrect');
});
test('formatMoney rejects bad amounts and never uses floating formatting',()=>{
  assert.equal(formatMoney(0),'$0.00');assert.equal(formatMoney(1),'$0.01');assert.equal(formatMoney(123456),'$1234.56');
  assert.equal(formatMoney(MAX_CENTS),'$10000000000.00');assert.equal(dollars(250),'$2.50');
  for(const bad of [-1,1.5,NaN,Infinity,'500',MAX_CENTS+1]) assert.throws(()=>formatMoney(bad),ProblemError);
});
test('inputs are not mutated; repeated solutions and validation are deterministic',()=>{
  const problem=Object.freeze(f(7,5000,Object.freeze([Object.freeze(up(20)),Object.freeze(down(10))])));
  const before=JSON.stringify(problem);
  const first=solveProblem(problem);first.steps[0].equation='changed';
  assert.notEqual(solveProblem(problem).steps[0].equation,'changed');
  validateAnswer(problem,'wrong');publicProblem(problem);
  assert.equal(JSON.stringify(problem),before);
});
test('all four existing customer visits match the single authoritative guide',()=>{
  const expected=[250,750,1800,240];
  const before=JSON.stringify(VISITS);
  const ids=new Set();
  for(let i=0;i<VISITS.length;i++){
    const v=VISITS[i];assert.ok(!ids.has(v.id));ids.add(v.id);
    const p=problemForVisit(v),policy=getPolicy(v.item.policy);
    assert.deepEqual(p.adjustments,[policyAdjustment(policy.id)]);
    assert.equal(solveProblem(p).answerCents,expected[i]);
    assert.equal(v.item.condition,policy.label);
    const rule=guideRules()[policy.page].find(r=>r[0]===policy.label);
    assert.equal(rule[1],(policy.direction==='increase'?'+':'−')+policy.percent+'%');
    assert.ok(!Object.hasOwn(v.item,'answerCents'));
  }
  assert.equal(POLICIES.length,6);
  assert.throws(()=>getPolicy('unknown'),RangeError);
  assert.throws(()=>problemForVisit({...VISITS[0],item:{...VISITS[0].item,condition:'wrong'}}),ProblemError);
  assert.equal(JSON.stringify(VISITS),before);
});
test('independent seeded integer oracle: 600 varied compound/quantity/tax calculations',()=>{
  let state=0x51a7;
  const rand=max=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%max;};
  // Independent integer numerator/denominator in thousandths of one percent:
  // multiplier for 12.3% = 1123 / 1000. No engine helpers used.
  const halfUp=(n,d)=>(n/d)+((n%d)*2n>=d?1n:0n);
  for(let k=0;k<600;k++){
    const base=1+rand(30000),qty=1+rand(8),count=2+rand(5);
    let num=BigInt(base*qty),den=1n;
    const adjustments=[];
    for(let i=0;i<count;i++){
      const rate=1+rand(650),increase=i===0?true:i===1?false:rand(2)===1;
      adjustments.push(increase?up((rate/10).toFixed(1)):down((rate/10).toFixed(1)));
      num*=BigInt(increase?1000+rate:1000-rate);den*=1000n;
    }
    const subtotal=halfUp(num,den),taxRate=rand(251);
    const tax=halfUp(subtotal*BigInt(taxRate),1000n);
    const result=solveProblem(f(7,base,adjustments,{quantity:qty,taxPercent:(taxRate/10).toFixed(1)}));
    assert.equal(result.subtotalCents,Number(subtotal),'case '+k);
    assert.equal(result.taxCents,Number(tax),'case '+k);
    assert.equal(result.answerCents,Number(subtotal+tax),'case '+k);
  }
});
test('independent exact inverse oracle: 400 generated exact-cent cases per inverse type',()=>{
  let state=0x5eed;
  const rand=max=>{state=(Math.imul(state,1103515245)+12345)>>>0;return state%max;};
  for(let k=0;k<400;k++){
    const base=1000*(1+rand(150)),tenths=1+rand(999);
    const change=base/1000*tenths,rate=(tenths/10).toFixed(1);
    assert.equal(solveProblem({skill:8,changeCents:change,percent:rate}).answerCents,base+change);
    assert.equal(solveProblem({skill:9,changeCents:change,percent:rate}).answerCents,base-change);
    assert.equal(solveProblem({skill:10,finalCents:base+change,percent:rate}).answerCents,base);
    assert.equal(solveProblem({skill:11,finalCents:base-change,percent:rate}).answerCents,base);
  }
});
