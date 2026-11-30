import test from 'node:test';import assert from 'node:assert/strict';
import {PROGRESS_KEY,KEEPSAKES,SLOTS,SHIFT_IDS,emptyProgress,decodeProgress,encodeProgress,starsFor,awardShift,awardCampaign,equip,mergeProgress,localProgressStore,MAX_PROGRESS_LENGTH} from '../progress.js';
import {SAVE_KEY,localCampaignStore} from '../campaign-save.js';
import {createCampaign} from '../campaign.js';
import {createShift,submitPrice,advanceShift} from '../transactions.js';
import {solveProblem,formatMoney} from '../percentage-engine.js';
import {readFileSync} from 'node:fs';
import {problemForVisit} from '../visit-pricing.js';
import {economySummary} from '../economy.js';
import {getShift} from '../training-shifts.js';
const memoryStorage=(init={})=>{const m=new Map(Object.entries(init));return {m,storage:()=>({getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)})};};
const rng=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
const withStars=(n)=>{let r=emptyProgress();SHIFT_IDS.forEach((id,i)=>{r=awardShift(r,{shiftId:id,phase:'complete',completed:6,visits:6,firstAttemptCorrect:typeof n==='function'?n(i):n}).record;});return r;};

test('star thresholds: complete, at least 4/6 and 6/6 first attempt; failure and incomplete earn none',()=>{
  const at=(f,extra={})=>starsFor({phase:'complete',completed:6,visits:6,firstAttemptCorrect:f,...extra});
  assert.deepEqual([0,1,2,3,4,5,6].map(f=>at(f)),[1,1,1,1,2,2,3]);
  assert.equal(at(6,{phase:'failed'}),0);assert.equal(at(6,{phase:'trading'}),0);assert.equal(at(5,{completed:5}),0);assert.equal(at(0,{visits:0,completed:0}),0);
});

test('replay only raises best stars and reports new keepsakes once',()=>{
  let r=emptyProgress();
  const run=f=>awardShift(r,{shiftId:3,phase:'complete',completed:6,visits:6,firstAttemptCorrect:f});
  let x=run(4);assert.equal(x.record.stars['3'],2);r=x.record;
  x=run(6);assert.equal(x.record.stars['3'],3);r=x.record;
  x=run(0);assert.equal(x.record,r);assert.equal(x.record.stars['3'],3);
  x=awardShift(r,{shiftId:3,phase:'failed',completed:2,visits:6,firstAttemptCorrect:2});assert.equal(x.record,r);
  assert.equal(awardShift(r,{shiftId:'practice',phase:'complete',completed:4,visits:4,firstAttemptCorrect:4}).record,r,'practice earns nothing');
  assert.equal(awardShift(r,{shiftId:13,phase:'complete',completed:6,visits:6,firstAttemptCorrect:6}).record,r);
});

test('star keepsake rules are deterministic at exact boundaries',()=>{
  const has=(r,id)=>r.unlocks.includes(id);
  let r=emptyProgress();
  for(const id of ['1','2','3','4','5']){r=awardShift(r,{shiftId:id,phase:'complete',completed:6,visits:6,firstAttemptCorrect:0}).record;}
  assert.equal(has(r,'sage-enamel'),false);assert.equal(has(r,'moss-shell'),false);
  const six=awardShift(r,{shiftId:'6',phase:'complete',completed:6,visits:6,firstAttemptCorrect:0});
  assert.deepEqual(six.newUnlocks,['sage-enamel','moss-shell']);
  r=withStars(0);assert.ok(has(r,'brass-shell'));assert.equal(has(r,'reclaimed-timber'),false);
  r=withStars(4);assert.ok(has(r,'reclaimed-timber'));assert.equal(has(r,'solar-cream'),false);
  r=withStars(i=>i===11?5:6);assert.equal(has(r,'solar-cream'),false);
  r=withStars(6);assert.deepEqual(r.unlocks,['sage-enamel','moss-shell','brass-shell','reclaimed-timber','solar-cream']);
});

