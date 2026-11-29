// Authored demonstration visits. Stable IDs, given values only; visit-pricing.js derives the calculation.
import {formatMoney} from './percentage-engine.js';
export const VISITS = Object.freeze([
  {
    id: 'milo-apple', skill:2, customer: {id:'milo', name:'Milo', role:'Community gardener'},
    beats: [
      {line:'Morning! Would you take this apple?', face:'milo'},
      {line:'A little fellow got to it first.', face:'milo-thoughtful'},
      {line:'It’ll still make lovely compost.', face:'milo'},
    ],
    item:{name:'Apple',stockKey:'apple',stock:Object.freeze({key:'apple',quantity:1,condition:'Insect damage',short:'compost-only',available:false,art:'damaged-apple'}), art:'damaged-apple', direction:'buy', baseCents:500, condition:'Insect damage', policy:'insect-damage', detail:'For compost only.', help:'Look closely at the apple, then check the price guide.'},
  },
  {
    id: 'jun-seeds', skill:1, customer: {id:'jun',name:'Jun',role:'Greenhouse volunteer'},
    beats:[
      {line:'Hi! The greenhouse needs tomato seeds.',face:'jun'},
      {line:'Those heritage ones look wonderful.',face:'jun-excited'},
      {line:'Could I buy a packet, please?',face:'jun'},
    ],
    item:{name:'Seed pack',stockKey:'seeds',stock:Object.freeze({key:'seeds',quantity:1,condition:'Heritage seeds',short:'heritage',available:true,art:'heritage-seeds'}),art:'heritage-seeds',direction:'sell',baseCents:600,condition:'Heritage seeds',policy:'heritage-seeds',detail:'Rare tomato variety; sealed packet.',help:'Check the seed packet and the supplies page.'},
  },
  {
    id: 'nia-spade',skill:2,customer:{id:'nia',name:'Nia',role:'Repair workshop'},
    beats:[
      {line:'Hey there. I fixed up this spade.',face:'nia'},
      {line:'New rivets, same sturdy blade.',face:'nia-thoughtful'},
      {line:'Would you take it for resale?',face:'nia'},
    ],
    item:{name:'Spade',stockKey:'spade',stock:Object.freeze({key:'spade',quantity:1,condition:'Refurbished equipment',short:'repaired',available:true,art:'repaired-spade'}),art:'repaired-spade',direction:'buy',baseCents:2000,condition:'Refurbished equipment',policy:'refurbished-equipment',detail:'Metal sleeve and rivets.',help:'Notice the repair on the handle. Check supplies.'},
  },
  {
    id: 'rafi-carrot',skill:1,customer:{id:'rafi',name:'Rafi',role:'Allotment grower'},
    beats:[
      {line:'Hello! Fresh from the allotment.',face:'rafi'},
      {line:'See the organic certification tag?',face:'rafi-proud'},
      {line:'Could you take this carrot?',face:'rafi'},
    ],
    item:{name:'Carrot',stockKey:'carrot',stock:Object.freeze({key:'carrot',quantity:1,condition:'Certified organic',short:'organic',available:true,art:'organic-carrot'}),art:'organic-carrot',direction:'buy',baseCents:200,condition:'Certified organic',policy:'certified-organic',detail:'Organic certification tag.',help:'Look for the certification tag in the produce guide.'},
  }
]);
export const dollars = formatMoney;
export function advanceVisit(index,count=VISITS.length) { return (index+1)%count; }
