// Utmaningar mellan vänner, delas av alla XHU-spel. Ingen server: bräde och resultat ligger i länken.
// Länkens innehåll kommer från andra, så det kontrolleras här och skrivs bara ut som text.
{
const LOG='xhu-duell-v1',PO='xhu-poang-v1',NAME='xhu-duell-namn-v1';
const load=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}},store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const el=(t,p={},...c)=>{const e=Object.assign(document.createElement(t),p);e.append(...c);return e};
const rng=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const enc=o=>btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const dec=s=>JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));
const nameOf=s=>String(s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,16);
let O,dlg,bar,tools;
const clean=r=>(Array.isArray(r)?r:[]).filter(e=>Array.isArray(e)&&e.length===O.len+1&&nameOf(e[0])&&e.slice(1).every(n=>Number.isInteger(n)&&n>=0&&n<1e8)).map(e=>[nameOf(e[0]),...e.slice(1)]).slice(0,20);
const key=d=>`${O.id}-${d.l}-${d.s}`,entry=d=>(load(LOG)||{})[key(d)]||{r:[]};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sorted=r=>r.slice().sort((a,b)=>O.rank(b.slice(1))-O.rank(a.slice(1)));
function merge(d,more,me){const L=load(LOG)||{},k=key(d),e=L[k]||{r:[]};for(const x of more)if(!e.r.some(y=>same(x,y)))e.r.push(x);if(me)e.me=me;e.r=sorted(e.r).slice(0,20);if(e.me&&!e.r.some(y=>same(y,e.me)))e.r[e.r.length-1]=e.me;
  delete L[k];L[k]=e;const ks=Object.keys(L);while(ks.length>60)delete L[ks.shift()];store(LOG,L);return e}
function show(...c){dlg.replaceChildren(...c.filter(Boolean));if(!dlg.open){O.pause?.();dlg.showModal()}dlg.scrollTop=0}
const btn=(t,f,main)=>el('button',{textContent:t,className:main?'main':'',onclick:f});
const close=()=>{dlg.close();draw()};
function list(e){const r=sorted(e.r);if(!r.length)return el('p',{textContent:'Ingen har spelat klart än.'});
  let pl=0,pv=null;return el('ol',{className:'dl'},...r.map((x,i)=>{const v=O.rank(x.slice(1));if(v!==pv){pl=i+1;pv=v}
    return el('li',{className:e.me&&same(e.me,x)?'me':''},el('b',{textContent:pl}),el('span',{textContent:x[0]+(e.me&&same(e.me,x)?' (du)':'')}),el('strong',{textContent:O.text(x.slice(1))}))}))}
function field(){const i=el('input',{id:'dn',maxLength:16,autocomplete:'nickname',placeholder:'Till exempel Alex',value:load(NAME)||''});i.onkeydown=e=>e.stopPropagation();return el('label',{className:'df'},'Ditt namn på topplistan',i)}
function takeName(){const i=dlg.querySelector('#dn'),n=nameOf(i.value);if(!n){i.focus();i.classList.add('bad');return}store(NAME,n);return n}
function begin(l,s,n){dlg.close();if(document.getElementById('menu').open)document.getElementById('menu').close();if(location.hash)history.replaceState(null,'',location.pathname);O.start(l,s,{l,s,n});draw()}
function create(){let l=O.now()?.d?.l??String(O.now()?.lv);if(!O.lv[l])l=Object.keys(O.lv)[0];
  const seg=el('div',{className:'ds',role:'group'}),paint=()=>seg.replaceChildren(...Object.entries(O.lv).map(([k,v])=>{const b=btn(v.n,()=>{l=k;paint()});b.setAttribute('aria-pressed',k===l);return b}));paint();
  document.getElementById('menu').close();
  show(el('h2',{textContent:'Utmana vänner'}),el('p',{textContent:'Alla får exakt samma spel och ett försök var. Spela först, skicka sedan länken till dina vänner.'}),field(),seg,el('p',{className:'dq',textContent:O.rule}),
    btn('Starta tävlingen',()=>{const n=takeName();if(n)begin(l,1+Math.random()*2147483000|0,n)},1),btn('Avbryt',close))}
