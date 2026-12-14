/* Closer · Constantes, état de l'appli, petits outils (dates, échappement HTML), journal des erreurs, stockage local, catégories, lignes de liste. */
"use strict";
var DEFAULT_CATS=["Perso","Job","Courses","Achats","RDV","Autre"];
var TABS=["jour","taches","objectifs","brouillon"];
var MONTHS=["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
var CHECK='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var LS_KEY="cap-items-v1";
var KIND_NAME={task:"tâche",hw:"devoir",daily:"habitude",goal:"objectif",step:"étape"};
var KIND_NEW={task:"Nouvelle tâche",hw:"Nouveau devoir",daily:"Nouvelle habitude",goal:"Nouvel objectif"};
var KIND_HINT={
  task:"Une chose à faire une fois, avec ou sans date.",
  hw:"Un travail à rendre pour un cours, classé par matière.",
  daily:"Une habitude à tenir chaque jour, certains jours de la semaine, ou un nombre de fois par semaine.",
  goal:"Un cap sur plusieurs semaines ou mois, que tu découpes en étapes."
};

var state={items:new Map(),filter:"Tout",tmenu:false,day:"",showDone:{taches:false,devoirs:false},arr:{taches:false,devoirs:false},mode:"loading",note:"",nfolder:"Toutes",nq:"",tq:"",noteOpen:null};
var dirty={}, noteTimers={}, lastNoteIds=null;
var lastDeleted=null, toastTimer=null, focusAfter=null;
var sheet=null, sheetOpener=null, orderGroups={}, orderModes={};
var prevPct={}, prevDone=null, heroPct=null, SEG_MAX=10, curView=null, EASE="cubic-bezier(0.23,1,0.32,1)";
var reduce=window.matchMedia?window.matchMedia("(prefers-reduced-motion: reduce)"):{matches:false};

function $(id){return document.getElementById(id);}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function cap(s){s=String(s==null?"":s);return s?s.charAt(0).toLocaleUpperCase("fr-FR")+s.slice(1):s;}
function pad(n){return n<10?"0"+n:""+n;}
function iso(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}
function parse(s){var p=String(s).split("-");return new Date(+p[0],+p[1]-1,+p[2]);}
function today(){return iso(new Date());}
function shift(s,n){var d=parse(s);d.setDate(d.getDate()+n);return iso(d);}
function diffDays(a,b){return Math.round((parse(a)-parse(b))/864e5);}
function isDate(s){return typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s);}
function fmt(s,opt){return parse(s).toLocaleDateString("fr-FR",opt||{weekday:"short",day:"numeric",month:"short"});}

/* ---------- erreurs : gardées sur l'appareil au lieu d'être avalées ---------- */
var ERR_KEY="closer-errors", storageWarned=false;
function logErr(where,e){
  var m=String((e&&(e.message||e.msg||e.code))||e||"").slice(0,200);
  try{console.error("Closer · "+where,e);}catch(x){}
  try{var l=JSON.parse(localStorage.getItem(ERR_KEY)||"[]");l.push({t:Date.now(),w:where,m:m,v:window.APPV||""});localStorage.setItem(ERR_KEY,JSON.stringify(l.slice(-20)));}catch(x){}
  if(typeof errSend==="function")errSend(where,m);   // remontée anonyme (reglages.js)
}
// les 5 dernières erreurs, jointes au message « Donner mon avis »
function errReport(){
  try{var l=JSON.parse(localStorage.getItem(ERR_KEY)||"[]").slice(-5);if(!l.length)return "";
    return "\n\nDernières erreurs (pour aider) :\n"+l.map(function(x){return new Date(x.t).toLocaleString("fr-FR")+" · "+x.w+" · "+x.m;}).join("\n");}catch(e){return "";}
}
// stockage plein : on prévient une fois, au lieu de perdre en silence
function storageWarn(){if(storageWarned)return;storageWarned=true;showToast("Mémoire de l'appareil pleine : tes dernières modifications risquent de ne pas être gardées. Exporte une sauvegarde dans Réglages.",true);}
addEventListener("error",function(e){logErr("page",e.error||e.message);});
addEventListener("unhandledrejection",function(e){logErr("promesse",e.reason);});

