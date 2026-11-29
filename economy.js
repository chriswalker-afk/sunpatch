// Pure, immutable one-day shop accounting. All monetary values are integer cents.
import {createInventory,assertInventory,applyInventory} from './inventory.js';
import {MAX_CENTS} from './percentage-engine.js';
export const OPENING_CASH=10000, DAILY_RENT=2500;
const cents=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX_CENTS;
const qty=n=>Number.isSafeInteger(n)&&n>0;
const idOK=s=>typeof s==='string'&&s.length>0;
const sum=(a,key)=>a.reduce((n,x)=>n+x[key],0);
const share=(n,q,total)=>Number(BigInt(n)*BigInt(q)/BigInt(total));
const blocked=(state,reason)=>({status:'blocked',state,reason});
const ok=(state,details={})=>({status:'ok',state,details});
export function taxOn(netCents,rateBps){
  if(!cents(netCents)||!Number.isInteger(rateBps)||rateBps<0||rateBps>10000)throw new RangeError('Invalid tax');
  return Number((BigInt(netCents)*BigInt(rateBps)+5000n)/10000n);
}
export function economySummary(s){
  return {cashCents:s.cashCents,availableCents:s.cashCents-s.taxCents,taxCents:s.taxCents,
    inventoryCents:sum(s.lots,'costCents'),revenueCents:s.revenueCents,cogsCents:s.cogsCents,
    grossProfitCents:s.revenueCents-s.cogsCents,rentCents:s.rentCents,rentPaidCents:s.rentPaidCents,
    profitCents:s.revenueCents-s.cogsCents-s.rentPaidCents,status:s.economyStatus};
}
export function assertEconomy(s){
  assertInventory(s.lots);
  if(!['cashCents','taxCents','revenueCents','cogsCents','rentCents','rentPaidCents'].every(k=>cents(s[k]))||
    s.taxCents>s.cashCents||!cents(sum(s.lots,'costCents'))||
    !['open','closed','failed'].includes(s.economyStatus)||
    s.rentPaidCents!==(s.economyStatus==='closed'?s.rentCents:0)||
    !Array.isArray(s.postedIds)||new Set(s.postedIds).size!==s.postedIds.length||
    !s.postedIds.every(idOK)||!Array.isArray(s.sales))throw new RangeError('Invalid economy');
  const ids=new Set();
  for(const receipt of s.sales){
    if(!idOK(receipt.id)||ids.has(receipt.id)||!s.postedIds.includes(receipt.id)||!idOK(receipt.customerId)||
      !qty(receipt.quantity)||!Number.isSafeInteger(receipt.remainingQuantity)||receipt.remainingQuantity<0||receipt.remainingQuantity>receipt.quantity||
      !['netCents','taxCents','grossCents','remainingNet','remainingTax'].every(k=>cents(receipt[k]))||
      receipt.grossCents!==receipt.netCents+receipt.taxCents||receipt.remainingNet>receipt.netCents||receipt.remainingTax>receipt.taxCents||
      !Array.isArray(receipt.remainingMoves)||receipt.remainingMoves.some(m=>!qty(m.quantity)||!cents(m.costCents)||!s.lots.some(l=>l.id===m.lotId))||
      sum(receipt.remainingMoves,'quantity')!==receipt.remainingQuantity||
      (!receipt.remainingQuantity&&(receipt.remainingNet||receipt.remainingTax)))throw new RangeError('Invalid sale receipt');
    ids.add(receipt.id);
  }
  if(sum(s.sales,'remainingNet')!==s.revenueCents||sum(s.sales,'remainingTax')!==s.taxCents||
    s.sales.reduce((n,x)=>n+sum(x.remainingMoves,'costCents'),0)!==s.cogsCents)throw new RangeError('Sale ledger does not reconcile');
  return s;
}
export function createEconomy({cashCents=OPENING_CASH,rentCents=DAILY_RENT,lots=createInventory()}={}){
  return assertEconomy({cashCents,lots,taxCents:0,revenueCents:0,cogsCents:0,rentCents,rentPaidCents:0,
    economyStatus:'open',postedIds:[],sales:[]});
}
// The original sale price, not today's retail price, determines the refund.
// Allocate remaining net, tax and cost independently; the last return consumes
// every remainder cent. Return the earliest remaining sold units to their lots.
export function refundQuote(s,{receiptId,customerId,quantity}){
  const receipt=s.sales.find(x=>x.id===receiptId);
  if(!receipt||receipt.customerId!==customerId||!qty(quantity)||quantity>receipt.remainingQuantity)return null;
  const netCents=share(receipt.remainingNet,quantity,receipt.remainingQuantity);
  const taxCents=share(receipt.remainingTax,quantity,receipt.remainingQuantity);
  let left=quantity;
  const movements=[],remainingMoves=[];
  for(const m of receipt.remainingMoves){
    const count=Math.min(m.quantity,left),cost=share(m.costCents,count,m.quantity);
    if(count)movements.push({lotId:m.lotId,quantity:count,costCents:cost});
    if(count<m.quantity)remainingMoves.push({...m,quantity:m.quantity-count,costCents:m.costCents-cost});
    left-=count;
  }
  return {receipt,netCents,taxCents,amountCents:netCents+taxCents,movements,remainingMoves,
    cogsCents:sum(movements,'costCents')};
}
export function applyEconomy(s,tx){
  assertEconomy(s);
  if(!tx||!idOK(tx.id)||!['buy','sell','return','record'].includes(tx.direction)||!cents(tx.amountCents))throw new RangeError('Invalid economy transaction');
  if(s.economyStatus!=='open')return blocked(s,'closed');
  if(s.postedIds.includes(tx.id))return blocked(s,'duplicate');
  if(tx.direction==='record')return ok(s,{cashDelta:0,stockMovements:[],taxDelta:0,cogsDelta:0});
  const postedIds=[...s.postedIds,tx.id];
  const available=economySummary(s).availableCents;
  let next,details;
  if(tx.direction==='buy'){
    if(tx.amountCents>available)return blocked(s,'funds');
    const inv=applyInventory(s.lots,tx);
    if(inv.status!=='ok')return blocked(s,inv.reason);
    next={...s,postedIds,cashCents:s.cashCents-tx.amountCents,lots:inv.lots};
    details={cashDelta:-tx.amountCents,stockMovements:inv.movements,taxDelta:0,cogsDelta:0};
  }else if(tx.direction==='sell'){
    if(!idOK(tx.customerId)||!cents(tx.netCents))throw new RangeError('Invalid sale');
    const taxCents=taxOn(tx.netCents,tx.taxBps??0);
    if(tx.amountCents!==tx.netCents+taxCents)return blocked(s,'amount');
    const inv=applyInventory(s.lots,tx);
    if(inv.status!=='ok')return blocked(s,inv.reason);
    const moves=inv.movements.map(m=>({lotId:m.lotId,quantity:-m.quantity,costCents:-m.costCents}));
    const cogsCents=sum(moves,'costCents');
    const receipt={id:tx.id,customerId:tx.customerId,quantity:tx.stock.quantity,remainingQuantity:tx.stock.quantity,
      netCents:tx.netCents,taxCents,grossCents:tx.amountCents,remainingNet:tx.netCents,remainingTax:taxCents,remainingMoves:moves};
    next={...s,postedIds,lots:inv.lots,cashCents:s.cashCents+tx.amountCents,taxCents:s.taxCents+taxCents,
      revenueCents:s.revenueCents+tx.netCents,cogsCents:s.cogsCents+cogsCents,sales:[...s.sales,receipt]};
    details={cashDelta:tx.amountCents,taxDelta:taxCents,cogsDelta:cogsCents,stockMovements:inv.movements,receiptId:receipt.id};
  }else{
    const q=refundQuote(s,tx);
    if(!q)return blocked(s,'receipt');
    if(tx.amountCents!==q.amountCents)return blocked(s,'amount');
    // Refund the sale's tax from the reserve, not from spendable shop funds.
    if(q.netCents>available)return blocked(s,'funds');
    const moves=new Map(q.movements.map(m=>[m.lotId,m]));
    const lots=s.lots.map(l=>{const m=moves.get(l.id);return m?{...l,quantity:l.quantity+m.quantity,costCents:l.costCents+m.costCents}:l;});
    const sales=s.sales.map(x=>x===q.receipt?{...x,remainingQuantity:x.remainingQuantity-tx.quantity,
      remainingNet:x.remainingNet-q.netCents,remainingTax:x.remainingTax-q.taxCents,remainingMoves:q.remainingMoves}:x);
    next={...s,postedIds,lots,sales,cashCents:s.cashCents-q.amountCents,taxCents:s.taxCents-q.taxCents,
      revenueCents:s.revenueCents-q.netCents,cogsCents:s.cogsCents-q.cogsCents};
    details={cashDelta:-q.amountCents,taxDelta:-q.taxCents,cogsDelta:-q.cogsCents,stockMovements:q.movements,receiptId:tx.receiptId};
  }
  return ok(assertEconomy(next),details);
}
export function settleRent(s){
  assertEconomy(s);
  if(s.economyStatus!=='open')return s;
  if(economySummary(s).availableCents<s.rentCents)return assertEconomy({...s,economyStatus:'failed'});
  return assertEconomy({...s,cashCents:s.cashCents-s.rentCents,rentPaidCents:s.rentCents,economyStatus:'closed'});
}
