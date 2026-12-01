/* Closer · photo en plein écran : zoom avec deux doigts, déplacement avec un doigt, double toucher (1er déc.).
   Avant, le pincement zoomait toute la page sur iPhone (écran qui « bugge », reste agrandi ou blanc) :
   le plein écran garde maintenant le geste pour lui (touch-action: none) et seule la photo s'agrandit. */
function pzInit(v){
  var box=v.querySelector(".pvimg"),img=box&&box.querySelector("img");if(!img)return;
  var sc=1,tx=0,ty=0,pts={},start=null,lastTap=0,multi=false;
  function apply(){img.style.transform=sc>1.01?"translate("+tx+"px,"+ty+"px) scale("+sc+")":"";v.classList.toggle("zoomed",sc>1.01);}
  function clamp(){
    if(sc<=1.01){sc=1;tx=0;ty=0;return;}
    var w=img.offsetWidth,h=img.offsetHeight,mx=w*(sc-1)/2,my=h*(sc-1)/2;
    tx=Math.max(-mx,Math.min(mx,tx));ty=Math.max(-my,Math.min(my,ty));
  }
  function list(){return Object.keys(pts).map(function(k){return pts[k];});}
  function mid(a,b){return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)||1};}
  function begin(){var l=list(),r=img.getBoundingClientRect();start={sc:sc,tx:tx,ty:ty,cx:r.left+r.width/2-tx,cy:r.top+r.height/2-ty,p:l.length>1?mid(l[0],l[1]):{x:l[0].x,y:l[0].y,d:1},n:l.length};}
  box.addEventListener("pointerdown",function(ev){
    if(!list().length)multi=false;
    pts[ev.pointerId]={x:ev.clientX,y:ev.clientY};try{box.setPointerCapture(ev.pointerId);}catch(e){}
    begin();if(start.n>1)multi=true;img.classList.remove("pzanim");
  });
  box.addEventListener("pointermove",function(ev){
    if(!pts[ev.pointerId]||!start)return;
    pts[ev.pointerId]={x:ev.clientX,y:ev.clientY};
    var l=list();
    if(l.length>1&&start.n>1){
      // le point de la photo entre les deux doigts reste sous les doigts
      var m=mid(l[0],l[1]),ns=Math.max(1,Math.min(5,start.sc*m.d/start.p.d));
      var qx=(start.p.x-start.cx-start.tx)/start.sc,qy=(start.p.y-start.cy-start.ty)/start.sc;
      sc=ns;tx=m.x-start.cx-ns*qx;ty=m.y-start.cy-ns*qy;
    }else if(l.length===1&&sc>1){tx=start.tx+(l[0].x-start.p.x);ty=start.ty+(l[0].y-start.p.y);}
    clamp();apply();
  });
  function end(ev){
    if(!pts[ev.pointerId])return;
    var p=pts[ev.pointerId];delete pts[ev.pointerId];
    if(!list().length){
      img.classList.add("pzanim");clamp();apply();
      var now=Date.now(),moved=start&&Math.hypot(p.x-start.p.x,p.y-start.p.y)>10;
      if(!moved&&!multi&&start&&now-lastTap<300){   // double toucher : 2,5× là où l'on touche, ou retour
        if(sc>1){sc=1;tx=0;ty=0;}else{var r=img.getBoundingClientRect();sc=2.5;tx=(r.left+r.width/2-p.x)*1.5;ty=(r.top+r.height/2-p.y)*1.5;clamp();}
        apply();lastTap=0;
      }else if(!moved&&!multi)lastTap=now;
      start=null;
    }else begin();
  }
  box.addEventListener("pointerup",end);box.addEventListener("pointercancel",end);
  // Safari : gestes de zoom de la page bloqués tant que la photo est en plein écran
  ["gesturestart","gesturechange","gestureend"].forEach(function(t){v.addEventListener(t,function(e){e.preventDefault();});});
  v.addEventListener("touchmove",function(e){e.preventDefault();},{passive:false});
}

/* taille d'une photo à la souris (déplacé de brouillon.js) */
// poignée de redimensionnement (souris) : au bord droit de la photo survolée
var phGrip=null,phGripIm=null,phDrag=null;
function phGripHide(){if(phGrip&&!phDrag){phGrip.hidden=true;phGripIm=null;}}
function phGripAt(im){
  if(!phGrip){
    phGrip=document.createElement("div");phGrip.id="ph-grip";phGrip.className="phgrip";phGrip.hidden=true;
    phGrip.setAttribute("role","slider");phGrip.setAttribute("aria-label","Taille de la photo");phGrip.title="Glisser pour changer la taille";
    document.body.appendChild(phGrip);
  }
  var r=im.getBoundingClientRect();if(!r.width){phGripHide();return;}
  phGripIm=im;phGrip.hidden=false;
  phGrip.style.setProperty("--gx",Math.round(r.right-14)+"px");phGrip.style.setProperty("--gy",Math.round(r.top+r.height/2-24)+"px");
}
if(window.matchMedia&&matchMedia("(hover:hover) and (pointer:fine)").matches){
  document.addEventListener("mousemove",function(ev){
    if(phDrag)return;
    var im=ev.target.closest&&ev.target.closest("#ne-body img.nimg[src]");
    if(im){phGripAt(im);return;}
    if(ev.target!==phGrip)phGripHide();
  },{passive:true});
  window.addEventListener("scroll",phGripHide,true);
  document.addEventListener("pointerdown",function(ev){
    if(ev.target!==phGrip||!phGripIm)return;
    ev.preventDefault();ev.stopPropagation();
    var b=$("ne-body");if(!b)return;
    phDrag={im:phGripIm,left:phGripIm.getBoundingClientRect().left,full:b.clientWidth,id:ev.pointerId};
    try{phGrip.setPointerCapture(ev.pointerId);}catch(e){}
    document.body.classList.add("phresizing");
  });
  document.addEventListener("pointermove",function(ev){
    if(!phDrag)return;
    var pc=(ev.clientX-phDrag.left)/phDrag.full*100;
    phSetW(phDrag.im,pc>=97?0:Math.max(15,pc));
    phGripAt(phDrag.im);
  });
  var phDragEnd=function(){
    if(!phDrag)return;
    var b=$("ne-body");phDrag=null;document.body.classList.remove("phresizing");
    if(b)rteSave(b);
  };
  document.addEventListener("pointerup",phDragEnd);document.addEventListener("pointercancel",phDragEnd);
}
