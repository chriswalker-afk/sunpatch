import {getVisitPolicy,getVisitPolicies,effectiveSkill} from './training-shifts.js';
import {problemForVisit,documentView} from './visit-pricing.js';
import {solveProblem,parseMoneyInput,formatMoney} from './percentage-engine.js';

// A small pure tutorial state machine. It observes gameplay; it cannot settle
// a trade, edit a price, or require the learner to follow a particular method.
export function createTutorial(index=0,enabled=false){
  return {enabled,level:Math.min(index,3),step:enabled&&index<2?'inspect':'offer',full:false,attempted:false,paused:false};
}
export function tutorialEvent(state,event,visit){
  if(event.type==='visit')return visit.skill===12?createTutorial(3,false):createTutorial(event.index,state.enabled);
  if(event.type==='replay')return createTutorial();
  if(event.type==='start')return {...state,enabled:true,step:'inspect',full:state.level>=2,attempted:false,paused:false};
  if(event.type==='pause')return {...state,enabled:false,step:'offer',full:false,attempted:false,paused:true};
  if(event.type==='settled')return {...state,step:state.enabled?'success':'offer'};
  if(event.type==='failed'||event.type==='complete')return {...state,step:'finished'};
  if(!state.enabled)return state;
  const policy=getVisitPolicy(visit);
  if(event.type==='mistake')return {...state,step:'correct',attempted:false};
  if(state.step==='inspect'&&event.type==='inspect')return {...state,step:'guide'};
  if(state.step==='guide'&&event.type==='guide'&&event.page===policy.page)return {...state,step:'multiplier'};
  if(state.step==='multiplier'&&event.type==='calculate')return {...state,step:'calculator',attempted:false};
  if(['multiplier','calculator'].includes(state.step)&&event.type==='equals'){
    const parsed=parseMoneyInput(event.display);
    if(!event.error&&!event.approx&&parsed.ok&&parsed.cents===solveProblem(problemForVisit(visit)).answerCents)return {...state,step:'till',attempted:false};
    return {...state,step:'calculator',attempted:true};
  }
  // Mental or written calculation is equally valid.
  if(['multiplier','calculator'].includes(state.step)&&event.type==='mental')return {...state,step:'till'};
  return state;
}
export function tutorialView(state,visit,phase='trading'){
  const item=visit.item, policies=getVisitPolicies(visit), policy=policies[0], p=policy.percent;
  const successive=policies.length>1;
  const guided=state.level===0||state.full;
  const solution=solveProblem(problemForVisit(visit));
  // Current visit fixtures have finite decimal multipliers. Extract the exact
  // text from the engine rather than reproducing the percentage formula.
  const multipliers=solution.steps.filter(x=>x.kind==='multiplier').map(x=>x.equation.split('multiplier = ')[1]);
  const multiplier=multipliers[0];
  const doc=documentView(visit),skill=effectiveSkill(visit);
  const calcBase=doc?'':formatMoney(item.baseCents).slice(1).replace(/\.00$/,'');
  const increase=policy.direction==='increase';
  const level=['Walkthrough','Your turn','A little help','Independent'][state.level];
  const view=(target,tag,line,action,label,formula='')=>({target,tag,line,action,label,formula,level});
  if(phase==='complete'||phase==='failed'||state.step==='finished')return view(null,'Sprig','Ring the bell for a fresh shift.',null,null);
  if(phase==='settled'||state.step==='success')return view(state.enabled?'bell':null,'Ring bell','Trade done! Ring the bell.',null,null);
  if(state.step==='offer'){
    const intro=visit.skill===12?'Read the clues. Choose your method.':state.level===0?'Hi! I’m Sprig. Want a guided first trade?':state.level===1?'Try this one. I can guide you again.':state.level===2?'Look at the condition. Which rule fits?':'Try this trade on your own.';
    return view(state.level===0&&!state.paused?'sprig':null,'Ask Sprig',intro,'start','Guide me');
  }
  if(state.step==='inspect')return view('item','Inspect',doc?'Read the document on the tray.':'Look at the '+item.name.toLowerCase()+'. Tap the tray.','inspect','Inspect');
  if(state.step==='guide')return view('policy','Price guide',doc?'Check the rate on the document.':successive?(guided?'Find both conditions in order.':'Which two rules fit?'):(guided?'Find “'+item.condition+'” in the guide.':'Which guide rule matches?'), 'guide','Open guide');
  if(state.step==='multiplier'){
    if(doc){
      const difference=skill<=9,inc=policy.direction==='increase';
      const divisor=difference?solution.steps.find(s=>s.kind==='recover-base').equation.split(' ÷ ')[1].split(' = ')[0]:multiplier;
      const line=difference?(guided?'The change is '+p+'% of the original price.':'What fraction of the original is the change?'):(guided?'The paid price is '+(inc?'more':'less')+' than 100%.':'What percentage of the original was paid?');
      const formula=guided?(difference?p+'% → '+divisor:solution.steps[0].equation.replace('; multiplier = ',' → ')):'';
      return view('sprig',difference?'Find the base':'Reverse price',line,'calculate','Calculate',formula);
    }
    if(successive){
      const formula=guided?policies.map((r,i)=>(r.direction==='increase'?'+':'−')+r.percent+'% → '+multipliers[i]).join(' · '):'';
      return view('sprig','Multipliers',guided?'Use 100% ± each rate. Never add the rates.':'Find a multiplier for each change.','calculate','Calculate',formula);
    }
    const line=guided?(increase?'Add '+p+'% to 100%. Divide by 100.':'Subtract '+p+'% from 100%. Divide by 100.'):(increase?'Find 100% + the increase. Convert to a decimal.':'Find the percentage left. Convert to a decimal.');
    const formula=guided?solution.steps[0].equation.replace('; multiplier = ',' → '):'';
    return view('sprig','Multiplier',line,'calculate','Calculate',formula);
  }
  if(state.step==='calculator'){
    if(doc){
      const difference=skill<=9,inc=policy.direction==='increase';
      const divisor=difference?solution.steps.find(s=>s.kind==='recover-base').equation.split(' ÷ ')[1].split(' = ')[0]:multiplier;
      const known=doc.givenValue.slice(1).replace(/\.00$/,'');
      const formula=guided?known+' ÷ '+divisor+(difference?(inc?' + ':' − ')+known:'')+' = ?':'';
      const line=state.attempted?'Not quite. Check the known amount.':difference?(guided?'Divide to find the base. Then '+(inc?'add':'subtract')+' the change.':'How do you recover the base, then the total?'):(guided?'Divide the paid price by its multiplier.':'How do you undo the change?');
      return view('calculator','Calculate',line,'focus-calc','Calculator',formula);
    }
    if(successive){
      const line=state.attempted?'Not quite. Use each multiplier in turn.':guided?'Each change uses the new price.':'How will you combine your multipliers?';
      return view('calculator','Calculate',line,'focus-calc','Calculator',guided?calcBase+' × '+multipliers.join(' × ')+' = ?':'');
    }
    const line=state.attempted?'Not quite. Clear and try again.':guided?'Use the calculator. Press =.':'Multiply the base price by your multiplier.';
    return view('calculator','Calculate',line,'focus-calc','Calculator',guided?calcBase+' × '+multiplier+' = ?':'');
  }
  if(state.step==='till')return view('till','Till',doc?.record?'Enter the original price. No payment.':item.direction==='buy'?'Enter what we pay. Press the tick.':item.direction==='return'?'Enter the refund. Press the tick.':'Enter what they pay. Press the tick.','focus-till','Use till');
  if(state.step==='correct')return view('till','Try again','Use my working. Correct the till price.','focus-till','Use till');
  return view(null,'Sprig',item.help,null,null);
}
