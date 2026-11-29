// Small desk calculator with exact rational operands. Immediate-execution
// semantics (2 + 3 × 4 = 20), as on a basic four-function calculator.
const MAX_DIGITS=11, MAX_WHOLE=100000000000n;
const OPS=new Set(['+','-','*','/']);
function gcd(a,b){a=a<0n?-a:a;b=b<0n?-b:b;while(b)[a,b]=[b,a%b];return a||1n;}
function rat(n,d=1n){if(!d)throw Error('Divide by zero');if(d<0n){n=-n;d=-d;}const g=gcd(n,d);return {n:n/g,d:d/g};}
function read(s){const [w,fr='']=s.split('.');const neg=w.startsWith('-');const n=BigInt(w.replace('-','')||'0')*10n**BigInt(fr.length)+BigInt(fr||'0');return rat(neg?-n:n,10n**BigInt(fr.length));}
function compute(a,b,op){
  if(op==='+')return rat(a.n*b.d+b.n*a.d,a.d*b.d);
  if(op==='-')return rat(a.n*b.d-b.n*a.d,a.d*b.d);
  if(op==='*')return rat(a.n*b.n,a.d*b.d);
  if(op==='/')return rat(a.n*b.d,a.d*b.n);
  throw Error('Unknown operator');
}
function display(r){
  const abs=r.n<0n?-r.n:r.n, whole=abs/r.d;
  if(whole>=MAX_WHOLE)throw Error('Out of range');
  const places=Math.min(10,Math.max(0,MAX_DIGITS-String(whole).length));
  const scale=10n**BigInt(places);
  const scaled=(abs*scale*2n+r.d)/(2n*r.d);
  if(scaled/scale>=MAX_WHOLE)throw Error('Out of range');
  let tail=String(scaled%scale).padStart(places,'0').replace(/0+$/,'');
  if(places===0)tail='';
  return {text:(r.n<0n&&scaled!==0n?'-':'')+String(scaled/scale)+(tail?'.'+tail:''),approx:abs*scale%r.d!==0n};
}
export function createCalculator(){
  let entry='0',current=rat(0n),stored=null,op=null,fresh=true,error=null,approx=false;
  const snapshot=()=>({display:error||entry,operator:op,approx,error});
  function reset(){entry='0';current=rat(0n);stored=null;op=null;fresh=true;error=null;approx=false;}
  function setResult(value){const d=display(value);current=value;entry=d.text;approx=d.approx;fresh=true;}
  function press(key){
    if(key==='C'){reset();return snapshot();}
    if(error){if(!/^[0-9.]$/.test(key))return snapshot();reset();}
    try{
      if(/^[0-9.]$/.test(key)){
        if(fresh){entry='0';fresh=false;approx=false;}
        if(key==='.'&&entry.includes('.'))return snapshot();
        if(key!=='.'&&entry.replace(/[-.]/g,'').length>=MAX_DIGITS&&entry!=='0')return snapshot();
        entry=key==='.'?entry+'.':entry==='0'?key:entry+key;
        current=read(entry);
      }else if(key==='Backspace'){
        if(fresh){entry='0';current=rat(0n);fresh=false;approx=false;}
        else{entry=entry.slice(0,-1)||'0';if(entry==='-')entry='0';current=read(entry);}
      }else if(OPS.has(key)){
        if(op&&!fresh)setResult(compute(stored,current,op));
        stored=current;op=key;fresh=true;
      }else if(key==='='){
        if(op&&!fresh){setResult(compute(stored,current,op));stored=null;op=null;}
        else if(op){stored=null;op=null;setResult(current);}
        else setResult(current);
      }
    }catch(e){error=e.message==='Divide by zero'?'Divide by zero':'Out of range';op=null;stored=null;fresh=true;approx=false;}
    return snapshot();
  }
  return {press,reset,snapshot};
}
export function mountCalculator(root,{onPress=()=>{}}={}){
  const calc=createCalculator(), screen=root.querySelector('.calc-screen'), approx=root.querySelector('.calc-approx');
  const keys=[...root.querySelectorAll('[data-calc]')];
  function render(s){
    screen.querySelector('.calc-value').textContent=s.display;
    approx.hidden=!s.approx;
    screen.setAttribute('aria-label',(s.approx?'Approximately ':'')+s.display);
    root.dataset.error=String(!!s.error);
    for(const key of keys)key.classList.toggle('pending',key.dataset.calc===s.operator);
  }
  function press(key){const result=calc.press(key);render(result);onPress(key,result);}
  for(const key of keys)key.addEventListener('click',()=>press(key.dataset.calc));
  root.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    const key=e.key;
    if((key==='Enter'||key===' ')&&e.target.closest('button'))return; // native button activation
    const mapped=key==='Enter'?'=':key==='Delete'||key==='Escape'||key.toLowerCase()==='c'?'C':key;
    if(/^[0-9.+*/=-]$/.test(mapped)||mapped==='Backspace'||mapped==='C'){
      // Escape remains the shop's dismissal shortcut; Delete/C clear calculator.
      if(key==='Escape')return;
      e.preventDefault();press(mapped);
    }
  });
  render(calc.snapshot());
  return {reset(){calc.reset();render(calc.snapshot());}};
}
