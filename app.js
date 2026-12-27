'use strict';
const $=id=>document.getElementById(id), KEY='mon-cycle-v1',RKEY='mon-cycle-rapports-v1', DAY=864e5;
// Mêmes réglages que le tableur
const CFG={start:28,recent:6,min:18,max:45,sd:3,z:1.2815515655,
  // Ovulation estimée 13 jours avant les règles suivantes : entre les 14 jours habituels et la
  // moyenne observée de 12,4 jours (Bull et al., 2019). lutSd : écart supposé entre les femmes.
  // Jours fertiles : les 5 jours avant l'ovulation et le jour même (Wilcox et al., 1995).
  lut:13,lutSd:2,before:5};
// Une date = nombre de jours depuis 1970 (insensible à l'heure d'été)
const num=s=>Math.round(Date.parse(s+'T00:00:00Z')/DAY);
const iso=n=>new Date(n*DAY).toISOString().slice(0,10);
const today=()=>{const d=new Date();return Math.round(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/DAY)};
const fmt=(n,o)=>new Intl.DateTimeFormat('fr-FR',{timeZone:'UTC',...o}).format(new Date(n*DAY)).replace(/\b1 (?=\p{L})/u,'1er ');
const long=n=>fmt(n,{weekday:'long',day:'numeric',month:'long'});
const short=n=>fmt(n,{day:'numeric',month:'short',...(Math.abs(n-today())>300&&{year:'numeric'})});
const mid=n=>fmt(n,{weekday:'short',day:'numeric',month:'long'});
const jours=n=>n+(Math.abs(n)>1?' jours':' jour');
const valid=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&iso(num(s))===s;

function clean(list){ // [{s,e}] -> trié, sans doublon, sans entrée invalide
  const m=new Map();
  for(const x of Array.isArray(list)?list:[]){
    if(!x||!valid(x.s)||num(x.s)>today())continue;
    const e=valid(x.e)&&num(x.e)>=num(x.s)&&num(x.e)<=today()&&num(x.e)-num(x.s)<=20?x.e:null;
    if(!m.has(x.s)||(!m.get(x.s).e&&e))m.set(x.s,{s:x.s,e});
  }
  return [...m.values()].sort((a,b)=>a.s<b.s?-1:1);
}
const cleanR=a=>[...new Set((Array.isArray(a)?a:[]).filter(s=>valid(s)&&num(s)<=today()))].sort();
// Le rapport tombe-t-il dans la période fertile probable de son cycle ?
function fertileOn(r,p){
  if(!p)return false;const n=num(r),st=list.map(x=>num(x.s));
  let i=-1;st.forEach((s,k)=>{if(s<=n)i=k});if(i<0)return false;
  if(i===st.length-1){const a=p.ahead.find(x=>n<=x.ot)||p.ahead[0];return n>=a.ff&&n<=a.ot}
  const o=st[i+1]-CFG.lut,v=Math.ceil(CFG.z*CFG.lutSd);return n>=Math.max(st[i],o-v-CFG.before)&&n<=o+v;
}
function predict(list){
  if(!list.length)return null;
  const st=list.map(x=>num(x.s)),all=st.slice(1).map((d,i)=>d-st[i]);
  const u=all.filter(l=>l>=CFG.min&&l<=CFG.max).slice(-CFG.recent),n=u.length;
  const avg=n?u.reduce((a,b)=>a+b)/n:CFG.start;
  const sd=n<2?CFG.sd:Math.sqrt((2*CFG.sd**2+u.reduce((a,b)=>a+(b-avg)**2,0))/(n+1));
  const last=st[st.length-1],ahead=[];
  for(let k=1;k<=6;k++){
    const d=Math.round(last+k*avg),m=Math.max(1,Math.ceil(CFG.z*sd*Math.sqrt(k+k*k/Math.max(1,n))));
    const o=d-CFG.lut,v=Math.ceil(CFG.z*Math.sqrt(sd*sd*(k+k*k/Math.max(1,n))+CFG.lutSd**2)),start=k>1?ahead[k-2].d:last;
    ahead.push({d,from:d-m,to:d+m,o,of:Math.max(start,o-v),ot:o+v,ff:Math.max(start,o-v-CFG.before)});
  }
  const pl=list.filter(x=>x.e).map(x=>num(x.e)-num(x.s)+1);
  return {n,avg,sd,last,ahead,len:pl.length?pl.reduce((a,b)=>a+b)/pl.length:null};
}

