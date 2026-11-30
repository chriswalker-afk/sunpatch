import test from 'node:test';
import assert from 'node:assert/strict';
import {createCampaign,campaignSubmit,campaignAdvance,campaignRollover,campaignSummary,daySeed} from '../campaign.js';
import {generateCampaignDay} from '../customer-generator.js';
import {encodeSave,decodeSave,localCampaignStore,SAVE_KEY} from '../campaign-save.js';
import {solveProblem} from '../percentage-engine.js';
import {problemForVisit} from '../visit-pricing.js';
import {assertEconomy,economySummary} from '../economy.js';
const raw=n=>(n/100).toFixed(2);
const settings={seed:42,maths:'mixed',cashLevel:'lean'};
const newCampaign=s=>{const r=createCampaign(s||settings);assert.equal(r.status,'ok');return r.campaign;};
const visit=c=>c.shift.generatedDay.visits[c.shift.index];
const answer=c=>solveProblem(problemForVisit(visit(c))).answerCents;
const settle=c=>{const r=campaignSubmit(c,visit(c).id,raw(answer(c)));assert.equal(r.status,'correct');return r.campaign;};
const next=c=>campaignAdvance(c,visit(c).id);
function close(c){
  while(c.shift.phase==='trading'||c.shift.phase==='settled'){
    if(c.shift.phase==='trading')c=settle(c);
    c=next(c);assertEconomy(c.shift);
  }
  assert.equal(c.shift.phase,'complete');return c;
}
test('campaign seeds and all five-day carryovers: 64 seeds x four independent settings',()=>{
  for(let seed=0;seed<64;seed++)for(const maths of ['simple','mixed'])for(const cashLevel of ['standard','lean']){
    let c=newCampaign({seed,maths,cashLevel});const ids=new Set();
    for(let day=1;day<=5;day++){
      const opening=c.shift.generatedDay.opening;
      assert.equal(c.shift.generatedDay.seed,daySeed(seed,day));
      assert.equal(c.day,day);
      for(const v of c.shift.generatedDay.visits){assert(!ids.has(v.id));ids.add(v.id);}
      c=close(c);const e=economySummary(c.shift);
      assert.equal(e.rentPaidCents,e.rentCents);assert(e.profitCents>0);
      assert(e.availableCents>=opening.cashCents);
      assert.equal(campaignSummary(c).daysSurvived,day);
      if(day<5){
        const r=campaignRollover(c);assert.equal(r.status,'ok',JSON.stringify({seed,maths,cashLevel,day,reason:r.reason}));
        const n=r.campaign,arch=n.history.at(-1);
        assert.equal(arch.taxRemittedCents,e.taxCents);
        assert.equal(n.shift.cashCents,e.availableCents);
        assert.deepEqual(n.shift.lots,c.shift.lots);
        assert.equal(n.shift.trust,c.shift.trust);
        assert.equal(n.shift.taxCents,0);assert.equal(n.shift.rentPaidCents,0);
        assert.deepEqual(n.shift.sales,[]);assert.deepEqual(n.shift.records,[]);
        assert.equal(campaignRollover(n).campaign,n);
        c=n;
      }
    }
  }
});
test('deterministic campaign replay and exact stable boundaries',()=>{
  let c=newCampaign();assert.deepEqual(c,newCampaign());
  const restored=()=>assert.deepEqual(decodeSave(encodeSave(c,1)).campaign,c);
  restored();
  const id=visit(c).id,wrong=answer(c)+1;
  c=campaignSubmit(c,id,raw(wrong)).campaign;restored();
  assert.equal(c.shift.trust,70);
  assert.equal(campaignSubmit(c,id,raw(wrong)).campaign,c);
  assert.equal(campaignSubmit(c,id,'bad').campaign,c);
  c=settle(c);restored();assert.equal(c.shift.trust,72);
  assert.equal(campaignSubmit(c,id,raw(answer(c))).campaign,c);
  c=next(c);restored();
  c=close(c);restored();
  assert.equal(next(c),c);
  c=campaignRollover(c).campaign;restored();
  assert.equal(c.day,2);
});
test('trust failure has no rent or rollover, survives reload',()=>{
  let c=newCampaign(),n=answer(c);
  for(let i=1;i<=8;i++)c=campaignSubmit(c,visit(c).id,raw(n+i)).campaign;
  assert.equal(c.shift.failureReason,'trust');assert.equal(c.shift.rentPaidCents,0);
  assert.equal(campaignRollover(c).campaign,c);
  assert.deepEqual(decodeSave(encodeSave(c,1)).campaign,c);
});
test('rent failure is terminal, and impossible opening safely refuses planning',()=>{
  let c=newCampaign();
  for(let i=0;i<7;i++)c=next(settle(c));
  c=settle(c);
  const altered={...c,shift:{...c.shift,cashCents:c.shift.taxCents}};
  const failed=next(altered);
  assert.equal(failed.shift.failureReason,'rent');assert.equal(failed.shift.rentPaidCents,0);
  assert.equal(campaignRollover(failed).campaign,failed);
  assert.equal(generateCampaignDay({...settings,day:2,opening:{cashCents:0,lots:[]}}).status,'unavailable');
});
test('versioned save rejects tampered snapshot, events, versions and oversized data',()=>{
  const c=newCampaign(),s=encodeSave(c,1),x=JSON.parse(s);
  for(const y of [{...x,schema:99},{...x,generator:99},{...x,snapshot:{...x.snapshot,day:9}},
    {...x,events:[{type:'rollover',day:1}]},{...x,settings:{...x.settings,extra:'html'}}]){
    assert.throws(()=>decodeSave(JSON.stringify(y)));
  }
  assert.throws(()=>decodeSave('{'));assert.throws(()=>decodeSave(' '.repeat(262145)));
});
test('save adapter protects corrupt values and stale tabs; reports storage failure',()=>{
  let data=null,fail=false;
  const storage=()=>({getItem:()=>data,setItem:(key,value)=>{assert.equal(key,SAVE_KEY);if(fail)throw Error('quota');data=value;}});
  const a=localCampaignStore(storage),b=localCampaignStore(storage),c=newCampaign();
  const empty=a.read(),stale=b.read(),saved=a.write(c,empty);
  assert.equal(saved.status,'ok');assert.equal(b.write(c,stale).status,'conflict');
  assert.deepEqual(a.read().campaign,c);
  fail=true;assert.equal(a.write(c,saved).status,'unsaved');assert.equal(data,saved.token);fail=false;
  data='corrupt';const invalid=a.read();assert.equal(invalid.status,'invalid');assert.equal(a.write(c,invalid).status,'invalid');assert.equal(data,'corrupt');
  assert.equal(a.write(c,invalid,{reset:true}).status,'ok');
  assert.equal(localCampaignStore(()=>{throw Error('denied');}).read().status,'unavailable');
});
