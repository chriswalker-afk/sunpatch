import {mountCustomers} from './customers.js';
import {VISITS,dollars} from './visits.js';
// PR03: one non-modal object at a time; customer visits drive the inspection details.
const shop = document.querySelector('.shop');
const wall = document.querySelector('.backwall');
const workbench = document.querySelector('#object-workbench');
const title = document.querySelector('#object-title');
const body = document.querySelector('#object-body');
const closeKey = workbench.querySelector('.object-close');
const triggers = [...shop.querySelectorAll('[data-preview]')];
const byId = new Map(triggers.map(trigger => [trigger.dataset.preview, trigger]));
let active = null;
let guidePage = 'produce';
let motion = 'system';
let currentVisit = VISITS[0];

// Sample catalogue only. PR10 replaces this with inventory lots.
const catalogue = {
  apple: { name: 'Apples', quantity: 8, sell: '7.50', condition: 'Fresh' },
  carrot: { name: 'Carrots', quantity: 6, sell: '3.00', condition: 'Fresh' },
  lettuce: { name: 'Lettuce', quantity: 4, sell: '6.00', condition: 'Fresh' },
  seeds: { name: 'Seed packs', quantity: 5, sell: '6.00', condition: 'Sealed' },
  gloves: { name: 'Gloves', quantity: 3, sell: '15.00', condition: 'New' },
  can: { name: 'Watering cans', quantity: 2, sell: '22.50', condition: 'New' },
  spade: { name: 'Spades', quantity: 2, sell: '30.00', condition: 'New' },
  compost: { name: 'Compost', quantity: 3, sell: '9.00', condition: 'Sealed' },
};
const rules = {
  produce: [['Insect damage', '−50%', 'down'], ['Certified organic', '+20%', 'up'], ['Reduced freshness', '−30%', 'down']],
  supplies: [['Heritage seeds', '+25%', 'up'], ['Damaged equipment', '−15%', 'down'], ['Refurbished equipment', '−10%', 'down']],
};
const art = id => '<svg class="art detail-art" aria-hidden="true" focusable="false"><use href="assets/objects.svg#'+id+'"/></svg>';
const fact = (label, value) => '<div class="detail-fact"><span>'+label+'</span><strong>'+value+'</strong></div>';
const paper = (label, value, note) => '<div class="notice-detail"><span>'+label+'</span><strong>'+value+'</strong><p>'+note+'</p></div>';
function rulePage() {
  return '<div class="guide-page"><div class="guide-tabs" role="group" aria-label="Price guide pages">'+
    Object.keys(rules).map(key => '<button type="button" class="paper-tab" data-guide-page="'+key+'" aria-pressed="'+(guidePage===key)+'">'+(key==='produce'?'Produce':'Supplies')+'</button>').join('')+
    '</div><dl class="rule-list">'+rules[guidePage].map(([label,value,kind])=>'<div><dt>'+label+'</dt><dd class="'+kind+'">'+value+'</dd></div>').join('')+'</dl></div>';
}
function describe(id) {
  if (id.startsWith('stock-')) {
    const key = id.slice(6);
    const item = catalogue[key];
    return {kind:'stock', title:item.name, html:'<div class="stock-detail"><div class="woven-basket">'+art(key)+'</div><div class="hanging-tag">'+fact('On shelf',item.quantity)+fact('Base retail','$'+item.sell)+fact('Condition',item.condition)+'</div></div>'};
  }
  switch (id) {
    case 'policy': return {kind:'guide',title:'Price guide',html:rulePage()};
    case 'ledger': return {kind:'ledger',title:'Shop ledger',html:'<div class="ledger-spread"><div class="ledger-page"><small>DAY 1</small><strong>Cash</strong><b>$100.00</b><span class="ledger-rule"></span><strong>Rent due</strong><b>$25.00</b></div><div class="ledger-page journal"><small>TRANSACTIONS</small><p>No entries yet.</p><span class="ledger-rule"></span><span class="ledger-rule"></span><span class="ledger-rule"></span></div></div>'};
    case 'item': {
      const i=currentVisit.item;
      return {kind:'inspect',title:'Closer look',html:'<div class="inspection-detail"><div class="magnifier">'+art(i.art)+'</div><div class="inspection-label">'+fact(i.name+' · '+i.direction,dollars(i.baseCents)+' base')+'<strong>'+i.condition+'</strong><p>'+i.detail+'</p></div></div>'};
    }
    case 'sprig': return {kind:'sprig',title:'Sprig',html:'<div class="sprig-detail">'+art('sprig')+'<div class="sprig-balloon"><p>'+currentVisit.item.help+'</p><span class="sprig-spark" aria-hidden="true">✦</span></div></div>'};
    case 'trust': return {kind:'trust',title:'Community plant',html:'<div class="plant-detail">'+art('potplant')+'<div class="plant-note">'+fact('Community trust','80%')+'<strong>Healthy</strong><p>A gift from the neighbourhood.</p></div></div>'};
    case 'clock': return {kind:'clock',title:'Shop clock',html:paper('Day 1','9:00 am','The morning shift begins.')};
    case 'rent': return {kind:'rent',title:'Rent notice',html:paper('Due at closing','$25.00','Set aside cash for closing.')};
    case 'sign': return {kind:'sign',title:'Shop sign',html:'<div class="sign-detail"><span class="open-sign">OPEN</span><p>Ready to welcome the community.</p></div>'};
    case 'radio': return {kind:'radio',title:'Workshop radio',html:'<div class="radio-detail"><div class="radio-face"><span class="radio-grille"></span><span class="radio-dial" aria-hidden="true">♫</span></div><div class="radio-settings"><p>Radio is quiet.</p><button type="button" class="motion-switch" aria-pressed="'+(motion==='reduced')+'">Reduce motion <span class="switch-state">'+(motion==='reduced'?'On':'System')+'</span></button></div></div>'};
    default: throw new Error('Unknown scene object: '+id);
  }
}
function render() {
  const content = describe(active);
  workbench.dataset.kind = content.kind;
  title.textContent = content.title;
  body.innerHTML = content.html; // Trusted, local fixtures only; never insert player input here.
}
function closeObject({restore=true}={}) {
  if (!active) return;
  const trigger = byId.get(active);
  const focusWasInside = workbench.contains(document.activeElement) || document.activeElement === document.body;
  trigger.setAttribute('aria-expanded','false');
  trigger.removeAttribute('data-active');
  active = null;
  workbench.hidden = true;
  delete wall.dataset.expanded;
  if (restore && focusWasInside && trigger.getClientRects().length) trigger.focus({preventScroll:true});
}
function openObject(id) {
  if (active === id) { closeObject(); return; }
  closeObject({restore:false});
  active = id;
  if (id==='policy') guidePage='produce';
  const trigger = byId.get(id);
  trigger.setAttribute('aria-expanded','true');
  trigger.dataset.active = 'true';
  render();
  wall.dataset.expanded = id;
  workbench.hidden = false;
  title.focus({preventScroll:true});
}
for (const trigger of triggers) {
  trigger.setAttribute('aria-controls','object-workbench');
  trigger.setAttribute('aria-expanded','false');
  trigger.addEventListener('click', () => openObject(trigger.dataset.preview));
}
closeKey.addEventListener('click', () => closeObject());
body.addEventListener('click', event => {
  const tab = event.target.closest('[data-guide-page]');
  if (tab && active==='policy') {
    guidePage = tab.dataset.guidePage;
    render();
    body.querySelector('[data-guide-page="'+guidePage+'"]').focus({preventScroll:true});
  }
  const toggle = event.target.closest('.motion-switch');
  if (toggle && active==='radio') {
    motion = motion==='reduced'?'system':'reduced';
    shop.dataset.motion = motion;
    render();
    body.querySelector('.motion-switch').focus({preventScroll:true});
  }
});
document.addEventListener('click', event => {
  // A tab/settings action can re-render its DOM before the event reaches document.
  // Use the original propagation path rather than the now-detached target.
  if (!active || event.composedPath().some(node => node instanceof Element && node.matches('#object-workbench,[data-preview],[data-core="calculator"],[data-core="register"],[data-core="inspection"],.talk-key'))) return;
  closeObject();
});
document.addEventListener('keydown', event => {
  if (event.key==='Escape' && active) { event.preventDefault(); closeObject(); }
});

mountCustomers(shop,{onVisitChange(visit){currentVisit=visit;if(active==='item'||active==='sprig')render();}});
