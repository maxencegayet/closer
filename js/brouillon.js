/* Closer · Brouillon : liste façon Notes, recherche surlignée, éditeur plein écran. */
"use strict";
/* ---------- Brouillon : liste façon Notes, éditeur façon Notion ---------- */
var PIN='<svg class="pin" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l-1 6 4 4H6l4-4z"/><path d="M12 13v8"/></svg>';
function norm(x){return String(x||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");}
function nFolders(){var p=state.items.get("prefs");return p&&Array.isArray(p.nfolders)?p.nfolders.slice():[];}
function setNFolders(l){var p=prefs();p.nfolders=l;save("prefs",p);}
function cleanFolder(v){var c=cap(String(v||"").trim()).slice(0,24);return (!c||c==="Toutes")?"":c;}
function nLines(d){return String(d.text||"").split("\n").map(function(x){return x.trim();}).filter(Boolean);}
function noteTitle(d){var t=String(d.title||"").trim();if(t)return t;return nLines(d)[0]||"Nouvelle note";}
function notePreview(d){var l=nLines(d);if(!String(d.title||"").trim())l=l.slice(1);return l.map(function(x){return x.replace(/^([-*•–]|\d+[.)]|\[[ xX]?\])\s*/,"");}).filter(Boolean).join(" ").slice(0,160);}
function noteTs(d){return d.updated||d.created||0;}
function hhmm(ts){return new Date(ts).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});}
function noteWhen(ts){
  var day=iso(new Date(ts)),n=diffDays(today(),day);
  if(n===0)return hhmm(ts);if(n===1)return "Hier";if(n<7)return cap(new Date(ts).toLocaleDateString("fr-FR",{weekday:"long"}));
  return new Date(ts).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit",year:"numeric"});
}
function noteGroup(ts){
  var day=iso(new Date(ts)),n=diffDays(today(),day);
  if(n<=0)return "Aujourd'hui";if(n===1)return "Hier";if(n<7)return "7 derniers jours";if(n<30)return "30 derniers jours";
  return cap(new Date(ts).toLocaleDateString("fr-FR",{month:"long",year:"numeric"}));
}
/* recherche : surlignage sans tenir compte des accents ni des majuscules */
function hlRanges(text,q){
  text=String(text||"");q=norm(q);if(!q)return [];
  var nt="",map=[],i,j,c;
  for(i=0;i<text.length;i++){c=norm(text[i]);for(j=0;j<c.length;j++){nt+=c[j];map.push(i);}}
  var r=[],p=nt.indexOf(q);
  while(p>=0){r.push([map[p],map[p+q.length-1]+1]);p=nt.indexOf(q,p+q.length);}
  return r;
}
function hlHtml(text,q,field){
  text=String(text||"");var r=hlRanges(text,q),h="",at=0;
  r.forEach(function(x){h+=esc(text.slice(at,x[0]))+'<mark'+(field?' data-f="'+field+'" data-p="'+x[0]+'" data-e="'+x[1]+'"':"")+'>'+esc(text.slice(x[0],x[1]))+'</mark>';at=x[1];});
  return h+esc(text.slice(at));
}
// aperçu centré sur le premier passage trouvé
function hlSnippet(d,q){
  var t=String(d.text||"").replace(/\s+/g," ").trim(),r=hlRanges(t,q);
  if(!r.length)return null;
  var a=Math.max(0,r[0][0]-36);if(a>0){var sp=t.lastIndexOf(" ",r[0][0]-1);if(sp>=a-12)a=sp+1;}
  var part=t.slice(a,a+170);
  return (a>0?"… ":"")+hlHtml(part,q);
}
// photos et fichiers d'une note (comptés dans sa mise en forme)
function noteAtt(d){
  var h=String(d.html||""),p=(h.match(/<img [^>]*class="nimg"/g)||[]).length,f=(h.match(/<a [^>]*class="natt"/g)||[]).length;
  return {p:p,f:f,n:p+f,label:[p?p+(p>1?" photos":" photo"):"",f?f+(f>1?" fichiers":" fichier"):""].filter(Boolean).join(", ")};
}
function noteRow(x,showFolder,q){
  var d=x.d,pv=notePreview(d)||noteAtt(d).label,sn=q?hlSnippet(d,q):null;
  // la ligne : toucher = ouvrir ; glisser vers la gauche = supprimer (iPhone) ; « Faire le tri » = cocher (ordinateur)
  var T=state.ntri, on=!!(T&&T[x.id]);
  return '<div class="nwrap'+(T?" picking":"")+'"><button type="button" class="nrow" data-act="'+(T?"ntri-pick":"note-open")+'" data-id="'+esc(x.id)+'"'+(T?' role="checkbox" aria-checked="'+on+'"':"")+'>'+
    (T?'<span class="npick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 12.5l3.2 3.2L17 9"/></svg></span>':"")+
    '<span class="nt">'+(d.pinned?PIN:"")+'<span>'+(q?hlHtml(noteTitle(d),q):esc(noteTitle(d)))+'</span></span>'+
    '<span class="np'+(sn?" hit":"")+'"><b>'+esc(noteWhen(noteTs(d)))+'</b>'+(sn||esc(pv||"Pas de texte"))+'</span>'+
    (showFolder&&d.folder?'<span class="nf">'+esc(d.folder)+'</span>':"")+'</button></div>';
}
function renderNoteList(){
  var all=byKind("note"), q=norm(state.nq.trim());
  var notes=all.filter(function(x){return state.nfolder==="Toutes"||(x.d.folder||"")===state.nfolder;});
  if(q)notes=notes.filter(function(x){return norm((x.d.title||"")+"\n"+(x.d.text||"")+"\n"+(x.d.folder||"")).indexOf(q)>=0;});
  notes.sort(function(a,b){return noteTs(b.d)-noteTs(a.d);});
  $("nb-count").textContent=all.length?all.length+(all.length>1?" notes":" note"):"";
  // « Faire le tri » (ordinateur) : cocher des notes puis les supprimer d'un coup, avec « Annuler »
  if(state.ntri)Object.keys(state.ntri).forEach(function(k){if(!state.items.has(k))delete state.ntri[k];});
  var tb=$("nb-tri");if(tb){tb.hidden=!all.length&&!state.ntri;tb.textContent=state.ntri?"Terminé":"Faire le tri";tb.setAttribute("aria-pressed",String(!!state.ntri));}
  renderTriBar(notes);
  if(state.mode==="loading"){$("l-notes").innerHTML='<div class="list"><div class="empty">Chargement…</div></div>';return;}
  if(!notes.length){
    $("l-notes").innerHTML='<div class="list"><div class="empty">'+(q?"Aucune note ne contient « "+esc(state.nq.trim())+" ».":state.nfolder!=="Toutes"?"Ce dossier est vide. Touche + pour y écrire une note.":"")+'</div></div>';
    if(!q&&state.nfolder==="Toutes")$("l-notes").innerHTML=emptyState("Ton brouillon est vide","Cours, idées, listes : écris ce que tu veux, c'est enregistré tout seul.","Écrire une note");
    return;
  }
  if(q){$("l-notes").innerHTML=block("Résultats",notes.length,notes.map(function(x){return noteRow(x,true,state.nq.trim());}).join(""));return;}
  var h="", pins=notes.filter(function(x){return x.d.pinned;}), rest=notes.filter(function(x){return !x.d.pinned;});
  if(pins.length)h+=block("Épinglées",pins.length,pins.map(function(x){return noteRow(x,state.nfolder==="Toutes");}).join(""));
  var groups=[],by={};
  rest.forEach(function(x){var g=noteGroup(noteTs(x.d));if(!by[g]){by[g]=[];groups.push(g);}by[g].push(x);});
  groups.forEach(function(g){h+=block(g,by[g].length,by[g].map(function(x){return noteRow(x,state.nfolder==="Toutes");}).join(""));});
  $("l-notes").innerHTML=h;
}
function folderChips(){
  var fl=nFolders();
  if(state.nfolder!=="Toutes"&&fl.indexOf(state.nfolder)<0)state.nfolder="Toutes";
  return (fl.length?["Toutes"].concat(fl).map(function(c){
    return '<button type="button" class="chip" aria-pressed="'+(state.nfolder===c)+'" data-act="nfilter" data-v="'+esc(c)+'">'+esc(c)+'</button>';
  }).join(""):"")+'<button type="button" class="chip quiet" data-act="nf-manage">'+(fl.length?"Gérer":"Créer un dossier")+'</button>';
}
function autosize(){["ne-title","ne-body"].forEach(function(k){var ta=$(k);if(ta&&ta.tagName==="TEXTAREA"){ta.style.height="auto";if(ta.scrollHeight)ta.style.height=ta.scrollHeight+"px";}});}
function edMeta(d){var ts=noteTs(d);return ts?"Modifié "+(diffDays(today(),iso(new Date(ts)))===0?"aujourd'hui":"le "+new Date(ts).toLocaleDateString("fr-FR",{day:"numeric",month:"long"}))+" à "+hhmm(ts):"";}
function edFolders(d){
  var fl=nFolders(),cur=d.folder||"";
  if(cur&&fl.indexOf(cur)<0)fl.push(cur);
  return ['<button type="button" class="chip" aria-pressed="'+(!cur)+'" data-act="note-folder" data-v="">Sans dossier</button>'].concat(fl.map(function(c){
    return '<button type="button" class="chip" aria-pressed="'+(cur===c)+'" data-act="note-folder" data-v="'+esc(c)+'">'+esc(c)+'</button>';
  })).join("")+'<button type="button" class="chip quiet" data-act="nf-new">Nouveau dossier</button>';
}
function renderEditor(){
  var id=state.noteOpen,d=state.items.get(id),ed=$("nb-ed");
  document.body.classList.add("editing");$("nb-list").hidden=true;ed.hidden=false;
  if(ed.dataset.id===id&&$("ne-body")){
    // déjà affiché : on ne touche pas au champ en cours de frappe
    var a=document.activeElement;
    if(a!==$("ne-title")&&$("ne-title").value!==(d.title||""))$("ne-title").value=d.title||"";
    if(a!==$("ne-body")){var want=noteHtml(d);if(rteClean($("ne-body").innerHTML)!==want){$("ne-body").innerHTML=want;phHydrate($("ne-body"));}}
    $("ne-pin").setAttribute("aria-pressed",String(!!d.pinned));$("ne-pin").setAttribute("aria-label",d.pinned?"Désépingler":"Épingler");
    $("ne-folders").innerHTML=edFolders(d);$("ne-meta").textContent=edMeta(d);autosize();return;
  }
  var fresh=ed.dataset.id!==id;ed.dataset.id=id;
  var F=state.nfind;
  if(F){
    // lecture avec les passages surlignés ; toucher le texte repasse en écriture
    ed.innerHTML='<div class="ne-top"><button type="button" class="back" data-act="note-close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Brouillon</button><span class="sp"></span></div>'+
      '<div class="nfind" role="search" aria-label="Recherche dans la note"><span class="nfq">'+esc(F.q)+'</span><span class="nfc" id="nf-count" aria-live="polite"></span>'+
      '<button type="button" class="icon" data-act="nf-prev" aria-label="Passage précédent"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button>'+
      '<button type="button" class="icon" data-act="nf-next" aria-label="Passage suivant"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>'+
      '<button type="button" class="nfdone" data-act="nf-edit">Écrire</button></div>'+
      '<div class="ne'+(fresh&&!reduce.matches?" enter":"")+'">'+
      '<div class="ne-title ro" data-act="nf-edit" data-f="ne-title">'+(hlHtml(d.title||"",F.q,"ne-title")||'<span class="ph">Sans titre</span>')+'</div>'+
      '<div class="ne-meta" id="ne-meta">'+esc(edMeta(d))+'</div>'+
      '<div class="ne-body ro" data-act="nf-edit" data-f="ne-body">'+hlHtml(d.text||"",F.q,"ne-body")+'</div></div>';
    edLock(true);nfGo(F.i,false);return;
  }
  ed.innerHTML='<div class="ne-top"><button type="button" class="back" data-act="note-close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Brouillon</button><span class="sp"></span>'+
    '<button type="button" class="icon" id="ne-pin" data-act="note-pin" aria-pressed="'+(!!d.pinned)+'" aria-label="'+(d.pinned?"Désépingler":"Épingler")+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l-1 6 4 4H6l4-4z"/><path d="M12 13v8"/></svg></button>'+
    fmtBar()+'</div>'+
    '<div class="ne'+(reduce.matches?"":" enter")+'">'+
    '<div class="chips scroll ne-folders" id="ne-folders" role="group" aria-label="Dossier de la note">'+edFolders(d)+'</div>'+
    '<textarea id="ne-title" class="ne-title" rows="1" placeholder="Sans titre" maxlength="200" aria-label="Titre de la note" autocapitalize="sentences" enterkeyhint="next">'+esc(d.title||"")+'</textarea>'+
    '<div class="ne-meta" id="ne-meta">'+esc(edMeta(d))+'</div>'+
    '<div id="ne-body" class="ne-body rte" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Texte de la note" data-ph="Écris ici…" autocapitalize="sentences" spellcheck="true">'+noteHtml(d)+'</div></div>';
  autosize();edLock(true);placeTools();phHydrate($("ne-body"));
}
function nfMarks(){return Array.prototype.slice.call(document.querySelectorAll("#nb-ed mark"));}
function nfGo(i,smooth){
  var m=nfMarks(),F=state.nfind;if(!F)return;
  if(!m.length){$("nf-count").textContent="Aucun passage";return;}
  i=(i+m.length)%m.length;F.i=i;
  m.forEach(function(x,k){x.classList.toggle("cur",k===i);});
  $("nf-count").textContent=(i+1)+" sur "+m.length;
  requestAnimationFrame(function(){var r=m[i].getBoundingClientRect();
    if(r.top<130||r.bottom>innerHeight-120)edScrollBy(r.top-innerHeight*0.38);});
}
function nfEdit(mark){
  var m=mark||nfMarks()[state.nfind?state.nfind.i:0],f=m?m.dataset.f:"",a=m?+m.dataset.p:0,b=m?+m.dataset.e:0;
  state.nfind=null;$("nb-ed").dataset.id="";var lk=edLocked(),y=lk?$("nb-ed").scrollTop:window.scrollY;renderEditor();if(lk)$("nb-ed").scrollTop=y;else window.scrollTo(0,y);
  var el=f?$(f):null;if(el){el.focus({preventScroll:true});if(el.isContentEditable)rteSelect(el,a,b);else try{el.setSelectionRange(a,b);}catch(e){}}
}
function renderBrouillon(){
  if(state.noteOpen&&!state.items.has(state.noteOpen)){state.noteOpen=null;try{history.replaceState(null,"","#brouillon");}catch(e){}}
  if(state.noteOpen&&curView==="brouillon"){renderEditor();return;}
  edLock(false);document.body.classList.remove("editing");$("nb-ed").hidden=true;$("nb-ed").dataset.id="";$("nb-ed").innerHTML="";$("nb-list").hidden=false;
  $("nb-folders").innerHTML=folderChips();
  if($("nb-q").value!==state.nq&&document.activeElement!==$("nb-q"))$("nb-q").value=state.nq;
  renderNoteList();
}
function flushNote(id){
  clearTimeout(noteTimers[id]);
  delete dirty[id];
}
function leaveNote(id){
  // une note laissée vide ne reste pas dans le cahier
  var d=state.items.get(id);if(!d)return;
  if(!String(d.title||"").trim()&&!String(d.text||"").trim()&&!noteAtt(d).n)remove(id,true);else flushNote(id);
}
function openNote(id,focus){
  var d=get(id);if(!d)return;
  // anciennes notes sans titre : la première ligne devient le titre
  if(d.title===undefined){var l=String(d.text||"").split("\n"),f=(l[0]||"").trim();if(f&&f.length<=80){d.title=f;d.text=l.slice(1).join("\n").replace(/^\n+/,"");}else d.title="";put(id,d);persistLocal();}
  if(state.noteOpen&&state.noteOpen!==id)leaveNote(state.noteOpen);
  state.noteOpen=id;
  var fq=state.nq.trim();
  state.nfind=!focus&&fq&&hlRanges((d.title||"")+"\n"+(d.text||""),fq).length?{q:fq,i:0}:null;
  try{history.pushState(null,"","#brouillon/"+encodeURIComponent(id));}catch(e){}
  render();window.scrollTo(0,0);if($("nb-ed"))$("nb-ed").scrollTop=0;
  if(focus){var el=$(focus);if(el)el.focus();}
}
function closeNote(){
  var id=state.noteOpen;if(!id)return;
  state.noteOpen=null;state.nfind=null;leaveNote(id);
  try{history.replaceState(null,"","#brouillon");}catch(e){}
  render();
  // ménage de l'appareil une fois passé le délai du « Annuler » (le compte, lui, est rangé après une synchro)
  setTimeout(function(){if(!state.noteOpen)phSweep(true,true);},7000);
}
function newNote(){
  var nid=newId(),now=Date.now();
  save(nid,{kind:"note",title:"",text:"",folder:state.nfolder!=="Toutes"?state.nfolder:"",pinned:false,created:now,updated:now});
  openNote(nid,"ne-title");
}
// outils de la note dans l'en-tête (25 nov., choix de Maxence) : « Aa » et « + » en haut, à côté de l'épingle.
// Le haut de l'écran ne bouge pas avec le clavier : l'en-tête suit seulement la zone visible quand iOS la décale.
var IS_IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
// .15 : sans animation (elle donnait l'effet de retard) et une seule mise à jour par image.
// .16 : sur iPhone, la page ne défile plus pendant l'écriture. L'éditeur devient un cadre fixe de la hauteur
// de la zone visible (au-dessus du clavier) et c'est lui seul qui défile : l'en-tête n'a plus à suivre la page.
var ptRaf=0;
function edLocked(){return document.documentElement.classList.contains("ne-lock");}
function edLock(on){
  var h=document.documentElement,ed=$("nb-ed");
  on=!!on&&(IS_IOS||!!window.__CLOSER_LOCK);
  if(on===edLocked())return;
  h.classList.toggle("ne-lock",on);
  if(!on){h.style.removeProperty("--vvh");if(ed)ed.style.transform="";var t=document.querySelector("#nb-ed .ne-top");if(t)t.style.transform="";}
  else{window.scrollTo(0,0);placeToolsNow();}
}
// le curseur reste visible au-dessus du clavier quand seul l'éditeur défile
var caRaf=0;
document.addEventListener("selectionchange",function(){
  if(!edLocked()||caRaf)return;
  caRaf=requestAnimationFrame(function(){
    caRaf=0;var b=$("ne-body"),s=window.getSelection();if(!b||!s||!s.rangeCount||!b.contains(s.anchorNode))return;
    var r=s.getRangeAt(0).getClientRects(),rc=r.length?r[r.length-1]:null;if(!rc||!rc.height)return;
    var ed=$("nb-ed"),er=ed.getBoundingClientRect(),hd=document.querySelector("#nb-ed .ne-top"),ht=hd?hd.getBoundingClientRect().bottom:er.top;
    if(rc.bottom>er.bottom-24)ed.scrollTop+=rc.bottom-er.bottom+48;
    else if(rc.top<ht+8)ed.scrollTop-=ht+8-rc.top+24;
  });
});
function edScrollBy(dy){if(edLocked())$("nb-ed").scrollTop+=dy;else window.scrollTo(0,window.scrollY+dy);}
function placeToolsNow(){
  ptRaf=0;var top=document.querySelector("#nb-ed .ne-top"),vv=window.visualViewport;if(!top)return;
  var off=vv?Math.max(0,Math.round(vv.offsetTop)):0;
  if(edLocked()){
    var ed=$("nb-ed");
    if(window.scrollY>0){window.scrollTo(0,0);off=vv?Math.max(0,Math.round(vv.offsetTop)):0;}
    document.documentElement.style.setProperty("--vvh",Math.round(vv?vv.height:innerHeight)+"px");
    var te=off?"translateY("+off+"px)":"";if(ed.style.transform!==te)ed.style.transform=te;
    if(top.style.transform)top.style.transform="";
    return;
  }
  var t=off?"translateY("+off+"px)":"";
  if(top.style.transform!==t)top.style.transform=t;
}
function placeTools(){if(!ptRaf)ptRaf=requestAnimationFrame(placeToolsNow);}
if(window.visualViewport){visualViewport.addEventListener("resize",placeTools);visualViewport.addEventListener("scroll",placeTools);}
window.addEventListener("scroll",placeTools,{passive:true});

