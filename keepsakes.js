// PR16 presentation helpers shared by the storefront and shop. Cosmetic only.
import {SLOTS,keepsake} from './progress.js';
const attr=slot=>'keepsake'+slot[0].toUpperCase()+slot.slice(1);
// No record (or a default slot) leaves the inherited scene exactly as before.
export function applyKeepsakes(root,record){
  for(const slot of SLOTS){const id=record.equipped[slot];if(id==='default')delete root.dataset[attr(slot)];else root.dataset[attr(slot)]=id;}
}
export function sprigHref(record,pose='sprig'){
  const shell=record.equipped.shell;
  return shell==='default'?'assets/objects.svg#'+pose:'assets/keepsakes.svg#'+pose.replace('sprig','sprig-'+shell.replace('-shell',''));
}
export function windowPlantHrefs(record){
  const id=record.equipped.window;
  if(id==='default')return ['assets/objects.svg#potplant','assets/objects.svg#potplant-thriving','assets/objects.svg#potplant'];
  const art='assets/keepsakes.svg#'+(id==='sunflowers'?'sunflower-pot':'tomato-pot');
  return [art,art,art];
}
export function keepsakeArt(id){
  const k=keepsake(id);
  return {sign:'assets/keepsakes.svg#plaque-'+id,shell:'assets/keepsakes.svg#sprig-'+id.replace('-shell',''),calculator:'assets/keepsakes.svg#casing-'+id,window:'assets/keepsakes.svg#'+(id==='sunflowers'?'sunflower-pot':'tomato-pot')}[k.slot];
}
// Session-only hint for the storefront album; never part of the progress record.
export const NEW_KEEPSAKE_FLAG='sunpatch.keepsake-new';
export function flagNewKeepsake(){try{sessionStorage.setItem(NEW_KEEPSAKE_FLAG,'1');}catch{}}
export function hasNewKeepsake(){try{return sessionStorage.getItem(NEW_KEEPSAKE_FLAG)==='1';}catch{return false;}}
export function clearNewKeepsake(){try{sessionStorage.removeItem(NEW_KEEPSAKE_FLAG);}catch{}}
