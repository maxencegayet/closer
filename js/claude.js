/* ---------- Réglages › Claude : utiliser Closer depuis Claude (connecteur MCP, 7 déc. 2026) ----------
   La fonction Supabase « closer-mcp » est un connecteur que l'utilisateur ajoute dans Claude
   (Personnaliser › Connecteurs › Ajouter un connecteur personnalisé ; page publique : claude.html). Il se connecte avec son compte Closer
   sur autoriser.html, puis peut demander à Claude d'ajouter, cocher ou lister ses éléments.
   Ici : les étapes, l'adresse à copier, et les accès donnés (avec « Retirer l'accès »). */
IC.claude='<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>';
var CLAUDE_URL=SB_URL+"/functions/v1/closer-mcp", clGrants=null, clBusy=false;
function claudeGrants(){
  if(clBusy||!SB||!SU||!SB.auth.oauth)return;
  clBusy=true;
  SB.auth.oauth.listGrants().then(function(r){
    var l=r&&!r.error&&r.data?(Array.isArray(r.data)?r.data:r.data.grants||[]):[];
    clGrants=l.map(function(g){var c=g.client||{};return {id:c.client_id||c.id||g.client_id||"",name:c.client_name||c.name||"Application"};}).filter(function(g){return g.id;});
  }).catch(function(){clGrants=[];}).then(function(){clBusy=false;if(sheet&&sheet.kind==="account"&&setOpen.claude)renderSheetSoon();});
}
function claudeGroup(){
  if(!acOn())return "";
  var rows=sRow("cl-open","claude","Utiliser Closer dans Claude",{exp:!!setOpen.claude,sub:"Demande à Claude d'ajouter un devoir ou de te dire ta journée"});
  if(setOpen.claude){
    if(!SU)rows+='<div class="sdetail">Le connecteur utilise ton compte Closer : connecte-toi d\'abord (en haut des Réglages).</div>';
    else{
      if(clGrants===null)claudeGrants();
      rows+='<div class="sdetail"><ol>'+
        '<li>Dans Claude (claude.ai ou l\'appli), ouvre <b>Personnaliser › Connecteurs</b>, puis <b>Ajouter › Ajouter un connecteur personnalisé</b>.</li>'+
        '<li>Nom : <b>Closer</b>. Adresse : celle ci-dessous.</li>'+
        '<li>Touche <b>Connecter</b>, connecte-toi avec ton compte Closer et touche <b>Autoriser</b>.</li>'+
        '<li>Écris par exemple : « ajoute un devoir de maths pour jeudi » ou « qu\'est-ce que j\'ai demain ? ».</li></ol>'+
        '<p class="u-m0b4"><code>'+esc(CLAUDE_URL)+'</code></p>'+
        '<button type="button" class="btn ghost small" data-act="cl-copy">Copier l\'adresse</button>'+
        '<p><a class="cl-page" href="claude.html" target="_blank" rel="noopener">Des exemples de demandes, et la page à partager</a></p>'+
        '<p>Claude peut voir et modifier tes tâches, devoirs, habitudes, objectifs et notes, et lire ton emploi du temps. Il ne touche ni à tes réglages, ni à tes photos, ni à ton compte. Ce qu\'il supprime va dans « Récemment supprimés ». Ce que Claude lit est envoyé à Anthropic pour te répondre. Ça marche avec tous les abonnements Claude, Free compris (un seul connecteur personnalisé en Free).</p>';
      if(clGrants&&clGrants.length)rows+='<p><b>Accès donnés</b></p>'+clGrants.map(function(g){return '<button type="button" class="btn ghost small" data-act="cl-revoke" data-id="'+esc(g.id)+'">Retirer l\'accès de '+esc(g.name)+'</button>';}).join("");
      rows+='</div>';
    }
  }
  return sGroup("Claude",rows);
}
function claudeAct(act,b){
  if(act==="cl-open"){setOpen.claude=!setOpen.claude;if(setOpen.claude)clGrants=null;renderSheet();return;}
  if(act==="cl-copy"){
    var ok=function(){showToast("Adresse copiée",true);};
    try{navigator.clipboard.writeText(CLAUDE_URL).then(ok,function(){showToast(CLAUDE_URL,true);});}catch(e){showToast(CLAUDE_URL,true);}
    return;
  }
  if(act==="cl-revoke"&&SB&&SU){
    var id=b.dataset.id;
    SB.auth.oauth.revokeGrant({clientId:id}).then(function(r){
      if(r&&r.error){showToast("Impossible de retirer l'accès pour le moment",true);return;}
      clGrants=(clGrants||[]).filter(function(g){return g.id!==id;});renderSheet();showToast("Accès retiré",true);
    });
  }
}
