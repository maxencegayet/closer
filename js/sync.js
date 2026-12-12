/* Closer · Version et mises à jour, compte et synchronisation avec Supabase (conflits compris). */
"use strict";
/* ---------- version, mises à jour ---------- */
/* 4. bouton + : se range au défilement vers le bas */
(function(){var y=window.scrollY,f=document.getElementById("fab");
  addEventListener("scroll",function(){var n=window.scrollY,d=n-y;
    if(n<40||d<-6)f.classList.remove("away");else if(d>6)f.classList.add("away");
    if(Math.abs(d)>6)y=n;},{passive:true});
  addEventListener("hashchange",function(){f.classList.remove("away");});})();

function chkUp(){
  if(location.protocol!=="https:"&&!window.__CLOSER_TEST)return;
  fetch(location.pathname+"?v="+Date.now(),{cache:"no-store"}).then(function(r){return r.text();}).then(function(t){
    var m=t.match(/name="closer-version" content="([^"]+)"/);if(m&&m[1]!==APPV)$("upd").hidden=false;
  }).catch(function(){});
}
$("upd").addEventListener("click",function(){
  $("upd").textContent="Mise à jour…";
  var go=function(){location.reload();}, sw=navigator.serviceWorker;
  // Closer s'ouvre depuis la copie de l'appareil : on attend que la nouvelle version soit copiée et active (5 s au plus),
  // sinon on efface les copies pour que la page rechargée vienne du réseau
  Promise.resolve(syncTimer?syncNow():0).catch(function(){}).then(function(){
    if(!sw||!sw.getRegistration)return;
    return sw.getRegistration().then(function(rg){
      if(!rg)return;
      return new Promise(function(ok){
        var t=setTimeout(function(){ok(false);},5000);
        sw.addEventListener("controllerchange",function(){clearTimeout(t);ok(true);},{once:true});
        rg.update().catch(function(){});
      }).then(function(done){
        if(!done&&window.caches)return caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf("closer-")===0;}).map(function(k){return caches.delete(k);}));});
      });
    });
  }).catch(function(){}).then(go,go);
});
setTimeout(chkUp,2500);
document.addEventListener("visibilitychange",function(){if(!document.hidden)chkUp();});

