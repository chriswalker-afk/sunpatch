// PR17 audio: short original cues synthesised with Web Audio. Sound is never
// the only feedback, is off by default, and never reveals an answer early.
export const SOUND_KEY='sunpatch.sound.v1';
export const VOLUMES=Object.freeze({quiet:.22,medium:.45,clear:.8});
const DEFAULT=Object.freeze({on:false,volume:'medium'});
const PATTERN=/^(on|off):(quiet|medium|clear)$/;
export function parseSound(raw){
  const m=typeof raw==='string'&&raw.match(PATTERN);
  return m?Object.freeze({on:m[1]==='on',volume:m[2]}):DEFAULT;
}
export function encodeSound(s){
  if(typeof s?.on!=='boolean'||!Object.hasOwn(VOLUMES,s.volume))throw new RangeError('Invalid sound setting');
  return (s.on?'on':'off')+':'+s.volume;
}
export function readSound(storage){try{return parseSound(storage().getItem(SOUND_KEY));}catch{return DEFAULT;}}
export function writeSound(storage,s){try{storage().setItem(SOUND_KEY,encodeSound(s));return true;}catch{return false;}}
// Each tone: [frequency Hz, start s, duration s, waveform, relative gain].
export const CUES=Object.freeze({
  confirm:[[180,0,.05,'triangle',.5],[120,.012,.04,'square',.12]],
  coin:[[1568,0,.09,'triangle',.45],[2093,.07,.16,'triangle',.4]],
  paper:[[420,0,.07,'sawtooth',.06],[300,.05,.09,'sawtooth',.05]],
  correct:[[523.25,0,.12,'sine',.5],[659.25,.1,.18,'sine',.5]],
  mistake:[[196,0,.16,'triangle',.45],[174.6,.12,.2,'triangle',.35]],
  bell:[[880,0,.35,'sine',.35],[1320,0,.25,'sine',.12]],
  'plant-up':[[587.3,0,.14,'sine',.35],[880,.12,.2,'sine',.3]],
  'plant-down':[[293.7,0,.22,'sine',.3]],
  keepsake:[[1046.5,0,.1,'sine',.35],[1318.5,.08,.1,'sine',.35],[1568,.16,.22,'sine',.35]],
  close:[[262,0,.08,'square',.12],[330,.08,.08,'square',.12],[392,.16,.22,'triangle',.35]],
  key:[[2400,0,.018,'square',.04]]
});
// Pure mapping from game events to cues; RECORD never sounds like cash.
export function cuesFor(event){
  switch(event?.type){
    case 'confirm':return ['confirm'];
    case 'correct':return event.direction==='record'?['correct','paper']:['buy','sell','return'].includes(event.direction)?['correct','coin']:['correct'];
    case 'incorrect':return ['mistake'];
    case 'next':return ['bell'];
    case 'band':return event.to===event.from?[]:[event.up?'plant-up':'plant-down'];
    case 'keepsake':return ['keepsake'];
    case 'close':return event.phase==='complete'?['close']:[];
    case 'key':return ['key'];
    default:return [];
  }
}
// The same cue within 80 ms, or more than five cues in 400 ms, is dropped.
export function createLimiter({gap=80,window=400,max=5}={}){
  const last=new Map();let recent=[];
  return function allow(cue,now){
    recent=recent.filter(t=>now-t<window);
    if(recent.length>=max||(last.has(cue)&&now-last.get(cue)<gap))return false;
    last.set(cue,now);recent.push(now);return true;
  };
}
export function createSoundPlayer({storage,audio=()=>{const C=globalThis.AudioContext||globalThis.webkitAudioContext;return C?new C():null;},now=()=>performance.now(),hidden=()=>document.visibilityState==='hidden'}={}){
  let ctx=null,failed=false;const allow=createLimiter();
  function context(){
    if(failed)return null;
    try{ctx=ctx||audio();if(!ctx){failed=true;return null;}if(ctx.state==='suspended')ctx.resume?.().catch(()=>{});return ctx;}
    catch{failed=true;return null;}
  }
  function tone(c,bus,[freq,start,dur,type,gain],at){
    const osc=c.createOscillator(),env=c.createGain(),t=at+start;
    osc.type=type;osc.frequency.setValueAtTime(freq,t);
    env.gain.setValueAtTime(0.0001,t);env.gain.exponentialRampToValueAtTime(Math.max(gain,0.0002),t+.008);env.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    osc.connect(env);env.connect(bus);osc.start(t);osc.stop(t+dur+.02);
  }
  // Play cues in order, spaced so a confirm, result and cash cue read as one beat.
  function play(names){
    const s=readSound(storage);
    if(!s.on||hidden())return [];
    const c=context();if(!c)return [];
    const played=[];let offset=0;
    try{
      for(const name of names){
        if(!CUES[name]||!allow(name,now()+offset*1000))continue;
        const bus=c.createGain();bus.gain.setValueAtTime(VOLUMES[s.volume],c.currentTime);bus.connect(c.destination);
        for(const t of CUES[name])tone(c,bus,t,c.currentTime+offset);
        played.push(name);offset+=.11;
      }
    }catch{failed=true;}
    return played;
  }
  return {play,event:e=>play(cuesFor(e))};
}
