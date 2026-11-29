// Authored, deterministic single-day examples; no generator or save system.
import {VISITS} from './visits.js';
const [milo,jun,nia]=VISITS;
const rule=(id,label,page,direction,percent)=>({id,label,page,direction,percent});
const taxSupplies=rule('tax-supplies','Shop tax','supplies','increase','10');
const taxProduce=rule('tax-produce','Shop tax','produce','increase','10');
const partial=rule('partial-return','One of two returned','supplies','decrease','50');
const stock=(key,quantity,condition,short,art)=>({key,quantity,condition,short,art,available:true});
const visit=(id,source,skill,item,lines,economyPolicy)=>({id,skill,economy:true,customer:source.customer,
  beats:lines.map(line=>({line,face:source.customer.id})),item,economyPolicy});
const sale=(id,source,name,key,quantity,baseCents,condition,short,art,policy,lines)=>
  visit(id,source,1,{name,stockKey:key,stock:stock(key,quantity,condition,short,art),art,direction:'sell',
    baseCents,condition:policy.label,policy:policy.id,taxBps:1000,
    detail:quantity+' items · total before tax.',help:'Add the shop tax to the order total.'},lines,policy);
const buy=(id,source,overrides={})=>({...source,id,economy:true,item:{...source.item,...overrides}});
export const ECONOMY_SHIFTS=[
  {id:'economy',title:'Shop economy',short:'Shop day',training:false,economy:true,visits:[
    buy('eco-apple',milo),
    sale('eco-spades',jun,'2 spades','spade',2,6000,'New','new','spade',taxSupplies,
      ['Two spades for the greenhouse, please.','The order is $60 before shop tax.','What is the total including tax?']),
    visit('eco-return',jun,2,{name:'1 spade',stockKey:'spade',art:'spade',direction:'return',
      baseCents:6600,condition:partial.label,policy:partial.id,receiptId:'eco-spades',returnQuantity:1,
      detail:'One of the two unused spades is returned.',help:'Refund the original receipt, not the shelf price.'},
      ['We only need one spade after all.','Here is the original receipt.','Could I return one, please?'],partial),
    sale('eco-apples',jun,'8 apples','apple',8,6000,'Fresh','fresh','apple',taxProduce,
      ['Eight apples for our community lunch.','The order is $60 before shop tax.','What is the total including tax?']),
    buy('eco-repaired',nia),
    visit('eco-record',nia,11,{name:'Spade',stockKey:'spade',art:'repaired-spade',direction:'record',
      document:{finalCents:1800},condition:'Refurbished equipment',policy:'refurbished-equipment',
      detail:'Restore the original price on the old receipt.',help:'Divide by the price multiplier.'},
      ['I am filing the repair receipt.','The reduced price is on it.','Could you record the original price?'])
  ]},
  {id:'economy-tight',title:'Cash-short day',short:'Cash-short',training:false,economy:true,visits:[
    {...buy('eco-tight-spades',nia,{name:'5 spades',baseCents:10000,stock:{...nia.item.stock,quantity:5},
      detail:'Five refurbished spades · order total before discount.'}),
      beats:[{line:'Five repaired spades for the shop.',face:'nia'},{line:'The order is $100 before the discount.',face:'nia-thoughtful'},{line:'Could you settle the order?',face:'nia'}]}
  ]}
];
export const ECONOMY_RULES=[taxSupplies,taxProduce,partial];