/* ---------- texte enrichi (25 nov.) : gras, italique, souligné, barré, surligné en 5 couleurs ----------
   d.text reste le texte brut (recherche, aperçu, « Faire de la ligne une tâche », anciennes versions de Closer).
   d.html garde la mise en forme, d.hk = empreinte du texte au moment où html a été enregistré :
   si une ancienne version de Closer modifie le texte sur un autre appareil, html est périmé et on repart du texte. */
var HL=[["y","#fff0a3","Jaune"],["g","#c8f1c5","Vert"],["b","#cde2ff","Bleu"],["p","#ffd1e1","Rose"],["o","#ffd9b0","Orange"]];
function hlHex(k){for(var i=0;i<HL.length;i++)if(HL[i][0]===k)return HL[i][1];return "";}
function rgbOf(c){
  c=String(c||"").trim().toLowerCase();var m;
  if((m=/^#([0-9a-f]{6})$/.exec(c)))return [parseInt(m[1].slice(0,2),16),parseInt(m[1].slice(2,4),16),parseInt(m[1].slice(4),16),1];
  if((m=/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\s*\)$/.exec(c)))return [+m[1],+m[2],+m[3],m[4]===undefined?1:+m[4]];
  return null;
}
// couleur de surlignage → clé de la palette (une couleur inconnue ou transparente = pas de surlignage)
// surlignage rangé en classe (hl-y, hl-g…) et non en style= : la politique de sécurité bloque les styles en ligne
// valeur d'une propriété lue dans l'attribut style= (même bloqué, l'attribut reste lisible), sinon dans le style appliqué
function stVal(n,prop){
  var raw=String(n.getAttribute&&n.getAttribute("style")||""),re=new RegExp("(?:^|;)\\s*"+prop+"\\s*:\\s*([^;]+)","i"),m=raw.match(re);
  if(m)return m[1].trim();
  var cam=prop.replace(/-([a-z])/g,function(x,y){return y.toUpperCase();});
  return String(n.style&&n.style[cam]||"");
}
function hlOf(n){
  if(!n||n.nodeType!==1)return "";
  var b=stVal(n,"background-color")||stVal(n,"background");
  if(b)return hlKey(b);
  var m=String(n.getAttribute("class")||"").match(/(?:^|\s)hl-([a-z])(?:\s|$)/);
  return m&&hlHex(m[1])?m[1]:"";
}
// après une commande du navigateur (surligner), les styles qu'il a posés deviennent des classes
function hlNorm(el){
  // le navigateur peut poser la couleur sur un <span> ou directement sur un <b>, <i>, <u>, <s>… :
  // la couleur devient toujours un <span class="hl-…"> (sur un <i>, le span se met à l'intérieur, l'italique reste)
  Array.prototype.slice.call(el.querySelectorAll("[style]")).forEach(function(sp){
    if(!stVal(sp,"background-color")&&!stVal(sp,"background"))return;
    var k=hlOf(sp),rest=String(sp.getAttribute("style")||"").split(";").filter(function(x){return x.trim()&&!/^\s*background/i.test(x);}).join(";");
    if(rest)sp.setAttribute("style",rest);else sp.removeAttribute("style");
    if(sp.tagName==="SPAN"){if(k)sp.className="hl-"+k;else sp.removeAttribute("class");return;}
    if(k){var w=document.createElement("span");w.className="hl-"+k;while(sp.firstChild)w.appendChild(sp.firstChild);sp.appendChild(w);}
  });
}
function hlKey(c){
  var v=rgbOf(c);if(!v||v[3]<0.5)return "";
  var best="",bd=1e9;HL.forEach(function(h){var w=rgbOf(h[1]),d=Math.abs(w[0]-v[0])+Math.abs(w[1]-v[1])+Math.abs(w[2]-v[2]);if(d<bd){bd=d;best=h[0];}});
  return bd<=60?best:"";
}
function rteBlock(n){return n&&n.nodeType===1&&/^(DIV|P|LI|H[1-6]|BLOCKQUOTE|UL|OL|PRE)$/.test(n.tagName);}
// texte brut d'un éditeur : une ligne par bloc ou par <br>, comme le textarea d'avant ; map = nœuds de texte et leur position
function rteText(root,map){
  var out="",start=true,blockEnd=false;
  function nl(be){out+="\n";start=true;blockEnd=!!be;}
  function rec(n){
    for(var c=n.firstChild;c;c=c.nextSibling){
      if(c.nodeType===3){var t=c.data.replace(/ /g," ").replace(/​/g,"");if(map)map.push([out.length,c]);if(t){out+=t;start=false;blockEnd=false;}}
      else if(c.nodeType===1){
        if(c.tagName==="IMG"){start=false;blockEnd=false;continue;}
        if(c.tagName==="A"&&c.classList.contains("natt")){var nm=c.getAttribute("data-n")||"";out+=nm;start=false;blockEnd=false;continue;}
        if(c.tagName==="BR"){if(c===n.lastChild&&(n===root||rteBlock(n))&&!start)continue;nl(false);}   // <br> de fin de ligne : invisible
        else if(rteBlock(c)){if(!start)nl(false);var b0=out.length;rec(c);if(!start||out.length===b0)nl(true);}
        else rec(c);
      }
    }
  }
  rec(root);
  if(blockEnd&&out.charAt(out.length-1)==="\n")out=out.slice(0,-1);
  return out;
}
function rteFromText(t){
  t=String(t||"");if(!t)return "";
  return t.split("\n").map(function(l){return "<div>"+(l?esc(l):"<br>")+"</div>";}).join("");
}
// nettoyage : on ne garde que le texte, les lignes et les 5 mises en forme
function rteClean(html){
  var tpl=document.createElement("template");tpl.innerHTML=String(html||"");
  var out=document.createElement("div");
  function add(parent,node){
    for(var c=node.firstChild;c;c=c.nextSibling){
      if(c.nodeType===3){parent.appendChild(document.createTextNode(c.data));continue;}
      if(c.nodeType!==1)continue;
      var tag=c.tagName;
      if(tag==="BR"){parent.appendChild(document.createElement("br"));continue;}
      // photo ou fichier joint : seulement son identifiant (le contenu est rangé à part, voir « pièces jointes »)
      if((tag==="IMG"||(tag==="A"&&c.classList.contains("natt")))&&/^[a-z0-9]{6,40}$/i.test(c.getAttribute("data-p")||"")){
        var at=document.createElement(tag==="IMG"?"img":"a");at.setAttribute("data-p",c.getAttribute("data-p"));
        if(tag==="IMG"){at.className="nimg";at.setAttribute("alt","");var pw=phW(c.getAttribute("data-w"));if(pw)at.setAttribute("data-w",String(pw));}
        else{at.className="natt";at.setAttribute("data-n",String(c.getAttribute("data-n")||"Fichier").slice(0,120));at.setAttribute("data-s",String(+c.getAttribute("data-s")||0));at.setAttribute("contenteditable","false");at.textContent=at.getAttribute("data-n");}
        parent.appendChild(at);continue;
      }
      if(/^(SCRIPT|STYLE|TEMPLATE|IFRAME|OBJECT|EMBED|IMG|SVG|VIDEO|AUDIO|CANVAS|INPUT|BUTTON|SELECT|TEXTAREA|META|LINK|HEAD|TITLE)$/.test(tag))continue;
      // lien (1er déc.) : seulement une adresse web, mail ou téléphone ; le texte garde ses mises en forme
      if(tag==="A"){var lu=lnSafe(c.getAttribute("href"));if(lu&&c.textContent){var la=document.createElement("a");la.className="nlink";la.setAttribute("href",lu);parent.appendChild(la);add(la,c);continue;}}
      var target=parent,td=stVal(c,"text-decoration-line")||stVal(c,"text-decoration"),fw=stVal(c,"font-weight"),fs=stVal(c,"font-style");
      if(rteBlock(c)){var dv=document.createElement("div");parent.appendChild(dv);target=dv;}
      var f=[];
      if(tag==="B"||tag==="STRONG"||fw==="bold"||+fw>=600)f.push("b");
      if(tag==="I"||tag==="EM"||fs==="italic")f.push("i");
      if(tag==="U"||/underline/.test(td))f.push("u");
      if(tag==="S"||tag==="STRIKE"||tag==="DEL"||/line-through/.test(td))f.push("s");
      f.forEach(function(t){var e=document.createElement(t);target.appendChild(e);target=e;});
      var k=hlOf(c);
      if(k){var sp=document.createElement("span");sp.className="hl-"+k;target.appendChild(sp);target=sp;}
      add(target,c);
    }
  }
  add(out,tpl.content);
  phUnnest(out);
  // mises en forme vides : retirées
  Array.prototype.slice.call(out.querySelectorAll("b,i,u,s,span")).reverse().forEach(function(e){if(!e.textContent&&!e.querySelector("br,img,a"))e.remove();});
  return out.innerHTML;
}
/* 11 déc. : en écrivant juste à côté d'une photo, les lignes suivantes se rangeaient DANS le bloc de la photo :
   une photo ajoutée plus bas partait alors tout en bas. Les lignes sont remises après la photo. */
function phUnnest(root){
  for(var k=0;k<50;k++){
    var bad=null;
    Array.prototype.some.call(root.querySelectorAll("div > img.nimg"),function(im){
      var p=im.parentNode;if(p===root)return false;for(var c=p.firstChild;c;c=c.nextSibling)if(rteBlock(c)){bad=[p,c];return true;}
      return false;
    });
    if(!bad)return;
    var p=bad[0],c=bad[1],at=p.nextSibling,par=p.parentNode,run=null;
    while(c){
      var n=c.nextSibling;
      if(rteBlock(c)){run=null;par.insertBefore(c,at);}
      else if(c.nodeType===3&&!c.data.trim()&&!run){p.removeChild(c);}
      else{if(!run){run=document.createElement("div");par.insertBefore(run,at);}run.appendChild(c);}
      c=n;
    }
  }
}
function noteHtml(d){
  var t=String(d.text||"");
  return d.html&&d.hk===hsh(t)?rteClean(d.html):rteFromText(t);
}
function rteSelect(root,a,b){
  var map=[];rteText(root,map);
  function pos(o){
    for(var i=map.length-1;i>=0;i--){if(map[i][0]<=o){var n=map[i][1];return [n,Math.min(n.data.length,o-map[i][0])];}}
    return [root,0];
  }
  var p=pos(a),q=pos(b),r=document.createRange();
  try{r.setStart(p[0],p[1]);r.setEnd(q[0],q[1]);var s=window.getSelection();s.removeAllRanges();s.addRange(r);}catch(e){}
}
// enregistre le contenu de l'éditeur dans la note
function rteSave(el){
  var id=state.noteOpen,d=get(id);if(!d||!el)return;
  var t=rteText(el);
  if(t.length>20000){showToast("Note trop longue : 20 000 caractères au plus",true);}
  d.text=t;d.html=rteClean(el.innerHTML);d.hk=hsh(t);
  if(!t.trim()&&!/<(img|a) /.test(d.html)){delete d.html;delete d.hk;}   // une note avec seulement des photos garde sa mise en forme
  d.updated=Date.now();
  state.items.set(id,d);dirty[id]=d;persistLocal();
  var m=$("ne-meta");if(m)m.textContent=edMeta(d);
  clearTimeout(noteTimers[id]);noteTimers[id]=setTimeout(function(){flushNote(id);},700);
}
// mise en forme : boutons de la barre et raccourcis clavier
function rteBody(){var el=$("ne-body");return el&&el.isContentEditable?el:null;}
function rteFocus(){
  var el=rteBody();if(!el)return null;
  var s=window.getSelection();
  if(!s.rangeCount||!el.contains(s.anchorNode)){el.focus();var r=document.createRange();r.selectNodeContents(el);r.collapse(false);s.removeAllRanges();s.addRange(r);}
  return el;
}
function rteCmd(cmd){
  if(!rteFocus())return;
  try{document.execCommand("styleWithCSS",false,false);}catch(e){}
  document.execCommand(cmd,false,null);
  rteState();
}
// surlignage de la sélection (k = clé de couleur, "" = enlever)
// curseur dans un passage surligné, sans sélection : on en sort, la suite s'écrit sans surlignage
function rteHlEscape(){
  var el=$("ne-body"),s=window.getSelection();if(!el||!s.rangeCount||!s.isCollapsed)return false;
  var sp=null;for(var n=s.anchorNode;n&&n!==el;n=n.parentNode)if(hlOf(n))sp=n;
  if(!sp)return false;
  var z=document.createTextNode("\u200b");sp.parentNode.insertBefore(z,sp.nextSibling);
  var r=document.createRange();r.setStart(z,1);r.collapse(true);s.removeAllRanges();s.addRange(r);
  rteState();return true;
}
/* Surligner : toucher une couleur l'applique ; toucher la couleur déjà active l'enlève ; « × » enlève.
   Sans sélection (simple curseur), la couleur choisie vaut pour la suite de la frappe : elle reste affichée comme active
   (hlPending) jusqu'à ce qu'on tape ou qu'on déplace le curseur. */
var hlPending="", hlPendingAt=null;
function rteHl(k){
  var el=rteFocus();if(!el)return;
  var s=window.getSelection();if(!s.rangeCount)return;
  var cur=rteHlAt()||hlPending;
  if(k&&k===cur)k="";                                   // même couleur une deuxième fois = enlever
  if(s.isCollapsed){
    if(!k){
      if(hlPending&&!rteHlAt()){hlCancelTyping();}       // couleur choisie mais rien tapé : on l'oublie
      else rteHlEscape();                                // dans un passage surligné : la suite s'écrit sans
      hlPending="";hlPendingAt=null;rteState();return;
    }
    hlTypingColor(k);hlPending=k;hlPendingAt=hlCaretKey();rteState();return;
  }
  if(k){
    try{document.execCommand("styleWithCSS",false,true);}catch(e){}
    document.execCommand("hiliteColor",false,hlHex(k));
    try{document.execCommand("styleWithCSS",false,false);}catch(e){}
    hlNorm(el);
  }else hlStrip(el,s.getRangeAt(0));
  hlPending="";hlPendingAt=null;
  rteSave(el);rteState();
}
function hlTypingColor(k){
  try{document.execCommand("styleWithCSS",false,true);}catch(e){}
  document.execCommand("hiliteColor",false,hlHex(k));
  try{document.execCommand("styleWithCSS",false,false);}catch(e){}
}
function hlCancelTyping(){
  // le navigateur garde la couleur « en attente » : on la remplace par « aucune »
  try{document.execCommand("styleWithCSS",false,true);}catch(e){}
  try{document.execCommand("hiliteColor",false,"transparent");}catch(e){}
  try{document.execCommand("styleWithCSS",false,false);}catch(e){}
}
function hlCaretKey(){var s=window.getSelection();return s.rangeCount?[s.anchorNode,s.anchorOffset]:null;}
// enlever le surlignage d'une sélection, même d'un bout de passage surligné (le reste garde sa couleur)
function hlStrip(el,r){
  // 1. couper les textes aux bords de la sélection
  var sc=r.startContainer,so=r.startOffset,ec=r.endContainer,eo=r.endOffset;
  if(ec.nodeType===3&&eo>0&&eo<ec.data.length){ec.splitText(eo);}
  if(sc.nodeType===3&&so>0&&so<sc.data.length){var t2=sc.splitText(so);if(ec===sc){ec=t2;eo=ec.data.length;}sc=t2;so=0;}
  var rr=document.createRange();rr.setStart(sc,so);rr.setEnd(ec,eo);
  // 2. textes entièrement dans la sélection
  var w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),n,list=[];
  while((n=w.nextNode()))if(n.data.length&&rr.intersectsNode(n)){var nr=document.createRange();nr.selectNodeContents(n);
    if(rr.compareBoundaryPoints(Range.START_TO_START,nr)<=0&&rr.compareBoundaryPoints(Range.END_TO_END,nr)>=0)list.push(n);}
  // 3. sortir chacun de ses passages surlignés (en coupant le passage en deux si besoin)
  list.forEach(function(t){
    for(var a=hlAnc(el,t);a;a=hlAnc(el,t))hlLift(a,t);
  });
  // 4. ménage : passages vides, et la sélection reste sur le texte traité
  Array.prototype.slice.call(el.querySelectorAll("span")).forEach(function(sp){if(!sp.textContent&&!sp.querySelector("img,br"))sp.remove();});
  if(list.length){var ns=document.createRange();ns.setStart(list[0],0);var l=list[list.length-1];ns.setEnd(l,l.data.length);var sel=window.getSelection();sel.removeAllRanges();sel.addRange(ns);}
}
function hlAnc(el,t){for(var n=t.parentNode;n&&n!==el;n=n.parentNode)if(n.tagName==="SPAN"&&hlOf(n))return n;return null;}
function hlLift(a,t){
  var r=document.createRange(),p=a.parentNode;
  r.setStart(a,0);r.setEndBefore(t);var left=r.extractContents();
  r=document.createRange();r.setStartAfter(t);r.setEnd(a,a.childNodes.length);var right=r.extractContents();
  function keep(fr){return fr.textContent.length||(fr.querySelector&&fr.querySelector("img,br"));}
  if(keep(left)){var la=a.cloneNode(false);la.appendChild(left);p.insertBefore(la,a);}
  if(keep(right)){var ra=a.cloneNode(false);ra.appendChild(right);p.insertBefore(ra,a.nextSibling);}
  while(a.firstChild)p.insertBefore(a.firstChild,a);
  p.removeChild(a);
}
function rteHlAt(){
  var s=window.getSelection();if(!s.rangeCount)return "";
  // sélection : la couleur commune à tout le texte sélectionné (le bord d'un mot voisin ne compte pas)
  if(!s.isCollapsed){var el=$("ne-body"),r=s.getRangeAt(0);if(el&&el.contains(r.commonAncestorContainer)){
    var w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),tn,key=null;
    while((tn=w.nextNode())){if(!r.intersectsNode(tn)||!tn.data.replace(/\u200b/g,"").length)continue;
      var a0=tn===r.startContainer?r.startOffset:0,b0=tn===r.endContainer?r.endOffset:tn.data.length;if(b0<=a0)continue;
      var an=hlAnc(el,tn),kk=an?hlOf(an):"";if(key===null)key=kk;else if(key!==kk)return "";}
    return key||"";}}
  for(var n=s.anchorNode;n&&n.id!=="ne-body";n=n.parentNode){var k=hlOf(n);if(k)return k;}
  return "";
}
// état des boutons (gras actif, etc.)
// panneau « Aa » : ouvert ou fermé (les boutons de l'en-tête restent toujours là)
var aaOpen=false;
function rteMode(){
  var p=$("ne-aa");if(p)p.hidden=!aaOpen;
  var ab=document.querySelector('#ne-tools [data-act="aa"]');if(ab)ab.setAttribute("aria-expanded",String(aaOpen));
}
function rteActive(){
  var ab=document.querySelector('#ne-tools [data-act="aa"]');if(!ab)return;
  var s=window.getSelection(),b=$("ne-body"),on=false;
  if(s&&s.rangeCount&&b&&b.contains(s.anchorNode)){
    ["bold","italic","underline","strikeThrough"].forEach(function(c){try{if(document.queryCommandState(c))on=true;}catch(e){}});
    if(rteHlAt()||hlPending)on=true;
  }
  ab.classList.toggle("on",on);
}
function rteState(){
  rteMode();rteActive();
  var bar=$("ne-aa");if(!bar)return;
  ["bold","italic","underline","strikeThrough"].forEach(function(c){var b=bar.querySelector('[data-v="'+c+'"]');if(b){var on=false;try{on=document.queryCommandState(c);}catch(e){}b.setAttribute("aria-pressed",String(!!on));}});
  if(hlPending){var ck=hlCaretKey();if(!ck||!hlPendingAt||ck[0]!==hlPendingAt[0]||ck[1]!==hlPendingAt[1]||rteHlAt())hlPending="";}
  var k=rteHlAt()||hlPending;Array.prototype.forEach.call(document.querySelectorAll("#ne-aa .hlc"),function(c){c.setAttribute("aria-pressed",String(c.dataset.v===k&&!!k));});
}
document.addEventListener("selectionchange",function(){if($("ne-tools"))rteState();var b=$("ne-body"),sl=window.getSelection();if(b&&sl&&sl.rangeCount&&b.contains(sl.anchorNode))phRange=sl.getRangeAt(0).cloneRange();});
document.addEventListener("focusin",function(){if($("ne-tools"))rteMode();});
document.addEventListener("focusout",function(){setTimeout(function(){
  var t=$("ne-tools"),a=document.activeElement;if(!t)return;
  if(a!==$("ne-body")&&!(a&&t.contains(a))&&!document.querySelector("#ne-tools input:focus")&&!(a&&a.id==="ne-title"))aaOpen=false;   // on a quitté la note : le panneau « Aa » se ferme
  rteMode();
},0);});
// raccourcis : ⌘ sur Mac, Ctrl ailleurs ; affichés dans le panneau « Aa » sur ordinateur
var IS_MAC=/Mac/.test(navigator.platform||"")&&!IS_IOS;
function kbd(s){return IS_MAC?s:s.replace("⌘","Ctrl ").replace("⇧","Maj ");}
var RTE_ICON={
  bold:'<b>B</b>',italic:'<i>I</i>',underline:'<u>U</u>',strikeThrough:'<s>S</s>'
};
function fmtBar(){
  return '<div class="ne-tools" id="ne-tools" role="toolbar" aria-label="Outils de la note">'+
    '<button type="button" class="icon tb" data-act="aa" aria-expanded="false" aria-controls="ne-aa" aria-label="Mise en forme du texte" title="Mise en forme"><span class="aa-ic" aria-hidden="true">Aa</span><i class="aadot" aria-hidden="true"></i></button>'+
    '<button type="button" class="icon tb" data-act="att-pick" data-v="any" aria-label="Ajouter une photo ou un fichier" title="Ajouter une photo ou un fichier"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>'+
    // sans « accept » : iOS propose d'un seul toucher Photothèque, Prendre une photo, Choisir les fichiers
    '<input type="file" id="att-any" multiple hidden tabindex="-1">'+
    '<div class="ne-aa" id="ne-aa" hidden role="group" aria-label="Mise en forme du texte">'+
      '<div class="aa-row">'+[["bold","Gras","⌘B"],["italic","Italique","⌘I"],["underline","Souligné","⌘U"],["strikeThrough","Barré","⌘⇧X"]].map(function(x){
        return '<button type="button" class="fb" data-act="fmt" data-v="'+x[0]+'" aria-pressed="false" aria-label="'+x[1]+'" title="'+x[1]+' ('+kbd(x[2])+')">'+RTE_ICON[x[0]]+'<kbd>'+kbd(x[2])+'</kbd></button>';}).join("")+
        '<button type="button" class="fb" data-act="ln" aria-pressed="false" aria-label="Lien" title="Lien ('+kbd("⌘K")+')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg><kbd>'+kbd("⌘K")+'</kbd></button></div>'+
      '<form class="aa-row lnrow" id="ln-row" hidden novalidate action="#"><input id="ln-url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Colle l\'adresse du lien" aria-label="Adresse du lien">'+
        '<button type="submit" class="lnok" data-act="ln-ok">OK</button><button type="button" class="lndel" data-act="ln-del" hidden>Retirer</button></form>'+
      '<div class="aa-row hlrow" id="hl-pop">'+HL.map(function(h){return '<button type="button" class="hlc hl-'+h[0]+'" data-act="hl" data-v="'+h[0]+'" aria-label="Surligner en '+h[2].toLowerCase()+'" title="'+h[2]+'"></button>';}).join("")+
        '<span class="hlk"><kbd>'+kbd("⌘⇧H")+'</kbd></span><button type="button" class="hlc none" data-act="hl" data-v="" aria-label="Enlever le surlignage" title="Sans surlignage"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'+
    '</div></div>';
}
// coller : texte seul (pas les styles d'une page web)
document.addEventListener("paste",function(ev){
  if(!ev.target||!ev.target.closest||!ev.target.closest("#ne-body"))return;
  var cd=ev.clipboardData;if(!cd)return;
  // une capture d'écran ou une image copiée : ajoutée comme photo (⌘V sur Mac)
  var fs=Array.prototype.filter.call(cd.files||[],function(f){return f&&f.size;});
  if(!fs.length&&cd.items)Array.prototype.forEach.call(cd.items,function(it){if(it.kind==="file"){var f=it.getAsFile();if(f)fs.push(f);}});
  if(fs.length){ev.preventDefault();var s=window.getSelection();if(s.rangeCount)phRange=s.getRangeAt(0).cloneRange();phAdd(fs,"img");return;}
  var t=cd.getData("text/plain");if(t==null)return;
  ev.preventDefault();
  if(lnPaste(t))return;   // une adresse : devient un lien
  document.execCommand("insertText",false,t);
});
// glisser des photos ou des fichiers dans la note (ordinateur)
document.addEventListener("dragover",function(ev){
  if(!ev.target||!ev.target.closest||!ev.target.closest("#nb-ed"))return;
  if(ev.dataTransfer&&Array.prototype.indexOf.call(ev.dataTransfer.types||[],"Files")>=0){ev.preventDefault();ev.dataTransfer.dropEffect="copy";$("nb-ed").classList.add("dropping");}
});
document.addEventListener("dragleave",function(ev){if(ev.target&&ev.target.id==="nb-ed")$("nb-ed").classList.remove("dropping");});
document.addEventListener("drop",function(ev){
  var ed=$("nb-ed");if(ed)ed.classList.remove("dropping");
  if(!ev.target||!ev.target.closest||!ev.target.closest("#nb-ed"))return;
  var fs=ev.dataTransfer&&ev.dataTransfer.files;if(!fs||!fs.length)return;
  ev.preventDefault();
  var r=document.caretRangeFromPoint?document.caretRangeFromPoint(ev.clientX,ev.clientY):null,b=$("ne-body");
  if(r&&b&&b.contains(r.startContainer))phRange=r;
  phAdd(fs,"img");
});
// raccourcis : ⌘/Ctrl B, I, U (navigateur), ⌘/Ctrl ⇧ X (barré), ⌘/Ctrl ⇧ H (surligner en jaune ou enlever)
document.addEventListener("keydown",function(ev){
  if(!ev.target||ev.target.id!=="ne-body"||!(ev.metaKey||ev.ctrlKey)||ev.altKey)return;
  var k=String(ev.key||"").toLowerCase();
  if(!ev.shiftKey&&(k==="b"||k==="i"||k==="u")){ev.preventDefault();rteCmd(k==="b"?"bold":k==="i"?"italic":"underline");return;}
  if(ev.shiftKey&&k==="x"){ev.preventDefault();rteCmd("strikeThrough");return;}
  if(ev.shiftKey&&k==="h"){ev.preventDefault();rteHl(rteHlAt()?"":"y");}
  if(!ev.shiftKey&&k==="k"){ev.preventDefault();lnOpen();}
});

