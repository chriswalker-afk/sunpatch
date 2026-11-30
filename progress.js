// PR16 rewards: a separate, strictly validated local progress record.
// Never part of the campaign save; never stores answers, names or times.
export const PROGRESS_KEY='sunpatch.progress.v1';
export const PROGRESS_SCHEMA=1;
export const MAX_PROGRESS_LENGTH=4096;
export const SLOTS=Object.freeze(['sign','shell','calculator','window']);
export const SHIFT_IDS=Object.freeze(Array.from({length:12},(_,i)=>String(i+1)));
const totalStars=r=>SHIFT_IDS.reduce((n,id)=>n+r.stars[id],0);
const completedAll=(r,ids)=>ids.every(id=>r.stars[id]>=1);
// Star-earned keepsakes are re-derived from stars; campaign keepsakes are recorded milestones.
export const KEEPSAKES=Object.freeze([
  {id:'sage-enamel',slot:'sign',name:'Sage enamel',hint:'6 training stars',earn:'Earn 6 training stars',rule:r=>totalStars(r)>=6},
  {id:'terracotta',slot:'sign',name:'Terracotta',hint:'3 campaign days',earn:'Survive 3 campaign days',campaign:true},
  {id:'moss-shell',slot:'shell',name:'Moss shell',hint:'Shifts 1–6 done',earn:'Complete Shifts 1–6',rule:r=>completedAll(r,SHIFT_IDS.slice(0,6))},
  {id:'brass-shell',slot:'shell',name:'Brass shell',hint:'All 12 shifts done',earn:'Complete all 12 shifts',rule:r=>completedAll(r,SHIFT_IDS)},
  {id:'reclaimed-timber',slot:'calculator',name:'Reclaimed timber',hint:'18 training stars',earn:'Earn 18 training stars',rule:r=>totalStars(r)>=18},
  {id:'solar-cream',slot:'calculator',name:'Solar cream',hint:'All 36 stars',earn:'Earn all 36 training stars',rule:r=>totalStars(r)>=36},
  {id:'sunflowers',slot:'window',name:'Sunflowers',hint:'A day at 90% trust',earn:'Close a campaign day at 90% trust or more',campaign:true},
  {id:'heritage-tomatoes',slot:'window',name:'Heritage tomatoes',hint:'10 campaign days',earn:'Survive 10 campaign days',campaign:true}
].map(Object.freeze));
export const SLOT_NAMES=Object.freeze({sign:'Shop sign paint',shell:'Sprig shell',calculator:'Calculator casing',window:'Window box'});
const byId=new Map(KEEPSAKES.map(k=>[k.id,k]));
export const keepsake=id=>byId.get(id);
const freeze=r=>Object.freeze({schema:PROGRESS_SCHEMA,stars:Object.freeze({...r.stars}),unlocks:Object.freeze([...r.unlocks]),equipped:Object.freeze({...r.equipped})});
const ORDER=KEEPSAKES.map(k=>k.id);
const sortIds=ids=>[...new Set(ids)].sort((a,b)=>ORDER.indexOf(a)-ORDER.indexOf(b));
export function emptyProgress(){
  return freeze({stars:Object.fromEntries(SHIFT_IDS.map(id=>[id,0])),unlocks:[],equipped:Object.fromEntries(SLOTS.map(s=>[s,'default']))});
}
// Recompute star keepsakes and keep recorded campaign keepsakes.
function normalise(r){
  const unlocks=sortIds([...r.unlocks.filter(id=>byId.get(id).campaign),...KEEPSAKES.filter(k=>k.rule?.(r)).map(k=>k.id)]);
  return freeze({...r,unlocks});
}
const exactKeys=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function validateProgress(x){
  if(!exactKeys(x,['schema','stars','unlocks','equipped'])||x.schema!==PROGRESS_SCHEMA)throw new RangeError('Incompatible progress');
  if(!exactKeys(x.stars,SHIFT_IDS)||!SHIFT_IDS.every(id=>Number.isInteger(x.stars[id])&&x.stars[id]>=0&&x.stars[id]<=3))throw new RangeError('Invalid stars');
  if(!Array.isArray(x.unlocks)||!x.unlocks.every(id=>typeof id==='string'&&byId.has(id))||new Set(x.unlocks).size!==x.unlocks.length)throw new RangeError('Invalid keepsakes');
  if(!exactKeys(x.equipped,SLOTS)||!SLOTS.every(s=>{const id=x.equipped[s];return id==='default'||(x.unlocks.includes(id)&&byId.get(id).slot===s);}))throw new RangeError('Invalid equipped keepsake');
  const n=normalise(x);
  // Canonical only: sorted ids and star keepsakes exactly matching the stars.
  if(JSON.stringify(n.unlocks)!==JSON.stringify(x.unlocks))throw new RangeError('Inconsistent keepsakes');
  return n;
}
export function decodeProgress(raw){
  if(typeof raw!=='string'||raw.length>MAX_PROGRESS_LENGTH)throw new RangeError('Progress too large');
  return validateProgress(JSON.parse(raw));
}
export function encodeProgress(r){
  const v=validateProgress(r);
  return JSON.stringify({schema:PROGRESS_SCHEMA,stars:Object.fromEntries(SHIFT_IDS.map(id=>[id,v.stars[id]])),unlocks:v.unlocks,equipped:Object.fromEntries(SLOTS.map(s=>[s,v.equipped[s]]))});
}
// Stars depend only on completion and first-attempt accuracy (guided encounters count).
export function starsFor({phase,completed,firstAttemptCorrect,visits}){
  if(phase!=='complete'||!Number.isInteger(visits)||visits<1||completed!==visits)return 0;
  return firstAttemptCorrect>=visits?3:firstAttemptCorrect>=Math.ceil(visits*2/3)?2:1;
}
const added=(before,after)=>after.unlocks.filter(id=>!before.unlocks.includes(id));
export function awardShift(r,result){
  const id=String(result.shiftId);
  if(!SHIFT_IDS.includes(id))return {record:r,stars:0,newUnlocks:[]};
  const stars=starsFor(result);
  if(stars<=r.stars[id])return {record:r,stars,newUnlocks:[]};
  const next=normalise({...r,stars:{...r.stars,[id]:stars}});
  return {record:next,stars,newUnlocks:added(r,next)};
}
export function awardCampaign(r,{phase,saved,daysSurvived,trust}){
  if(phase!=='complete'||saved!=='ok')return {record:r,newUnlocks:[]};
  const earned=[daysSurvived>=3&&'terracotta',trust>=90&&'sunflowers',daysSurvived>=10&&'heritage-tomatoes'].filter(Boolean);
  const next=normalise({...r,unlocks:[...r.unlocks,...earned]});
  return {record:next,newUnlocks:added(r,next)};
}
export function equip(r,slot,id){
  if(!SLOTS.includes(slot))throw new RangeError('Unknown slot');
  if(id!=='default'&&!(r.unlocks.includes(id)&&byId.get(id)?.slot===slot))throw new RangeError('Keepsake not available');
  return freeze({...r,equipped:{...r.equipped,[slot]:id}});
}
// Monotonic merge: best stars, union of keepsakes; equipped choice from `b` when still valid.
export function mergeProgress(a,b){
  const stars=Object.fromEntries(SHIFT_IDS.map(id=>[id,Math.max(a.stars[id],b.stars[id])]));
  const merged=normalise({stars,unlocks:[...a.unlocks,...b.unlocks],equipped:{}});
  const equipped=Object.fromEntries(SLOTS.map(s=>[s,[b.equipped[s],a.equipped[s]].find(id=>id==='default'||merged.unlocks.includes(id))||'default']));
  return freeze({...merged,equipped});
}
export function localProgressStore(storage){
  let memory=emptyProgress();
  function read(){
    let token;
    try{token=storage().getItem(PROGRESS_KEY);}catch{return {status:'unavailable',token:undefined,record:memory};}
    if(token===null)return {status:'empty',token,record:emptyProgress()};
    try{return {status:'ok',token,record:decodeProgress(token)};}
    catch{return {status:'invalid',token,record:emptyProgress()};}
  }
  // Re-read, apply, compare-and-swap, verify; retry once against a fresh read.
  function update(change){
    for(let attempt=0;attempt<2;attempt++){
      const current=read();
      if(current.status==='invalid')return {...current,changed:false};
      const next=change(current.record);
      const record=next===current.record?next:mergeProgress(current.record,next);
      if(current.status==='unavailable'){memory=record;return {status:'unavailable',token:undefined,record,changed:record!==current.record,newUnlocks:added(current.record,record)};}
      if(record===current.record)return {...current,changed:false};
      try{
        const s=storage();
        if(s.getItem(PROGRESS_KEY)!==current.token)continue;
        const token=encodeProgress(record);
        s.setItem(PROGRESS_KEY,token);
        if(s.getItem(PROGRESS_KEY)!==token)continue;
        return {status:'ok',token,record,changed:true,newUnlocks:added(current.record,record)};
      }catch{return {status:'unsaved',token:current.token,record:current.record,changed:false};}
    }
    return {...read(),status:'conflict',changed:false};
  }
  // Explicit, confirmed reset; only removes the exact value the player saw.
  function clear(expected){
    if(expected?.status==='unavailable'){memory=emptyProgress();return {status:'unavailable',token:undefined,record:memory};}
    try{
      const s=storage();
      if(s.getItem(PROGRESS_KEY)!==expected?.token)return {...read(),status:'conflict'};
      s.removeItem(PROGRESS_KEY);
      return {status:'empty',token:null,record:emptyProgress()};
    }catch{return {...read(),status:'unsaved'};}
  }
  return {read,update,clear};
}
export function starText(n){return '★'.repeat(n)+'☆'.repeat(3-n);}
export function starLabel(n){return n+' of 3 stars';}
