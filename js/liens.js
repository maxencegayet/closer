/* Closer · Brouillon : liens dans une note (chargé après brouillon.js). */
/* ---------- liens (1er déc.) ----------
   Coller une adresse la transforme en lien (sur un texte sélectionné : ce texte devient le lien) ; une adresse tapée
   devient un lien à l'espace ou à la ligne suivante ; bouton « Lien » du panneau « Aa » ou ⌘K. Toucher un lien l'ouvre
   dans le navigateur (hors de l'appli installée). La note garde <a class="nlink" href="…">. */
var LN_RE=/^(?:https?:\/\/|www\.)[^\s<>"]+\.[^\s<>"]{2,}$|^(?:https?:\/\/)[^\s<>"]+$/i;
function lnSafe(u){
  u=String(u||"").trim();if(!u||u.length>2000)return "";
  if(/^www\./i.test(u))u="https://"+u;
  if(/^mailto:[^\s<>"]+@[^\s<>"]+$/i.test(u)||/^tel:\+?[\d\s.()-]{3,}$/i.test(u))return u;
  if(!/^https?:\/\/[^\s<>"]+$/i.test(u))return "";
  try{var x=new URL(u);return (x.protocol==="http:"||x.protocol==="https:")&&x.hostname?x.href:"";}catch(e){return "";}
}
// ce que l'on a tapé ou collé ressemble à une adresse (sinon : rien)
function lnUrl(t){
  t=String(t||"").trim();if(!t||/\s/.test(t))return "";
  if(LN_RE.test(t))return lnSafe(t);
  if(/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(t))return "mailto:"+t;
  return "";
}
function lnIn(n){var b=$("ne-body");for(;n&&n!==b;n=n.parentNode)if(n.nodeType===1&&n.tagName==="A"&&n.classList.contains("nlink"))return n;return null;}
function lnMake(url,text){var a=document.createElement("a");a.className="nlink";a.setAttribute("href",url);a.textContent=text;return a;}
function lnCaretAfter(a){
  var z=document.createTextNode("​"),s=window.getSelection(),r=document.createRange();   // pour que la suite ne s'écrive pas dans le lien
  a.parentNode.insertBefore(z,a.nextSibling);r.setStart(z,1);r.collapse(true);s.removeAllRanges();s.addRange(r);
}
function lnPaste(t){
  var url=lnUrl(t),b=$("ne-body"),s=window.getSelection();if(!url||!b||!s.rangeCount)return false;
  var r=s.getRangeAt(0);if(!b.contains(r.commonAncestorContainer))return false;
  if(!r.collapsed&&r.toString().trim()){lnWrap(r,url);}
  else{var a=lnMake(url,t.trim());r.deleteContents();r.insertNode(a);lnCaretAfter(a);}
  rteSave(b);rteState();return true;
}
// le texte sélectionné devient un lien (un lien qui s'y trouvait déjà est remplacé)
function lnWrap(r,url){
  var b=$("ne-body"),s=window.getSelection();
  s.removeAllRanges();s.addRange(r);
  document.execCommand("createLink",false,url);
  Array.prototype.forEach.call(b.querySelectorAll("a[href]:not(.nlink):not(.natt)"),function(a){a.className="nlink";});
}
// adresse tapée : devient un lien quand on tape une espace ou passe à la ligne
function lnAuto(){
  var b=$("ne-body"),s=window.getSelection();if(!b||!s.rangeCount||!s.isCollapsed)return;
  var n=s.anchorNode,o=s.anchorOffset;if(!n||n.nodeType!==3||!b.contains(n)||lnIn(n))return;
  var before=n.data.slice(0,o),m=/(\S+)$/.exec(before);if(!m)return;
  var word=m[1].replace(/[.,;:!?)\]»"']+$/,""),url=lnUrl(word);if(!url)return;
  var st=o-m[1].length,r=document.createRange();r.setStart(n,st);r.setEnd(n,st+word.length);
  var a=lnMake(url,word);r.deleteContents();r.insertNode(a);
  var after=a.nextSibling;if(!after||after.nodeType!==3){after=document.createTextNode("");a.parentNode.insertBefore(after,a.nextSibling);}
  var c=document.createRange();c.setStart(after,Math.min(after.data.length,o-st-word.length));c.collapse(true);s.removeAllRanges();s.addRange(c);
  rteSave(b);
}
document.addEventListener("keydown",function(ev){
  if(!ev.target||ev.target.id!=="ne-body"||ev.metaKey||ev.ctrlKey||ev.altKey||ev.isComposing)return;
  if(ev.key===" "||ev.key==="Enter")lnAuto();
});
// iPhone : l'espace du clavier n'envoie pas toujours de touche ; on rattrape après coup
document.addEventListener("beforeinput",function(ev){
  if(!ev.target||ev.target.id!=="ne-body")return;
  if((ev.inputType==="insertText"&&ev.data===" ")||ev.inputType==="insertParagraph")lnAuto();
});
// bouton « Lien » / ⌘K : petite ligne dans le panneau « Aa » pour coller l'adresse
var lnRange=null,lnA=null;
function lnOpen(){
  var b=rteBody();if(!b)return;
  var s=window.getSelection(),r=s.rangeCount&&b.contains(s.anchorNode)?s.getRangeAt(0):(phRange&&b.contains(phRange.startContainer)?phRange:null);
  lnRange=r?r.cloneRange():null;lnA=r?lnIn(r.startContainer)||lnIn(r.endContainer):null;
  aaOpen=true;rteMode();
  var row=$("ln-row"),inp=$("ln-url");if(!row||!inp)return;
  row.hidden=false;row.querySelector(".lndel").hidden=!lnA;
  inp.value=lnA?lnA.getAttribute("href"):"";
  setTimeout(function(){inp.focus();inp.select();},0);
}
function lnClose(back){
  var row=$("ln-row");if(row)row.hidden=true;
  if(back){var b=rteBody();if(b){b.focus({preventScroll:true});if(lnRange){var s=window.getSelection();s.removeAllRanges();s.addRange(lnRange);}}}
}
function lnApply(){
  var inp=$("ln-url"),b=rteBody();if(!inp||!b)return;
  var raw=inp.value.trim();if(!raw){lnClose(true);return;}
  var url=lnSafe(raw)||lnUrl(raw)||lnSafe("https://"+raw.replace(/^\/+/,""));
  if(!url||!/\./.test(url.replace(/^https?:\/\//,""))&&!/^(mailto|tel):/.test(url)){showToast("Cette adresse ne ressemble pas à un lien",true);inp.focus();return;}
  b.focus({preventScroll:true});
  var s=window.getSelection();
  if(lnA&&b.contains(lnA)){lnA.setAttribute("href",url);lnCaretAfter(lnA);}
  else{
    var r=lnRange&&b.contains(lnRange.startContainer)?lnRange:null;
    if(!r){r=document.createRange();r.selectNodeContents(b);r.collapse(false);}
    if(!r.collapsed&&r.toString().trim())lnWrap(r,url);
    else{var a=lnMake(url,raw);s.removeAllRanges();s.addRange(r);r.insertNode(a);lnCaretAfter(a);}
  }
  lnClose(false);aaOpen=false;rteMode();rteSave(b);rteState();
}
function lnRemove(){
  var b=rteBody();if(!lnA||!b||!b.contains(lnA)){lnClose(true);return;}
  var p=lnA.parentNode;while(lnA.firstChild)p.insertBefore(lnA.firstChild,lnA);p.removeChild(lnA);
  lnA=null;lnClose(true);aaOpen=false;rteMode();rteSave(b);rteState();
}
document.addEventListener("submit",function(ev){if(ev.target&&ev.target.id==="ln-row"){ev.preventDefault();lnApply();}});
document.addEventListener("keydown",function(ev){if(ev.target&&ev.target.id==="ln-url"&&ev.key==="Escape"){ev.preventDefault();ev.stopPropagation();lnClose(true);}},true);
function lnDesk(){try{return matchMedia("(hover: hover) and (pointer: fine)").matches;}catch(e){return false;}}
// toucher un lien : il s'ouvre dans le navigateur (nouvel onglet, hors de l'appli installée)
document.addEventListener("click",function(ev){
  var a=ev.target.closest&&ev.target.closest("#ne-body a.nlink");if(!a)return;
  ev.preventDefault();
  // 2 déc. : sur ordinateur, un clic simple place le curseur dans le lien (pour modifier son texte) ;
  // ⌘-clic (Ctrl-clic) l'ouvre, comme dans Notes ou Notion. Sur iPhone, toucher l'ouvre toujours.
  if(lnDesk()&&!(ev.metaKey||ev.ctrlKey))return;
  var s=window.getSelection();if(s&&!s.isCollapsed&&a.contains(s.anchorNode))return;   // on sélectionne le texte du lien : pas d'ouverture
  var u=lnSafe(a.getAttribute("href"));if(!u)return;
  if(/^(mailto|tel):/i.test(u)){location.href=u;return;}
  var w=window.open(u,"_blank","noopener,noreferrer");if(!w){try{var x=document.createElement("a");x.href=u;x.target="_blank";x.rel="noopener noreferrer";x.click();}catch(e){}}
});
