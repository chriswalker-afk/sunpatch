// Single source of truth for fictional shop policies and the displayed guide.
// Rates are percentage-point strings, consumed directly by the exact engine.
const make=(id,label,page,direction,percent)=>Object.freeze({id,label,page,direction,percent});
export const POLICIES=Object.freeze([
  make('insect-damage','Insect damage','produce','decrease','50'),
  make('certified-organic','Certified organic','produce','increase','20'),
  make('reduced-freshness','Reduced freshness','produce','decrease','30'),
  make('heritage-seeds','Heritage seeds','supplies','increase','25'),
  make('damaged-equipment','Damaged equipment','supplies','decrease','15'),
  make('refurbished-equipment','Refurbished equipment','supplies','decrease','10'),
]);
export function getPolicy(id) {
  const found=POLICIES.find(p=>p.id===id);
  if(!found) throw new RangeError('Unknown pricing policy: '+String(id));
  return found;
}
export function policyAdjustment(id) {
  const {direction,percent}=getPolicy(id);
  return {direction,percent};
}
export function guideRules() {
  return Object.fromEntries(['produce','supplies'].map(page=>[page,POLICIES.filter(p=>p.page===page).map(p=>[p.label,(p.direction==='increase'?'+':'−')+p.percent+'%',p.direction==='increase'?'up':'down'])]));
}
