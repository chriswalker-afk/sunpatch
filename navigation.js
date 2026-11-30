export const INTENTS=Object.freeze(['resume','new','practice',...Array.from({length:12},(_,i)=>String(i+1)),'economy','economy-tight','generated']);
export function entryIntent(search=''){
 const p=new URLSearchParams(search);const values=p.getAll('entry');
 return values.length===1&&[...p.keys()].length===1&&INTENTS.includes(values[0])?values[0]: 'practice';
}
export function shopURL(intent){if(!INTENTS.includes(intent))throw new RangeError('Unknown entry');return './shop.html?entry='+intent;}
export const MOTION_KEY='sunpatch.motion.v1';
export function readMotion(storage){try{return storage().getItem(MOTION_KEY)==='reduced'?'reduced':'system';}catch{return 'system';}}
export function writeMotion(storage,value){try{storage().setItem(MOTION_KEY,value==='reduced'?'reduced':'system');return true;}catch{return false;}}
