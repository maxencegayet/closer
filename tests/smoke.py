"""Tests de fumée de Closer (navigateur réel, sans réseau : Supabase est simulé).
Lancer depuis la racine du dépôt :  python3 -m http.server 8766 &  puis  python3 tests/smoke.py
Nécessite : pip install playwright  (et un Chrome/Chromium)."""
import json, os, sys, itertools
from playwright.sync_api import sync_playwright

URL = os.environ.get('CLOSER_URL', 'http://localhost:8766/index.html')
# Moteur : chromium (par défaut) ou webkit, celui de Safari :  ENGINE=webkit python3 tests/smoke.py
ENGINE = os.environ.get('ENGINE', 'chromium')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
LAUNCH = {'args': ['--no-sandbox']} if ENGINE == 'chromium' else {}
if ENGINE == 'chromium' and CHROME and os.path.exists(CHROME):
    LAUNCH['executable_path'] = CHROME

# Gestes au doigt. Chromium : vrais événements tactiles (protocole du navigateur).
# WebKit n'a pas ce protocole : on envoie les mêmes touchstart / touchmove / touchend depuis la page,
# sur l'élément touché au départ, comme le fait Safari.
TOUCH_JS = r"""(a)=>{
  const ty={touchStart:'touchstart',touchMove:'touchmove',touchEnd:'touchend'}[a.type];
  const p=a.pts[0]||window.__tlast;
  if(ty==='touchstart')window.__tt=document.elementFromPoint(p.x,p.y);
  const tg=window.__tt||document.body;
  const mk=q=>({identifier:1,target:tg,clientX:q.x,clientY:q.y,pageX:q.x+scrollX,pageY:q.y+scrollY,screenX:q.x,screenY:q.y});
  const list=a.pts.map(mk), ch=[mk(p)];
  const ev=new Event(ty,{bubbles:true,cancelable:ty!=='touchend'});
  for(const [k,v] of [['touches',list],['targetTouches',list],['changedTouches',ch]])Object.defineProperty(ev,k,{value:v});
  tg.dispatchEvent(ev);window.__tlast=p;
}"""
class Touch:
    def __init__(self, c, pg):
        self.pg = pg
        self.cdp = c.new_cdp_session(pg) if ENGINE == 'chromium' and not os.environ.get('JS_TOUCH') else None
    def send(self, type_, pts):
        if self.cdp:
            self.cdp.send('Input.dispatchTouchEvent', {'type': type_, 'touchPoints': pts})
        else:
            self.pg.evaluate(TOUCH_JS, {'type': type_, 'pts': pts})
SB = 'https://test.supabase.co'
CFG = {'url': SB, 'key': 'sb_publishable_test', 'contact': 'test@exemple.fr'}

# --- faux Supabase, partagé par tous les « appareils » du test ---
MOCK_JS = r"""
export function createClient(){
  const cbs=[]; const call=(op,a)=>window.__srv(op,JSON.stringify(a)).then(r=>JSON.parse(r));
  const cur=()=>{const s=JSON.parse(localStorage.getItem('closer-auth')||'null');return s&&s.user.id;};
  const auth={
    getSession:async()=>({data:{session:JSON.parse(localStorage.getItem('closer-auth')||'null')}}),
    onAuthStateChange(f){cbs.push(f);return {data:{subscription:{unsubscribe(){}}}};},
    async signInWithPassword(a){const r=await call('login',a);if(r.error)return r;const s={user:r.user};localStorage.setItem('closer-auth',JSON.stringify(s));setTimeout(()=>cbs.forEach(f=>f('SIGNED_IN',s)));return {error:null};},
    async signUp(a){return call('signup',a);},
    async signOut(){localStorage.removeItem('closer-auth');cbs.forEach(f=>f('SIGNED_OUT',null));return {error:null};},
    async refreshSession(){window.__refreshed=(window.__refreshed||0)+1;return {data:{session:JSON.parse(localStorage.getItem('closer-auth')||'null')}};},
    async signInWithOtp(a){window.__otp=a;return call('otp',a);},
    async verifyOtp(a){const r=await call('verify',a);if(r.error)return r;const s={user:r.user};localStorage.setItem('closer-auth',JSON.stringify(s));setTimeout(()=>cbs.forEach(f=>f('SIGNED_IN',s)));return {data:{user:r.user,session:s},error:null};},
    async signInWithOAuth(a){window.__oauth=a;return {data:{},error:null};},
    async resetPasswordForEmail(){return {error:null};}, async resend(){return {error:null};}, async updateUser(){return {error:null};}
  };
  function from(){const q={};const b={select(){return b;},gt(c,v){q.gt=v;return b;},order(){return b;},
    range(a,z){q.range=[a,z];q.uid=cur();return call('select',q);},
    upsert(rows){return call('upsert',{rows,uid:cur()});},
    update(v){return {eq(){(window.__upd=window.__upd||[]).push(v);return Promise.resolve({error:null});}};}};return b;}
  return {auth,from,rpc:async(n,args)=>call('rpc',{n,args:args||{},uid:cur()})};
}
"""
USERS, ROWS, EVENTS, ICS = {}, {}, [], {}
PROVS = {'google': False, 'apple': False}   # fournisseurs activés dans le faux Supabase (/auth/v1/settings)
OTPS = {}
REMARKS, REM = [], [201]
ERRS = []   # erreurs remontées (table closer_errors)
FAIL = {'jwt': 0}
CLOCK = itertools.count(1_700_000_000_000, 1000)

def srv(op, raw):
    a = json.loads(raw)
    if op == 'signup':
        if a['email'] in USERS:
            return json.dumps({'data': {'user': {'identities': []}, 'session': None}, 'error': None})
        USERS[a['email']] = {'pw': a['password'], 'id': 'u-' + str(len(USERS) + 1), 'conf': True}
        OTPS[a['email']] = '123456'
        return json.dumps({'data': {'user': {'identities': [{}]}, 'session': None}, 'error': None})
    if op == 'otp':
        OTPS[a['email']] = '123456'
        return json.dumps({'data': {}, 'error': None})
    if op == 'verify':
        if OTPS.get(a['email']) != a['token']:
            return json.dumps({'error': {'message': 'Token has expired or is invalid'}})
        del OTPS[a['email']]
        if a['email'] not in USERS:
            USERS[a['email']] = {'pw': None, 'id': 'u-' + str(len(USERS) + 1), 'conf': True}
        return json.dumps({'user': {'id': USERS[a['email']]['id'], 'email': a['email']}})
    if op == 'login':
        u = USERS.get(a['email'])
        if not u or u['pw'] != a['password']:
            return json.dumps({'error': {'message': 'Invalid login credentials'}})
        return json.dumps({'user': {'id': u['id'], 'email': a['email']}})
    if op == 'select':
        rows = sorted((r for (uid, _), r in ROWS.items() if uid == a['uid'] and r['updated_at'] > a.get('gt', 0)), key=lambda r: r['updated_at'])
        z0, z1 = a['range']
        return json.dumps({'data': rows[z0:z1 + 1], 'error': None})
    if op == 'upsert':
        if FAIL['jwt'] > 0:
            FAIL['jwt'] -= 1
            return json.dumps({'error': {'code': 'PGRST301', 'message': 'JWT expired'}})
        for r in a['rows']:
            assert r['user_id'] == a['uid'], 'écriture pour un autre utilisateur'
            ROWS[(a['uid'], r['id'])] = {'id': r['id'], 'data': r['data'], 'deleted': r['deleted'], 'updated_at': next(CLOCK)}
        return json.dumps({'error': None})
    if op == 'rpc' and a['n'] == 'closer_ics_token':
        if not a['uid']:
            return json.dumps({'data': None, 'error': {'message': 'non connecté'}})
        if a['args'].get('renew') or a['uid'] not in ICS:
            ICS[a['uid']] = ('%064x' % (len(ICS) * 7919 + 1 + next(CLOCK)))[-64:]
        return json.dumps({'data': ICS[a['uid']], 'error': None})
    if op == 'rpc' and a['n'] != 'delete_my_account':
        return json.dumps({'data': None, 'error': None})
    if op == 'rpc':
        for k in [k for k in ROWS if k[0] == a['uid']]:
            del ROWS[k]
        for e, u in list(USERS.items()):
            if u['id'] == a['uid']:
                del USERS[e]
        return json.dumps({'error': None})
    return json.dumps({'error': {'message': 'op inconnue'}})

ok = True
def check(name, cond, detail=None):
    global ok
    print(('OK   ' if cond else 'ÉCHEC'), name, '' if cond or detail is None else '→ ' + str(detail)[:300])
    ok = ok and bool(cond)

