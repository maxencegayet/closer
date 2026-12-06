/* Closer · emploi du temps importé (6 déc. 2026, audit n° 5, action 1).
   L'étudiant colle le lien iCal de son emploi du temps (école, Google Agenda, Calendrier Apple) dans Réglages ›
   Emploi du temps. La fonction Supabase « closer-cours » lit le fichier (un navigateur ne peut pas le lire lui-même)
   et renvoie les cours de J-7 à J+70. Les cours s'affichent sur le Jour, en lecture seule.
   Le lien est rangé dans les préférences (prefs.cours : suit le compte sur tous les appareils) ;
   les cours reçus sont gardés sur l'appareil (closer-cours), relus toutes les 6 h et à la demande. */
"use strict";
var COURS_KEY="closer-cours", COURS_EVERY=6*3600*1000, coursBusy=false, coursMem=null;
function coursUrl(){var u=prefs().cours;return typeof u==="string"?u:"";}
function coursOn(){return typeof SB_URL==="string"&&!!SB_URL;}
function coursCache(){
  if(coursMem)return coursMem;
  try{var c=JSON.parse(localStorage.getItem(COURS_KEY)||"null");if(c&&Array.isArray(c.ev))return (coursMem=c);}catch(e){}
  return (coursMem={u:"",at:0,ev:[]});
}
function coursKeep(c){coursMem=c;try{localStorage.setItem(COURS_KEY,JSON.stringify(c));}catch(e){}}
// les cours d'un jour, seulement s'ils viennent du lien actuel
function coursFor(day){
  var u=coursUrl();if(!u)return [];
  var c=coursCache();if(c.u!==hsh(u)){if(!coursBusy)setTimeout(function(){coursRefresh(false);},0);return [];}
  return c.ev.filter(function(x){return x&&x.d===day&&typeof x.t==="string";});
}
function coursCheck(u){
  u=String(u||"").trim();if(/^webcals?:\/\//i.test(u))u=u.replace(/^webcals?:/i,"https:");
  try{var x=new URL(u);return x.protocol==="https:"&&x.hostname.indexOf(".")>0?x.href:"";}catch(e){return "";}
}
/* relire le calendrier : force = tout de suite (bouton, lien changé) ; sinon seulement si les cours ont plus de 6 h */
function coursRefresh(force){
  var u=coursUrl();
  if(!u||!coursOn()||coursBusy)return Promise.resolve(false);
  var c=coursCache(), h=hsh(u);
  if(!force&&c.u===h&&Date.now()-c.at<COURS_EVERY)return Promise.resolve(false);
  if(!force&&navigator.onLine===false)return Promise.resolve(false);
  coursBusy=true;coursPaint();
  var tz="Europe/Paris";try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||tz;}catch(e){}
  return fetch(SB_URL+"/functions/v1/closer-cours",{method:"POST",headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:"Bearer "+SB_KEY},body:JSON.stringify({url:u,tz:tz})})
    .then(function(r){return r.json().catch(function(){return {};}).then(function(j){return {ok:r.ok,status:r.status,j:j};});})
    .then(function(x){
      coursBusy=false;
      if(coursUrl()!==u)return false;   // lien changé pendant la lecture
      if(x.ok&&Array.isArray(x.j.cours)){coursKeep({u:h,at:Date.now(),ev:x.j.cours.slice(0,3000)});render();coursPaint();return true;}
      var msg=x.status===422?"Ce lien ne donne pas un calendrier. Vérifie que c'est bien le lien iCal (.ics).":x.status===400?"Lien refusé : il doit commencer par https:// ou webcal://.":"Impossible de lire ton emploi du temps pour le moment.";
      coursKeep(Object.assign({},c.u===h?c:{u:h,at:0,ev:[]},{err:msg,errAt:Date.now()}));coursPaint();return false;
    },function(e){
      coursBusy=false;logErr("cours",e);
      if(coursUrl()===u){coursKeep(Object.assign({},c.u===h?c:{u:h,at:0,ev:[]},{err:"Pas de connexion : tes derniers cours connus restent affichés.",errAt:Date.now()}));coursPaint();}
      return false;
    });
}
function coursSet(u){
  var p=prefs();if(u)p.cours=u;else delete p.cours;save("prefs",p);
  if(!u){coursKeep({u:"",at:0,ev:[]});render();}
}
// rafraîchit la fiche « Emploi du temps » si elle est ouverte
function coursPaint(){if(typeof sheet!=="undefined"&&sheet&&sheet.kind==="cours")renderSheet();}

