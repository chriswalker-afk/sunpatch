import {localCampaignStore} from './campaign-save.js';
import {campaignSummary} from './campaign.js';
import {TRAINING_SHIFTS} from './training-shifts.js';
import {shopURL,readMotion,writeMotion} from './navigation.js';
import {localProgressStore,PROGRESS_KEY,KEEPSAKES,SLOT_NAMES,equip,starText,starLabel} from './progress.js';
import {readSound,writeSound,createSoundPlayer,SOUND_KEY} from './sound.js';
import {localCompletions,COMPLETIONS_KEY} from './completions.js';
import {readClassCode,writeClassCode,clearClassCode,parseClassCode,resetTour} from './onboarding.js';
import {VERSION_LABEL} from './version.js';
import {applyKeepsakes,sprigHref,windowPlantHrefs,keepsakeArt,hasNewKeepsake,clearNewKeepsake} from './keepsakes.js';
const $=id=>document.getElementById(id),storage=()=>window.localStorage,store=localCampaignStore(storage),progressStore=localProgressStore(storage),panel=$('panel'),body=$('panel-body');
const sound=createSoundPlayer({storage}),completions=localCompletions(storage);
let slot,progress,trigger,bookPage=0,albumPage=0,confirmingClear=false;
const go=intent=>location.assign(shopURL(intent));
function refresh(){slot=store.read();const c=slot.campaign;$('slot-status').textContent=c?'Day '+c.day+' · Trust '+c.shift.trust+'% · '+({complete:'Rent paid',failed:'Ended',settled:'Trade settled',trading:'Shop open'}[c.shift.phase]||c.shift.phase):({empty:'No saved campaign',invalid:'Unreadable or incompatible save',unavailable:'Storage unavailable'}[slot.status]);$('continue').disabled=!c;}
// Keepsakes are read-only here except explicit equip and confirmed clear.
function refreshProgress(){
  progress=progressStore.read();
  applyKeepsakes(document.documentElement,progress.record);
  document.querySelectorAll('.window use').forEach((use,i)=>use.setAttribute('href',windowPlantHrefs(progress.record)[i]));
  $('guide').querySelector('use').setAttribute('href',sprigHref(progress.record));
  const fresh=hasNewKeepsake();$('album-new').hidden=!fresh;
  $('progress').setAttribute('aria-label','Progress'+(fresh?', new keepsake':''));
}
function button(label,action){const b=document.createElement('button');b.textContent=label;b.onclick=action;return b;}
function paragraph(s,cls){const p=document.createElement('p');p.textContent=s;if(cls)p.className=cls;body.append(p);return p;}
const icons={training:'home-props.svg#handbook',progress:'home-props.svg#album',settings:'home-props.svg#radio'};
function illustration(href){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');const use=document.createElementNS(svg.namespaceURI,'use');use.setAttribute('href',href);svg.append(use);return svg;}
function open(id,title,render){trigger=$(id);panel.dataset.object=id;$('panel-art').querySelector('use').setAttribute('href',id==='guide'?sprigHref(progress.record):'assets/'+icons[id]);$('panel-title').textContent=title;body.replaceChildren();render();panel.showModal();}
function pager(names,current,choose){const nav=document.createElement('div');nav.className='choices pager';names.forEach((name,i)=>{const b=button(name,()=>{choose(i);body.querySelectorAll('.pager button')[i]?.focus();});b.setAttribute('aria-pressed',String(i===current));nav.append(b);});body.append(nav);}
function book(){
  body.replaceChildren();const grid=document.createElement('div');grid.className='choices';
  if(bookPage<2){for(const shift of TRAINING_SHIFTS.slice(bookPage*6,bookPage*6+6)){
    const n=progress.record.stars[String(shift.id)],b=button('Shift '+shift.id+' · '+shift.title,()=>go(String(shift.id)));
    const stars=document.createElement('span');stars.className='stars';stars.setAttribute('aria-hidden','true');stars.textContent=starText(n);b.append(stars);
    b.setAttribute('aria-label','Shift '+shift.id+' · '+shift.title+', '+starLabel(n));grid.append(b);}}
  else{const done=completions.read().done;for(const [id,label] of [['practice','Original practice'],['economy','Shop economy'],['economy-tight','Cash-short day'],['generated','Generated day']]){
    // Option C: completion ticks only, no stars or keepsakes for exploratory modes.
    const b=button(label,()=>go(id));b.dataset.completion=id;
    if(done.includes(id)){const tick=document.createElement('span');tick.className='tick';tick.setAttribute('aria-hidden','true');tick.textContent='✓ Done';const sr=document.createElement('span');sr.className='sr-only';sr.textContent=', completed';b.append(tick,sr);}
    grid.append(b);}}
  body.append(grid);pager(['Shifts 1–6','Shifts 7–12','Other practice'],bookPage,i=>{bookPage=i;book();});
}
function campaignPage(){
  refresh();if(!slot.campaign){paragraph($('slot-status').textContent);return;}
  const c=slot.campaign,s=campaignSummary(c),metrics=document.createElement('dl');metrics.className='album-metrics';
  for(const [label,value] of [['Day',c.day],['Days survived',s.daysSurvived],['Trust',c.shift.trust+'%'],['Completed',s.completed],['First attempt',s.firstAttemptCorrect+'/'+s.completed],['Happy / reassured',s.satisfied+' / '+s.reassured]]){const item=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;item.append(dt,dd);metrics.append(item);}
  body.append(metrics);if(c.shift.phase==='failed')paragraph('Campaign ended. Review your shop or start a new campaign.');
}
const progressNote=()=>progress.status==='invalid'?'Keepsakes couldn’t be read. Nothing new is saved until you clear them.':progress.status==='unavailable'?'Not saved · storage unavailable. Keepsakes last for this visit only.':'';
function starsPage(){
  const note=progressNote();if(note)paragraph(note,'progress-note');
  const grid=document.createElement('ul');grid.className='star-grid';
  for(const shift of TRAINING_SHIFTS){const n=progress.record.stars[String(shift.id)],li=document.createElement('li'),name=document.createElement('span'),stars=document.createElement('b');
    name.textContent='Shift '+shift.id;stars.textContent=starText(n);stars.setAttribute('aria-hidden','true');li.setAttribute('aria-label','Shift '+shift.id+', '+starLabel(n));li.append(name,stars);grid.append(li);}
  body.append(grid);
  if(progress.status==='ok'||progress.status==='invalid'){const clear=button('Clear stars and keepsakes',()=>{confirmingClear=true;album();body.querySelector('[data-clear-cancel]')?.focus();});clear.className='clear-progress';body.append(clear);}
}
function keepsakesPage(){
  const note=progressNote();if(note)paragraph(note,'progress-note');
  const grid=document.createElement('ul');grid.className='keepsake-grid';
  for(const k of KEEPSAKES){
    const li=document.createElement('li'),unlocked=progress.record.unlocks.includes(k.id),name=document.createElement('strong'),slotName=document.createElement('small');
    li.dataset.keepsake=k.id;li.dataset.state=unlocked?'unlocked':'locked';
    name.textContent=k.name;slotName.textContent=SLOT_NAMES[k.slot];slotName.className='slot-name';
    li.append(slotName,illustration(keepsakeArt(k.id)),name);
    if(unlocked){
      const on=progress.record.equipped[k.slot]===k.id,b=button(on?'Equipped':'Equip',()=>{
        const r=progressStore.update(record=>equip(record,k.slot,on?'default':k.id));
        if(r.status==='ok'||r.status==='unavailable')progress={...progress,...r};refreshProgress();album();body.querySelector('[data-keepsake="'+k.id+'"] button')?.focus();});
      b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',(on?'Unequip ':'Equip ')+k.name+', '+SLOT_NAMES[k.slot]);li.append(b);
    }else{const lock=document.createElement('p');lock.className='earn';lock.textContent='Locked · '+k.hint;li.setAttribute('aria-label',k.name+', '+SLOT_NAMES[k.slot]+', locked. '+k.earn+'.');lock.setAttribute('aria-hidden','true');li.append(lock);}
    grid.append(li);
  }
  body.append(grid);
}
function confirmClear(){
  paragraph('Clear all training stars and keepsakes on this device? Your campaign is not affected.');
  const row=document.createElement('div');row.className='choices';
  const cancel=button('Cancel',()=>{confirmingClear=false;album();body.querySelector('.clear-progress')?.focus();});cancel.dataset.clearCancel='';
  const clear=button('Clear',()=>{const r=progressStore.clear(progress);confirmingClear=false;refreshProgress();album();if(r.status==='conflict')paragraph('Keepsakes changed in another tab. Nothing was cleared.','progress-note');body.querySelector('.clear-progress')?.focus();});clear.dataset.clearConfirm='';
  row.append(cancel,clear);body.append(row);
}
function album(){
  body.replaceChildren();progress=progressStore.read();
  if(confirmingClear)confirmClear();else [campaignPage,starsPage,keepsakesPage][albumPage]();
  pager(['Campaign','Training stars','Keepsakes'],albumPage,i=>{albumPage=i;confirmingClear=false;album();});
}
$('continue').onclick=()=>{refresh();if(slot.campaign)go('resume');};$('new').onclick=()=>go('new');
$('training').onclick=()=>open('training','Shopkeeper’s handbook',()=>{bookPage=0;progress=progressStore.read();book();});
$('progress').onclick=()=>{clearNewKeepsake();refreshProgress();open('progress','Community album',()=>{albumPage=0;confirmingClear=false;album();});};
$('settings').onclick=()=>open('settings','Workshop radio',()=>{
  const controls=document.createElement('div');controls.className='radio-controls';const details=document.createElement('div'),status=document.createElement('p');status.className='radio-status';
  controls.append(illustration('assets/home-props.svg#radio'),details);body.append(controls);
  const soundButton=button('',()=>{const s=readSound(storage);if(writeSound(storage,{...s,on:!s.on})){draw();if(!s.on)sound.play(['key']);}else paragraph('Settings could not be saved.');});soundButton.className='sound-switch';
  const volumes=document.createElement('div');volumes.className='volume-keys';volumes.setAttribute('role','group');volumes.setAttribute('aria-label','Volume');
  for(const v of ['quiet','medium','clear']){const k=button(v[0].toUpperCase()+v.slice(1),()=>{const s=readSound(storage);if(writeSound(storage,{...s,volume:v})){draw();if(s.on)sound.play(['key']);}});k.className='volume-key';k.dataset.volume=v;volumes.append(k);}
  const b=button('',()=>{const next=readMotion(storage)==='reduced'?'system':'reduced';if(writeMotion(storage,next))draw();else paragraph('Settings could not be saved.');});b.className='motion-switch';
  function draw(){const s=readSound(storage),v=readMotion(storage);document.documentElement.dataset.motion=v;
    status.textContent=s.on?'Sound on · '+s.volume:'Radio is quiet.';soundButton.textContent='Sound: '+(s.on?'On':'Off');soundButton.setAttribute('aria-pressed',String(s.on));
    for(const k of volumes.children)k.setAttribute('aria-pressed',String(k.dataset.volume===s.volume));
    b.textContent='Reduce motion: '+(v==='reduced'?'On':'System');b.setAttribute('aria-pressed',String(v==='reduced'));syncSound();}
  const version=document.createElement('small');version.className='version';version.textContent=VERSION_LABEL;
  details.append(status,soundButton,volumes,b,version);draw();
  // PR18A: teachers can share a class code so a class gets the same campaign and shop days.
  const teacher=document.createElement('form');teacher.className='class-code';teacher.noValidate=true;
  const label=document.createElement('label'),input=document.createElement('input'),save=button('Save code',()=>{}),clear=button('Clear',()=>{}),note=document.createElement('p');
  label.textContent='Class code (teachers)';label.htmlFor='class-code';input.id='class-code';input.inputMode='numeric';input.maxLength=10;input.autocomplete='off';input.setAttribute('aria-describedby','class-code-note');
  save.type='submit';save.dataset.classSave='';clear.type='button';clear.dataset.classClear='';note.id='class-code-note';note.setAttribute('role','status');note.setAttribute('aria-live','polite');
  const show=(msg,bad=false)=>{const code=readClassCode(storage);note.textContent=msg||(code===null?'No code: every start is a fresh shop.':'Code '+code+': students get the same days.');note.dataset.state=bad?'error':'ok';if(bad)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');};
  input.value=readClassCode(storage)??'';input.addEventListener('input',()=>show());
  teacher.addEventListener('submit',e=>{e.preventDefault();if(parseClassCode(input.value)===null){show('Class code: 0–4294967295',true);input.focus();return;}if(writeClassCode(storage,input.value)){input.value=String(readClassCode(storage));show();}else show('Settings could not be saved.',true);});
  clear.onclick=()=>{clearClassCode(storage);input.value='';show();input.focus();};
  const row=document.createElement('div');row.className='class-row';row.append(input,save,clear);teacher.append(label,row,note);body.append(teacher);show();});
$('guide').onclick=()=>open('guide','Sprig’s guide',()=>{const steps=[['objects.svg#apple','Inspect goods and their condition.'],['home-props.svg#handbook','Consult the price guide.'],['home-props.svg#calculator','Calculate the fair amount.'],['home-props.svg#till','Confirm at the till, then ring the bell.'],['objects.svg#potplant','Check the ledger, rent and community plant.']];const list=document.createElement('ol');list.className='guide-steps';for(const [art,label] of steps){const li=document.createElement('li');li.append(illustration('assets/'+art),document.createTextNode(label));list.append(li);}body.append(list);const replay=button('Replay shop tour',()=>{resetTour(storage);replay.textContent='Shop tour will play next campaign day';replay.disabled=true;});replay.dataset.replayTour='';replay.className='replay-tour';body.append(replay);});
$('close').onclick=()=>panel.close();panel.addEventListener('close',()=>trigger?.focus());
window.addEventListener('pageshow',()=>{refresh();refreshProgress();});
function syncSound(){const s=readSound(storage);if(s.on)document.documentElement.dataset.sound=s.volume;else delete document.documentElement.dataset.sound;}
window.addEventListener('storage',e=>{refresh();if(e.key===SOUND_KEY||e.key===null)syncSound();if((e.key===COMPLETIONS_KEY||e.key===null)&&panel.open&&panel.dataset.object==='training'&&bookPage===2)book();if(e.key===PROGRESS_KEY||e.key===null){refreshProgress();if(panel.open&&panel.dataset.object==='progress'&&!confirmingClear)album();}});
document.documentElement.dataset.motion=readMotion(storage);syncSound();refresh();refreshProgress();