/* ---------- apparence : clair par défaut, sombre ou comme le téléphone ---------- */
var THEME_KEY="closer-theme", darkMQ=window.matchMedia?matchMedia("(prefers-color-scheme: dark)"):{matches:false};
function themeChoice(){try{var t=localStorage.getItem(THEME_KEY);return t==="dark"||t==="auto"?t:"light";}catch(e){return "light";}}
/* univers de couleurs (Réglages › Univers) : PALETTES et PAL_MAT viennent de js/univers.js (fabriqué par outils/univers.py) */
var PAL_KEY="closer-palette";
var PAL_OLD={matcha:"sage",sand:"nude"}; // univers fusionnés le 25 nov.
function palChoice(){try{var p=localStorage.getItem(PAL_KEY)||"";if(PAL_OLD[p])p=PAL_OLD[p];return PALETTES.some(function(x){return x[0]===p;})?p:"";}catch(e){return "";}}
function palInfo(id){for(var i=0;i<PALETTES.length;i++)if(PALETTES[i][0]===id)return PALETTES[i];return PALETTES[0];}
function isDark(){var t=themeChoice();return t==="dark"||(t==="auto"&&darkMQ.matches);}
function applyTheme(){
  var t=themeChoice(), p=palChoice(), root=document.documentElement;
  root.dataset.theme=t;
  if(p)root.dataset.pal=p;else delete root.dataset.pal;
  var m=$("theme-color");if(m)m.setAttribute("content",palInfo(p)[isDark()?4:3][0]);
}
function setPalette(p){try{if(!p)localStorage.removeItem(PAL_KEY);else localStorage.setItem(PAL_KEY,p);}catch(e){}applyTheme();}
function setTheme(t){try{if(t==="light")localStorage.removeItem(THEME_KEY);else localStorage.setItem(THEME_KEY,t);}catch(e){}applyTheme();}
if(darkMQ.addEventListener)darkMQ.addEventListener("change",applyTheme);
applyTheme();

/* ---------- stockage ---------- */
/* contrôle d'un élément venu de l'extérieur (fichier de sauvegarde importé) : identifiant simple, type connu,
   pas de clé piège (__proto__…), taille et profondeur raisonnables. Renvoie un double propre de l'élément, ou null. */
var ITEM_KINDS={task:1,daily:1,weekly:1,goal:1,note:1,prefs:1};
function itemOk(id,d){
  if(typeof id!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(id))return null;
  if(!d||typeof d!=="object"||Array.isArray(d)||!ITEM_KINDS[d.kind]||(d.kind==="prefs")!==(id==="prefs"))return null;
  var ok=true;
  (function walk(v,depth){
    if(!ok)return;
    if(depth>6){ok=false;return;}
    if(typeof v==="string"){if(v.length>100000)ok=false;return;}
    if(v===null||typeof v==="number"||typeof v==="boolean")return;
    if(typeof v!=="object"){ok=false;return;}
    var keys=Object.keys(v);if(keys.length>2000){ok=false;return;}
    keys.forEach(function(k){if(k==="__proto__"||k==="constructor"||k==="prototype"||k.length>64)ok=false;else walk(v[k],depth+1);});
  })(d,0);
  if(!ok)return null;
  var txt=JSON.stringify(d);if(txt.length>200000)return null;
  return JSON.parse(txt);
}
function newId(){
  return "l"+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
}
// enregistrement sur l'appareil juste après l'affichage (la coche se voit tout de suite), regroupé si plusieurs
// changements se suivent ; écrit aussitôt si Closer passe en arrière-plan ou se ferme
var persistPending=false;
function persistNow(){
  if(!persistPending)return;persistPending=false;
  if(state.mode!=="local")return;
  try{localStorage.setItem(LS_KEY,JSON.stringify(Array.from(state.items.entries())));}
  catch(e){logErr("stockage",e);storageWarn();}
}
function persistLocal(){
  if(state.mode!=="local")return;
  if(!persistPending){persistPending=true;
    if(window.requestAnimationFrame)requestAnimationFrame(function(){setTimeout(persistNow,0);});else setTimeout(persistNow,0);
    setTimeout(persistNow,200);}   // filet : onglet en arrière-plan, où requestAnimationFrame attend
  schedSync(1500);
}
addEventListener("pagehide",persistNow);
document.addEventListener("visibilitychange",function(){if(document.hidden)persistNow();});
function put(id,data){
  state.items.set(id,data);
}
function save(id,data){var isNew=!state.items.has(id);if(isNew)trashDrop(id);put(id,data);persistLocal();render();if(isNew&&data&&data.kind&&data.kind!=="prefs")stat1("first_item");}
// keep = retrait technique (annulation, note vide) : rien ne va dans la corbeille
function remove(id,keep){
  clearTimeout(noteTimers[id]);delete dirty[id];
  if(!keep)trashAdd(id,state.items.get(id));
  state.items.delete(id);persistLocal();render();
}
/* Corbeille « Récemment supprimés » : tout élément supprimé (ici ou sur un autre appareil) reste 30 jours sur l'appareil.
   Remettre un élément le réenregistre : la synchro le renvoie alors au compte comme un élément ordinaire. */
