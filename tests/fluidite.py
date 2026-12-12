"""Closer · fluidité de l'ouverture des Réglages (Chromium ou WebKit, celui de Safari).
Compte connecté (faux Supabase), 180 éléments, et une synchronisation qui se termine pendant que la fiche glisse :
c'est le cas courant sur iPhone, quand on ouvre les Réglages juste après avoir lancé Closer. Vérifie :
- la fiche part tout de suite (le premier cran de l'animation arrive vite après le toucher) ;
- son contenu n'est pas redessiné pendant qu'elle glisse (sinon l'iPhone repeint toute la fiche en pleine animation) ;
- elle est à jour une fois arrivée (état de la synchro affiché).
Lancer depuis la racine du dépôt :  ENGINE=webkit python3 tests/fluidite.py   (chromium par défaut ; CHROME=chemin possible)"""
import functools, http.server, json, os, socketserver, statistics, sys, threading
from playwright.sync_api import sync_playwright

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENGINE = os.environ.get('ENGINE', 'chromium'); PORT = 8792; SB = 'https://test.supabase.co'
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class S(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True; allow_reuse_address = True
    def handle_error(self, *a): pass
srv = S(('127.0.0.1', PORT), functools.partial(H, directory=RACINE)); threading.Thread(target=srv.serve_forever, daemon=True).start()

MOCK = r"""export function createClient(){const s={user:{id:'u1',email:'max@exemple.fr'}};
 const later=v=>new Promise(r=>setTimeout(()=>r(v),window.__LAT||0));
 const auth={getSession:async()=>({data:{session:s}}),onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}};},refreshSession:async()=>({data:{session:s}}),getUser:async()=>({data:{user:s.user}})};
 function from(){const b={select(){return b;},gt(){return b;},order(){return b;},eq(){return b;},range(){return later({data:[],error:null});},upsert(){return later({error:null});},update(){return {eq(){return later({error:null});}};}};return b;}
 return {auth,from,rpc:()=>later({data:[],error:null})};}"""
INIT = """window.__CLOSER_TEST=1;window.__CLOSER_CFG={url:'%s',key:'k',contact:'a@b.fr'};
if(!localStorage.getItem('cap-items-v1')){var t=new Date(),d=function(n){var x=new Date(t);x.setDate(x.getDate()+n);return x.toISOString().slice(0,10);},it=[];
  for(var i=0;i<150;i++)it.push(['t'+i,{kind:i%%10?'task':'daily',title:'Tâche '+i,cat:i%%3?'Perso':'Devoir',due:d(i%%20-8),done:i%%4==0,doneOn:d(-(i%%7)),created:1,hist:[d(-1)]}]);
  for(var j=0;j<30;j++)it.push(['n'+j,{kind:'note',title:'',text:'Note '+j+' '+'texte '.repeat(60),created:1}]);
  localStorage.setItem('cap-items-v1',JSON.stringify(it));localStorage.setItem('closer-auth','{}');}""" % SB
# après le toucher : chaque image, et chaque remplacement du contenu de la fiche pendant qu'elle glisse ;
# une synchro est lancée au toucher (réponses en 50 ms) : elle se termine en pleine animation
SUIVI = """(function(){var sh=document.getElementById('sheet'),t0=performance.now(),last=t0;window.__F={t0:t0,img:[],rendus:0,dep:0,quand:[]};
  new MutationObserver(function(m){if(__F.arme&&performance.now()-t0<330&&m.some(function(x){return x.type==='childList'&&x.target===sh;})){__F.rendus++;__F.quand.push(Math.round(performance.now()-t0));}}).observe(sh,{childList:true});
  function f(t){__F.img.push(t-last);last=t;var y=new DOMMatrix(getComputedStyle(sh).transform).m42;if(!__F.dep&&__F.h&&y<__F.h-1)__F.dep=performance.now()-t0;if(t-t0<450)requestAnimationFrame(f);}
  __F.h=sh.offsetHeight;requestAnimationFrame(f);
  window.__LAT=50;document.addEventListener('click',function(){__F.t0=t0=performance.now();setTimeout(function(){__F.arme=1;syncNow();},0);},{capture:true,once:true});})()"""

ok = True
def check(nom, cond, detail=''):
    global ok; ok &= bool(cond); print(('OK    ' if cond else 'ÉCHEC ') + nom, detail)

res = []
with sync_playwright() as p:
    opts = {'executable_path': os.environ['CHROME']} if ENGINE == 'chromium' and os.environ.get('CHROME') else {}
    b = getattr(p, ENGINE).launch(**opts)
    c = b.new_context(viewport={'width': 390, 'height': 844})
    c.route('**/vendor/supabase-js-*.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=MOCK))
    c.route(SB + '/**', lambda r: r.fulfill(status=200, content_type='application/json', body='[]'))
    c.add_init_script(INIT)
    pg = c.new_page(); pg.goto(f'http://localhost:{PORT}/'); pg.wait_for_timeout(2500)
    for i in range(5):
        pg.evaluate(SUIVI); pg.click('#ac-btn'); pg.wait_for_timeout(900)
        f = pg.evaluate('__F'); f['statut'] = pg.evaluate("(document.querySelector('#sheet .ps')||{}).textContent||''")
        res.append(f); pg.click('#sheet [data-act="close-sheet"]'); pg.wait_for_timeout(700)
    b.close()
srv.shutdown()

dep = round(statistics.median([r['dep'] for r in res if r['dep']])) if any(r['dep'] for r in res) else None
rendus = max(r['rendus'] for r in res)   # le premier dessin, au toucher, n'est pas compté
pire = round(max(max(r['img'][1:]) for r in res))
print(json.dumps({'moteur': ENGINE, 'depart_ms': dep, 'rendus_pendant_animation': [r['rendus'] for r in res], 'pire_image_ms': pire, 'statut': res[-1]['statut'], 'quand': [r['quand'] for r in res]}))
check('Réglages : la fiche part vite après le toucher', dep is not None and dep < 120, f'({dep} ms)')
check('Réglages : contenu pas redessiné pendant l\'animation', rendus == 0, f'({rendus} au pire)')
check('Réglages : à jour une fois ouverts', 'synchronisé' in res[-1]['statut'], f'({res[-1]["statut"]!r})')
print('\nFLUIDITÉ OK' if ok else '\nFLUIDITÉ EN ÉCHEC'); sys.exit(0 if ok else 1)