/* ---------- « Faire le tri » (ordinateur, 25 nov.) : remplace la corbeille au survol, trop facile à toucher par erreur ---------- */
function triIds(){return state.ntri?Object.keys(state.ntri):[];}
function renderTriBar(shown){
  var bar=$("nb-tribar");if(!bar)return;
  if(!state.ntri||state.noteOpen){bar.hidden=true;bar.innerHTML="";document.body.classList.remove("tri");return;}
  document.body.classList.add("tri");
  var n=triIds().length, allOn=shown&&shown.length&&shown.every(function(x){return state.ntri[x.id];});
  bar.hidden=false;
  bar.innerHTML='<button type="button" class="tb-all" data-act="ntri-all">'+(allOn?"Tout désélectionner":"Tout sélectionner")+'</button>'+
    '<span class="tb-n" aria-live="polite">'+(n?n+(n>1?" notes sélectionnées":" note sélectionnée"):"Clique sur les notes à supprimer")+'</span>'+
    '<button type="button" class="tb-del" data-act="ntri-del"'+(n?"":" disabled")+'>Supprimer'+(n?" ("+n+")":"")+'</button>';
}
function triDel(){
  var ids=triIds();if(!ids.length)return;
  var undo=ids.map(function(i){return {id:i,data:get(i)};}).filter(function(u){return u.data;});
  ids.forEach(function(i){remove(i);});
  state.ntri={};render();
  lastDeleted=undo;showToast(undo.length+(undo.length>1?" notes supprimées":" note supprimée"));
}
document.addEventListener("keydown",function(ev){
  if(!state.ntri||state.noteOpen||sheet||curView!=="brouillon")return;
  var t=ev.target&&ev.target.tagName;if(t==="INPUT"||t==="TEXTAREA")return;
  if(ev.key==="Escape"){state.ntri=null;render();var tb=$("nb-tri");if(tb)tb.focus();}
  else if((ev.key==="Backspace"||ev.key==="Delete")&&triIds().length){ev.preventDefault();triDel();}
});