let list=[],rap=[],before=null,editing=null,timer;
try{list=clean(JSON.parse(localStorage.getItem(KEY)||'[]'))}catch{}
try{rap=cleanR(JSON.parse(localStorage.getItem(RKEY)||'[]'))}catch{}
function commit(next,msg,nr=rap){
  const old=[list,rap];list=clean(next);rap=cleanR(nr);
  try{localStorage.setItem(KEY,JSON.stringify(list));localStorage.setItem(RKEY,JSON.stringify(rap))}
  catch{[list,rap]=old;try{localStorage.setItem(KEY,JSON.stringify(list));localStorage.setItem(RKEY,JSON.stringify(rap))}catch{}render();toast("L'enregistrement a échoué. Rien n'a été modifié.");return false}
  before=old;render();if(msg)toast(msg,true);
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
  return true;
}
function toast(t,undo){$('toastT').textContent=t;$('undo').hidden=!undo;$('toast').classList.add('on');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('on'),7000)}
const el=(t,txt,c)=>{const x=document.createElement(t);if(txt!=null)x.textContent=txt;if(c)x.className=c;return x};

function render(){
  const T=today(),p=predict(list),has=!!p;
  $('rapBox').hidden=!rap.length;
  $('raps').replaceChildren(...rap.slice(-12).reverse().map(r=>{const li=el('li'),b=el('button');
    b.append(el('b',mid(num(r))),el('span',fertileOn(r,p)?'période fertile probable':''));
    b.setAttribute('aria-label','Supprimer le rapport du '+long(num(r)));b.onclick=()=>commit(list,'Rapport supprimé.',rap.filter(x=>x!==r));li.append(b);return li}));
  $('pregBox').hidden=true;
  for(const id of['window','strip','stripkey','legend','fertBox','aheadBox','statsBox','histBox'])$(id).hidden=!has;
  const any=has||rap.length>0;$('save').disabled=$('wipe').disabled=!any;$('save').hidden=$('wipe').hidden=!any;
  const cur=list[list.length-1];
  if(!has){
    $('next').textContent='Pas encore de date';
    $('status').textContent="Ajoutez vos dernières règles. Avec quatre dates ou plus, l'estimation devient utile.";
    $('quick').hidden=false;$('quick').textContent="Mes règles commencent aujourd'hui";$('quick').dataset.a='start';$('add').textContent='Ajouter une date passée';return;
  }
  $('add').textContent='Ajouter une autre date';
  const a=p.ahead[0],day=T-p.last+1,left=a.d-T;
  $('next').textContent=long(a.d);
  $('window').textContent=`Probablement entre le ${short(a.from)} et le ${short(a.to)}`;
  let st=left>1?`Dans ${left} jours.`:left===1?'Demain.':left===0?"Aujourd'hui.":`Date dépassée de ${jours(-left)}.`;
  if(T-p.last>CFG.max)st+=' Des règles ont-elles été oubliées ?';
  else if(T>a.to)st+=' Notez-les quand elles arrivent.';
  if(p.n<3)st+=' Première estimation : elle deviendra plus fiable à partir de 3 cycles.';
  $('status').textContent=`Jour ${day} du cycle. ${st}`;
  // bande du cycle : règles, fenêtre probable, aujourd'hui
  const strip=$('strip');strip.replaceChildren();
  const end=Math.max(a.to,Math.min(T,p.last+59)),pe=cur.e?num(cur.e):Math.min(T,p.last+Math.max(1,Math.round(p.len||5))-1);
  for(let d=p.last;d<=end;d++){const c=[];if(d<=pe)c.push('p');else if(d===a.o)c.push('o');else if(d===a.d)c.push('x');else if(d>=a.from&&d<=a.to)c.push('w');else if(d>=a.ff&&d<=a.ot)c.push('f');if(d===T)c.push('t');if(rap.includes(iso(d)))c.push('r');strip.append(el('i',null,c.join(' ')))}
  strip.setAttribute('aria-label',`Cycle commencé le ${long(p.last)}, aujourd'hui jour ${day}, période fertile probable du ${long(a.ff)} au ${long(a.ot)}, ovulation estimée vers le ${long(a.o)}, prochaines règles estimées le ${long(a.d)}`);
  $('keyL').textContent='Début : '+short(p.last);$('keyR').textContent='Prévu : '+short(a.d);
  const q=$('quick');q.hidden=false;
  if(!cur.e&&day<=10){q.textContent="Mes règles se terminent aujourd'hui";q.dataset.a='end'}
  else if(day<=10)q.hidden=true;
  else{q.textContent="Mes règles commencent aujourd'hui";q.dataset.a='start'}
  // Règles en retard : estimation du début d'une éventuelle grossesse
  if(T>a.d){
    $('pregBox').hidden=false;$('pregLate').textContent=`Retard de ${jours(T-a.d)} par rapport à la date prévue.`;
    const fr=rap.filter(r=>num(r)>=a.ff&&num(r)<=a.ot).map(r=>short(num(r))),sa=T-p.last,due=p.last+280+Math.round(p.avg)-28;
    const row=(t,v,s)=>{const li=el('li'),d=el('div');d.append(el('b',t),el('span',v));if(s)d.append(el('span',s));li.append(d);return li};
    $('preg').replaceChildren(
      row('Conception probable, en cas de grossesse',`entre le ${short(a.of)} et le ${short(a.ot)}, le plus probablement vers le ${short(a.o)}`),
      row('Rapports pendant la période fertile',fr.length?fr.join(', '):'aucun noté',fr.length?'':`Période fertile probable : ${short(a.ff)} – ${short(a.ot)}`),
      row('Âge de la grossesse',`${Math.floor(sa/7)} SA ${sa%7?'+ '+jours(sa%7):''}`,"Semaines d'aménorrhée : comptées depuis le premier jour des dernières règles, comme le font les médecins"),
      row('Terme estimé',fmt(due,{weekday:'long',day:'numeric',month:'long',year:'numeric'})));
  }
  // Règles en retard : l'ovulation suivante ne peut pas être estimée avant la nouvelle date
  // Au-delà du premier cycle, on n'affiche pas les plages de plus de 3 semaines : trop larges pour être utiles
  const late=T>a.to,fs=late?[]:p.ahead.filter(x=>x.ot>=T).slice(0,3).filter((x,i)=>!i||x.ot-x.ff<21);
  $('fert').hidden=late;$('fertMsg').hidden=!late;$('fertMsg').textContent=late?'Notez le début des prochaines règles pour obtenir une nouvelle estimation.':'';
  const line=(l,r,t)=>{const q=el('p');q.append(el(t,l),el(t,r));return q};
  $('fert').replaceChildren(...fs.map(x=>{const li=el('li'),r=(a,b)=>`${short(a)} – ${short(b)}`;
    if(T>=x.ff)li.append(el('em','En ce moment'));
    li.append(line('Fertile',r(x.ff,x.ot),'b'),line('Ovulation',r(x.of,x.ot),'b'),line('Date la plus probable',short(x.o),'span'));return li}));
  $('ahead').replaceChildren(...p.ahead.map(x=>{const li=el('li'),d=el('div');d.append(el('b',mid(x.d)),el('span',`${short(x.from)} – ${short(x.to)}`));li.append(d);return li}));
  const f=v=>v.toLocaleString('fr-FR',{maximumFractionDigits:1});
  const rows=[['Cycle moyen',p.n?f(p.avg)+' jours':'pas encore connu'],['Variation habituelle',p.n>1?'± '+f(p.sd)+' jours':'pas encore connue'],['Durée des règles',p.len?f(p.len)+(p.len>=2?' jours':' jour'):'pas encore connue'],['Cycles pris en compte',p.n]];
  $('stats').replaceChildren(...rows.flatMap(r=>[el('dt',r[0]),el('dd',r[1])]));
  $('hist').replaceChildren(...list.map((x,i)=>{
    const li=el('li'),b=el('button'),g=list[i+1]?num(list[i+1].s)-num(x.s):null;
    let t=g===null?'cycle en cours':g+' jours';if(g!==null&&(g<CFG.min||g>CFG.max))t+=', non compté : '+(g>CFG.max?'date oubliée ?':'erreur ?');
    b.append(el('b',short(num(x.s))+(x.e?' – '+short(num(x.e)):'')),el('span',t));b.setAttribute('aria-label','Modifier : '+b.textContent);b.onclick=()=>open(x);li.append(b);return li}).reverse());
}
function open(x){
  editing=x;$('dlgT').textContent=x?'Modifier ces règles':'Ajouter des règles';$('del').hidden=!x;$('err').textContent='';
  $('s').max=$('e').max=iso(today());$('s').value=x?x.s:'';$('e').value=x&&x.e||'';$('dlg').showModal();
}
$('add').onclick=()=>open(null);$('cancel').onclick=()=>$('dlg').close();
$('ok').onclick=()=>{
  const s=$('s').value,e=$('e').value,err=t=>{$('err').textContent=t};
  if(!valid(s))return err('Indiquez le premier jour.');
  if(num(s)>today()||e&&num(e)>today())return err('Cette date est dans le futur.');
  if(e&&num(e)<num(s))return err('Le dernier jour est avant le premier.');
  if(e&&num(e)-num(s)>20)return err('Plus de 21 jours : vérifiez les dates.');
  const rest=list.filter(x=>x!==editing);
  if(rest.some(x=>x.s===s))return err('Cette date est déjà enregistrée.');
  if(commit([...rest,{s,e:e||null}],'Enregistré.'))$('dlg').close();
};
$('del').onclick=()=>{if(commit(list.filter(x=>x!==editing),'Règles supprimées.'))$('dlg').close()};
$('quick').onclick=()=>{const t=iso(today());
  if($('quick').dataset.a==='start')commit([...list,{s:t,e:null}],'Début enregistré.');
  else commit(list.map((x,i)=>i===list.length-1?{s:x.s,e:t}:x),'Fin enregistrée.')};