test('campaign milestones require a paid close with an ok save',()=>{
  const r=emptyProgress();
  assert.equal(awardCampaign(r,{phase:'failed',saved:'ok',daysSurvived:12,trust:95}).record,r);
  assert.equal(awardCampaign(r,{phase:'complete',saved:'unsaved',daysSurvived:12,trust:95}).record,r);
  assert.deepEqual(awardCampaign(r,{phase:'complete',saved:'ok',daysSurvived:2,trust:89}).newUnlocks,[]);
  assert.deepEqual(awardCampaign(r,{phase:'complete',saved:'ok',daysSurvived:3,trust:90}).newUnlocks,['terracotta','sunflowers']);
  const ten=awardCampaign(r,{phase:'complete',saved:'ok',daysSurvived:10,trust:50}).record;
  assert.deepEqual(ten.unlocks,['terracotta','heritage-tomatoes']);
  assert.deepEqual(awardCampaign(ten,{phase:'complete',saved:'ok',daysSurvived:11,trust:50}).newUnlocks,[]);
});

test('strict decode rejects malformed, unknown, duplicate, inconsistent and oversized records',()=>{
  const good=JSON.parse(encodeProgress(equip(withStars(4),'shell','moss-shell')));
  assert.deepEqual(decodeProgress(JSON.stringify(good)).equipped.shell,'moss-shell');
  const bad=[
    'not json',JSON.stringify(null),JSON.stringify([]),
    {...good,schema:2},{...good,extra:1},(({equipped,...x})=>x)(good),
    {...good,stars:{...good.stars,'1':4}},{...good,stars:{...good.stars,'1':1.5}},{...good,stars:{...good.stars,'1':'3'}},{...good,stars:{...good.stars,'13':0}},
    {...good,unlocks:[...good.unlocks,'gold-crown']},{...good,unlocks:[...good.unlocks,'moss-shell']},
    {...good,unlocks:[...good.unlocks].reverse()},{...good,unlocks:good.unlocks.filter(id=>id!=='moss-shell')},
    {...emptyProgress(),unlocks:['solar-cream']},
    {...good,equipped:{...good.equipped,window:'sunflowers'}},{...good,equipped:{...good.equipped,shell:'sage-enamel'}},{...good,equipped:{...good.equipped,crown:'default'}},
    {...good,unlocks:[...good.unlocks,'<img src=x>']}
  ];
  for(const b of bad)assert.throws(()=>decodeProgress(typeof b==='string'?b:JSON.stringify(b)),undefined,JSON.stringify(b).slice(0,80));
  assert.throws(()=>decodeProgress(' '.repeat(MAX_PROGRESS_LENGTH+1)));
  assert.throws(()=>decodeProgress(42));
  assert.ok(encodeProgress(withStars(6)).length<MAX_PROGRESS_LENGTH/4);
});

test('equip only unlocked keepsakes in their own slot; default always available',()=>{
  const r=withStars(4);
  assert.equal(equip(r,'calculator','reclaimed-timber').equipped.calculator,'reclaimed-timber');
  assert.equal(equip(equip(r,'calculator','reclaimed-timber'),'calculator','default').equipped.calculator,'default');
  assert.throws(()=>equip(r,'calculator','solar-cream'));assert.throws(()=>equip(r,'sign','moss-shell'));assert.throws(()=>equip(r,'hat','default'));
});

test('catalogue: unique ids, four slots, two keepsakes per slot',()=>{
  assert.equal(new Set(KEEPSAKES.map(k=>k.id)).size,8);
  for(const s of SLOTS)assert.equal(KEEPSAKES.filter(k=>k.slot===s).length,2);
  for(const k of KEEPSAKES){assert.equal(Boolean(k.rule)!==Boolean(k.campaign),true,k.id);assert.ok(k.name&&k.earn);}
});

