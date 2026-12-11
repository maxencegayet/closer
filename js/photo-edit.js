/* Closer · photos du Brouillon (11 déc., demande de Maxence) : plein écran simplifié (Taille, Recadrer, Légende),
   légende sous la photo, recadrer et pivoter, déplacer une photo par appui long, deux photos par ligne.
   Ce qui est enregistré reste <img class="nimg" data-p data-w data-c> dans des <div> : les légendes (span.ncap)
   et la mise en ligne (div.nduo) sont redessinées ici à partir de ces attributs, jamais enregistrées. */

/* ---------- légendes et lignes de photos ---------- */
function phDeco(root){
  if(!root)return;
  Array.prototype.forEach.call(root.querySelectorAll("img.nimg"),function(im){
    var c=im.getAttribute("data-c")||"",s=im.nextSibling,cap=s&&s.nodeType===1&&s.classList.contains("ncap")?s:null;
    var ps=phPics(im.parentNode),row=!!(ps&&ps.length>1);
    if(c||row){
      if(!cap){cap=document.createElement("span");cap.className="ncap";cap.setAttribute("contenteditable","false");im.parentNode.insertBefore(cap,im.nextSibling);}
      if(cap.textContent!==c)cap.textContent=c;
      var w=row?"":String(phW(im.getAttribute("data-w"))||"");   // même largeur que la photo (CSS, pas de style en ligne : CSP)
      if((cap.getAttribute("data-w")||"")!==w){if(w)cap.setAttribute("data-w",w);else cap.removeAttribute("data-w");}
    }else if(cap)cap.remove();
  });
  Array.prototype.forEach.call(root.querySelectorAll(".ncap"),function(s){var p=s.previousSibling;if(!(p&&p.nodeType===1&&p.classList.contains("nimg")))s.remove();});
  Array.prototype.forEach.call(root.querySelectorAll("div"),function(d){
    var ps=phPics(d),on=!!(ps&&ps.length>1),k="";
    if(on){var a=phW(ps[0].getAttribute("data-w"))||50,b=phW(ps[1].getAttribute("data-w"))||50;k="nduo c"+Math.min(85,Math.max(15,Math.round(a/(a+b)*20)*5));}
    if((d.getAttribute("class")||"")!==k){if(k)d.setAttribute("class",k);else d.removeAttribute("class");}
  });
}

/* ---------- deux photos sur une même ligne ---------- */
function phPair(im){   // la photo voisine (ligne au-dessus, sinon en dessous ; lignes vides ignorées)
  var line=im.parentNode,ps=phPics(line);if(!ps||ps.length!==1)return null;
  function look(dir){var e=line[dir];while(phEmpty(e))e=e[dir];var q=phPics(e);return q&&q.length===1?e:null;}
  return look("previousElementSibling")||look("nextElementSibling");
}
function phJoin(im){
  var other=phPair(im);if(!other)return;
  var line=im.parentNode,o=phPics(other)[0],before=!!(other.compareDocumentPosition(line)&Node.DOCUMENT_POSITION_FOLLOWING);
  var wa=phW(im.getAttribute("data-w"))||100,wb=phW(o.getAttribute("data-w"))||100;
  if(wa+wb>100){phSetW(im,50);phSetW(o,50);}
  for(var e=before?other.nextElementSibling:line.nextElementSibling;e&&e!==(before?line:other);){var n=e.nextElementSibling;if(phEmpty(e))e.remove();e=n;}
  if(before)other.appendChild(im);else other.insertBefore(im,o);
  if(!line.querySelector("img,a")&&!line.textContent.trim())line.remove();
  Array.prototype.forEach.call(other.querySelectorAll(":scope > br"),function(x){x.remove();});
}
function phAlone(im){
  var row=im.parentNode,d=document.createElement("div");
  row.parentNode.insertBefore(d,im===phPics(row)[0]?row:row.nextSibling);d.appendChild(im);
}