with sync_playwright() as p:
    b = getattr(p, ENGINE).launch(**LAUNCH)
    print('Moteur :', ENGINE)

    def device(cfg=True, appv_online=None, desktop=False):
        if desktop:   # ordinateur : souris, pas d'écran tactile
            c = b.new_context(viewport={'width': 1280, 'height': 800}, locale='fr-FR', timezone_id='Europe/Paris', bypass_csp=True)
        else:
            c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='fr-FR', timezone_id='Europe/Paris', bypass_csp=True)
        c.route('https://fonts.googleapis.com/**', lambda r: r.abort())
        c.route('https://fonts.gstatic.com/**', lambda r: r.abort())
        # la vraie bibliothèque Supabase (vendor/) est remplacée par un faux client ; elle est essayée pour de vrai dans qualite.py
        c.route('**/vendor/supabase-js-*.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=MOCK_JS))
        c.route(SB + '/rest/v1/closer_events', lambda r: (EVENTS.extend(json.loads(r.request.post_data or '[]')), r.fulfill(status=201, body='')))
        c.route(SB + '/rest/v1/closer_remarks', lambda r: (REMARKS.extend(json.loads(r.request.post_data or '[]')), r.fulfill(status=REM[0], body='')))
        c.route(SB + '/auth/v1/settings', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'external': dict(PROVS, email=True)})))
        c.route(SB + '/rest/v1/closer_errors', lambda r: (ERRS.extend(json.loads(r.request.post_data or '[]')), r.fulfill(status=201, body='')))
        if appv_online:
            def page_route(r):
                if '?v=' in r.request.url:
                    resp = r.fetch()
                    body = resp.text().replace('name="closer-version" content="', 'name="closer-version" content="' + appv_online + '-', 1)
                    r.fulfill(status=200, content_type='text/html', body=body)
                else:
                    r.continue_()
            c.route('**/index.html*', page_route)
        c.expose_function('__srv', srv)
        c.add_init_script('window.__CLOSER_TEST=1;window.__CLOSER_CFG=' + json.dumps(CFG if cfg else {'url': '', 'key': ''}) + ';')
        pg = c.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL)
        pg.wait_for_timeout(700)
        return c, pg, errs

    def add_task(pg, title):
        pg.click('#fab')
        pg.wait_for_timeout(250)
        pg.fill('#sh-title', title)
        pg.press('#sh-title', 'Enter')
        pg.wait_for_timeout(250)

    def items(pg):
        return pg.evaluate("JSON.parse(localStorage.getItem('cap-items-v1')||'[]').filter(e=>e[1].kind!=='prefs').map(e=>e[1].title).sort()")

    def open_account(pg):
        pg.click('#ac-btn')
        pg.wait_for_timeout(450)   # ce qui arrive pendant que la fiche glisse s'affiche à son arrivée (360 ms)

    def login(pg, email, pw):
        open_account(pg)
        if pg.query_selector('#sheet [data-act="ac-form"]'): pg.click('#sheet [data-act="ac-form"]'); pg.wait_for_timeout(150)
        if pg.query_selector('#sheet [data-act="ac-topw"]'): pg.click('#sheet [data-act="ac-topw"]'); pg.wait_for_timeout(150)
        pg.fill('#ac-em', email)
        pg.fill('#ac-pw', pw)
        pg.press('#ac-pw', 'Enter')
        pg.wait_for_timeout(900)

    # 1. Sans réglage Supabase : l'app marche, sans bouton Compte
    c, pg, errs = device(cfg=False)
    check('premier lancement : la carte dit à quoi sert Closer', 'devoirs, tes tâches et tes habitudes' in pg.inner_text('#hero') and pg.query_selector('#l-jour .onb') is not None)
    add_task(pg, 'Tâche locale')
    pg.reload(); pg.wait_for_timeout(500)
    check('sans compte : la tâche reste après rechargement', items(pg) == ['Tâche locale'])
    pg.click('#ac-btn'); pg.wait_for_timeout(450)
    check('sans réglage : le rouage ouvre « Réglages » avec la sauvegarde', pg.is_visible('#sheet [data-act="backup"]') and 'Réglages' in pg.inner_text('#sh-h'))
    pg.click('#sheet [data-act="close-sheet"]'); pg.wait_for_timeout(450)
    check('sans réglage : aucune erreur', not errs)
    c.close()

    # 2. Appareil A : des tâches locales, création de compte, connexion -> envoi
    a, pa, ea = device()
    add_task(pa, 'Réviser la compta')
    add_task(pa, 'Appeler le banquier')
    check('bouton Compte visible', pa.is_visible('#ac-btn'))
    check('statistique « open » envoyée une fois', [e['ev'] for e in EVENTS].count('open') == 1)
    check('statistique « first_item » envoyée', 'first_item' in [e['ev'] for e in EVENTS])
    check('statistique « sheet_open » envoyée une fois (fiche d\'ajout ouverte)', [e['ev'] for e in EVENTS].count('sheet_open') == 1)
    check('sans session : bibliothèque Supabase pas chargée à l\'ouverture', pa.evaluate("SB===null&&!sbLoading"))
    open_account(pa)
    pa.wait_for_timeout(300)
    check('ouvrir les Réglages charge la bibliothèque Supabase', pa.evaluate("SB!==null"))
    check('Réglages sans compte : une ligne, pas de formulaire', pa.query_selector('#sheet [data-act="ac-form"]') and not pa.query_selector('#ac-em'))
    check('fournisseurs pas activés : ni Google ni Apple', 'Google' not in pa.inner_text('#sheet') and not pa.query_selector('[data-act="ac-oauth"]'))
    pa.click('[data-act="ac-form"]'); pa.wait_for_timeout(150)
    check('connexion : e-mail et « Recevoir un code » d\'abord, sans mot de passe', pa.query_selector('#ac-em') and not pa.query_selector('#ac-pw') and 'Recevoir un code' in pa.inner_text('#sheet'))
    pa.click('[data-act="ac-topw"]'); pa.wait_for_timeout(150)
    pa.click('[data-act="ac-tosignup"]')
    pa.fill('#ac-em', 'max@test.fr'); pa.fill('#ac-pw', 'faible')
    pa.press('#ac-pw', 'Enter'); pa.wait_for_timeout(200)
    check('mot de passe faible refusé', 'trop faible' in pa.inner_text('#sheet'))
    pa.fill('#ac-pw', 'Solide123'); pa.press('#ac-pw', 'Enter'); pa.wait_for_timeout(400)
    check('compte créé : le code reçu par e-mail est demandé', 'Compte créé' in pa.inner_text('#sheet') and pa.query_selector('#ac-code'))
    pa.fill('#ac-code', '123456'); pa.press('#ac-code', 'Enter'); pa.wait_for_timeout(1200)
    check('connecté', 'Connecté' in pa.inner_text('#sheet'))
    srv_titles = sorted(r['data']['title'] for (u, _), r in ROWS.items() if r['data'] and r['data'].get('kind') != 'prefs')
    check('les 2 tâches locales sont sur le compte', srv_titles == ['Appeler le banquier', 'Réviser la compta'])
    check('pastille verte sur Compte', 'ok' in pa.get_attribute('#ac-dot', 'class'))
    pa.click('#sheet [data-act="close-sheet"]')
    pa.reload(); pa.wait_for_timeout(900)
    check('session enregistrée : bibliothèque chargée dès l\'ouverture, toujours connecté', pa.evaluate("SB!==null&&!!SU"))
    lc, lp, le = device()
    lp.goto(URL + '#access_token=x&type=recovery'); lp.reload(); lp.wait_for_timeout(700)
    check('lien reçu par e-mail : bibliothèque chargée sans ouvrir les Réglages', lp.evaluate("SB!==null"))
    lc.close()

    # 2 bis. Connexion sans mot de passe : code par e-mail (nouveau compte et compte existant), Google, lien périmé
    oc, op_, oe = device()
    open_account(op_); op_.click('[data-act="ac-form"]'); op_.wait_for_timeout(150)
    op_.fill('#ac-em', 'lea@test.fr'); op_.press('#ac-em', 'Enter'); op_.wait_for_timeout(400)
    check('code : demandé avec création du compte si besoin', op_.evaluate("window.__otp&&window.__otp.email==='lea@test.fr'&&window.__otp.options.shouldCreateUser===true"))
    check('code : champ du code affiché, adresse rappelée', op_.query_selector('#ac-code') and 'lea@test.fr' in op_.inner_text('#sheet') and op_.get_attribute('#ac-code', 'autocomplete') == 'one-time-code')
    op_.fill('#ac-code', '000000'); op_.press('#ac-code', 'Enter'); op_.wait_for_timeout(400)
    check('code faux : message clair', 'Code incorrect ou expiré' in op_.inner_text('#sheet'))
    op_.fill('#ac-code', '123 456'); op_.press('#ac-code', 'Enter'); op_.wait_for_timeout(1200)
    check('bon code (espaces ignorés) : nouveau compte créé et connecté', 'Connecté' in op_.inner_text('#sheet') and 'lea@test.fr' in USERS)
    oc.close()
    oc, op_, oe = device()
    open_account(op_); op_.click('[data-act="ac-form"]'); op_.wait_for_timeout(150)
    op_.fill('#ac-em', 'max@test.fr'); op_.press('#ac-em', 'Enter'); op_.wait_for_timeout(400)
    op_.fill('#ac-code', '123456'); op_.press('#ac-code', 'Enter'); op_.wait_for_timeout(1500)
    check('code sur un compte existant (créé avec mot de passe) : ses tâches arrivent', 'Connecté' in op_.inner_text('#sheet') and items(op_) == ['Appeler le banquier', 'Réviser la compta'])
    check('connexion par code : aucune erreur', not oe)
    oc.close()
    PROVS['google'] = True
    oc, op_, oe = device()
    open_account(op_); op_.wait_for_timeout(300)
    check('Google activé dans Supabase : annoncé sur la ligne de connexion', 'Google' in op_.inner_text('#sheet'))
    op_.click('[data-act="ac-form"]'); op_.wait_for_timeout(150)
    check('bouton « Continuer avec Google », pas de bouton Apple', op_.query_selector('[data-act="ac-oauth"][data-v="google"]') and not op_.query_selector('[data-v="apple"]'))
    op_.click('[data-act="ac-oauth"][data-v="google"]'); op_.wait_for_timeout(200)
    check('Google : redirection demandée vers Closer', op_.evaluate("window.__oauth.provider==='google'&&window.__oauth.options.redirectTo===location.origin+location.pathname"))
    oc.close()
    PROVS['google'] = False
    oc, op_, oe = device()
    op_.goto(URL + '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'); op_.reload(); op_.wait_for_timeout(900)
    check('lien d\'e-mail périmé : Réglages ouverts avec un message clair', 'a expiré' in op_.inner_text('#sheet') and op_.query_selector('#ac-em'))
    oc.close()

    # 3. Appareil B (neuf) : connexion -> récupère tout ; modifie et supprime
    bb, pb, eb = device()
    login(pb, 'max@test.fr', 'Solide123')
    check('appareil B : tâches récupérées', items(pb) == ['Appeler le banquier', 'Réviser la compta'])
    pb.click('#sheet [data-act="close-sheet"]')
    add_task(pb, 'Préparer l\'oral')
    # supprimer « Appeler le banquier » depuis sa fiche
    pb.evaluate("location.hash='#taches'"); pb.wait_for_timeout(300)
    tid = pb.evaluate("JSON.parse(localStorage.getItem('cap-items-v1')).find(e=>e[1].title==='Appeler le banquier')[0]")
    pb.click('#v-taches [data-act="edit"][data-id="%s"]' % tid); pb.wait_for_timeout(300)
    pb.click('#sheet [data-act="sheet-del"]'); pb.wait_for_timeout(300)
    pb.wait_for_timeout(2200)  # envoi automatique (1,5 s)
    check('appareil B : suppression et ajout envoyés', sorted(r['data']['title'] for (u, _), r in ROWS.items() if not r['deleted'] and r['data'].get('kind') != 'prefs') == ['Préparer l\'oral', 'Réviser la compta'])

    # 4. Retour sur A : la synchro récupère les changements de B
    pa.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); pa.wait_for_timeout(1200)
    check('appareil A : changements de B reçus', items(pa) == ['Préparer l\'oral', 'Réviser la compta'])
    check('aucune erreur sur A et B', not ea and not eb)

    # 4 ter. Corbeille « Récemment supprimés » (audit n° 4, piste 2) : suppression ici et ailleurs, remettre, synchro
    TR = "trashAll().map(x=>trashTitle(x.d)+'|'+x.o)"
    check('corbeille : la tâche supprimée sur B y est', pb.evaluate(TR) == ['Appeler le banquier|0'])
    check('corbeille : sur A aussi, marquée « autre appareil »', pa.evaluate(TR) == ['Appeler le banquier|1'])
    open_account(pa); pa.click('[data-act="trash-open"]'); pa.wait_for_timeout(350)
    check('corbeille : page ouverte depuis les Réglages', 'Récemment supprimés' in pa.inner_text('#sh-h') and 'sur un autre appareil' in pa.inner_text('#sheet'))
    pa.click('#sheet [data-act="trash-restore"]'); pa.wait_for_timeout(300)
    check('corbeille : « Remettre » replace la tâche et vide la ligne', 'Appeler le banquier' in items(pa) and pa.evaluate("trashAll().length") == 0 and 'Rien de supprimé' in pa.inner_text('#sheet'))
    pa.evaluate("syncNow()"); pa.wait_for_timeout(900); pb.evaluate("syncNow()"); pb.wait_for_timeout(900)
    check('corbeille : la tâche remise revient sur l\'autre appareil', 'Appeler le banquier' in items(pb) and pb.evaluate("trashAll().length") == 0)
    pa.click('#sheet [data-act="ac-open"]'); pa.wait_for_timeout(250); pa.click('#sheet [data-act="close-sheet"]'); pa.wait_for_timeout(300)
    pa.evaluate("remove(byKind('task').find(x=>x.d.title==='Appeler le banquier').id)"); pa.wait_for_timeout(200)
    open_account(pa); pa.click('[data-act="trash-open"]'); pa.wait_for_timeout(300)
    pa.click('#sheet [data-act="trash-clear"]'); pa.wait_for_timeout(200)
    check('corbeille : vider demande une confirmation', pa.evaluate("trashAll().length") == 1 and 'Confirmer' in pa.inner_text('#sheet'))
    pa.click('#sheet [data-act="trash-clear"]'); pa.wait_for_timeout(200)
    check('corbeille : vidée', pa.evaluate("trashAll().length") == 0)
    pa.evaluate("save('ne',{kind:'note',title:'',text:'',folder:'',created:1,updated:1});remove('ne',true);save('vx',{kind:'note',title:'',text:'',created:1,updated:1});remove('vx')")
    check('corbeille : retraits techniques et notes vides ignorés', pa.evaluate("trashAll().length") == 0)
    pa.evaluate("localStorage.setItem('closer-trash',JSON.stringify([{id:'old',d:{kind:'task',title:'Vieille'},at:Date.now()-31*864e5,o:0}]));trashMem=null")
    check('corbeille : au-delà de 30 jours, oublié', pa.evaluate("trashAll().length") == 0)
    pa.click('#sheet [data-act="ac-open"]'); pa.wait_for_timeout(250); pa.click('#sheet [data-act="close-sheet"]'); pa.wait_for_timeout(300)
    check('corbeille : aucune erreur', not ea and not eb)
    # compteur des habitudes du Jour (audit n° 4, piste 10) : il compte aussi les hebdomadaires listées
    pa.evaluate("location.hash='#jour';save('hab-w',{kind:'weekly',title:'Tennis',target:1,dones:[],created:5});save('hab-d',{kind:'daily',title:'Lire',created:6})"); pa.wait_for_timeout(300)
    check('habitudes : « 1 aujourd\'hui · 1 cette semaine »', '1 aujourd\'hui · 1 cette semaine' in pa.inner_text('#v-jour'))
    pa.evaluate("remove('hab-w',true);remove('hab-d',true)")

    # 4 bis. Conflit : la même note modifiée sur A et sur B avant synchro -> les deux versions sont gardées
    pa.evaluate("save('nc',{kind:'note',title:'Plan',text:'départ',folder:'',pinned:false,created:Date.now(),updated:Date.now()});syncNow()"); pa.wait_for_timeout(900)
    pb.evaluate("syncNow()"); pb.wait_for_timeout(900)
    check('conflit : la note est arrivée sur B', pb.evaluate("state.items.has('nc')"))
    pa.evaluate("save('nc',Object.assign({},state.items.get('nc'),{text:'version A',updated:Date.now()}));syncNow()"); pa.wait_for_timeout(900)
    pb.evaluate("save('nc',Object.assign({},state.items.get('nc'),{text:'version B',updated:Date.now()}));syncNow()"); pb.wait_for_timeout(1200)
    notes_b = pb.evaluate("[...state.items.values()].filter(d=>d.kind==='note').map(d=>d.title+'|'+d.text).sort()")
    check('conflit : B garde sa version et celle de A à côté', notes_b == ['Plan (autre appareil)|version A', 'Plan|version B'])
    check('conflit : message affiché', 'deux appareils' in pb.inner_text('#toast'))
    srv_notes = sorted(r['data']['text'] for r in ROWS.values() if r['data'] and r['data'].get('kind') == 'note' and not r['deleted'])
    check('conflit : les deux versions sont en ligne', srv_notes == ['version A', 'version B'])
    pb.evaluate("syncNow()"); pb.wait_for_timeout(900)
    check('conflit : pas de nouvelle copie au passage suivant', pb.evaluate("[...state.items.values()].filter(d=>d.kind==='note').length") == 2)
    for pg_ in (pa, pb):
        pg_.evaluate("[...state.items.entries()].filter(e=>e[1].kind==='note').forEach(e=>remove(e[0]));syncNow()"); pg_.wait_for_timeout(900)
    pa.evaluate("syncNow()"); pa.wait_for_timeout(700)
    check('conflit : aucune erreur', not ea and not eb)

    # 5. Déconnexion : les données restent sur l'appareil
    open_account(pb); pb.click('[data-act="ac-out"]'); pb.wait_for_timeout(500)
    check('déconnecté, données gardées', 'Déconnecté' in pb.inner_text('#sheet') and len(items(pb)) == 2)
    pb.click('#sheet [data-act="close-sheet"]')

    # 6. Statistiques désactivables
    n0 = len(EVENTS)
    open_account(pa); pa.click('[data-act="ac-stats"]'); pa.wait_for_timeout(200)
    check('statistiques désactivées', 'désactivées' in pa.inner_text('#sheet'))
    pa.evaluate("localStorage.removeItem('closer-ev-open-day')"); pa.reload(); pa.wait_for_timeout(800)
    check('plus aucun envoi une fois désactivé', len(EVENTS) == n0)

    # 6 ter. Jeton expiré (Mac sorti de veille) : la synchro rafraîchit la session et réessaie seule
    pa.keyboard.press('Escape'); pa.wait_for_timeout(400)
    FAIL['jwt'] = 1; add_task(pa, 'Après la veille')
    open_account(pa); pa.click('#sheet [data-act="ac-sync"]'); pa.wait_for_timeout(1200)
    check('jeton expiré : session rafraîchie puis envoi réussi', FAIL['jwt'] == 0 and pa.evaluate("window.__refreshed>0") and any(r['data'] and r['data'].get('title') == 'Après la veille' for r in ROWS.values()))

    # 6 bis. Compte › Sauvegarde, connecté : le texte parle de la synchro ; « Retour » revient au compte
    pa.keyboard.press('Escape'); pa.wait_for_timeout(400)
    open_account(pa); pa.click('#sheet [data-act="backup"]'); pa.wait_for_timeout(250)
    check('Compte › Sauvegarde : texte adapté au compte connecté', 'synchronisés sur ton compte' in pa.inner_text('#sheet'))
    pa.click('#sheet [data-act="ac-open"]'); pa.wait_for_timeout(250)
    check('« Retour » ramène à la fiche Compte', pa.is_visible('#sheet [data-act="ac-sync"]'))
    pa.keyboard.press('Escape'); pa.wait_for_timeout(400)

    # 6 quater. Réglages : statistiques, préférences, Quoi de neuf, Catégories avec retour
    open_account(pa)
    check('Réglages : plus de bilan (il est dans Progrès)', 'Ta semaine' not in pa.inner_text('#sheet') and not pa.query_selector('#sheet .rec-top'))
    pa.click('#sheet [data-act="set-remark"]'); pa.wait_for_timeout(150)
    pa.fill('#rm-txt', 'Le Jour est top'); pa.click('#sheet [data-act="remark-send"]'); pa.wait_for_timeout(600)
    check('« Une remarque ? » : envoyée dans la table, avec la version', len(REMARKS) == 1 and REMARKS[0]['txt'] == 'Le Jour est top' and REMARKS[0]['v'] and 'bien arrivée' in pa.inner_text('#toast') and not pa.query_selector('#rm-txt'))
    pa.click('#sheet [data-act="set-remark"]'); pa.wait_for_timeout(150)
    pa.click('#sheet [data-act="remark-send"]'); pa.wait_for_timeout(200)
    check('« Une remarque ? » vide : rien n\'est envoyé', len(REMARKS) == 1)
    pa.click('#sheet [data-act="set-remark"]'); pa.wait_for_timeout(150)
    pa.click('#sheet [data-act="set-news"]'); pa.wait_for_timeout(150)
    check('Réglages : « Quoi de neuf » se déplie', pa.evaluate("NEWS[0][1]").split(' : ')[0] in pa.inner_text('#sheet .news') and pa.evaluate("document.querySelectorAll('#sheet .news li').length") == 10)
    pa.click('#sheet [data-act="set-cats"]'); pa.wait_for_timeout(200)
    check('Réglages › Catégories, puis « Retour »', 'Catégories' in pa.inner_text('#sh-h'))
    pa.click('#sheet [data-act="ac-open"]'); pa.wait_for_timeout(200)
    check('retour aux Réglages', 'Réglages' in pa.inner_text('#sh-h'))
    pa.keyboard.press('Escape'); pa.wait_for_timeout(400)

    # 7. Suppression du compte
    open_account(pa); pa.click('[data-act="ac-del"]'); pa.wait_for_timeout(150); pa.click('[data-act="ac-del"]'); pa.wait_for_timeout(600)
    check('compte supprimé, données en ligne effacées', not ROWS and 'Compte supprimé' in pa.inner_text('#sheet'))
    a.close(); bb.close()

    # 7 ter. Les chiffres concordent : carte noire = Reste à faire + Habitudes du jour
    c, pg, errs = device(cfg=False)
    pg.evaluate("""()=>{const t=new Date(),z=n=>String(n).padStart(2,'0'),d=t.getFullYear()+'-'+z(t.getMonth()+1)+'-'+z(t.getDate());
      localStorage.setItem('cap-items-v1',JSON.stringify([
        ['a',{kind:'task',title:'Tâche',cat:'Perso',due:d,done:false,created:1}],
        ['b',{kind:'daily',title:'Lire',lastDone:'',streak:0,created:2}],
        ['c',{kind:'daily',title:'Anglais',lastDone:'',streak:0,created:3}],
        ['d',{kind:'weekly',title:'Musculation',target:3,dones:[],created:4}]]));}""")
    pg.reload(); pg.wait_for_timeout(600)
    hero = int(pg.inner_text('#hero .num'))
    heads = pg.eval_on_selector_all('#l-jour .sh', "els=>els.map(e=>e.innerText)")
    # l'en-tête « Habitudes » dit « 2 aujourd'hui · 1 cette semaine » : seule la part du jour compte dans la carte noire
    jour = lambda x: x.split(' · ')[0] if 'aujourd' in x.split(' · ')[0] else x
    nums = sum(int(''.join(ch for ch in jour(h.split('\n')[-1]) if ch.isdigit()) or 0) for h in heads if h.startswith(('Aujourd','En retard','Habitudes')))
    check('carte noire = Aujourd\'hui + Habitudes du jour (%d = %d)' % (hero, nums), hero == nums == 3)
    # 2 déc. (audit n° 5) : la première tâche se voit sans faire défiler ; « Premiers pas » passe sous la liste du jour
    check('première tâche du Jour visible en haut de l\'écran (moins de 370 px, 410 avant)', pg.evaluate("document.querySelector('#l-jour .row').getBoundingClientRect().top") < 370, pg.evaluate("document.querySelector('#l-jour .row').getBoundingClientRect().top"))
    check('« Premiers pas » sous la liste du jour quand il y a des tâches', pg.evaluate("(()=>{const o=document.querySelector('#l-jour .onb'),r=document.querySelector('#l-jour .row');return !o||!!(r.compareDocumentPosition(o)&Node.DOCUMENT_POSITION_FOLLOWING)})()"))
    check('tâches dans 2 à 6 jours : jour abrégé sans chiffres tabulaires (pas de « Dim . »)', pg.evaluate("getComputedStyle(document.querySelector('#l-jour .side')||document.body).fontVariantNumeric") != 'tabular-nums')
    c.close()

    # 7 quinquies. Tâches et devoirs dans un seul onglet, menu « Trier et ranger », points de l'agenda
    c, pg, errs = device(cfg=False)
    pg.evaluate("""()=>{const t=new Date(),z=n=>String(n).padStart(2,'0'),d=t.getFullYear()+'-'+z(t.getMonth()+1)+'-'+z(t.getDate());
      localStorage.setItem('cap-items-v1',JSON.stringify([
        ['a',{kind:'task',title:'Appeler',cat:'Perso',due:d,done:false,created:1}],
        ['b',{kind:'task',title:'Dossier finance',cat:'Devoir',subject:'Finance',due:d,done:false,created:2}],
        ['n',{kind:'note',title:'Budget',text:'Revoir le budget.\\nLe BUDGÉT final.',folder:'',pinned:false,created:1,updated:2}]]));}""")
    pg.reload(); pg.wait_for_timeout(500); pg.evaluate("location.hash='#devoirs'"); pg.wait_for_timeout(400)
    check('4 onglets, Devoirs devenu un filtre', pg.eval_on_selector_all('nav.tabs a', 'e=>e.length') == 4 and pg.evaluate('location.hash') == '#taches' and pg.get_attribute('#chips [data-id="Devoirs"]', 'aria-pressed') == 'true')
    check('filtre Devoirs : seulement le devoir', pg.eval_on_selector_all('#l-tasks .row .title', 'e=>e.map(x=>x.textContent)') == ['Dossier finance'])
    pg.click('#tsort'); pg.wait_for_timeout(200)
    check('menu « Trier et ranger » ouvert', pg.is_visible('#tmenu') and 'Par matière' in pg.inner_text('#tmenu'))
    pg.click('#top .brand'); pg.wait_for_timeout(200)
    check('le menu se ferme en touchant ailleurs', pg.is_hidden('#tmenu'))
    pg.click('#chips [data-id="Tout"]'); pg.wait_for_timeout(200)
    pg.click('#tsort'); pg.click('#tmenu [data-v="group"]'); pg.wait_for_timeout(300)
    check('Tout, par catégorie : groupe « Devoirs »', 'Devoirs' in pg.eval_on_selector_all('#l-tasks .sh h2', 'e=>e.map(x=>x.textContent)'))
    pg.evaluate("document.getElementById('fab').click()"); pg.wait_for_timeout(300)
    check('+ sur Tout : nouvelle tâche', 'Nouvelle tâche' in pg.inner_text('#sh-h'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.evaluate("location.hash='#jour'"); pg.wait_for_timeout(300)
    check('carte du jour : « 2 tâches »', '2 tâches' in pg.inner_text('#hero'))
    check('agenda : des points au lieu des chiffres', pg.eval_on_selector_all('#week .day[aria-pressed="true"] .ct i', 'e=>e.length') == 2)
    # recherche surlignée dans le Brouillon
    pg.evaluate("location.hash='#brouillon'"); pg.wait_for_timeout(300)
    pg.fill('#nb-q', 'budget'); pg.wait_for_timeout(200)
    check('recherche : mot surligné dans la liste', pg.eval_on_selector_all('#l-notes mark', 'e=>e.length') >= 2)
    pg.click('#l-notes .nrow'); pg.wait_for_timeout(400)
    check('recherche : passages surlignés dans la note', pg.inner_text('#nf-count') == '1 sur 3')
    pg.click('[data-act="nf-next"]'); pg.wait_for_timeout(200)
    check('recherche : flèche suivante', pg.inner_text('#nf-count') == '2 sur 3')
    pg.click('[data-act="nf-edit"].nfdone'); pg.wait_for_timeout(300)
    check('recherche : « Écrire » repasse en écriture, mot sélectionné', pg.evaluate("[document.activeElement.id,String(getSelection())]") == ['ne-body', 'budget'])
    pg.evaluate("location.hash='#taches'"); pg.wait_for_timeout(300)
    check('Tâches : résumé « 2 à faire »', pg.inner_text('#tsum').startswith('2 à faire'))
    n0 = len(pg.query_selector_all('#l-tasks .row'))
    pg.click('#l-tasks [data-act="fold"]'); pg.wait_for_timeout(200)
    check('Tâches : une section se replie', pg.get_attribute('#l-tasks [data-act="fold"]', 'aria-expanded') == 'false' and len(pg.query_selector_all('#l-tasks .row')) < n0)
    pg.click('#l-tasks [data-act="fold"]'); pg.wait_for_timeout(200)
    # heure de rappel : visible seulement avec une date, gardée et affichée à droite de la ligne
    pg.evaluate("document.getElementById('fab').click()"); pg.wait_for_timeout(400)
    pg.fill('#sh-title', 'Appeler le garage')
    pg.click('#sheet [data-act="sdate"][data-v=""]'); pg.wait_for_timeout(150)
    check('rappel : pas d\'heure sans date', not pg.query_selector('#sh-time'))
    pg.click('#sheet [data-act="sdate"]:nth-child(2)'); pg.wait_for_timeout(150)
    check('fiche courte : « Rappel » et « Répéter » rangés sous « Plus d\'options »', not pg.query_selector('#sh-time') and pg.is_visible('#sheet [data-act="sheet-more"]') and pg.query_selector('#sheet .linkbtn.again'))
    pg.click('#sheet [data-act="sheet-more"]'); pg.wait_for_timeout(150)
    check('« Plus d\'options » montre « Rappel » et « Répéter »', pg.is_visible('#sh-time') and pg.is_visible('#sh-rep'))
    pg.fill('#sh-time', '14:30')
    pg.click('#sheet button[type="submit"]'); pg.wait_for_timeout(500)
    saved = pg.evaluate("[...state.items.values()].find(d=>d.title==='Appeler le garage')")
    check('rappel : heure enregistrée avec la tâche', saved and saved.get('time') == '14:30')
    pg.click('#l-tasks [data-act="edit"]:has-text("Appeler le garage")'); pg.wait_for_timeout(400)
    check('rappel sans notifications activées : la fiche prévient', pg.is_visible('#sheet .pushwarn'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    check('rappel : heure affichée sur la ligne', '14:30' in pg.inner_text('#l-tasks'))
    check('onglets, menu, recherche : aucune erreur', not errs)
    c.close()

    # 7 septies. Retards : encart, « Tout reporter », glisser (fait / demain), « Annuler »
    c, pg, errs = device(cfg=False)
    pg.evaluate("""()=>{const t=new Date(),z=n=>String(n).padStart(2,'0'),f=d=>d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate());
      const y=new Date(t);y.setDate(t.getDate()-2);const d=f(t),p=f(y);
      localStorage.setItem('cap-items-v1',JSON.stringify([
        ['l1',{kind:'task',title:'Payer le loyer',cat:'Perso',due:p,done:false,created:1}],
        ['l2',{kind:'task',title:'Répondre à Amazon',cat:'Perso',due:p,done:false,created:2}],
        ['a',{kind:'task',title:'Appeler le garage',cat:'Perso',due:d,done:false,created:3}],
        ['b',{kind:'task',title:'Courses',cat:'Courses',due:d,done:false,created:4}]]));}""")
    pg.reload(); pg.wait_for_timeout(600)
    heads = pg.eval_on_selector_all('#l-jour .sh h2', 'e=>e.map(x=>x.textContent)')
    check('Jour : « En retard » à part, puis « Aujourd\'hui »', heads[:2] == ['En retard', "Aujourd'hui"])
    pg.click('#l-jour [data-act="late-today"]'); pg.wait_for_timeout(300)
    check('« Tout reporter à aujourd\'hui » : plus de retard', 'En retard' not in pg.inner_text('#l-jour') and pg.evaluate("[...state.items.values()].filter(d=>d.due===new Date().toISOString().slice(0,10)||true).every(d=>d.done||d.due>=document.querySelector('#week .day').dataset.id)"))
    pg.click('#toast-undo'); pg.wait_for_timeout(300)
    check('« Annuler » remet les deux retards', len(pg.query_selector_all('#l-jour .sh h2.late')) == 1 and pg.inner_text('#l-jour .sh:has(h2.late) .n') == '2')
    pg.click('#l-jour [data-act="task"][data-id="a"]'); pg.wait_for_timeout(300)
    check('cocher : message avec « Annuler »', 'Fait' in pg.inner_text('#toast-txt') and pg.is_visible('#toast-undo'))
    pg.click('#toast-undo'); pg.wait_for_timeout(300)
    check('« Annuler » décoche la tâche', pg.evaluate("!state.items.get('a').done"))
    cdp = Touch(c, pg)
    def swipe_row(rid, dx):
        r = pg.evaluate("(id=>{const e0=document.querySelector('#l-jour [data-act=\"task\"][data-id=\"'+id+'\"]').closest('.row');e0.scrollIntoView({block:'center'});const e=e0.getBoundingClientRect();return [e.left+e.width/2,e.top+e.height/2]})('%s')" % rid)
        cdp.send('touchStart', [{'x': r[0], 'y': r[1]}])
        for i in range(1, 7):
            pg.wait_for_timeout(16)
            cdp.send('touchMove', [{'x': r[0] + dx * i / 6, 'y': r[1] + 2}])
        cdp.send('touchEnd', [])
        pg.wait_for_timeout(450)
    swipe_row('b', 40)
    check('petit glissement : rien ne change', pg.evaluate("!state.items.get('b').done"))
    swipe_row('b', 170)
    check('glisser vers la droite : tâche faite', pg.evaluate("state.items.get('b').done===true"))
    swipe_row('a', -170)
    tom = pg.evaluate("(()=>{const t=new Date();t.setDate(t.getDate()+1);const z=n=>String(n).padStart(2,'0');return t.getFullYear()+'-'+z(t.getMonth()+1)+'-'+z(t.getDate())})()")
    check('glisser vers la gauche : reportée à demain (%s)' % pg.evaluate("state.items.get('a').due+' '+state.items.get('a').done"), pg.evaluate("state.items.get('a').due") == tom)
    # Brouillon : glisser une note vers la gauche = supprimer, avec « Annuler » ; vers la droite = rien
    pg.evaluate("""()=>{state.items.set('n1',{kind:'note',title:'Copie à jeter',text:'x',folder:'',pinned:false,created:1,updated:Date.now()});
      state.items.set('n2',{kind:'note',title:'À garder',text:'y',folder:'',pinned:false,created:1,updated:Date.now()-1000});persistLocal();location.hash='#brouillon';}""")
    pg.wait_for_timeout(400)
    def swipe_note(nid, dx):
        r = pg.evaluate("(id=>{const e=document.querySelector('#l-notes .nrow[data-id=\"'+id+'\"]').getBoundingClientRect();return [e.left+e.width/2,e.top+e.height/2]})('%s')" % nid)
        cdp.send('touchStart', [{'x': r[0], 'y': r[1]}])
        for i in range(1, 7):
            pg.wait_for_timeout(16)
            cdp.send('touchMove', [{'x': r[0] + dx * i / 6, 'y': r[1] + 2}])
        cdp.send('touchEnd', [])
        pg.wait_for_timeout(450)
    swipe_note('n2', 170)
    check('note glissée vers la droite : rien ne change', pg.evaluate("state.items.has('n2')") and not pg.evaluate("state.noteOpen"))
    swipe_note('n1', -170)
    check('note glissée vers la gauche : supprimée', not pg.evaluate("state.items.has('n1')") and pg.evaluate("state.items.has('n2')") and not pg.evaluate("state.noteOpen"))
    pg.click('#toast [data-act="undo"]'); pg.wait_for_timeout(300)
    check('« Annuler » remet la note', pg.evaluate("state.items.has('n1')"))
    check('« Faire le tri » caché sur écran tactile (l\'iPhone garde le glissement)', not pg.is_visible('#nb-tri'))
    # fiche : options rares repliées ; titre de l'onglet dans l'en-tête ; le + ne recouvre pas la liste
    pg.evaluate("location.hash='#taches'"); pg.wait_for_timeout(300)
    check('en-tête : « Tâches » à la place de « Closer »', pg.inner_text('#top .brand') == 'Tâches')
    pg.evaluate("document.getElementById('fab').click()"); pg.wait_for_timeout(400)
    check('fiche : « Important » replié sous « Plus d\'options »', not pg.is_visible('#sh-prio') and pg.is_visible('#sheet [data-act="sheet-more"]'))
    pg.click('#sheet [data-act="sheet-more"]'); pg.wait_for_timeout(200)
    check('« Plus d\'options » déplie « Important »', pg.is_visible('#sh-prio'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    # réglage « Toutes les options d'un coup »
    pg.evaluate("localStorage.setItem('closer-allopts','1')")
    pg.evaluate("document.getElementById('fab').click()"); pg.wait_for_timeout(400)
    check('réglage « Toutes les options » : « Important » et la note visibles sans toucher « Plus d\'options »', pg.is_visible('#sh-prio') and pg.is_visible('#sh-note') and not pg.query_selector('#sheet [data-act="sheet-more"]'))
    pg.evaluate("localStorage.removeItem('closer-allopts')")
    fab = pg.evaluate("(()=>{const f=document.getElementById('fab').getBoundingClientRect(),n=document.getElementById('nav').getBoundingClientRect();return [Math.round(f.top),Math.round(n.top),Math.round(f.left),Math.round(n.right)]})()")
    check('le + est dans la barre du bas, à côté des onglets', abs(fab[0] - fab[1]) < 6 and fab[2] >= fab[3])
    check('retards, glissements, fiche : aucune erreur', not errs)
    c.close()

    # 7 octies. Tâche qui se répète, rappel d'habitude, écrans vides, premiers pas
    c, pg, errs = device(cfg=False)
    check('premiers pas : la carte s\'affiche sur un appareil neuf', pg.is_visible('.onb') and '0 sur' in pg.inner_text('.onb'))
    pg.evaluate("location.hash='#objectifs'"); pg.wait_for_timeout(250)
    check('Objectifs vide : explication et bouton', pg.is_visible('#l-goals .emptyst') and 'Créer un objectif' in pg.inner_text('#l-goals'))
    pg.evaluate("location.hash='#jour'"); pg.wait_for_timeout(250)
    pg.click('#fab'); pg.wait_for_timeout(300)
    pg.fill('#sh-title', 'Payer le loyer')
    pg.click('#sheet [data-act="sdate"]:nth-child(2)'); pg.wait_for_timeout(150)
    pg.click('#sheet [data-act="sheet-more"]'); pg.wait_for_timeout(150)
    pg.select_option('#sh-rep', 'week')
    pg.click('#sheet button[type="submit"]'); pg.wait_for_timeout(500)
    it = pg.evaluate("[...state.items.entries()].find(e=>e[1].title==='Payer le loyer')")
    check('nouvelle tâche : enregistrée comme tâche, pas comme objectif', it and it[1]['kind'] == 'task')
    check('répétition enregistrée', it and it[1].get('rep') == 'week')
    check('premiers pas : « Ajoute ta première tâche » cochée', '1 sur' in pg.inner_text('.onb'))
    check('ligne : icône de répétition', pg.query_selector('#l-jour .repi') is not None)
    pg.click('#l-jour [data-act="task"][data-id="%s"]' % it[0]); pg.wait_for_timeout(400)
    nxt = pg.evaluate("(()=>{const t=new Date();t.setDate(t.getDate()+7);const z=n=>String(n).padStart(2,'0');return t.getFullYear()+'-'+z(t.getMonth()+1)+'-'+z(t.getDate())})()")
    st = pg.evaluate("[...state.items.values()].filter(d=>d.title==='Payer le loyer').map(d=>[d.done,d.due,!!d.rep])")
    check('cocher une tâche qui se répète : une copie faite, la tâche passe à la semaine suivante', sorted(st) == sorted([[True, pg.evaluate('today()'), False], [False, nxt, True]]))
    check('message : prochaine fois', 'Prochaine fois' in pg.inner_text('#toast-txt'))
    pg.click('#toast-undo'); pg.wait_for_timeout(300)
    st = pg.evaluate("[...state.items.values()].filter(d=>d.title==='Payer le loyer').map(d=>[d.done,d.due])")
    check('« Annuler » : une seule tâche, revenue à aujourd\'hui', st == [[False, pg.evaluate('today()')]])
    pg.click('#fab'); pg.wait_for_timeout(300)
    pg.click('#sheet [data-act="stype"][data-v="daily"]'); pg.wait_for_timeout(150)
    pg.fill('#sh-title', 'Lire 20 pages'); pg.fill('#sh-time', '21:00')
    pg.click('#sheet button[type="submit"]'); pg.wait_for_timeout(500)
    h = pg.evaluate("[...state.items.values()].find(d=>d.title==='Lire 20 pages')")
    check('habitude : heure de rappel enregistrée', h and h['kind'] == 'daily' and h.get('time') == '21:00')
    pg.click('.onb [data-act="onb-off"]'); pg.wait_for_timeout(200)
    check('premiers pas : « Masquer » retire la carte', not pg.query_selector('.onb'))
    check('répétition, habitudes, premiers pas : aucune erreur', not errs)
    c.close()

    # 7 nonies. Jours passés, journée bouclée, répétitions manquées, repère d'objectif, ranger en glissant, fiche compacte
    c, pg, errs = device(cfg=False)
    pg.evaluate("""(()=>{const t=today(),y=shift(t,-1),add=(id,d)=>state.items.set(id,Object.assign({created:Date.now()},d));
      add('g1',{kind:'goal',title:'Stage',target:'',steps:[],reached:false});
      add('r1',{kind:'task',title:'Ranger',cat:'Perso',due:shift(t,-3),rep:'day',done:false});
      add('r2',{kind:'task',title:'Payer',cat:'Perso',due:shift(t,-3),rep:'week',done:false});
      add('h1',{kind:'daily',title:'Lire',lastDone:y,streak:1,dones:[y]});
      add('d1',{kind:'task',title:'Rendre le livre',cat:'Perso',due:y,done:true,doneOn:y,doneAt:1});
      add('a1',{kind:'task',title:'Alpha',cat:'Perso',due:shift(t,2),done:false,goal:'g1',created:1});
      add('a2',{kind:'task',title:'Bravo',cat:'Perso',due:shift(t,2),done:false,created:2});
      add('a3',{kind:'task',title:'Charlie',cat:'Perso',due:shift(t,2),done:false,created:3});
      localStorage.setItem(LS_KEY,JSON.stringify([...state.items]));})()""")
    pg.reload(); pg.wait_for_timeout(600)
    dd = pg.evaluate("[get('r1').due,get('r2').due,today()]")
    check('tâche répétée chaque jour manquée : revenue à aujourd\'hui', dd[0] == dd[2])
    check('tâche répétée chaque semaine manquée : reste en retard', dd[1] < dd[2])
    tb = pg.evaluate("(()=>{const w=$('week'),b=w.querySelector('[data-id=\"'+today()+'\"]');return [w.scrollLeft>0,Math.abs(b.getBoundingClientRect().left-w.getBoundingClientRect().left)<14,w.querySelectorAll('.day.past').length]})()")
    check('bande des jours : s\'ouvre sur aujourd\'hui, 7 jours passés à gauche', tb[0] and tb[1] and tb[2] == 7)
    pg.evaluate("document.querySelector('#week [data-id=\"'+shift(today(),-1)+'\"]').click()"); pg.wait_for_timeout(300)
    lj = pg.inner_text('#l-jour')
    check('jour passé : habitude et tâche faites ce jour-là', 'Lire' in lj and 'Rendre le livre' in lj and '2 faites' in lj)
    pg.evaluate("document.querySelector('#week [data-id=\"'+today()+'\"]').click()"); pg.wait_for_timeout(200)
    pg.evaluate("location.hash='#taches'"); pg.wait_for_timeout(300)
    lab = pg.eval_on_selector('#l-tasks [data-act="edit"][data-id="a1"]', 'e=>e.textContent') or ''   # nom lu par le lecteur d'écran
    check('repère discret : la tâche reliée à un objectif le montre', pg.query_selector('#l-tasks [data-id="a1"] .goali') is not None and 'Stage' in lab)
    pg.click('#tsort'); pg.wait_for_timeout(150); pg.click('#tmenu [data-act="arr"]'); pg.wait_for_timeout(250)
    check('ranger : une poignée par ligne, plus de flèches', pg.query_selector('#l-tasks .grip') is not None and pg.query_selector('#l-tasks .mv') is None)
    order = lambda: pg.evaluate("orderGroups.taches.flat().filter(i=>['a1','a2','a3'].includes(i))")
    pg.focus('#grip-a1'); pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(200)
    check('ranger au clavier : flèche bas', order() == ['a2', 'a1', 'a3'] and pg.evaluate("document.activeElement.id") == 'grip-a1')
    b1 = pg.query_selector('#grip-a3').bounding_box(); b0 = pg.query_selector('#grip-a2').bounding_box()
    pg.mouse.move(b1['x'] + 20, b1['y'] + 20); pg.mouse.down()
    for k in range(1, 9): pg.mouse.move(b1['x'] + 20, b1['y'] + 20 - (b1['y'] - b0['y'] + 10) * k / 8); pg.wait_for_timeout(20)
    pg.mouse.up(); pg.wait_for_timeout(300)
    check('ranger en faisant glisser la poignée', order() == ['a3', 'a2', 'a1'])
    pg.click('#l-tasks [data-act="arr"]'); pg.wait_for_timeout(200)
    pg.evaluate("location.hash='#jour'"); pg.wait_for_timeout(300)
    pg.evaluate("byKind('task').concat(byKind('daily')).forEach(x=>{const d=get(x.id);if(d.kind==='daily'){d.lastDone=today();}else if(d.due<=today()){d.done=true;d.doneOn=today();}save(x.id,d);})"); pg.wait_for_timeout(300)
    check('tout est fait : « Journée bouclée » avec un mot', 'Journée bouclée' in pg.inner_text('#hero') and pg.evaluate("CHEERS.some(c=>$('hero').innerText.includes(c))"))
    pg.click('#fab'); pg.wait_for_timeout(350)
    ys = pg.evaluate("[...document.querySelectorAll('#sheet .segt button')].map(b=>Math.round(b.getBoundingClientRect().top))")
    check('fiche : le type tient sur une ligne en 4 segments', len(ys) == 4 and len(set(ys)) == 1)
    pg.click('#sheet [data-act="sdate"]:nth-child(2)'); pg.wait_for_timeout(150)
    pg.click('#sheet [data-act="sheet-more"]'); pg.wait_for_timeout(150)
    t2 = pg.evaluate("[$('sh-time').getBoundingClientRect().top,$('sh-rep').getBoundingClientRect().top].map(Math.round)")
    check('fiche : « Rappel à » et « Répéter » côte à côte', abs(t2[0] - t2[1]) < 4)
    check('fiche : catégories sur une rangée qui défile', pg.evaluate("getComputedStyle(document.querySelector('#sheet [aria-label=\"Catégorie\"]')).flexWrap") == 'nowrap')
    pg.fill('#sh-time', '09:00'); pg.dispatch_event('#sh-time', 'change'); pg.wait_for_timeout(200)
    check('fiche compacte : l\'avertissement « notifications » reste affiché', pg.is_visible('#sheet .pushwarn'))
    check('nouveautés du 24 nov. (2) : aucune erreur', not errs)
    c.close()

    # 7 sexies. Apparence : clair par défaut, Sombre ou Auto dans les Réglages
    c, pg, errs = device(cfg=False)
    bg = lambda: pg.evaluate("getComputedStyle(document.body).backgroundColor")
    pg.emulate_media(color_scheme='dark'); pg.wait_for_timeout(200)
    check('thème clair par défaut, même si le téléphone est en sombre', bg() == 'rgb(239, 240, 242)')
    pg.click('#ac-btn'); pg.wait_for_timeout(450)
    pg.click('#sheet [data-act="set-theme"][data-v="dark"]'); pg.wait_for_timeout(200)
    check('Réglages › Apparence › Sombre', bg() == 'rgb(0, 0, 0)' and pg.get_attribute('#sheet [data-v="dark"]', 'aria-checked') == 'true')
    pg.reload(); pg.wait_for_timeout(500)
    check('le choix Sombre reste après rechargement', bg() == 'rgb(0, 0, 0)')
    pg.click('#ac-btn'); pg.wait_for_timeout(450)
    pg.click('#sheet [data-act="set-theme"][data-v="auto"]'); pg.wait_for_timeout(200)
    pg.emulate_media(color_scheme='light'); pg.wait_for_timeout(200)
    check('Auto : suit le téléphone', bg() == 'rgb(239, 240, 242)')
    pg.click('#sheet [data-act="set-theme"][data-v="light"]'); pg.wait_for_timeout(200)
    check('apparence : aucune erreur', not errs)
    c.close()

    # 7 quater. Brouillon : liste repliée, éditeur, dossiers, épingle, recherche, ligne -> tâche
    c, pg, errs = device(cfg=False)
    pg.goto(URL + '#brouillon'); pg.wait_for_timeout(400)
    pg.click('#fab'); pg.wait_for_timeout(350)
    check('Brouillon : + ouvre l\'éditeur, curseur dans le titre', pg.evaluate("document.activeElement.id") == 'ne-title' and pg.is_hidden('nav.tabs'))
    pg.keyboard.type('Mémoire'); pg.keyboard.press('Enter')
    check('Entrée dans le titre passe au texte', pg.evaluate("document.activeElement.id") == 'ne-body')
    pg.keyboard.type('Idées :\n- comparer deux banques\n- appeler le tuteur')
    pg.click('#ne-pin'); pg.wait_for_timeout(150)
    pg.click('[data-act="nf-new"]'); pg.wait_for_timeout(350)
    pg.fill('#sh-nfname', 'Cours'); pg.press('#sh-nfname', 'Enter'); pg.wait_for_timeout(450)
    check('nouveau dossier créé et note rangée dedans', pg.evaluate("[...document.querySelectorAll('#ne-folders [aria-pressed=true]')].map(e=>e.textContent).join()") == 'Cours')
    check('texte enrichi : le texte brut est gardé ligne à ligne', pg.evaluate("state.items.get(state.noteOpen).text") == 'Idées :\n- comparer deux banques\n- appeler le tuteur')
    check('plus de bouton « Tâche » dans la note', not pg.query_selector('[data-act="note-task"]'))
    pg.click('[data-act="note-close"]'); pg.wait_for_timeout(350)
    pg.click('#fab'); pg.wait_for_timeout(300); pg.click('[data-act="note-close"]'); pg.wait_for_timeout(300)
    rows = pg.eval_on_selector_all('#l-notes .nrow .nt', "els=>els.map(e=>e.innerText)")
    check('liste repliée : 1 note (la vide est retirée), titre seul affiché', rows == ['Mémoire'])
    check('note épinglée rangée sous « Épinglées »', 'Épinglées' in pg.inner_text('#l-notes'))
    check('aperçu d\'une ligne sous le titre', 'Idées' in pg.inner_text('#l-notes .nrow .np'))
    pg.fill('#nb-q', 'banque'); pg.wait_for_timeout(200)
    check('recherche sans accents ni majuscules : trouve la note', len(pg.query_selector_all('#l-notes .nrow')) == 1)
    pg.fill('#nb-q', 'zzz'); pg.wait_for_timeout(200)
    check('recherche sans résultat : message clair', 'Aucune note' in pg.inner_text('#l-notes'))
    pg.fill('#nb-q', '')
    pg.click('#nb-folders [data-v="Toutes"]'); pg.wait_for_timeout(150)
    check('puces de dossiers dans la liste', pg.is_visible('#nb-folders [data-v="Cours"]'))
    pg.click('#l-notes .nrow'); pg.wait_for_timeout(300)
    pg.go_back(); pg.wait_for_timeout(350)
    check('bouton précédent du navigateur : retour à la liste', pg.is_visible('#nb-list') and pg.is_hidden('#nb-ed'))
    check('Brouillon : aucune erreur', not errs)
    c.close()

    # 7 quater quater. Retours des tests utilisateurs : styles actifs, panneau qui se ferme en tapant, photo en plein écran,
    # photo pas encore arrivée, coller une capture et glisser un fichier (ordinateur)
    c, pg, errs = device(cfg=False)
    PNG = __import__('base64').b64decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEJMDKgCxADAH1RA/1o3lYcAAAAAElFTkSuQmCC')
    pg.goto(URL + '#brouillon'); pg.wait_for_timeout(400)
    pg.click('#fab'); pg.wait_for_timeout(300); pg.keyboard.type('Test'); pg.keyboard.press('Enter')
    pg.click('#ne-tools [data-act="aa"]'); pg.click('#ne-aa [data-v="bold"]'); pg.wait_for_timeout(100)
    pg.keyboard.type('Gras')
    pg.wait_for_timeout(150)
    check('en tapant, le panneau « Aa » se ferme (plus de place pour le texte)', pg.is_hidden('#ne-aa'))
    check('point sur « Aa » : un style est actif au curseur', 'on' in pg.get_attribute('#ne-tools [data-act="aa"]', 'class'))
    pg.click('#ne-tools [data-act="aa"]'); pg.click('#ne-aa [data-v="bold"]'); pg.keyboard.type(' normal'); pg.wait_for_timeout(150)
    check('B dans « Aa » arrête le gras ; le point disparaît', pg.evaluate("document.getElementById('ne-body').innerHTML").endswith('<b>Gras</b> normal') and 'on' not in pg.get_attribute('#ne-tools [data-act="aa"]', 'class').split())
    pg.click('#ne-tools [data-act="aa"]'); pg.click('#hl-pop [data-v="g"]'); pg.keyboard.type(' vert'); pg.wait_for_timeout(150)
    pg.click('#ne-tools [data-act="aa"]'); pg.click('#hl-pop [data-v=""]'); pg.keyboard.type(' fin'); pg.wait_for_timeout(150)
    h = pg.evaluate("state.items.get(state.noteOpen).html")
    check('« × » du panneau : la suite s\'écrit sans surlignage', h.count('hl-') == 1 and 'style=' not in h and h.rstrip().endswith('fin'))
    check('le caractère invisible ne pollue pas le texte brut', '\u200b' not in pg.evaluate("state.items.get(state.noteOpen).text"))
    # photo en plein écran, puis Supprimer
    pg.set_input_files('#att-any', files=[{'name': 'p.png', 'mimeType': 'image/png', 'buffer': PNG}]); pg.wait_for_timeout(800)
    pg.click('#ne-body img.nimg'); pg.wait_for_timeout(250)
    check('toucher une photo : plein écran avec Fermer et Supprimer', pg.is_visible('#ph-view img') and pg.is_visible('#ph-view [data-act="pv-del"]'))
    pg.click('#ph-view [data-act="pv-del"]'); pg.wait_for_timeout(300)
    check('« Supprimer » retire la photo de la note', not pg.query_selector('#ne-body img.nimg') and '<img' not in pg.evaluate("state.items.get(state.noteOpen).html") and not pg.query_selector('#ph-view'))
    # 2 déc. : « Annuler » remet la photo
    check('« Supprimer » une photo : « Annuler » proposé', pg.is_visible('#toast-undo'))
    pg.click('#toast-undo'); pg.wait_for_timeout(300)
    check('« Annuler » remet la photo dans la note', pg.query_selector('#ne-body img.nimg') is not None and '<img' in pg.evaluate("state.items.get(state.noteOpen).html"))
    # 2 déc. : base des photos fermée par le navigateur (« The database connection is closing ») : rouverte, la photo s'enregistre
    pg.evaluate("phOpen().then(db=>db.close())"); pg.wait_for_timeout(100)
    nimg = len(pg.query_selector_all('#ne-body img.nimg'))
    pg.set_input_files('#att-any', files=[{'name': 'p2.png', 'mimeType': 'image/png', 'buffer': PNG}]); pg.wait_for_timeout(900)
    ids = pg.eval_on_selector_all('#ne-body img.nimg', 'e=>e.map(x=>x.dataset.p)')
    check('base des photos fermée : rouverte, la photo s\'ajoute et s\'enregistre', len(ids) == nimg + 1 and pg.evaluate("(id)=>phGet(id).then(r=>!!r)", ids[-1]))
    # photo pas encore arrivée
    pg.evaluate("""()=>{state.items.set('zz',{kind:'note',title:'Depuis le Mac',text:'',html:'<div><img class="nimg" data-p="labsente123" alt=""></div>',hk:hsh(''),folder:'',pinned:false,created:1,updated:Date.now()});persistLocal();}""")
    pg.click('[data-act="note-close"]'); pg.wait_for_timeout(300); pg.click('#l-notes .nrow[data-id="zz"]'); pg.wait_for_timeout(700)
    check('photo pas encore arrivée : un message à la place du rectangle vide', 'autre appareil' in (pg.get_attribute('#ne-body div[data-wait]', 'data-wait') or ''))
    check('styles et photos : aucune erreur', not errs)
    c.close()
    c, pg, errs = device(cfg=False, desktop=True)
    pg.goto(URL + '#brouillon'); pg.wait_for_timeout(400)
    pg.click('#fab'); pg.wait_for_timeout(300); pg.keyboard.type('Capture'); pg.keyboard.press('Enter'); pg.keyboard.type('Avant')
    pg.click('#ne-tools [data-act="aa"]'); pg.wait_for_timeout(100)
    check('ordinateur : raccourcis affichés dans le panneau « Aa »', pg.is_visible('#ne-aa [data-v="bold"] kbd') and pg.is_visible('#ne-aa .hlk kbd'))
    pg.evaluate("""(b64)=>{const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      const dt=new DataTransfer();dt.items.add(new File([u],'capture.png',{type:'image/png'}));
      document.getElementById('ne-body').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));}""", __import__('base64').b64encode(PNG).decode())
    pg.wait_for_timeout(800)
    check('⌘V d\'une capture d\'écran : ajoutée comme photo', pg.evaluate("document.querySelectorAll('#ne-body img.nimg').length") == 1)
    pg.evaluate("""()=>{const dt=new DataTransfer();dt.items.add(new File(['%PDF-1.4'],'Plan.pdf',{type:'application/pdf'}));
      const b=document.getElementById('ne-body'),r=b.getBoundingClientRect();
      b.dispatchEvent(new DragEvent('dragover',{dataTransfer:dt,bubbles:true,cancelable:true,clientX:r.left+5,clientY:r.top+5}));
      b.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true,clientX:r.left+5,clientY:r.top+5}));}""")
    pg.wait_for_timeout(800)
    check('glisser un PDF sur la note : ajouté comme fichier', 'Plan.pdf' in pg.inner_text('#ne-body'))
    check('coller, glisser : aucune erreur', not errs)
    c.close()

    # 1er déc. : photo HEIC (iPhone) ajoutée depuis le Mac, convertie en JPEG ; photo illisible gardée comme fichier ; taille des photos
    c, pg, errs = device(cfg=False, desktop=True)
    HEIC = __import__('base64').b64decode('AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAX1tZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAABoQABAAAAAAAAAB0AAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAA5waXRtAAAAAAABAAAA/WlwcnAAAADdaXBjbwAAAHZodmNDAQNwAAAAkAAAAAAAHvAA/P34+AAADwNgAAEAGEABDAH//wNwAAADAJAAAAMAAAMAHroCQGEAAQAqQgEBA3AAAAMAkAAAAwAAAwAeoCCBBZbq5Ka5uAhoMCAAAAMDIAAAAwAhYgABAAZEAcFzwIkAAAATY29scm5jbHgAAQANAAaAAAAAFGlzcGUAAAAAAAAAQAAAAEAAAAAoY2xhcAAAAEAAAAABAAAAMAAAAAEAAAAAAAAAAv////AAAAACAAAAEHBpeGkAAAAAAwgICAAAABhpcG1hAAAAAAAAAAEAAQWBAgMFhAAAACVtZGF0AAAAGSgBrxOA+BDhp//4DKK/7a/V/5MNb86KQz4=')
    pg.goto(URL + '#brouillon'); pg.wait_for_timeout(400)
    pg.click('#fab'); pg.wait_for_timeout(300); pg.keyboard.type('Photos'); pg.keyboard.press('Enter'); pg.keyboard.type('Texte')
    pg.set_input_files('#att-any', files=[{'name': 'IMG_0001.HEIC', 'mimeType': 'image/heic', 'buffer': HEIC}])
    # attente en Python : wait_for_function(chaîne) est refusé par la politique de sécurité dans WebKit (« unsafe-eval »)
    for _ in range(100):
        if pg.evaluate("(()=>{const i=document.querySelector('#ne-body img.nimg');return !!(i&&i.naturalWidth>0)})()"): break
        pg.wait_for_timeout(200)
    check('photo HEIC : convertie et affichée dans la note', pg.evaluate("document.querySelector('#ne-body img.nimg').naturalWidth") == 64 and pg.evaluate("phGet(document.querySelector('#ne-body img.nimg').dataset.p).then(r=>r.type)") == 'image/jpeg')
    pg.set_input_files('#att-any', files=[{'name': 'scan.tiff', 'mimeType': 'image/tiff', 'buffer': b'II*\x00abc'}]); pg.wait_for_timeout(900)
    check('photo illisible : ajoutée comme fichier, pas une image vide', len(pg.query_selector_all('#ne-body img.nimg')) == 1 and 'scan.tiff' in pg.inner_text('#ne-body'))
    pg.click('#ne-body img.nimg'); pg.wait_for_timeout(250)
    check('plein écran : choix de la taille, « Pleine largeur » active', pg.get_attribute('#ph-view [data-act="pv-size"][data-v="0"]', 'aria-pressed') == 'true')
    check('plein écran : tailles cachées tant qu\'on ne touche pas « Taille »', pg.is_hidden('#pv-size'))
    pg.click('#ph-view [data-act="pv-sizes"]'); pg.wait_for_timeout(100)
    check('« Taille » montre les tailles', pg.is_visible('#pv-size'))
    pg.click('#ph-view [data-act="pv-size"][data-v="50"]'); pg.wait_for_timeout(300)
    bw = pg.evaluate("document.getElementById('ne-body').clientWidth"); iw = pg.query_selector('#ne-body img.nimg').bounding_box()['width']
    check('« Moyenne » : la photo prend la moitié de la largeur, enregistré dans la note', abs(iw - bw / 2) < 3 and 'data-w="50"' in pg.evaluate("state.items.get(state.noteOpen).html"), (iw, bw))
    bb = pg.query_selector('#ne-body img.nimg').bounding_box()
    pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.wait_for_timeout(100)
    gb = pg.query_selector('#ph-grip').bounding_box()
    pg.mouse.move(gb['x'] + 6, gb['y'] + 24); pg.mouse.down(); pg.mouse.move(gb['x'] + 6 - bw * 0.25, gb['y'] + 24, steps=4); pg.mouse.up(); pg.wait_for_timeout(200)
    check('poignée : tirer vers la gauche réduit la photo (par pas de 5 %)', pg.evaluate("state.items.get(state.noteOpen).html").count('data-w="25"') == 1)
    bb = pg.query_selector('#ne-body img.nimg').bounding_box()
    pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.wait_for_timeout(100)
    gb = pg.query_selector('#ph-grip').bounding_box()
    pg.mouse.move(gb['x'] + 6, gb['y'] + 24); pg.mouse.down(); pg.mouse.move(gb['x'] + bw, gb['y'] + 24, steps=4); pg.mouse.up(); pg.wait_for_timeout(200)
    check('poignée tirée jusqu\'au bord : toute la largeur', 'data-w' not in pg.evaluate("state.items.get(state.noteOpen).html"))
    check('taille inconnue écartée au nettoyage', 'data-w' not in pg.evaluate("rteClean('<div><img class=\"nimg\" data-p=\"abcdef12\" data-w=\"7\"></div>')") and 'data-w="30"' in pg.evaluate("rteClean('<div><img class=\"nimg\" data-p=\"abcdef12\" data-w=\"30\"></div>')"))
    # photo choisie depuis « Photos » du sélecteur Mac : d'abord illisible (NotReadableError), lue au nouvel essai
    pg.evaluate("""()=>{const o=Blob.prototype.arrayBuffer;let n=0;Blob.prototype.arrayBuffer=function(){if(this.name==='IMG_4002.png'&&n++<2)return Promise.reject(new DOMException('x','NotReadableError'));return o.call(this);};}""")
    nb = len(pg.query_selector_all('#ne-body img.nimg'))
    pg.set_input_files('#att-any', files=[{'name': 'IMG_4002.png', 'mimeType': 'image/png', 'buffer': __import__('base64').b64decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEJMDKgCxADAH1RA/1o3lYcAAAAAElFTkSuQmCC')}])
    pg.wait_for_timeout(2500)
    check('photo d\'abord illisible (Mac, « Photos ») : ajoutée au nouvel essai', len(pg.query_selector_all('#ne-body img.nimg')) == nb + 1)
    check('photos HEIC et taille : aucune erreur', not errs, errs)
    c.close()

    # 1er déc. : liens dans la note (adresse tapée, collée, sur un texte sélectionné avec ⌘K), ouverts dans le navigateur
    c, pg, errs = device(cfg=False, desktop=True)
    pg.goto(URL + '#brouillon'); pg.wait_for_timeout(400)
    pg.click('#fab'); pg.wait_for_timeout(300); pg.keyboard.type('Liens'); pg.keyboard.press('Enter')
    H = lambda: pg.evaluate("state.items.get(state.noteOpen).html")
    pg.keyboard.type('voir www.lemonde.fr et '); pg.wait_for_timeout(100)
    check('adresse tapée : devient un lien à l\'espace', '<a class="nlink" href="https://www.lemonde.fr/">www.lemonde.fr</a> et' in H(), H())
    pg.evaluate("""()=>{const dt=new DataTransfer();dt.setData('text/plain','https://exemple.fr/a?b=1');document.getElementById('ne-body').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));}""")
    pg.keyboard.type(' fin'); pg.wait_for_timeout(100)
    check('adresse collée : lien, la suite s\'écrit hors du lien', '<a class="nlink" href="https://exemple.fr/a?b=1">https://exemple.fr/a?b=1</a>' in H() and pg.evaluate("state.items.get(state.noteOpen).text").endswith(' fin'), H())
    pg.keyboard.press('Enter'); pg.keyboard.type('Mon cours')
    pg.keyboard.down('Shift')
    for i in range(9): pg.keyboard.press('ArrowLeft')
    pg.keyboard.up('Shift'); pg.keyboard.press('Control+k'); pg.wait_for_timeout(200)
    check('⌘K : champ de l\'adresse dans le panneau « Aa »', pg.is_visible('#ln-url') and pg.evaluate('document.activeElement.id') == 'ln-url')
    pg.keyboard.type('moodle.exemple.fr/cours'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check('texte sélectionné + adresse : le texte devient le lien', '<a class="nlink" href="https://moodle.exemple.fr/cours">Mon cours</a>' in H() and not pg.is_visible('#ln-row'), H())
    pg.route('https://www.lemonde.fr/**', lambda r: r.fulfill(status=200, body='ok'))
    c.route('https://www.lemonde.fr/**', lambda r: r.fulfill(status=200, body='ok'))
    # 2 déc. : sur ordinateur, un clic simple place le curseur dans le lien (modifier son texte), ⌘-clic l'ouvre
    npages = len(c.pages)
    pg.click('#ne-body a.nlink >> nth=0'); pg.wait_for_timeout(300)
    check('ordinateur : clic simple sur un lien = curseur dans le lien, rien ne s\'ouvre', len(c.pages) == npages and pg.evaluate("(()=>{const s=getSelection();return !!(s.anchorNode&&s.anchorNode.parentElement&&s.anchorNode.parentElement.closest('a.nlink'))})()"))
    with c.expect_page() as np:
        pg.click('#ne-body a.nlink >> nth=0', modifiers=['ControlOrMeta'])
    check('ordinateur : ⌘-clic sur un lien l\'ouvre dans un nouvel onglet du navigateur', np.value.url.startswith('https://www.lemonde.fr'))
    np.value.close()
    check('lien dangereux écarté au nettoyage', 'href' not in pg.evaluate("rteClean('<div><a href=\"javascript:alert(1)\">x</a></div>')") and 'nlink' in pg.evaluate("rteClean('<div><a href=\"https://a.fr\">x</a></div>')"))
    pg.click('#ne-tools [data-act="aa"]'); pg.wait_for_timeout(100)
    check('bouton « Lien » dans le panneau « Aa »', pg.is_visible('#ne-aa [data-act="ln"]'))
    check('liens : aucune erreur', not errs, errs)
    c.close()

    # 1er déc. : sur iPhone, pincer la photo en plein écran zoome la photo seule, pas toute la page
    c, pg, errs = device(cfg=False)
    pg.goto(URL + '#brouillon'); pg.wait_for_timeout(400)
    pg.click('#fab'); pg.wait_for_timeout(300); pg.keyboard.type('Zoom'); pg.keyboard.press('Enter')
    pg.set_input_files('#att-any', files=[{'name': 'z.png', 'mimeType': 'image/png', 'buffer': __import__('base64').b64decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEJMDKgCxADAH1RA/1o3lYcAAAAAElFTkSuQmCC')}]); pg.wait_for_timeout(800)
    pg.tap('#ne-body img.nimg'); pg.wait_for_timeout(300)
    # le pincement passe par CDP (Chromium seulement) ; dans WebKit on vérifie le reste du plein écran
    if ENGINE == 'chromium':
        cdp = c.new_cdp_session(pg)
        bb = pg.query_selector('#ph-view .pvimg img').bounding_box(); cx = bb['x'] + bb['width'] / 2; cy = bb['y'] + bb['height'] / 2
        T = lambda ty, pts: cdp.send('Input.dispatchTouchEvent', {'type': ty, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
        T('touchStart', [(cx - 30, cy), (cx + 30, cy)])
        for k in range(1, 9): T('touchMove', [(cx - 30 - k * 8, cy), (cx + 30 + k * 8, cy)]); pg.wait_for_timeout(16)
        T('touchEnd', []); pg.wait_for_timeout(300)
        check('pincer la photo : la photo s\'agrandit, la page reste à sa taille', 'scale(' in pg.evaluate("document.querySelector('#ph-view .pvimg img').style.transform") and pg.evaluate('visualViewport.scale') == 1)
    pg.tap('#ph-view [data-act="pv-sizes"]'); pg.wait_for_timeout(150)
    check('plein écran : boutons et tailles tiennent dans la largeur de l\'iPhone', pg.evaluate("[...document.querySelectorAll('#ph-view button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&b.scrollWidth<=b.clientWidth})"))
    check('zoom photo : aucune erreur', not errs, errs)
    c.close()

    # 6 déc. : emploi du temps importé (lien iCal lu par la fonction closer-cours), cours en lecture seule sur le Jour
    COURS_REQ = []; CHG = [False]
    def cours_route(r):
        COURS_REQ.append(json.loads(r.request.post_data or '{}'))
        u = COURS_REQ[-1].get('url', '')
        if 'pasuncal' in u: return r.fulfill(status=422, content_type='application/json', body='{"error":"x"}')
        import datetime as _dt
        from zoneinfo import ZoneInfo
        # même jour que la page (fuseau de Paris), pas celui du serveur de test
        t = _dt.datetime.now(ZoneInfo('Europe/Paris')).date(); d0 = t.isoformat(); d1 = (t + _dt.timedelta(days=1)).isoformat()
        r.fulfill(status=200, content_type='application/json', body=json.dumps({'n': 3, 'cours': [
            {'d': d0, 's': '00:00', 'e': '00:01', 't': 'Accueil matinal'},
            {'d': d0, 's': '23:58', 'e': '23:59', 't': 'Finance <b>', 'l': 'Salle A201'},
            {'d': d1, 's': '14:00' if CHG[0] else '09:00', 'e': '15:30' if CHG[0] else '10:30', 't': 'Marketing', 'l': 'Amphi C' if CHG[0] else ''}]}))
    c, pg, errs = device()
    c.route(SB + '/functions/v1/closer-cours', cours_route)
    pg.evaluate("""()=>{const t=new Date(),z=n=>String(n).padStart(2,'0'),d=t.getFullYear()+'-'+z(t.getMonth()+1)+'-'+z(t.getDate());
      localStorage.setItem('cap-items-v1',JSON.stringify([['a',{kind:'task',title:'Rendre le cas',cat:'Perso',due:d,done:false,created:1}]]));}""")
    pg.reload(); pg.wait_for_timeout(600)
    hero0 = pg.inner_text('#hero .num')
    open_account(pg); pg.wait_for_timeout(300)
    check('Réglages : ligne « Emploi du temps »', pg.is_visible('#sheet [data-act="set-cours"]'))
    pg.click('#sheet [data-act="set-cours"]'); pg.wait_for_timeout(200)
    pg.fill('#sh-cours', 'ftp://nimporte'); pg.press('#sh-cours', 'Enter'); pg.wait_for_timeout(200)
    check('lien qui ne convient pas : message, rien d\'envoyé', 'ne convient pas' in pg.inner_text('#sheet') and not COURS_REQ)
    pg.fill('#sh-cours', 'webcal://ecole.example/edt.ics'); pg.press('#sh-cours', 'Enter'); pg.wait_for_timeout(800)
    check('lien envoyé à la fonction en https, avec le fuseau', COURS_REQ and COURS_REQ[-1]['url'] == 'https://ecole.example/edt.ics' and COURS_REQ[-1].get('tz') == 'Europe/Paris', COURS_REQ)
    check('lien rangé dans les préférences (suit le compte)', pg.evaluate("prefs().cours") == 'https://ecole.example/edt.ics')
    check('fiche : nombre de cours à venir et heure de mise à jour', 'mis à jour' in pg.inner_text('#sheet'))
    pg.click('#sheet [data-act="cours-rap"][data-v="10"]'); pg.wait_for_timeout(200)
    check('rappel avant chaque cours : réglage rangé dans les préférences', pg.evaluate("prefs().coursRap") == 10 and pg.get_attribute('#sheet [data-act="cours-rap"][data-v="10"]', 'aria-checked') == 'true')
    pg.click('#sheet [data-act="ac-open"]'); pg.wait_for_timeout(200); pg.click('#sheet [data-act="close-sheet"]'); pg.wait_for_timeout(450)
    jour = pg.inner_text('#l-jour')
    check('Jour : bloc « Cours » avec heure, titre et salle', 'Cours' in pg.eval_on_selector_all('#l-jour .sh h2', 'e=>e.map(x=>x.textContent)') and '23:58' in jour and 'Salle A201' in jour)
    check('titre de cours échappé (pas de HTML injecté)', 'Finance <b>' in jour and not pg.query_selector('#l-jour .crow b'))
    check('cours déjà passé grisé, compteur « 1 sur 2 »', pg.eval_on_selector_all('#l-jour .crow', 'e=>e.map(x=>x.classList.contains("past"))') == [True, False] and '1 sur 2' in jour)
    check('les cours ne changent pas la carte noire', pg.inner_text('#hero .num') == hero0)
    check('les tâches restent sous les cours', pg.query_selector('#l-jour .row:not(.crow)') is not None)
    pg.click('#week .day >> nth=8'); pg.wait_for_timeout(300)
    check('demain : ses cours', 'Marketing' in pg.inner_text('#l-jour') and '10:30' in pg.inner_text('#l-jour'))
    pg.reload(); pg.wait_for_timeout(700)
    check('après rechargement : cours gardés, pas de nouvelle lecture (moins de 6 h)', len(COURS_REQ) == 1 and 'Salle A201' in pg.inner_text('#l-jour'))
    # Jour › « Emploi du temps » : les cours seuls, sans les tâches
    check('sélecteur « Ma journée / Emploi du temps » en haut du Jour', pg.is_visible('#jseg [data-v="edt"]') and pg.get_attribute('#jseg [data-v="jour"]', 'aria-checked') == 'true')
    pg.click('#jseg [data-v="edt"]'); pg.wait_for_timeout(300)
    jour = pg.inner_text('#l-jour')
    check('vue emploi du temps : les cours, pas les tâches', 'Salle A201' in jour and not pg.query_selector('#l-jour .row:not(.crow):not(.cgap)'), jour)
    check('vue emploi du temps : la carte noire compte les cours', 'cours' in pg.inner_text('#hero'))
    check('vue emploi du temps : points des cours sur la bande des jours', pg.eval_on_selector_all('#week .ct i', 'e=>e.length') >= 2)
    pg.click('#jseg [data-v="jour"]'); pg.wait_for_timeout(300)
    check('retour à « Ma journée » : tâches revenues', pg.query_selector('#l-jour .row:not(.crow)') is not None)
    # toucher un cours : sa fiche, puis « Ajouter un devoir pour ce cours » (matière = nom du cours)
    pg.click('#week .day >> nth=8'); pg.wait_for_timeout(250)
    pg.click('#l-jour [data-act="cours-info"]'); pg.wait_for_timeout(350)
    check('fiche d\'un cours : nom, horaires, bouton devoir', 'Marketing' in pg.inner_text('#sheet') and '09:00' in pg.inner_text('#sheet') and pg.is_visible('#sheet [data-act="cours-hw"]'))
    pg.click('#sheet [data-act="cours-hw"]'); pg.wait_for_timeout(300)
    check('devoir pré-rempli : matière du cours', pg.input_value('#sh-subj') == 'Marketing')
    pg.fill('#sh-title', 'Lire le chapitre 4'); pg.press('#sh-title', 'Enter'); pg.wait_for_timeout(400)
    check('devoir enregistré avec la matière', pg.evaluate("[...state.items.values()].some(d=>d.cat==='Devoir'&&d.subject==='Marketing'&&d.title.indexOf('chapitre 4')>=0)"))
    if pg.evaluate("document.body.classList.contains('sheet-open')"): pg.click('#sheet [data-act="close-sheet"]'); pg.wait_for_timeout(400)
    # le cours change d'horaire et de salle : repéré à la lecture suivante
    CHG[0] = True; pg.evaluate("coursRefresh(true)"); pg.wait_for_timeout(700)
    check('cours modifié : annoncé et marqué « Modifié »', 'Emploi du temps' in pg.inner_text('#toast') and 'MODIFIÉ' in pg.inner_text('#l-jour').upper() and '14:00' in pg.inner_text('#l-jour'), pg.inner_text('#toast'))
    pg.click('#l-jour [data-act="cours-info"]'); pg.wait_for_timeout(350)
    check('fiche du cours modifié : l\'ancien horaire', 'Avant : 09:00' in pg.inner_text('#sheet'))
    pg.click('#sheet [data-act="close-sheet"]'); pg.wait_for_timeout(400)
    CHG[0] = False; pg.evaluate("coursRefresh(true)"); pg.wait_for_timeout(700)
    check('revenu à l\'horaire d\'origine : plus de marque', 'MODIFIÉ' not in pg.inner_text('#l-jour').upper())
    pg.click('#week .day >> nth=7'); pg.wait_for_timeout(250)
    open_account(pg); pg.click('#sheet [data-act="set-cours"]'); pg.wait_for_timeout(200)
    pg.fill('#sh-cours', 'https://ecole.example/pasuncal'); pg.press('#sh-cours', 'Enter'); pg.wait_for_timeout(700)
    check('lien qui ne donne pas un calendrier : message clair', 'pas un calendrier' in pg.inner_text('#sheet'))
    pg.click('#sheet [data-act="cours-off"]'); pg.wait_for_timeout(300)
    check('« Retirer » : plus de lien ni de cours', pg.evaluate("prefs().cours===undefined&&coursFor(today()).length===0"))
    pg.click('#sheet [data-act="ac-open"]'); pg.wait_for_timeout(200); pg.click('#sheet [data-act="close-sheet"]'); pg.wait_for_timeout(450)
    pg.click('#jseg [data-v="edt"]'); pg.wait_for_timeout(300)
    check('sans lien : la vue explique et propose l\'ajout', 'Ajoute ton emploi du temps' in pg.inner_text('#l-jour'))
    pg.click('#l-jour [data-act="cours-open"]'); pg.wait_for_timeout(300)
    pg.fill('#sh-cours', 'https://ecole.example/edt.ics'); pg.press('#sh-cours', 'Enter'); pg.wait_for_timeout(800)
    check('ajout depuis le Jour : fiche fermée, cours affichés dans la vue', not pg.evaluate("document.body.classList.contains('sheet-open')") and 'Salle A201' in pg.inner_text('#l-jour'))
    check('emploi du temps : aucune erreur', not errs, errs)
    c.close()

    # 7 quater ter. Brouillon sur ordinateur : « Faire le tri » (cocher puis supprimer, avec « Annuler ») ; plus de corbeille au survol
    c, pg, errs = device(cfg=False, desktop=True)
    pg.evaluate("""()=>{[['a','Copie 1'],['b','Copie 2'],['k','À garder']].forEach(([i,t],n)=>state.items.set(i,{kind:'note',title:t,text:'x',folder:'',pinned:false,created:1,updated:Date.now()-n*1000}));persistLocal();location.hash='#brouillon';}""")
    pg.wait_for_timeout(400)
    pg.hover('#l-notes .nrow[data-id="a"]')
    check('ordinateur : plus de corbeille au survol', not pg.query_selector('#l-notes .ndel'))
    check('ordinateur : bouton « Faire le tri »', pg.is_visible('#nb-tri') and pg.inner_text('#nb-tri') == 'Faire le tri')
    pg.click('#nb-tri'); pg.wait_for_timeout(200)
    check('mode tri : cases à cocher, barre en bas, « Supprimer » grisé', len(pg.query_selector_all('#l-notes .npick')) == 3 and pg.is_visible('#nb-tribar') and pg.is_disabled('#nb-tribar .tb-del'))
    pg.click('#l-notes .nrow[data-id="a"]'); pg.click('#l-notes .nrow[data-id="b"]'); pg.wait_for_timeout(150)
    check('cliquer une note la coche au lieu de l\'ouvrir', not pg.evaluate("state.noteOpen") and pg.get_attribute('#l-notes .nrow[data-id="a"]', 'aria-checked') == 'true' and 'Supprimer (2)' in pg.inner_text('#nb-tribar'))
    pg.click('#nb-tribar .tb-del'); pg.wait_for_timeout(300)
    check('« Supprimer (2) » : les 2 notes partent, la 3e reste', not pg.evaluate("state.items.has('a')||state.items.has('b')") and pg.evaluate("state.items.has('k')") and '2 notes supprimées' in pg.inner_text('#toast'))
    pg.click('#toast [data-act="undo"]'); pg.wait_for_timeout(300)
    check('« Annuler » remet les 2 notes', pg.evaluate("state.items.has('a')&&state.items.has('b')"))
    pg.click('#nb-tribar .tb-all'); pg.wait_for_timeout(150)
    check('« Tout sélectionner »', 'Supprimer (3)' in pg.inner_text('#nb-tribar'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    check('Échap quitte le tri sans rien supprimer', pg.is_hidden('#nb-tribar') and len(pg.query_selector_all('#l-notes .npick')) == 0 and pg.evaluate("state.items.has('k')"))
    pg.click('#nb-tri'); pg.click('#l-notes .nrow[data-id="k"]'); pg.keyboard.press('Backspace'); pg.wait_for_timeout(300)
    check('touche Effacer : supprime la sélection', not pg.evaluate("state.items.has('k')"))
    pg.evaluate("location.hash='#jour'"); pg.wait_for_timeout(300)
    check('changer d\'onglet ferme le tri', not pg.evaluate("state.ntri") and pg.is_visible('nav.tabs'))
    check('tri : aucune erreur', not errs)
    c.close()

    # 7 quater bis. Brouillon : texte enrichi (gras, italique, souligné, barré, surligné), raccourcis, ancienne version
    c, pg, errs = device(cfg=False)
    pg.goto(URL + '#brouillon'); pg.wait_for_timeout(400)
    pg.click('#fab'); pg.wait_for_timeout(350)
    pg.keyboard.type('Cours'); pg.keyboard.press('Enter')
    pg.keyboard.type('Le bilan comptable\nActif et passif')
    def sel_word(w):
        pg.evaluate("(w=>{const t=document.getElementById('ne-body');t.focus();const i=rteText(t).indexOf(w);rteSelect(t,i,i+w.length);})", w)
    def note():
        return pg.evaluate("(()=>{const d=state.items.get(state.noteOpen);return {text:d.text,html:d.html||'',hk:d.hk}})()")
    check('en-tête de la note : épingle, « Aa » et « + » (plus de poubelle), panneau fermé', pg.eval_on_selector_all('.ne-top button.icon', 'e=>e.map(x=>x.dataset.act)') == ['note-pin', 'aa', 'att-pick'] and pg.is_hidden('#ne-aa'))
    pg.click('#ne-tools [data-act="aa"]'); pg.wait_for_timeout(150)
    check('« Aa » ouvre le panneau : gras, italique, souligné, barré, 5 couleurs et « sans »', pg.is_visible('#ne-aa [data-v="bold"]') and len(pg.query_selector_all('#ne-aa .hlc')) == 6 and pg.evaluate("document.activeElement.id") == 'ne-body')
    sel_word('bilan'); pg.click('#ne-aa [data-v="bold"]'); pg.wait_for_timeout(150)
    check('bouton Gras : mot en gras, enregistré', '<b>bilan</b>' in note()['html'] and pg.get_attribute('#ne-aa [data-v="bold"]', 'aria-pressed') == 'true')
    sel_word('comptable'); pg.keyboard.press('Control+i'); pg.wait_for_timeout(150)
    check('Ctrl+I : italique', '<i>comptable</i>' in note()['html'])
    sel_word('Actif'); pg.keyboard.press('Control+u'); pg.wait_for_timeout(150)
    check('Ctrl+U : souligné', '<u>Actif</u>' in note()['html'])
    sel_word('passif'); pg.keyboard.press('Control+Shift+x'); pg.wait_for_timeout(150)
    check('Ctrl+Maj+X : barré', '<s>passif</s>' in note()['html'])
    sel_word('Le'); pg.click('#hl-pop [data-v="g"]'); pg.wait_for_timeout(150)
    h = note()['html']
    check('surligné en vert, palette fermée', 'class="hl-g"' in h and 'Le</span>' in h)
    sel_word('Le'); pg.keyboard.press('Control+Shift+h'); pg.wait_for_timeout(150)
    check('Ctrl+Maj+H sur un passage surligné : surlignage enlevé', 'hl-' not in note()['html'])
    pg.keyboard.press('Control+Shift+h'); pg.wait_for_timeout(150)
    check('Ctrl+Maj+H : surligné en jaune', 'class="hl-y"' in note()['html'])
    # sélectionner / désélectionner une couleur facilement (28 nov.)
    PR = "[...document.querySelectorAll('#ne-aa .hlc')].filter(x=>x.getAttribute('aria-pressed')==='true').map(x=>x.dataset.v).join(',')"
    sel_word('Le'); pg.wait_for_timeout(100)
    check('mot surligné sélectionné : sa couleur est montrée active', pg.evaluate(PR) == 'y')
    pg.click('#hl-pop [data-v="y"]'); pg.wait_for_timeout(150)
    check('toucher la couleur déjà active l\'enlève', 'hl-' not in note()['html'] and pg.evaluate(PR) == '')
    sel_word('comptable'); pg.click('#hl-pop [data-v="b"]'); pg.wait_for_timeout(150)
    sel_word('pta'); pg.click('#hl-pop .hlc.none'); pg.wait_for_timeout(150)
    hb = pg.evaluate("[...document.querySelectorAll('#ne-body .hl-b')].map(x=>x.textContent).join('|')")
    check('« × » sur un bout d\'un passage surligné : seul ce bout perd sa couleur', hb == 'com|ble' and 'comptable' in note()['text'], hb)
    sel_word('comptable'); pg.click('#hl-pop .hlc.none'); pg.wait_for_timeout(150)
    check('« × » sur tout le passage : plus de surlignage', 'hl-' not in note()['html'])
    pg.evaluate("(()=>{const t=document.getElementById('ne-body');const n=rteText(t).length;rteSelect(t,n,n);})()"); pg.wait_for_timeout(100)
    pg.click('#hl-pop [data-v="g"]'); pg.wait_for_timeout(120)
    check('curseur seul : la couleur choisie pour la suite s\'affiche active', pg.evaluate(PR) == 'g')
    pg.click('#hl-pop [data-v="g"]'); pg.wait_for_timeout(120)
    check('curseur seul : la toucher à nouveau l\'annule', pg.evaluate(PR) == '')
    sel_word('Le'); pg.click('#hl-pop [data-v="y"]'); pg.wait_for_timeout(150)
    check('re-surligné en jaune', 'class="hl-y"' in note()['html'] and pg.evaluate(PR) == 'y')
    pg.evaluate("(()=>{const t=document.getElementById('ne-body');rteSelect(t,3,3);})()"); pg.wait_for_timeout(100)
    pg.click('#ne-tools [data-act="aa"]'); pg.wait_for_timeout(100)
    check('« Aa » referme le panneau, les boutons restent', pg.is_hidden('#ne-aa') and pg.is_visible('#ne-tools [data-act="aa"]'))
    n = note()
    check('le texte brut reste propre (recherche, aperçu, tâches)', n['text'] == 'Le bilan comptable\nActif et passif' and n['hk'] == pg.evaluate("hsh(%s)" % json.dumps(n['text'])))
    # rouvrir : la mise en forme revient
    pg.click('[data-act="note-close"]'); pg.wait_for_timeout(350)
    pg.click('#l-notes .nrow'); pg.wait_for_timeout(350)
    check('note rouverte : gras, italique, souligné, barré, surligné affichés', pg.evaluate("(()=>{const b=document.getElementById('ne-body');return !!(b.querySelector('b')&&b.querySelector('i')&&b.querySelector('u')&&b.querySelector('s')&&b.querySelector('span[class^=hl-]'))})()"))
    # coller : texte seul ; contenu dangereux nettoyé
    check('nettoyage : script, image et styles inconnus retirés', pg.evaluate("rteClean('<div onclick=\"x()\">a<script>alert(1)</script><img src=x onerror=y><span style=\"color:red;background-color:#123456\">b</span><strong>c</strong></div>')") == '<div>ab<b>c</b></div>')
    # ancienne version de Closer sur un autre appareil : le texte a changé, la mise en forme périmée est ignorée
    pg.evaluate("(()=>{const id=state.noteOpen,d=get(id);d.text='Texte modifié ailleurs';state.items.set(id,d);persistLocal();document.getElementById('nb-ed').dataset.id='';document.activeElement.blur();render();})()")
    pg.wait_for_timeout(200)
    check('texte modifié par une ancienne version : on affiche le texte, sans mise en forme périmée', pg.inner_text('#ne-body').strip() == 'Texte modifié ailleurs' and not pg.query_selector('#ne-body b'))
    pg.evaluate("document.getElementById('ne-body').focus()"); pg.wait_for_timeout(100)
    check('« + » : un seul champ sans filtre (iOS propose Photothèque, Prendre une photo, Choisir les fichiers)', pg.get_attribute('#att-any', 'accept') is None and pg.get_attribute('#att-any', 'multiple') is not None)
    PNG = __import__('base64').b64decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEJMDKgCxADAH1RA/1o3lYcAAAAAElFTkSuQmCC')
    pg.set_input_files('#att-any', files=[{'name': 'tableau.png', 'mimeType': 'image/png', 'buffer': PNG}]); pg.wait_for_timeout(900)
    check('photo ajoutée dans la note, affichée, enregistrée par son identifiant seulement', pg.evaluate("(()=>{const i=document.querySelector('#ne-body img.nimg');return !!(i&&i.src.startsWith('blob:')&&i.naturalWidth>0)})()")
          and '<img' in note()['html'] and 'src=' not in note()['html'])
    pg.set_input_files('#att-any', files=[{'name': 'Cours chapitre 3.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4 test'}]); pg.wait_for_timeout(700)
    check('fichier joint : nom et taille affichés', 'Cours chapitre 3.pdf' in pg.inner_text('#ne-body a.natt') and 'Ko' in pg.inner_text('#ne-body a.natt'))
    check('fichier et photo gardés sur l\'appareil, en attente d\'envoi', pg.evaluate("phQ().length") == 2 and pg.evaluate("phGet(phQ()[1]).then(r=>!!r&&r.name==='Cours chapitre 3.pdf')"))
    pg.click('[data-act="note-close"]'); pg.wait_for_timeout(350); pg.click('#l-notes .nrow'); pg.wait_for_timeout(700)
    check('note rouverte : la photo et le fichier reviennent', pg.evaluate("(()=>{const i=document.querySelector('#ne-body img.nimg');return !!(i&&i.src.startsWith('blob:'))})()") and pg.is_visible('#ne-body a.natt'))
    # note avec seulement une photo : gardée (bug du 25 nov. : supprimée comme « vide » à la fermeture)
    pg.click('[data-act="note-close"]'); pg.wait_for_timeout(300)
    pg.click('#fab'); pg.wait_for_timeout(300); pg.evaluate("document.getElementById('ne-body').focus()")
    pg.set_input_files('#att-any', files=[{'name': 'seule.png', 'mimeType': 'image/png', 'buffer': PNG}]); pg.wait_for_timeout(800)
    pg.click('[data-act="note-close"]'); pg.wait_for_timeout(400)
    check('note avec seulement une photo : gardée, « 1 photo » dans la liste', '1 photo' in pg.inner_text('#l-notes'))
    # 11 déc. : photo insérée au curseur (pas tout en bas), deux photos côte à côte
    def shape():
        return pg.evaluate("document.getElementById('ne-body').innerHTML.replace(/ (src|data-p|alt|class|style|contenteditable)=\"[^\"]*\"/g,'').replace(/<span><\\/span>/g,'')")
    def caret(w, o):
        pg.evaluate("([w,o])=>{const t=document.getElementById('ne-body');t.focus();const i=rteText(t).indexOf(w)+o;rteSelect(t,i,i);}", [w, o]); pg.wait_for_timeout(80)
    def add_photo(n):
        with pg.expect_file_chooser() as fc: pg.tap('#ne-tools [data-act="att-pick"]')
        fc.value.set_files(files=[{'name': n, 'mimeType': 'image/png', 'buffer': PNG}]); pg.wait_for_timeout(800)
    pg.click('#fab'); pg.wait_for_timeout(300); pg.keyboard.type('Photos'); pg.keyboard.press('Enter')
    pg.keyboard.type('Ligne un'); pg.keyboard.press('Enter'); pg.keyboard.type('Ligne deux'); pg.keyboard.press('Enter'); pg.keyboard.type('Ligne trois')
    caret('Ligne deux', 10); add_photo('p1.png')
    check('photo ajoutée au curseur (fin de « Ligne deux »), une ligne vide dessous pour écrire', shape().endswith('<div>Ligne deux</div><div><img></div><div><br></div><div>Ligne trois</div>'), shape())
    caret('Ligne un', 3); add_photo('p2.png')
    check('photo au milieu d\'une ligne : la ligne est coupée, la photo entre les deux', shape().startswith('Lig<div><img></div><div><br></div><div>ne un</div>'), shape())
    pg.evaluate("phSetW(document.querySelectorAll('#ne-body img.nimg')[1],50)")
    caret('Ligne trois', 0); pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(80)
    add_photo('p3.png')
    bx = [pg.query_selector_all('#ne-body img.nimg')[i].bounding_box() for i in (1, 2)]
    check('photo « Moyenne » + nouvelle photo juste dessous : côte à côte sur la même ligne', abs(bx[0]['y'] - bx[1]['y']) < 2 and bx[1]['x'] > bx[0]['x'] + bx[0]['width'] and '<img data-w="50"><img data-w="50">' in shape(), (bx, shape()))
    pg.click('#ne-body img.nimg >> nth=2'); pg.wait_for_timeout(300); pg.click('[data-act="pv-sizes"]'); pg.click('[data-act="pv-alone"]'); pg.wait_for_timeout(300)
    bx = [pg.query_selector_all('#ne-body img.nimg')[i].bounding_box() for i in (1, 2)]
    check('« Seule sur sa ligne » : la photo repasse dessous', bx[1]['y'] > bx[0]['y'] + bx[0]['height'] - 1)
    pg.click('#ne-body img.nimg >> nth=2'); pg.wait_for_timeout(300); pg.click('[data-act="pv-sizes"]'); pg.click('[data-act="pv-pair"]'); pg.wait_for_timeout(300)
    bx = [pg.query_selector_all('#ne-body img.nimg')[i].bounding_box() for i in (1, 2)]
    check('« Côte à côte » : les deux photos sur une ligne, enregistré', abs(bx[0]['y'] - bx[1]['y']) < 2 and note()['html'].count('<img') == 3)
    check('lignes rangées par erreur dans le bloc d\'une photo : remises après elle', pg.evaluate("rteClean('<b>A</b><div><img class=\"nimg\" data-p=\"abcdef12\"><div>L1</div><div>L2</div></div>')") == '<b>A</b><div><img data-p="abcdef12" class="nimg" alt=""></div><div>L1</div><div>L2</div>')
    # 11 déc. (suite) : légende, plusieurs photos d'un coup, recadrer, déplacer par appui long
    pg.click('#ne-body img.nimg >> nth=0'); pg.wait_for_timeout(300)
    check('plein écran épuré : Fermer, Supprimer en haut ; Taille, Recadrer, Légende en bas', pg.is_visible('#ph-view .pvtop [data-act="pv-close"]') and pg.is_visible('#ph-view .pvtop [data-act="pv-del"]') and pg.eval_on_selector_all('#ph-view .pvtools button', 'e=>e.map(x=>x.textContent)') == ['Taille', 'Recadrer', 'Légende'])
    pg.click('#ph-view [data-act="pv-caps"]'); pg.wait_for_timeout(150)
    pg.fill('#pv-cap-in', 'Schéma du cours'); pg.press('#pv-cap-in', 'Enter'); pg.wait_for_timeout(300)
    check('légende : affichée sous la photo, enregistrée dans la photo, hors du texte de la note', pg.inner_text('#ne-body .ncap') == 'Schéma du cours' and 'data-c="Schéma du cours"' in note()['html'] and 'Schéma' not in note()['text'] and 'ncap' not in note()['html'])
    pg.click('#ne-body .ncap'); pg.wait_for_timeout(300)
    check('toucher la légende : la modifier', pg.is_visible('#pv-cap-in') and pg.input_value('#pv-cap-in') == 'Schéma du cours')
    pg.fill('#pv-cap-in', ''); pg.press('#pv-cap-in', 'Enter'); pg.wait_for_timeout(300)
    check('légende vidée : retirée', not pg.query_selector('#ne-body .ncap:not(:empty)') and 'data-c' not in note()['html'])
    caret('Ligne trois', 11)
    n0 = len(pg.query_selector_all('#ne-body img.nimg'))
    with pg.expect_file_chooser() as fc: pg.tap('#ne-tools [data-act="att-pick"]')
    fc.value.set_files(files=[{'name': 'm1.png', 'mimeType': 'image/png', 'buffer': PNG}, {'name': 'm2.png', 'mimeType': 'image/png', 'buffer': PNG}]); pg.wait_for_timeout(1200)
    ims = pg.query_selector_all('#ne-body img.nimg'); bx = [ims[-2].bounding_box(), ims[-1].bounding_box()]
    check('deux photos choisies d\'un coup : côte à côte sur une ligne', len(ims) == n0 + 2 and abs(bx[0]['y'] - bx[1]['y']) < 2 and bx[1]['x'] > bx[0]['x'])
    # recadrer : une photo 400 × 300, coin bas droit tiré jusqu'au milieu, puis pivoter
    pg.evaluate("""()=>new Promise(ok=>{const c=document.createElement('canvas');c.width=400;c.height=300;const x=c.getContext('2d');x.fillStyle='#c33';x.fillRect(0,0,400,300);c.toBlob(b=>{phAdd([new File([b],'grande.png',{type:'image/png'})],'img');setTimeout(ok,900);},'image/png');})""")
    big = pg.query_selector_all('#ne-body img.nimg')[-1]; old_id = big.get_attribute('data-p')
    big.click(); pg.wait_for_timeout(300); pg.click('#ph-view [data-act="pv-crop"]'); pg.wait_for_timeout(400)
    cb = pg.query_selector('#ph-crop canvas').bounding_box(); hb = pg.query_selector('#ph-crop .crh.br').bounding_box()
    pg.mouse.move(hb['x'] + hb['width'] - 6, hb['y'] + hb['height'] - 6); pg.mouse.down()
    pg.mouse.move(cb['x'] + cb['width'] / 2, cb['y'] + cb['height'] / 2, steps=5); pg.mouse.up()
    pg.click('#ph-crop [data-cr="ok"]'); pg.wait_for_timeout(1000)
    big = pg.query_selector_all('#ne-body img.nimg')[-1]
    dims = pg.evaluate("(i=>[i.naturalWidth,i.naturalHeight])", big)
    check('recadrer : nouvelle photo à la moitié, gardée pour l\'envoi, ancienne remplacée', big.get_attribute('data-p') != old_id and abs(dims[0] - 200) <= 4 and abs(dims[1] - 150) <= 4 and big.get_attribute('data-p') in pg.evaluate("phQ()"), dims)
    big.click(); pg.wait_for_timeout(300); pg.click('#ph-view [data-act="pv-crop"]'); pg.wait_for_timeout(400)
    pg.click('#ph-crop [data-cr="rot"]'); pg.wait_for_timeout(100); pg.click('#ph-crop [data-cr="ok"]'); pg.wait_for_timeout(1000)
    dims = pg.evaluate("(i=>[i.naturalWidth,i.naturalHeight])", pg.query_selector_all('#ne-body img.nimg')[-1])
    check('pivoter : la photo tourne d\'un quart de tour', abs(dims[0] - 150) <= 4 and abs(dims[1] - 200) <= 4, dims)
    # déplacer : appui long sur la première photo, puis glisser tout en bas
    first = pg.query_selector('#ne-body img.nimg'); fid = first.get_attribute('data-p'); first.scroll_into_view_if_needed(); pg.wait_for_timeout(300); fb = first.bounding_box()
    tc = Touch(c, pg); sx, sy = fb['x'] + fb['width'] / 2, fb['y'] + min(fb['height'] / 2, 20)
    tc.send('touchStart', [{'x': sx, 'y': sy}]); pg.wait_for_timeout(600)
    check('appui long sur une photo : elle se soulève', pg.query_selector('#ph-ghost') is not None and pg.query_selector('#ph-drop') is not None)
    lb = pg.evaluate("(()=>{const r=document.getElementById('ne-body').getBoundingClientRect();return [r.bottom,innerHeight]})()")
    ty = min(lb[0] + 20, lb[1] - 100)
    for k in range(1, 6): tc.send('touchMove', [{'x': sx, 'y': sy + (ty - sy) * k / 5}]); pg.wait_for_timeout(30)
    pg.evaluate("phMv&&phMvAt(phMv.x,99999)")
    tc.send('touchEnd', []); pg.wait_for_timeout(400)
    last = pg.query_selector_all('#ne-body img.nimg')[-1].get_attribute('data-p')
    check('glisser puis lâcher : la photo change de place, enregistré, pas de plein écran', last == fid and not pg.query_selector('#ph-view') and not pg.query_selector('#ph-ghost') and __import__('re').findall(r'data-p="([^"]+)"', note()['html'])[-1] == fid)
    pg.click('[data-act="note-close"]'); pg.wait_for_timeout(300)
    # ménage des photos et fichiers que plus aucune note n'utilise (25 nov., .16)
    pg.evaluate("phPut('orphelin',{blob:new Blob(['x']),type:'text/plain',name:'x.txt'})"); pg.wait_for_timeout(200)
    used = pg.evaluate("Object.keys(phRefs())")
    pg.evaluate("phSweep(true,true)"); pg.wait_for_timeout(400)
    keys = pg.evaluate("phKeys()")
    check('ménage de l\'appareil : le fichier orphelin part, ceux des notes restent', 'orphelin' not in keys and len(used) >= 3 and all(k in keys for k in used))
    pg.evaluate("phPut('orphelin2',{blob:new Blob(['x']),type:'text/plain'});lastDeleted={id:'z',data:null}"); pg.wait_for_timeout(200)
    pg.evaluate("phSweep(true,true)"); pg.wait_for_timeout(300)
    check('pas de ménage pendant le délai du « Annuler »', 'orphelin2' in pg.evaluate("phKeys()"))
    pg.evaluate("lastDeleted=null")
    # côté compte : seulement les orphelins de plus d'une heure
    pg.evaluate('''(()=>{const old=new Date(Date.now()-2*3600e3).toISOString(),now=new Date().toISOString(),u=Object.keys(phRefs())[0];
      window.__rm=[];window.__SB0=SB;window.__SU0=SU;SU={id:'u1'};
      SB=Object.assign({},SB||{},{storage:{from:()=>({list:async()=>({data:[{name:u,id:'1',created_at:old},{name:'vieux',id:'2',created_at:old},{name:'recent',id:'3',created_at:now},{name:'dossier',id:null}],error:null}),
        remove:async(p)=>{window.__rm.push(...p);return {error:null};}})}});})()''')
    pg.evaluate("phSweep(true)"); pg.wait_for_timeout(400)
    check('ménage du compte : seul l\'orphelin de plus d\'une heure est supprimé', pg.evaluate("window.__rm") == ['u1/vieux'])
    pg.evaluate("window.__rm=[];phWipeAccount()"); pg.wait_for_timeout(300)
    check('suppression du compte : tout son dossier de photos part', sorted(pg.evaluate("window.__rm")) == sorted(['u1/' + pg.evaluate("Object.keys(phRefs())[0]"), 'u1/vieux', 'u1/recent']))
    pg.evaluate("SB=window.__SB0;SU=window.__SU0")
    # iPhone : pendant l'écriture, la page est bloquée et seul l'éditeur défile
    pg.evaluate("window.__CLOSER_LOCK=1"); pg.click('#l-notes .nrow'); pg.wait_for_timeout(500)
    check('note ouverte (iPhone) : page bloquée, éditeur en cadre fixe qui défile seul',
          pg.evaluate("document.documentElement.classList.contains('ne-lock')&&getComputedStyle(document.getElementById('nb-ed')).position==='fixed'&&getComputedStyle(document.getElementById('nb-ed')).overflowY==='auto'"))
    pg.evaluate("(()=>{const b=document.getElementById('ne-body');b.innerHTML=Array(60).fill('<div>ligne</div>').join('');})()")
    pg.evaluate("document.getElementById('nb-ed').scrollTop=600"); pg.wait_for_timeout(100)
    check('… l\'en-tête reste en haut quand on fait défiler la note', pg.evaluate("Math.abs(document.querySelector('#nb-ed .ne-top').getBoundingClientRect().top)<=1") and pg.evaluate("window.scrollY") == 0)
    pg.evaluate("document.getElementById('ne-body').innerHTML=''")
    pg.click('[data-act="note-close"]'); pg.wait_for_timeout(300)
    check('note fermée : la page redéfile normalement', not pg.evaluate("document.documentElement.classList.contains('ne-lock')"))
    pg.evaluate("delete window.__CLOSER_LOCK")
    check('texte enrichi : aucune erreur', not errs)
    c.close()

    # 7 quinquies. Brouillon de fiche : fermée par erreur, la tâche est gardée ; effet à l'enregistrement
    c, pg, errs = device(cfg=False)
    pg.click('#fab'); pg.wait_for_timeout(300)
    pg.fill('#sh-title', 'Réviser le chapitre 5')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    check('fermée sans enregistrer : message « Brouillon gardé »', 'Brouillon gardé' in pg.inner_text('#toast'))
    pg.click('#fab'); pg.wait_for_timeout(300)
    check('+ reprend le brouillon, avec le bandeau', pg.input_value('#sh-title') == 'Réviser le chapitre 5' and pg.is_visible('#sh-restored'))
    pg.fill('#sh-title', 'Réviser le chapitre 5 et 6'); pg.wait_for_timeout(600)
    pg.reload(); pg.wait_for_timeout(600)
    pg.click('#fab'); pg.wait_for_timeout(300)
    check('appli fermée pendant la saisie : brouillon retrouvé', pg.input_value('#sh-title') == 'Réviser le chapitre 5 et 6')
    pg.click('[data-act="draft-clear"]'); pg.wait_for_timeout(200)
    check('« Effacer » vide la fiche', pg.input_value('#sh-title') == '' and not pg.query_selector('#sh-restored'))
    pg.fill('#sh-title', 'Appeler la banque'); pg.press('#sh-title', 'Enter'); pg.wait_for_timeout(300)
    check('enregistrement : coche animée « Tâche ajoutée »', 'ok' in pg.get_attribute('#toast', 'class') and 'Tâche ajoutée' in pg.inner_text('#toast'))
    check('enregistrement : la nouvelle ligne s\'illumine', pg.query_selector('#v-jour .flash') is not None)
    check('après enregistrement, plus de brouillon', pg.evaluate("localStorage.getItem('closer-draft')") is None)
    pg.click('#fab'); pg.wait_for_timeout(300)
    check('+ suivant : fiche vide', pg.input_value('#sh-title') == '')
    check('brouillon et effet : aucune erreur', not errs, errs)
    c.close()

    # 7 bis. Geste iOS : glisser la fiche vers le bas la ferme ; un petit glissement lent la laisse ouverte
    c, pg, errs = device(cfg=False)
    cdp = Touch(c, pg)
    def swipe(y_from, y_to, steps, pause):
        cdp.send('touchStart', [{'x': 200, 'y': y_from}])
        for i in range(1, steps + 1):
            pg.wait_for_timeout(pause)
            cdp.send('touchMove', [{'x': 200, 'y': y_from + (y_to - y_from) * i / steps}])
        cdp.send('touchEnd', [])
        pg.wait_for_timeout(450)
    pg.click('#ac-btn'); pg.wait_for_timeout(450)
    pg.click('#sheet [data-act="backup"]'); pg.wait_for_timeout(300)
    check('Mes données › Sauvegarde : texte « sans compte »', 'cet appareil uniquement' in pg.inner_text('#sheet'))
    top = pg.evaluate("document.getElementById('sheet').getBoundingClientRect().top")
    swipe(top + 20, top + 60, 10, 40)
    check('petit glissement lent : la fiche reste ouverte', pg.evaluate("document.body.classList.contains('sheet-open')"))
    check('la fiche revient en place', pg.evaluate("getComputedStyle(document.getElementById('sheet')).transform") in ('none', 'matrix(1, 0, 0, 1, 0, 0)'))
    swipe(top + 20, top + 140, 4, 16)
    check('glissement rapide vers le bas : la fiche se ferme', not pg.evaluate("document.body.classList.contains('sheet-open')"))
    # un glissement de côté sur la rangée des dates ne doit pas fermer la fiche (vu sur iPhone)
    pg.click('#fab'); pg.wait_for_timeout(400)
    r = pg.evaluate("(()=>{const e=document.querySelector('#sheet [data-act=\"sdate\"]').parentElement.getBoundingClientRect();return [e.left,e.top,e.width,e.height]})()")
    x0, y0 = r[0] + r[2] - 30, r[1] + r[3] / 2
    def swipe2(dx, dy, steps=5, pause=16):
        cdp.send('touchStart', [{'x': x0, 'y': y0}])
        for i in range(1, steps + 1):
            pg.wait_for_timeout(pause)
            cdp.send('touchMove', [{'x': x0 + dx * i / steps, 'y': y0 + dy * i / steps}])
        cdp.send('touchEnd', [])
        pg.wait_for_timeout(450)
    swipe2(-160, 25)
    check('glissement de côté sur les dates : la fiche reste ouverte', pg.evaluate("document.body.classList.contains('sheet-open')"))
    top2 = pg.evaluate("document.getElementById('sheet').getBoundingClientRect().top")
    x0, y0 = 200, top2 + 12
    swipe2(30, 140, 4, 16)
    check('glissement vers le bas sur le haut de la fiche : elle se ferme', not pg.evaluate("document.body.classList.contains('sheet-open')"))
    check('pas de débordement horizontal sur iPhone', pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth"))
    check('aucune erreur pendant les gestes', not errs)
    c.close()

    # 7 decies. Jour : « Sans date, à caser » repliée par défaut ; replier / déplier sur le Jour
    c, pg, errs = device(cfg=False)
    pg.evaluate("""(()=>{const t=today(),add=(id,d)=>state.items.set(id,Object.assign({created:Date.now(),cat:'Perso',done:false,kind:'task'},d));
      add('u1',{title:'Trier les photos',due:''});add('u2',{title:'Lire un livre',due:''});
      add('l1',{title:'Appeler la banque',due:shift(t,-2)});add('t1',{title:'Courses',due:t});
      localStorage.setItem(LS_KEY,JSON.stringify([...state.items]));})()""")
    pg.reload(); pg.wait_for_timeout(600)
    J = '#l-jour [data-act="fold"][data-id="%s"]'
    check('Jour : « Sans date, à caser » repliée par défaut, avec son nombre',
          pg.get_attribute(J % 'jour:undated', 'aria-expanded') == 'false' and pg.inner_text((J % 'jour:undated') + ' .n') == '2' and 'Trier les photos' not in pg.inner_text('#l-jour'))
    check('Jour : « Aujourd\'hui » et « En retard » restent ouverts', 'Courses' in pg.inner_text('#l-jour') and 'Appeler la banque' in pg.inner_text('#l-jour'))
    pg.click(J % 'jour:undated'); pg.wait_for_timeout(250)
    check('toucher le titre déplie « Sans date »', 'Trier les photos' in pg.inner_text('#l-jour') and pg.get_attribute(J % 'jour:undated', 'aria-expanded') == 'true')
    check('le focus reste sur le titre déplié', pg.evaluate("document.activeElement&&document.activeElement.dataset.id==='jour:undated'"))
    pg.click(J % 'jour:late'); pg.wait_for_timeout(250)
    check('replier « En retard » sur le Jour', 'Appeler la banque' not in pg.inner_text('#l-jour'))
    pg.reload(); pg.wait_for_timeout(500)
    check('l\'état replié / déplié est gardé après rechargement', 'Trier les photos' in pg.inner_text('#l-jour') and 'Appeler la banque' not in pg.inner_text('#l-jour'))
    check('aucune erreur (repli du Jour)', not errs)
    c.close()

    # 7 undecies. Fusion de la synchro, cas par cas : on appelle syncOnce() directement avec un faux serveur
    # local = éléments de cet appareil ; known = version vue à la dernière synchro (None = supprimé) ; remote = lignes reçues
    c, pg, errs = device(cfg=False)
    MERGE_JS = """async (a)=>{
      state.items=new Map(Object.entries(a.local));SU={id:'u1'};
      SY={uid:'u1',last:a.last||0,h:{},cf:{},v:a.oldv?undefined:SY_V};
      Object.entries(a.known||{}).forEach(([k,v])=>{SY.h[k]=v===null?'x':(a.oldv?hOld(v):hOf(v));});
      if(a.cf)Object.entries(a.cf).forEach(([k,v])=>{SY.cf[k]=hOf(v);});
      const up=[];let asked=0;
      SB={from(){const b={select(){return b;},gt(){return b;},order(){return b;},
        range(x,z){asked++;return Promise.resolve({data:a.remote.slice(x,z+1),error:null});},
        upsert(rows){if(a.failUp)return Promise.resolve({error:{message:'panne'}});up.push(...rows);return Promise.resolve({error:null});}};return b;}};
      let err=null;try{await syncOnce();}catch(e){err=String(e.message||e);}
      const out={items:Object.fromEntries(state.items),up:up.map(r=>[r.id,r.deleted,r.data&&r.data.title]),last:SY.last,asked,err,
        known:Object.keys(SY.h).length,toast:document.getElementById('toast-txt').textContent};
      SB=null;SU=null;return out;}"""
    def merge(**a):
        a.setdefault('local', {}); a.setdefault('remote', [])
        return pg.evaluate(MERGE_JS, a)
    T = lambda t, **k: dict({'kind': 'task', 'title': t, 'cat': 'Perso', 'due': '', 'done': False, 'created': 1}, **k)
    N = lambda ti, tx: {'kind': 'note', 'title': ti, 'text': tx, 'folder': '', 'pinned': False, 'created': 1, 'updated': 1}
    R = lambda i, d, t=10: {'id': i, 'data': d, 'deleted': d is None, 'updated_at': t}
    v0, vl, vr = T('Courses'), T('Courses ici'), T('Courses ailleurs')
    r = merge(remote=[R('a', vr)])
    check('fusion : un élément créé ailleurs arrive ici, rien à renvoyer', r['items'].get('a', {}).get('title') == 'Courses ailleurs' and r['up'] == [])
    r = merge(local={'a': v0}, known={'a': v0}, remote=[R('a', vr)])
    check('fusion : modifié ailleurs seulement → la version d\'ailleurs remplace', r['items']['a']['title'] == 'Courses ailleurs' and r['up'] == [])
    r = merge(local={'a': v0}, known={'a': v0}, remote=[R('a', None)])
    check('fusion : supprimé ailleurs seulement → supprimé ici', 'a' not in r['items'] and r['up'] == [])
    # bug du 25 nov. : Supabase renvoie les champs dans un autre ordre ; pendant la frappe, ce n'est pas un conflit
    nk = N('Liste', 'Pain'); nk_back = dict(reversed(list(nk.items())))
    r = merge(local={'n': N('Liste', 'Pain et lait')}, known={'n': nk}, remote=[R('n', nk_back)])
    check('fusion : notre propre envoi revenu avec les champs dans un autre ordre → pas de copie « (autre appareil) »',
          len(r['items']) == 1 and r['items']['n']['text'] == 'Pain et lait' and r['up'] == [['n', False, 'Liste']])
    # passage à la nouvelle empreinte : rien n'est dupliqué, ce qui avait changé ici part quand même
    r = merge(oldv=True, local={'n': N('Liste', 'Pain et lait'), 't': v0}, known={'n': nk, 't': v0}, remote=[R('n', nk_back), R('t', dict(reversed(list(v0.items()))))])
    check('mise à jour de Closer : aucune copie créée, la note modifiée ici est renvoyée, la tâche à jour ne l\'est pas',
          len(r['items']) == 2 and r['up'] == [['n', False, 'Liste']])
    r = merge(local={'a': vl}, known={'a': v0}, remote=[R('a', v0)])
    check('fusion : modifié ici seulement → gardé et envoyé', r['items']['a']['title'] == 'Courses ici' and r['up'] == [['a', False, 'Courses ici']])
    r = merge(local={'a': vl}, known={'a': v0}, remote=[R('a', vr)])
    check('fusion : tâche modifiée des deux côtés → la version de cet appareil gagne et part au serveur',
          r['items']['a']['title'] == 'Courses ici' and r['up'] == [['a', False, 'Courses ici']] and len(r['items']) == 1)
    n0, nl, nr = N('Idées', 'a'), N('Idées', 'a ici'), N('Idées', 'a ailleurs')
    r = merge(local={'n': nl}, known={'n': n0}, remote=[R('n', nr)])
    cp = [d for k, d in r['items'].items() if k != 'n']
    check('fusion : note modifiée des deux côtés → les deux versions gardées',
          r['items']['n']['text'] == 'a ici' and len(cp) == 1 and cp[0]['title'] == 'Idées (autre appareil)' and cp[0]['text'] == 'a ailleurs' and 'deux appareils' in r['toast'])
    r = merge(local={'n': nl}, known={'n': n0}, cf={'n': nr}, remote=[R('n', nr)])
    check('fusion : la même version d\'ailleurs ne recrée pas une deuxième copie', len(r['items']) == 1)
    r = merge(local={}, known={'a': v0}, remote=[R('a', vr)])
    check('fusion : supprimé ici, modifié ailleurs → la modification revient', r['items'].get('a', {}).get('title') == 'Courses ailleurs' and r['up'] == [])
    r = merge(local={'a': vl}, known={'a': v0}, remote=[R('a', None)])
    check('fusion : modifié ici, supprimé ailleurs → la modification gagne et repart', r['items']['a']['title'] == 'Courses ici' and r['up'] == [['a', False, 'Courses ici']])
    r = merge(local={}, known={'a': v0}, remote=[])
    check('fusion : supprimé ici → la suppression part au serveur', r['up'] == [['a', True, None]])
    r = merge(local={'a': vl}, remote=[R('a', vr)])
    check('fusion : première synchro, même élément des deux côtés → rien n\'est écrasé ici', r['items']['a']['title'] == 'Courses ici' and r['up'] == [['a', False, 'Courses ici']])
    r = merge(local={'a': v0}, remote=[R('a', v0)])
    check('fusion : déjà identique des deux côtés → rien à renvoyer', r['up'] == [] and r['known'] == 1)
    many = [R('m%04d' % i, T('t%d' % i), 100 + i) for i in range(1203)]
    r = merge(remote=many)
    check('fusion : plus de 500 lignes reçues par paquets (%d demandes)' % r['asked'], len(r['items']) == 1203 and r['asked'] == 3 and r['last'] == 100 + 1202)
    r = merge(local={'a': vl}, known={'a': v0}, remote=[], failUp=True)
    check('fusion : envoi en échec → erreur remontée, l\'élément reste à renvoyer', r['err'] == 'panne' and r['items']['a']['title'] == 'Courses ici' and pg.evaluate("SY.h.a!==hOf(state.items.get('a'))"))
    check('aucune erreur (fusion)', not errs)
    c.close()

    # 7 duodecies. Lot 4 : heures rapides, barre continue, notifications qui ouvrent la tâche, récap du soir
    SEED = """(a)=>{state.items=new Map();const t=today();
      a.forEach(([id,d])=>state.items.set(id,Object.assign({created:Date.now(),cat:'Perso',done:false,kind:'task'},d,
        {due:d.due==='T'?t:d.due==='T+1'?shift(t,1):d.due},d.done?{doneOn:t}:{})));
      localStorage.setItem(LS_KEY,JSON.stringify([...state.items]));}"""
    c, pg, errs = device(cfg=False)
    # n° 5 : heures rapides
    pg.click('#fab'); pg.wait_for_timeout(300)
    pg.click('#sheet [data-act="sheet-more"]'); pg.wait_for_timeout(150)
    check('fiche tâche : 3 heures rapides sous « Rappel à »', pg.eval_on_selector_all('#sheet .tquick .chip', 'n=>n.map(e=>e.textContent)') == ['9 h', '12 h', '18 h'])
    pg.click('#sheet .tquick [data-v="12:00"]'); pg.wait_for_timeout(150)
    check('toucher « 12 h » remplit l\'heure', pg.input_value('#sh-time') == '12:00' and pg.get_attribute('#sheet .tquick [data-v="12:00"]', 'aria-pressed') == 'true')
    check('le focus reste sur l\'heure touchée', pg.evaluate("document.activeElement.dataset.v")=='12:00')
    pg.click('#sheet .tquick [data-v="12:00"]'); pg.wait_for_timeout(150)
    check('retoucher la même heure enlève le rappel', pg.input_value('#sh-time') == '')
    pg.fill('#sh-time', '18:00'); pg.dispatch_event('#sh-time', 'change'); pg.wait_for_timeout(150)
    pg.click('#sheet [data-act="stype"][data-v="daily"]'); pg.wait_for_timeout(200)
    check('heure tapée à la main : la bonne heure rapide s\'allume (habitude aussi)', pg.get_attribute('#sheet .tquick [data-v="18:00"]', 'aria-pressed') == 'true')
    pg.click('#sheet .tquick [data-v="09:00"]'); pg.fill('#sh-title', 'Lire'); pg.press('#sh-title', 'Enter'); pg.wait_for_timeout(300)
    check('l\'heure rapide est enregistrée', pg.evaluate("[...state.items.values()].some(d=>d.title==='lire'||d.title==='Lire'?d.time==='09:00':false)"))
    # n° 11 : barre de la carte noire
    pg.evaluate(SEED, [[f't{i}', {'title': f'Tâche {i}', 'due': 'T', 'done': i < 3}] for i in range(12)])
    pg.reload(); pg.wait_for_timeout(500)
    check('plus de 10 éléments : barre continue au bon niveau', not pg.query_selector('#hero .segs') and pg.evaluate("document.querySelector('#hero .pbar i').style.width") == '25%'
          and pg.get_attribute('#hero .pbar', 'aria-label') == '3 sur 12 faites')
    pg.click('#v-jour [data-act="done"][data-id="t5"], #v-jour .check[data-id="t5"]'); pg.wait_for_timeout(400)
    check('cocher fait avancer la barre continue', pg.evaluate("document.querySelector('#hero .pbar i').style.width") == '33.3%')
    pg.evaluate(SEED, [[f't{i}', {'title': f'Tâche {i}', 'due': 'T', 'done': i < 1}] for i in range(4)])
    pg.reload(); pg.wait_for_timeout(500)
    check('10 éléments ou moins : un segment chacun', pg.eval_on_selector_all('#hero .segs i', 'n=>[n.length,n.filter(e=>e.classList.contains("on")).length]') == [4, 1] and not pg.query_selector('#hero .pbar'))
    # n° 52 : la notification ouvre la tâche ; n° 3 : le récap du soir ouvre demain
    pg.evaluate(SEED, [['a1', {'title': 'Appeler la banque', 'due': 'T', 'time': '09:00'}], ['u1', {'title': 'Trier les photos', 'due': ''}],
                       ['h1', {'kind': 'daily', 'title': 'Muscu', 'time': '18:00'}], ['d1', {'title': 'Dentiste', 'due': 'T+1'}]])
    pg.goto(URL + '#taches'); pg.goto(URL + '#ouvrir/a1'); pg.wait_for_timeout(600)
    check('lien d\'un rappel : Closer s\'ouvre simplement sur le Jour', pg.evaluate("location.hash") == '#jour' and not pg.is_hidden('#v-jour')
          and not pg.evaluate("document.body.classList.contains('sheet-open')") and not pg.query_selector('#v-jour .flash'))
    pg.goto(URL + '#taches'); pg.wait_for_timeout(300)
    pg.evaluate("navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{open:'#ouvrir/h1'}}))"); pg.wait_for_timeout(400)
    check('appli déjà ouverte : le message du service worker ramène sur le Jour', pg.evaluate("location.hash") == '#jour' and not pg.is_hidden('#v-jour')
          and not pg.evaluate("document.body.classList.contains('sheet-open')"))
    pg.evaluate("location.hash='#ouvrir/inconnu'"); pg.wait_for_timeout(300)
    check('lien vers un élément supprimé : rien ne casse, on reste sur le Jour', pg.evaluate("location.hash") == '#jour' and not pg.evaluate("document.body.classList.contains('sheet-open')"))
    pg.evaluate("location.hash='#jour/'+shift(today(),1)"); pg.wait_for_timeout(400)
    check('lien du récap du soir : le Jour s\'ouvre sur demain', pg.evaluate("state.day===shift(today(),1)&&location.hash==='#jour'") and 'Dentiste' in pg.inner_text('#v-jour'))
    check('aucune erreur (lot 4)', not errs)
    c.close()
    # n° 3 : réglage du récap du soir (connecté, notifications activées)
    USERS['soir@test.fr'] = {'pw': 'Motdepasse1', 'id': 'u-soir', 'conf': True}
    c, pg, errs = device()
    pg.evaluate("""()=>{Object.defineProperty(window,'Notification',{value:{permission:'granted',requestPermission:async()=>'granted'},configurable:true});
      if(!window.PushManager)window.PushManager=function(){};localStorage.setItem('closer-push','https://push/test');}""")
    login(pg, 'soir@test.fr', 'Motdepasse1')
    open_account(pg) if not pg.evaluate("document.body.classList.contains('sheet-open')") else None
    pg.wait_for_timeout(300)
    check('Réglages : « Récap du soir » désactivé par défaut', pg.get_attribute('#sheet [data-act="set-evening"][data-v=""]', 'aria-checked') == 'true' and 'Ce qui est prévu demain' in pg.inner_text('#sheet'))
    pg.click('#sheet [data-act="set-evening"][data-v="21:00"]'); pg.wait_for_timeout(300)
    check('choisir 21 h : enregistré sur l\'appareil et envoyé au serveur', pg.get_attribute('#sheet [data-act="set-evening"][data-v="21:00"]', 'aria-checked') == 'true'
          and pg.evaluate("localStorage.getItem('closer-evening')") == '21:00' and pg.evaluate("(window.__upd||[]).some(v=>v.evening==='21:00')"))
    check('le focus reste sur l\'heure choisie', pg.evaluate("document.activeElement.dataset.v") == '21:00')
    check('aucune erreur (récap du soir)', not errs)
    c.close()

    # 7 terdecies. Lot 5 : habitudes « certains jours », grille par semaine, record, objectifs atteints repliés, bilan de la semaine
    c, pg, errs = device(cfg=False)
    T0 = pg.evaluate("today()"); DOW = pg.evaluate("isoDow(today())")
    pg.click('#fab'); pg.wait_for_timeout(300)
    pg.click('#sheet [data-act="stype"][data-v="daily"]'); pg.wait_for_timeout(150)
    pg.click('#sheet [data-act="sfreq"][data-v="-1"]'); pg.wait_for_timeout(150)
    check('« Certains jours » : 7 jours à choisir, lundi, mercredi, vendredi proposés',
          pg.eval_on_selector_all('#sheet .dow', 'n=>n.map(e=>e.getAttribute("aria-pressed")==="true"?e.dataset.v:"").join("")') == '135' and pg.eval_on_selector_all('#sheet .dow', 'n=>n.length') == 7)
    for v in ('1', '3', '5'):
        pg.click('#sheet .dow[data-v="%s"]' % v); pg.wait_for_timeout(80)
    check('aucun jour choisi : la fiche prévient', 'Aucun jour choisi' in pg.inner_text('#sheet'))
    pg.click('#sheet .dow[data-v="%d"]' % DOW); pg.wait_for_timeout(80)
    check('le focus reste sur le jour touché', pg.evaluate("document.activeElement.dataset.v") == str(DOW))
    pg.fill('#sh-title', 'Piscine'); pg.press('#sh-title', 'Enter'); pg.wait_for_timeout(350)
    hid = pg.evaluate("[...state.items].find(([k,d])=>d.title&&d.title.toLowerCase()==='piscine')[0]")
    check('habitude enregistrée avec ses jours', pg.evaluate("JSON.stringify(state.items.get('%s').days)" % hid) == '[%d]' % DOW)
    check('prévue aujourd\'hui : elle est sur le Jour et dans la carte noire', 'Piscine' in pg.inner_text('#v-jour') and '1 habitude' in pg.inner_text('#hero'))
    pg.click('#v-jour [data-act="edit"][data-id="%s"]' % hid); pg.wait_for_timeout(350)
    check('en modification, « Certains jours » et le bon jour sont repris', pg.get_attribute('#sheet [data-act="sfreq"][data-v="-1"]', 'aria-pressed') == 'true'
          and pg.get_attribute('#sheet .dow[data-v="%d"]' % DOW, 'aria-pressed') == 'true')
    other = DOW % 7 + 1
    pg.click('#sheet .dow[data-v="%d"]' % DOW); pg.click('#sheet .dow[data-v="%d"]' % other); pg.click('#sheet [type="submit"], #sheet [data-act="sheet-save"]'); pg.wait_for_timeout(400)
    check('pas prévue aujourd\'hui : absente du Jour et de la carte noire', 'Piscine' not in pg.inner_text('#v-jour') and pg.evaluate("state.items.get('%s').days[0]" % hid) == other)
    # série : un jour prévu sur deux ne casse pas la série
    pg.evaluate("""(t)=>{const a=isoDow(t),b=isoDow(shift(t,-3));state.items.set('hs',{kind:'daily',title:'Lecture',days:[a,b],lastDone:shift(t,-3),streak:2,dones:[shift(t,-10),shift(t,-3)],created:1});
      localStorage.setItem(LS_KEY,JSON.stringify([...state.items]));render();}""", T0)
    check('série gardée entre deux jours prévus', pg.evaluate("streakOf(state.items.get('hs'))") == 2)
    pg.click('#v-jour .check[data-id="hs"]'); pg.wait_for_timeout(300)
    check('cocher prolonge la série : « 3 fois de suite »', pg.evaluate("state.items.get('hs').streak") == 3 and '3 fois de suite' in pg.text_content('#v-jour'))   # text_content : WebKit ne met pas dans innerText les rangées hors écran (content-visibility)
    # grille par semaine et record (n° 22, 26)
    pg.evaluate("""(t)=>{const ws=weekStart(t);state.items=new Map();
      state.items.set('w1',{kind:'weekly',title:'Muscu',target:3,dones:[shift(ws,-14),shift(ws,-7),shift(ws,-6),shift(ws,-5),t],created:1});
      const ds=[];for(let i=12;i<17;i++)ds.push(shift(t,-i));
      state.items.set('d1',{kind:'daily',title:'Méditer',lastDone:shift(t,-12),streak:5,dones:ds,created:1});
      state.items.set('d2',{kind:'daily',title:'Courir',days:[1,3,5],dones:[],created:1});
      localStorage.setItem(LS_KEY,JSON.stringify([...state.items]));}""", T0)
    pg.goto(URL + '#objectifs'); pg.wait_for_timeout(500)
    cells = dict(pg.eval_on_selector_all('#l-habits .hab', 'n=>n.map(h=>[h.querySelector(".title").textContent,[...h.querySelectorAll(".wkc")].map(c=>c.textContent+(c.classList.contains("ok")?"+":"")).join(" ")])'))
    check('grille : une case par semaine, « fait / prévu » (%s)' % cells, cells['Muscu'] == '0/3 1/3 3/3+ 1/3' and cells['Courir'] == '0/3 0/3 0/3 0/3' and cells['Méditer'].count('/7') == 4)
    check('grille lisible par VoiceOver', 'cette semaine : 1 sur 3' in pg.evaluate("[...document.querySelectorAll('#l-habits .wkg')].map(e=>e.getAttribute('aria-label')).join('|')"))
    txt = pg.inner_text('#l-habits')
    check('record visible sur chaque habitude', 'Record : 5 jours' in txt and 'Muscu' in txt and 'Lun. mer. ven.' in txt)
    pg.evaluate("""()=>{const w=state.items.get('w1');w.dones=w.dones.concat([shift(weekStart(today()),-13),shift(weekStart(today()),-12)]);save('w1',w);}""")
    pg.wait_for_timeout(200)
    check('record d\'une habitude hebdomadaire : semaines réussies d\'affilée', 'Record : 2 semaines' in pg.inner_text('#l-habits'))
    # objectifs atteints repliés (n° 23)
    pg.evaluate("""()=>{state.items.set('g1',{kind:'goal',title:'Stage',steps:[],created:1});state.items.set('g2',{kind:'goal',title:'Permis',reached:true,steps:[],created:2});render();}""")
    pg.wait_for_timeout(200)
    fb = '#v-objectifs [data-act="fold"][data-id="obj:reached"]'
    check('objectif atteint rangé dans « Atteints », replié', 'Stage' in pg.inner_text('#l-goals') and 'Permis' not in pg.inner_text('#l-goals')
          and pg.get_attribute(fb, 'aria-expanded') == 'false' and pg.inner_text(fb + ' .n') == '1')
    pg.click(fb); pg.wait_for_timeout(250)
    check('toucher « Atteints » le déplie, le focus reste dessus', 'Permis' in pg.inner_text('#l-goals') and pg.evaluate("document.activeElement.dataset.id") == 'obj:reached')
    # bilan de la semaine (n° 33)
    pg.evaluate("""(t)=>{const ws=weekStart(t);
      state.items.set('k1',{kind:'task',title:'A',done:true,doneOn:t,due:t,cat:'Perso',created:1,goal:'g1'});
      state.items.set('k2',{kind:'task',title:'B',done:true,doneOn:ws,due:ws,cat:'Perso',created:1});
      state.items.set('k3',{kind:'task',title:'C',done:true,doneOn:shift(ws,-2),due:shift(ws,-2),cat:'Perso',created:1});
      state.items.set('k4',{kind:'task',title:'D',done:false,due:shift(t,-9),cat:'Perso',created:1});render();}""", T0)
    rt = pg.inner_text('#v-objectifs #l-recap .rec')
    check('onglet Progrès : nommé ainsi, avec « Ta semaine » en tête', pg.inner_text('#nav [data-tab="objectifs"]') == 'Progrès' and pg.inner_text('#v-objectifs h1') == 'Progrès')
    check('Progrès › « Ta semaine » : tâches faites et comparaison', '2\n' in rt and '+1 par rapport à la semaine dernière' in rt)
    check('« Ta semaine » : habitudes, objectifs, retards', 'Muscu 1/3' in rt and 'Pour tes objectifs' in rt and 'Encore en retard' in rt)
    pg.goto(URL + '#jour'); pg.wait_for_timeout(400)
    check('pas de bilan sur le Jour en semaine', (DOW == 7) == bool(pg.query_selector('#v-jour .rec.onj')))
    SUN = pg.evaluate("shift(today(),7-isoDow(today()))")
    pg.evaluate("(s)=>{window.__realToday=today;today=function(){return s;};state.day=s;render();}", SUN)
    check('le dimanche, le bilan s\'affiche en haut du Jour', pg.is_visible('#v-jour .rec.onj') and 'Ta semaine' in pg.inner_text('#v-jour .rec.onj'))
    pg.click('#v-jour [data-act="recap-off"]'); pg.wait_for_timeout(200)
    check('« Masquer » le retire jusqu\'au dimanche suivant', not pg.query_selector('#v-jour .rec.onj') and pg.evaluate("localStorage.getItem('closer-recap-off')") == SUN)
    pg.evaluate("()=>{today=window.__realToday;state.day=today();render();}")
    check('aucune erreur (lot 5)', not errs)
    c.close()

    # 7 quaterdecies. Closer resté ouvert la nuit : au retour, le Jour passe au nouvel aujourd'hui (piste n° 55)
    c, pg, errs = device(cfg=False)
    pg.evaluate("""()=>{const t=today();state.items=new Map();
      state.items.set('a',{kind:'task',title:'Hier fait',done:true,doneOn:t,due:t,cat:'Perso',created:1});
      state.items.set('b',{kind:'task',title:'Pour demain',done:false,due:shift(t,1),cat:'Perso',created:2});
      localStorage.setItem(LS_KEY,JSON.stringify([...state.items]));}""")
    pg.reload(); pg.wait_for_timeout(500)
    NT = pg.evaluate("shift(today(),1)")
    pg.evaluate("(nt)=>{window.__rt=today;today=function(){return nt;};document.dispatchEvent(new Event('visibilitychange'));}", NT)
    pg.wait_for_timeout(300)
    jt = pg.inner_text('#l-jour')
    check('le lendemain, au retour sur l\'appli : le Jour affiche aujourd\'hui, pas la veille',
          pg.evaluate("state.day") == NT and 'Pour demain' in jt and 'Hier fait' not in jt and 'Prévu, pas encore fait' not in jt)
    check('la bande des jours se recale sur le nouvel aujourd\'hui', pg.get_attribute('#week [data-id="%s"]' % NT, 'aria-pressed') == 'true')
    # on regardait un autre jour : on y reste
    pg.click('#week [data-id="%s"]' % pg.evaluate("shift(today(),2)")); pg.wait_for_timeout(200)
    N2 = pg.evaluate("shift(today(),1)")
    pg.evaluate("(n2)=>{today=function(){return n2;};document.dispatchEvent(new Event('visibilitychange'));}", N2)
    pg.wait_for_timeout(300)
    check('un autre jour choisi dans la bande reste affiché', pg.evaluate("state.day") == pg.evaluate("shift(today(),1)"))
    # minuit pendant que Closer est affiché : redessiné sans toucher à rien (vérification toutes les 30 s)
    pg.evaluate("()=>{state.day=today();render();}")
    N3 = pg.evaluate("shift(today(),1)")
    pg.evaluate("(n3)=>{today=function(){return n3;};}", N3)
    pg.wait_for_timeout(31000)
    check('minuit pendant que Closer est affiché : le Jour passe au lendemain tout seul', pg.evaluate("state.day") == N3)
    pg.evaluate("()=>{today=window.__rt;}")
    check('aucune erreur (passage de minuit)', not errs)
    c.close()

    # 7 quindecies. Lot 6 : date tapée dans le titre (n° 20), « Ajouter et continuer » (n° 21), note d'une tâche (n° 15)
    c, pg, errs = device(cfg=False)
    pg.evaluate("()=>{state.items=new Map();localStorage.setItem(LS_KEY,'[]');}")
    pg.reload(); pg.wait_for_timeout(500)
    def find(title):
        return pg.evaluate("(t)=>{const e=[...state.items.entries()].find(e=>e[1].title===t);return e?e[1]:null}", title)
    # n° 20
    check('parseur : « Faire 2h de sport » n\'est pas une date', pg.evaluate("parseWhen('Faire 2h de sport')") is None)
    check('parseur : « Lire 20 pages » n\'est pas une date', pg.evaluate("parseWhen('Lire 20 pages')") is None)
    check('parseur : « Rdv le 3 décembre 2027 »', pg.evaluate("(r=>[r.due,r.rest])(parseWhen('Rdv le 3 décembre 2027'))") == ['2027-12-03', 'Rdv'])
    check('parseur : une heure seule garde le jour choisi', pg.evaluate("(r=>r.due===shift(today(),3)&&r.time==='18:00'&&r.rest==='Sport')(parseWhen('Sport 18h',null,shift(today(),3)))"))
    check('parseur : « Courses après-demain »', pg.evaluate("(r=>r.due===shift(today(),2)&&r.rest==='Courses')(parseWhen('Courses après-demain'))"))
    pg.click('#fab'); pg.wait_for_timeout(300)
    pg.fill('#sh-title', 'Appeler Marie demain 14h'); pg.wait_for_timeout(100)
    check('fiche : « Prévu demain à 14 h » sous le titre', 'demain à 14 h' in pg.inner_text('#sh-nlp'))
    check('… et la pastille « Demain » s\'allume', pg.get_attribute('#sheet [data-act="sdate"][aria-pressed="true"]', 'data-v') == pg.evaluate("shift(today(),1)"))
    pg.press('#sh-title', 'Enter'); pg.wait_for_timeout(450)
    d = find('Appeler Marie')
    check('enregistrée : titre nettoyé, date demain, rappel 14:00', d is not None and d['due'] == pg.evaluate("shift(today(),1)") and d['time'] == '14:00')
    pg.click('#fab'); pg.wait_for_timeout(300)
    pg.fill('#sh-title', 'Réviser lundi'); pg.wait_for_timeout(100)
    pg.click('#sheet [data-act="nlp-off"]'); pg.wait_for_timeout(100)
    check('« Ignorer » retire l\'aperçu', pg.inner_text('#sh-nlp').strip() == '')
    pg.press('#sh-title', 'Enter'); pg.wait_for_timeout(450)
    check('… et le titre reste tel quel', find('Réviser lundi') is not None)
    # n° 21
    pg.click('#fab'); pg.wait_for_timeout(300)
    pg.fill('#sh-title', 'Acheter du pain')
    pg.click('#sheet [data-act="sheet-again"]'); pg.wait_for_timeout(300)
    check('« Ajouter et continuer » : enregistrée, fiche vide et ouverte', find('Acheter du pain') is not None
          and pg.evaluate("document.body.classList.contains('sheet-open')") and pg.input_value('#sh-title') == ''
          and pg.evaluate("document.activeElement&&document.activeElement.id") == 'sh-title')
    check('… compteur et bouton « Terminé »', '1 ajouté' in pg.inner_text('#sheet') and pg.inner_text('#sheet [data-act="close-sheet"]').strip() == 'Terminé')
    pg.fill('#sh-title', 'Acheter du lait'); pg.press('#sh-title', 'Enter'); pg.wait_for_timeout(300)
    check('pendant une série, Entrée enchaîne aussi', find('Acheter du lait') is not None and pg.evaluate("document.body.classList.contains('sheet-open')") and '2 ajoutés' in pg.inner_text('#sheet'))
    check('la date choisie est gardée d\'une tâche à l\'autre', find('Acheter du lait')['due'] == find('Acheter du pain')['due'])
    pg.click('#sheet [data-act="close-sheet"]'); pg.wait_for_timeout(450)
    check('« Terminé » ferme la fiche sans rien ajouter de plus', not pg.evaluate("document.body.classList.contains('sheet-open')")
          and pg.evaluate("[...state.items.values()].filter(d=>d.kind==='task').length") == 4)
    # n° 15
    pg.click('#fab'); pg.wait_for_timeout(300)
    pg.fill('#sh-title', 'Rendez-vous banque')
    pg.click('#sheet [data-act="sheet-more"]'); pg.wait_for_timeout(150)
    pg.fill('#sh-note', 'Apporter le RIB. https://www.example.com/agence')
    pg.press('#sh-title', 'Enter'); pg.wait_for_timeout(450)
    check('note enregistrée avec la tâche', (find('Rendez-vous banque') or {}).get('note') == 'Apporter le RIB. https://www.example.com/agence')
    check('repère « note » sur la ligne', pg.evaluate("!!document.querySelector('[data-act=\"edit\"] .notei')"))
    pg.click('[data-act="edit"]:has-text("Rendez-vous banque")'); pg.wait_for_timeout(400)
    check('en modification : la note est affichée d\'office, avec son lien', pg.input_value('#sh-note').startswith('Apporter')
          and pg.get_attribute('#sheet .nlinks a', 'href') == 'https://www.example.com/agence' and 'Ouvrir example.com' in pg.inner_text('#sheet .nlinks'))
    pg.fill('#sh-note', ''); pg.click('#sheet button[type="submit"]'); pg.wait_for_timeout(450)
    check('note vidée : retirée de la tâche', 'note' not in find('Rendez-vous banque'))
    check('aucune erreur (lot 6)', not errs)
    c.close()

    # 6 déc. : plus d'export vers un calendrier (Closer importe seulement l'emploi du temps)
    USERS['cal@test.fr'] = {'pw': 'Motdepasse1', 'id': 'u-cal', 'conf': True}
    c, pg, errs = device()
    login(pg, 'cal@test.fr', 'Motdepasse1')
    open_account(pg) if not pg.evaluate("document.body.classList.contains('sheet-open')") else None
    pg.wait_for_timeout(300)
    check('connecté : plus de section « Calendrier » ni de lien d\'abonnement', not pg.query_selector('#sheet [data-act^="cal-"]')
          and 'Ajouter à Calendrier' not in pg.inner_text('#sheet') and 'u-cal' not in ICS)
    check('aucune erreur (sans export calendrier)', not errs)
    c.close()

    # 7 univers. Réglages › Univers : choix appliqué tout de suite, gardé au rechargement, retour à Closer
    c, pg, errs = device(cfg=False)
    pg.click('#ac-btn'); pg.wait_for_timeout(400)
    check('ligne « Univers » dans les Réglages (Closer par défaut)', 'Closer' in pg.inner_text('[data-act="set-pal"]'))
    pg.click('[data-act="set-pal"]'); pg.wait_for_timeout(400)
    check('7 univers proposés', pg.locator('[data-act="pick-pal"]').count() == 7)
    pg.click('[data-act="pick-pal"][data-v="sage"]'); pg.wait_for_timeout(200)
    solid = pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--solid').trim()")
    check('Soft Sage appliqué tout de suite (%s)' % solid, pg.evaluate("document.documentElement.dataset.pal") == 'sage' and solid.lower() == '#455747')
    check('Soft Sage coché', pg.get_attribute('[data-act="pick-pal"][data-v="sage"]', 'aria-checked') == 'true')
    pg.reload(); pg.wait_for_timeout(500)
    check('univers gardé au rechargement', pg.evaluate("document.documentElement.dataset.pal") == 'sage')
    check('barre du navigateur à la couleur du fond', pg.get_attribute('#theme-color', 'content') == '#ecf3ea')
    pg.evaluate("()=>{localStorage.setItem('closer-theme','dark')}"); pg.reload(); pg.wait_for_timeout(500)
    check('Soft Sage en sombre : bloc fort clair', pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--solid').trim()").lower() == '#c9d6c3')
    pg.click('#ac-btn'); pg.wait_for_timeout(400); pg.click('[data-act="set-pal"]'); pg.wait_for_timeout(300)
    pg.click('[data-act="pick-pal"][data-v=""]'); pg.wait_for_timeout(200)
    check('retour à Closer (noir) : plus d\'univers', pg.evaluate("!('pal' in document.documentElement.dataset) && localStorage.getItem('closer-palette')===null"))
    pg.evaluate("()=>{localStorage.setItem('closer-palette','matcha')}"); pg.reload(); pg.wait_for_timeout(400)
    check('ancien univers Matcha → Sauge', pg.evaluate("document.documentElement.dataset.pal") == 'sage')
    check('aucune erreur (univers)', not errs)
    c.close()

    # 7 erreurs. Remontée anonyme : nettoyée, une fois par jour, coupée avec les statistiques
    c, pg, errs = device()
    del ERRS[:]
    pg.evaluate("()=>logErr('essai','Échec pour jean.dupont@exemple.fr sur https://x.y/z?a=1 n°1234567')")
    pg.wait_for_timeout(300)
    check('erreur remontée une fois', len(ERRS) == 1, ERRS)
    m = ERRS[0]['m'] if ERRS else ''
    check('message nettoyé (ni e-mail, ni lien, ni long nombre)', '@' not in m and 'http' not in m and '1234567' not in m and '[e-mail]' in m, m)
    check('appareil et version joints', ERRS and ERRS[0].get('ua') and ERRS[0].get('v'))
    pg.evaluate("()=>logErr('essai','Échec pour jean.dupont@exemple.fr sur https://x.y/z?a=1 n°1234567')"); pg.wait_for_timeout(300)
    check('même erreur pas renvoyée le même jour', len(ERRS) == 1)
    pg.evaluate("()=>{for(let i=0;i<8;i++)logErr('rafale','erreur '+i)}"); pg.wait_for_timeout(300)
    check('au plus 5 erreurs par ouverture', len(ERRS) == 5, len(ERRS))
    c.close()
    c, pg, errs = device()
    del ERRS[:]
    pg.evaluate("()=>localStorage.setItem('closer-stats-off','1')")
    pg.evaluate("()=>logErr('essai','autre erreur')"); pg.wait_for_timeout(300)
    check('rien envoyé si « Statistiques anonymes » est coupé', len(ERRS) == 0)
    c.close()
    c, pg, errs = device()
    c.unroute(SB + '/rest/v1/closer_errors')
    c.route(SB + '/rest/v1/closer_errors', lambda r: r.fulfill(status=404, body='{}'))
    pg.evaluate("()=>logErr('essai','table absente')"); pg.wait_for_timeout(300)
    check('table absente : on n\'insiste pas avant le lendemain', pg.evaluate("localStorage.getItem('closer-err-off')===today()"))
    c.close()

    # 7 autre date. Le champ « Autre date » reste dans la fiche (Safari iOS lui donnait une largeur minimale)
    c, pg, errs = device(cfg=False)
    pg.evaluate("document.querySelector('.fab').click()"); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('[data-act=\"sdate\"][data-v=\"other\"]').click()"); pg.wait_for_timeout(300)
    pg.fill('#sh-due', '2026-12-14'); pg.wait_for_timeout(200)
    r = pg.evaluate("(()=>{const i=document.querySelector('#sh-due').getBoundingClientRect(),f=document.querySelector('#sh-title').getBoundingClientRect();return [i.left,i.right,f.left,f.right,getComputedStyle(document.querySelector('#sh-due')).textAlign]})()")
    check('« Autre date » aligné sur les autres champs, sans dépasser', abs(r[0] - r[2]) < 1 and r[1] <= r[3] + 1 and r[4] in ('left', 'start'), r)
    c.close()

    # 7 survol. Ordinateur, univers : le survol d'une ligne remplit la carte jusqu'à ses bords arrondis
    c, pg, errs = device(cfg=False, desktop=True)
    pg.evaluate("""()=>{localStorage.setItem('closer-palette','powder');localStorage.setItem('cap-items-v1',JSON.stringify([['s1',{kind:'task',title:'Seule',cat:'Perso',due:today(),done:false,created:1}]]))}""")
    pg.reload(); pg.wait_for_timeout(500)
    bb = pg.query_selector('.list > .row').bounding_box(); pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.wait_for_timeout(200)
    st = pg.evaluate("(()=>{const r=getComputedStyle(document.querySelector('.list > .row'));return [r.boxShadow,r.borderTopLeftRadius,r.borderBottomRightRadius]})()")
    check('survol d\'une ligne seule : toute la carte, coins compris', '-4px' in st[0] and ' 4px' in st[0] and st[1] == '20px' and st[2] == '20px', st)
    c.close()

    # 7 import. Une sauvegarde trafiquée : seuls les éléments sains entrent, le reste est écarté sans rien casser
    c, pg, errs = device(cfg=False)
    piege = json.dumps({'items': [
        ['ok1', {'kind': 'task', 'title': 'Importée', 'cat': 'Perso', 'due': '', 'done': False, 'created': 1}],
        ['proto', json.loads('{"kind":"task","title":"x","__proto__":{"pollue":1}}')],
        ['inconnu', {'kind': 'virus', 'title': 'x'}],
        ['../../etc', {'kind': 'task', 'title': 'id piégé'}],
        ['gros', {'kind': 'note', 'title': 'x', 'text': 'a' * 150000}],
        ['prefs', {'kind': 'task', 'title': 'faux réglages'}],
        'nimporte quoi']})
    pg.evaluate("document.querySelector('#ac-btn').click()"); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('[data-act=\"backup\"]').click()"); pg.wait_for_timeout(400)
    pg.set_input_files('#sh-import', files=[{'name': 'closer-sauvegarde.json', 'mimeType': 'application/json', 'buffer': piege.encode()}])
    pg.wait_for_timeout(500)
    ids = pg.evaluate("Object.keys(Object.fromEntries(JSON.parse(localStorage.getItem('cap-items-v1')||'[]')))")
    check('import : seul l\'élément sain est importé', 'ok1' in ids and not any(i in ids for i in ('proto', 'inconnu', '../../etc', 'gros')) and 'faux' not in json.dumps(pg.evaluate("localStorage.getItem('cap-items-v1')")), ids)
    check('import : aucune pollution de prototype', pg.evaluate("({}).pollue===undefined"))
    check('import : les éléments écartés sont signalés', '6 éléments illisibles ont été écartés' in pg.inner_text('#sheet'), pg.inner_text('#sheet')[-300:])
    check('aucune erreur (import)', not errs, errs)
    c.close()

    # 7 sauvegarde. Rappel discret d'exporter une sauvegarde (jamais ou plus de 30 jours, à partir de 10 éléments)
    c, pg, errs = device(cfg=False)
    pg.evaluate("""()=>{const l=[];for(let i=0;i<12;i++)l.push(['t'+i,{kind:'task',title:'T'+i,cat:'Perso',due:'',done:false,created:i}]);
      localStorage.setItem('cap-items-v1',JSON.stringify(l));localStorage.removeItem('closer-last-export')}""")
    pg.reload(); pg.wait_for_timeout(500); pg.evaluate("document.querySelector('#ac-btn').click()"); pg.wait_for_timeout(400)
    t = pg.inner_text('#sheet')
    check('sauvegarde jamais exportée : signalée, avec un conseil', 'jamais exportés' in t and 'une fois par mois' in t, t[-400:])
    pg.evaluate("()=>localStorage.setItem('closer-last-export',today())"); pg.evaluate("document.querySelector('[data-act=\"ac-open\"]')?.click()")
    pg.reload(); pg.wait_for_timeout(500); pg.evaluate("document.querySelector('#ac-btn').click()"); pg.wait_for_timeout(400)
    t = pg.inner_text('#sheet')
    check('sauvegarde récente : plus de conseil', "dernier export aujourd'hui" in t and 'une fois par mois' not in t)
    check('aucune erreur (sauvegarde)', not errs, errs)
    c.close()

    # 7 coche. Cocher une tâche : son + vibration, la tâche reste un instant barrée, puis se replie et passe dans « Fait »
    c, pg, errs = device(cfg=False)
    pg.evaluate("window.__CLOSER_TICK=1;TICK_HOLD=850;window.__fx=[];var _h=haptic,_c=chime;haptic=function(){__fx.push('v');};chime=function(){__fx.push('s');};0")
    pg.evaluate("""()=>{const t=new Date(),z=n=>String(n).padStart(2,'0'),d=t.getFullYear()+'-'+z(t.getMonth()+1)+'-'+z(t.getDate());
      state.items.set('k1',{kind:'task',title:'Finir le rapport',cat:'Perso',due:d,done:false,created:1});render();}""")
    pg.click('#v-jour .check[data-id="k1"]'); pg.wait_for_timeout(300)
    check('cocher : son et vibration', pg.evaluate('__fx') == ['v', 's'], pg.evaluate('__fx'))
    check('cocher : la tâche reste un instant, barrée et cochée', pg.evaluate("(()=>{const r=document.querySelector('#v-jour .check[data-id=\"k1\"]').closest('.row');return r.classList.contains('done')&&getComputedStyle(r.querySelector('.title')).textDecorationLine.includes('line-through')})()")
          and not pg.evaluate("state.items.get('k1').done"))
    pg.click('#v-jour .check[data-id="k1"]'); pg.wait_for_timeout(1100)
    check('cocher : puis elle se replie et passe dans « Fait » (un seul enregistrement malgré le double clic)', pg.evaluate("state.items.get('k1').done") and pg.evaluate("[...state.items.values()].filter(x=>x.title==='Finir le rapport').length") == 1
          and not pg.evaluate("!!document.querySelector('#l-jour .row:not(.done) .check[data-id=\"k1\"]')"))
    check('aucune erreur (coche)', not errs, errs)
    c.close()

    # 7 guide. Guide d'utilisation (Réglages › Guide), présentation au premier lancement, bulles d'aide une seule fois
    c, pg, errs = device(cfg=False)
    c.add_init_script('window.__CLOSER_AIDE=1;')
    pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(1200)
    check('appareil neuf : la présentation s\'ouvre', pg.evaluate("!!sheet&&sheet.kind==='tour'") and 'Bienvenue' in pg.inner_text('#sheet'))
    for _ in range(3):
        pg.click('#sheet [data-act="gd-next"]'); pg.wait_for_timeout(150)
    check('présentation : 4 écrans, le dernier propose une tâche, une habitude ou « Plus tard »', '4 / 4' in pg.inner_text('#sheet') and pg.is_visible('#sheet [data-act="gd-end"]')
          and pg.eval_on_selector_all('#sheet [data-act="gd-add"]', 'e=>e.map(x=>x.dataset.k).join()') == 'task,daily')
    pg.click('#sheet [data-act="gd-add"][data-k="task"]'); pg.wait_for_timeout(400)
    check('« Une tâche » : la fiche d\'ajout s\'ouvre, titre prêt à écrire', pg.evaluate("!!sheet&&sheet.mode==='new'&&sheet.kind==='task'") and pg.evaluate('document.activeElement.id') == 'sh-title')
    pg.evaluate('closeSheet()'); pg.wait_for_timeout(400)
    check('présentation fermée', pg.evaluate('!sheet'))
    pg.reload(); pg.wait_for_timeout(1200)
    check('présentation pas remontrée au lancement suivant', pg.evaluate('!sheet'))
    pg.goto(URL + '#taches'); pg.wait_for_timeout(300)
    check('Tâches vide : ni puce « Tout » ni bouton de tri', pg.is_hidden('#fbar') and pg.is_visible('#l-tasks .emptyst'))
    pg.goto(URL + '#objectifs'); pg.wait_for_timeout(300)
    pg.click('#l-goals [data-act="add"][data-k="daily"]'); pg.wait_for_timeout(400)
    check('Progrès sans objectif : « Créer une habitude » ouvre la fiche Habitude', pg.evaluate("!!sheet&&sheet.mode==='new'&&sheet.kind==='daily'"))
    pg.evaluate('closeSheet()'); pg.wait_for_timeout(400)
    pg.goto(URL + '#jour'); pg.wait_for_timeout(300)
    pg.evaluate("""()=>{const t=new Date(),z=n=>String(n).padStart(2,'0'),d=t.getFullYear()+'-'+z(t.getMonth()+1)+'-'+z(t.getDate());
      state.items.set('g1',{kind:'task',title:'Rendre le dossier',cat:'Perso',due:d,done:false,created:1});persistLocal();render();aideRoute();}""")
    pg.wait_for_timeout(1700)
    check('pas de bulle d\'aide tant qu\'on ne l\'active pas dans le guide', not pg.query_selector('.tip'))
    check('Tâches : filtres et tri revenus avec la première tâche', pg.evaluate("renderTaches(),!document.getElementById('fbar').hidden"))
    pg.click('#ac-btn'); pg.wait_for_timeout(400); pg.click('#sheet [data-act="gd-open"]'); pg.wait_for_timeout(300)
    pg.click('#sheet [data-act="gd-tips"]'); pg.wait_for_timeout(200)
    check('guide : interrupteur « Bulles d\'aide » activé', pg.get_attribute('#sheet [data-act="gd-tips"]', 'aria-checked') == 'true')
    pg.evaluate('closeSheet()'); pg.wait_for_timeout(1700)
    check('bulle d\'aide sur la coche de la tâche', pg.is_visible('.tip') and 'rond' in pg.inner_text('.tip'), pg.evaluate("document.querySelector('.tip')&&document.querySelector('.tip').innerText"))
    pg.click('.tip [data-act="gd-tip-ok"]'); pg.wait_for_timeout(300)
    check('bulle fermée et retenue', not pg.query_selector('.tip') and 'coche' in pg.evaluate('tipsSeen()'))
    pg.evaluate('aideRoute()'); pg.wait_for_timeout(1700)
    check('une bulle déjà lue ne revient pas', not pg.query_selector('.tip') or 'rond' not in pg.inner_text('.tip'))
    pg.evaluate("tipHide(false)")
    pg.click('#ac-btn'); pg.wait_for_timeout(400)
    check('pas de bulle par-dessus une fiche ouverte', not pg.query_selector('.tip'))
    pg.click('#sheet [data-act="gd-open"]'); pg.wait_for_timeout(300)
    check('Réglages › Guide : 8 fonctions', pg.eval_on_selector_all('#sheet [data-act="gd-sec"]', 'e=>e.length') == 8)
    pg.click('#sheet [data-act="gd-sec"][data-v="edt"]'); pg.wait_for_timeout(800)
    check('fiche du guide : capture chargée, légendes numérotées', pg.evaluate("(()=>{const i=document.querySelector('#sheet .gimg');return !!i&&i.complete&&i.naturalWidth===780})()")
          and pg.eval_on_selector_all('#sheet .gpts li', 'e=>e.length') == 3 and 'Emploi du temps' in pg.inner_text('#sheet h2'))
    pg.click('#sheet [data-act="gd-sec"][data-v=""]'); pg.wait_for_timeout(200)
    check('retour à la liste du guide', pg.eval_on_selector_all('#sheet [data-act="gd-sec"]', 'e=>e.length') == 8)
    # chaque fonction du guide a ses deux captures, et autant de légendes que de repères posés par guide/fabriquer.py
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'guide'))
    import fabriquer
    pts = pg.evaluate('Object.fromEntries(GUIDE.map(g=>[g.id,g.pts.length]))')
    marks = {s['id']: len(s['marks']) for s in fabriquer.SHOTS}
    check('guide : autant de légendes que de repères sur chaque capture', pts == marks, (pts, marks))
    manque = [f'{i}-{t}.webp' for i in pts for t in ('clair', 'sombre') if not os.path.exists(os.path.join(os.path.dirname(fabriquer.__file__), f'{i}-{t}.webp'))]
    check('guide : captures claires et sombres présentes', not manque, manque)
    # un appareil qui a déjà des éléments ne voit jamais la présentation
    c2, p2, e2 = device(cfg=False)
    c2.add_init_script('window.__CLOSER_AIDE=1;')
    p2.evaluate("localStorage.clear();localStorage.setItem('cap-items-v1',JSON.stringify([['a',{kind:'task',title:'X',cat:'Perso',due:'',done:false,created:1}]]))")
    p2.reload(); p2.wait_for_timeout(1200)
    check('éléments déjà là : pas de présentation', p2.evaluate('!sheet') and p2.evaluate("localStorage.getItem('closer-tour')") == '1')
    check('aucune erreur (guide)', not errs and not e2, errs + e2)
    c2.close(); c.close()

    # 8. Bandeau de mise à jour quand une nouvelle version est en ligne
    c, pg, errs = device(appv_online='9999')
    pg.wait_for_timeout(3200)
    check('bandeau « Nouvelle version » affiché', pg.is_visible('#upd'))
    c.close()
    b.close()

# contrôles de qualité (univers à jour, poids, ESLint, vitesse, accessibilité) : tests/qualite.py
print('\n--- Qualité ---', flush=True)
import subprocess
check('contrôles de qualité (tests/qualite.py)', subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'qualite.py')]).returncode == 0)

print('\nTOUT EST OK' if ok else '\nDES TESTS ONT ÉCHOUÉ')
sys.exit(0 if ok else 1)
