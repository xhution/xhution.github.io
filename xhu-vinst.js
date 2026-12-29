// Vinstskärm med XHU GAMING-loggan, delas av Röj, Sudoku, Block och Mahjong.
{
const img=new URL('logo-512.png',document.currentScript.src).href;new Image().src=img;
let dlg;
window.Vinst=(title,text,next,label='Spela igen')=>{
  if(!dlg){
    document.head.append(Object.assign(document.createElement('style'),{textContent:`#vinst{width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;border-radius:0;padding:16px;background:#000000e6;text-align:center;overflow:auto}#vinst[open]{display:grid;place-content:center;justify-items:center;gap:8px}
#vinst img{width:min(74vw,48vh,400px);height:auto;animation:vl .7s cubic-bezier(.2,1.5,.4,1) both}#vinst h2{margin:0;font-size:36px;line-height:1.05;color:var(--lime)}#vinst p{margin:0 0 8px;max-width:320px}#vinst h2,#vinst p,#vinst button{animation:vu .35s .55s both}#vinst button{min-width:200px}#vinst button[hidden]{display:none}
@keyframes vl{from{opacity:0;transform:scale(.3)}}@keyframes vu{from{opacity:0;transform:translateY(12px)}}`}));
    dlg=document.createElement('dialog');dlg.id='vinst';dlg.setAttribute('aria-labelledby','vt');
    dlg.innerHTML='<img width="512" height="512" alt="XHU Gaming"><h2 id="vt"></h2><p></p><button class="main"></button><button>Utmana vänner</button><button>Visa brädet</button>';dlg.querySelector('img').src=img;document.body.append(dlg);
  }
  const[a,c,b]=dlg.querySelectorAll('button');dlg.querySelector('h2').textContent=title;dlg.querySelector('p').textContent=text;a.textContent=label;
  a.onclick=()=>{dlg.close();next()};b.onclick=()=>dlg.close();c.hidden=!window.Duell?.can();c.onclick=()=>Duell.challenge();if(!dlg.open)dlg.showModal();
};
}