/* ---------- plein écran ---------- */
var PH_SIZES=[[30,"Petite"],[50,"Moyenne"],[75,"Grande"],[0,"Pleine"]];
var PH_IC={
  x:'<path d="M6 6l12 12M18 6L6 18"/>',
  share:'<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  del:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  size:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M14 10l7-7M21 9V3h-6M10 14l-7 7M3 15v6h6"/>',
  crop:'<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  cap:'<path d="M4 6h16M4 12h16M4 18h10"/>',
  rot:'<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'
};
function phIc(k){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+PH_IC[k]+'</svg>';}
function phView(im,panel){
  var u=im.getAttribute("src");if(!u)return;
  var b=$("ne-body");if(b)b.blur();
  var v=document.createElement("div");v.id="ph-view";v.className="phview";v.setAttribute("role","dialog");v.setAttribute("aria-label","Photo");
  var cw=phW(im.getAttribute("data-w")),pair=phPair(im),many=(phPics(im.parentNode)||[]).length>1;
  v.innerHTML='<div class="pvtop">'+
      '<button type="button" class="pvi" data-act="pv-close" aria-label="Fermer">'+phIc("x")+'</button>'+
      '<span class="pvsp"></span>'+
      (navigator.canShare?'<button type="button" class="pvi" data-act="pv-share" aria-label="Enregistrer ou partager">'+phIc("share")+'</button>':'')+
      '<button type="button" class="pvi" data-act="pv-del" aria-label="Supprimer">'+phIc("del")+'</button></div>'+
    '<div class="pvimg"><img alt="" src="'+u+'"></div>'+
    '<p class="pvcap" id="pv-cap-txt"></p>'+
    '<div class="pvpanel" id="pv-size" role="group" aria-label="Taille dans la note" hidden>'+
      '<div class="pvseg">'+PH_SIZES.map(function(x){return '<button type="button" data-act="pv-size" data-v="'+x[0]+'" aria-pressed="'+(x[0]===cw)+'">'+x[1]+'</button>';}).join("")+'</div>'+
      (pair?'<button type="button" class="pvlink" data-act="pv-pair">Mettre à côté de la photo voisine</button>':'')+
      (many?'<button type="button" class="pvlink" data-act="pv-alone">Mettre seule sur sa ligne</button>':'')+
    '</div>'+
    '<form class="pvpanel pvcapf" id="pv-cap" hidden novalidate action="#"><input id="pv-cap-in" type="text" maxlength="200" enterkeyhint="done" autocomplete="off" placeholder="Ajouter une légende" aria-label="Légende">'+
      '<button type="submit" data-act="pv-cap-ok">OK</button></form>'+
    '<div class="pvtools" role="toolbar" aria-label="Modifier la photo">'+
      '<button type="button" data-act="pv-sizes" aria-expanded="false" aria-controls="pv-size">'+phIc("size")+'<span>Taille</span></button>'+
      '<button type="button" data-act="pv-crop">'+phIc("crop")+'<span>Recadrer</span></button>'+
      '<button type="button" data-act="pv-caps" aria-expanded="false" aria-controls="pv-cap">'+phIc("cap")+'<span>Légende</span></button>'+
    '</div>';
  v._img=im;document.body.appendChild(v);
  $("pv-cap-txt").textContent=im.getAttribute("data-c")||"";
  if(typeof pzInit==="function")pzInit(v);
  requestAnimationFrame(function(){v.classList.add("open");});
  if(panel)phPanel(panel);
}
function phViewClose(){var v=$("ph-view");if(!v)return;v.classList.remove("open");setTimeout(function(){v.remove();},180);}
function phPanel(k){   // un seul panneau ouvert à la fois : Taille ou Légende
  var v=$("ph-view");if(!v)return;
  [["pv-size","pv-sizes"],["pv-cap","pv-caps"]].forEach(function(x){
    var p=$(x[0]),btn=v.querySelector('[data-act="'+x[1]+'"]'),on=x[0]===k&&p.hidden;
    p.hidden=!on;btn.setAttribute("aria-expanded",String(on));
  });
  v.classList.toggle("panel",!!v.querySelector(".pvpanel:not([hidden])"));
  if(k==="pv-cap"&&!$("pv-cap").hidden){var i=$("pv-cap-in");i.value=v._img.getAttribute("data-c")||"";i.focus();}
}
function phSaveNote(){var b=$("ne-body");if(b)rteSave(b);}
document.addEventListener("click",function(ev){
  if(Date.now()-phMvEnd<600){if(ev.target.closest&&ev.target.closest("#ne-body"))ev.preventDefault();return;}
  var im=ev.target.closest&&ev.target.closest("#ne-body img.nimg");
  if(im){ev.preventDefault();phView(im);return;}
  var cp=ev.target.closest&&ev.target.closest("#ne-body .ncap");
  if(cp){var pi=cp.previousSibling;if(pi&&pi.classList&&pi.classList.contains("nimg")){ev.preventDefault();phView(pi,"pv-cap");}return;}
  var a=ev.target.closest&&ev.target.closest("[data-act]");if(!a)return;
  var act=a.dataset.act,v=$("ph-view");if(!v||!/^pv-/.test(act))return;
  if(act==="pv-close")phViewClose();
  else if(act==="pv-sizes")phPanel("pv-size");
  else if(act==="pv-caps")phPanel("pv-cap");
  else if(act==="pv-size"){phSetW(v._img,+a.dataset.v);phSaveNote();phViewClose();}
  else if(act==="pv-pair"||act==="pv-alone"){if(act==="pv-pair")phJoin(v._img);else phAlone(v._img);phSaveNote();phViewClose();}
  else if(act==="pv-crop")phCrop(v._img);
  else if(act==="pv-del"){
    // 2 déc. : « Annuler » 6 s (la note d'avant est gardée ; le ménage des photos attend la fin du délai)
    var im2=v._img,w=im2&&im2.parentNode,b=$("ne-body"),nid=state.noteOpen,before=nid?snap(nid):null;
    if(w&&w!==b&&(phPics(w)||[]).length===1)w.remove();else if(im2)im2.remove();
    phSaveNote();phViewClose();
    if(before){showToast("Photo retirée de la note");lastDeleted={id:nid,data:before};}else showToast("Photo retirée de la note",true);
  }
  else if(act==="pv-share"){
    var f=phFiles[v._img.dataset.p];
    if(f&&navigator.canShare&&navigator.canShare({files:[f]}))navigator.share({files:[f]}).catch(function(){});
  }
});
document.addEventListener("submit",function(ev){
  if(!ev.target||ev.target.id!=="pv-cap")return;
  ev.preventDefault();
  var v=$("ph-view");if(!v)return;
  var t=$("pv-cap-in").value.replace(/\s+/g," ").trim().slice(0,200);
  if(t)v._img.setAttribute("data-c",t);else v._img.removeAttribute("data-c");
  phSaveNote();phViewClose();
});
document.addEventListener("keydown",function(ev){
  if(ev.key!=="Escape")return;
  if($("ph-crop")){ev.stopPropagation();phCropClose();return;}
  if($("ph-view")){ev.stopPropagation();phViewClose();}
},true);