/* ---------- photos et fichiers dans une note (25 nov.) ----------
   Le contenu est rangé sur l'appareil (IndexedDB « closer », magasin « att ») et, une fois connecté, envoyé dans
   Supabase Storage (seau privé « closer-photos », dossier = id du compte). La note ne garde que l'identifiant :
   <img class="nimg" data-p="…"> ou <a class="natt" data-p="…" data-n="nom" data-s="taille">. */
var PH_BUCKET="closer-photos", phDb=null, phUrls={}, phRange=null, PH_MAX=20*1024*1024;
function phOpen(){
  if(phDb)return phDb;
  phDb=new Promise(function(ok,ko){
    if(!window.indexedDB){ko(new Error("IndexedDB indisponible"));return;}
    var r=indexedDB.open("closer",1);
    r.onupgradeneeded=function(){r.result.createObjectStore("att");};
    r.onsuccess=function(){var db=r.result;
      // Chrome et Safari peuvent fermer la base (mise en veille, ménage) : on l'oublie pour la rouvrir au prochain usage
      db.onclose=function(){phDb=null;};db.onversionchange=function(){try{db.close();}catch(e){}phDb=null;};
      ok(db);};
    r.onerror=function(){phDb=null;ko(r.error);};
  });
  return phDb;
}
/* 2 déc. : « The database connection is closing » (Chrome sur Mac) ; la connexion gardée en mémoire était fermée et
   la photo ne s'enregistrait pas. phUse rouvre la base et réessaie une fois. */