/* ---------- sur le Jour ---------- */
function coursRow(x,past){
  var tm=x.a?"Journée":esc(x.s||"")+(x.e?'<small>'+esc(x.e)+'</small>':"");
  return '<div class="row crow'+(past?" past":"")+'"><span class="ctime">'+tm+'</span>'+
    '<div class="body tline"><span class="title">'+esc(x.t)+'</span>'+(x.l?'<span class="side"><span class="sc">'+esc(x.l)+'</span></span>':"")+'</div></div>';
}
function coursBlock(day){
  var l=coursFor(day);if(!l.length)return "";
  var now="";if(day===today()){var d=new Date();now=String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");}
  var left=l.filter(function(x){return !now||x.a||(x.e||x.s)>now;}).length;
  return foldBlock("jour:cours","Cours",day===today()&&left!==l.length?left+" sur "+l.length:l.length,
    l.map(function(x){return coursRow(x,!!now&&!x.a&&(x.e||x.s)<=now);}).join(""));
}

/* ---------- Réglages › Emploi du temps ---------- */
function coursSub(){
  var u=coursUrl();if(!u)return "Tes cours sur le Jour, depuis le lien iCal de ton école";
  var c=coursCache();if(c.u!==hsh(u))return "Lecture en cours…";
  var t=today(), n=c.ev.filter(function(x){return x.d>=t;}).length;
  return n?n+" cours à venir":"Aucun cours à venir";
}
function coursHTML(){
  var u=coursUrl(), c=coursCache(), mine=u&&c.u===hsh(u), dr=sheet.draft||{};
  var h='<div class="sh-head"><button type="button" class="btn ghost small" data-act="ac-open">Retour</button><h2 id="sh-h">Emploi du temps</h2><span class="u-sp78"></span></div>'+
    '<div class="hint u-mt0">Colle le lien iCal (.ics) de ton emploi du temps. Tes cours s\'affichent sur le Jour, à côté de tes tâches. Closer ne modifie rien dans ton calendrier.</div>'+
    '<div class="addcat"><input type="url" id="sh-cours" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://… .ics" aria-label="Lien iCal de ton emploi du temps" value="'+esc(dr.url!==undefined?dr.url:u)+'">'+
    '<button type="submit" class="btn">'+(u?"Changer":"Ajouter")+'</button></div>';
  if(dr.msg)h+='<div class="acbox" role="alert">'+esc(dr.msg)+'</div>';
  if(u){
    var st=coursBusy?"Lecture de ton emploi du temps…":mine&&c.err?c.err:mine&&c.at?coursSub()+" · mis à jour à "+hm(c.at):"Lecture de ton emploi du temps…";
    h+='<div class="hint u-mt0" role="status">'+esc(st)+'</div>'+
      '<div class="stack"><button type="button" class="btn ghost" data-act="cours-refresh"'+(coursBusy?" disabled":"")+'>Actualiser maintenant</button>'+
      '<button type="button" class="btn ghost danger" data-act="cours-off">Retirer l\'emploi du temps</button></div>';
  }
  h+='<details class="hint"><summary>Où trouver ce lien ?</summary>'+
    '<p><b>École</b> : dans ton emploi du temps en ligne, cherche « Exporter », « iCal », « S\'abonner » ou « Synchroniser », puis copie le lien.</p>'+
    '<p><b>Google Agenda</b> (sur ordinateur) : Paramètres › clique sur ton agenda › « Adresse secrète au format iCal ».</p>'+
    '<p><b>Calendrier Apple</b> : sur iCloud.com ou sur Mac, partage le calendrier en « Calendrier public » et copie le lien (webcal://…).</p>'+
    '<p>Ce lien est personnel : il ne sert qu\'à lire tes cours, et il suit ton compte Closer sur tes appareils.</p></details>';
  return h;
}
function coursSubmit(){
  var el=$("sh-cours"), v=coursCheck(el&&el.value);
  if(!v){sheet.draft={url:el?el.value:"",msg:"Ce lien ne convient pas : il doit commencer par https:// ou webcal://."};renderSheet();if($("sh-cours"))$("sh-cours").focus();return;}
  sheet.draft={};
  if(v!==coursUrl())coursSet(v);
  renderSheet();
  coursRefresh(true).then(function(ok){if(ok)showToast("Emploi du temps ajouté : tes cours sont sur le Jour.",true);});
}
// au lancement et au retour dans l'appli : relire si les cours ont plus de 6 h
document.addEventListener("visibilitychange",function(){if(!document.hidden)setTimeout(function(){coursRefresh(false);},1500);});
setTimeout(function(){coursRefresh(false);},2500);