/* ---------- compte et synchronisation (Supabase, projet Closer) ---------- */
var CFG=window.__CLOSER_CFG||{};
var SB_URL="url" in CFG?CFG.url:"https://jnhykrfvoqyjbajmcwny.supabase.co", SB_KEY="key" in CFG?CFG.key:"sb_publishable_pjIB1C6Uwowi8a7e94FXTA_YO85NySe";
var CONTACT="contact" in CFG?CFG.contact:"closer.todo.app@gmail.com";
var SB=null, SU=null, cst=0, sbTried=false, AS={step:"login",email:"",msg:""}, syncTimer=null, syncing=false, syncAgain=false, lastOk=0, acq=false, showPriv=false;
// bibliothèque Supabase : copie figée hébergée avec l'appli (vendor/, fabriquée par outils/supabase-js.sh),
// jamais chargée depuis un site externe : un site tiers compromis ne peut pas glisser de code dans Closer
var SB_LIB="vendor/supabase-js-2.119.2.js";
var sbMod=window.__CLOSER_SB||function(){return import(new URL(SB_LIB,document.baseURI).href);};
var SK="closer-sync-v1", SY=(function(){try{return JSON.parse(localStorage.getItem(SK))||{};}catch(e){return {};}})();
function sySave(){try{localStorage.setItem(SK,JSON.stringify(SY));}catch(e){}}
function hsh(s){var x=5381;for(var i=0;i<s.length;i++)x=((x<<5)+x+s.charCodeAt(i))|0;return (x>>>0).toString(36)+"."+s.length.toString(36);}
// empreinte d'un élément, indépendante de l'ordre des champs : Supabase (jsonb) renvoie les champs dans un autre
// ordre que celui de l'envoi ; avec JSON.stringify seul, une note qu'on venait d'envoyer semblait « modifiée
// ailleurs », et chaque synchro pendant la frappe créait une copie « (autre appareil) » (corrigé le 25 nov.)
function canon(v){
  if(Array.isArray(v))return v.map(canon);
  if(v&&typeof v==="object"){var o={};Object.keys(v).sort().forEach(function(k){if(v[k]!==undefined)o[k]=canon(v[k]);});return o;}
  return v;
}
function hOf(d){return hsh(JSON.stringify(canon(d)));}
function hOld(d){return hsh(JSON.stringify(d));}
// passage à la nouvelle empreinte : ce qui était à jour le reste ; ce qui avait changé ici reste à envoyer
var SY_V=2;
function syMigrate(){
  if(SY.v===SY_V)return;
  var h={};
  Object.keys(SY.h||{}).forEach(function(id){
    var k=SY.h[id], cur=state.items.get(id);
    if(k==="x")h[id]="x";
    else if(!cur)h[id]=k;                        // supprimé ici, pas encore envoyé : la suppression partira
    else if(hOld(cur)===k)h[id]=hOf(cur);       // déjà à jour sur le serveur
  });                                            // modifié ici depuis : oublié, donc gardé et renvoyé tel quel
  SY.h=h;SY.cf={};SY.v=SY_V;
}
function acOn(){return !!(SB_URL&&SB_KEY);}
// la bibliothèque Supabase (230 Ko) n'est chargée que si on en a besoin : session enregistrée sur l'appareil,
// lien reçu par e-mail (confirmation, mot de passe oublié), ou ouverture des Réglages (sbLoad dans acOpen)
function sbNeeded(){
  var u=String(location.hash)+"&"+String(location.search);
  if(/access_token=|refresh_token=|error_description=|[?&#]code=|token_hash=|type=(recovery|signup|invite|magiclink|email)/.test(u))return true;
  try{return !!localStorage.getItem("closer-auth");}catch(e){return true;}
}
var sbLoading=false;
/* ---------- connexion sans mot de passe : Google, Apple, code par e-mail ----------
   Les boutons Google et Apple n'apparaissent que si le fournisseur est activé dans Supabase
   (Authentication › Sign In / Providers) : lu dans /auth/v1/settings, gardé sur l'appareil pour s'afficher tout de suite. */
var PROV=(function(){try{return JSON.parse(localStorage.getItem("closer-prov")||"{}")||{};}catch(e){return {};}})();
function provLoad(){
  if(!acOn()||!window.fetch)return;
  fetch(SB_URL+"/auth/v1/settings",{headers:{apikey:SB_KEY}}).then(function(r){return r.ok?r.json():null;}).then(function(j){
    if(!j||!j.external)return;
    var p={google:!!j.external.google,apple:!!j.external.apple};
    if(p.google===!!PROV.google&&p.apple===!!PROV.apple)return;
    PROV=p;try{localStorage.setItem("closer-prov",JSON.stringify(p));}catch(e){}
    if(sheet&&sheet.kind==="account"&&!SU)renderSheetSoon();
  }).catch(function(){});
}
// erreur renvoyée dans l'adresse au retour de Google / Apple ou d'un lien d'e-mail
function authUrlErr(){
  var u=String(location.hash).replace(/^#/,"")+"&"+String(location.search).replace(/^\?/,""), m=u.match(/(?:^|&)error_description=([^&]*)/), c=u.match(/(?:^|&)error_code=([^&]*)/);
  if(!m&&!c)return "";
  var d="";try{d=decodeURIComponent((m?m[1]:"").replace(/\+/g," "));}catch(e){}
  var code=c?c[1]:"", l=d.toLowerCase();
  if(code==="otp_expired"||l.indexOf("expired")>=0)return "Ce lien a expiré ou a déjà servi. Demande un nouveau code ci-dessous.";
  if(l.indexOf("cancel")>=0||l.indexOf("denied")>=0)return "Connexion annulée.";
  if(l.indexOf("not enabled")>=0||l.indexOf("unsupported provider")>=0)return "Ce mode de connexion n'est pas encore activé.";
  return "La connexion n'a pas abouti"+(d?" ("+d.slice(0,120)+")":"")+". Réessaie, ou reçois un code par e-mail.";
}
// premier passage d'un compte tout juste créé (Google, Apple ou code) : compté une fois comme « compte créé »
function newUserStat(u){var t=Date.parse(u&&u.created_at||"");if(t&&Date.now()-t<15*60000)stat1("signup");}
function acStart(){
  if(!acOn()||sbTried||SB)return;
  $("ac-btn").hidden=false;stat1Day("open");
  if(sbNeeded())sbLoad();
  // 12 déc. : sans compte, la bibliothèque (déjà dans la copie locale) est préparée au calme, 4 s après l'ouverture,
  // pour ne pas être lue en plein glissement de la fiche quand on ouvre les Réglages
  else setTimeout(function(){if(!SB&&!sbLoading)sbMod().catch(function(){});},4000);
}
function sbLoad(){
  if(!acOn()||sbTried||SB||sbLoading)return;
  sbLoading=true;
  sbMod().then(function(m){
    var ue=authUrlErr();
    SB=m.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:"closer-auth"}});
    provLoad();
    return SB.auth.getSession().then(function(r){
      // retour de Google / Apple refusé, ou lien d'e-mail périmé : on le dit au lieu de rester muet
      if(ue&&!(r&&r.data&&r.data.session)){AS={step:"login",email:"",msg:ue,form:true};setTimeout(acOpen,0);}
      return r;
    });
  }).then(function(r){
    SU=r&&r.data&&r.data.session?r.data.session.user:null;
    if(SU)newUserStat(SU);
    if(SU)setTimeout(pushRefresh,1500);
    SB.auth.onAuthStateChange(function(ev,s){
      if(ev==="PASSWORD_RECOVERY"){AS={step:"newpw",email:"",msg:"Choisis ton nouveau mot de passe."};setTimeout(acOpen,0);}
      var nu=s?s.user:null, ch=(nu&&nu.id)!==(SU&&SU.id);SU=nu;
      if(ch&&SU){newUserStat(SU);if(AS.step!=="newpw")AS={step:"login",email:"",msg:""};}
      if(ch&&SU)setTimeout(function(){syncNow();},0);
      acRefresh();
    });
    if(SU)syncNow();
  }).catch(function(){SB=null;}).then(function(){sbTried=true;sbLoading=false;acRefresh();});
}
function schedSync(ms){if(!SB||!SU||state.mode!=="local")return;clearTimeout(syncTimer);syncTimer=setTimeout(function(){syncTimer=null;syncNow();},ms);}
function storeLocal(){try{localStorage.setItem(LS_KEY,JSON.stringify(Array.from(state.items.entries())));}catch(e){logErr("stockage",e);storageWarn();}}
var syncErr="", syncFails=0;
function isAuthErr(e){var m=String((e&&(e.message||e.msg||e.code))||"");return (e&&(e.status===401||e.code==="PGRST301"||e.code==="PGRST303"))||/jwt|expired|token|unauthor/i.test(m);}
function errText(e){
  if(!navigator.onLine)return "pas de connexion internet";
  var m=String((e&&(e.message||e.msg))||e||"");
  if(/fetch|network|load failed/i.test(m))return "le serveur n'a pas répondu";
  if(isAuthErr(e))return "session expirée";
  return (e&&e.code?e.code+" · ":"")+m.slice(0,120);
}
async function freshSession(force){
  // remet la session à jour avant d'envoyer (Mac sorti de veille, onglet resté ouvert la nuit…)
  var r=force?await SB.auth.refreshSession():await SB.auth.getSession();
  var s=r&&r.data&&r.data.session;
  if(!s){if(force)throw {status:401,message:"session expirée"};return;}
  if(!force&&s.expires_at&&s.expires_at*1000-Date.now()<60000){return freshSession(true);}
  SU=s.user;
}
async function syncOnce(){
  if(SY.uid!==SU.id)SY={uid:SU.id,last:0,h:{},v:SY_V};
  if(!SY.h)SY.h={};
  syMigrate();
  if(!SY.cf)SY.cf={};
  var conflicts=0;
  /* 1. récupérer ce qui a changé ailleurs */
  var since=Math.max(0,(SY.last||0)-5000), from=0, changed=false, maxSeen=SY.last||0;
  for(;;){
    var r=await SB.from("closer_items").select("id,data,deleted,updated_at").gt("updated_at",since).order("updated_at",{ascending:true}).range(from,from+499);
    if(r.error)throw r.error;
    var rows=r.data||[];
    rows.forEach(function(x){
      var cur=state.items.get(x.id), ch=cur?hOf(cur):"x", known=SY.h[x.id];
      var localEdit=known===undefined?!!cur:ch!==known, rh=x.deleted?"x":hOf(x.data);
      if(localEdit&&rh!==ch&&known!==undefined&&rh!==known){
        /* modifié ici ET ailleurs depuis la dernière synchro : on ne jette rien en silence */
        if(!cur&&!x.deleted){state.items.set(x.id,x.data);trashDrop(x.id);SY.h[x.id]=rh;changed=true;}        // supprimé ici, modifié ailleurs : la modification gagne
        else if(cur&&!x.deleted&&cur.kind==="note"&&x.data&&x.data.kind==="note"&&SY.cf[x.id]!==rh){
          // note : la version de cet appareil reste, l'autre est gardée à côté
          var cp=Object.assign({},x.data,{title:(String(x.data.title||"").trim()||noteTitle(x.data))+" (autre appareil)",pinned:false,updated:Date.now()});
          state.items.set(newId(),cp);SY.cf[x.id]=rh;changed=true;conflicts++;
        }
        // tâches, objectifs… : la version de cet appareil est envoyée juste après
      }
      else if(!(localEdit&&rh!==ch)){
        if(x.deleted){if(cur){trashAdd(x.id,cur,true);state.items.delete(x.id);changed=true;}}
        else if(rh!==ch){if(!cur)trashDrop(x.id);state.items.set(x.id,x.data);changed=true;}
        SY.h[x.id]=rh;
      }
      if(x.updated_at>maxSeen)maxSeen=x.updated_at;
    });
    if(rows.length<500)break;from+=500;
  }
  SY.last=maxSeen;
  if(changed){storeLocal();render();if(sheet&&sheet.kind!=="account")renderSheet();}
  if(conflicts)showToast(conflicts>1?conflicts+" notes modifiées sur deux appareils : les deux versions sont dans le Brouillon":"Note modifiée sur deux appareils : les deux versions sont dans le Brouillon",true);
  /* 2. envoyer ce qui a changé ici */
  var up=[];
  state.items.forEach(function(d,id){var hh=hOf(d);if(SY.h[id]!==hh)up.push({o:{user_id:SU.id,id:id,data:d,deleted:false},h:hh});});
  Object.keys(SY.h).forEach(function(id){if(SY.h[id]!=="x"&&!state.items.has(id))up.push({o:{user_id:SU.id,id:id,data:null,deleted:true},h:"x"});});
  for(var i=0;i<up.length;i+=200){
    var part=up.slice(i,i+200);
    var w=await SB.from("closer_items").upsert(part.map(function(u){return u.o;}));
    if(w.error)throw w.error;
    part.forEach(function(u){SY.h[u.o.id]=u.h;});
  }
  sySave();
}
async function syncNow(){
  if(!SB||!SU||state.mode!=="local")return;
  if(syncing){syncAgain=true;return;}
  syncing=true;cst=3;acRefresh();
  try{
    try{await freshSession(false);}catch(e){}
    try{await syncOnce();}
    catch(e){if(!isAuthErr(e))throw e;await freshSession(true);await syncOnce();}
    cst=1;lastOk=Date.now();syncErr="";syncFails=0;
    if(typeof phFlush==="function")phFlush().then(function(){if(typeof phSweep==="function")phSweep();});   // envoi des photos en attente, puis ménage des inutilisées
    if(typeof phHydrate==="function"&&document.getElementById("ne-body"))phHydrate(document.getElementById("ne-body"));   // photos arrivées entre-temps
  }catch(e){
    cst=2;syncErr=errText(e);syncFails++;
    logErr("synchro",e);
  }
  syncing=false;acRefresh();
  if(syncAgain){syncAgain=false;schedSync(300);}
  else if(cst===2&&!document.hidden)schedSync(Math.min(60000,5000*Math.pow(2,syncFails-1)));
}
addEventListener("online",function(){schedSync(500);});
document.addEventListener("visibilitychange",function(){if(document.hidden){if(syncTimer){clearTimeout(syncTimer);syncTimer=null;syncNow();}}else schedSync(0);});
setInterval(function(){if(!document.hidden)schedSync(0);},60000);

