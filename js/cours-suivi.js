/* Closer · suivi de l'emploi du temps (6 déc. 2026, propositions 3, 5 et 6 de l'autocritique) :
   - cours modifiés, annulés ou ajoutés, repérés en comparant deux lectures du calendrier ;
   - fiche d'un cours (toucher un cours) : salle, horaires, changement, devoirs liés, « Ajouter un devoir pour ce cours » ;
   - rappel avant chaque cours (le réglage est rangé dans les préférences : prefs.coursRap, en minutes ;
     c'est la fonction closer-push qui envoie la notification, voir supabase/functions/closer-push). */
"use strict";
var CHG_DAYS=14;   // on ne signale que les changements des 14 prochains jours (au-delà, l'école publie souvent au fil de l'eau)
// clé d'un cours dans sa journée : jour, titre, et rang s'il y a plusieurs cours du même nom ce jour-là
function coursKeys(ev,from,to){
  var m={}, n={};
  ev.forEach(function(x){
    if(!x||x.d<from||x.d>to||typeof x.t!=="string")return;
    var b=x.d+"|"+x.t, k=b+"|"+(n[b]=(n[b]||0)+1);
    m[k]=x;
  });
  return m;
}
/* compare la lecture précédente (old : {ev, chg}) à la nouvelle (ev).
   Renvoie {all : changements à garder (clé -> {k, was, x, at}), fresh : ceux repérés à cette lecture} */
function coursDiff(old,ev){
  var t=today(), to=shift(t,CHG_DAYS), all={}, fresh=[];
  if(!old)return {all:all,fresh:fresh};
  // changements déjà connus : gardés tant que le jour n'est pas passé
  var prev=old.chg||{};
  Object.keys(prev).forEach(function(k){if(prev[k]&&prev[k].x&&prev[k].x.d>=t)all[k]=prev[k];});
  var O=coursKeys(old.ev||[],t,to), N=coursKeys(ev,t,to), daysO={}, now=Date.now();
  Object.keys(O).forEach(function(k){daysO[O[k].d]=1;});
  Object.keys(N).forEach(function(k){
    var x=N[k], o=O[k];
    if(o){
      if((o.s||"")!==(x.s||"")||(o.e||"")!==(x.e||"")||(o.l||"")!==(x.l||"")||!!o.a!==!!x.a){
        var w=all[k]&&all[k].was||{s:o.s||"",e:o.e||"",l:o.l||""};
        // revenu à l'horaire d'origine : plus rien à signaler
        if(w.s===(x.s||"")&&w.e===(x.e||"")&&w.l===(x.l||""))delete all[k];
        else{all[k]={k:"mod",was:w,x:x,at:now};fresh.push(all[k]);}
      }else if(all[k]&&all[k].k==="del")delete all[k];
      else if(all[k])all[k].x=x;
    }else if(daysO[x.d]){all[k]={k:"new",x:x,at:now};fresh.push(all[k]);}   // un jour qui avait déjà des cours
  });
  Object.keys(O).forEach(function(k){
    if(!N[k]&&!(all[k]&&all[k].k==="del")){all[k]={k:"del",was:{s:O[k].s||"",e:O[k].e||"",l:O[k].l||""},x:O[k],at:now};fresh.push(all[k]);}
    else if(!N[k]&&all[k]&&all[k].k==="new")delete all[k];
  });
  Object.keys(all).forEach(function(k){if(all[k].k==="del"&&N[k])delete all[k];});
  return {all:all,fresh:fresh};
}
// les cours d'un jour, avec leurs changements : modifiés et ajoutés marqués, annulés gardés (barrés)
function coursDay(day){
  var l=coursFor(day);if(!coursUrl())return [];
  var chg=coursCache().chg||{}, n={};
  var out=l.map(function(x){
    var b=x.d+"|"+x.t, k=b+"|"+(n[b]=(n[b]||0)+1), c=chg[k];
    return c&&c.k!=="del"?Object.assign({},x,{k:c.k,was:c.was}):x;
  });
  Object.keys(chg).forEach(function(k){var c=chg[k];if(c&&c.k==="del"&&c.x&&c.x.d===day)out.push(Object.assign({},c.x,{k:"del",was:c.was}));});
  return out.sort(function(a,b){return (a.a?0:1)-(b.a?0:1)||(a.s||"").localeCompare(b.s||"");});
}
function chgTxt(c){
  var x=c.x, j=x.d===today()?"aujourd'hui":fmt(x.d,{weekday:"short",day:"numeric"});
  if(c.k==="del")return x.t+" ("+j+") annulé";
  if(c.k==="new")return x.t+" ("+j+", "+(x.s||"journée")+") ajouté";
  var w=c.was||{}, p=[];
  if((w.s||"")!==(x.s||""))p.push((x.s||"?")+" au lieu de "+(w.s||"?"));
  if((w.l||"")!==(x.l||""))p.push(x.l?"en "+x.l:"sans salle");
  if(!p.length&&(w.e||"")!==(x.e||""))p.push("fin à "+(x.e||"?"));
  return x.t+" ("+j+") : "+p.join(", ");
}
function coursChgToast(fresh){
  var l=fresh.slice().sort(function(a,b){return a.x.d.localeCompare(b.x.d);});
  showToast(l.length>1?"Emploi du temps : "+l.length+" changements. "+chgTxt(l[0])+"…":"Emploi du temps : "+chgTxt(l[0])+".",true);
}
// devoirs pas encore faits à rendre ce jour-là pour cette matière
function coursHw(x,day){
  if(x.k==="del")return 0;
  var t=String(x.t||"").toLowerCase();
  return byKind("task").filter(function(r){return r.d.cat==="Devoir"&&!r.d.done&&r.d.due===day&&String(r.d.subject||"").toLowerCase()===t;}).length;
}
// prochain cours du même nom après ce jour (pour proposer la date de rendu d'un devoir)
function coursNext(x,day){
  var c=coursCache(), n=null;
  c.ev.forEach(function(y){if(y&&y.t===x.t&&y.d>day&&(!n||y.d<n.d))n=y;});
  return n;
}

