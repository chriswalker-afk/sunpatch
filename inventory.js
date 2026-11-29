// Pure stock model. Money is integer cents; costCents is the remaining lot cost,
// not a unit price. A depleted lot keeps its identity for receipt/audit history.
export const STOCK=Object.freeze({
  apple:{name:'Apples',retail:750},carrot:{name:'Carrots',retail:300},
  lettuce:{name:'Lettuce',retail:600},seeds:{name:'Seed packs',retail:600},
  gloves:{name:'Gloves',retail:1500},can:{name:'Watering cans',retail:2250},
  spade:{name:'Spades',retail:3000},compost:{name:'Compost',retail:900}
});
const safe=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>safe(n)&&n>0;
const validKey=key=>Object.hasOwn(STOCK,key);
const string=s=>typeof s==='string'&&s.length>0;
const lot=(id,key,quantity,condition,short,available,art,costCents)=>({id,key,quantity,condition,short,available,art,costCents});
export function createInventory(){
  // Provisional opening cost basis, separate from opening cash and retail values.
  return [
    lot('apple-fresh','apple',8,'Fresh','fresh',true,'apple',3200),
    lot('carrot-fresh','carrot',6,'Fresh','fresh',true,'carrot',1080),
    lot('lettuce-fresh','lettuce',4,'Fresh','fresh',true,'lettuce',1400),
    lot('seeds-standard','seeds',4,'Sealed','sealed',true,'seeds',1400),
    lot('seeds-heritage','seeds',1,'Heritage seeds','heritage',true,'heritage-seeds',400),
    lot('gloves-new','gloves',3,'New','new',true,'gloves',2700),
    lot('can-new','can',2,'New','new',true,'can',2800),
    lot('spade-new','spade',2,'New','new',true,'spade',3600),
    lot('compost-sealed','compost',3,'Sealed','sealed',true,'compost',1500)
  ];
}
export function assertInventory(lots){
  if(!Array.isArray(lots))throw new TypeError('Inventory must contain lots');
  const ids=new Set();
  for(const l of lots){
    if(!l||!string(l.id)||ids.has(l.id)||!validKey(l.key)||!safe(l.quantity)||
       !string(l.condition)||!string(l.short)||!string(l.art)||typeof l.available!=='boolean'||
       !safe(l.costCents)||(!l.quantity&&l.costCents!==0)||
       (l.short==='compost-only'&&l.available))throw new RangeError('Invalid inventory lot');
    ids.add(l.id);
  }
  const sum=lots.reduce((n,l)=>n+l.quantity,0),cost=lots.reduce((n,l)=>n+l.costCents,0);
  if(!safe(sum)||!safe(cost))throw new RangeError('Inventory totals out of range');
  return lots;
}
export function lotsForShelf(lots,key){
  if(!validKey(key))throw new RangeError('Unknown stock category');
  return lots.filter(l=>l.key===key&&l.available);
}
export const compostLots=lots=>lots.filter(l=>!l.available);
export const quantityOf=lots=>lots.reduce((n,l)=>n+l.quantity,0);
export function summarizeStock(lots,key){
  if(!validKey(key))throw new RangeError('Unknown stock category');
  const active=lots.filter(l=>l.key===key&&l.quantity>0);
  return {quantity:quantityOf(active.filter(l=>l.available)),total:quantityOf(active),
    conditions:active.length?active.map(l=>l.quantity+' '+l.short).join(' · '):'Out of stock'};
}
const blocked=(lots,reason)=>({status:'blocked',reason,lots});
export function applyInventory(lots,{id,direction,stock,amountCents}){
  assertInventory(lots);
  if(direction==='record')return {status:'ok',lots,movements:[]};
  if(!string(id)||!safe(amountCents)||!stock||!validKey(stock.key)||
     !positive(stock.quantity)||!string(stock.condition)||!['buy','sell'].includes(direction))
    throw new RangeError('Invalid inventory transaction');
  if(direction==='buy'){
    const lotId='acquired-'+id;
    if(lots.some(l=>l.id===lotId))return blocked(lots,'duplicate');
    const acquired=lot(lotId,stock.key,stock.quantity,stock.condition,stock.short,stock.available,stock.art,amountCents);
    const next=assertInventory([...lots,acquired]);
    return {status:'ok',lots:next,movements:[{lotId,quantity:stock.quantity,costCents:amountCents}]};
  }
  // Eligible condition match only, deterministic insertion order. Optional exact
  // lot ID for specific requests; never substitute another condition or compost.
  if(stock.lotId!==undefined&&!string(stock.lotId))throw new RangeError('Invalid requested lot');
  const eligible=lots.filter(l=>l.available&&l.key===stock.key&&l.condition===stock.condition&&
    (!stock.lotId||l.id===stock.lotId)&&l.quantity>0);
  if(quantityOf(eligible)<stock.quantity)return blocked(lots,'stock');
  let remaining=stock.quantity;
  const moves=new Map();
  for(const l of eligible){
    if(!remaining)break;
    const count=Math.min(remaining,l.quantity);
    // Allocate cents without floating-point rounding; last unit consumes remainder.
    const cost=Number(BigInt(l.costCents)*BigInt(count)/BigInt(l.quantity));
    moves.set(l.id,{lotId:l.id,quantity:-count,costCents:-cost});
    remaining-=count;
  }
  const next=assertInventory(lots.map(l=>{
    const m=moves.get(l.id);
    return m?{...l,quantity:l.quantity+m.quantity,costCents:l.costCents+m.costCents}:l;
  }));
  return {status:'ok',lots:next,movements:[...moves.values()]};
}
