import test from 'node:test';import assert from 'node:assert/strict';
import {SOUND_KEY,VOLUMES,CUES,parseSound,encodeSound,readSound,writeSound,cuesFor,createLimiter,createSoundPlayer} from '../sound.js';
import {COMPLETIONS_KEY,COMPLETION_IDS,completionFor,decodeCompletions,encodeCompletions,localCompletions} from '../completions.js';
import {PROGRESS_KEY} from '../progress.js';
import {SAVE_KEY} from '../campaign-save.js';
import {readFileSync} from 'node:fs';
const memory=(init={})=>{const m=new Map(Object.entries(init));return {m,storage:()=>({getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)})};};

test('sound setting: strict, off by default, fails safe',()=>{
  assert.deepEqual(parseSound(null),{on:false,volume:'medium'});
  for(const bad of ['on','ON:quiet','on:loud','on:quiet ','{"on":true}',1,undefined,'off:medium:x'])assert.equal(parseSound(bad).on,false,String(bad));
  assert.deepEqual(parseSound('on:clear'),{on:true,volume:'clear'});
  assert.equal(encodeSound({on:true,volume:'quiet'}),'on:quiet');
  assert.throws(()=>encodeSound({on:'yes',volume:'quiet'}));assert.throws(()=>encodeSound({on:true,volume:'max'}));
  const {m,storage}=memory();assert.equal(readSound(storage).on,false);
  assert.equal(writeSound(storage,{on:true,volume:'quiet'}),true);assert.equal(m.get(SOUND_KEY),'on:quiet');
  assert.equal(readSound(()=>{throw new Error('blocked');}).on,false);
  assert.equal(writeSound(()=>({setItem(){throw new DOMException('quota');}}),{on:true,volume:'quiet'}),false);
  assert.deepEqual(Object.keys(VOLUMES),['quiet','medium','clear']);
});

test('cue mapping: RECORD never sounds like cash; nothing reveals an answer before confirm',()=>{
  assert.deepEqual(cuesFor({type:'confirm'}),['confirm']);
  for(const d of ['buy','sell','return'])assert.deepEqual(cuesFor({type:'correct',direction:d}),['correct','coin']);
  assert.deepEqual(cuesFor({type:'correct',direction:'record'}),['correct','paper']);
  assert.deepEqual(cuesFor({type:'incorrect'}),['mistake']);
  assert.deepEqual(cuesFor({type:'invalid'}),[],'invalid input is not a mistake');
  assert.deepEqual(cuesFor({type:'typing'}),[],'typing in the till plays nothing');
  assert.deepEqual(cuesFor({type:'next'}),['bell']);
  assert.deepEqual(cuesFor({type:'band',from:'healthy',to:'thriving',up:true}),['plant-up']);
  assert.deepEqual(cuesFor({type:'band',from:'healthy',to:'struggling',up:false}),['plant-down']);
  assert.deepEqual(cuesFor({type:'band',from:'healthy',to:'healthy'}),[]);
  assert.deepEqual(cuesFor({type:'close',phase:'complete'}),['close']);assert.deepEqual(cuesFor({type:'close',phase:'failed'}),[]);
  assert.deepEqual(cuesFor({type:'keepsake'}),['keepsake']);assert.deepEqual(cuesFor({type:'key'}),['key']);
  for(const [name,tones] of Object.entries(CUES)){assert.ok(tones.length>0,name);for(const [f,s,d,w,g] of tones){assert.ok(f>20&&f<20000&&s>=0&&d>0&&d<=.5&&g>0&&g<=1,name);assert.ok(['sine','triangle','square','sawtooth'].includes(w));}}
  // Every cue has a distinct opening tone so recordings map back to cue names.
  assert.equal(new Set(Object.values(CUES).map(t=>t[0][0]+t[0][3])).size,Object.keys(CUES).length);
  // The buzzer-free promise: mistakes are low, soft and short.
  assert.ok(CUES.mistake.every(([f,,d,w,g])=>f<300&&d<=.2&&w!=='square'&&g<=.5));
});

test('rate limiter drops rapid repeats and bursts, then recovers',()=>{
  const allow=createLimiter();
  assert.equal(allow('key',0),true);assert.equal(allow('key',50),false);assert.equal(allow('key',90),true);
  const burst=createLimiter();let ok=0;for(let i=0;i<10;i++)if(burst('c'+i,i))ok++;assert.equal(ok,5);
  assert.equal(burst('late',500),true);
});