var TRASH_KEY="closer-trash", TRASH_DAYS=30, TRASH_MAX=300, trashMem=null;
function trashAll(){
  if(!trashMem){try{var t=JSON.parse(localStorage.getItem(TRASH_KEY)||"[]");trashMem=Array.isArray(t)?t:[];}catch(e){trashMem=[];}}
  var lim=Date.now()-TRASH_DAYS*864e5;
  trashMem=trashMem.filter(function(x){return x&&typeof x.id==="string"&&x.d&&typeof x.d==="object"&&x.at>lim;});
  return trashMem;
}
function trashPut(t){trashMem=t;try{localStorage.setItem(TRASH_KEY,JSON.stringify(t));}catch(e){logErr("corbeille",e);}}
function trashEmpty(d){return d.kind==="note"&&!String(d.title||"").trim()&&!String(d.text||"").trim()&&!/data-p=/.test(String(d.html||""));}
function trashAdd(id,d,other){
  if(!d||!d.kind||d.kind==="prefs"||trashEmpty(d))return;
  var t=trashAll().filter(function(x){return x.id!==id;});
  t.unshift({id:id,d:d,at:Date.now(),o:other?1:0});
  trashPut(t.slice(0,TRASH_MAX));
}
function trashDrop(id){var t=trashAll();if(t.some(function(x){return x.id===id;}))trashPut(t.filter(function(x){return x.id!==id;}));}
function get(id){var d=state.items.get(id);if(!d)return null;var c=Object.assign({},d);if(Array.isArray(d.steps))c.steps=d.steps.map(function(s){return Object.assign({},s);});return c;}
function byKind(k){var out=[];state.items.forEach(function(d,id){if(d&&d.kind===k)out.push({id:id,d:d});});out.sort(function(a,b){return (a.d.created||0)-(b.d.created||0);});return out;}

/* ---------- catégories ---------- */
function cats(){var p=state.items.get("prefs");return p&&Array.isArray(p.cats)?p.cats.slice():DEFAULT_CATS.slice();}
function allCats(extra){
  var l=cats();
  byKind("task").forEach(function(x){var c=x.d.cat;if(c&&c!=="Devoir"&&l.indexOf(c)<0)l.push(c);});
  if(extra&&extra!=="Devoir"&&l.indexOf(extra)<0)l.push(extra);
  return l;
}
function prefs(){var p=state.items.get("prefs");p=p?Object.assign({},p):{};p.kind="prefs";return p;}
function setCats(l){var p=prefs();p.cats=l;save("prefs",p);}
function groupMode(v){var p=state.items.get("prefs"),g=p&&p.group&&p.group[v];return g==="group"?"group":"date";}
function cleanCat(v){var c=cap(String(v||"").trim()).slice(0,24);return (!c||c==="Tout"||c==="Devoir")?"":c;}