function invite(d,e){const r=sorted(e.r);
  show(el('h2',{textContent:r.length?`${r[0][0]} leder. Slå det!`:'Du är utmanad!'}),el('p',{textContent:`${O.name}, ${O.lv[d.l].n}. Du får samma spel som de andra och ett försök.`}),list(e),field(),el('p',{className:'dq',textContent:O.rule}),
    btn('Anta utmaningen',()=>{const n=takeName();if(n)begin(d.l,d.s,n)},1),btn('Inte nu',()=>{history.replaceState(null,'',location.pathname);close()}))}
const link=d=>location.href.split(/[?#]/)[0]+'#d='+enc({v:1,l:d.l,s:d.s,r:entry(d).r});
async function share(d,b){const url=link(d),e=entry(d),t=e.me?`Jag fick ${O.text(e.me.slice(1))} i XHU ${O.name}. Slå det om du kan!`:`Jag utmanar dig i XHU ${O.name}!`;
  if(navigator.share&&matchMedia('(pointer:coarse)').matches)try{await navigator.share({text:t,url});return}catch(x){if(x.name==='AbortError')return}
  try{await navigator.clipboard.writeText(t+' '+url);b.textContent='Länken är kopierad';setTimeout(()=>b.textContent='Skicka till vänner',2500)}
  catch{const i=el('input',{value:url,readOnly:true});i.onkeydown=x=>x.stopPropagation();b.after(el('label',{className:'df'},'Kopiera länken',i));i.select()}}
function standing(d){const e=entry(d),r=sorted(e.r),me=e.me;let h='Tävlingen';
  if(me){const v=O.rank(me.slice(1)),p=r.filter(x=>O.rank(x.slice(1))>v).length+1,tie=r.filter(x=>O.rank(x.slice(1))===v).length>1;h=r.length<2?'Ditt resultat är inne!':p===1?(tie?'Oavgjort i toppen!':'Du leder!'):`Du ligger på plats ${p}`}
  const sb=btn('Skicka till vänner',()=>share(d,sb),1);let sure=false;const gb=btn('Lämna in som det är',()=>{if(!sure){sure=true;gb.textContent='Säker? Tryck igen för att lämna in';return}log();O.end();standing(d)});
  show(el('h2',{textContent:h}),el('p',{textContent:`${O.name}, ${O.lv[d.l].n}.`+(me?' Skicka länken så att de andra ser ditt resultat. När de skickar tillbaka sin uppdateras listan.':' '+O.rule)}),list(e),sb,
    me?btn('Ny tävling',create):gb,me?null:btn('Fortsätt spela',close),!O.now()?.d?btn('Stäng',close):btn('Till vanligt spel',()=>{O.leave();location.replace(location.pathname);if(location.protocol==='file:')location.reload()}),me&&O.now()?.d?btn('Visa brädet',close):null);return sb}
const seed=()=>{const g=O.now();return g?.d?.s||O.seed?.()||g?.s||0};
// Sparade poäng: {spel:{nivå:[{x,s,t}]}}, de 20 bästa per nivå
const mine=l=>((load(PO)||{})[O.id]||{})[l]||[];
function keep(l,row){const P=load(PO)||{},a=((P[O.id]??={})[l]??=[]);a.push(row);a.sort((p,q)=>O.rank(q.x)-O.rank(p.x)||p.t-q.t);a.length=Math.min(a.length,20);store(PO,P)}
function log(){const g=O.now(),d=g?.d;if(!g||g.sv)return;g.sv=1;const x=O.x().map(n=>Math.max(0,Math.round(n)));if(d&&entry(d).me)return;
  keep(String(g.lv),{x,s:seed(),t:Date.now()});if(d){const e=[d.n,...x];merge(d,[e],e)}draw()}
// Ett färdigt vanligt spel kan skickas som utmaning på samma bräde
const can=()=>{const g=O?.now();return!!(g&&g.sv&&!g.d&&seed())};
function challenge(row){const g=O.now(),q=row||{l:String(g.lv),s:seed(),x:O.x().map(n=>Math.max(0,Math.round(n)))},d={l:q.l,s:q.s};for(const i of['menu','vinst'])document.getElementById(i)?.close();
  if(entry(d).me){standing(d);return}
  show(el('h2',{textContent:'Utmana dina vänner'}),el('p',{textContent:`${O.name}, ${O.lv[q.l].n}. De får exakt samma spel och ska slå ditt resultat: ${O.text(q.x)}.`}),field(),btn('Skicka till vänner',()=>{const n=takeName();if(!n)return;d.n=n;const e=[n,...q.x];merge(d,[e],e);share(d,standing(d))},1),btn('Avbryt',close))}
const day=t=>t?new Date(t).toLocaleDateString('sv',{day:'numeric',month:'short'}):'Tidigare rekord';
function scores(l){l=O.lv[l]?l:String(O.now()?.d?.l??O.now()?.lv);document.getElementById('menu').close();
  const seg=el('div',{className:'ds',role:'group'},...Object.entries(O.lv).map(([k,v])=>{const b=btn(v.n,()=>scores(k));b.setAttribute('aria-pressed',k===l);return b})),a=mine(l).slice(0,10);
  const ch=Object.entries(load(LOG)||{}).filter(([k,e])=>k.startsWith(`${O.id}-`)&&O.lv[k.split('-')[1]]&&e.me).reverse().slice(0,8);
  show(el('h2',{textContent:'Mina poäng'}),seg,a.length?el('ol',{className:'dl dp'},...a.map((r,i)=>el('li',{},el('b',{textContent:i+1}),el('span',{},el('strong',{textContent:O.text(r.x)}),el('small',{textContent:day(r.t)})),r.s?btn('Utmana',()=>challenge({l,s:r.s,x:r.x})):''))):el('p',{textContent:'Inga sparade poäng på den här nivån än. Spela klart ett spel så hamnar det här.'}),
    ch.length?el('h3',{textContent:'Mina utmaningar'}):null,ch.length?el('div',{className:'dc'},...ch.map(([k,e])=>{const[,cl,cs]=k.split('-'),v=O.rank(e.me.slice(1)),p=e.r.filter(x=>O.rank(x.slice(1))>v).length+1,o=e.r.filter(x=>!same(x,e.me)).map(x=>x[0]);
      return btn(`${O.lv[cl].n}: ${o.length?`plats ${p} av ${e.r.length}, mot ${o.slice(0,3).join(', ')}`:'väntar på svar'}`,()=>standing({l:cl,s:+cs}))})):null,
    btn('Stäng',close,1))}
function old(){const P=load(PO)||{};if(P[O.id])return;P[O.id]={};const st=O.stat();for(const l in O.lv){const s=st[l],x=s&&O.old(s);if(x)P[O.id][l]=[{x,s:0,t:0}]}store(PO,P)}
function done(){const d=O.now()?.d;if(!d)return;log();standing(d)}
function draw(){const d=O?.now()?.d;document.body.classList.add('duell');bar.hidden=!d;tools.hidden=!!d;if(!d)return;const e=entry(d),r=sorted(e.r).filter(x=>!e.me||!same(x,e.me));
  bar.firstChild.textContent=e.me?'Tävling klar':r.length?`Slå ${r[0][0]}: ${O.text(r[0].slice(1))}`:'Tävling: sätt ett resultat att slå'}
function init(o){O=o;old();
  document.head.append(el('style',{textContent:`#dbar{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;min-height:44px;border:0;border-radius:0;background:var(--lime);color:#000;padding:0 16px;font-size:15px;text-align:left;flex:none}#dbar[hidden]{display:none}#dbar:active{background:#a5da00}#dbar span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#dbar span:last-child{text-decoration:underline;flex:none}
#duell p{margin:0 0 14px;color:#d6d6d6}#duell .dq{font-size:14px;color:var(--dim)}#duell h2{margin:0 0 8px;overflow-wrap:anywhere}#duell>button{width:100%;margin-top:8px;white-space:normal}
.df{display:grid;gap:6px;font-weight:700;margin:0 0 14px}.df input{font:500 16px Archivo,system-ui,sans-serif;min-height:48px;width:100%;padding:0 14px;border-radius:12px;border:1px solid #6a6a6a;background:#000;color:#fff;-webkit-user-select:text;user-select:text}.df input.bad{border:2px solid #ff6b6b}
.ds{display:grid;grid-template-columns:repeat(auto-fit,minmax(84px,1fr));gap:6px;margin:0 0 14px}.ds button{padding:0 4px;border-radius:12px;font-size:14px}.ds button[aria-pressed=true]{background:var(--lime);color:#000}
.dl{list-style:none;margin:0 0 14px;padding:0;display:grid;gap:4px}.dl li{display:grid;grid-template-columns:24px minmax(0,1fr) auto;gap:8px;align-items:center;background:#1c1c1c;border-radius:10px;padding:10px 12px}.dl li>*{min-width:0}.dl span{overflow-wrap:anywhere}.dl strong{text-align:right;max-width:44vw}.dl li:first-child b{color:var(--lime)}.dl li.me{outline:2px solid var(--lime);outline-offset:-2px}
#dtools{display:grid;grid-template-columns:1fr 1fr;flex:none;border-bottom:1px solid #2a2a2a;background:#0b0b0b}#dtools[hidden]{display:none}#dtools button{border:0;border-radius:0;background:none;min-height:44px;color:var(--lime);padding:0 8px}#dtools button+button{border-left:1px solid #2a2a2a}#dtools button:active{background:#1c1c1c}
#duell h3{margin:18px 0 8px;font-size:18px}.dp span{display:grid;gap:3px}.dp strong{text-align:left;max-width:none}.dp small{color:var(--dim);font-size:14px}.dp button{min-height:44px;padding:0 14px;font-size:14px}.dc{display:grid;gap:6px;margin-bottom:8px}.dc button{border-radius:12px;text-align:left;line-height:1.3;padding:8px 14px;white-space:normal;overflow-wrap:anywhere}
#dopen{width:100%;margin-top:12px;border-color:var(--lime)}`}));
  dlg=el('dialog',{id:'duell'});document.body.append(dlg);dlg.addEventListener('close',draw);
  bar=el('button',{id:'dbar',hidden:true,onclick:()=>standing(O.now().d)},el('span'),el('span',{textContent:'Ställning'}));tools=el('div',{id:'dtools'},btn('Mina poäng',()=>scores()),btn('Utmana vänner',()=>can()?challenge():create()));document.querySelector('header').after(tools,bar);
  document.getElementById('lv').after(el('button',{id:'dopen',textContent:'Utmana vänner',onclick:()=>can()?challenge():create()}));
  const mo=new MutationObserver(()=>document.getElementById('dopen').textContent=can()?'Utmana vänner på samma bräde':'Utmana vänner');mo.observe(document.getElementById('menu'),{attributes:true,attributeFilter:['open']});
  addEventListener('hashchange',()=>{if(location.hash.startsWith('#d='))open()});draw();open()}
function open(){if(!location.hash.startsWith('#d='))return;let d;
  try{const o=dec(location.hash.slice(3));if(o.v!==1||typeof o.l!=='string'||!Object.hasOwn(O.lv,o.l)||!Number.isInteger(o.s)||o.s<1||o.s>2147483647)throw 0;d={l:o.l,s:o.s};merge(d,clean(o.r))}
  catch{history.replaceState(null,'',location.pathname);show(el('h2',{textContent:'Länken fungerar inte'}),el('p',{textContent:'Den verkar ha kommit bort på vägen. Be din vän skicka den igen.'}),btn('Okej',close,1));return}
  const e=entry(d),g=O.now()?.d;if(e.me){history.replaceState(null,'',location.pathname);standing(d)}else if(g&&key(g)===key(d)){history.replaceState(null,'',location.pathname);draw();standing(d)}else invite(d,e)}
window.Duell={init,log,done,draw,rng,can,challenge:()=>challenge()};
}
