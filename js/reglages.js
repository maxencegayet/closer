/* Closer · Page Réglages, bilan de la semaine, statistiques anonymes. */
"use strict";
/* ---------- Réglages ---------- */
var IC={
  tag:'<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  send:'<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
  bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  badge:'<rect x="3.5" y="6.5" width="14" height="14" rx="4"/><circle cx="18" cy="6" r="3"/>',
  chart:'<path d="M5 20V11M12 20V4M19 20v-7"/>',
  data:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  key:'<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2 2"/>',
  out:'<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  news:'<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>',
  shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  home:'<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M12 9v6M9 12h6"/>',
  sync:'<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>',
  theme:'<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  pal:'<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.5 1.7-1.5H17a4 4 0 0 0 4-4c0-4.5-4-8.2-9-8.2z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10.5" cy="7.3" r="1.2" fill="currentColor"/><circle cx="15" cy="7.8" r="1.2" fill="currentColor"/>',
  cal:'<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  fx:'<path d="M4 10v4h3l5 4V6L7 10z"/><path d="M16 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>',
  book:'<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21a2 2 0 0 1 2-2h13v2H6"/><path d="M9 8h6"/>',
  opts:'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'
};
var CHEV='<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
var NEWS=[
  ["7 déc.","Nouveau : Réglages › Guide d'utilisation. Chaque fonction (Jour, tâches, habitudes, objectifs, emploi du temps, Brouillon, synchronisation) expliquée avec une capture annotée. Des bulles d'aide apparaissent aussi une seule fois sur les boutons clés, comme « Emploi du temps » en haut du Jour."],
  ["7 déc.","Connexion plus simple : « Continuer avec Google », ou ton e-mail et un code à 6 chiffres à taper dans Closer, sans mot de passe. Le compte est créé tout seul la première fois. Ton mot de passe actuel marche toujours (« Avec un mot de passe »)."],
  ["6 déc.","Ton emploi du temps a sa propre vue : en haut du Jour, touche « Emploi du temps » pour ne voir que tes cours, avec le cours en cours, les pauses et ta semaine. Pas encore de lien ? La vue t'explique comment l'ajouter. Closer n'envoie plus tes tâches vers un calendrier : il lit seulement ton emploi du temps."],
  ["6 déc.","Nouveau : ton emploi du temps dans Closer. Réglages › Emploi du temps, colle le lien iCal de ton école (ou de Google Agenda, Calendrier Apple) : tes cours s'affichent sur le Jour, avec l'heure et la salle, au-dessus de tes tâches."],
  ["3 déc.","Jour plus lisible : la carte noire est plus basse et « Premiers pas » passe sous ta liste, ta première tâche se voit tout de suite. Les tâches importantes ont un drapeau (plus de « ! » qui faisait penser à une erreur). Les jours abrégés s'écrivent « dim. » sans espace en trop."],
  ["2 déc.","Corrections : une photo ajoutée sur Mac ne se perd plus quand le navigateur ferme son stockage ; « Supprimer » une photo propose « Annuler » ; sur ordinateur, un clic dans un lien de note permet de modifier son texte (⌘-clic l'ouvre) ; plus d'erreur de son sur iPhone."],
  ["2 déc.","Photo en plein écran : les boutons tiennent dans l'écran de l'iPhone et le fond est noir, la note ne se voit plus derrière."],
  ["1 déc.","Photo en plein écran : pince avec deux doigts pour zoomer sur la photo seule (l'écran ne s'agrandit plus en entier), fais-la glisser d'un doigt, touche deux fois pour zoomer ou revenir. Les tailles sont rangées sous « Taille »."],
  ["1 déc.","Brouillon : ajoute des liens. Colle une adresse (sur un mot sélectionné, il devient le lien), tape-la puis une espace, ou utilise « Lien » dans « Aa » (⌘K sur Mac). Toucher un lien l'ouvre dans ton navigateur. Sur Mac, les photos choisies depuis « Photos » dans le sélecteur s'ajoutent mieux."],
  ["1 déc.","Brouillon : les photos d'iPhone (format HEIC) s'ajoutent maintenant depuis le Mac. Nouveau : choisis la taille d'une photo dans la note (Petite, Moyenne, Grande ou Pleine largeur en la touchant ; sur ordinateur, tire aussi la poignée à sa droite)."],
  ["1 déc.","Correction sur ordinateur (Chrome, appli installée) : activer les notifications ne s'arrête plus sur « no active Service Worker »."],
  ["28 nov.","Brouillon : toucher une couleur de surlignage déjà active l'enlève, « × » enlève aussi le surlignage d'un bout de passage, et la couleur choisie s'affiche active même avant de taper."],
  ["27 nov.","L'onglet Objectifs devient « Progrès » : le bilan de ta semaine en tête, puis tes objectifs et tes habitudes. Réglages plus courts, avec « Une remarque ? » pour m'écrire en deux secondes. Fiche d'ajout allégée : « Rappel » et « Répéter » sont sous « Plus d'options » tant que tu ne t'en sers pas."],
  ["26 nov.","Nouveau : Réglages › Mes données › Récemment supprimés. Ce que tu supprimes y reste 30 jours, même depuis un autre appareil ; « Remettre » le replace où il était. Sur le Jour, le compteur des habitudes compte aussi celles de la semaine."],
  ["26 nov.","Sécurité renforcée : Closer ne charge plus rien depuis un site extérieur, la page refuse tout envoi vers un site inconnu, et l'import d'une sauvegarde écarte les éléments douteux."],
  ["26 nov.","Sur iPhone, le champ « Autre date » d'une tâche ou d'un devoir ne dépasse plus de la fiche."],
  ["26 nov.","Sur ordinateur, le survol d'une tâche ou d'une habitude remplit maintenant toute la carte, jusqu'à ses coins arrondis."],
  ["25 nov.","Entretien : la police de Closer s'affiche de nouveau partout, le vert « fait » est plus lisible, et les Réglages rappellent d'exporter une sauvegarde de temps en temps."],
  ["25 nov.","Nouveau : Réglages › Univers. Six ambiances de couleurs douces (Sauge, Nude, Bleu poudré, Lavande, Vieux rose, Nuit), chacune avec sa matière (marbre, ardoise, chêne, terre cuite…), en clair comme en sombre, déclinées dans toute l'appli : carte du jour, titres, filtres, étiquettes, jauges, grille des habitudes, réglages."],
  ["25 nov.","Brouillon sur iPhone : pendant que tu écris, la page ne bouge plus, seule la note défile, et l'en-tête reste fixe en haut. Les photos et fichiers que tu enlèves d'une note (ou d'une note supprimée) sont aussi effacés de ton téléphone et de ton compte, et tout part avec le compte si tu le supprimes."],
  ["25 nov.","Brouillon : l'en-tête de la note suit le clavier sans retard et ne laisse plus voir le texte derrière lui."],
  ["25 nov.","Brouillon : « Aa » et « + » sont maintenant en haut de la note, à côté de l'épingle, toujours à portée et jamais cachés par le clavier. « + » propose Photothèque, Prendre une photo ou Choisir les fichiers. Pour supprimer une note : glisse-la vers la gauche dans la liste."],
  ["25 nov.","Brouillon : la barre au-dessus du clavier a maintenant ses boutons Photo, Appareil photo et Fichier (trombone), sans étape en plus. Elle est collée au clavier."],
  ["25 nov.","Brouillon : touche une photo pour l'agrandir, la supprimer ou l'enregistrer. Les styles actifs (gras, surligné…) s'affichent dans la barre : touche-les pour les arrêter. Sur Mac, ⌘V colle une capture d'écran et tu peux glisser des photos ou des fichiers dans la note ; les raccourcis sont affichés dans « Aa ». Sur iPhone, un fichier joint s'ouvre avec le menu de partage (Enregistrer dans Fichiers, ouvrir dans…)."],
  ["25 nov.","Brouillon : nouvelle barre au-dessus du clavier, comme dans Notion. « Aa » pour le gras, l'italique, le souligné, le barré et le surlignage ; « + » pour ajouter une photo (photothèque ou appareil photo) ou un fichier (PDF, documents…)."],
  ["25 nov.","Brouillon sur ordinateur : la corbeille au survol est remplacée par « Faire le tri ». Coche les notes, puis « Supprimer » (« Annuler » les remet ; Échap pour sortir). Sur iPhone, glisser une note vers la gauche colore maintenant toute sa place en rouge."],
  ["25 nov.","Brouillon : la barre de mise en forme n'apparaît qu'avec une sélection, en haut de l'écran quand le clavier est ouvert, loin du mot sélectionné. Le bouton « Tâche » est retiré. Les coins arrondis de la liste des notes sont corrigés."],
  ["25 nov.","Brouillon : la barre de mise en forme n'apparaît que quand tu sélectionnes des mots. En écrivant, il ne reste que le bouton « Tâche », discret, à droite. Sur iPhone, elle ne passe plus sous la barre d'iOS au-dessus du clavier."],
  ["25 nov.","Brouillon : mise en forme du texte. Sélectionne un passage puis gras, italique, souligné, barré ou surligné (jaune, vert, bleu, rose, orange) avec la barre en bas. Sur ordinateur : ⌘ ou Ctrl + B, I, U ; + Maj + X pour barrer, + Maj + H pour surligner. Coller ne garde que le texte."],
  ["25 nov.","Brouillon : glisse une note vers la gauche pour la supprimer (« Annuler » la remet). Sur ordinateur, une corbeille apparaît au survol. Nouveau réglage « Toutes les options d'un coup » (Réglages › Préférences) : la fiche d'une tâche montre tout, sans passer par « Plus d'options »."],
  ["25 nov.","Correction : écrire dans le Brouillon en étant connecté ne crée plus de copies « (autre appareil) » à chaque mot. Les copies déjà créées peuvent être supprimées."],
  ["24 nov.","Écris la date dans le titre : « Appeler la banque demain 14h », « Rendre le dossier lundi », « le 12 », « 3 déc. ». Closer la comprend et l'enlève du titre (touche « Ignorer » si ce n'était pas une date). Nouveau bouton « Ajouter et en saisir une autre » pour enchaîner plusieurs tâches. Et une note libre sur chaque tâche (détails, lien, adresse), dans « Plus d'options »."],
  ["24 nov.","Toucher un rappel ouvre simplement Closer sur le Jour."],
  ["24 nov.","Correction sur iPhone : dans la fiche, « Rappel à » et « Répéter » ne se chevauchent plus."],
  ["24 nov.","Correction : si Closer restait ouvert pendant la nuit, le Jour affichait encore la veille au réveil. Il passe maintenant tout seul au nouveau jour."],
  ["24 nov.","Habitudes sur des jours précis (ex. lundi, mercredi, vendredi) : elles n'apparaissent que ces jours-là, sans casser ta série. Grille des habitudes plus lisible, une case par semaine, et ton record sur chaque habitude. Objectifs atteints rangés dans une section repliée. Dans les Réglages, le bilan de ta semaine remplace les statistiques ; le dimanche, il s'affiche aussi sur le Jour."],
  ["24 nov.","Heures rapides (9 h, 12 h, 18 h) sous « Rappel à ». Nouveau récap du soir, avec ce qui est prévu demain (Réglages › Notifications). Barre de la journée continue quand il y a plus de 10 choses à faire, et écran de lancement aux couleurs de Closer sur iPhone."],
  ["24 nov.","Sur le Jour, « Sans date, à caser » est repliée par défaut : touche le titre pour l'ouvrir. Closer est maintenant testé aussi dans le moteur de Safari, et les rappels sont vérifiés automatiquement à chaque mise en ligne."],
  ["24 nov.","Fais glisser la bande des jours vers la droite pour revoir la semaine passée. Une tâche répétée chaque jour qu'on a manquée revient d'elle-même à aujourd'hui. « Ranger à la main » se fait en faisant glisser la poignée. Petit repère sur les tâches qui font avancer un objectif. Fiche plus compacte : le type en une barre, « Rappel à » et « Répéter » côte à côte."],
  ["24 nov.","Tâches qui se répètent (tous les jours, du lundi au vendredi, chaque semaine ou chaque mois) : cocher garde une trace et passe à la prochaine date. Rappel à l'heure pour les habitudes. Premiers pas guidés et écrans vides plus clairs."],
  ["24 nov.","La fiche prévient quand un « Rappel à » ne pourra pas arriver parce que les notifications ne sont pas activées sur l'appareil."],
  ["24 nov.","Retards à part sur le Jour, avec « Tout reporter à aujourd'hui ». Glisse une tâche vers la droite pour la cocher, vers la gauche pour la reporter à demain. « Annuler » après chaque coche. Le + rejoint la barre du bas, le titre de l'onglet remplace « Closer », et les options rares de la fiche sont repliées."],
  ["24 nov.","Notifications : un rappel à l'heure choisie pour une tâche (« Rappel à » dans la fiche) et un récap du matin. À activer dans Réglages › Notifications, Closer ajouté à l'écran d'accueil."],
  ["23 nov.","Corrigé sur iPhone : faire défiler les dates dans une fiche ne la ferme plus, et la page ne glisse plus de côté."],
  ["23 nov.","Thème clair par défaut, avec le choix Clair, Sombre ou Auto dans Réglages › Apparence. Page Tâches rangée : sections Aujourd'hui, Demain, Cette semaine, Plus tard, repliables ; date et catégorie à droite de chaque ligne."],
  ["23 nov.","Tâches et devoirs réunis dans un seul onglet, tri rangé dans un menu, mode sombre automatique, points dans l'agenda, carte du jour plus claire. Synchro : une note modifiée sur deux appareils garde ses deux versions."],
  ["23 nov.","Closer marche de nouveau sans réseau. Objectifs repliables. Recherche du Brouillon : le mot est surligné dans la liste et dans la note, avec flèches pour passer d'un passage à l'autre."],
  ["23 nov.","Objectifs : étapes et tâches reliées réunies dans une seule liste, avec un ajout directement dans la liste. Curseur de saisie de nouveau bien placé sur iPhone."],
  ["17 nov.","Une tâche fermée par erreur reste en brouillon ; petite vibration, son et coche quand tu enregistres."],
  ["17 nov.","Réglages repensés : rouage, statistiques, préférences au même endroit, guide « écran d'accueil »."],
  ["17 nov.","Brouillon façon Notes : notes repliées, dossiers, épingles, recherche, ligne → tâche."],
  ["17 nov.","Synchro plus fiable, bloc Habitudes, historique sur 4 semaines, pastille sur l'icône."],
  ["16 nov.","Version iPhone : plein écran, gestes, glisser une fiche vers le bas pour la fermer."],
  ["16 nov.","Comptes et synchronisation entre tous tes appareils."],
  ["Novembre","Premières versions : Jour, Devoirs, Tâches, Objectifs et Brouillon."]
];
var setOpen={};
function sIcon(k,cls){return '<span class="si'+(cls?" "+cls:"")+'"><svg viewBox="0 0 24 24" aria-hidden="true">'+IC[k]+'</svg></span>';}
function sRow(act,icon,label,opt){
  opt=opt||{};
  var sw=opt.sw!==undefined, attrs=sw?' role="switch" aria-checked="'+(!!opt.sw)+'"':(opt.exp!==undefined?' aria-expanded="'+(!!opt.exp)+'"':"");
  return '<button type="button" class="srow'+(opt.danger?" danger":"")+'" data-act="'+act+'"'+attrs+'>'+sIcon(icon,opt.danger?"red":"")+
    '<span class="sl">'+esc(label)+(opt.sub?'<small>'+esc(opt.sub)+'</small>':"")+'</span>'+
    (opt.val!==undefined?'<span class="sv">'+esc(String(opt.val))+'</span>':"")+
    (sw?'<span class="sw" aria-hidden="true"><i></i></span>':opt.noChev?"":CHEV)+'</button>';
}
function trashSub(){var n=trashAll().length;return n?n+(n>1?" éléments":" élément")+" · récupérables pendant 30 jours":"Vide · ce que tu supprimes y reste 30 jours";}
function sGroup(label,rows,note){return '<section class="sgroup">'+(label?'<h3 class="slab">'+esc(label)+'</h3>':"")+'<div class="slist">'+rows+'</div>'+(note?'<p class="snote">'+note+'</p>':"")+'</section>';}
function standalone(){try{return navigator.standalone===true||matchMedia("(display-mode: standalone)").matches;}catch(e){return false;}}
function isIOS(){return /iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);}
function badgeOff(){try{return localStorage.getItem("closer-badge-off")==="1";}catch(e){return false;}}
/* ---------- bilan de la semaine (lundi → dimanche) : en tête de l'onglet Progrès, et sur le Jour le dimanche ---------- */
function weekRecap(ws){
  var t=today(), we=shift(ws,6), end=we<t?we:t, tasks=byKind("task");
  var inW=function(x,a,b){return isDate(x)&&x>=a&&x<=b;};
  var done=tasks.filter(function(x){return x.d.done&&inW(x.d.doneOn,ws,we);});
  var before=tasks.filter(function(x){return x.d.done&&inW(x.d.doneOn,shift(ws,-7),shift(ws,-1));}).length;
  // habitudes : fait / prévu jusqu'à aujourd'hui (le dimanche : toute la semaine)
  var habs=byKind("daily").concat(byKind("weekly")).map(function(x){
    var d=x.d, h=histOf(d), n=h.filter(function(y){return inW(y,ws,end);}).length, tg=0;
    if(d.kind==="weekly")tg=d.target||1;else for(var i=0;shift(ws,i)<=end;i++)if(habDue(d,shift(ws,i)))tg++;
    return {t:cap(d.title),n:Math.min(n,tg||n),tg:tg};
  }).filter(function(x){return x.tg>0;});
  var hn=habs.reduce(function(a,x){return a+x.n;},0), ht=habs.reduce(function(a,x){return a+x.tg;},0);
  return {ws:ws,we:we,done:done.length,before:before,goal:done.filter(function(x){return x.d.goal;}).length,habs:habs,hn:hn,ht:ht,
    late:tasks.filter(function(x){return !x.d.done&&isDate(x.d.due)&&x.d.due<t;}).length};
}
function recapHTML(R,onJour){
  var diff=R.done-R.before, cmp=!R.before&&!R.done?"":diff>0?"+"+diff+" par rapport à la semaine dernière":diff<0?diff+" par rapport à la semaine dernière":"autant que la semaine dernière";
  var h='<div class="rec-top"><b>'+R.done+'</b><span>'+(R.done>1?"tâches faites":"tâche faite")+(cmp?'<small>'+esc(cmp)+'</small>':"")+'</span></div>';
  if(R.ht)h+='<div class="rec-row"><span>Habitudes</span><b>'+R.hn+' sur '+R.ht+'</b></div>'+
    '<div class="rec-habs">'+R.habs.map(function(x){return '<span class="'+(x.n>=x.tg?"ok":"")+'">'+esc(x.t)+' '+x.n+'/'+x.tg+'</span>';}).join("")+'</div>';
  if(R.goal)h+='<div class="rec-row"><span>Pour tes objectifs</span><b>'+R.goal+(R.goal>1?" tâches":" tâche")+'</b></div>';
  if(R.late)h+='<div class="rec-row late"><span>Encore en retard</span><b>'+R.late+(R.late>1?" tâches":" tâche")+'</b></div>';
  var per='Du '+fmt(R.ws,{weekday:"short",day:"numeric"})+' au '+fmt(R.we,{weekday:"short",day:"numeric",month:"long"});
  if(onJour==="page")return '<section class="block"><div class="sh"><h2>Ta semaine</h2><span class="n">'+esc(per)+'</span></div><div class="rec">'+h+'</div></section>';
  return onJour
    ? '<section class="rec onj" aria-label="Bilan de ta semaine"><div class="rec-h"><b>Ta semaine</b><span>'+esc(per)+'</span><button type="button" class="linkbtn" data-act="recap-off">Masquer</button></div>'+h+'</section>'
    : '<section class="sgroup"><h3 class="slab">Ta semaine</h3><div class="rec"><div class="rec-h"><span>'+esc(per)+'</span></div>'+h+'</div></section>';
}
// le dimanche, le bilan s'affiche aussi en haut du Jour (masquable jusqu'au dimanche suivant)
var RECAP_KEY="closer-recap-off";
function recapCard(){
  var t=today();
  if(isoDow(t)!==7||state.mode==="loading")return "";
  try{if(localStorage.getItem(RECAP_KEY)===t)return "";}catch(e){}
  var R=weekRecap(weekStart(t));
  if(!R.done&&!R.hn)return "";
  return recapHTML(R,true);
}
function acHTML(){
  var h='<div class="sh-head"><button type="button" class="btn ghost small" data-act="close-sheet">Fermer</button><h2 id="sh-h">Réglages</h2><span class="u-sp78"></span></div>';

  /* 1. Compte */
  if(!acOn()){/* comptes désactivés : rien à afficher ici */}
  else if(!SB){h+='<div class="acbox">'+(sbTried?"Compte indisponible pour le moment (pas de connexion internet ?). Tes données restent sur cet appareil.":"Chargement…")+'</div>';}
  else if(SU&&AS.step==="newpw"){
    h+='<section class="sgroup"><h3 class="slab">Nouveau mot de passe</h3>'+pwField("new-password","Nouveau mot de passe",1)+
      '<div class="stack"><button type="submit" class="btn">Enregistrer le mot de passe</button><button type="button" class="btn ghost" data-act="ac-back">Annuler</button></div></section>';
  }else if(SU){
    var st=cst===1?"Connecté · synchronisé"+(lastOk?" à "+hm(lastOk):""):cst===3?"Connecté · synchronisation…":cst===2?(syncErr==="session expirée"?"Session expirée : déconnecte-toi puis reconnecte-toi":"Synchro en échec ("+(syncErr||"erreur inconnue")+") · nouvel essai automatique"):"Connecté";
    var em=String(SU.email||"");
    h+='<div class="prof"><span class="av" aria-hidden="true">'+esc((em[0]||"?").toUpperCase())+'</span><span class="pi"><span class="pe">'+esc(em)+'</span>'+
      '<span class="ps"><i class="acdot'+(cst===1?" ok":cst===2?" err":"")+'"></i>'+esc(st)+'</span></span>'+
      '<button type="button" class="icon" data-act="ac-sync" aria-label="Synchroniser maintenant"><svg viewBox="0 0 24 24" aria-hidden="true" class="'+(cst===3?"spin":"")+'">'+IC.sync+'</svg></button></div>';
  }else if(AS.step==="signup"){
    h+='<section class="sgroup"><h3 class="slab">Créer un compte avec mot de passe</h3><p class="snote u-m0b4">Tu recevras un e-mail pour confirmer ton adresse.</p>'+emField()+pwField("new-password","8 caractères minimum",1)+
      '<div class="stack"><button type="submit" class="btn">Créer mon compte</button><button type="button" class="btn ghost" data-act="ac-back">Retour</button></div></section>';
  }else if(AS.step==="code"){
    h+='<section class="sgroup"><h3 class="slab">Code reçu par e-mail</h3><p class="snote u-m0b4">Un code vient d\'être envoyé à <b>'+esc(AS.email)+'</b> (il arrive de « Closer », regarde aussi les spams). Saisis-le ici : pas besoin de quitter Closer.</p>'+
      '<div class="field"><label for="ac-code">Code</label><input type="text" id="ac-code" class="accode" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="6 chiffres"></div>'+
      '<div class="stack"><button type="submit" class="btn">Valider</button><button type="button" class="btn ghost" data-act="ac-otp-again">Renvoyer le code</button><button type="button" class="btn ghost" data-act="ac-back">Changer d\'adresse</button></div></section>';
  }else if(AS.step==="pw"){
    h+='<section class="sgroup"><h3 class="slab">Avec un mot de passe</h3>'+emField()+pwField("current-password","Mot de passe")+
      '<div class="stack"><button type="submit" class="btn">Se connecter</button><button type="button" class="btn ghost" data-act="ac-forgot">Mot de passe oublié ?</button><button type="button" class="btn ghost" data-act="ac-tosignup">Créer un compte avec mot de passe</button><button type="button" class="btn ghost" data-act="ac-back">Retour</button></div></section>';
  }else if(!AS.form&&!AS.msg&&!AS.email){
    h+=sGroup("Compte",sRow("ac-form","user","Se connecter ou créer un compte",{sub:provSub()}),"Facultatif : sans compte, tout reste sur cet appareil.");
  }else{
    h+='<section class="sgroup"><h3 class="slab">Compte</h3><p class="snote u-m0b4">Facultatif : un compte te permet de retrouver tes éléments sur tous tes appareils. Il est créé tout seul à la première connexion.</p>'+provBtns()+
      (PROV.google||PROV.apple?'<p class="acor" aria-hidden="true"><span>ou</span></p>':"")+emField()+
      '<div class="stack"><button type="submit" class="btn">Recevoir un code par e-mail</button><button type="button" class="btn ghost" data-act="ac-topw">Avec un mot de passe</button></div></section>';
  }
  if(AS.msg)h+='<div class="acbox" role="status">'+esc(AS.msg)+'</div>';
  if(AS.unconf&&!SU)h+='<div><button type="button" class="btn ghost small" data-act="ac-resend">Renvoyer l\'e-mail de confirmation</button></div>';


  /* 2. Aide : le guide d'utilisation, en images */
  h+=sGroup("Aide",sRow("gd-open","book","Guide d'utilisation",{sub:"Chaque fonction de Closer expliquée en images"}));

  /* 3. Préférences */
  var perm=("Notification" in window)?Notification.permission:"", rows="";
  rows+=sRow("set-cats","tag","Catégories de tâches",{val:cats().length});
  rows+=sRow("set-folders","folder","Dossiers du Brouillon",{val:nFolders().length});
  if(badgeOk())rows+=perm==="denied"?sRow("set-badge","badge","Pastille sur l'icône",{sub:"Refusée : réactive les notifications de Closer dans les réglages "+(isIOS()?"du téléphone":"du navigateur"),noChev:true}):sRow("set-badge","badge","Pastille sur l'icône",{sub:"Le nombre de choses restantes sur l'icône",sw:perm==="granted"&&!badgeOff()});
  var th=themeChoice();
  rows+='<div class="srow segrow">'+sIcon("theme")+'<span class="sl">Apparence</span><span class="segc" role="radiogroup" aria-label="Apparence">'+
    [["light","Clair"],["dark","Sombre"],["auto","Auto"]].map(function(o){return '<button type="button" role="radio" aria-checked="'+(th===o[0])+'" data-act="set-theme" data-v="'+o[0]+'"'+(o[0]==="auto"?' aria-label="Auto, comme le téléphone"':"")+'>'+o[1]+'</button>';}).join("")+'</span></div>';
  if(typeof coursOn==="function"&&coursOn())rows+=sRow("set-cours","cal","Emploi du temps",{sub:coursSub()});
  rows+=sRow("set-pal","pal","Univers",{val:palInfo(palChoice())[1]});
  rows+=sRow("set-fx","fx","Son et vibration",{sub:"Quand tu enregistres une tâche",sw:!fxOff()});
  rows+=sRow("set-allopts","opts","Toutes les options d'un coup",{sub:"Dans la fiche d'une tâche, sans passer par « Plus d'options »",sw:allOpts()});
  if(acOn())rows+=sRow("ac-stats","chart","Statistiques anonymes",{sub:statsOff()?"désactivées":"activées · aucun contenu envoyé",sw:!statsOff()});
  h+=sGroup("Préférences",rows);

  /* 3 bis. Notifications : rappels à l'heure + récap du matin */
  if(acOn()){
    var nr="", note="";
    if(!pushOk())nr=sRow("set-a2hs","bell","Rappels et récaps",{sub:isIOS()?"Ajoute d'abord Closer à l'écran d'accueil (iOS 16.4 ou plus)":"Ce navigateur ne reçoit pas les notifications",noChev:true});
    else if(!SU)nr=sRow("ac-open","bell","Rappels et récaps",{sub:"Connecte-toi pour les activer",noChev:true});
    else if(perm==="denied")nr=sRow("set-push","bell","Rappels et récaps",{sub:isIOS()?"Refusées : autorise Closer dans Réglages › Notifications du téléphone":"Refusées : autorise Closer dans les réglages du navigateur (icône à gauche de l'adresse)",noChev:true});
    else{
      var on=pushOn();
      nr=sRow("set-push","bell","Rappels et récaps",{sub:on?"Activés sur cet appareil":"Une notification à l'heure de tes tâches",sw:on});
      if(on){
        var mo=pushMorning();
        nr+='<div class="srow segrow">'+sIcon("sun")+'<span class="sl">Récap du matin</span><span class="segc" role="radiogroup" aria-label="Récap du matin">'+
          [["","Non"],["07:00","7 h"],["08:00","8 h"],["09:00","9 h"]].map(function(o){return '<button type="button" role="radio" aria-checked="'+(mo===o[0])+'" data-act="set-morning" data-v="'+o[0]+'">'+o[1]+'</button>';}).join("")+'</span></div>';
        var ev=pushEvening();
        nr+='<div class="srow segrow">'+sIcon("moon")+'<span class="sl">Récap du soir<small>Ce qui est prévu demain</small></span><span class="segc" role="radiogroup" aria-label="Récap du soir">'+
          [["","Non"],["20:00","20 h"],["21:00","21 h"],["22:00","22 h"]].map(function(o){return '<button type="button" role="radio" aria-checked="'+(ev===o[0])+'" data-act="set-evening" data-v="'+o[0]+'">'+o[1]+'</button>';}).join("")+'</span></div>';
        nr+=sRow("set-push-test","send","Envoyer une notification d'essai",{noChev:true});
      }
      note="Pour être prévenu, choisis une heure dans « Rappel à » en ajoutant ou en modifiant une tâche.";
    }
    h+=sGroup("Notifications",nr,note);
  }

  /* 4. Écran d'accueil */
  if(!standalone()){
    var steps=isIOS()?["Touche le bouton Partager de Safari (le carré avec une flèche vers le haut).","Fais défiler et choisis « Sur l'écran d'accueil ».","Touche « Ajouter » : Closer s'ouvre alors comme une vraie appli, en plein écran."]
      :["Safari sur Mac : menu Fichier › « Ajouter au Dock ».","Chrome ou Edge : menu ⋮ › « Installer Closer » (ou l'icône dans la barre d'adresse).","Closer s'ouvre alors dans sa propre fenêtre."];
    h+=sGroup("",sRow("set-a2hs","home","Ajouter Closer à l'écran d'accueil",{sub:"Plein écran, pastille sur l'icône",exp:!!setOpen.a2hs})+
      (setOpen.a2hs?'<ol class="sdetail">'+steps.map(function(x){return '<li>'+esc(x)+'</li>';}).join("")+'</ol>':""));
  }

  /* 4 bis. Claude (connecteur, js/claude.js) */
  if(typeof claudeGroup==="function")h+=claudeGroup();

  /* 5. Mes données */
  // dernière sauvegarde exportée : copie de secours, utile même avec un compte (Supabase gratuit n'a pas de sauvegarde automatique)
  var age=exportAge(), vieux=state.items.size>=10&&(age===null||age>30);
  h+=sGroup("Mes données",sRow("backup","data","Exporter ou importer une sauvegarde",{sub:state.items.size+(state.items.size>1?" éléments":" élément")+(SU?" · synchronisés sur ton compte":" · sur cet appareil")+
    " · "+(age===null?"jamais exportés":age===0?"dernier export aujourd'hui":"dernier export il y a "+age+(age>1?" jours":" jour"))})+
    sRow("trash-open","trash","Récemment supprimés",{sub:trashSub()}),
    vieux?"Exporte une sauvegarde de temps en temps (une fois par mois suffit) : c'est ta copie de secours, à garder où tu veux.":"");

  /* 6. Sécurité */
  if(acOn()&&SB&&SU&&AS.step!=="newpw"){
    h+=sGroup("Sécurité",sRow("ac-chpw","key","Changer de mot de passe")+sRow("ac-out","out","Se déconnecter",{sub:"Tes éléments restent sur cet appareil",noChev:true})+
      sRow("ac-del","trash",acq?"Confirmer : supprimer le compte et ses données en ligne":"Supprimer mon compte",{danger:true,noChev:true}),
      acq?"Touche encore pour confirmer. Les éléments déjà sur cet appareil y restent.":"");
  }

  /* 7. À propos */
  rows=sRow("set-news","news","Quoi de neuf",{exp:!!setOpen.news,sub:"Les dernières nouveautés de Closer"});
  if(setOpen.news)rows+='<ul class="sdetail news">'+NEWS.slice(0,10).map(function(n){return '<li><b>'+esc(n[0])+'</b>'+esc(n[1])+'</li>';}).join("")+'</ul>';
  if(acOn()){rows+=sRow("set-remark","send","Une remarque ?",{exp:!!setOpen.remark,sub:"Écris-la ici : elle arrive directement, sans e-mail"});
    if(setOpen.remark)rows+='<div class="sdetail remark"><textarea id="rm-txt" rows="4" maxlength="1000" placeholder="Ce qui te gêne, ce qui te manque, ce qui te plaît…" aria-label="Ta remarque" autocapitalize="sentences">'+esc(remarkDraft)+'</textarea>'+
      '<button type="button" class="btn" data-act="remark-send">Envoyer</button></div>';}
  if(CONTACT)rows+=sRow("ac-avis","mail","Donner mon avis",{sub:"Un e-mail prérempli"});
  if(acOn()){rows+=sRow("ac-priv","shield","Confidentialité",{exp:showPriv});
    if(showPriv)rows+='<div class="sdetail"><b>Sans compte</b>, tout reste sur ton appareil.<br><br><b>Avec un compte</b>, sont stockés en ligne : ton adresse e-mail et tes éléments (tâches, devoirs, habitudes, objectifs, notes). Hébergement : Supabase (Europe).<br><br><b>Utilisation</b> : uniquement pour te connecter et synchroniser tes appareils. Pas de publicité, pas de revente.<br><br><b>Accès</b> : chaque compte ne peut lire que ses propres données.<br><br><b>Statistiques anonymes</b> : un identifiant tiré au hasard sur l\'appareil, sans lien avec ton compte ni ton contenu, et seulement 4 événements (ouverture du jour, premier élément, journée active, compte créé). Désactivables ci-dessus.</div>';}
  h+=sGroup("À propos",rows);
  h+='<p class="snote u-tc">Closer · version '+APPV+'</p>';
  return h;
}
function acRefresh(){
  var dot=$("ac-dot");if(dot)dot.className="acdot"+(SU&&cst===1?" ok":SU&&cst===2?" err":"");
  if(sheet&&sheet.kind==="account"){var a=document.activeElement;if(!(a&&(a.id==="ac-em"||a.id==="ac-pw"||a.id==="ac-code")))renderSheet();}
}
function acOpen(b){sbLoad();if(sheet&&sheet.kind==="account"){renderSheet();return;}acq=false;if(sheet){sheet={mode:"edit",kind:"account",draft:{}};renderSheet();$("sheet").scrollTop=0;$("sheet").focus();return;}openSheet({mode:"edit",kind:"account",draft:{}},b||$("ac-btn"));}
function acVals(){var e=$("ac-em"),p=$("ac-pw"),c=$("ac-code");if(e)AS.email=e.value.trim();return {em:AS.email,pw:p?p.value:"",code:c?c.value.replace(/\D/g,""):""};}
/* boutons Google / Apple : affichés seulement si activés dans Supabase (PROV, js/sync.js) */
var G_LOGO='<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
var A_LOGO='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.37 12.7c-.02-2.3 1.88-3.4 1.96-3.46-1.07-1.56-2.73-1.78-3.32-1.8-1.41-.14-2.76.83-3.47.83-.72 0-1.82-.81-2.99-.79-1.54.02-2.96.9-3.75 2.27-1.6 2.78-.41 6.89 1.15 9.14.76 1.1 1.67 2.34 2.86 2.3 1.15-.05 1.58-.74 2.97-.74 1.38 0 1.77.74 2.98.72 1.23-.02 2.01-1.12 2.77-2.23.87-1.28 1.23-2.52 1.25-2.58-.03-.01-2.39-.92-2.41-3.66zM14.1 5.95c.63-.77 1.06-1.83.94-2.89-.91.04-2.01.61-2.66 1.37-.58.67-1.09 1.76-.96 2.79 1.02.08 2.05-.51 2.68-1.27z"/></svg>';
function provBtns(){
  var h="";
  if(PROV.apple)h+='<button type="button" class="btn prov apple" data-act="ac-oauth" data-v="apple">'+A_LOGO+'Continuer avec Apple</button>';
  if(PROV.google)h+='<button type="button" class="btn prov google" data-act="ac-oauth" data-v="google">'+G_LOGO+'Continuer avec Google</button>';
  return h?'<div class="stack">'+h+'</div>':"";
}
function provSub(){var l=[];if(PROV.google)l.push("Google");if(PROV.apple)l.push("Apple");l.push("un code par e-mail");return "Avec "+(l.length>1?l.slice(0,-1).join(", ")+" ou "+l[l.length-1]:l[0])+", sans mot de passe";}
async function otpSend(em){
  var r=await SB.auth.signInWithOtp({email:em,options:{shouldCreateUser:true,emailRedirectTo:redir()}});
  if(r.error){AS.msg=errMsg(r.error);return false;}
  AS.step="code";AS.msg="";return true;
}
function okEm(x){return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x);}
function redir(){return location.origin+location.pathname;}
function busy(t){var b=$("sheet").querySelector('[type=submit]');if(b){b.disabled=true;b.textContent=t;}}
async function acPrimary(){
  if(!SB)return;
  var v=acVals();AS.msg="";
  try{
    if(SU&&AS.step==="newpw"){
      if(!pwOk(v.pw)){AS.msg=WEAK;return renderSheet();}
      busy("Enregistrement…");var u=await SB.auth.updateUser({password:v.pw});
      if(u.error)AS.msg=errMsg(u.error);else{AS={step:"login",email:"",msg:"Mot de passe modifié."};}
    }else if(!SU&&AS.step==="signup"){
      if(!okEm(v.em)){AS.msg="Adresse e-mail invalide.";return renderSheet();}
      if(!pwOk(v.pw)){AS.msg=WEAK;return renderSheet();}
      busy("Création…");var s=await SB.auth.signUp({email:v.em,password:v.pw,options:{emailRedirectTo:redir()}});
      if(s.error)AS.msg=errMsg(s.error);
      else if(s.data&&s.data.user&&s.data.user.identities&&!s.data.user.identities.length)AS={step:"pw",email:v.em,msg:"Un compte existe déjà avec cette adresse : connecte-toi."};
      else if(s.data&&s.data.session){AS={step:"login",email:"",msg:""};stat1("signup");}
      else{AS={step:"code",email:v.em,msg:"Compte créé ! Saisis le code reçu par e-mail pour l'activer."};stat1("signup");}
    }else if(!SU&&AS.step==="code"){
      if(v.code.length<6){AS.msg="Entre le code à 6 chiffres reçu par e-mail.";return renderSheet();}
      busy("Vérification…");var o=await SB.auth.verifyOtp({email:AS.email,token:v.code,type:"email"});
      if(o.error)AS.msg=errMsg(o.error);
      else{AS={step:"login",email:"",msg:""};if(o.data&&o.data.user)newUserStat(o.data.user);}
    }else if(!SU&&AS.step!=="pw"){
      if(!okEm(v.em)){AS.msg="Adresse e-mail invalide.";return renderSheet();}
      busy("Envoi…");await otpSend(v.em);
      renderSheet();var cf=$("ac-code");if(cf&&AS.step==="code")cf.focus();return;
    }else if(!SU){
      if(!okEm(v.em)){AS.msg="Adresse e-mail invalide.";return renderSheet();}
      if(!v.pw){AS.msg="Entre ton mot de passe.";return renderSheet();}
      busy("Connexion…");var l=await SB.auth.signInWithPassword({email:v.em,password:v.pw});
      if(l.error){AS.msg=errMsg(l.error);AS.unconf=String(l.error.message||"").toLowerCase().indexOf("not confirmed")>=0;}
      else AS={step:"login",email:"",msg:""};
    }
  }catch(e){AS.msg=errMsg(e);}
  renderSheet();
}
async function acAct(act,b){
  if(act==="ac-open"){acOpen(b);return;}
  if(act==="ac-eye"){var i=$("ac-pw");if(i){i.type=i.type==="password"?"text":"password";b.textContent=i.type==="password"?"Voir":"Cacher";i.focus();}return;}
  if(act==="ac-priv"){showPriv=!showPriv;acVals();renderSheet();return;}
  if(act==="ac-stats"){try{if(statsOff())localStorage.removeItem("closer-stats-off");else localStorage.setItem("closer-stats-off","1");}catch(e){}acVals();renderSheet();return;}
  if(act==="ac-avis"){location.href="mailto:"+CONTACT+"?subject="+encodeURIComponent("Mon avis sur Closer")+"&body="+encodeURIComponent("Ce qui me plaît :\n\nCe qui me gêne :\n\nCe que j'aimerais :\n\n— Version "+APPV+errReport());return;}
  if(!SB)return;
  acVals();AS.msg="";
  if(act==="ac-tosignup"){AS.step="signup";AS.unconf=false;renderSheet();return;}
  if(act==="ac-tologin"||act==="ac-back"){AS.step="login";AS.form=true;AS.unconf=false;renderSheet();return;}
  if(act==="ac-topw"){AS.step="pw";AS.form=true;renderSheet();var pf=$(okEm(AS.email)?"ac-pw":"ac-em");if(pf)pf.focus();return;}
  if(act==="ac-oauth"){
    var pv=b&&b.dataset.v;if(pv!=="google"&&pv!=="apple")return;
    b.disabled=true;
    // la page part chez Google / Apple puis revient ici ; la session est lue au retour (detectSessionInUrl)
    try{var oa=await SB.auth.signInWithOAuth({provider:pv,options:{redirectTo:redir()}});if(oa.error){AS.msg=errMsg(oa.error);b.disabled=false;renderSheet();}}
    catch(e){AS.msg=errMsg(e);renderSheet();}
    return;
  }
  if(act==="ac-otp-again"){try{if(await otpSend(AS.email))AS.msg="Nouveau code envoyé (le précédent ne marche plus).";}catch(e){AS.msg=errMsg(e);}renderSheet();return;}
  if(act==="ac-form"){AS.step="login";AS.form=true;renderSheet();var ef=$("ac-em");if(ef)ef.focus();return;}
  if(act==="ac-chpw"){AS.step="newpw";renderSheet();return;}
  if(act==="ac-sync"){syncNow();return;}
  try{
    if(act==="ac-forgot"){
      if(!okEm(AS.email)){AS.msg="Entre d'abord ton adresse e-mail.";return renderSheet();}
      var f=await SB.auth.resetPasswordForEmail(AS.email,{redirectTo:redir()});
      AS.msg=f.error?errMsg(f.error):"Si un compte existe, un e-mail vient d'être envoyé. Ouvre le lien qu'il contient pour choisir un nouveau mot de passe.";
    }else if(act==="ac-resend"){
      var rs=await SB.auth.resend({type:"signup",email:AS.email,options:{emailRedirectTo:redir()}});
      AS.msg=rs.error?errMsg(rs.error):"E-mail de confirmation renvoyé (regarde aussi les spams).";AS.unconf=!!rs.error;
    }else if(act==="ac-out"){
      if(syncTimer){clearTimeout(syncTimer);syncTimer=null;await syncNow();}
      try{await SB.auth.signOut({scope:"local"});}catch(e){}
      SU=null;cst=0;SY={};try{localStorage.removeItem(SK);}catch(e){}
      AS={step:"login",email:"",msg:"Déconnecté : tes éléments restent sur cet appareil."};
    }else if(act==="ac-del"){
      if(!acq){acq=true;return renderSheet();}
      acq=false;if(typeof phWipeAccount==="function")await phWipeAccount();
      var d=await SB.rpc("delete_my_account");
      if(d.error){AS.msg=errMsg(d.error);return renderSheet();}
      try{await SB.auth.signOut({scope:"local"});}catch(e){}
      SU=null;cst=0;SY={};try{localStorage.removeItem(SK);}catch(e){}
      AS={step:"login",email:"",msg:"Compte supprimé. Tes éléments restent sur cet appareil."};
    }
  }catch(e){AS.msg=errMsg(e);}
  renderSheet();acRefresh();
}
document.addEventListener("input",function(ev){var t=ev.target;if(t&&t.id==="ac-pw"&&t.dataset.neu){var r=$("ac-rules");if(r)r.innerHTML=pwHint(t.value);}});

