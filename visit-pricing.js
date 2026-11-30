import {getVisitPolicies,effectiveSkill} from './training-shifts.js';
import {ProblemError,solveProblem,publicProblem,formatMoney} from './percentage-engine.js';

// The adapter accepts only known fields, never a hidden base or solved amount.
export function problemForVisit(visit) {
  const item=visit?.item,skill=effectiveSkill(visit||{});
  if(!item||typeof visit.id!=='string'||!['buy','sell','record',...(visit.economy?['return']:[])].includes(item.direction))throw new ProblemError('visit','Invalid visit.');
  if(!Number.isInteger(skill)||skill<1||skill>11||(!visit.shiftId&&!visit.economy&&skill>=8))throw new ProblemError('skill','Invalid training skill.');
  const policies=getVisitPolicies(visit);
  if(item.condition!==policies.map(p=>p.label).join(' → '))throw new ProblemError('policy','Displayed conditions do not match ordered pricing policies.');
  let p;
  if(skill<=7){
    if(item.document||item.direction==='record')throw new ProblemError('visit','Forward visit requires a trade and base price.');
    p={skill,baseCents:item.baseCents,adjustments:policies.map(r=>({direction:r.direction,percent:r.percent}))};
  }else{
    const difference=skill<=9,key=difference?'changeCents':'finalCents',inc=skill===8||skill===10;
    if(Object.hasOwn(item,'baseCents')||!item.document||Object.keys(item.document).length!==1||!Object.hasOwn(item.document,key))throw new ProblemError('document','Only the known amount may be stored.');
    if((difference&&item.direction==='record')||(!difference&&item.direction!=='record'))throw new ProblemError('visit','Invalid document transaction direction.');
    const policy=policies[0];
    if(policy.direction!==(inc?'increase':'decrease'))throw new ProblemError('policy','Document rate direction mismatch.');
    p={skill,[key]:item.document[key],percent:policy.percent};
  }
  const problem=visit.skill===12?{skill:12,problem:p}:p;
  solveProblem(problem);
  return problem;
}
// Single player-facing projection for document, ticket, and accessible labels.
export function documentView(visit){
  if(!visit.item.document)return null;
  const {target,given}=publicProblem(problemForVisit(visit));
  const difference=Object.hasOwn(given,'changeCents'),inc=given.direction==='increase';
  const record=target==='base',amount=difference?given.changeCents:given.finalCents;
  const kind=record?'receipt':'invoice';
  const givenLabel=difference?(inc?'Premium':'Discount'):'Paid';
  const rate=(inc?'+':'−')+given.percent+'%';
  const targetLabel=record?'Original price':'Total due';
  const action=record?'Record original price':visit.item.direction==='buy'?'Pay total due':'Charge total due';
  const heading=record?'Purchase receipt':visit.item.direction==='buy'?'Supplier invoice':'Sales invoice';
  return {kind,heading,givenLabel,givenValue:formatMoney(amount),rate,condition:visit.item.condition,targetLabel,action,record};
}

// One adapter for the generator's feasibility simulation and actual settlement.
export function economyTransactionForVisit(visit,amountCents){
  const item=visit.item;
  return {id:visit.id,direction:item.direction,stock:item.stock,amountCents,customerId:visit.customer.id,
    netCents:item.baseCents,taxBps:item.taxBps,receiptId:item.receiptId,quantity:item.returnQuantity};
}