/* ---------- fiche d'un cours ---------- */
function coursInfo(day,i,from){
  var x=coursDay(day)[i];if(!x)return;
  openSheet({mode:"edit",kind:"coursinfo",draft:{day:day,i:i,x:x}},from);
}
function coursInfoHTML(){
  var x=sheet.draft.x, day=sheet.draft.day, nx=coursNext(x,day);
  var h='<div class="sh-head"><button type="button" class="btn ghost small" data-act="close-sheet">Fermer</button><h2 id="sh-h">Cours</h2><span class="u-sp78"></span></div>'+
    '<div class="cinfo"><b>'+esc(x.t)+'</b><span>'+esc(cap(fmt(day,{weekday:"long",day:"numeric",month:"long"})))+(x.a?" · toute la journée":" · "+esc(x.s||"")+(x.e?" – "+esc(x.e):""))+'</span>'+
    (x.l?'<span>'+esc(x.l)+'</span>':"")+'</div>';
  if(x.k==="mod"||x.k==="del"){var w=x.was||{};h+='<div class="acbox" role="note"><b>'+(x.k==="del"?"Annulé":"Modifié")+'.</b> Avant : '+esc((w.s||"")+(w.e?" – "+w.e:"")+(w.l?" · "+w.l:""))+'</div>';}
  else if(x.k==="new")h+='<div class="acbox" role="note"><b>Nouveau.</b> Ce cours vient d\'apparaître dans ton emploi du temps.</div>';
  var t=String(x.t).toLowerCase(), hw=byKind("task").filter(function(r){return r.d.cat==="Devoir"&&!r.d.done&&String(r.d.subject||"").toLowerCase()===t;}).sort(sortTasks);
  if(hw.length)h+=block("Devoirs pour ce cours",hw.length,hw.map(function(r){return taskRow(r,false,null,true);}).join(""));
  h+='<div class="stack"><button type="button" class="btn" data-act="cours-hw">Ajouter un devoir pour ce cours</button></div>'+
    '<div class="hint u-mt0">'+(nx?"La date de rendu sera proposée au prochain cours : "+esc(fmt(nx.d,{weekday:"long",day:"numeric",month:"long"}))+".":"Tu pourras choisir la date de rendu.")+'</div>';
  return h;
}
// nouveau devoir : matière = nom du cours, à rendre au prochain cours de cette matière
function coursHwNew(){
  var x=sheet.draft.x, day=sheet.draft.day, nx=coursNext(x,day), dr=blankDraft();
  dr.subject=String(x.t).slice(0,40);dr.due=nx?nx.d:"";
  sheet={mode:"new",kind:"hw",draft:dr};renderSheet();$("sheet").scrollTop=0;
  var ti=$("sh-title");if(ti)ti.focus();
}

/* ---------- rappel avant les cours (Réglages › Emploi du temps) ---------- */
function coursRap(){var v=prefs().coursRap;return v===5||v===10||v===15||v===30?v:0;}
function coursRapSet(v){var p=prefs();if(v)p.coursRap=v;else delete p.coursRap;save("prefs",p);}
function coursRapHTML(){
  var v=coursRap(), ok=typeof pushOn==="function"&&typeof SU!=="undefined"&&SU&&pushOn();
  var h='<div class="csrap"><span class="sl">Rappel avant chaque cours</span><span class="segc" role="radiogroup" aria-label="Rappel avant chaque cours">'+
    [[0,"Non"],[5,"5 min"],[10,"10 min"],[15,"15 min"]].map(function(o){return '<button type="button" role="radio" aria-checked="'+(v===o[0])+'" data-act="cours-rap" data-v="'+o[0]+'">'+o[1]+'</button>';}).join("")+'</span></div>';
  h+='<div class="hint u-mt0">'+(ok?"Une notification avec la salle, avant chaque cours. Tu es aussi prévenu quand un cours change de salle, d'horaire ou est annulé.":
    "Pour recevoir ces rappels, connecte-toi et active « Rappels et récaps » dans les Réglages. Les cours modifiés sont de toute façon signalés ici.")+'</div>';
  return h;
}
