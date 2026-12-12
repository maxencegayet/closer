/* Closer · Guide d'utilisation (Réglages › Guide), présentation au premier lancement, bulles d'aide affichées une seule fois.
   Les captures guide/<écran>-clair|sombre.webp sont fabriquées par guide/fabriquer.py depuis l'appli elle-même
   (à relancer après un changement d'interface) ; les numéros des légendes (« pts ») suivent les repères posés par ce script. */
"use strict";
var GUIDE=[
  {id:"jour",t:"Le Jour",s:"Ce qu'il te reste aujourd'hui",ic:"sun",
   txt:"Closer s'ouvre sur le Jour : tes cours d'aujourd'hui en haut, puis tes tâches, devoirs et habitudes. Touche + en bas pour ajouter.",
   pts:["Ma journée ou Emploi du temps : choisis ce que tu vois.","Ce qui te reste aujourd'hui. La barre avance à chaque coche.","Les 7 prochains jours : touche un jour pour le voir, glisse vers la droite pour revoir la semaine passée."]},
  {id:"taches",t:"Tâches et devoirs",s:"Ajouter, cocher, trier",ic:"plus",
   txt:"Touche + en bas pour ajouter. Écris la date dans le titre, comme « Rendre le dossier lundi 14h » : Closer la comprend. Un devoir est une tâche rangée par matière.",
   pts:["Filtres : seulement les devoirs, ou une catégorie.","Trier par date, catégorie ou matière, ou ranger à la main.","Touche le rond pour cocher. Sur iPhone, glisse vers la droite pour cocher, vers la gauche pour passer à demain."]},
  {id:"habitudes",t:"Habitudes",s:"Tenir le rythme",ic:"sync",
   txt:"+ › Habitude : chaque jour, certains jours, ou un nombre de fois par semaine. Coche-la sur le Jour, suis-la dans Progrès.",
   pts:["Ta série en cours.","Les 4 dernières semaines, une case par semaine, pleine quand c'est réussi.","La semaine en cours."]},
  {id:"objectifs",t:"Objectifs",s:"Un cap sur quelques mois",ic:"chart",
   txt:"+ › Objectif : un stage, un examen, une course. Découpe-le en tâches, chaque coche le fait avancer. Tout est dans Progrès.",
   pts:["Où tu en es.","Les jours qui restent avant l'échéance.","Ajoute une tâche directement dans l'objectif."]},
  {id:"edt",t:"Emploi du temps",s:"Tes cours, sans rien recopier",ic:"cal",
   txt:"Colle une fois le lien iCal (.ics) de ton école, de Google Agenda ou de Calendrier Apple : tes cours s'affichent et se mettent à jour tout seuls. Pour l'ajouter : Jour › Emploi du temps, ou Réglages › Emploi du temps.",
   pts:["En haut du Jour, « Emploi du temps » n'affiche que tes cours.","Le cours en cours. Touche un cours pour ses détails ou pour ajouter un devoir pour ce cours.","Un point par cours : touche un jour pour voir ses cours. En bas de la liste, « Réglages » change le lien."]},
  {id:"brouillon",t:"Brouillon",s:"Notes rapides",ic:"folder",
   txt:"Des notes, comme dans Notes. Dans une note, « Aa » met en forme et « + » ajoute une photo ou un fichier.",
   pts:["Recherche : le mot est surligné dans la liste et dans la note.","Dossiers : « Gérer » pour en créer.","Touche une note pour l'ouvrir, glisse-la vers la gauche pour la supprimer."]},
  {id:"compte",t:"Synchronisation",s:"Sur tous tes appareils",ic:"user",
   txt:"Sans compte, tout reste sur cet appareil. Avec un compte, tes éléments passent tout seuls de ton téléphone à ton ordinateur, et tu reçois les rappels. Pour te connecter : Réglages › Se connecter ou créer un compte.",
   pts:["Connexion avec Google, en un geste.","Ou ton adresse e-mail.","Tu reçois un code à 6 chiffres à taper dans Closer, sans mot de passe. Le compte se crée tout seul la première fois."]},
  {id:"claude",t:"Closer dans Claude",s:"Demande à Claude, l'appli suit",ic:"claude",
   txt:"Avec un compte Closer, ajoute Closer comme connecteur dans Claude : écris « ajoute un devoir de maths pour jeudi » ou « qu'est-ce que j'ai cette semaine ? », et tout arrive dans Closer. Des exemples sur maxencegayet.github.io/closer/claude.html.",
   pts:["Réglages › Claude (connecte-toi d'abord à ton compte).","Les étapes, à suivre dans Claude : Personnaliser › Connecteurs.","L'adresse à coller dans Claude. « Copier l'adresse » juste en dessous, puis un lien vers des exemples et une page à partager."]}
];
var TOUR_KEY="closer-tour", TIPS_KEY="closer-tips", TIPS_ON="closer-tips-on";
/* 7 déc. (Maxence) : les bulles ne s'affichent que si on les demande dans le guide (interrupteur « Bulles d'aide ») */
function tipsOn(){try{return localStorage.getItem(TIPS_ON)==="1";}catch(e){return false;}}
function guideImg(id,cls){
  var g=GUIDE.filter(function(x){return x.id===id;})[0];
  return '<img class="'+(cls||"gimg")+'" src="guide/'+id+'-'+(isDark()?"sombre":"clair")+'.webp" width="390" height="640" alt="'+esc("Capture : "+(g?g.t:""))+'" decoding="async">';
}
function guideHTML(dr){
  var back=sheet&&sheet.back, sec=dr&&dr.sec, g=GUIDE.filter(function(x){return x.id===sec;})[0], h;
  if(!g){
    h='<div class="sh-head">'+(back?'<button type="button" class="btn ghost small" data-act="ac-open">Retour</button>':'<button type="button" class="btn ghost small" data-act="close-sheet">Fermer</button>')+'<h2 id="sh-h">Guide</h2><span class="u-sp78"></span></div>'+
      '<p class="hint u-mt0">Chaque fonction de Closer en une image, avec ses repères.</p>'+
      sGroup("",GUIDE.map(function(x){return '<button type="button" class="srow" data-act="gd-sec" data-v="'+x.id+'">'+sIcon(x.ic)+'<span class="sl">'+esc(x.t)+'<small>'+esc(x.s)+'</small></span>'+CHEV+'</button>';}).join(""))+
      sGroup("",'<button type="button" class="srow" data-act="gd-tour">'+sIcon("news")+'<span class="sl">Revoir la présentation<small>Les 4 écrans du premier lancement</small></span>'+CHEV+'</button>'+
        '<button type="button" class="srow" data-act="gd-tips" role="switch" aria-checked="'+tipsOn()+'">'+sIcon("send")+'<span class="sl">Bulles d\'aide<small>Un conseil sur les boutons clés de chaque écran, une fois chacun</small></span><span class="sw" aria-hidden="true"><i></i></span></button>');
    return h;
  }
  var i=GUIDE.indexOf(g), nx=GUIDE[i+1];
  h='<div class="sh-head"><button type="button" class="btn ghost small" data-act="gd-sec" data-v="">Guide</button><h2 id="sh-h">'+esc(g.t)+'</h2><span class="u-sp78"></span></div>'+
    '<figure class="gfig">'+guideImg(g.id)+'</figure>'+
    '<ol class="gpts">'+g.pts.map(function(p,k){return '<li><span class="gnum" aria-hidden="true">'+(k+1)+'</span><span>'+esc(p)+'</span></li>';}).join("")+'</ol>'+
    '<p class="gtxt">'+esc(g.txt)+'</p>';
  if(g.id==="edt"&&typeof coursOn==="function"&&coursOn()&&!coursUrl())h+='<button type="button" class="btn" data-act="set-cours">Ajouter mon emploi du temps</button>';
  if(g.id==="claude")h+='<a class="btn" href="claude.html" target="_blank" rel="noopener">Voir des exemples</a>';
  if(nx)h+='<button type="button" class="btn ghost" data-act="gd-sec" data-v="'+nx.id+'">Suivant : '+esc(nx.t)+'</button>';
  return h;
}
/* ---------- présentation au premier lancement : 4 écrans, qu'on peut passer ---------- */
var TOUR=[
  {img:"jour",t:"Bienvenue dans Closer",p:"Tes tâches, devoirs, habitudes et objectifs au même endroit. Le Jour te montre ce qu'il te reste aujourd'hui."},
  {img:"taches",t:"Ajoute avec +",p:"Écris par exemple « Rendre le dossier lundi » : la date est comprise. Touche le rond pour cocher, ou glisse la tâche vers la droite."},
  {img:"edt",t:"Ton emploi du temps",p:"Colle le lien iCal de ton école : tes cours s'affichent sur le Jour. Touche « Emploi du temps » en haut du Jour pour ne voir qu'eux.",edt:1},
  {img:"compte",t:"Sur tous tes appareils",p:"Un compte, facultatif, garde tout en phase entre ton téléphone et ton ordinateur. Le guide, avec des bulles d'aide si tu veux, t'attend dans les Réglages : la roue en haut à droite."}
];
function tourHTML(dr){
  var i=Math.max(0,Math.min(TOUR.length-1,dr.i||0)), s=TOUR[i], last=i===TOUR.length-1;
  return '<div class="sh-head"><span class="u-sp78"></span><h2 id="sh-h" class="sr">Présentation de Closer</h2><span class="tour-n" aria-hidden="true">'+(i+1)+' / '+TOUR.length+'</span>'+
      (last?'<span class="u-sp78"></span>':'<button type="button" class="btn ghost small" data-act="gd-end">Passer</button>')+'</div>'+
    '<figure class="gfig tour">'+guideImg(s.img,"gimg")+'</figure>'+
    '<div class="tour-t" role="group" aria-label="'+(i+1)+' sur '+TOUR.length+'"><h3>'+esc(s.t)+'</h3><p>'+esc(s.p)+'</p></div>'+
    '<div class="tour-dots" aria-hidden="true">'+TOUR.map(function(x,k){return '<i'+(k===i?' class="on"':"")+'></i>';}).join("")+'</div>'+
    (last?tourAddHTML():'<div class="stack">'+(s.edt&&typeof coursOn==="function"&&coursOn()&&!coursUrl()?'<button type="button" class="btn ghost" data-act="gd-edt">Ajouter mon emploi du temps</button>':"")+
      '<button type="button" class="btn" data-act="gd-next">Suivant</button></div>');
}
function tourDone(){try{localStorage.setItem(TOUR_KEY,"1");}catch(e){}}
function tourSeen(){try{return localStorage.getItem(TOUR_KEY)==="1";}catch(e){return true;}}
function aideOff(){return !!window.__CLOSER_TEST&&!window.__CLOSER_AIDE;}
// au lancement : seulement sur un appareil tout neuf (aucun élément) ; avec des éléments, on ne la montrera jamais
function tourMaybe(){
  if(tourSeen()||aideOff())return;
  if(state.mode==="loading"){setTimeout(tourMaybe,400);return;}
  var has=false;state.items.forEach(function(v,k){if(k!=="prefs")has=true;});
  if(has||(typeof SU!=="undefined"&&SU)){tourDone();return;}
  if(sheet)return;
  tourDone();openSheet({mode:"edit",kind:"tour",draft:{i:0}});
}
function guideAct(act,b){
  if(act==="gd-open"||act==="gd-sec"){
    var g={mode:"edit",kind:"guide",draft:{sec:act==="gd-sec"?b.dataset.v||"":""},back:act==="gd-open"?!!sheet:!!(sheet&&sheet.back)};
    if(sheet){sheet=g;renderSheet();$("sheet").scrollTop=0;$("sheet").focus();}else openSheet(g,b);
    return;
  }
  if(act==="gd-next"&&sheet){sheet.draft.i=(sheet.draft.i||0)+1;renderSheet();$("sheet").focus();return;}
  if(act==="gd-end"){closeSheet();tipSoon(900);return;}
  if(act==="gd-tour"){sheet={mode:"edit",kind:"tour",draft:{i:0}};renderSheet();$("sheet").scrollTop=0;$("sheet").focus();return;}
  if(act==="gd-add"){sheet={mode:"new",kind:b.dataset.k,draft:blankDraft()};renderSheet();stat1("sheet_open");setTimeout(function(){$("sh-title").focus();},80);return;}
  if(act==="gd-edt"){sheet={mode:"edit",kind:"cours",draft:{}};renderSheet();$("sheet").scrollTop=0;$("sheet").focus();return;}
  if(act==="gd-tips"){var on=!tipsOn();try{if(on){localStorage.setItem(TIPS_ON,"1");localStorage.removeItem(TIPS_KEY);}else localStorage.removeItem(TIPS_ON);}catch(e){}
    renderSheet();if(on)showToast("Bulles d'aide activées : ferme le guide, elles apparaissent sur chaque écran.",true);else tipHide(false);return;}
  if(act==="gd-tip-ok"){tipHide(true);return;}
}
/* ---------- bulles d'aide : une seule fois chacune, sur l'élément concerné, une à la fois ---------- */
function touchy(){try{return matchMedia("(pointer: coarse)").matches;}catch(e){return false;}}
var TIPS=[
  {id:"edt",v:"jour",q:'#jseg [data-v="edt"]',ok:function(){return state.jmode!=="edt";},
   t:function(){return coursUrl()?"Touche « Emploi du temps » pour ne voir que tes cours.":"Ton emploi du temps se met ici : touche « Emploi du temps », puis colle le lien de ton école.";}},
  {id:"coche",v:"jour",q:'#l-jour .row:not(.done) [data-act="task"]',
   t:function(){return touchy()?"Touche le rond pour cocher. Glisse la tâche vers la droite pour la cocher, vers la gauche pour la passer à demain.":"Coche le rond quand c'est fait. Touche le titre pour modifier la tâche.";}},
  {id:"edtcours",v:"jour",q:'#l-jour .crow [data-act="cours-info"]',ok:function(){return state.jmode==="edt";},
   t:function(){return "Touche un cours pour voir ses détails ou ajouter un devoir pour ce cours.";}},
  {id:"tri",v:"taches",q:"#tsort",t:function(){return "Trie par date, catégorie ou matière, ou range tes tâches à la main.";}},
  {id:"devoirs",v:"taches",q:'#chips [data-id="Devoirs"]',t:function(){return "« Devoirs » n'affiche que tes devoirs, rangés par matière.";}},
  {id:"objectif",v:"objectifs",q:'#l-goals [data-act="goal-fold"]',t:function(){return "Touche un objectif pour voir ses tâches et en ajouter.";}},
  {id:"note",v:"brouillon",q:"#l-notes .nwrap",t:function(){return touchy()?"Glisse une note vers la gauche pour la supprimer. Dans une note, « Aa » met en forme et « + » ajoute une photo.":"Dans une note, « Aa » met en forme et « + » ajoute une photo ou un fichier. « Faire le tri » supprime plusieurs notes.";}}
];
function tipsSeen(){try{var l=JSON.parse(localStorage.getItem(TIPS_KEY)||"[]");return Array.isArray(l)?l:[];}catch(e){return [];}}
function tipSeen(id){var l=tipsSeen();if(l.indexOf(id)<0){l.push(id);try{localStorage.setItem(TIPS_KEY,JSON.stringify(l));if(TIPS.every(function(x){return l.indexOf(x.id)>=0;}))localStorage.removeItem(TIPS_ON);}catch(e){}}}
var tipEl=null, tipCur=null, tipTimer=null, tipTarget=null;
function tipSoon(ms){clearTimeout(tipTimer);if(aideOff()||!tipsOn())return;tipTimer=setTimeout(tipShow,ms||900);}
function tipVisible(el){
  if(!el||!el.getClientRects().length)return false;
  var r=el.getBoundingClientRect();return r.width>0&&r.top>60&&r.bottom<innerHeight-110;
}
function tipShow(){
  if(!tipsOn()||tipEl||sheet||document.hidden||state.mode==="loading"||state.noteOpen||state.tmenu||!tourSeen()||aideOff())return;
  var seen=tipsSeen();
  for(var k=0;k<TIPS.length;k++){
    var x=TIPS[k];
    if(seen.indexOf(x.id)>=0||(x.v!=="*"&&x.v!==curView)||(x.ok&&!x.ok()))continue;
    var el=document.querySelector(x.q);
    if(!tipVisible(el))continue;
    tipOpen(x,el);return;
  }
}
function tipOpen(x,el){
  tipCur=x;tipTarget=el;
  var d=document.createElement("div");
  d.className="tip";d.setAttribute("role","status");
  d.innerHTML='<p>'+esc(x.t())+'</p><button type="button" class="btn small" data-act="gd-tip-ok">OK</button><i class="tip-a" aria-hidden="true"></i>';
  document.body.appendChild(d);tipEl=d;tipPlace();
  requestAnimationFrame(function(){if(tipEl)tipEl.classList.add("on");});
}
function tipPlace(){
  if(!tipEl||!tipTarget)return;
  if(!document.contains(tipTarget)){var n=document.querySelector(tipCur.q);if(!n){tipHide(false);return;}tipTarget=n;}
  var r=tipTarget.getBoundingClientRect(), w=Math.min(300,innerWidth-24), bh=tipEl.offsetHeight, below=r.top<innerHeight/2;
  var left=Math.max(12,Math.min(innerWidth-w-12,r.left+r.width/2-w/2)), top=below?r.bottom+12:r.top-bh-12;
  tipEl.style.width=w+"px";tipEl.style.left=left+"px";tipEl.style.top=Math.max(8,top)+"px";
  tipEl.classList.toggle("up",!below);
  var a=tipEl.querySelector(".tip-a");a.style.left=Math.max(16,Math.min(w-28,r.left+r.width/2-left-6))+"px";
}
// seen : la bulle a été lue (OK, ou un geste ailleurs) ; sinon elle reviendra plus tard (écran changé avant de la voir)
function tipHide(seen){
  if(!tipEl)return;
  if(seen&&tipCur)tipSeen(tipCur.id);
  var d=tipEl;tipEl=null;tipCur=null;tipTarget=null;
  d.classList.remove("on");setTimeout(function(){d.remove();},reduce.matches?0:160);
}
document.addEventListener("pointerdown",function(ev){if(tipEl&&!tipEl.contains(ev.target))tipHide(true);},true);
document.addEventListener("keydown",function(ev){if(ev.key==="Escape"&&tipEl)tipHide(true);});
addEventListener("resize",function(){tipPlace();});
addEventListener("scroll",function(){if(tipEl&&!tipVisible(tipTarget))tipHide(false);else tipPlace();},{passive:true});
// appelé à chaque changement d'écran (route) : la bulle de l'écran précédent part, celle du nouvel écran vient après un instant
function aideRoute(){if(tipEl)tipHide(false);tipSoon(1200);}