function phUse(fn){
  return phOpen().then(fn).catch(function(e){
    var n=e&&e.name,m=String(e&&e.message||"");
    if(n!=="InvalidStateError"&&!/clos/i.test(m))throw e;
    phDb=null;return phOpen().then(fn);
  });
}
// rangé en octets (ArrayBuffer) et non en Blob : Safari refuse les Blob dans IndexedDB dans certains cas
// (navigation privée, et constaté dans les tests WebKit le 25 nov.)
function phPut(id,rec){
  return rec.blob.arrayBuffer().then(function(buf){
    return phUse(function(db){return new Promise(function(ok,ko){var t=db.transaction("att","readwrite");t.objectStore("att").put({buf:buf,type:rec.type||rec.blob.type||"",name:rec.name||""},id);t.oncomplete=function(){ok();};t.onerror=function(){ko(t.error);};t.onabort=function(){ko(t.error);};});});
  });
}
function phGet(id){
  return phUse(function(db){return new Promise(function(ok,ko){var q=db.transaction("att").objectStore("att").get(id);
    q.onsuccess=function(){var r=q.result;if(!r){ok(null);return;}ok({blob:r.blob||new Blob([r.buf],{type:r.type||""}),type:r.type,name:r.name});};q.onerror=function(){ko(q.error);};});});
}
function phPath(id){return SU?SU.id+"/"+id:null;}
// file d'attente des envois (survit à la fermeture de l'appli)
function phQ(){try{return JSON.parse(localStorage.getItem("closer-att-up")||"[]");}catch(e){return [];}}
function phQset(q){try{localStorage.setItem("closer-att-up",JSON.stringify(q));}catch(e){}}
var phBusy=false;
function phFlush(){
  if(phBusy||!SB||!SU||!SB.storage)return Promise.resolve();
  var q=phQ();if(!q.length)return Promise.resolve();
  phBusy=true;
  return q.reduce(function(p,id){return p.then(function(){
    return phGet(id).then(function(rec){
      if(!rec){phQset(phQ().filter(function(x){return x!==id;}));return;}
      return SB.storage.from(PH_BUCKET).upload(phPath(id),rec.blob,{upsert:true,contentType:rec.type||"application/octet-stream"}).then(function(r){
        if(r&&r.error)throw r.error;
        phQset(phQ().filter(function(x){return x!==id;}));
      });
    });
  });},Promise.resolve()).catch(function(e){logErr("photos",e);}).then(function(){phBusy=false;});
}
/* ménage (25 nov., .16) : une photo ou un fichier que plus aucune note n'utilise (photo effacée dans la note,
   note supprimée) est retiré de l'appareil et du compte. Prudences : seulement après une synchro réussie (toutes
   les notes connues), jamais pendant les 6 s du « Annuler », et côté compte seulement après 1 h (le temps qu'une
   note écrite ailleurs arrive, ou qu'on revienne sur un effacement). */
