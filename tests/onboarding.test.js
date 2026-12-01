import test from 'node:test';import assert from 'node:assert/strict';
import {CLASS_KEY,TOUR_KEY,TOUR,parseClassCode,readClassCode,writeClassCode,clearClassCode,startSeed,dayNotOpened,createTour,tourEvent,tourView,readTourDone,writeTourDone,resetTour} from '../onboarding.js';
import {createCampaign,campaignSubmit,campaignAdvance,campaignRollover} from '../campaign.js';
import {problemForVisit} from '../visit-pricing.js';
import {solveProblem} from '../percentage-engine.js';
import {SAVE_KEY,localCampaignStore} from '../campaign-save.js';
const memory=(init={})=>{const m=new Map(Object.entries(init));return {m,storage:()=>({getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)})};};

test('class code: same validation as the old seed field, strict storage, fails safe',()=>{
  for(const ok of ['0','42','4294967295'])assert.equal(parseClassCode(ok),Number(ok));
  for(const bad of ['','4294967296',' 42','42 ','-1','4.2','1e3','０','abc','12345678901',null,42])assert.equal(parseClassCode(bad),null,String(bad));
  const {m,storage}=memory();assert.equal(readClassCode(storage),null);
  assert.equal(writeClassCode(storage,'4294967296'),false);assert.equal(m.has(CLASS_KEY),false);
  assert.equal(writeClassCode(storage,'007'),true);assert.equal(m.get(CLASS_KEY),'7');assert.equal(readClassCode(storage),7);
  m.set(CLASS_KEY,'broken');assert.equal(readClassCode(storage),null);
  assert.equal(clearClassCode(storage),true);assert.equal(m.has(CLASS_KEY),false);
  assert.equal(readClassCode(()=>{throw new Error('blocked');}),null);
});

test('start seed: random without a class code, the code itself with one',()=>{
  const {storage}=memory();let n=0;const random=()=>1000+n++;
  assert.equal(startSeed(storage,random),1000);assert.equal(startSeed(storage,random),1001);
  writeClassCode(storage,'42');assert.equal(startSeed(storage,random),42);assert.equal(startSeed(storage,random),42);
});

test('a campaign day is unopened until its first trade, for new days and after rollover; derived, not saved',()=>{
  let c=createCampaign({seed:41,maths:'mixed',cashLevel:'standard'}).campaign;
  assert.equal(dayNotOpened(c),true);
  const v=c.shift.generatedDay.visits[0],right=solveProblem(problemForVisit(v)).answerCents;
  const wrong=campaignSubmit(c,v.id,((right+101)/100).toFixed(2)).campaign;
  assert.equal(dayNotOpened(wrong),false,'a mistaken attempt opens the day');
  for(const visit of c.shift.generatedDay.visits){c=campaignSubmit(c,visit.id,(solveProblem(problemForVisit(visit)).answerCents/100).toFixed(2)).campaign;c=campaignAdvance(c,visit.id);}
  assert.equal(dayNotOpened(c),false,'a closed day is not unopened');
  const next=campaignRollover(c).campaign;assert.equal(next.day,2);assert.equal(dayNotOpened(next),true);
  // The save format is unchanged: the rule reads only the existing event list.
  const {m,storage}=memory();const store=localCampaignStore(storage);store.write(next,store.read(),{reset:true});
  assert.deepEqual(Object.keys(JSON.parse(m.get(SAVE_KEY))),['schema','generator','revision','settings','events','snapshot']);
  assert.equal(dayNotOpened(store.read().campaign),true,'reload before opening is closed again');
  assert.equal(dayNotOpened(null),false);
});

test('tour: twelve beats covering opening, money, stock and prices, trust and saving; waits for the sign',()=>{
  assert.equal(TOUR.length,12);
  for(const t of ['sprig','clock','shelves','policy','calculator','till','drawer','rent','trust','ledger','sign','window'])assert.ok(TOUR.some(b=>b.target===t),t);
  assert.ok(TOUR.every(b=>b.line.length<=90),'one short beat at a time');
  let t=createTour();assert.equal(tourView(t).step,1);assert.equal(tourView(t).canBack,false);
  t=tourEvent(t,{type:'back'});assert.equal(t.beat,0);
  for(let i=0;i<10;i++)t=tourEvent(t,{type:'next'});
  assert.equal(tourView(t).target,'sign');assert.equal(tourView(t).canNext,false);
  assert.equal(tourEvent(t,{type:'next'}),t,'the tour never opens the shop itself');
  t=tourEvent(t,{type:'back'});assert.equal(tourView(t).target,'ledger');t=tourEvent(t,{type:'next'});
  t=tourEvent(t,{type:'opened'});assert.equal(tourView(t).target,'window');assert.equal(tourView(t).canBack,false);assert.equal(tourView(t).last,true);
  t=tourEvent(t,{type:'next'});assert.equal(t.active,false);assert.equal(t.finished,'done');assert.equal(tourView(t),null);
  let s=tourEvent(createTour(),{type:'pause'});assert.equal(s.paused,true);s=tourEvent(s,{type:'resume'});assert.equal(s.paused,false);
  s=tourEvent(s,{type:'skip'});assert.equal(s.finished,'skipped');
  const early=tourEvent(tourEvent(createTour(),{type:'next'}),{type:'opened'});assert.equal(tourView(early).target,'window','flipping early jumps to the customer beat');
});

test('tour completion is remembered per device and can be replayed; blocked storage fails safe',()=>{
  const {m,storage}=memory();assert.equal(readTourDone(storage),false);
  writeTourDone(storage,'skipped');assert.equal(m.get(TOUR_KEY),'campaign-tour:skipped');assert.equal(readTourDone(storage),true);
  writeTourDone(storage);assert.equal(readTourDone(storage),true);
  m.set(TOUR_KEY,'yes');assert.equal(readTourDone(storage),false,'unknown values do not count');
  resetTour(storage);assert.equal(m.has(TOUR_KEY),false);
  assert.equal(readTourDone(()=>{throw new Error('blocked');}),false);assert.equal(writeTourDone(()=>{throw new Error('blocked');}),false);
});