function pwRules(p){return [[p.length>=8,"8 caractères"],[/[a-z]/.test(p),"une minuscule"],[/[A-Z]/.test(p),"une majuscule"],[/[0-9]/.test(p),"un chiffre"]];}
function pwOk(p){return pwRules(p).every(function(r){return r[0];});}
function pwHint(p){return "Au moins : "+pwRules(p).map(function(r){return '<span class="'+(r[0]?"on":"")+'">'+(r[0]?"✓ ":"")+r[1]+"</span>";}).join(" · ");}
var WEAK="Mot de passe trop faible : 8 caractères minimum, avec une minuscule, une majuscule et un chiffre.";
function errMsg(e){
  var m=String(e&&e.message||"").toLowerCase();
  var sec=m.match(/after (\d+) seconds?/);if(sec)return "Attends "+sec[1]+" secondes avant de redemander un code.";
  if((e&&e.status===429)||m.indexOf("rate limit")>=0||m.indexOf("seconds")>=0)return "Trop de demandes : réessaie dans quelques minutes.";
  if(m.indexOf("invalid login")>=0)return "E-mail ou mot de passe incorrect.";
  if(m.indexOf("not confirmed")>=0)return "Adresse pas encore confirmée : clique sur le lien reçu par e-mail (regarde aussi les spams), puis reconnecte-toi ici.";
  if(m.indexOf("already registered")>=0||m.indexOf("already been registered")>=0)return "Un compte existe déjà avec cette adresse : connecte-toi.";
  if(m.indexOf("password")>=0&&(m.indexOf("least")>=0||m.indexOf("short")>=0||m.indexOf("weak")>=0||m.indexOf("character")>=0))return WEAK;
  if(m.indexOf("same")>=0&&m.indexOf("password")>=0)return "Choisis un mot de passe différent de l'ancien.";
  if(m.indexOf("fetch")>=0||m.indexOf("network")>=0)return "Pas de connexion internet.";
  if(m.indexOf("token has expired")>=0||m.indexOf("otp")>=0&&m.indexOf("invalid")>=0||m.indexOf("invalid token")>=0)return "Code incorrect ou expiré : vérifie-le, ou demande un nouveau code.";
  if(m.indexOf("signups not allowed")>=0)return "La création de compte est fermée pour le moment.";
  if(m.indexOf("provider is not enabled")>=0||m.indexOf("unsupported provider")>=0)return "Ce mode de connexion n'est pas encore activé.";
  return "Erreur : "+(e&&e.message||"inconnue");
}
function pwField(ac,ph,neu){
  return '<div class="field"><label for="ac-pw">Mot de passe</label><div class="pwrow"><input type="password" id="ac-pw" autocomplete="'+ac+'" placeholder="'+ph+'"'+(neu?' data-neu="1"':'')+'><button type="button" class="eye" data-act="ac-eye">Voir</button></div></div>'+
    (neu?'<div class="hint rules" id="ac-rules">'+pwHint("")+'</div>':"");
}
function emField(){return '<div class="field"><label for="ac-em">E-mail</label><input type="email" id="ac-em" inputmode="email" autocomplete="email" autocapitalize="none" value="'+esc(AS.email||"")+'" placeholder="ton@adresse.fr"></div>';}
function hm(t){return new Date(t).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});}

