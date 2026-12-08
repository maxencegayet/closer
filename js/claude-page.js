/* Closer · page du connecteur Claude (claude.html) : bouton « Copier » de l'adresse du serveur */
"use strict";
(function(){
  var b=document.getElementById("copier"), u=document.getElementById("url");
  if(!b||!u)return;
  function fait(t){b.textContent=t;setTimeout(function(){b.textContent="Copier";},1800);}
  b.addEventListener("click",function(){
    var txt=u.textContent.trim();
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).then(function(){fait("Copiée");},function(){choisir();});
    else choisir();
    function choisir(){var r=document.createRange();r.selectNodeContents(u);var s=getSelection();s.removeAllRanges();s.addRange(r);fait("Sélectionnée");}
  });
})();