/* ---------- lignes ---------- */
function checkBtn(act,id,on,label,extra,cls){
  return '<button type="button" class="check '+(cls||"")+'" role="checkbox" aria-checked="'+(on?"true":"false")+'" aria-label="'+esc(label)+'" data-act="'+act+'" data-id="'+esc(id)+'"'+(extra||"")+'>'+CHECK+'</button>';
}
function dueSpan(due,done){
  if(!isDate(due))return "";
  var n=diffDays(due,today());
  if(done)return '<span>'+esc(fmt(due))+'</span>';
  if(n<0)return '<span class="late">Retard de '+(-n)+' j</span>';
  if(n===0)return '<span>Aujourd\'hui</span>';
  if(n===1)return '<span>Demain</span>';
  return '<span>'+esc(fmt(due))+'</span>';
}
// date courte, affichée à droite de la ligne (comme le montant sur un relevé)
function sideDue(due,done){
  if(!isDate(due))return "";
  var n=diffDays(due,today());
  if(done)return esc(fmt(due,{day:"numeric",month:"short"}));
  if(n<0)return '<span class="late">Retard '+(-n)+' j</span>';
  if(n===0)return "Aujourd'hui";
  if(n===1)return "Demain";
  if(n<7)return esc(cap(fmt(due,{weekday:"short"})));
  return esc(fmt(due,{day:"numeric",month:"short"}));
}
function taskCat(d){return d.cat==="Devoir"?cap(d.subject||"Devoir"):(d.cat||"");}
// à droite : la date (si la section ne la dit pas déjà) et la catégorie (si le filtre ne la dit pas déjà)
function taskSide(d,hideDate,hideCat){
  var late=isDate(d.due)&&d.due<today()&&!d.done, dt=(!hideDate||late)?sideDue(d.due,d.done):"", c=hideCat?"":esc(taskCat(d));
  if(d.time&&isDate(d.due)&&!d.done&&!late)dt=dt?dt+" · "+esc(d.time):esc(d.time);   // heure du rappel
  if(d.rep&&!d.done)dt=REP_ICON+(dt||"");
  if(goalOf(d)&&!d.done)c=GOAL_ICON+c;                                          // repère : fait avancer un objectif
  if(d.note&&!d.done)c=NOTE_ICON+c;                                             // repère : la tâche a une note
  if(!dt&&!c)return "";
  return '<span class="side">'+(dt?'<span class="sd">'+dt+'</span>':"")+(c?'<span class="sc">'+c+'</span>':"")+'</span>';
}
/* objectif relié à une tâche (s'il existe encore) */
function goalOf(d){var g=d&&d.goal&&state.items.get(d.goal);return g&&g.kind==="goal"?g:null;}
var NOTE_ICON='<svg class="notei" viewBox="0 0 24 24" aria-label="a une note" role="img"><path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8 9h8M8 13h5"/></svg>';
var GOAL_ICON='<svg class="goali" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/></svg>';
var LATE_BTN='<button type="button" class="btn ghost small latebtn" data-act="late-today">Tout reporter à aujourd\'hui</button>';
/* tâches qui se répètent : rep = "day" | "wdays" (lundi-vendredi) | "week" | "month" */
var REPS=[["","Non"],["day","Chaque jour"],["wdays","Du lun. au ven."],["week","Chaque semaine"],["month","Chaque mois"]];
function repLabel(r){for(var i=0;i<REPS.length;i++)if(REPS[i][0]===r)return REPS[i][1];return "";}
function stepRep(d,rep,anchor){
  var p=parse(d);
  if(rep==="day")p.setDate(p.getDate()+1);
  else if(rep==="week")p.setDate(p.getDate()+7);
  else if(rep==="wdays"){do{p.setDate(p.getDate()+1);}while(p.getDay()===0||p.getDay()===6);}
  else if(rep==="month"){var day=anchor||p.getDate();p.setDate(1);p.setMonth(p.getMonth()+1);var last=new Date(p.getFullYear(),p.getMonth()+1,0).getDate();p.setDate(Math.min(day,last));}
  else p.setDate(p.getDate()+1);
  return iso(p);
}
// prochaine échéance : au moins une fois après la date prévue, et toujours après aujourd'hui
function nextDue(d,rep,anchor){var t=today(),n=stepRep(d,rep,anchor),g=0;while(n<=t&&g++<1500)n=stepRep(n,rep,anchor);return n;}
var REP_ICON='<svg class="repi" viewBox="0 0 24 24" aria-label="se répète" role="img"><path d="M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1"/></svg>';
/* écran vide : ce que c'est, à quoi ça sert, et un bouton pour commencer */
// 12 déc. : un second bouton facultatif ([libellé, type]), ex. « Créer une habitude » à côté de « Créer un objectif »
function emptyState(title,text,label,alt){
  var b=label?'<button type="button" class="btn small" data-act="add">'+esc(label)+'</button>':"";
  if(alt)b='<div class="emptyst-b">'+b+'<button type="button" class="btn ghost small" data-act="add" data-k="'+alt[1]+'">'+esc(alt[0])+'</button></div>';
  return '<div class="emptyst"><b>'+esc(title)+'</b><p>'+esc(text)+'</p>'+b+'</div>';
}
// 2 déc. : un drapeau (le « ! » dans un rond noir se lisait comme une erreur)
var BANG='<svg class="bang" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 11V1.6M3 2.2h6.2L7.8 4.4l1.4 2.2H3z"/></svg>';
var GRIP='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg>';
/* mode « Ranger » : une poignée à faire glisser (ou flèches haut et bas au clavier) */
function gripBtn(a,id,ti){
  return '<button type="button" class="grip" id="grip-'+esc(id)+'" data-act="grip" data-k="'+a.v+'" data-g="'+a.g+'" data-id="'+esc(id)+'" aria-label="Déplacer : '+esc(ti)+'" aria-describedby="arr-help-'+a.v+'">'+GRIP+'</button>';
}
function taskRow(t,hideDate,a,hideCat){
  var d=t.d,ti=cap(d.title), tl='<span class="title">'+(d.prio?BANG:"")+esc(ti)+'</span>', lab=(d.prio?"Important. ":"");
  if(a)return '<div class="row u-pl16'+(d.prio?" prio":"")+'" data-rid="'+esc(t.id)+'"><div class="body tline u-pr8">'+tl+taskSide(d,hideDate,hideCat)+'</div>'+
    '<span class="mvs">'+gripBtn(a,t.id,ti)+'</span></div>';
  return '<div class="row'+(d.prio?" prio":"")+(d.done?" done":"")+'">'+
    checkBtn("task",t.id,d.done,(d.done?"Marquer non fait : ":"Marquer fait : ")+ti)+
    '<button type="button" class="body tline" data-act="edit" data-id="'+esc(t.id)+'"><span class="sr">'+esc(lab)+'Modifier : </span>'+tl+taskSide(d,hideDate,hideCat)+
    (goalOf(d)&&!d.done?'<span class="sr">. Fait avancer « '+esc(cap(goalOf(d).title))+' »</span>':"")+'</button></div>';
}
/* section repliable (Tâches) : l'état est gardé sur l'appareil */
var FOLD_KEY="closer-fold", FOLD_DEF={"obj:reached":true,"jour:undated":true,"taches:later":true,"taches:done":true,"devoirs:later":true,"devoirs:done":true};
function folds(){try{return Object.assign({},FOLD_DEF,JSON.parse(localStorage.getItem(FOLD_KEY)||"{}"));}catch(e){return Object.assign({},FOLD_DEF);}}
function isFolded(k){return !!folds()[k];}
function setFold(k,on){var f=folds();f[k]=!!on;try{localStorage.setItem(FOLD_KEY,JSON.stringify(f));}catch(e){}}
function foldBlock(key,title,count,rowsHtml,cls,extra){
  var shut=isFolded(key)&&!(state.tq&&state.tq.trim()&&/^(taches|devoirs):/.test(key));   // pendant une recherche, tout est déplié
  return '<section class="block fold'+(shut?" shut":"")+'"><button type="button" class="sh fh" data-act="fold" data-id="'+esc(key)+'" aria-expanded="'+!shut+'">'+
    '<h2 class="'+(cls||"")+'">'+esc(title)+'</h2><span class="n">'+count+'</span><svg class="fchev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>'+
    (shut?"":'<div class="list">'+rowsHtml+'</div>'+(extra||""))+'</section>';
}
/* habitudes « certains jours » : d.days = jours de la semaine (1 = lundi … 7 = dimanche) ; absent = chaque jour */
var DOW_SHORT=["lun.","mar.","mer.","jeu.","ven.","sam.","dim."], DOW_LETTER=["L","M","M","J","V","S","D"], DOW_LONG=["lundi","mardi","mercredi","jeudi","vendredi","samedi","dimanche"];
function isoDow(day){return (parse(day).getDay()+6)%7+1;}
function hasDays(d){return Array.isArray(d.days)&&d.days.length>0&&d.days.length<7;}
function habDue(d,day){return !hasDays(d)||d.days.indexOf(isoDow(day))>=0;}
// le jour prévu précédent (hier pour une habitude de chaque jour)
function prevDue(d,day){for(var i=1;i<=7;i++){var x=shift(day,-i);if(habDue(d,x))return x;}return shift(day,-1);}
function daysLabel(days){
  var l=days.slice().sort();
  if(l.join()==="1,2,3,4,5")return "Du lundi au vendredi";
  if(l.join()==="6,7")return "Le week-end";
  if(l.length===1)return "Le "+DOW_LONG[l[0]-1];
  return cap(l.map(function(n){return DOW_SHORT[n-1];}).join(" "));
}
function rhythmLabel(d){return d.kind==="weekly"?(d.target||1)+" fois par semaine":hasDays(d)?daysLabel(d.days):"Chaque jour";}
// série en cours : jours prévus cochés d'affilée (une habitude « certains jours » ne casse pas les jours où elle n'est pas prévue)
function streakOf(d){var t=today();return (d.lastDone===t||d.lastDone===prevDue(d,t))?(d.streak||0):0;}
function streakTxt(d,n){return n+(hasDays(d)?" fois de suite":" jours de suite");}
// meilleure série de l'historique : jours prévus d'affilée (habitude du jour), semaines réussies d'affilée (hebdomadaire)
function bestRun(d){
  var h=histOf(d).slice().sort(), best=0, run=0, prev="";
  if(d.kind==="weekly"){
    var tg=d.target||1, cnt={};
    h.forEach(function(x){var w=weekStart(x);cnt[w]=(cnt[w]||0)+1;});
    Object.keys(cnt).sort().forEach(function(w){if(cnt[w]<tg)return;run=(prev&&shift(prev,7)===w)?run+1:1;prev=w;if(run>best)best=run;});
    return best;
  }
  h.forEach(function(x){if(x===prev)return;run=(prev&&prevDue(d,x)===prev)?run+1:1;prev=x;if(run>best)best=run;});
  return best;
}
function dailyRow(x){
  var on=x.d.lastDone===today(), s=streakOf(x.d), ti=cap(x.d.title);
  return '<div class="row'+(on?" done":"")+'">'+checkBtn("daily",x.id,on,(on?"Décocher : ":"Cocher : ")+ti,"","round")+
    '<button type="button" class="body" data-act="edit" data-id="'+esc(x.id)+'"><span class="sr">Modifier : </span>'+
    '<span class="title">'+esc(ti)+'</span>'+(s>1?'<span class="meta"><span class="credit">'+streakTxt(x.d,s)+'</span></span>':"")+'</button></div>';
}
function prioSort(a,b){
  if(!!a.d.prio!==!!b.d.prio)return a.d.prio?-1:1;
  return (a.d.created||0)-(b.d.created||0);
}
function dueCmp(a,b){
  var ad=isDate(a.d.due)?a.d.due:"9999",bd=isDate(b.d.due)?b.d.due:"9999";
  return ad===bd?0:(ad<bd?-1:1);
}
function plainSort(a,b){return dueCmp(a,b)||prioSort(a,b);}
// ordre choisi à la main : les tâches rangées passent avant celles qui ne le sont pas encore
function byOrd(f,fb){
  return function(a,b){
    var ka=a.d[f]!=null,kb=b.d[f]!=null;
    if(ka||kb){var va=ka?a.d[f]:1e5+(a.d.created||0),vb=kb?b.d[f]:1e5+(b.d.created||0);if(va!==vb)return va-vb;}
    return fb(a,b);
  };
}
var ordDSort=byOrd("ordD",prioSort), ordCSort=byOrd("ordC",plainSort);
function sortTasks(a,b){return dueCmp(a,b)||ordDSort(a,b);}
function weekStart(t){var d=parse(t);return shift(t,-((d.getDay()+6)%7));}
function weekCount(d){var ws=weekStart(today()),we=shift(ws,6);return (d.dones||[]).filter(function(x){return x>=ws&&x<=we;}).length;}
function weeklyRow(x){
  var d=x.d,n=weekCount(d),tg=d.target||1,on=(d.dones||[]).indexOf(today())>=0,ti=cap(d.title),pips="";
  for(var i=0;i<tg;i++)pips+='<i'+(i<n?' class="on"':"")+'></i>';
  return '<div class="row'+(n>=tg?" reached":"")+'">'+checkBtn("weekly",x.id,on,(on?"Annuler la séance d'aujourd'hui : ":"Séance faite aujourd'hui : ")+ti,"","round")+
    '<button type="button" class="body" data-act="edit" data-id="'+esc(x.id)+'"><span class="sr">Modifier : </span>'+
    '<span class="title">'+esc(ti)+'</span><span class="meta"><span class="pips" aria-hidden="true">'+pips+'</span><span'+(n>=tg?' class="credit"':"")+'>'+n+' sur '+tg+' cette semaine</span></span></button></div>';
}
function block(title,count,rowsHtml,cls){
  return '<section class="block"><div class="sh"><h2 class="'+(cls||"")+'">'+esc(title)+'</h2><span class="n">'+count+'</span></div><div class="list">'+rowsHtml+'</div></section>';
}