test('player: silent when off, hidden or without Web Audio; plays in order when on',()=>{
  const log=[];
  const fake=()=>({state:'running',currentTime:0,destination:{},
    createGain(){log.push('bus');return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};},
    createOscillator(){return {type:'',frequency:{setValueAtTime(f){log.push(f);}},connect(){},start(){},stop(){}};}});
  const {storage}=memory();let hidden=false,t=0;
  const player=createSoundPlayer({storage,audio:fake,now:()=>t+=200,hidden:()=>hidden});
  assert.deepEqual(player.event({type:'confirm'}),[]);assert.equal(log.length,0,'off by default');
  writeSound(storage,{on:true,volume:'quiet'});
  assert.deepEqual(player.event({type:'correct',direction:'record'}),['correct','paper']);
  assert.ok(!log.includes(CUES.coin[0][0]),'record-only never plays the coin');
  hidden=true;assert.deepEqual(player.event({type:'next'}),[]);hidden=false;
  assert.deepEqual(player.event({type:'next'}),['bell']);
  const none=createSoundPlayer({storage,audio:()=>null,hidden:()=>false});assert.deepEqual(none.event({type:'confirm'}),[]);
  const broken=createSoundPlayer({storage,audio:()=>{throw new Error('no audio');},hidden:()=>false});assert.deepEqual(broken.event({type:'confirm'}),[]);
});

test('completion ticks: rules, strict decode, monotonic and independent storage',()=>{
  assert.equal(completionFor({shiftId:'practice',phase:'complete'}),'practice');
  assert.equal(completionFor({shiftId:'economy',phase:'complete'}),'economy');
  assert.equal(completionFor({shiftId:'economy-tight',phase:'failed',failureReason:'rent'}),'economy-tight');
  assert.equal(completionFor({shiftId:'economy-tight',phase:'failed',failureReason:'trust'}),null);
  assert.equal(completionFor({shiftId:'generated',phase:'failed',failureReason:'rent'}),null);
  assert.equal(completionFor({shiftId:'generated',phase:'complete'}),'generated');
  assert.equal(completionFor({shiftId:'generated',phase:'complete',campaign:true}),null,'campaign days are not exploratory');
  assert.equal(completionFor({shiftId:'3',phase:'complete'}),null,'training shifts use stars');
  assert.deepEqual(decodeCompletions(encodeCompletions(['generated','practice'])),['practice','generated']);
  for(const bad of ['x','null','[]','{"schema":1}','{"schema":2,"done":[]}','{"schema":1,"done":["gold"]}','{"schema":1,"done":["economy","practice"]}','{"schema":1,"done":["practice","practice"]}','{"schema":1,"done":[],"x":1}'])assert.throws(()=>decodeCompletions(bad),bad);
  const {m,storage}=memory({[SAVE_KEY]:'campaign-bytes',[PROGRESS_KEY]:'progress-bytes'});const c=localCompletions(storage);
  assert.equal(c.read().status,'empty');
  assert.deepEqual(c.record('economy').done,['economy']);assert.deepEqual(c.record('practice').done,['practice','economy']);
  assert.deepEqual(c.record('practice').done,['practice','economy']);assert.equal(c.record('nope').status,'ok');
  assert.equal(m.get(SAVE_KEY),'campaign-bytes');assert.equal(m.get(PROGRESS_KEY),'progress-bytes');
  m.set(COMPLETIONS_KEY,'broken');assert.equal(c.record('generated').status,'invalid');assert.equal(m.get(COMPLETIONS_KEY),'broken');
  assert.equal(localCompletions(()=>{throw new Error('blocked');}).record('practice').status,'unavailable');
  assert.deepEqual(COMPLETION_IDS,['practice','economy','economy-tight','generated']);
});

test('engine modules stay independent of audio and completion ticks',()=>{
  for(const f of ['transactions.js','economy.js','campaign.js','campaign-save.js','community.js','percentage-engine.js','inventory.js','customer-generator.js','progress.js'])
    assert.doesNotMatch(readFileSync(new URL('../'+f,import.meta.url),'utf8'),/sound\.js|completions\.js|AudioContext/,f);
});
