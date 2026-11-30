// PR17 option C: completion ticks for exploratory modes. A separate, strictly
// validated record; never part of the campaign save or the progress record.
export const COMPLETIONS_KEY='sunpatch.completions.v1';
export const COMPLETION_IDS=Object.freeze(['practice','economy','economy-tight','generated']);
const EMPTY=Object.freeze([]);
// The cash-short demonstration is designed to end with rent unpaid; reaching
// its close counts. A trust failure never counts. Generated days need rent paid.
export function completionFor({shiftId,phase,failureReason,campaign}){
  if(campaign||!COMPLETION_IDS.includes(shiftId))return null;
  if(phase==='complete')return shiftId;
  if(shiftId==='economy-tight'&&phase==='failed'&&failureReason==='rent')return shiftId;
  return null;
}
export function decodeCompletions(raw){
  if(typeof raw!=='string'||raw.length>256)throw new RangeError('Invalid completions');
  const x=JSON.parse(raw);
  if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==2||x.schema!==1||!Array.isArray(x.done))throw new RangeError('Invalid completions');
  const canonical=COMPLETION_IDS.filter(id=>x.done.includes(id));
  if(x.done.length!==canonical.length||x.done.some((id,i)=>id!==canonical[i]))throw new RangeError('Invalid completions');
  return Object.freeze(canonical);
}
export function encodeCompletions(done){return JSON.stringify({schema:1,done:COMPLETION_IDS.filter(id=>done.includes(id))});}
export function localCompletions(storage){
  function read(){
    let raw;
    try{raw=storage().getItem(COMPLETIONS_KEY);}catch{return {status:'unavailable',done:EMPTY};}
    if(raw===null)return {status:'empty',done:EMPTY,raw};
    try{return {status:'ok',done:decodeCompletions(raw),raw};}catch{return {status:'invalid',done:EMPTY,raw};}
  }
  // Monotonic union; an unreadable record is never overwritten.
  function record(id){
    if(!COMPLETION_IDS.includes(id))return read();
    const current=read();
    if(current.status==='invalid'||current.status==='unavailable'||current.done.includes(id))return current;
    try{
      const raw=encodeCompletions([...current.done,id]);
      if(storage().getItem(COMPLETIONS_KEY)!==current.raw)return {...read(),status:'conflict'};
      storage().setItem(COMPLETIONS_KEY,raw);
      return {status:'ok',done:decodeCompletions(raw),raw};
    }catch{return {...current,status:'unsaved'};}
  }
  return {read,record};
}