/* ---------- recadrer et pivoter ---------- */
var phCr=null;
function phCrop(im){
  var src=new Image();
  src.onload=function(){
    var o=document.createElement("div");o.id="ph-crop";o.className="phcrop";o.setAttribute("role","dialog");o.setAttribute("aria-label","Recadrer la photo");
    o.innerHTML='<div class="crstage"><div class="crwrap"><canvas></canvas><div class="crbox" id="cr-box">'+
      [['tl','nw'],['tr','ne'],['bl','sw'],['br','se']].map(function(k){return '<span class="crh '+k[0]+'" data-h="'+k[1]+'"></span>';}).join("")+'</div></div></div>'+
      '<div class="crbar"><button type="button" data-cr="cancel">Annuler</button>'+
      '<button type="button" class="pvi" data-cr="rot" aria-label="Pivoter">'+phIc("rot")+'</button>'+
      '<button type="button" class="crok" data-cr="ok">OK</button></div>';
    document.body.appendChild(o);
    phCr={im:im,src:src,rot:0,r:{x:0,y:0,w:1,h:1},o:o,cv:o.querySelector("canvas"),box:o.querySelector(".crbox")};
    phCrDraw();requestAnimationFrame(function(){o.classList.add("open");});
  };
  src.onerror=function(){showToast("Photo illisible",true);};
  src.src=im.getAttribute("src");
}
function phCrDims(){var s=phCr.src,odd=phCr.rot%2;return [odd?s.naturalHeight:s.naturalWidth,odd?s.naturalWidth:s.naturalHeight];}
function phCrRender(cv,scale){   // la photo tournée de rot × 90°, dessinée à l'échelle donnée
  var s=phCr.src,d=phCrDims(),c=cv.getContext("2d");
  cv.width=Math.max(1,Math.round(d[0]*scale));cv.height=Math.max(1,Math.round(d[1]*scale));
  c.save();c.translate(cv.width/2,cv.height/2);c.rotate(phCr.rot*Math.PI/2);
  var w=s.naturalWidth*scale,h=s.naturalHeight*scale;c.drawImage(s,-w/2,-h/2,w,h);c.restore();
}
function phCrDraw(){
  var st=phCr.o.querySelector(".crstage"),d=phCrDims();
  var mw=st.clientWidth-32,mh=st.clientHeight-32,sc=Math.min(mw/d[0],mh/d[1],1);
  var dpr=window.devicePixelRatio||1;phCrRender(phCr.cv,sc*dpr);
  phCr.cv.style.width=Math.round(d[0]*sc)+"px";phCr.cv.style.height=Math.round(d[1]*sc)+"px";
  phCrBox();
}
function phCrBox(){var r=phCr.r,b=phCr.box.style;b.left=r.x*100+"%";b.top=r.y*100+"%";b.width=r.w*100+"%";b.height=r.h*100+"%";}
function phCropClose(){var o=$("ph-crop");phCr=null;if(o){o.classList.remove("open");setTimeout(function(){o.remove();},180);}}
function phCrOk(){
  var c=phCr,r=c.r,d=phCrDims();
  if(!c.rot&&r.x<0.005&&r.y<0.005&&r.w>0.99&&r.h>0.99){phCropClose();return;}
  var full=document.createElement("canvas");phCrRender(full,1);
  var out=document.createElement("canvas"),sx=Math.round(r.x*d[0]),sy=Math.round(r.y*d[1]);
  out.width=Math.max(1,Math.round(r.w*d[0]));out.height=Math.max(1,Math.round(r.h*d[1]));
  out.getContext("2d").drawImage(full,sx,sy,out.width,out.height,0,0,out.width,out.height);
  var im=c.im;phCropClose();
  out.toBlob(function(bl){
    if(!bl){showToast("Recadrage impossible",true);return;}
    // nouvelle photo (envoyée comme les autres) ; l'ancienne part au prochain ménage
    var id=newId();
    phPut(id,{blob:bl,type:"image/jpeg",name:"photo.jpg"}).then(function(){
      var q=phQ();q.push(id);phQset(q);
      im.setAttribute("data-p",id);im.removeAttribute("src");
      var b=$("ne-body");if(b){phHydrate(b);rteSave(b);}
      phViewClose();phFlush();
    }).catch(function(e){logErr("photos recadrage",e&&(e.name+" "+e.message)||e);showToast("Recadrage impossible",true);});
  },"image/jpeg",0.9);
}
document.addEventListener("click",function(ev){
  var a=ev.target.closest&&ev.target.closest("#ph-crop [data-cr]");if(!a||!phCr)return;
  var k=a.dataset.cr;
  if(k==="cancel")phCropClose();
  else if(k==="ok")phCrOk();
  else if(k==="rot"){var r=phCr.r;phCr.rot=(phCr.rot+1)%4;phCr.r={x:1-r.y-r.h,y:r.x,w:r.h,h:r.w};phCrDraw();}
});
// cadre : on le déplace en touchant l'intérieur, on le redimensionne par ses coins
var phCrG=null;
document.addEventListener("pointerdown",function(ev){
  if(!phCr||!ev.target.closest||!ev.target.closest("#cr-box"))return;
  ev.preventDefault();
  var rc=phCr.cv.getBoundingClientRect();
  phCrG={h:ev.target.dataset.h||"",x:ev.clientX,y:ev.clientY,r:Object.assign({},phCr.r),W:rc.width,H:rc.height,id:ev.pointerId};
  try{ev.target.setPointerCapture(ev.pointerId);}catch(e){}
});
document.addEventListener("pointermove",function(ev){
  if(!phCrG||!phCr||ev.pointerId!==phCrG.id)return;
  var g=phCrG,dx=(ev.clientX-g.x)/g.W,dy=(ev.clientY-g.y)/g.H,r=Object.assign({},g.r),m=0.1;
  if(!g.h){r.x=Math.max(0,Math.min(1-r.w,r.x+dx));r.y=Math.max(0,Math.min(1-r.h,r.y+dy));}
  else{
    if(/w/.test(g.h)){var x=Math.max(0,Math.min(r.x+r.w-m,r.x+dx));r.w+=r.x-x;r.x=x;}
    if(/e/.test(g.h))r.w=Math.max(m,Math.min(1-r.x,r.w+dx));
    if(/n/.test(g.h)){var y=Math.max(0,Math.min(r.y+r.h-m,r.y+dy));r.h+=r.y-y;r.y=y;}
    if(/s/.test(g.h))r.h=Math.max(m,Math.min(1-r.y,r.h+dy));
  }
  phCr.r=r;phCrBox();
});
document.addEventListener("pointerup",function(){phCrG=null;});
document.addEventListener("pointercancel",function(){phCrG=null;});
window.addEventListener("resize",function(){if(phCr)phCrDraw();});

