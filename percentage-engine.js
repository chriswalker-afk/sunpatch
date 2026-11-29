// Pure exact arithmetic for Sunpatch. No DOM, mutation, timers or random state.
// Public inputs/outputs are JSON-compatible. BigInt is internal only.
export const MAX_CENTS = 1_000_000_000_000;
export const MAX_QUANTITY = 100_000;
const LIMIT = BigInt(MAX_CENTS);
const MAX_ADJUSTMENTS = 12;
const MAX_PERCENT = 10_000n;
const MONEY = 'money';
const SCALAR = 'scalar';

export class ProblemError extends Error {
  constructor(code, message) { super(message); this.name = 'ProblemError'; this.code = code; }
}
const fail = (code, message) => { throw new ProblemError(code, message); };
function plain(value) {
  return value !== null && typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function fields(obj, allowed, label) {
  if (!plain(obj)) fail('schema', label + ' must be an object.');
  for (const key of Reflect.ownKeys(obj)) if (!allowed.includes(key)) fail('schema', label + ': unexpected field ' + String(key));
}
function gcd(a,b) {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a,b] = [b,a%b];
  return a || 1n;
}
function q(n,d=1n) {
  if (d === 0n) fail('division-by-zero','Cannot divide by zero.');
  if (d < 0n) { n=-n; d=-d; }
  const g=gcd(n,d);
  return {n:n/g,d:d/g};
}
const add=(a,b)=>q(a.n*b.d+b.n*a.d,a.d*b.d);
const sub=(a,b)=>q(a.n*b.d-b.n*a.d,a.d*b.d);
const mul=(a,b)=>q(a.n*b.n,a.d*b.d);
const div=(a,b)=>q(a.n*b.d,a.d*b.n);
const ONE=q(1n);
const HUNDRED=q(100n);
function cents(value,label) {
  if (!Number.isSafeInteger(value) || value<0 || value>MAX_CENTS) fail('money',label+' must be a nonnegative integer number of cents within the supported range.');
  return q(BigInt(value));
}
function quantity(value) {
  if (!Number.isSafeInteger(value) || value<1 || value>MAX_QUANTITY) fail('quantity','Quantity must be a positive whole number within the supported range.');
  return q(BigInt(value));
}
// Percent inputs are decimal strings, not binary floating-point rates.
// Up to four decimal places in percentage points, 0 < rate <= 10000%.
function percent(value,{allowZero=false,limit=MAX_PERCENT}={}) {
  if(typeof value!=='string' || !/^\d{1,5}(?:\.\d{1,4})?$/.test(value)) fail('rate','Percentage must be a decimal string with up to four decimal places.');
  const [whole,fraction='']=value.split('.');
  const denominator=10n**BigInt(fraction.length);
  const p=q(BigInt(whole)*denominator+BigInt(fraction||'0'),denominator);
  if((!allowZero&&p.n===0n)||p.n>limit*p.d) fail('rate','Percentage is outside the supported range.');
  return p;
}
function adjustment(value) {
  fields(value,['direction','percent'],'Adjustment');
  if(value.direction!=='increase'&&value.direction!=='decrease') fail('direction','Adjustment must be an increase or decrease.');
  const p=percent(value.percent,{limit:value.direction==='decrease'?100n:MAX_PERCENT});
  const rate=div(p,HUNDRED);
  return {direction:value.direction,percent:p,rate,factor:value.direction==='increase'?add(ONE,rate):sub(ONE,rate)};
}
function roundCents(a) {
  if(a.n<0n) fail('money','Negative monetary result.');
  // Half-up, only at a documented settlement boundary.
  const rounded=(2n*a.n+a.d)/(2n*a.d);
  if(rounded>LIMIT) fail('range','Monetary result exceeds the supported range.');
  return Number(rounded);
}
function exactCentAmount(a,label) {
  if(a.n<0n||a.d!==1n) fail('nonexact-inverse',label+' must be an exact whole-cent amount; choose unambiguous givens.');
  if(a.n>LIMIT) fail('range',label+' exceeds the supported range.');
  return Number(a.n);
}
function decimal(a,{min=0,max=12}={}) {
  // Return a finite decimal when reasonably short; otherwise an exact fraction.
  const sign=a.n<0n?'-':'';
  const abs=a.n<0n?-a.n:a.n;
  let rest=abs%a.d, tail='';
  const whole=String(abs/a.d);
  while(rest&&tail.length<max) {
    rest*=10n;
    tail+=String(rest/a.d);
    rest%=a.d;
  }
  if(rest) return '('+a.n+'/'+a.d+')';
  tail=tail.padEnd(min,'0');
  return sign+whole+(tail?'.'+tail:'');
}
export function formatMoney(value) {
  const c=cents(value,'Amount').n;
  return '$'+String(c/100n)+'.'+String(c%100n).padStart(2,'0');
}
function moneyExact(a) {
  const dollars=div(a,HUNDRED);
  const value=decimal(dollars,{min:2});
  return value.startsWith('(')?value+' dollars':'$'+value;
}
const pct=a=>decimal(a)+'%';
const factorText=a=>decimal(a,{min:2});
const serial=(a,unit)=>({numerator:String(a.n),denominator:String(a.d),unit:unit===MONEY?'cents':'number'});
function step(kind,explanation,equation,result,unit=MONEY) {
  return {kind,explanation,equation,result:serial(result,unit)};
}
function applyAdjustment(current,a,steps) {
  const inc=a.direction==='increase';
  const sign=inc?'+':'−';
  const retained=mul(a.factor,HUNDRED);
  steps.push(step('multiplier',
    'A '+pct(a.percent)+' '+a.direction+' gives '+pct(retained)+' of the current price.',
    '100% '+sign+' '+pct(a.percent)+' = '+pct(retained)+'; multiplier = '+factorText(a.factor),a.factor,SCALAR));
  const next=mul(current,a.factor);
  steps.push(step('apply',
    'Multiply the current price by '+factorText(a.factor)+'.',
    moneyExact(current)+' × '+factorText(a.factor)+' = '+moneyExact(next),next));
  return next;
}
function roundStep(a,steps,kind='round') {
  const n=roundCents(a);
  if(a.d!==1n) steps.push(step(kind,'Round to the nearest cent (half a cent rounds up).',moneyExact(a)+' → '+formatMoney(n),q(BigInt(n))));
  return n;
}
function forward(problem) {
  fields(problem,['skill','baseCents','adjustments','quantity','taxPercent'],'Forward problem');
  const base=cents(problem.baseCents,'Base price');
  const qty=quantity(problem.quantity===undefined?1:problem.quantity);
  if(!Array.isArray(problem.adjustments)||problem.adjustments.length<1||problem.adjustments.length>MAX_ADJUSTMENTS) fail('adjustments','Provide one to twelve ordered adjustments.');
  const a=Array.from(problem.adjustments,adjustment);
  const inc=a.filter(x=>x.direction==='increase').length;
  const dec=a.length-inc;
  const skill=problem.skill;
  if((skill===1||skill===3)&&!(a.length===1&&inc===1)) fail('skill','This skill requires one increase.');
  if((skill===2||skill===4)&&!(a.length===1&&dec===1)) fail('skill','This skill requires one decrease.');
  if(skill===5&&!(a.length>=2&&dec===0)) fail('skill','This skill requires successive increases.');
  if(skill===6&&!(a.length>=2&&inc===0)) fail('skill','This skill requires successive decreases.');
  if(skill===7&&!(inc>0&&dec>0)) fail('skill','This skill requires both increases and decreases.');
  const steps=[];
  let running=mul(base,qty);
  if(qty.n!==1n) steps.push(step('quantity','Find the base value of all items.',formatMoney(problem.baseCents)+' × '+qty.n+' = '+moneyExact(running),running));
  for(const item of a) running=applyAdjustment(running,item,steps);
  const subtotalCents=roundStep(running,steps);
  let taxCents=0,answerCents=subtotalCents;
  if(problem.taxPercent!==undefined) {
    const p=percent(problem.taxPercent,{allowZero:true,limit:100n});
    const tax=mul(q(BigInt(subtotalCents)),div(p,HUNDRED));
    steps.push(step('tax','Calculate '+pct(p)+' tax on the rounded subtotal.',formatMoney(subtotalCents)+' × '+decimal(div(p,HUNDRED),{min:2})+' = '+moneyExact(tax),tax));
    taxCents=roundStep(tax,steps,'round-tax');
    answerCents=roundCents(q(BigInt(subtotalCents)+BigInt(taxCents)));
    steps.push(step('total','Add the separately rounded tax to the subtotal.',formatMoney(subtotalCents)+' + '+formatMoney(taxCents)+' = '+formatMoney(answerCents),q(BigInt(answerCents))));
  }
  return {target:'final',answerCents,subtotalCents,taxCents,steps};
}
function inverse(problem) {
  const difference=problem.skill===8||problem.skill===9;
  const inc=problem.skill===8||problem.skill===10;
  fields(problem,['skill',difference?'changeCents':'finalCents','percent'],'Inverse problem');
  const p=percent(problem.percent,{limit:inc?MAX_PERCENT:100n});
  const rate=div(p,HUNDRED),factor=inc?add(ONE,rate):sub(ONE,rate);
  const steps=[];
  let base,final;
  if(difference) {
    const change=cents(problem.changeCents,'Amount of change');
    base=div(change,rate);
    exactCentAmount(base,'Reconstructed base');
    steps.push(step('recover-base','The change is '+pct(p)+' of the original price. Divide by the rate as a decimal.',formatMoney(problem.changeCents)+' ÷ '+factorText(rate)+' = '+moneyExact(base),base));
    final=inc?add(base,change):sub(base,change);
    const n=exactCentAmount(final,'Reconstructed final');
    steps.push(step('apply-change',inc?'Add the given increase to the original price.':'Subtract the given decrease from the original price.',moneyExact(base)+(inc?' + ':' − ')+formatMoney(problem.changeCents)+' = '+formatMoney(n),final));
    return {target:'final',answerCents:n,steps};
  }
  if(factor.n===0n) fail('rate','A 100% decrease does not uniquely determine the original price.');
  final=cents(problem.finalCents,'Final price');
  steps.push(step('multiplier','The final price represents '+pct(mul(factor,HUNDRED))+' of the original price.','100% '+(inc?'+':'−')+' '+pct(p)+' = '+pct(mul(factor,HUNDRED))+'; multiplier = '+factorText(factor),factor,SCALAR));
  base=div(final,factor);
  const n=exactCentAmount(base,'Reconstructed base');
  steps.push(step('recover-base','Divide the final price by its multiplier to recover the original price.',formatMoney(problem.finalCents)+' ÷ '+factorText(factor)+' = '+formatMoney(n),base));
  return {target:'base',answerCents:n,steps};
}
/** Solve a strict, known-fields-only problem. Skill 12 wraps exactly one skill 1–11. */
export function solveProblem(problem) {
  if(!plain(problem)||!Number.isInteger(problem.skill)||problem.skill<1||problem.skill>12) fail('skill','Skill must be an integer from 1 to 12.');
  if(problem.skill===12) {
    fields(problem,['skill','problem'],'Mixed problem');
    if(!plain(problem.problem)||problem.problem.skill===12) fail('skill','A mixed problem must contain one skill 1–11, not another mixed problem.');
    const solved=solveProblem(problem.problem);
    return {...solved,skill:12,underlyingSkill:solved.skill};
  }
  const solution=problem.skill<=7?forward(problem):inverse(problem);
  solution.steps.push(step('answer',solution.target==='base'?'Original price.':'Final price.',formatMoney(solution.answerCents),q(BigInt(solution.answerCents))));
  return {...solution,skill:problem.skill};
}
/** Explicit player-facing givens only; never include solved values or a mixed skill label. */
export function publicProblem(problem) {
  const solved=solveProblem(problem); // validate known fields and exact inverse fixtures
  const p=problem.skill===12?problem.problem:problem;
  const given={};
  for(const key of ['baseCents','changeCents','finalCents','percent','quantity','taxPercent']) if(p[key]!==undefined) given[key]=p[key];
  if(p.adjustments) given.adjustments=p.adjustments.map(a=>({direction:a.direction,percent:a.percent}));
  if(p.skill>=8) given.direction=p.skill===8||p.skill===10?'increase':'decrease';
  return {target:solved.target,given};
}
/** Strict money parsing for the till; no currency symbols, exponents, or coercion. */
export function parseMoneyInput(raw) {
  if(typeof raw!=='string') return {ok:false,reason:'format'};
  const text=raw.trim();
  if(!text) return {ok:false,reason:'blank'};
  if(text.length>32) return {ok:false,reason:'range'};
  if(/^\d+(?:\.\d{3,})$|^\.\d{3,}$/.test(text)) return {ok:false,reason:'precision'};
  if(!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(text)) return {ok:false,reason:'format'};
  const [whole,frac='']=text.split('.');
  const amount=BigInt(whole||'0')*100n+BigInt(frac.padEnd(2,'0')||'0');
  if(amount>LIMIT) return {ok:false,reason:'range'};
  return {ok:true,cents:Number(amount)};
}
/** Only genuine, valid monetary submissions can be incorrect. No side effects. */
export function validateAnswer(problem,raw) {
  const solved=solveProblem(problem);
  const parsed=parseMoneyInput(raw);
  if(!parsed.ok) return {status:'invalid',reason:parsed.reason};
  const difference=parsed.cents-solved.answerCents;
  if(difference===0) return {status:'correct',submittedCents:parsed.cents};
  return {status:'incorrect',submittedCents:parsed.cents,direction:difference<0?'too-low':'too-high',differenceCents:difference};
}
