import {getShift} from './training-shifts.js';
import {problemForVisit} from './visit-pricing.js';
import {solveProblem,validateAnswer,formatMoney} from './percentage-engine.js';

// One four-customer practice shift. Full campaign, rent, inventory UI and save
// persistence are later milestones. Everything here is synchronous and pure.
export const STOCK=Object.freeze({
  apple:{name:'Apples',retail:750},carrot:{name:'Carrots',retail:300},
  lettuce:{name:'Lettuce',retail:600},seeds:{name:'Seed packs',retail:600},
  gloves:{name:'Gloves',retail:1500},can:{name:'Watering cans',retail:2250},
  spade:{name:'Spades',retail:3000},compost:{name:'Compost',retail:900}
});
const lot=(id,key,quantity,condition,short,available=true)=>({id,key,quantity,condition,short,available});
export function createShift(shiftId='practice'){
  const chosen=getShift(shiftId);
  return {shiftId:chosen.id,index:0,phase:'trading',cashCents:10000,trust:80,records:[],
    wrongAttempts:0,firstAttemptCorrect:0,currentMistakes:0,lastWrongCents:null,
    lots:[
      lot('apple-fresh','apple',8,'Fresh','fresh'),
      lot('carrot-fresh','carrot',6,'Fresh','fresh'),
      lot('lettuce-fresh','lettuce',4,'Fresh','fresh'),
      lot('seeds-standard','seeds',4,'Sealed','sealed'),
      lot('seeds-heritage','seeds',1,'Heritage seeds','heritage'),
      lot('gloves-new','gloves',3,'New','new'),
      lot('can-new','can',2,'New','new'),
      lot('spade-new','spade',2,'New','new'),
      lot('compost-sealed','compost',3,'Sealed','sealed'),
    ]};
}
export function stockSummary(state,key){
  if(!Object.hasOwn(STOCK,key))throw new RangeError('Unknown stock category');
  const lots=state.lots.filter(l=>l.key===key&&l.quantity>0);
  return {
    quantity:lots.filter(l=>l.available).reduce((sum,l)=>sum+l.quantity,0),
    total:lots.reduce((sum,l)=>sum+l.quantity,0),
    conditions:lots.length?lots.map(l=>l.quantity+' '+l.short).join(' · '):'Out of stock',
  };
}
const acquire={
  'milo-apple':{key:'apple',short:'compost-only',available:false},
  'nia-spade':{key:'spade',short:'repaired',available:true},
  'rafi-carrot':{key:'carrot',short:'organic',available:true},
};
const reply=(state,status,extra={})=>({state,status,...extra});
export function submitPrice(state,visitId,raw){
  const chosen=getShift(state.shiftId), visit=chosen.visits[state.index];
  if(!visit||visit.id!==visitId||state.phase!=='trading')return reply(state,'ignored');
  const problem=problemForVisit(visit);
  const result=validateAnswer(problem,raw);
  if(result.status==='invalid')return reply(state,'invalid',{reason:result.reason});
  if(result.status==='incorrect'){
    const counted=state.lastWrongCents!==result.submittedCents;
    const trust=Math.max(0,state.trust-(counted?10:0));
    const next=counted?{...state,trust,phase:trust===0&&!chosen.training?'failed':'trading',
      wrongAttempts:state.wrongAttempts+1,currentMistakes:state.currentMistakes+1,
      lastWrongCents:result.submittedCents}:state;
    return reply(next,'incorrect',{direction:result.direction,counted,solution:solveProblem(problem)});
  }
  const solved=solveProblem(problem);
  const amount=solved.answerCents;
  const buying=visit.item.direction==='buy';
  // Training trades are simulated: no cash or lot constraint, even at zero trust.
  if(chosen.training){
    const record={id:visit.id,customer:visit.customer.name,item:visit.item.name,condition:visit.item.condition,direction:visit.item.direction,amountCents:amount,cashDelta:0,balanceCents:state.cashCents,...(visit.item.document?{target:solved.target}: {})};
    return reply({...state,phase:'settled',records:[...state.records,record],trust:Math.min(100,state.trust+2),firstAttemptCorrect:state.firstAttemptCorrect+(state.currentMistakes===0?1:0)},'correct',{record});
  }
  if(buying&&state.cashCents<amount)return reply(state,'blocked',{reason:'funds'});
  let lots;
  if(buying){
    const details=acquire[visit.id];
    if(!details)throw Error('Unknown purchase lot');
    // Preserve each condition; compost-only produce never becomes saleable stock.
    lots=[...state.lots,{...lot('acquired-'+visit.id,details.key,1,visit.item.condition,details.short,details.available),costCents:amount}];
  }else{
    // The demo sale is a heritage packet, not just any packet of seeds.
    const stock=state.lots.find(l=>l.id==='seeds-heritage'&&l.available&&l.quantity>=1);
    if(!stock)return reply(state,'blocked',{reason:'stock'});
    lots=state.lots.map(l=>l===stock?{...l,quantity:l.quantity-1}:l);
  }
  const cashDelta=buying?-amount:amount;
  const record={id:visit.id,customer:visit.customer.name,item:visit.item.name,
    condition:visit.item.condition,direction:visit.item.direction,amountCents:amount,cashDelta,
    balanceCents:state.cashCents+cashDelta};
  // One immutable state replacement commits cash, lot, receipt and trust together.
  return reply({...state,phase:'settled',cashCents:record.balanceCents,lots,
    records:[...state.records,record],trust:Math.min(100,state.trust+2),
    firstAttemptCorrect:state.firstAttemptCorrect+(state.currentMistakes===0?1:0)},
    'correct',{record});
}
export function advanceShift(state,visitId){
  const visits=getShift(state.shiftId).visits;
  if(state.phase!=='settled'||visits[state.index]?.id!==visitId)return state;
  if(state.index===visits.length-1)return {...state,phase:'complete'};
  return {...state,index:state.index+1,phase:'trading',currentMistakes:0,lastWrongCents:null};
}
export const signedMoney=n=>(n<0?'−':'+')+formatMoney(Math.abs(n));
