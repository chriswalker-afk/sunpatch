// Authored PR03 demonstration visits. Stable IDs, no random state, no calculated answer.
// Price engine (PR04) will interpret policy IDs and the given base values.
export const VISITS = Object.freeze([
  {
    id: 'milo-apple', customer: {id:'milo', name:'Milo', role:'Community gardener'},
    beats: [
      {line:'Morning! Would you take this apple?', face:'milo'},
      {line:'A little fellow got to it first.', face:'milo-thoughtful'},
      {line:'It’ll still make lovely compost.', face:'milo'},
    ],
    item:{name:'Apple', art:'damaged-apple', direction:'buy', baseCents:500, condition:'Insect damage', policy:'insect-damage', detail:'For compost only.', help:'Look closely at the apple, then check the price guide.'},
  },
  {
    id: 'jun-seeds', customer: {id:'jun',name:'Jun',role:'Greenhouse volunteer'},
    beats:[
      {line:'Hi! The greenhouse needs tomato seeds.',face:'jun'},
      {line:'Those heritage ones look wonderful.',face:'jun-excited'},
      {line:'Could I buy a packet, please?',face:'jun'},
    ],
    item:{name:'Seed pack',art:'heritage-seeds',direction:'sell',baseCents:600,condition:'Heritage seeds',policy:'heritage-seeds',detail:'Rare tomato variety; sealed packet.',help:'Check the seed packet and the supplies page.'},
  },
  {
    id: 'nia-spade',customer:{id:'nia',name:'Nia',role:'Repair workshop'},
    beats:[
      {line:'Hey there. I fixed up this spade.',face:'nia'},
      {line:'New rivets, same sturdy blade.',face:'nia-thoughtful'},
      {line:'Would you take it for resale?',face:'nia'},
    ],
    item:{name:'Spade',art:'repaired-spade',direction:'buy',baseCents:2000,condition:'Refurbished equipment',policy:'refurbished-equipment',detail:'Repaired handle with a metal sleeve.',help:'Notice the repair on the handle. Check supplies.'},
  },
  {
    id: 'rafi-carrot',customer:{id:'rafi',name:'Rafi',role:'Allotment grower'},
    beats:[
      {line:'Hello! Fresh from the allotment.',face:'rafi'},
      {line:'See the organic certification tag?',face:'rafi-proud'},
      {line:'Could you take this carrot?',face:'rafi'},
    ],
    item:{name:'Carrot',art:'organic-carrot',direction:'buy',baseCents:200,condition:'Certified organic',policy:'certified-organic',detail:'Cooperative organic certification tag.',help:'Look for the certification tag in the produce guide.'},
  }
]);
export const dollars = cents => '$'+(cents/100).toFixed(2);
export function advanceVisit(index,count=VISITS.length) { return (index+1)%count; }