/* ---------- déplacer une photo : appui long, puis glisser ---------- */
var phMv=null,phMvEnd=0;
function phMvLines(body){   // lignes de la note ; un texte posé hors bloc devient sa propre ligne
  var run=null;
  Array.prototype.slice.call(body.childNodes).forEach(function(n){
    if(n.nodeType===1&&rteBlock(n)){run=null;return;}
    if(!run){if(n.nodeType===3&&!n.data.trim())return;run=document.createElement("div");body.insertBefore(run,n);}
    run.appendChild(n);
  });
  return Array.prototype.filter.call(body.children,function(e){return rteBlock(e);});
}
function phMvStart(){
  var m=phMv,b=$("ne-body");if(!m||!b)return;
  m.on=true;m.lines=phMvLines(b);
  if(navigator.vibrate)try{navigator.vibrate(8);}catch(e){}
  var r=m.im.getBoundingClientRect(),g=m.im.cloneNode(false);g.removeAttribute("data-p");g.className="phghost";g.id="ph-ghost";
  var gw=Math.min(r.width,180);g.style.width=gw+"px";m.gw=gw;m.gh=gw*(r.height/(r.width||1));
  document.body.appendChild(g);m.g=g;
  var ind=document.createElement("div");ind.id="ph-drop";ind.className="phdrop";document.body.appendChild(ind);m.ind=ind;
  m.im.classList.add("moving");document.body.classList.add("phmoving");
  phMvAt(m.x,m.y);
}
function phMvAt(x,y){
  var m=phMv,b=$("ne-body");if(!m||!m.on||!b)return;
  m.g.style.transform="translate("+Math.round(x-m.gw/2)+"px,"+Math.round(y-m.gh/2)+"px)";
  var lines=Array.prototype.filter.call(b.children,function(e){return rteBlock(e);}),tgt=null,yy;
  for(var i=0;i<lines.length;i++){var rc=lines[i].getBoundingClientRect();if(y<rc.top+rc.height/2){tgt=lines[i];yy=rc.top;break;}}
  if(!tgt){var last=lines[lines.length-1];yy=last?last.getBoundingClientRect().bottom:b.getBoundingClientRect().top;}
  m.tgt=tgt;var br=b.getBoundingClientRect();
  m.ind.style.transform="translate("+Math.round(br.left)+"px,"+Math.round(yy-1)+"px)";m.ind.style.width=Math.round(br.width)+"px";
  // près des bords : la page défile
  var sc=document.scrollingElement||document.documentElement;
  if(y<90)sc.scrollTop-=12;else if(y>innerHeight-90)sc.scrollTop+=12;
}
function phMvDrop(cancel){
  var m=phMv,b=$("ne-body");phMv=null;
  if(m.g)m.g.remove();if(m.ind)m.ind.remove();
  m.im.classList.remove("moving");document.body.classList.remove("phmoving");
  phMvEnd=Date.now();
  if(cancel||!b||!b.contains(m.im))return;
  var line=m.im.parentNode,ps=phPics(line),node;
  if(ps&&ps.length===1&&line.parentNode===b)node=line;
  else{node=document.createElement("div");node.appendChild(m.im);}
  if(m.tgt!==node&&!(m.tgt&&m.tgt===node.nextElementSibling))b.insertBefore(node,m.tgt&&m.tgt.parentNode===b?m.tgt:null);
  rteSave(b);
  try{node.scrollIntoView({block:"nearest",behavior:"smooth"});}catch(e){}
}
document.addEventListener("touchstart",function(ev){
  var im=ev.target.closest&&ev.target.closest("#ne-body img.nimg[src]");
  if(!im||ev.touches.length!==1){if(phMv&&!phMv.on){clearTimeout(phMv.t);phMv=null;}return;}
  var t=ev.touches[0];
  phMv={im:im,x:t.clientX,y:t.clientY,x0:t.clientX,y0:t.clientY,on:false,t:setTimeout(phMvStart,420)};
},{passive:true});
document.addEventListener("touchmove",function(ev){
  if(!phMv)return;var t=ev.touches[0];if(!t)return;
  if(!phMv.on){if(Math.hypot(t.clientX-phMv.x0,t.clientY-phMv.y0)>10){clearTimeout(phMv.t);phMv=null;}return;}
  ev.preventDefault();phMv.x=t.clientX;phMv.y=t.clientY;phMvAt(t.clientX,t.clientY);
},{passive:false});
function phMvStop(){if(!phMv)return;clearTimeout(phMv.t);if(phMv.on)phMvDrop();else phMv=null;}
document.addEventListener("touchend",phMvStop);
document.addEventListener("touchcancel",function(){if(phMv&&phMv.on)phMvDrop(true);else if(phMv){clearTimeout(phMv.t);phMv=null;}});
document.addEventListener("contextmenu",function(ev){if(ev.target.closest&&ev.target.closest("#ne-body img.nimg"))ev.preventDefault();});
