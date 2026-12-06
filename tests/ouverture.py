"""Closer · vitesse et netteté de l'ouverture (Chromium ou WebKit, celui de Safari).
Sert l'appli avec 100 ms de délai par fichier (comme un vrai réseau), l'ouvre une fois pour installer la copie locale
(service worker), puis la rouvre plusieurs fois comme un lancement depuis le Dock ou l'écran d'accueil, et vérifie :
- le contenu est là dès le premier affichage (pas d'écran à moitié rempli puis complété) ;
- il s'affiche vite (moins de 600 ms) ;
- rien ne bouge après coup (décalage de mise en page nul).
Lancer depuis la racine du dépôt :  ENGINE=webkit python3 tests/ouverture.py   (chromium par défaut ; CHROME=chemin possible)"""
import functools, http.server, json, os, socketserver, statistics, sys, threading, time
from playwright.sync_api import sync_playwright

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENGINE = os.environ.get('ENGINE', 'chromium'); DELAI = 0.1; PORT = 8791

class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self): self.send_header('Cache-Control', 'max-age=600'); super().end_headers()   # comme GitHub Pages
    def do_GET(self): time.sleep(DELAI); super().do_GET()
    def log_message(self, *a): pass
class S(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True; allow_reuse_address = True
    def handle_error(self, *a): pass   # onglet fermé pendant un envoi : sans importance
srv = S(('127.0.0.1', PORT), functools.partial(H, directory=RACINE)); threading.Thread(target=srv.serve_forever, daemon=True).start()

INIT = """window.__CLOSER_TEST=1;window.__CLOSER_SW=1;window.__CLOSER_CFG={url:'',key:''};window.__M={cls:0};
try{new PerformanceObserver(function(l){l.getEntries().forEach(function(e){if(e.name==='first-contentful-paint')__M.fcp=e.startTime;});}).observe({type:'paint',buffered:true});}catch(e){}
try{new PerformanceObserver(function(l){l.getEntries().forEach(function(e){__M.cls+=e.value;});}).observe({type:'layout-shift',buffered:true});}catch(e){}
new MutationObserver(function(){var h=document.getElementById('hero');if(h&&h.children.length&&!__M.hero)__M.hero=performance.now();
  if(__M.hero&&!__M.vu&&!document.documentElement.classList.contains('boot'))__M.vu=performance.now();}).observe(document,{childList:true,subtree:true,attributes:true});"""

ok = True
def check(nom, cond, detail=''):
    global ok; ok &= bool(cond); print(('OK    ' if cond else 'ÉCHEC ') + nom, detail)

with sync_playwright() as p:
    opts = {'executable_path': os.environ['CHROME']} if ENGINE == 'chromium' and os.environ.get('CHROME') else {}
    b = getattr(p, ENGINE).launch(**opts)
    c = b.new_context(viewport={'width': 430, 'height': 900}, service_workers='allow'); c.add_init_script(INIT)
    url = f'http://localhost:{PORT}/'
    pg = c.new_page(); pg.goto(url)
    for _ in range(150):   # pas de wait_for_function : la politique de sécurité de la page interdit eval
        if pg.evaluate('!!(navigator.serviceWorker&&navigator.serviceWorker.controller)'): break
        pg.wait_for_timeout(100)
    pg.wait_for_timeout(1500); pg.close()
    res = []
    for i in range(5):
        pg = c.new_page(); pg.goto(url, wait_until='load'); pg.wait_for_timeout(800)
        res.append(pg.evaluate('__M')); pg.close()
    b.close()
srv.shutdown()

med = lambda k: (round(statistics.median([r[k] for r in res if r.get(k) is not None])) if any(r.get(k) is not None for r in res) else None)
fcp, hero, vu, cls = med('fcp'), med('hero'), med('vu'), max(r.get('cls', 0) for r in res)
print(json.dumps({'moteur': ENGINE, 'premier_affichage_ms': fcp, 'contenu_pret_ms': hero, 'page_montree_ms': vu, 'decalage': round(cls, 3)}))
check('rouvrir Closer : contenu complet dès le premier affichage', hero is not None and (fcp is None or fcp + 20 >= hero), f'(premier affichage {fcp} ms, contenu {hero} ms)')
check('rouvrir Closer : affiché en moins de 600 ms', vu is not None and vu < 600, f'({vu} ms)')
check('rouvrir Closer : rien ne bouge après l\'affichage', cls < 0.01, f'({cls:.3f})')
print('\nOUVERTURE OK' if ok else '\nOUVERTURE EN ÉCHEC'); sys.exit(0 if ok else 1)