/* ---------- pastille sur l'icône (appli ajoutée à l'écran d'accueil) ---------- */
var badgeLast=-1;
function badgeOk(){return "setAppBadge" in navigator;}
function setBadge(n){
  if(!badgeOk()||n===badgeLast)return;badgeLast=n;
  if(badgeOff())n=0;
  try{(n?navigator.setAppBadge(n):navigator.clearAppBadge()).catch(function(){});}catch(e){}
}

/* ---------- dates et heures tapées dans le titre (piste n° 20) ----------
   « Appeler Marie demain 14h » → date demain, rappel 14:00, titre « Appeler Marie ».
   Reconnu : aujourd'hui, ce soir, demain, après-demain, un jour de la semaine (« lundi », « lundi prochain »),
   « le 12 », « 12 déc. », « 12/12 », « dans 3 jours », « dans une semaine », « la semaine prochaine » ;
   heures « 14h », « 14 h 30 », « 14:30 », « à 9h ». Une heure seule : aujourd'hui si elle n'est pas passée, sinon demain.
   Une heure sans « à » devant n'est prise qu'entre 6 h et 23 h et pas suivie de « de » (« 2h de sport » reste une durée). */
var NLP_MONTHS=[["janvier","janv","jan"],["février","fevrier","févr","fevr","fév","fev"],["mars"],["avril","avr"],["mai"],["juin"],["juillet","juil"],["août","aout"],["septembre","sept","sep"],["octobre","oct"],["novembre","nov"],["décembre","decembre","déc","dec"]];
// baseDay : le jour déjà choisi dans la fiche (14 déc. : une heure seule, « sport 18h », reste sur ce jour)
function parseWhen(text,nowDate,baseDay){
  var s=String(text||""), t=today(), now=nowDate||new Date(), due="", time="", cuts=[];
  var W="(?:^|\\s)", E="(?=$|[\\s,.;!?])";   // limites de mot (\b ne connaît pas les accents)
  function take(re,fn){
    if(due&&fn.isDate)return;
    var m=re.exec(s);if(!m)return;
    var r=fn(m);if(r===false)return;
    cuts.push([m.index,m.index+m[0].length]);
  }
  function grab(re,isDate,fn){fn.isDate=isDate;take(re,fn);}
  function dayFrom(d){due=d;}
  // dates
  grab(new RegExp(W+"(?:pour\\s+)?(?:après|apres)[-\\s]demain"+E,"i"),true,function(){dayFrom(shift(t,2));});
  grab(new RegExp(W+"(?:pour\\s+)?demain"+E,"i"),true,function(){dayFrom(shift(t,1));});
  grab(new RegExp(W+"(?:pour\\s+)?(?:aujourd['’]hui|ce\\s+soir)"+E,"i"),true,function(){dayFrom(t);});
  grab(new RegExp(W+"(?:pour\\s+)?la\\s+semaine\\s+prochaine"+E,"i"),true,function(){dayFrom(shift(t,7));});
  grab(new RegExp(W+"dans\\s+(\\d{1,3}|un|une|deux|trois)\\s+(jours?|semaines?)"+E,"i"),true,function(m){
    var n={un:1,une:1,deux:2,trois:3}[m[1].toLowerCase()]||+m[1];if(!n)return false;
    dayFrom(shift(t,n*(/^s/i.test(m[2])?7:1)));
  });
  grab(new RegExp(W+"(?:(?:pour|ce|le)\\s+)?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(\\s+prochain)?"+E,"i"),true,function(m){
    var want=DOW_LONG.indexOf(m[1].toLowerCase())+1, cur=isoDow(t), n=(want-cur+7)%7;if(n===0)n=7;
    dayFrom(shift(t,n));
  });
  var mon=NLP_MONTHS.map(function(a){return a.join("|");}).join("|");
  grab(new RegExp(W+"(?:(?:pour\\s+)?le\\s+)?(\\d{1,2})(?:er)?\\s+("+mon+")\\.?(?:\\s+(\\d{4}))?"+E,"i"),true,function(m){
    var mi=-1,w=m[2].toLowerCase();NLP_MONTHS.forEach(function(a,i){if(a.indexOf(w)>=0)mi=i;});
    return setDM(+m[1],mi,m[3]?+m[3]:0);
  });
  grab(new RegExp(W+"(?:(?:pour\\s+)?le\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?"+E,"i"),true,function(m){
    var y=m[3]?(+m[3]<100?2000+(+m[3]):+m[3]):0;return setDM(+m[1],+m[2]-1,y);
  });
  grab(new RegExp(W+"(?:pour\\s+)?le\\s+(\\d{1,2})(?:er)?"+E,"i"),true,function(m){
    var dd=+m[1];if(dd<1||dd>31)return false;var p=parse(t),y=p.getFullYear(),mo=p.getMonth();
    if(dd<p.getDate()){mo++;if(mo>11){mo=0;y++;}}
    var last=new Date(y,mo+1,0).getDate();if(dd>last)return false;
    dayFrom(iso(new Date(y,mo,dd)));
  });
  function setDM(dd,mi,y){
    if(mi<0||mi>11||dd<1||dd>31)return false;
    var py=parse(t).getFullYear(), yy=y||py;
    if(new Date(yy,mi+1,0).getDate()<dd)return false;
    var d=iso(new Date(yy,mi,dd));if(!y&&d<t)d=iso(new Date(py+1,mi,dd));
    dayFrom(d);
  }
  // heure
  var hm=null;
  var re1=new RegExp(W+"(?:à|a|vers)\\s+(\\d{1,2})(?:\\s?h\\s?(\\d{2})?|:(\\d{2}))"+E,"i").exec(s);
  var re2=new RegExp(W+"(\\d{1,2})(?:\\s?h\\s?(\\d{2})?|:(\\d{2}))(?!\\s+(?:de|d['’]))"+E,"i").exec(s);
  if(re1&&+re1[1]<24)hm=[re1,+re1[1],+(re1[2]||re1[3]||0)];
  else if(re2&&+re2[1]>=6&&+re2[1]<24)hm=[re2,+re2[1],+(re2[2]||re2[3]||0)];
  if(hm&&hm[2]<60){
    time=(hm[1]<10?"0":"")+hm[1]+":"+(hm[2]<10?"0":"")+hm[2];
    cuts.push([hm[0].index,hm[0].index+hm[0][0].length]);
    if(!due&&isDate(baseDay)&&baseDay!==t)due=baseDay;
    if(!due){var past=now.getHours()*60+now.getMinutes()>=hm[1]*60+hm[2];due=past?shift(t,1):t;}
  }
  if(!due)return null;
  // titre sans les mots repérés
  cuts.sort(function(a,b){return b[0]-a[0];});
  var rest=s;cuts.forEach(function(c){rest=rest.slice(0,c[0])+" "+rest.slice(c[1]);});
  rest=rest.replace(/\s+/g," ").replace(/\s+([,.;!?])/g,"$1").replace(/^[\s,;:-]+|[\s,;:-]+$/g,"").trim();
  return {due:due,time:time,rest:rest};
}
function whenLabel(p){
  var n=diffDays(p.due,today()), d=n===0?"aujourd'hui":n===1?"demain":n===2?"après-demain":n<7?fmt(p.due,{weekday:"long"}):fmt(p.due,parse(p.due).getFullYear()===parse(today()).getFullYear()?{weekday:"long",day:"numeric",month:"long"}:{day:"numeric",month:"long",year:"numeric"});
  if(p.time){var hh=+p.time.slice(0,2),mm=p.time.slice(3);d+=" à "+hh+" h"+(mm==="00"?"":" "+mm);}
  return d;
}