var PH_GRACE=3600*1000, PH_EVERY=10*60*1000, phSweeping=false;
function phRefs(){
  var s={},re=/data-p="([^"]+)"/g,m;
  // notes de la corbeille comprises : leurs photos restent tant qu'on peut les remettre
  state.items.forEach(function(d){if(d&&d.kind==="note"&&d.html){re.lastIndex=0;while((m=re.exec(d.html)))s[m[1]]=1;}});
  trashAll().forEach(function(x){if(x.d.kind==="note"&&x.d.html){re.lastIndex=0;while((m=re.exec(String(x.d.html))))s[m[1]]=1;}});
  var b=$("ne-body");if(b)Array.prototype.forEach.call(b.querySelectorAll("[data-p]"),function(x){s[x.dataset.p]=1;});
  phQ().forEach(function(id){s[id]=1;});
  return s;
}
function phKeys(){return phUse(function(db){return new Promise(function(ok,ko){var q=db.transaction("att").objectStore("att").getAllKeys();q.onsuccess=function(){ok(q.result||[]);};q.onerror=function(){ko(q.error);};});});}
function phDelLocal(ids){
  if(!ids.length)return Promise.resolve();
  ids.forEach(function(id){if(phUrls[id]){try{URL.revokeObjectURL(phUrls[id]);}catch(e){}delete phUrls[id];}delete phFiles[id];});
  return phUse(function(db){return new Promise(function(ok){var t=db.transaction("att","readwrite"),st=t.objectStore("att");ids.forEach(function(id){st.delete(id);});t.oncomplete=ok;t.onerror=ok;t.onabort=ok;});});
}
// tout le dossier du compte (pages de 1000)
function phListAll(){
  var out=[];
  function page(off){
    return SB.storage.from(PH_BUCKET).list(SU.id,{limit:1000,offset:off}).then(function(r){
      if(r&&r.error)throw r.error;var l=(r&&r.data)||[];out=out.concat(l);
      return l.length===1000?page(off+1000):out;
    });
  }
  return page(0);
}
function phRemove(paths){
  var p=Promise.resolve();
  for(var i=0;i<paths.length;i+=100)(function(part){p=p.then(function(){return SB.storage.from(PH_BUCKET).remove(part).then(function(r){if(r&&r.error)throw r.error;});});})(paths.slice(i,i+100));
  return p;
}
function phSweep(force,localOnly){
  if(phSweeping||lastDeleted||state.mode!=="local")return Promise.resolve();
  var last=0;try{last=+localStorage.getItem("closer-att-sweep")||0;}catch(e){}
  if(!force&&Date.now()-last<PH_EVERY)return Promise.resolve();
  if(!localOnly)try{localStorage.setItem("closer-att-sweep",String(Date.now()));}catch(e){}
  phSweeping=true;var refs=phRefs();
  var loc=phKeys().then(function(keys){return phDelLocal(keys.filter(function(k){return !refs[k];}));}).catch(function(e){logErr("photos",e);});
  var cloud=(localOnly||!SB||!SU||!SB.storage)?null:phListAll().then(function(l){
    var now=Date.now();
    var gone=l.filter(function(o){if(!o||!o.name||o.id===null||refs[o.name])return false;var t=Date.parse(o.created_at||o.updated_at||"");return t&&now-t>PH_GRACE;}).map(function(o){return SU.id+"/"+o.name;});
    return phRemove(gone);
  }).catch(function(e){logErr("photos",e);});
  return Promise.all([loc,cloud]).then(function(){phSweeping=false;});
}
// suppression du compte : tout le dossier du compte part avec lui
function phWipeAccount(){
  if(!SB||!SU||!SB.storage)return Promise.resolve();
  return phListAll().then(function(l){return phRemove(l.filter(function(o){return o&&o.name&&o.id!==null;}).map(function(o){return SU.id+"/"+o.name;}));}).catch(function(e){logErr("photos",e);});
}
// contenu d'une pièce jointe : sur l'appareil, sinon téléchargé depuis le compte
function phBlob(id){
  return phGet(id).then(function(rec){
    if(rec)return rec.blob;
    if(!SB||!SU||!SB.storage)return null;
    return SB.storage.from(PH_BUCKET).download(phPath(id)).then(function(r){
      if(!r||r.error||!r.data)return null;
      return phPut(id,{blob:r.data,type:r.data.type||""}).then(function(){return r.data;});
    });
  }).catch(function(e){logErr("photos",e);return null;});
}
function phUrl(id){
  if(phUrls[id])return Promise.resolve(phUrls[id]);
  return phBlob(id).then(function(b){if(!b)return null;phUrls[id]=URL.createObjectURL(b);return phUrls[id];});
}
function phSize(n){n=+n||0;return n<1024*1024?Math.max(1,Math.round(n/1024))+" Ko":(n/1024/1024).toFixed(1).replace(".",",")+" Mo";}
// affiche les photos et pièces jointes d'un éditeur
function phHydrate(root){
  if(!root)return;
  Array.prototype.forEach.call(root.querySelectorAll("img.nimg[data-p]"),function(im){
    if(im.getAttribute("src"))return;
    im.classList.add("loading");
    phUrl(im.dataset.p).then(function(u){
      if(u){im.src=u;im.classList.remove("loading","missing");if(im.parentNode&&im.parentNode.removeAttribute)im.parentNode.removeAttribute("data-wait");}
      else{im.classList.remove("loading");im.classList.add("missing");phWait(im);}
    });
  });
  Array.prototype.forEach.call(root.querySelectorAll("a.natt[data-p]"),function(a){
    a.setAttribute("contenteditable","false");a.setAttribute("role","button");a.setAttribute("href","#");
    a.textContent=a.dataset.n||"Fichier";
    var sz=document.createElement("small");sz.textContent=phSize(a.dataset.s);a.appendChild(sz);
    // gardé prêt en mémoire : sur iPhone, la feuille de partage doit s'ouvrir dans le geste même
    var id=a.dataset.p,nm=a.dataset.n||"Fichier";
    if(!phFiles[id])phBlob(id).then(function(bl){if(bl)phFiles[id]=new File([bl],nm,{type:bl.type||""});});
  });
  Array.prototype.forEach.call(root.querySelectorAll("img.nimg[data-p]"),function(im){
    var id=im.dataset.p;if(!phFiles[id])phBlob(id).then(function(bl){if(bl)phFiles[id]=new File([bl],"photo.jpg",{type:"image/jpeg"});});
  });
}
document.addEventListener("click",function(ev){
  var a=ev.target.closest&&ev.target.closest("#ne-body a.natt");if(!a)return;
  ev.preventDefault();
  var f=phFiles[a.dataset.p];
  if(f&&("ontouchstart" in window)&&navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f]}).catch(function(){});return;}
  var w=window.open("","_blank");
  phUrl(a.dataset.p).then(function(u){if(u&&w)w.location.href=u;else{if(w)w.close();showToast("Fichier introuvable sur cet appareil",true);}});
});
// photo : réduite à 1600 px de côté, en JPEG
function phShrink(file){
  return new Promise(function(ok){
    var u=URL.createObjectURL(file),im=new Image();
    im.onload=function(){
      var k=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),w=Math.round(im.naturalWidth*k),h=Math.round(im.naturalHeight*k);
      var cv=document.createElement("canvas");cv.width=w;cv.height=h;cv.getContext("2d").drawImage(im,0,0,w,h);URL.revokeObjectURL(u);
      cv.toBlob(function(b){ok(b||file);},"image/jpeg",0.82);
    };
    im.onerror=function(){URL.revokeObjectURL(u);ok(null);};   // image que le navigateur ne sait pas lire
    im.src=u;
  });
}
/* 1er déc. : photos HEIC (format des iPhone) ajoutées depuis le Mac. Chrome ne sait pas les lire : l'image restait vide.
   Elles sont converties en JPEG sur l'appareil (bibliothèque heic-to, chargée seulement à ce moment-là). */