/* ---------- notifications (rappels à l'heure + récap du matin) ----------
   L'appareil s'abonne avec la clé publique de Supabase ; la fonction « closer-push »
   (supabase/functions/closer-push) envoie les notifications. iPhone : iOS 16.4 ou plus,
   Closer ajouté à l'écran d'accueil. */
var PUSH_URL=SB_URL+"/functions/v1/closer-push", PUSH_KEY="closer-push", MORNING_KEY="closer-morning", EVENING_KEY="closer-evening", pushBusy=false;
function pushOk(){return "serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;}
function pushEndpoint(){try{return localStorage.getItem(PUSH_KEY)||"";}catch(e){return "";}}
function pushOn(){return pushOk()&&Notification.permission==="granted"&&!!pushEndpoint();}
function pushMorning(){try{var v=localStorage.getItem(MORNING_KEY);return v===null?"08:00":v;}catch(e){return "08:00";}}
// récap du soir : désactivé tant qu'on ne choisit pas d'heure
function pushEvening(){try{return localStorage.getItem(EVENING_KEY)||"";}catch(e){return "";}}
function b64uBytes(s){s=s.replace(/-/g,"+").replace(/_/g,"/");s+="===".slice((s.length+3)%4);var r=atob(s),a=new Uint8Array(r.length);for(var i=0;i<r.length;i++)a[i]=r.charCodeAt(i);return a;}
async function pushPublicKey(){
  var r=await SB.rpc("closer_vapid_public");
  if(r&&r.data)return r.data;
  var g=await fetch(PUSH_URL).then(function(x){return x.json();}).catch(function(){return null;});   // crée les clés au tout premier appel
  return g&&g.publicKey;
}
async function pushSave(sub){
  var j=sub.toJSON(), tz="Europe/Paris";
  try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||tz;}catch(e){}
  var row={endpoint:j.endpoint,user_id:SU.id,p256dh:j.keys.p256dh,auth:j.keys.auth,tz:tz,morning:pushMorning()||null};
  if(pushEvening())row.evening=pushEvening();
  var r=await SB.from("closer_push").upsert(row);
  if(r.error)throw r.error;
  try{localStorage.setItem(PUSH_KEY,j.endpoint);}catch(e){}
}
// Service worker actif pour l'abonnement. Chrome (Mac, PC) refuse subscribe() quand l'enregistrement n'a plus
// de service worker actif (mise à jour en cours, données du site effacées, enregistrement perdu) :
// on le réenregistre si besoin et on attend qu'il soit activé.
async function pushReg(force){
  var sw=navigator.serviceWorker, reg=force?null:await sw.getRegistration();
  if(!reg||!reg.active&&!reg.installing&&!reg.waiting)reg=await sw.register("sw.js");
  if(!reg.active){
    var w=reg.installing||reg.waiting;
    if(w)await new Promise(function(ok){
      var t=setTimeout(ok,10000);
      function f(){if(w.state==="activated"||w.state==="redundant"){clearTimeout(t);w.removeEventListener("statechange",f);ok();}}
      w.addEventListener("statechange",f);f();
    });
  }
  return reg.active?reg:await sw.ready;
}
async function pushSubscribe(pk){
  var reg=await pushReg(), sub=await reg.pushManager.getSubscription();
  if(sub)return sub;
  var opt={userVisibleOnly:true,applicationServerKey:b64uBytes(pk)};
  try{return await reg.pushManager.subscribe(opt);}
  catch(e){
    // « no active Service Worker » : on réenregistre et on réessaie une fois
    if(!/service worker/i.test(String(e&&e.message||e)))throw e;
    reg=await pushReg(true);
    return await reg.pushManager.subscribe(opt);
  }
}
// Doit être appelé directement par le toucher (sinon l'iPhone refuse de demander l'autorisation)
function pushEnable(){
  if(!pushOk())return;
  if(!SU||!SB){showToast("Connecte-toi d'abord pour recevoir des rappels.",true);return;}
  if(pushBusy)return;pushBusy=true;
  Promise.resolve(Notification.requestPermission()).then(async function(perm){
    if(perm!=="granted"){showToast("Notifications refusées : autorise Closer dans les réglages "+(isIOS()?"du téléphone.":"du navigateur."),true);return;}
    var pk=await pushPublicKey();if(!pk)throw new Error("service de notifications pas encore prêt");
    var sub=await pushSubscribe(pk);
    await pushSave(sub);
    showToast("Notifications activées",true);
  }).catch(function(e){logErr("notifications",e);showToast("Impossible d'activer les notifications ("+((e&&e.message)||e)+").",true);})
    .then(function(){pushBusy=false;if(sheet&&sheet.kind==="account")renderSheet();});
}
async function pushDisable(){
  var ep=pushEndpoint();
  try{var reg=await navigator.serviceWorker.ready, s=await reg.pushManager.getSubscription();if(s)await s.unsubscribe();}catch(e){logErr("notifications",e);}
  try{if(ep&&SB)await SB.from("closer_push").delete().eq("endpoint",ep);}catch(e){logErr("notifications",e);}
  try{localStorage.removeItem(PUSH_KEY);}catch(e){}
  showToast("Notifications désactivées",true);
  if(sheet&&sheet.kind==="account")renderSheet();
}
async function pushSetMorning(v){
  try{localStorage.setItem(MORNING_KEY,v);}catch(e){}
  var ep=pushEndpoint();
  if(ep&&SB){var r=await SB.from("closer_push").update({morning:v||null}).eq("endpoint",ep);if(r.error)logErr("notifications",r.error);}
}
async function pushSetEvening(v){
  var old=pushEvening();
  try{localStorage.setItem(EVENING_KEY,v);}catch(e){}
  var ep=pushEndpoint();
  if(ep&&SB){var r=await SB.from("closer_push").update({evening:v||null}).eq("endpoint",ep);
    if(r.error){logErr("notifications",r.error);try{localStorage.setItem(EVENING_KEY,old);}catch(e){}showToast("Le récap du soir n'a pas pu être enregistré. Réessaie plus tard.",true);}}
}
async function pushTest(){
  var ep=pushEndpoint();if(!ep)return;
  try{
    // la fonction vérifie que l'appareil appartient bien au compte connecté (jeton de session)
    var ses=SB?(await SB.auth.getSession()).data.session:null;
    if(!ses){showToast("Connecte-toi pour envoyer une notification d'essai.",true);return;}
    var r=await fetch(PUSH_URL,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+ses.access_token},body:JSON.stringify({test:ep})});
    var j=await r.json().catch(function(){return {};});
    if(r.ok&&j.ok)showToast("Notification d'essai envoyée : elle arrive dans quelques secondes.",true);
    else if(r.status===401)showToast("Session expirée : reconnecte-toi puis réessaie.",true);
    else{if(r.status===404){try{localStorage.removeItem(PUSH_KEY);}catch(e){}}showToast("L'essai n'est pas parti"+(j.error?" ("+j.error+")":"")+". Réactive les notifications.",true);if(sheet&&sheet.kind==="account")renderSheet();}
  }catch(e){logErr("notifications",e);showToast("Pas de réseau : essai impossible.",true);}
}
// À l'ouverture : garde l'abonnement à jour (il peut changer, et le fuseau aussi)
async function pushRefresh(){
  if(!pushOk()||!SU||!SB||Notification.permission!=="granted"||!pushEndpoint())return;
  try{var reg=await navigator.serviceWorker.ready, s=await reg.pushManager.getSubscription();
    if(s)await pushSave(s);else{localStorage.removeItem(PUSH_KEY);}
  }catch(e){logErr("notifications",e);}
}

