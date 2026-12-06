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
      if(x.ok&&Array.isArray(x.j.cours)){
        var ev=x.j.cours.slice(0,3000), chg=typeof coursDiff==="function"?coursDiff(c.u===h&&c.at?c:null,ev):{};
        coursKeep({u:h,at:Date.now(),ev:ev,chg:chg.all||{}});render();coursPaint();
        if(chg.fresh&&chg.fresh.length&&typeof coursChgToast==="function")coursChgToast(chg.fresh);
        return true;}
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
function coursPaint(){if(typeof sheet!=="undefined"&&sheet&&sheet.kind==="cours")renderSheet();if(state.jmode==="edt")renderJour();}

/* ---------- sur le Jour ---------- */
function coursRow(x,day,i,past,cur){
  var tm=x.a?"Journée":esc(x.s||"")+(x.e?'<small>'+esc(x.e)+'</small>':"");
  var tag=cur?'<span class="cnow">En cours</span>':x.k==="mod"?'<span class="ctag">Modifié</span>':x.k==="new"?'<span class="ctag">Nouveau</span>':x.k==="del"?'<span class="ctag del">Annulé</span>':"";
  var hw=typeof coursHw==="function"?coursHw(x,day):0;
  return '<div class="row crow'+(past?" past":"")+(cur?" now":"")+(x.k==="del"?" gone":"")+'"><span class="ctime">'+tm+'</span>'+
    '<button type="button" class="body tline" data-act="cours-info" data-id="'+esc(day)+'" data-i="'+i+'"><span class="title">'+tag+'<span class="ct-t">'+esc(x.t)+'</span>'+
    (hw?'<small class="chw">'+hw+(hw>1?" devoirs à rendre":" devoir à rendre")+'</small>':"")+'</span>'+
    (x.l?'<span class="side"><span class="sc">'+esc(x.l)+'</span></span>':"")+'<span class="sr">. Détails du cours</span></button></div>';
}
function coursBlock(day){
  var l=coursDay(day);if(!l.length)return "";
  var now="";if(day===today()){var d=new Date();now=String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");}
  var left=l.filter(function(x){return x.k!=="del"&&(!now||x.a||(x.e||x.s)>now);}).length, tot=l.filter(function(x){return x.k!=="del";}).length;
  return foldBlock("jour:cours","Cours",day===today()&&left!==tot?left+" sur "+tot:tot,
    l.map(function(x,i){return coursRow(x,day,i,!!now&&!x.a&&(x.e||x.s)<=now);}).join(""));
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
  var h='<div class="sh-head">'+(sheet.back?'<button type="button" class="btn ghost small" data-act="ac-open">Retour</button>':'<button type="button" class="btn ghost small" data-act="close-sheet">Fermer</button>')+'<h2 id="sh-h">Emploi du temps</h2><span class="u-sp78"></span></div>'+
    '<div class="hint u-mt0">Colle le lien iCal (.ics) de ton emploi du temps. Tes cours s\'affichent dans Jour › Emploi du temps, et dans ta journée à côté de tes tâches. Closer lit ton calendrier sans jamais le modifier.</div>'+
    '<div class="addcat"><input type="url" id="sh-cours" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://… .ics" aria-label="Lien iCal de ton emploi du temps" value="'+esc(dr.url!==undefined?dr.url:u)+'">'+
    '<button type="submit" class="btn">'+(u?"Changer":"Ajouter")+'</button></div>';
  if(dr.msg)h+='<div class="acbox" role="alert">'+esc(dr.msg)+'</div>';
  if(u){
    var st=coursBusy?"Lecture de ton emploi du temps…":mine&&c.err?c.err:mine&&c.at?coursSub()+" · mis à jour à "+hm(c.at):"Lecture de ton emploi du temps…";
    h+='<div class="hint u-mt0" role="status">'+esc(st)+'</div>'+
      '<div class="stack"><button type="button" class="btn ghost" data-act="cours-refresh"'+(coursBusy?" disabled":"")+'>Actualiser maintenant</button>'+
      '<button type="button" class="btn ghost danger" data-act="cours-off">Retirer l\'emploi du temps</button></div>'+
      (typeof coursRapHTML==="function"?coursRapHTML():"");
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
  coursRefresh(true).then(function(ok){if(!ok)return;
    // 6 déc. : ajouté depuis le Jour, on ferme la fiche et on montre tout de suite la vue « Emploi du temps »
    if(sheet&&sheet.kind==="cours"&&!sheet.back){state.jmode="edt";closeSheet();render();}
    showToast("Emploi du temps ajouté : retrouve-le dans Jour › Emploi du temps.",true);});
}
/* ---------- Jour › Emploi du temps (6 déc., retour de Maxence : « une catégorie pour ne voir que mon emploi du temps ») ----------
   Un sélecteur en haut du Jour : « Ma journée » (tâches, habitudes, et les cours du jour) ou « Emploi du temps » (les cours seuls).
   Sans lien, la vue explique et ouvre la fiche d'ajout : c'est là qu'on découvre l'import, sans passer par les Réglages. */
function edtOn(){return coursOn()&&state.jmode==="edt";}
function jSeg(){
  if(!coursOn())return "";
  var m=state.jmode==="edt";
  return '<div class="segc jseg" role="radiogroup" aria-label="Afficher">'+
    '<button type="button" role="radio" aria-checked="'+!m+'" data-act="jmode" data-v="jour">Ma journée</button>'+
    '<button type="button" role="radio" aria-checked="'+m+'" data-act="jmode" data-v="edt">Emploi du temps</button></div>';
}
function hmMin(x){var m=/^(\d\d):(\d\d)$/.exec(x||"");return m?+m[1]*60+ +m[2]:null;}
function durTxt(n){var h=Math.floor(n/60),m=n%60;return h?h+" h"+(m?" "+String(m).padStart(2,"0"):""):m+" min";}
function nowHM(){var d=new Date();return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");}
function coursReady(){var u=coursUrl(),c=coursCache();return !!u&&c.u===hsh(u)&&c.at>0;}
// carte noire en mode emploi du temps : ce qui reste aujourd'hui et le prochain cours ; un autre jour : nombre et amplitude
function edtHero(day){
  var t=today(), l=coursFor(day), h='<div class="date">'+esc(cap(fmt(day,{weekday:"long",day:"numeric",month:"long"})))+'</div>';
  if(!coursUrl())return h+'<div class="msg">Ton emploi du temps</div><div class="sub">Tes cours jour par jour, avec l\'heure et la salle, sans rien recopier.</div>';
  if(!l.length)return h+'<div class="msg">'+(coursReady()?"Pas de cours":"Lecture…")+'</div><div class="sub">'+(coursReady()?(day===t?"Rien à l'emploi du temps aujourd'hui.":"Rien à l'emploi du temps ce jour-là."):"Tes cours arrivent dans un instant.")+'</div>';
  var tm=l.filter(function(x){return !x.a&&x.s;}), first=tm[0], last=tm[tm.length-1];
  var span=first?first.s+" – "+(last.e||last.s):"Toute la journée";
  if(day===t){
    var now=nowHM(), left=l.filter(function(x){return x.a||(x.e||x.s)>now;}), cur=tm.filter(function(x){return x.s<=now&&(x.e||x.s)>now;})[0], nx=tm.filter(function(x){return x.s>now;})[0];
    if(!left.length)return h+'<div class="msg">Cours terminés</div><div class="sub">'+l.length+' cours aujourd\'hui. '+esc(cheer(t))+'</div>';
    var info=cur?"En cours : "+cur.t+(cur.e?", jusqu'à "+cur.e:""):nx?"Prochain : "+nx.s+" · "+nx.t+(nx.l?" · "+nx.l:""):span;
    return h+'<div class="count"><div class="num">'+left.length+'</div><div class="lbl">'+(left.length>1?"cours restants":"cours restant")+'<span>'+esc(first?"fin à "+(last.e||last.s):"aujourd'hui")+'</span></div></div><div class="sub">'+esc(info)+'</div>';
  }
  return h+'<div class="count"><div class="num">'+l.length+'</div><div class="lbl">cours<span>'+esc(span)+'</span></div></div>';
}
// la liste du jour : les cours dans l'ordre, les pauses entre deux cours, le cours en cours mis en avant
function edtList(day){
  if(!coursUrl())return '<div class="emptyst"><b>Ajoute ton emploi du temps</b><p>Colle le lien iCal (.ics) de ton école, de Google Agenda ou de Calendrier Apple. Tes cours s\'affichent ici et dans ta journée, et se mettent à jour tout seuls.</p>'+
    '<button type="button" class="btn small" data-act="cours-open">Ajouter mon emploi du temps</button></div>';
  var c=coursCache(), l=coursDay(day), t=today(), now=day===t?nowHM():"", rows="", prev=null;
  l.forEach(function(x,i){
    var ps=hmMin(x.s), pe=prev&&hmMin(prev.e||prev.s);
    if(x.k==="del"){rows+=coursRow(x,day,i,false,false);return;}
    if(prev&&!x.a&&!prev.a&&ps!==null&&pe!==null&&ps-pe>=15)rows+='<div class="row cgap" aria-hidden="true"><span class="ctime"></span><span class="gap">Pause · '+durTxt(ps-pe)+'</span></div>';
    var past=!!now&&!x.a&&(x.e||x.s)<=now, cur=!!now&&!x.a&&x.s<=now&&(x.e||x.s)>now;
    rows+=coursRow(x,day,i,past,cur);
    if(!x.a)prev=x;
  });
  var title=day===t?"Aujourd'hui":cap(fmt(day,{weekday:"long",day:"numeric",month:"long"}));
  var nl=l.filter(function(x){return x.k!=="del";}).length;
  var h=l.length?block(title,nl>1?nl+" cours":nl+" cours",rows):block(title,"",'<div class="empty">'+(coursReady()?"Pas de cours ce jour-là.":"Lecture de ton emploi du temps…")+'</div>');
  if(c.u===hsh(coursUrl())&&c.err)h+='<div class="acbox" role="alert">'+esc(c.err)+'</div>';
  var wk=weekStart(day), n=0, mins=0;
  for(var i=0;i<7;i++)coursFor(shift(wk,i)).forEach(function(x){n++;var a=hmMin(x.s),b=hmMin(x.e);if(a!==null&&b!==null&&b>a)mins+=b-a;});
  if(n)h+='<div class="edtweek">Semaine du '+esc(fmt(wk,{day:"numeric",month:"long"}))+' : '+n+' cours'+(mins?", "+durTxt(mins):"")+'</div>';
  h+='<div class="edtfoot"><span role="status">'+esc(coursBusy?"Mise à jour…":c.at&&c.u===hsh(coursUrl())?"Mis à jour à "+hm(c.at):"")+'</span>'+
    '<button type="button" class="chip quiet" data-act="cours-refresh"'+(coursBusy?" disabled":"")+'>Actualiser</button>'+
    '<button type="button" class="chip quiet" data-act="cours-open">Réglages</button></div>';
  return h;
}

// au lancement et au retour dans l'appli : relire si les cours ont plus de 6 h
document.addEventListener("visibilitychange",function(){if(!document.hidden)setTimeout(function(){coursRefresh(false);},1500);});
setTimeout(function(){coursRefresh(false);},2500);
