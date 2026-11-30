// PR18 QA export: plays every authored encounter, standalone generated day and
// campaign day with the game engine, checks economy/inventory invariants, and
// writes the problems (raw visit facts, engine givens, answers and worked steps)
// for the independent Python oracle. Answers here come from the engine; the
// oracle recomputes them from the raw facts.
// Usage: node scripts/qa_export.mjs --seeds 64 --campaign-seeds 16 --days 5 --out artifacts/qa
import {mkdirSync,writeFileSync} from 'node:fs';
import {SHIFTS,getVisitPolicies,effectiveSkill,rulesForShift} from '../training-shifts.js';
import {ECONOMY_SHIFTS} from '../economy-demo.js';
import {problemForVisit,documentView} from '../visit-pricing.js';
import {solveProblem,publicProblem,formatMoney} from '../percentage-engine.js';
import {createShift,submitPrice,advanceShift,activeShift} from '../transactions.js';
import {economySummary} from '../economy.js';
import {generateDay} from '../customer-generator.js';
import {createCampaign,campaignSubmit,campaignAdvance,campaignRollover,campaignSummary} from '../campaign.js';
import {quantityOf} from '../inventory.js';

const arg=(name,fallback)=>{const i=process.argv.indexOf('--'+name);return i>0?process.argv[i+1]:fallback;};
const SEEDS=Number(arg('seeds',64)),CAMPAIGN_SEEDS=Number(arg('campaign-seeds',16)),DAYS=Number(arg('days',5)),OUT=arg('out','artifacts/qa');
const SETTINGS=[];for(const maths of ['simple','mixed'])for(const cashLevel of ['standard','lean'])SETTINGS.push({maths,cashLevel});
const failures=[];const fail=(where,msg)=>{if(failures.length<200)failures.push(where+': '+msg);};
const problems=new Map();let visitsSeen=0;
const money=c=>formatMoney(c);