$('undo').onclick=()=>{if(before&&commit(before[0],null,before[1])){toast('Annulé.')}};
$('save').onclick=()=>{
  const a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify({app:'mon-cycle',version:2,dates:list,rapports:rap},null,1)],{type:'application/json'}));
  a.href=u;a.download=`mon-cycle-${iso(today())}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),6e4);
  toast('Sauvegarde envoyée dans Téléchargements.')};
$('load').onclick=()=>$('file').click();
$('file').onchange=async()=>{const f=$('file').files[0];$('file').value='';if(!f)return;
  try{const j=JSON.parse(await f.text()),c=clean(j.dates),r=cleanR(j.rapports);if(j.app!=='mon-cycle'||!c.length&&!r.length)throw 0;const n=list.length,m=rap.length;
    if(commit([...list,...c],null,[...rap,...r]))toast(`Sauvegarde restaurée. Dates ajoutées : ${list.length-n}. Rapports ajoutés : ${rap.length-m}.`,true)}
  catch{toast("Ce fichier n'est pas une sauvegarde de Mon cycle.")}};
$('rapBtn').onclick=()=>{$('rd').max=iso(today());$('rd').value=iso(today());$('rerr').textContent='';$('rdlg').showModal()};
$('rcancel').onclick=()=>$('rdlg').close();
$('rok').onclick=()=>{const d=$('rd').value,err=t=>{$('rerr').textContent=t};
  if(!valid(d))return err('Indiquez la date.');if(num(d)>today())return err('Cette date est dans le futur.');
  if(rap.includes(d))return err('Ce rapport est déjà noté.');
  if(commit(list,'Rapport noté.',[...rap,d]))$('rdlg').close()};
$('wipe').onclick=()=>$('ask').showModal();$('askNo').onclick=()=>$('ask').close();
$('askYes').onclick=()=>{$('ask').close();localStorage.removeItem(KEY);localStorage.removeItem(RKEY);list=[];rap=[];before=null;render();toast('Tout a été effacé.')};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()});
render();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{});