var PH_IMG_EXT=/\.(jpe?g|png|gif|webp|avif|heic|heif|bmp|tiff?)$/i;
function phIsImg(f){return /^image\//.test(f.type||"")||(!f.type&&PH_IMG_EXT.test(f.name||""));}
function phIsHeic(f){
  if(/^image\/hei[cf]/i.test(f.type||"")||/\.hei[cf]$/i.test(f.name||""))return Promise.resolve(true);
  return f.slice(4,12).arrayBuffer().then(function(b){return /^ftyp(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(String.fromCharCode.apply(null,new Uint8Array(b)));}).catch(function(){return false;});
}
var phHeicLib=null;
function phHeic(f){
  if(!phHeicLib)phHeicLib=import(new URL("vendor/heic-to-1.6.7.js",document.baseURI).href).catch(function(e){phHeicLib=null;throw e;});
  return phHeicLib.then(function(m){return m.heicTo({blob:f,type:"image/jpeg",quality:0.9});});
}
// photo prête à ranger : JPEG réduit, ou null si elle ne peut pas être lue
function phPhoto(f){
  return phShrink(f).then(function(b){
    if(b)return b;
    return phIsHeic(f).then(function(h){
      if(!h)return null;
      showToast("Conversion de la photo HEIC…");
      return phHeic(f).then(phShrink).catch(function(e){logErr("photos heic",e&&(e.name+" "+e.message)||e);return null;});
    });
  });
}
/* 11 déc. (Maxence) : la photo va à l'endroit du curseur, même au milieu d'une ligne ou d'un paragraphe
   (avant : après le bloc de tout premier niveau, souvent tout en bas). Deux photos côte à côte s'il reste de la place. */
function phLine(n,body){   // bloc (ligne) qui contient n, ou la note elle-même
  for(var e=n&&n.nodeType===1?n:n&&n.parentNode;e&&e!==body;e=e.parentNode)if(rteBlock(e))return e;
  return body;
}
function phPics(el){   // photos posées directement dans ce bloc, s'il ne contient rien d'autre (une ligne de photos)
  if(!el||el.nodeType!==1||el.tagName!=="DIV")return null;
  var ps=[];
  for(var c=el.firstChild;c;c=c.nextSibling){
    if(c.nodeType===1&&c.tagName==="IMG"&&c.classList.contains("nimg"))ps.push(c);
    else if(c.nodeType===1&&c.tagName==="BR")continue;
    else if(c.nodeType===3&&!c.data.replace(/[\s​]/g,""))continue;
    else return null;
  }
  return ps.length?ps:null;
}
function phEmpty(el){return !!el&&el.nodeType===1&&el.tagName==="DIV"&&!el.textContent.replace(/[\s​]/g,"")&&!el.querySelector("img,a");}
function phRoom(ps){   // place qui reste sur une ligne de photos (en %), 0 si pleine
  if(!ps||ps.length!==1)return 0;var w=phW(ps[0].getAttribute("data-w"));
  return w&&w<=85?100-w:0;
}
function phInsert(node){
  var body=$("ne-body");if(!body)return;
  body.focus({preventScroll:true});
  var s=window.getSelection(),r=phRange&&body.contains(phRange.startContainer)?phRange.cloneRange():null;
  if(!r){r=document.createRange();r.selectNodeContents(body);r.collapse(false);}
  r.collapse(true);
  var line=phLine(r.startContainer,body),img=node.tagName==="IMG";
  // à côté d'une photo qui laisse de la place : sur sa ligne (curseur sur la ligne de la photo, ou sur la ligne vide juste dessous)
  var row=null;
  if(img){
    var cand=phPics(line)?line:(phEmpty(line)&&line!==body?line.previousElementSibling:null),room=phRoom(phPics(cand));
    if(room){row=cand;phSetW(node,Math.max(15,room));}
  }
  var wrap,next;
  if(row){row.appendChild(node);wrap=row;next=row.nextSibling;}
  else{
    wrap=document.createElement("div");wrap.appendChild(node);
    var host=line,a=document.createRange();a.setStart(r.startContainer,r.startOffset);a.setEnd(host,host.childNodes.length);
    var b=document.createRange();b.setStart(host,0);b.setEnd(r.startContainer,r.startOffset);
    var has=function(x){var f=x.cloneContents();return !!(f.textContent.replace(/[\s​]/g,"")||(f.querySelector&&f.querySelector("img,a")));};
    if(host===body){
      // texte posé directement dans la note : coupé au curseur
      var rest=has(a)||a.cloneContents().querySelector("div")?a.extractContents():null;
      body.appendChild(wrap);
      if(rest){
        // la suite de la ligne (texte hors bloc) devient sa propre ligne
        var ln=null;while(rest.firstChild&&!rteBlock(rest.firstChild)){if(!ln)ln=document.createElement("div");ln.appendChild(rest.firstChild);}
        if(ln&&(ln.textContent.replace(/[\s\u200b]/g,"")||ln.querySelector("img,a")))body.appendChild(ln);
        body.appendChild(rest);
      }
    }else if(!has(a)){host.parentNode.insertBefore(wrap,host.nextSibling);}
    else if(!has(b)){host.parentNode.insertBefore(wrap,host);}
    else{
      // au milieu d'une ligne : coupée en deux, la photo entre les deux
      var tail=host.cloneNode(false);tail.appendChild(a.extractContents());
      host.parentNode.insertBefore(wrap,host.nextSibling);host.parentNode.insertBefore(tail,wrap.nextSibling);
    }
    next=wrap.nextSibling;
  }
  // une ligne où écrire juste après la photo
  if(!phEmpty(next)){var after=document.createElement("div");after.appendChild(document.createElement("br"));wrap.parentNode.insertBefore(after,wrap.nextSibling);next=after;}
  var nr=document.createRange();nr.setStart(next,0);nr.collapse(true);s.removeAllRanges();s.addRange(nr);phRange=nr.cloneRange();
  rteSave(body);phHydrate(body);
  try{wrap.scrollIntoView({block:"center",behavior:"smooth"});}catch(e){}
}
/* 1er déc. : sur Mac, une photo choisie dans « Photos » du sélecteur est d'abord copiée par macOS dans un dossier
   temporaire (« uuid=… ») : Chrome peut la trouver encore illisible (NotReadableError). On lit tout de suite son
   contenu, en réessayant quelques fois, et on travaille sur cette copie en mémoire. */
function phRead(f,n){
  n=n||0;
  return f.arrayBuffer().then(function(buf){
    if(!buf.byteLength&&n<4)throw {name:"Vide"};
    return new File([buf],f.name||"photo",{type:f.type||"",lastModified:f.lastModified||Date.now()});
  }).catch(function(e){
    if(n>=4)throw e;
    return new Promise(function(ok){setTimeout(ok,[300,800,1500,3000][n]);}).then(function(){return phRead(f,n+1);});
  });
}
function phAdd(files,kind){
  files=Array.prototype.slice.call(files||[]);if(!files.length)return;
  files.reduce(function(p,f0){return p.then(function(){return phRead(f0).catch(function(e){
    logErr("photos lecture",e&&(e.name+" "+e.message)||e);
    showToast("Chrome n'a pas pu lire « "+shortT(f0.name)+" ». Enregistre-la d'abord sur le Bureau, puis ajoute-la depuis là",true);
    return null;
  });}).then(function(f){
    if(!f)return;
    var isImg=phIsImg(f)&&kind!=="file";
    return (isImg?phPhoto(f):Promise.resolve(f)).then(function(b){
      // photo illisible : gardée comme fichier joint plutôt qu'une image vide
      if(!b){isImg=false;b=f;showToast("« "+shortT(f.name)+" » ajoutée comme fichier : ce format de photo ne s'affiche pas ici",true);}
      if(!isImg&&f.size>PH_MAX){showToast("« "+shortT(f.name)+" » dépasse 20 Mo",true);return;}
      var id=newId(),type=isImg?"image/jpeg":(f.type||"application/octet-stream");
      return phPut(id,{blob:b,type:type,name:f.name}).then(function(){
        var q=phQ();q.push(id);phQset(q);
        if(isImg){var im=document.createElement("img");im.className="nimg";im.setAttribute("data-p",id);im.alt="";phInsert(im);}
        else{var a=document.createElement("a");a.className="natt";a.setAttribute("data-p",id);a.setAttribute("data-n",f.name||"Fichier");a.setAttribute("data-s",String(b.size||f.size||0));phInsert(a);}
      });
    });
  });},Promise.resolve()).then(function(){phFlush();}).catch(function(e){logErr("photos",e&&(e.name+" "+e.message)||e);showToast("Impossible d'ajouter ce fichier",true);});
}
// boutons Photos, Appareil photo et Fichiers de la barre (comme Notion) : chacun ouvre directement son sélecteur
document.addEventListener("change",function(ev){
  var t=ev.target;if(!t||!/^att-(any|photos|cam|file)$/.test(t.id||""))return;
  var fs=t.files;if(fs&&fs.length)phAdd(fs,t.id==="att-file"?"file":"img");   // « img » : les images deviennent des photos, le reste des fichiers
});
/* ---------- retours des tests utilisateurs (25 nov.) ---------- */
// photo pas encore là : un message à la place du rectangle gris vide
function phWait(im){
  var w=im.parentNode;if(!w||w.id==="ne-body")return;
  w.setAttribute("data-wait",SU?"Photo pas encore arrivée : elle s'affichera dès qu'elle aura été envoyée depuis l'autre appareil.":"Photo enregistrée sur un autre appareil. Connecte-toi pour la voir ici.");
}
/* 1er déc. : taille d'une photo dans la note (data-w = largeur en % de la note, par pas de 5 ; sans = toute la largeur).
   Au choix dans le plein écran (Petite, Moyenne, Grande, Pleine largeur) ou, sur ordinateur, en tirant la poignée. */
function phW(v){v=Math.round((+v||0)/5)*5;return v>=15&&v<100?v:0;}
function phSetW(im,w){w=phW(w);if(w)im.setAttribute("data-w",String(w));else im.removeAttribute("data-w");}
// 11 déc. : deux photos sur une même ligne (une ligne = un bloc qui ne contient que des photos)
function phPair(im){   // la photo voisine (ligne juste au-dessus, sinon juste en dessous ; lignes vides ignorées) avec qui se mettre côte à côte
  var line=im.parentNode,ps=phPics(line);if(!ps||ps.length!==1)return null;
  function look(dir){var e=line[dir];while(phEmpty(e))e=e[dir];var q=phPics(e);return q&&q.length===1?e:null;}
  return look("previousElementSibling")||look("nextElementSibling");
}
function phJoin(im){
  var other=phPair(im);if(!other)return;
  var line=im.parentNode,o=phPics(other)[0],before=!!(other.compareDocumentPosition(line)&Node.DOCUMENT_POSITION_FOLLOWING);
  // trop large pour deux : chacune à la moitié
  var wa=phW(im.getAttribute("data-w"))||100,wb=phW(o.getAttribute("data-w"))||100;
  if(wa+wb>100){phSetW(im,50);phSetW(o,50);}
  // lignes vides entre les deux : retirées
  for(var e=before?other.nextElementSibling:line.nextElementSibling;e&&e!==(before?line:other);){var n=e.nextElementSibling;if(phEmpty(e))e.remove();e=n;}
  if(before)other.appendChild(im);else other.insertBefore(im,o);
  if(!line.querySelector("img,a")&&!line.textContent.trim())line.remove();
  Array.prototype.forEach.call(other.querySelectorAll(":scope > br"),function(x){x.remove();});
}
function phAlone(im){
  var row=im.parentNode,d=document.createElement("div");
  row.parentNode.insertBefore(d,im===phPics(row)[0]?row:row.nextSibling);d.appendChild(im);
}
var PH_SIZES=[[30,"Petite"],[50,"Moyenne"],[75,"Grande"],[0,"Pleine"]];
// toucher une photo : plein écran, avec Supprimer et Enregistrer
var phFiles={};
function phView(im){
  var u=im.getAttribute("src");if(!u)return;
  var b=$("ne-body");if(b)b.blur();
  var v=document.createElement("div");v.id="ph-view";v.className="phview";v.setAttribute("role","dialog");v.setAttribute("aria-label","Photo");
  var cw=phW(im.getAttribute("data-w"));
  // 1er déc. (Maxence) : les tailles restent cachées derrière « Taille »
  v.innerHTML='<div class="pvimg"><img alt="" src="'+u+'"></div><div class="pvsize" id="pv-size" role="group" aria-label="Taille dans la note" hidden>'+
    PH_SIZES.map(function(x){return '<button type="button" data-act="pv-size" data-v="'+x[0]+'" aria-pressed="'+(x[0]===cw)+'">'+x[1]+'</button>';}).join("")+
    (phPair(im)?'<button type="button" data-act="pv-pair">Côte à côte</button>':'')+
    ((phPics(im.parentNode)||[]).length>1?'<button type="button" data-act="pv-alone">Seule sur sa ligne</button>':'')+
    '</div><div class="pvbar">'+
    '<button type="button" data-act="pv-close">Fermer</button>'+
    '<button type="button" data-act="pv-sizes" aria-expanded="false" aria-controls="pv-size">Taille</button>'+
    (navigator.canShare?'<button type="button" data-act="pv-share">Enregistrer</button>':'')+
    '<button type="button" class="del" data-act="pv-del">Supprimer</button></div>';
  v._img=im;document.body.appendChild(v);if(typeof pzInit==="function")pzInit(v);
  requestAnimationFrame(function(){v.classList.add("open");});
}
function phViewClose(){var v=$("ph-view");if(!v)return;v.classList.remove("open");setTimeout(function(){v.remove();},180);}
document.addEventListener("click",function(ev){
  var im=ev.target.closest&&ev.target.closest("#ne-body img.nimg");
  if(im){ev.preventDefault();phView(im);return;}
  var a=ev.target.closest&&ev.target.closest("[data-act]");if(!a)return;
  var act=a.dataset.act,v=$("ph-view");
  if(act==="pv-close"){phViewClose();}
  else if(act==="pv-sizes"&&v){var ps=$("pv-size"),op=ps.hidden;ps.hidden=!op;a.setAttribute("aria-expanded",String(op));}
  else if((act==="pv-pair"||act==="pv-alone")&&v){
    var bp=$("ne-body");if(act==="pv-pair")phJoin(v._img);else phAlone(v._img);if(bp)rteSave(bp);phViewClose();
  }
  else if(act==="pv-size"&&v){
    var bs=$("ne-body");phSetW(v._img,+a.dataset.v);if(bs)rteSave(bs);phViewClose();
  }
  else if(act==="pv-del"&&v){
    // 2 déc. : « Annuler » 6 s (la note d'avant est gardée ; le ménage des photos attend la fin du délai)
    var im2=v._img,w=im2&&im2.parentNode,b=$("ne-body"),nid=state.noteOpen,before=nid?snap(nid):null;
    if(w&&w!==b&&w.childNodes.length===1)w.remove();else if(im2)im2.remove();
    if(b)rteSave(b);phViewClose();
    if(before){showToast("Photo retirée de la note");lastDeleted={id:nid,data:before};}else showToast("Photo retirée de la note",true);
  }
  else if(act==="pv-share"&&v){
    var f=phFiles[v._img.dataset.p];
    if(f&&navigator.canShare&&navigator.canShare({files:[f]}))navigator.share({files:[f]}).catch(function(){});
  }
});
document.addEventListener("keydown",function(ev){if(ev.key==="Escape"&&$("ph-view")){ev.stopPropagation();phViewClose();}},true);