// Every player-visible string for a visit before confirmation (leakage audit).
function surfaces(visit,shiftId){
  const item=visit.item,doc=documentView(visit),texts=[item.name,item.condition,item.detail,...(visit.beats||[]).map(b=>b.line??b)];
  if(item.baseCents!==undefined&&!item.document)texts.push(money(item.baseCents));
  if(doc)texts.push(doc.heading,doc.givenLabel,doc.givenValue,doc.rate,doc.condition,doc.targetLabel,doc.action);
  try{const pages=rulesForShift(shiftId,visit);for(const rows of Object.values(pages))for(const r of rows)texts.push(...r);}catch{}
  return texts.filter(t=>typeof t==='string');
}
function record(visit,source,shiftId){
  visitsSeen++;
  const problem=problemForVisit(visit),solution=solveProblem(problem),pub=publicProblem(problem);
  const policies=getVisitPolicies(visit).map(p=>({label:p.label,direction:p.direction,percent:p.percent}));
  const item=visit.item;
  const raw={direction:item.direction,baseCents:item.baseCents??null,document:item.document??null,quantity:item.stock?.quantity??null,taxBps:item.taxBps??null,
    displayedSkill:visit.skill,underlyingSkill:effectiveSkill(visit),policies};
  const entry={raw,given:pub.given,target:pub.target,answerCents:solution.answerCents,
    steps:solution.steps.map(s=>({kind:s.kind,n:s.result.numerator,d:s.result.denominator}))};
  const key=JSON.stringify([raw,entry.given]);
  let e=problems.get(key);
  if(!e){e={...entry,count:0,sources:[],surfaces:new Set()};problems.set(key,e);}
  e.count++;if(e.sources.length<3)e.sources.push(source);
  for(const t of surfaces(visit,shiftId))e.surfaces.add(t);
  return solution.answerCents;
}
const amount=c=>(c/100).toFixed(2);
function checkEconomy(state,where){
  const e=economySummary(state);
  if(state.cashCents<0||e.availableCents<0)fail(where,'negative cash');
  if(state.lots.some(l=>l.quantity<0||l.costCents<0))fail(where,'negative stock or cost');
  if(e.profitCents!==e.revenueCents-e.cogsCents-e.rentPaidCents)fail(where,'profit identity');
  return e;
}
// Play one shift accurately; return the closed state.
function play(state,source,{record:rec=true}={}){
  const chosen=activeShift(state),shiftId=state.generatedDay?'generated':chosen.id;
  for(let i=0;i<chosen.visits.length;i++){
    const v=chosen.visits[i],where=source+'#'+v.id;
    const before=state;
    const cents=rec?record(v,where,shiftId):solveProblem(problemForVisit(v)).answerCents;
    const r=submitPrice(state,v.id,amount(cents));
    if(r.status!=='correct'){fail(where,'accurate answer not accepted: '+r.status+' '+(r.reason||''));return null;}
    state=r.state;
    if(chosen.economy){
      checkEconomy(state,where);
      const rec2=r.record,cash=state.cashCents-before.cashCents;
      if(v.item.direction==='record'&&(cash!==0||JSON.stringify(state.lots)!==JSON.stringify(before.lots)))fail(where,'record-only moved cash or stock');
      if(v.item.direction==='buy'&&cash!==-cents)fail(where,'buy cash delta');
      if(v.item.direction==='sell'&&cash!==cents)fail(where,'sell cash delta');
      if(v.item.direction==='return'&&cash!==-cents)fail(where,'refund cash delta');
      if(rec2&&rec2.amountCents!==cents)fail(where,'receipt amount');
    }
    state=advanceShift(state,v.id);
  }
  return state;
}
// 1. Authored content: practice, 12 training shifts and both economy demonstrations.
const authored=[];
for(const s of [...SHIFTS,...ECONOMY_SHIFTS]){
  let state=createShift(s.id);
  const closed=play(state,'authored:'+s.id);
  if(!closed)continue;
  const expectFail=s.id==='economy-tight';
  if(s.economy&&!expectFail&&(closed.phase!=='complete'||economySummary(closed).status!=='closed'))fail('authored:'+s.id,'economy day did not close with rent paid');
  if(expectFail&&!(closed.phase==='failed'&&closed.failureReason==='rent'))fail('authored:'+s.id,'cash-short day did not end rent-unpaid');
  for(const v of s.visits)authored.push({shift:s.id,training:!!s.training,title:s.title,visitId:v.id,customer:v.customer?.name,lines:(v.beats||[]).map(b=>b.line??b),item:v.item.name,condition:v.item.condition,direction:v.item.direction,
    doc:documentView(v),answerCents:solveProblem(problemForVisit(v)).answerCents,given:publicProblem(problemForVisit(v)).given,target:publicProblem(problemForVisit(v)).target});
}
// 2. Standalone generated days: seeds x 4 settings.
const stats={days:0,failedGeneration:0,profitable:0,closing:[],skills:{},directions:{},campaignDays:0,campaignRolloverFailures:0};
for(let seed=0;seed<SEEDS;seed++)for(const cfg of SETTINGS){
  const where=`day:${seed}:${cfg.maths}:${cfg.cashLevel}`;
  let g;
  try{g=generateDay({seed,...cfg});}catch(e){fail(where,'generator threw '+e.message);continue;}
  if(g.status!=='ok'){stats.failedGeneration++;continue;}
  const again=generateDay({seed,...cfg});
  if(JSON.stringify(again.shift)!==JSON.stringify(g.shift))fail(where,'non-deterministic generation');
  let state=createShift('generated',{definition:g.shift});
  for(const v of g.shift.visits){const k=effectiveSkill(v);stats.skills[k]=(stats.skills[k]||0)+1;stats.directions[v.item.direction]=(stats.directions[v.item.direction]||0)+1;}
  const closed=play(state,where);if(!closed)continue;
  const e=checkEconomy(closed,where);
  if(closed.phase!=='complete'||e.status!=='closed'||e.rentPaidCents!==e.rentCents)fail(where,'accurate play did not close with rent paid');
  stats.days++;stats.closing.push(e.availableCents);if(e.profitCents>0)stats.profitable++;
}
// Seeds vary: distinct seeds should give distinct days.
{const a=generateDay({seed:1,maths:'mixed',cashLevel:'standard'}),b=generateDay({seed:2,maths:'mixed',cashLevel:'standard'});if(JSON.stringify(a.shift.visits)===JSON.stringify(b.shift.visits))fail('seeds','distinct seeds produced identical days');}
// 3. Campaigns: seeds x 4 settings x DAYS with tax remittance and carry-over.
for(let seed=0;seed<CAMPAIGN_SEEDS;seed++)for(const cfg of SETTINGS){
  const where=`campaign:${seed}:${cfg.maths}:${cfg.cashLevel}`;
  const made=createCampaign({seed,...cfg});
  if(made.status!=='ok'){fail(where,'campaign could not start: '+made.reason);continue;}
  let c=made.campaign;
  for(let day=1;day<=DAYS;day++){
    const opening=c.shift.generatedDay.opening;
    for(const v of c.shift.generatedDay.visits){
      const cents=record(v,where+':d'+day+'#'+v.id,'generated');
      const r=campaignSubmit(c,v.id,amount(cents));
      if(r.status!=='correct'){fail(where+':d'+day,'accurate answer not accepted: '+r.status);c=null;break;}
      c=campaignAdvance(r.campaign,v.id);
    }
    if(!c)break;
    const e=checkEconomy(c.shift,where+':d'+day);stats.campaignDays++;
    if(c.shift.phase!=='complete'||e.rentPaidCents!==e.rentCents)fail(where+':d'+day,'campaign day did not close');
    if(e.availableCents<opening.cashCents)fail(where+':d'+day,'accurate day lost money');
    if(campaignSummary(c).daysSurvived!==day)fail(where+':d'+day,'days survived');
    if(day<DAYS){const r=campaignRollover(c);if(r.status!=='ok'){stats.campaignRolloverFailures++;fail(where+':d'+day,'rollover '+r.status+' '+(r.reason||''));break;}
      if(r.campaign.shift.cashCents!==e.availableCents)fail(where+':d'+day,'carry-over cash');c=r.campaign;}
  }
}
// Failure paths on sampled seeds: trust failure and lean rent failure fail closed.
for(let seed=0;seed<8;seed++){
  const g=generateDay({seed,maths:'mixed',cashLevel:'lean'});if(g.status!=='ok')continue;
  let state=createShift('generated',{definition:g.shift});const v=g.shift.visits[0];
  const right=solveProblem(problemForVisit(v)).answerCents;let n=0;
  while(state.phase==='trading'&&n<40){const wrong=right+101+n;const r=submitPrice(state,v.id,amount(wrong));state=r.state;n++;}
  if(!(state.phase==='failed'&&state.failureReason==='trust'))fail('trust-fail:'+seed,'trust failure did not end the day');
  const replay=createShift('generated',{definition:g.shift});if(replay.phase!=='trading'||replay.trust!==80)fail('trust-fail:'+seed,'replay not clean');
}
mkdirSync(OUT,{recursive:true});
const list=[...problems.values()].map(e=>({...e,surfaces:[...e.surfaces]}));
writeFileSync(OUT+'/problems.json',JSON.stringify({meta:{seeds:SEEDS,campaignSeeds:CAMPAIGN_SEEDS,days:DAYS,settings:SETTINGS,visitsSeen,unique:list.length},problems:list}));
writeFileSync(OUT+'/authored.json',JSON.stringify(authored));
const sorted=[...stats.closing].sort((a,b)=>a-b);
const summary={seeds:SEEDS,campaignSeeds:CAMPAIGN_SEEDS,days:DAYS,standaloneDays:stats.days,failedGeneration:stats.failedGeneration,profitableDays:stats.profitable,
  closingAvailable:sorted.length?{min:sorted[0],median:sorted[sorted.length>>1],max:sorted.at(-1)}:null,campaignDays:stats.campaignDays,campaignRolloverFailures:stats.campaignRolloverFailures,
  skills:stats.skills,directions:stats.directions,visitsSeen,uniqueProblems:list.length,authoredEncounters:authored.length,failures};
writeFileSync(OUT+'/sweep-summary.json',JSON.stringify(summary,null,1));
console.log(`QA export: ${authored.length} authored, ${stats.days} standalone days (${stats.failedGeneration} not generated), ${stats.campaignDays} campaign days, ${visitsSeen} visits, ${list.length} unique problems, ${failures.length} failures`);
if(failures.length){console.log(failures.slice(0,30).join('\n'));process.exit(1);}