/* nombre de jours depuis le dernier export de sauvegarde (null : jamais) */
function exportAge(){try{var l=localStorage.getItem("closer-last-export")||"";if(!isDate(l))return null;return Math.max(0,Math.round((parse(today())-parse(l))/864e5));}catch(e){return null;}}

/* ---------- statistiques anonymes ---------- */
function statsOff(){try{return localStorage.getItem("closer-stats-off")==="1";}catch(e){return true;}}
/* « Une remarque ? » : envoyée dans la table closer_remarks (supabase/remarques.sql) ; si l'envoi échoue, e-mail prérempli */
var remarkDraft="";
function remarkSend(){
  var el=$("rm-txt"), txt=String(el?el.value:remarkDraft).trim().slice(0,1000);remarkDraft=txt;
  if(!txt){if(el)el.focus();return;}
  var row={aid:(statsOff()?null:aid())||(crypto.randomUUID?crypto.randomUUID():"00000000-0000-4000-8000-000000000000"),txt:txt,v:String(APPV).slice(0,24),ua:errDevice()};
  var tok=SB&&SU?SB.auth.getSession().then(function(r){return r&&r.data&&r.data.session?r.data.session.access_token:SB_KEY;}).catch(function(){return SB_KEY;}):Promise.resolve(SB_KEY);
  tok.then(function(k){return fetch(SB_URL+"/rest/v1/closer_remarks",{method:"POST",headers:{apikey:SB_KEY,Authorization:"Bearer "+k,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify([row])});})
    .then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);remarkDraft="";setOpen.remark=false;if(sheet&&sheet.kind==="account")renderSheet();showToast("Merci ! Ta remarque est bien arrivée.",true);})
    .catch(function(e){logErr("remarque",e);
      if(CONTACT){showToast("Envoi impossible : ta messagerie s'ouvre avec ta remarque.",true);location.href="mailto:"+CONTACT+"?subject="+encodeURIComponent("Une remarque sur Closer")+"&body="+encodeURIComponent(txt+"\n\n— Version "+APPV);}
      else showToast("Envoi impossible pour le moment. Réessaie plus tard.",true);});
}
function aid(){try{var a=localStorage.getItem("closer-aid");if(!a){a=(crypto.randomUUID?crypto.randomUUID():"10000000-1000-4000-8000-100000000000".replace(/[018]/g,function(c){return (c^Math.random()*16>>c/4).toString(16);}));localStorage.setItem("closer-aid",a);}return a;}catch(e){return null;}}
function stat(ev){
  if(!acOn()||statsOff()||window.__CLOSER_NOSTATS)return;
  var a=aid();if(!a)return;
  try{fetch(SB_URL+"/rest/v1/closer_events",{method:"POST",keepalive:true,headers:{apikey:SB_KEY,Authorization:"Bearer "+SB_KEY,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify([{aid:a,ev:ev,d:today(),v:APPV}])}).catch(function(){});}catch(e){}
}
function stat1(ev){try{if(localStorage.getItem("closer-ev-"+ev))return;localStorage.setItem("closer-ev-"+ev,"1");}catch(e){return;}stat(ev);}
function stat1Day(ev){var k="closer-ev-"+ev+"-day",t=today();try{if(localStorage.getItem(k)===t)return;localStorage.setItem(k,t);}catch(e){return;}stat(ev);}
function statDay(ev){stat1Day(ev);}

/* ---------- erreurs remontées (anonymes) ----------
   Pour savoir qu'une erreur arrive chez quelqu'un sans attendre qu'il le dise. Mêmes règles que les statistiques :
   coupé avec « Statistiques anonymes », aucun contenu (e-mails, liens et nombres longs effacés du message),
   au plus 5 par ouverture, une seule fois par jour pour la même erreur. Table closer_errors (supabase/erreurs.sql) ;
   si elle n'existe pas, on n'insiste pas avant le lendemain. */
var errSent=0;
function errClean(m){
  return String(m||"").replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g,"[e-mail]").replace(/https?:\/\/\S+/g,"[lien]")
    .replace(/\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/gi,"[id]").replace(/\d{5,}/g,"[n]").slice(0,200);
}
function errDevice(){
  var u=navigator.userAgent||"", d=/iPhone/.test(u)?"iPhone":/iPad/.test(u)?"iPad":/Android/.test(u)?"Android":/Macintosh/.test(u)?"Mac":/Windows/.test(u)?"Windows":"autre";
  var v=(u.match(/OS (\d+)[_.](\d+)/)||[]).slice(1,3).join(".");
  return (d+(v?" "+v:"")+(standalone()?" · appli":" · navigateur")+" · "+lsSize()).slice(0,40);
}
// place prise dans le stockage de l'appareil (Safari plafonne vers 5 Mo) : remontée avec les erreurs pour voir venir la limite
function lsSize(){var n=0;try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);n+=k.length+(localStorage.getItem(k)||"").length;}}catch(e){return "? Mo";}
  return (n*2/1048576).toFixed(1)+" Mo";}
