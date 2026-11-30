import {ECONOMY_SHIFTS,ECONOMY_RULES} from './economy-demo.js';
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
// Successive rules are fictional shift-local policies, applied in the order
// shown on the item ticket. A pair stays on one guide page for this milestone.
const pairRules=(a,b,c,d)=>[
  rule(...a),rule(...b),rule(...c),rule(...d)
];
const GOODS={
  localApple:{name:'Apple',art:'local-organic-apple',stockKey:'apple',policies:['organic','local'],detail:'Seal and farm tag.'},
  handSeeds:{name:'Seed pack',art:'handpacked-heritage',stockKey:'seeds',policies:['heritage','handpacked'],detail:'Variety badge, tied packet.'},
  bruisedApple:{name:'Apple',art:'bruised-damaged-apple',stockKey:'apple',policies:['insect','bruise'],detail:'Worm hole and bruise.'},
  scratchedSpade:{name:'Spade',art:'scratched-repaired-spade',stockKey:'spade',policies:['refurbished','scratch'],detail:'Rivets and blade scratches.'},
  organicBruise:{name:'Apple',art:'organic-bruised-apple',stockKey:'apple',policies:['organic','bruise'],detail:'Organic seal and bruise.'},
  tornHeritage:{name:'Seed pack',art:'torn-heritage-seeds',stockKey:'seeds',policies:['torn','heritage'],detail:'Torn corner, variety badge.'},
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
    const good=GOODS[key],ids=good.policies||[good.policy];
    const policies=ids.map(id=>rules.find(r=>r.id===id));
    if(policies.some(p=>!p)||new Set(ids).size!==ids.length)throw Error('Missing or duplicate training rule for '+key);
    const condition=policies.map(p=>p.label).join(' → ');
    return Object.freeze({id:id+'-'+(i+1),shiftId:id,skill,customer:people[person],
      beats:Object.freeze(lines.map((line,j)=>Object.freeze({line,face:j===1?expression[person]:person}))),
      item:Object.freeze({...good,policy:ids[0],...(ids.length>1?{policies:Object.freeze([...ids])}:{}),direction,baseCents,condition,help:ids.length>1?'Apply each condition to the new price.':'Look for '+condition.toLowerCase()+' in the price guide.'})
    });
  });
  return Object.freeze({id,skill,title,short,rules:Object.freeze(rules),visits:Object.freeze(visits),training:true});
}
// Inverse fixtures carry only the amount printed on the document.
// No original price or solved answer is stored.
const DOC_GOODS={
  organicBox:{name:'Produce box',stockKey:'apple',policy:'organic',detail:'Organic produce order.'},
  heritageOrder:{name:'Seed order',stockKey:'seeds',policy:'heritage',detail:'Heritage seed order.'},
  bruisedBox:{name:'Produce box',stockKey:'apple',policy:'bruise',detail:'Bruised produce for processing.'},
  spadeOrder:{name:'Spade order',stockKey:'spade',policy:'refurbished-equipment',detail:'Refurbished garden tools.'}
};
const organicRule=rule('organic','Organic','produce','increase','20');
const heritageRule=rule('heritage','Heritage','supplies','increase','25');
const bruiseRule=rule('bruise','Bruised','produce','decrease','20');
const spadeRule=rule('refurbished-equipment','Refurbished equipment','supplies','decrease','15');
export function effectiveSkill(visit){return visit.skill===12?visit.underlyingSkill:visit.skill;}
function makeAdvancedShift(id,skill,title,short,rules,rows){
  const visits=rows.map(([person,key,direction,knownCents,lines,underlying],index)=>{
    const k=skill===12?underlying:skill;
    const inverse=k>=8,good=(inverse?DOC_GOODS:GOODS)[key];
    const ids=good.policies||[good.policy],policies=ids.map(p=>rules.find(r=>r.id===p));
    if(policies.some(p=>!p))throw Error('Missing rule for '+key);
    const condition=policies.map(p=>p.label).join(' → ');
    const item={...good,policy:ids[0],direction,condition,help:'Read the clues before choosing a calculation.'};
    if(ids.length>1)item.policies=Object.freeze([...ids]);
    if(inverse){
      item.art=k<=9?'training-invoice':'training-receipt';
      item.document=Object.freeze(k<=9?{changeCents:knownCents}:{finalCents:knownCents});
    }else item.baseCents=knownCents;
    return Object.freeze({id:id+'-'+(index+1),shiftId:id,skill,...(skill===12?{underlyingSkill:k}:{}),customer:people[person],beats:Object.freeze(lines.map((line,j)=>Object.freeze({line,face:j===1?expression[person]:person}))),item:Object.freeze(item)});
  });
  return Object.freeze({id,skill,title,short,rules:Object.freeze([...rules]),visits:Object.freeze(visits),training:true});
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
 ]),
 makeShift('5',5,'Successive increases','Two +',pairRules(
  ['organic','Organic','produce','increase','10'],['local','Local harvest','produce','increase','20'],
  ['heritage','Heritage','supplies','increase','15'],['handpacked','Hand-packed','supplies','increase','25']),[
  ['rafi','localApple','buy',500,['From our local orchard!','Organic and local.','Could you buy it?']],
  ['jun','handSeeds','sell',800,['Those tomato seeds, please.','Heritage, packed by hand.','What do I owe?']],
  ['milo','localApple','buy',400,['Fresh from our plot.','See the two tags?','Would you buy it?']],
  ['nia','handSeeds','buy',1600,['I saved these seeds.','Heritage, hand-packed.','Can you take them?']],
  ['jun','localApple','sell',750,['That local apple, please.','The organic one.','How much?']],
  ['rafi','handSeeds','sell',2400,['Seeds for our garden.','Hand-packed heritage.','What’s the price?']]
 ]),
 makeShift('6',6,'Successive decreases','Two −',pairRules(
  ['insect','Insect damage','produce','decrease','10'],['bruise','Bruised','produce','decrease','20'],
  ['refurbished','Refurbished','supplies','decrease','15'],['scratch','Scratched','supplies','decrease','25']),[
  ['milo','bruisedApple','buy',500,['A windfall apple.','A worm hole and bruise.','For compost?']],
  ['nia','scratchedSpade','buy',2000,['I repaired this spade.','The blade has scratches.','Would you take it?']],
  ['rafi','bruisedApple','sell',1000,['For my compost heap.','Bruised and nibbled.','How much?']],
  ['jun','scratchedSpade','sell',3200,['I need a sturdy spade.','Repaired and scratched.','What do I owe?']],
  ['rafi','bruisedApple','buy',750,['Another windfall.','Bruised, with a worm hole.','Can you use it?']],
  ['milo','scratchedSpade','sell',4000,['That old spade will do.','Rivets and scratches.','What’s the price?']]
 ]),
 makeShift('7',7,'Mixed successive changes','Mixed ±',pairRules(
  ['organic','Organic','produce','increase','20'],['bruise','Bruised','produce','decrease','10'],
  ['torn','Torn packet','supplies','decrease','20'],['heritage','Heritage','supplies','increase','15']),[
  ['rafi','organicBruise','buy',500,['An organic apple.','A small bruise, though.','Would you buy it?']],
  ['jun','tornHeritage','sell',1000,['Those heritage seeds.','The packet is torn.','What do I owe?']],
  ['milo','organicBruise','buy',750,['From our organic plot.','It got a little bruised.','Can you take it?']],
  ['nia','tornHeritage','buy',2000,['I saved heritage seeds.','The corner tore.','Would you buy them?']],
  ['jun','organicBruise','sell',400,['That organic apple.','I don’t mind the bruise.','How much?']],
  ['rafi','tornHeritage','sell',1500,['Seeds for our plot.','Torn heritage packet.','What’s the price?']]
 ]),
 makeAdvancedShift('8',8,'Find final from a premium','Premium ?', [organicRule,heritageRule],[
  ['rafi','organicBox','buy',600,['Our organic harvest.','The invoice lists the premium.','What’s the total due?']],
  ['jun','heritageOrder','sell',700,['A seed order for the greenhouse.','The premium is on the invoice.','How much do I pay?']],
  ['milo','organicBox','buy',440,['I brought a produce box.','The original price got rubbed off.','Can you total the invoice?']],
  ['nia','heritageOrder','buy',950,['Seeds from our workshop garden.','I noted the heritage premium.','Could you settle the invoice?']],
  ['jun','organicBox','sell',360,['A produce box, please.','Here’s the order slip.','What do I owe?']],
  ['rafi','heritageOrder','sell',1200,['Seeds for our allotment.','Only the premium is written down.','Could you find the total?']]
 ]),
 makeAdvancedShift('9',9,'Find final from a discount','Discount ?', [bruiseRule,spadeRule],[
  ['milo','bruisedBox','buy',800,['A box for processing.','I marked the discount on this slip.','What’s the total due?']],
  ['nia','spadeOrder','buy',600,['Tools from the repair workshop.','The discount is on the invoice.','Could you settle it?']],
  ['rafi','bruisedBox','sell',550,['Produce for the compost project.','The original price is missing.','What do I pay?']],
  ['jun','spadeOrder','sell',900,['Tools for the greenhouse.','Here’s the discounted order.','How much do I owe?']],
  ['rafi','bruisedBox','buy',320,['A little bruised, for processing.','The slip has the discount.','Would you total it?']],
  ['milo','spadeOrder','sell',450,['I ordered the repaired tools.','Only the discount is written here.','Could you find the total?']]
 ]),
 makeAdvancedShift('10',10,'Original before an increase','Original +', [organicRule,heritageRule],[
  ['rafi','organicBox','record',3600,['I found an old receipt.','Our organic premium is listed.','Record the original price?']],
  ['jun','heritageOrder','record',4375,['The seed order receipt.','I’m updating our records.','What was the original price?']],
  ['milo','organicBox','record',2640,['A receipt for the harvest.','The total includes our premium.','Could you restore the base price?']],
  ['nia','heritageOrder','record',4750,['The workshop is filing receipts.','This one has a missing price.','Record the original, please.']],
  ['jun','organicBox','record',2160,['Our greenhouse accounts.','The organic price is here.','What was it before the premium?']],
  ['rafi','heritageOrder','record',6250,['A receipt from last week.','I need the unadjusted price.','Can you record it?']]
 ]),
 makeAdvancedShift('11',11,'Original before a decrease','Original −', [bruiseRule,spadeRule],[
  ['milo','bruisedBox','record',3200,['An old receipt for processing.','The discount is on the receipt.','What was the original price?']],
  ['nia','spadeOrder','record',4590,['The repair workshop accounts.','This receipt shows what was paid.','Record the original price?']],
  ['rafi','bruisedBox','record',2200,['I’m sorting our receipts.','The discounted total is intact.','Can you restore the base price?']],
  ['jun','spadeOrder','record',5100,['A receipt for our garden tools.','The original price is missing.','Could you record it?']],
  ['rafi','bruisedBox','record',1280,['Our project’s receipt.','Only the reduced price survived.','What was it before the discount?']],
  ['milo','spadeOrder','record',2550,['I’m tidying the accounts.','Here’s the old tool receipt.','Record the original, please.']]
 ]),
 makeAdvancedShift('12',12,'Mixed community orders','Mixed', [organicRule,heritageRule,bruiseRule,rule('refurbished-equipment','Refurbished equipment','supplies','decrease','17.5')],[
  ['nia','spade','buy',2400,['I repaired this spade.','See the metal sleeve?','Would you buy it?'],4],
  ['rafi','organicBruise','buy',1250,['An organic apple.','A small bruise, though.','Would you buy it?'],7],
  ['jun','heritageOrder','sell',700,['Seeds for the greenhouse.','The invoice has the premium.','What’s the total due?'],8],
  ['milo','bruisedBox','buy',540,['A produce box for processing.','Only the discount is on the slip.','Could you settle it?'],9],
  ['rafi','organicBox','record',3960,['Our allotment accounts.','This receipt includes the premium.','Record the original price?'],10],
  ['nia','spadeOrder','record',3465,['A receipt for repaired tools.','The original price is missing.','Could you record it?'],11]
 ])
]);
const PRACTICE=Object.freeze({id:'practice',title:'Practice shift',short:'Practice',training:false,visits:VISITS});
export const SHIFTS=Object.freeze([PRACTICE,...TRAINING_SHIFTS]);
export function getShift(id='practice'){
  const shift=[...SHIFTS,...ECONOMY_SHIFTS].find(s=>s.id===id);
  if(!shift)throw new RangeError('Unknown shift: '+String(id));
  return shift;
}
export function getVisitPolicies(visit){
  if(visit.generated&&visit.economy){
    const rules=visit.economyPolicies,skill=effectiveSkill(visit);
    if(!Array.isArray(rules)||rules.length!==(skill>=5&&skill<=7?2:1)||new Set(rules.map(r=>r.id)).size!==rules.length||new Set(rules.map(r=>r.page)).size!==1||rules.some(r=>!['produce','supplies'].includes(r.page)||typeof r.label!=='string'||!r.label))throw new RangeError('Invalid generated pricing policies');
    return rules;
  }
  if(visit.economy&&visit.economyPolicy)return [visit.economyPolicy];
  if(!visit.shiftId)return [getPolicy(visit.item.policy)];
  const shift=getShift(visit.shiftId);
  if(!shift.training||shift.skill!==visit.skill)throw new RangeError('Visit/shift skill mismatch');
  const ids=visit.item.policies||[visit.item.policy];
  const skill=effectiveSkill(visit);
  if(!Number.isInteger(skill)||skill<1||skill>11)throw new RangeError('Invalid underlying skill');
  if(!Array.isArray(ids)||ids.length!==(skill>=5&&skill<=7?2:1)||new Set(ids).size!==ids.length)throw new RangeError('Invalid ordered condition list');
  const policies=ids.map(id=>shift.rules.find(r=>r.id===id));
  if(policies.some(p=>!p))throw new RangeError('Policy unavailable in this shift');
  if(new Set(policies.map(p=>p.page)).size!==1)throw new RangeError('Condition pair must share a guide page');
  return policies;
}
// Compatibility for the single-condition practice/tutorial callers.
export function getVisitPolicy(visit){return getVisitPolicies(visit)[0];}
export function rulesForShift(id,visit){
  if(id==='generated'){
    const rules=getVisitPolicies(visit);
    return Object.fromEntries(['produce','supplies'].map(page=>[page,rules.filter(p=>p.page===page).map(p=>[p.label,(p.direction==='increase'?'+':'−')+p.percent+'%',p.direction==='increase'?'up':'down'])]));
  }
  const shift=getShift(id);
  if(shift.economy){const rules={produce:guideRules().produce.filter(x=>x[0]==='Insect damage'),supplies:guideRules().supplies.filter(x=>x[0]==='Refurbished equipment')};for(const p of ECONOMY_RULES)rules[p.page].push([p.label,(p.direction==='increase'?'+':'−')+p.percent+'%',p.direction==='increase'?'up':'down']);return rules;}
  if(!shift.training)return guideRules();
  return Object.fromEntries(['produce','supplies'].map(page=>[page,shift.rules.filter(p=>p.page===page).map(p=>[p.label,(p.direction==='increase'?'+':'−')+p.percent+'%',p.direction==='increase'?'up':'down'])]));
}
