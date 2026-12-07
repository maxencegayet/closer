/* Closer · page d'autorisation du connecteur Claude (autoriser.html), 7 déc. 2026.
   Supabase Auth (serveur OAuth 2.1) envoie ici l'utilisateur avec ?authorization_id=… quand il ajoute Closer
   comme connecteur dans Claude. On vérifie qu'il est connecté (même session que l'appli : clé « closer-auth »),
   que la demande vient bien de Claude (adresse de retour sur claude.ai ou claude.com), puis il autorise ou refuse.
   Fichier chargé seul (pas avec les autres js/) : tout reste dans cette fonction. */
(function(){
  "use strict";
  var SB_URL="https://jnhykrfvoqyjbajmcwny.supabase.co", SB_KEY="sb_publishable_pjIB1C6Uwowi8a7e94FXTA_YO85NySe";
  // retours acceptés : seulement Claude (une appli inconnue inscrite sur le serveur OAuth est refusée d'office)
  var HOTES=["claude.ai","claude.com"];
  var corps=document.getElementById("corps"), titre=document.getElementById("titre");
  var q=new URLSearchParams(location.search), AID=q.get("authorization_id")||"";
  var SB=null;

  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function show(html){corps.innerHTML=html;}
  function oops(msg){titre.textContent="Impossible de relier Closer";show('<p class="erreur">'+esc(msg)+'</p><p class="doux">Recommence depuis Claude : Réglages, Connecteurs, Closer, Connecter.</p>');}
  function fromClaude(u){
    try{var x=new URL(u);return x.protocol==="https:"&&!x.username&&!x.password&&HOTES.indexOf(x.hostname)>=0;}catch(e){return false;}
  }
  function go(u){if(fromClaude(u))location.replace(u);else oops("Adresse de retour inattendue : la demande a été bloquée.");}

  async function start(){
    if(!/^[A-Za-z0-9_-]{8,128}$/.test(AID)){oops("Lien d'autorisation incomplet.");return;}
    var m=await import(new URL("vendor/supabase-js-2.119.2.js",document.baseURI).href);
    SB=m.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:"closer-auth"}});
    var s=await SB.auth.getSession();
    if(!s||!s.data||!s.data.session){login("");return;}
    details(s.data.session.user);
  }

  /* pas encore connecté sur ce navigateur : e-mail et mot de passe, ou Google */
  function login(msg){
    titre.textContent="Connecte-toi à Closer";
    show('<p>Pour relier Closer à Claude, connecte-toi avec le compte que tu utilises dans l\'appli.</p>'+
      (msg?'<p class="erreur">'+esc(msg)+'</p>':'')+
      '<form id="f" novalidate><label for="em">E-mail</label><input id="em" type="email" autocomplete="email" required>'+
      '<label for="pw">Mot de passe</label><input id="pw" type="password" autocomplete="current-password" required>'+
      '<div class="btns"><button class="plein" type="submit">Se connecter</button>'+
      '<button class="vide" type="button" id="g">Continuer avec Google</button></div></form>'+
      '<p class="doux">Pas de compte ? Le connecteur marche avec un compte Closer synchronisé : crée-le dans l\'appli (Réglages, Compte).</p>');
    document.getElementById("f").addEventListener("submit",async function(e){
      e.preventDefault();
      var em=document.getElementById("em").value.trim(), pw=document.getElementById("pw").value;
      if(!em||!pw){login("E-mail et mot de passe requis.");return;}
      var r=await SB.auth.signInWithPassword({email:em,password:pw});
      if(r.error||!r.data.session){login("E-mail ou mot de passe incorrect.");return;}
      details(r.data.session.user);
    });
    document.getElementById("g").addEventListener("click",async function(){
      var r=await SB.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.href}});
      if(r.error)login("Connexion Google impossible pour le moment.");
    });
  }

  async function details(user){
    show('<p class="doux">Vérification de la demande…</p>');
    var r=await SB.auth.oauth.getAuthorizationDetails(AID);
    if(r.error||!r.data){oops(r.error&&/expired|not.found|invalid/i.test(r.error.message||"")?"Cette demande a expiré.":"Cette demande n'est plus valable.");return;}
    var d=r.data;
    if(!("authorization_id" in d)&&d.redirect_url){go(d.redirect_url);return;}   // déjà autorisé
    if(!fromClaude(d.redirect_uri)){
      try{await SB.auth.oauth.denyAuthorization(AID);}catch(e){}
      oops("Cette demande ne vient pas de Claude : l'accès a été refusé.");return;
    }
    var nom=(d.client&&(d.client.name||d.client.client_name))||"Claude";
    titre.textContent=nom+" veut accéder à ton Closer";
    show('<div class="compte">Compte : <strong>'+esc(user&&user.email||"")+'</strong></div>'+
      '<h2>Claude pourra</h2><ul>'+
      '<li>voir tes tâches, devoirs, habitudes, objectifs, notes du Brouillon et ton emploi du temps ;</li>'+
      '<li>en ajouter, les modifier, les cocher ;</li>'+
      '<li>en supprimer (ils vont dans la corbeille de Closer, tu peux les récupérer).</li></ul>'+
      '<h2>Claude ne pourra pas</h2><ul>'+
      '<li>changer tes réglages, tes notifications, tes photos et fichiers ;</li>'+
      '<li>supprimer ton compte, ni voir ton mot de passe.</li></ul>'+
      '<p class="doux">Ce que Claude lit est envoyé à Anthropic pour répondre à tes demandes. Tu peux retirer l\'accès à tout moment dans Closer (Réglages, Claude) ou dans Claude.</p>'+
      '<div class="btns"><button class="plein" id="oui">Autoriser</button><button class="vide" id="non">Refuser</button></div>');
    function lock(){document.getElementById("oui").disabled=true;document.getElementById("non").disabled=true;}
    document.getElementById("oui").addEventListener("click",async function(){
      lock();var a=await SB.auth.oauth.approveAuthorization(AID);
      if(a.error||!a.data){oops("L'autorisation n'a pas abouti.");return;}
      titre.textContent="C'est relié";show('<p class="ok">Retour à Claude…</p>');go(a.data.redirect_url);
    });
    document.getElementById("non").addEventListener("click",async function(){
      lock();var a=await SB.auth.oauth.denyAuthorization(AID);
      titre.textContent="Accès refusé";show('<p>Claude n\'a pas accès à ton Closer.</p>');
      if(a&&a.data&&a.data.redirect_url&&fromClaude(a.data.redirect_url))setTimeout(function(){location.replace(a.data.redirect_url);},800);
    });
  }

  start().catch(function(){oops("Closer n'a pas pu joindre le serveur. Vérifie ta connexion et réessaie.");});
})();
