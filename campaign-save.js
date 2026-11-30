// Single local slot. Reconstruct every balance, receipt and trust event from
// known templates and accepted event boundaries. Never inject saved strings.
import {replayCampaign,CAMPAIGN_GENERATOR_VERSION} from './campaign.js';
export const SAVE_KEY='sunpatch.campaign.v1';
export const SAVE_SCHEMA=1;
export const MAX_SAVE_LENGTH=262144;
const exactKeys=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const snapshot=c=>({day:c.day,daySeed:c.shift.generatedDay.seed,opening:c.shift.generatedDay.opening});
export function encodeSave(c,revision){
  if(!Number.isSafeInteger(revision)||revision<1)throw new RangeError('Invalid revision');
  const raw=JSON.stringify({schema:SAVE_SCHEMA,generator:CAMPAIGN_GENERATOR_VERSION,revision,settings:c.settings,events:c.events,snapshot:snapshot(c)});
  if(raw.length>MAX_SAVE_LENGTH)throw new RangeError('Save limit');
  return raw;
}
export function decodeSave(raw){
  if(typeof raw!=='string'||raw.length>MAX_SAVE_LENGTH)throw new RangeError('Save too large');
  const x=JSON.parse(raw);
  if(!exactKeys(x,['schema','generator','revision','settings','events','snapshot'])||x.schema!==SAVE_SCHEMA||x.generator!==CAMPAIGN_GENERATOR_VERSION||!Number.isSafeInteger(x.revision)||x.revision<1)throw new RangeError('Incompatible save');
  const campaign=replayCampaign(x.settings,x.events);
  if(JSON.stringify(x.snapshot)!==JSON.stringify(snapshot(campaign)))throw new RangeError('Opening snapshot mismatch');
  return {campaign,revision:x.revision};
}
export function localCampaignStore(storage){
  function read(){
    let token;
    try{token=storage().getItem(SAVE_KEY);}catch{return {status:'unavailable',token:undefined,revision:0};}
    if(token===null)return {status:'empty',token,revision:0};
    try{return {status:'ok',token,...decodeSave(token)};}
    catch{return {status:'invalid',token,revision:0};}
  }
  // Compare the entire previously observed value, not just the revision.
  // A stale tab, changed slot or deleted slot must not be silently overwritten.
  function write(c,expected,{reset=false}={}){
    if(!expected||expected.token===undefined)return {status:'unavailable',...{token:undefined,revision:0}};
    if(expected.status==='invalid'&&!reset)return {...expected,status:'invalid'};
    try{
      const s=storage();
      if(s.getItem(SAVE_KEY)!==expected.token)return {...expected,status:'conflict'};
      const revision=expected.revision+1,token=encodeSave(c,revision);
      s.setItem(SAVE_KEY,token);
      if(s.getItem(SAVE_KEY)!==token)return {...expected,status:'conflict'};
      return {status:'ok',token,revision,campaign:c};
    }catch{return {...expected,status:'unsaved'};}
  }
  return {read,write};
}
