import {createEconomy,applyEconomy,settleRent} from './economy.js';
import {getShift} from './training-shifts.js';
import {problemForVisit,economyTransactionForVisit} from './visit-pricing.js';
import {generateDay} from './customer-generator.js';
import {solveProblem,validateAnswer,formatMoney} from './percentage-engine.js';
import {createInventory,summarizeStock,applyInventory} from './inventory.js';
import {createCommunity,communityEvent} from './community.js';
export {STOCK} from './inventory.js';

// Training remains simulated. Community events and financial effects commit once.
export function activeShift(state){return state.generatedDay||getShift(state.shiftId);}
export function createShift(shiftId='practice',options={}){
  const generated=shiftId==='generated'?(options.definition||generateDay(options).shift):null;
  if(shiftId==='generated'&&!generated)throw new RangeError('No feasible generated day');
  const chosen=generated||getShift(shiftId);
  return {shiftId:chosen.id,index:0,phase:'trading',cashCents:10000,records:[],...createCommunity(),
    lots:createInventory(),...(chosen.economy?createEconomy(generated?structuredClone(generated.opening):undefined):{}),...(generated?{generatedDay:generated}:{})};
}
export function stockSummary(state,key){return summarizeStock(state.lots,key);}
const reply=(state,status,extra={})=>({state,status,...extra});
// Prepare against the authoritative amount, not an entered amount. The immutable
// candidate is discarded on an incorrect submission. Impossible trades never
// penalise trust, even when a learner also enters the wrong amount.
function prepareSettlement(state,chosen,visit,solved){
  const amount=solved.answerCents,item=visit.item,buying=item.direction==='buy';
  const common={id:visit.id,customer:visit.customer.name,item:item.name,condition:item.condition,
    direction:item.direction,amountCents:amount};
  if(chosen.training||item.direction==='record'){
    return {state,record:{...common,cashDelta:0,balanceCents:state.cashCents,...(item.document?{target:solved.target}:{})}};
  }
  if(chosen.economy){
    const econ=applyEconomy(state,economyTransactionForVisit(visit,amount));
    if(econ.status!=='ok')return {reason:econ.reason};
    return {state:econ.state,record:{...common,balanceCents:econ.state.cashCents,...econ.details}};
  }
  if(buying&&state.cashCents<amount)return {reason:'funds'};
  const inventory=applyInventory(state.lots,{id:visit.id,direction:item.direction,stock:item.stock,amountCents:amount});
  if(inventory.status!=='ok')return {reason:inventory.reason};
  const cashDelta=buying?-amount:amount,balanceCents=state.cashCents+cashDelta;
  return {state:{...state,cashCents:balanceCents,lots:inventory.lots},
    record:{...common,cashDelta,balanceCents,stockMovements:inventory.movements}};
}
export function submitPrice(state,visitId,raw){
  const chosen=activeShift(state),visit=chosen.visits[state.index];
  if(!visit||visit.id!==visitId||state.phase!=='trading'||state.records.some(r=>r.id===visitId))return reply(state,'ignored');
  const problem=problemForVisit(visit),result=validateAnswer(problem,raw);
  if(result.status==='invalid')return reply(state,'invalid',{reason:result.reason});
  const solved=solveProblem(problem),prepared=prepareSettlement(state,chosen,visit,solved);
  if(prepared.reason)return reply(state,'blocked',{reason:prepared.reason});
  if(result.status==='incorrect'){
    const next=communityEvent(state,{type:'incorrect',visitId,cents:result.submittedCents,direction:result.direction,training:chosen.training});
    return reply(next,'incorrect',{direction:result.direction,counted:next!==state,solution:solved});
  }
  const record=prepared.record,corrected=state.currentMistakes>0;
  const next=communityEvent(prepared.state,{type:'settled',visitId});
  return reply({...next,phase:'settled',records:[...state.records,record]},'correct',{record,corrected});
}
export function advanceShift(state,visitId){
  const chosen=activeShift(state),visits=chosen.visits;
  if(state.phase!=='settled'||visits[state.index]?.id!==visitId)return state;
  if(state.index===visits.length-1){
    if(chosen.economy){
      const closed=settleRent(state),failed=closed.economyStatus==='failed';
      return {...closed,phase:failed?'failed':'complete',failureReason:failed?'rent':null};
    }
    return {...state,phase:'complete'};
  }
  return {...communityEvent(state,{type:'next'}),index:state.index+1,phase:'trading'};
}
export const signedMoney=n=>(n<0?'−':'+')+formatMoney(Math.abs(n));