test('property: merge is commutative on progress, idempotent and never decreases',()=>{
  const next=rng(1607);
  const randomRecord=()=>{let r=emptyProgress();for(const id of SHIFT_IDS)if(next()<.6)r=awardShift(r,{shiftId:id,phase:'complete',completed:6,visits:6,firstAttemptCorrect:Math.floor(next()*7)}).record;
    r=awardCampaign(r,{phase:'complete',saved:'ok',daysSurvived:Math.floor(next()*12),trust:Math.floor(next()*101)}).record;
    for(const s of SLOTS){const options=['default',...r.unlocks.filter(id=>KEEPSAKES.find(k=>k.id===id).slot===s)];r=equip(r,s,options[Math.floor(next()*options.length)]);}return r;};
  for(let i=0;i<300;i++){
    const a=randomRecord(),b=randomRecord(),ab=mergeProgress(a,b),ba=mergeProgress(b,a);
    assert.deepEqual(ab.stars,ba.stars);assert.deepEqual(ab.unlocks,ba.unlocks);
    assert.deepEqual(mergeProgress(ab,ab),ab);assert.deepEqual(mergeProgress(a,a),a);
    for(const id of SHIFT_IDS)assert.ok(ab.stars[id]>=a.stars[id]&&ab.stars[id]>=b.stars[id]);
    for(const id of [...a.unlocks,...b.unlocks])assert.ok(ab.unlocks.includes(id));
    assert.deepEqual(decodeProgress(encodeProgress(ab)),ab);
  }
});

test('property: random award sequences round-trip and never lose stars or keepsakes',()=>{
  const next=rng(42);let r=emptyProgress();
  for(let i=0;i<2000;i++){
    const before=r;
    if(next()<.8)r=awardShift(r,{shiftId:SHIFT_IDS[Math.floor(next()*12)],phase:next()<.9?'complete':'failed',completed:6,visits:6,firstAttemptCorrect:Math.floor(next()*7)}).record;
    else r=awardCampaign(r,{phase:'complete',saved:next()<.8?'ok':'unsaved',daysSurvived:Math.floor(next()*12),trust:Math.floor(next()*101)}).record;
    for(const id of SHIFT_IDS)assert.ok(r.stars[id]>=before.stars[id]);
    for(const id of before.unlocks)assert.ok(r.unlocks.includes(id));
    assert.deepEqual(decodeProgress(encodeProgress(r)),r);
  }
});

test('store: compare-and-swap, monotonic merge with another tab, and fail-closed states',()=>{
  const {m,storage}=memoryStorage();const a=localProgressStore(storage),b=localProgressStore(storage);
  assert.equal(a.read().status,'empty');
  const award=(store,id,f)=>store.update(r=>awardShift(r,{shiftId:id,phase:'complete',completed:6,visits:6,firstAttemptCorrect:f}).record);
  let x=award(a,1,6);assert.equal(x.status,'ok');assert.equal(x.record.stars['1'],3);
  x=award(b,2,4);assert.equal(x.record.stars['1'],3,'second tab merges, never loses');assert.equal(x.record.stars['2'],2);
  x=award(a,1,0);assert.equal(x.changed,false);assert.equal(decodeProgress(m.get(PROGRESS_KEY)).stars['1'],3);
  // Another tab writes between read and write: retry against a fresh read.
  let interfere=true;const racing=localProgressStore(()=>{const s=storage();return {...s,getItem:k=>{const v=s.getItem(k);if(interfere){interfere=false;m.set(PROGRESS_KEY,encodeProgress(awardShift(decodeProgress(v),{shiftId:5,phase:'complete',completed:6,visits:6,firstAttemptCorrect:6}).record));}return v;}};});
  x=award(racing,4,6);assert.equal(x.status,'ok');assert.equal(x.record.stars['5'],3);assert.equal(x.record.stars['4'],3);
  // Invalid record: nothing awarded, nothing overwritten; explicit clear needs the exact value seen.
  m.set(PROGRESS_KEY,'{"broken":true}');
  x=award(a,6,6);assert.equal(x.status,'invalid');assert.equal(m.get(PROGRESS_KEY),'{"broken":true}');
  assert.equal(a.clear({token:'other'}).status,'conflict');assert.equal(m.get(PROGRESS_KEY),'{"broken":true}');
  assert.equal(a.clear(a.read()).status,'empty');assert.equal(m.has(PROGRESS_KEY),false);
  // Unavailable storage keeps progress for this visit only.
  const off=localProgressStore(()=>{throw new DOMException('blocked','SecurityError');});
  x=award(off,1,6);assert.equal(x.status,'unavailable');assert.equal(off.read().record.stars['1'],3);
  // Quota: report unsaved, keep the stored value.
  const quota=memoryStorage();const q=localProgressStore(()=>({...quota.storage(),setItem(){throw new DOMException('quota','QuotaExceededError');}}));
  x=award(q,1,6);assert.equal(x.status,'unsaved');assert.equal(quota.m.has(PROGRESS_KEY),false);
});

