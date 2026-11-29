import {VISITS} from './visits.js';
import {getPolicy,guideRules} from './pricing-policies.js';

const people=Object.fromEntries(VISITS.map(v=>[v.customer.id,v.customer]));
const expression={milo:'milo-thoughtful',jun:'jun-excited',nia:'nia-thoughtful',rafi:'rafi-proud'};
const rule=(id,label,page,direction,percent)=>Object.freeze({id,label,page,direction,percent});
const increase=(organic,heritage,pollinator)=>[
  rule('certified-organic','Certified organic','produce','increase',organic),
  rule('heritage-seeds','Heritage seeds','supplies','increase',heritage),
  rule('pollinator-mix','Pollinator mix','supplies','increase',pollinator)
];
const decrease=(insect,refurbished,freshness)=>[
  rule('insect-damage','Insect damage','produce','decrease',insect),
  rule('refurbished-equipment','Refurbished equipment','supplies','decrease',refurbished),
  rule('reduced-freshness','Reduced freshness','produce','decrease',freshness)
];
const GOODS={
  carrot:{name:'Carrot',art:'organic-carrot',stockKey:'carrot',policy:'certified-organic',detail:'Organic certification tag.'},
  apple:{name:'Apple',art:'organic-apple',stockKey:'apple',policy:'certified-organic',detail:'Organic certification tag.'},
  heritage:{name:'Seed pack',art:'heritage-seeds',stockKey:'seeds',policy:'heritage-seeds',detail:'Rare tomato variety.'},
  pollinator:{name:'Seed pack',art:'pollinator-seeds',stockKey:'seeds',policy:'pollinator-mix',detail:'Bee-friendly flower mix.'},
  damaged:{name:'Apple',art:'damaged-apple',stockKey:'apple',policy:'insect-damage',detail:'For compost only.'},
  spade:{name:'Spade',art:'repaired-spade',stockKey:'spade',policy:'refurbished-equipment',detail:'Metal sleeve and rivets.'},
  lettuce:{name:'Lettuce',art:'wilted-lettuce',stockKey:'lettuce',policy:'reduced-freshness',detail:'Drooping outer leaves.'}
};
function makeShift(id,skill,title,short,rules,rows){
  const visits=rows.map(([person,key,direction,baseCents,lines],i)=>{
    const good=GOODS[key],policy=rules.find(r=>r.id===good.policy);
    if(!policy)throw Error('Missing training rule for '+key);
    return Object.freeze({id:id+'-'+(i+1),shiftId:id,skill,customer:people[person],
      beats:Object.freeze(lines.map((line,j)=>Object.freeze({line,face:j===1?expression[person]:person}))),
      item:Object.freeze({...good,direction,baseCents,condition:policy.label,help:'Look for '+policy.label.toLowerCase()+' in the price guide.'})
    });
  });
  return Object.freeze({id,skill,title,short,rules:Object.freeze(rules),visits:Object.freeze(visits),training:true});
}
export const TRAINING_SHIFTS=Object.freeze([
 makeShift('1',1,'Simple increases','Simple +',increase('20','25','10'),[
  ['rafi','carrot','buy',200,['Fresh from my plot!','It has the organic tag.','Could you buy this carrot?']],
  ['jun','heritage','sell',600,['I need tomato seeds.','The heritage ones, please.','How much for a packet?']],
  ['milo','apple','buy',400,['Morning! I picked an apple.','It’s certified organic.','Would you buy it?']],
  ['nia','pollinator','sell',800,['Our workshop needs flowers.','I like that pollinator mix.','How much is a packet?']],
  ['jun','heritage','buy',800,['I saved some tomato seeds.','They’re a heritage variety.','Would you take a packet?']],
  ['rafi','pollinator','sell',300,['The bees need more flowers.','That pollinator mix looks good.','May I buy a packet?']]
 ]),
 makeShift('2',2,'Simple decreases','Simple −',decrease('50','10','30'),[
  ['milo','damaged','buy',500,['Morning! Would you take this apple?','A little fellow got to it first.','It’ll still make lovely compost.']],
  ['nia','spade','buy',2000,['I fixed this old spade.','See the new rivets?','Could you take it for resale?']],
  ['jun','lettuce','sell',600,['I’d like that lettuce.','The leaves look a bit wilted.','How much is it today?']],
  ['rafi','damaged','buy',350,['I found another apple.','A worm left its mark.','It’s fine for compost.']],
  ['milo','spade','sell',3000,['I need a garden spade.','The repaired one will do.','How much do I owe you?']],
  ['rafi','lettuce','buy',400,['This lettuce is a bit tired.','The outer leaves are wilted.','Would you take it?']]
 ]),
 makeShift('3',3,'Harder increases','Harder +',increase('17.5','12.5','8'),[
  ['rafi','carrot','buy',240,['Just pulled this carrot.','It has our organic seal.','Could you buy it?']],
  ['jun','heritage','sell',880,['I need more tomato seeds.','The heritage packet, please.','What’s today’s price?']],
  ['nia','apple','sell',800,['An apple for my break?','That organic one looks lovely.','How much is it?']],
  ['milo','pollinator','buy',1250,['I saved flower seeds.','They’re a pollinator mix.','Would you buy the packet?']],
  ['jun','heritage','buy',1440,['I brought special tomato seeds.','This is a heritage variety.','Can I sell you a packet?']],
  ['rafi','pollinator','sell',375,['More blooms for the allotment.','I’ll try the pollinator mix.','How much for a packet?']]
 ]),
 makeShift('4',4,'Harder decreases','Harder −',decrease('12','17.5','7.5'),[
  ['milo','damaged','buy',625,['An apple from the orchard.','A tiny insect made a hole.','Could you buy it for compost?']],
  ['nia','spade','buy',2400,['Here’s a repaired spade.','The handle has new rivets.','Would you take it?']],
  ['jun','lettuce','sell',480,['I’d like the lettuce.','Its outer leaves are drooping.','What do I pay?']],
  ['rafi','damaged','buy',1350,['I brought an orchard apple.','It has insect damage.','Could you buy it?']],
  ['milo','spade','sell',3600,['I need a sturdy spade.','The refurbished one will do.','What’s the price?']],
  ['rafi','lettuce','buy',760,['This lettuce is less fresh.','The leaves are wilting.','Would you buy it?']]
 ])
]);
const PRACTICE=Object.freeze({id:'practice',title:'Practice shift',short:'Practice',training:false,visits:VISITS});
export const SHIFTS=Object.freeze([PRACTICE,...TRAINING_SHIFTS]);
export function getShift(id='practice'){
  const shift=SHIFTS.find(s=>s.id===id);
  if(!shift)throw new RangeError('Unknown shift: '+String(id));
  return shift;
}
export function getVisitPolicy(visit){
  if(!visit.shiftId)return getPolicy(visit.item.policy);
  const shift=getShift(visit.shiftId);
  if(!shift.training||shift.skill!==visit.skill)throw new RangeError('Visit/shift skill mismatch');
  const policy=shift.rules.find(r=>r.id===visit.item.policy);
  if(!policy)throw new RangeError('Policy unavailable in this shift');
  return policy;
}
export function rulesForShift(id){
  const shift=getShift(id);
  if(!shift.training)return guideRules();
  return Object.fromEntries(['produce','supplies'].map(page=>[page,shift.rules.filter(p=>p.page===page).map(p=>[p.label,(p.direction==='increase'?'+':'−')+p.percent+'%',p.direction==='increase'?'up':'down'])]));
}
