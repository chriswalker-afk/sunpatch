import {createEconomy,applyEconomy,settleRent} from './economy.js';
import {getShift} from './training-shifts.js';
import {problemForVisit,economyTransactionForVisit} from './visit-pricing.js';
import {generateDay} from './customer-generator.js';
import {solveProblem,validateAnswer,formatMoney} from './percentage-engine.js';
import {createInventory,summarizeStock,applyInventory} from './inventory.js';
export {STOCK} from './inventory.js';

// Training is intentionally simulated. Practice uses the same inventory service
// as future generated shifts, and commits cash, stock, ledger and trust together.
export function activeShift(state){return state.generatedDay||getShift(state.shiftId);}
export function createShift(shiftId='practice',options={}){
  const generated=shiftId==='generated'?(options.definition||generateDay(options).shift):null;
  if(shiftId==='generated'&&!generated)throw new RangeError('No feasible generated day');
  const chosen=generated||getShift(shiftId);
  return {shiftId:chosen.id,index:0,phase:'trading',cashCents:10000,trust:80,records:[],
    wrongAttempts:0,firstAttemptCorrect:0,currentMistakes:0,lastWrongCents:null,
    lots:createInventory(),...(chosen.economy?createEconomy(generated?structuredClone(generated.opening):undefined):{}),...(generated?{generatedDay:generated}:{})};
}
export function stockSummary(state,key){return summarizeStock(state.lots,key);}
const reply=(state,status,extra={})=>({state,status,...extra});
export function submitPrice(state,visitId,raw){
  const chosen=activeShift(state), visit=chosen.visits[state.index];
  if(!visit||visit.id!==visitId||state.phase!=='trading'||state.records.some(r=>r.id===visitId))return reply(state,'ignored');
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
  if(chosen.training||visit.item.direction==='record'){
    const record={id:visit.id,customer:visit.customer.name,item:visit.item.name,condition:visit.item.condition,direction:visit.item.direction,amountCents:amount,cashDelta:0,balanceCents:state.cashCents,...(visit.item.document?{target:solved.target}: {})};
    return reply({...state,phase:'settled',records:[...state.records,record],trust:Math.min(100,state.trust+2),firstAttemptCorrect:state.firstAttemptCorrect+(state.currentMistakes===0?1:0)},'correct',{record});
  }
  if(chosen.economy){
    const item=visit.item;
    const tx=economyTransactionForVisit(visit,amount);
    const econ=applyEconomy(state,tx);
    if(econ.status!=='ok')return reply(state,'blocked',{reason:econ.reason});
    const record={id:visit.id,customer:visit.customer.name,item:item.name,condition:item.condition,direction:item.direction,
      amountCents:amount,balanceCents:econ.state.cashCents,...econ.details};
    return reply({...econ.state,phase:'settled',records:[...state.records,record],trust:Math.min(100,state.trust+2),
      firstAttemptCorrect:state.firstAttemptCorrect+(state.currentMistakes===0?1:0)},'correct',{record});
  }
  if(buying&&state.cashCents<amount)return reply(state,'blocked',{reason:'funds'});
  const inventory=applyInventory(state.lots,{id:visit.id,direction:visit.item.direction,
    stock:visit.item.stock,amountCents:amount});
  if(inventory.status!=='ok')return reply(state,'blocked',{reason:inventory.reason});
  const lots=inventory.lots;
  const cashDelta=buying?-amount:amount;
  const record={id:visit.id,customer:visit.customer.name,item:visit.item.name,
    condition:visit.item.condition,direction:visit.item.direction,amountCents:amount,cashDelta,
    balanceCents:state.cashCents+cashDelta,stockMovements:inventory.movements};
  // One immutable state replacement commits cash, lot, receipt and trust together.
  return reply({...state,phase:'settled',cashCents:record.balanceCents,lots,
    records:[...state.records,record],trust:Math.min(100,state.trust+2),
    firstAttemptCorrect:state.firstAttemptCorrect+(state.currentMistakes===0?1:0)},
    'correct',{record});
}
export function advanceShift(state,visitId){
  const chosen=activeShift(state),visits=chosen.visits;
  if(state.phase!=='settled'||visits[state.index]?.id!==visitId)return state;
  if(state.index===visits.length-1){
    if(chosen.economy){const closed=settleRent(state);return {...closed,phase:closed.economyStatus==='failed'?'failed':'complete'};}
    return {...state,phase:'complete'};
  }
  return {...state,index:state.index+1,phase:'trading',currentMistakes:0,lastWrongCents:null};
}
export const signedMoney=n=>(n<0?'−':'+')+formatMoney(Math.abs(n));