test('progress and campaign storage are byte-independent',()=>{
  const {m,storage}=memoryStorage();const campaigns=localCampaignStore(storage),progress=localProgressStore(storage);
  const made=createCampaign({seed:41,maths:'mixed',cashLevel:'standard'});assert.equal(made.status,'ok');const c=made.campaign;
  const saved=campaigns.write(c,campaigns.read(),{reset:true});assert.equal(saved.status,'ok');
  const campaignBytes=m.get(SAVE_KEY);
  progress.update(r=>awardShift(r,{shiftId:1,phase:'complete',completed:6,visits:6,firstAttemptCorrect:6}).record);
  progress.update(r=>equip(r,'sign','default'));progress.clear(progress.read());
  assert.equal(m.get(SAVE_KEY),campaignBytes);
  progress.update(r=>awardShift(r,{shiftId:2,phase:'complete',completed:6,visits:6,firstAttemptCorrect:6}).record);
  const progressBytes=m.get(PROGRESS_KEY);
  campaigns.write(c,campaigns.read());assert.equal(m.get(PROGRESS_KEY),progressBytes);
});

test('real training shift: two corrected mistakes earn two stars; rewards never alter settlement',()=>{
  const play=mistakes=>{const shift=getShift('3');let s=createShift('3');shift.visits.forEach((v,j)=>{const answer=formatMoney(solveProblem(problemForVisit(v)).answerCents).slice(1);
    if(j<mistakes)s=submitPrice(s,v.id,'0').state;s=submitPrice(s,v.id,answer).state;s=advanceShift(s,v.id);});
    return s;};
  const clean=play(0),two=play(2),three=play(3);
  const result=s=>({shiftId:'3',phase:s.phase,completed:s.completedVisits,firstAttemptCorrect:s.firstAttemptCorrect,visits:getShift('3').visits.length});
  assert.equal(starsFor(result(clean)),3);assert.equal(starsFor(result(two)),2);assert.equal(starsFor(result(three)),1);
  // Equipping every keepsake is presentation only: the engine never reads progress.
  const before={e:economySummary(clean),records:clean.records,lots:clean.lots};
  const r=equip(equip(equip(equip(withStars(6),'calculator','solar-cream'),'shell','brass-shell'),'sign','sage-enamel'),'window','default');assert.ok(r);
  const again=play(0);assert.deepEqual({e:economySummary(again),records:again.records,lots:again.lots},before);
  for(const f of ['transactions.js','economy.js','campaign.js','campaign-save.js','community.js','percentage-engine.js','inventory.js','customer-generator.js'])
    assert.equal(readFileSync(new URL('../'+f,import.meta.url),'utf8').includes('progress'),false,f+' must not depend on rewards');
});