function errSend(where,m){
  if(!acOn()||statsOff()||window.__CLOSER_NOSTATS||errSent>=5)return;
  var t=today(),msg=errClean(m),k="closer-err-"+where+"-"+hsh(msg);
  try{if(localStorage.getItem("closer-err-off")===t||localStorage.getItem(k)===t)return;localStorage.setItem(k,t);}catch(e){return;}
  var a=aid();if(!a)return;errSent++;
  try{fetch(SB_URL+"/rest/v1/closer_errors",{method:"POST",keepalive:true,headers:{apikey:SB_KEY,Authorization:"Bearer "+SB_KEY,"Content-Type":"application/json",Prefer:"return=minimal"},
    body:JSON.stringify([{aid:a,w:String(where).slice(0,24),m:msg,v:String(APPV).slice(0,24),ua:errDevice()}])})
    .then(function(r){if(r.status===404||r.status===400||r.status===401){try{localStorage.setItem("closer-err-off",t);}catch(e){}}}).catch(function(){});}catch(e){}
}

/* page « Univers » : un aperçu par univers, appliqué dès qu'on le touche */
function palHTML(){
  var cur=palChoice(), d=isDark()?4:3;
  return '<div class="sh-head"><button type="button" class="btn ghost small" data-act="ac-open">Retour</button><h2 id="sh-h">Univers</h2><span class="u-sp78"></span></div>'+
    '<div class="hint u-mt0">Les couleurs de toute l\'appli. Chaque univers a sa couleur et sa matière, comme une planche de matériaux. Clair, Sombre ou Auto (dans Apparence) s\'appliquent à chacun.</div>'+
    '<div class="pals" role="radiogroup" aria-label="Univers">'+PALETTES.map(function(p){var c=p[d];
      return '<button type="button" class="pal" role="radio" aria-checked="'+(p[0]===cur)+'" data-act="pick-pal" data-v="'+p[0]+'" data-css="--pv-bg:'+c[0]+';--pv-hbg:'+c[1]+';--pv-hink:'+c[2]+';--pv-surface:'+c[3]+';--pv-line:'+c[4]+'">'+
        '<span class="pv" aria-hidden="true"><b>3</b><i></i><u>'+[c[0],c[6],c[7],c[8],c[5]].map(function(x){return '<s data-css="background:'+x+'"></s>';}).join("")+'</u><span class="ok"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></span>'+
        '<span class="pn">'+esc(p[1])+'<span class="pw">'+esc(p[2])+'</span>'+(PAL_MAT[p[0]]?'<span class="pm">'+esc(PAL_MAT[p[0]])+'</span>':'')+'</span></button>';}).join("")+'</div>'+
    '<div class="hint u-mt0">L\'univers est gardé sur cet appareil, comme l\'apparence.</div>';
}
