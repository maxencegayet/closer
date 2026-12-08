"""Fabrique les captures annotées du guide d'utilisation (Réglages › Guide) à partir de l'appli elle-même.

Lancer depuis la racine du dépôt :  python3 guide/fabriquer.py
Écrit guide/<écran>-clair.webp et guide/<écran>-sombre.webp (780 x 1280 px, écran d'iPhone en 390 x 640 points).
À relancer après tout changement d'interface : les captures suivent alors l'appli, sans rien redessiner à la main.

Comment : l'appli est ouverte dans un navigateur (Playwright), avec des données d'exemple et une date fixe
(mardi 8 décembre 2026, 10 h 15) ; un faux Supabase évite tout réseau. Pour chaque écran, les repères numérotés
(pastille, flèche et contour) sont posés sur les vrais éléments de la page, à partir de leur position mesurée :
ils restent justes si un bouton bouge. Les légendes correspondantes sont dans js/guide.js (GUIDE, champ « pts »).

Options :  --brut  (captures sans repères, pour vérifier)   CHROME=/chemin/vers/chrome  (navigateur à utiliser)
"""
import functools, http.server, io, json, os, pathlib, sys, threading

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "guide"
W, H = 390, 640                      # taille d'une capture, en points
NOW = "2026-12-08T10:15:00"          # mardi, pendant le 2e cours
SB = "https://demo.closer.invalid"
BRUT = "--brut" in sys.argv

# ---------------------------------------------------------------- données d'exemple (dates relatives au 8 déc.)
def d(n):
    import datetime
    return (datetime.date(2026, 12, 8) + datetime.timedelta(days=n)).isoformat()

T0 = 1796721300000  # 8 déc. 2026, 10 h 15 à Paris (ms)
ITEMS = [
    ["prefs", {"kind": "prefs", "cours": "https://edt.exemple.fr/mon-ecole.ics", "nfolders": ["Cours", "Perso"]}],
    ["t1", {"kind": "task", "title": "Appeler la banque", "cat": "Perso", "due": d(0), "time": "14:00", "done": False, "created": 1}],
    ["t2", {"kind": "task", "title": "Dossier de finance", "cat": "Devoir", "subject": "Finance", "due": d(0), "time": "", "done": False, "prio": True, "created": 2}],
    ["t3", {"kind": "task", "title": "Courses pour la semaine", "cat": "Courses", "due": d(0), "done": False, "created": 3}],
    ["t4", {"kind": "task", "title": "Envoyer le CV à Lucie", "cat": "Job", "due": d(-1), "done": False, "goal": "g1", "created": 4}],
    ["t5", {"kind": "task", "title": "Réviser le partiel de stats", "cat": "Devoir", "subject": "Statistiques", "due": d(1), "done": False, "created": 5}],
    ["t6", {"kind": "task", "title": "Préparer l'entretien", "cat": "Job", "due": d(2), "done": False, "goal": "g1", "created": 6}],
    ["t7", {"kind": "task", "title": "Lire l'étude de cas", "cat": "Devoir", "subject": "Marketing", "due": d(3), "done": False, "created": 7}],
    ["t8", {"kind": "task", "title": "Rendre les livres", "cat": "Perso", "due": "", "done": False, "created": 8}],
    ["t9", {"kind": "task", "title": "Répondre à Léa", "cat": "Perso", "due": d(0), "done": True, "doneOn": d(0), "doneAt": 1, "created": 9}],
    ["t10", {"kind": "task", "title": "Payer le loyer", "cat": "Perso", "due": d(10), "done": False, "created": 10}],
    ["h1", {"kind": "daily", "title": "Lire 20 minutes", "lastDone": d(-1), "streak": 6, "time": "", "created": 11,
            "dones": [d(-i) for i in range(1, 7)] + [d(-i) for i in range(9, 20) if i % 3]}],
    ["h2", {"kind": "daily", "title": "Anglais", "lastDone": d(-1), "streak": 3, "days": [1, 2, 4], "created": 12,
            "dones": [d(-1), d(-5), d(-6), d(-8), d(-12), d(-13), d(-15)]}],
    ["h3", {"kind": "weekly", "title": "Sport", "target": 3, "created": 13, "goal": "",
            "dones": [d(-1), d(-3), d(-5), d(-7), d(-9), d(-12), d(-14), d(-16), d(-19)]}],
    ["g1", {"kind": "goal", "title": "Décrocher un stage d'été", "target": "2027-03-31", "reached": False, "created": 14,
            "steps": [{"t": "Mettre à jour le CV", "done": True}, {"t": "Lister 15 entreprises", "done": True}, {"t": "Envoyer 10 candidatures", "done": False}]}],
    ["g2", {"kind": "goal", "title": "Courir un 10 km", "target": "2027-05-31", "reached": False, "created": 15,
            "steps": [{"t": "Courir 5 km sans s'arrêter", "done": True}, {"t": "Courir 8 km", "done": False}]}],
    ["n1", {"kind": "note", "title": "Liste de courses", "text": "Lait\nPâtes\nCafé\nPommes", "folder": "Perso", "pinned": True, "created": T0, "updated": T0 + 9e6}],
    ["n2", {"kind": "note", "title": "Finance · chapitre 3", "text": "Valeur actuelle nette : actualiser chaque flux au taux du projet.\nTRI : le taux qui annule la VAN.", "folder": "Cours", "pinned": False, "created": T0, "updated": T0 - 2 * 864e5}],
    ["n3", {"kind": "note", "title": "Idées de cadeaux", "text": "Maman : un livre de cuisine\nThéo : des places de concert", "folder": "Perso", "pinned": False, "created": T0, "updated": T0 - 4 * 864e5}],
    ["n4", {"kind": "note", "title": "Questions pour l'entretien", "text": "Pourquoi ce poste ?\nUne journée type ?\nQui sera mon tuteur ?", "folder": "", "pinned": False, "created": T0, "updated": T0 - 12 * 864e5}],
]
# emploi du temps de la semaine (lundi 7 → vendredi 11 déc.)
SEM = {
    -1: [("08:30", "10:00", "Comptabilité", "A105"), ("10:15", "11:45", "Droit des affaires", "B204")],
    0: [("08:30", "10:00", "Marketing digital", "A204"), ("10:15", "11:45", "Finance d'entreprise", "B110"),
        ("13:30", "15:00", "Statistiques", "C302"), ("15:15", "16:45", "Anglais des affaires", "A012")],
    1: [("09:00", "12:00", "Statistiques", "C302")],
    2: [("08:30", "10:00", "Finance d'entreprise", "B110"), ("14:00", "17:00", "Projet de groupe", "Salle 3")],
    3: [("10:15", "11:45", "Marketing digital", "A204")],
}
COURS = [{"d": d(k), "s": s, "e": e, "t": t, "l": l} for k, v in SEM.items() for (s, e, t, l) in v]

MOCK_SB = r"""export function createClient(){
  const none=async()=>({data:{session:null},error:null});
  const q={select(){return q;},gt(){return q;},order(){return q;},eq(){return q;},range:async()=>({data:[],error:null}),
    upsert:async()=>({error:null}),update(){return q;},insert:async()=>({error:null}),delete(){return q;},then(r){return Promise.resolve({data:[],error:null}).then(r);}};
  return {auth:{getSession:none,onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}};},signOut:none},
    from(){return q;},rpc:async()=>({data:null,error:null})};
}"""

# ---------------------------------------------------------------- repères posés sur la page
# Un repère : [sélecteur CSS, numéro, côté de la pastille (« g », « d », « h », « b » ou « dedans »), décalage]
MARK_JS = r"""(a)=>{
  const C=a.color, box=document.createElement('div');
  box.id='guide-marks';box.style.cssText='position:fixed;inset:0;z-index:2147483647;pointer-events:none';
  const NS='http://www.w3.org/2000/svg', svg=document.createElementNS(NS,'svg');
  svg.setAttribute('width',innerWidth);svg.setAttribute('height',innerHeight);svg.style.cssText='position:absolute;inset:0';
  const defs=document.createElementNS(NS,'defs');
  defs.innerHTML='<marker id="gm-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="'+C+'"/></marker>';
  svg.appendChild(defs);box.appendChild(svg);
  const miss=[];
  for(const [sel,n,side,off] of a.marks){
    const el=document.querySelector(sel);
    if(!el){miss.push(sel);continue;}
    const r=el.getBoundingClientRect(), p=4;
    const rect=document.createElementNS(NS,'rect');
    const x=r.left-p,y=r.top-p,w=r.width+2*p,h=r.height+2*p;
    Object.entries({x,y,width:w,height:h,rx:Math.min(14,h/2),fill:'none',stroke:C,'stroke-width':2.5}).forEach(([k,v])=>rect.setAttribute(k,v));
    svg.appendChild(rect);
    const o=off||40, R=13;
    let bx,by,ax,ay;
    if(side==='g'){bx=x-o;by=y+h/2;ax=x;ay=by;}
    else if(side==='d'){bx=x+w+o;by=y+h/2;ax=x+w;ay=by;}
    else if(side==='h'){bx=x+w/2;by=y-o;ax=bx;ay=y;}
    else if(side==='b'){bx=x+w/2;by=y+h+o;ax=bx;ay=y+h;}
    else {bx=x+w-R-6;by=y+h/2;ax=null;}
    if(side==='hg'){bx=x+18;by=y-o;ax=bx;ay=y;}
    if(side==='hd'){bx=x+w-18;by=y-o;ax=bx;ay=y;}
    if(side==='bg'){bx=x+18;by=y+h+o;ax=bx;ay=y+h;}
    if(side==='bd'){bx=x+w-18;by=y+h+o;ax=bx;ay=y+h;}
    bx=Math.max(R+3,Math.min(innerWidth-R-3,bx));by=Math.max(R+3,Math.min(innerHeight-R-3,by));
    if(ax!==null){
      const dx=ax-bx,dy=ay-by,L=Math.hypot(dx,dy)||1;
      const ln=document.createElementNS(NS,'line');
      Object.entries({x1:bx+dx/L*(R+2),y1:by+dy/L*(R+2),x2:ax-dx/L*3,y2:ay-dy/L*3,stroke:C,'stroke-width':2.5,'stroke-linecap':'round','marker-end':'url(#gm-a)'}).forEach(([k,v])=>ln.setAttribute(k,v));
      if(L>R+8)svg.appendChild(ln);
    }
    const g=document.createElementNS(NS,'g');
    g.innerHTML='<circle cx="'+bx+'" cy="'+by+'" r="'+R+'" fill="'+C+'" stroke="#fff" stroke-width="2.5"/>'+
      '<text x="'+bx+'" y="'+(by+5)+'" text-anchor="middle" font-size="15" font-weight="700" fill="#fff" font-family="Schibsted Grotesk,system-ui,sans-serif">'+n+'</text>';
    svg.appendChild(g);
  }
  document.body.appendChild(box);
  return miss;
}"""
COLOR = "#ff5a1f"

# ---------------------------------------------------------------- les écrans du guide
# id : nom du fichier ; go : préparation (JavaScript dans la page) ; y : défilement avant la capture ; marks : repères
SHOTS = [
    {"id": "jour", "go": "location.hash='#jour';state.jmode='jour';route();",
     "marks": [["#jseg [data-v='edt']", 1, "b", 24], ["#hero", 2, "dedans"], ["#week", 3, "b", 0]]},
    {"id": "taches", "go": "location.hash='#taches';route();",
     "marks": [["#chips [data-id='Devoirs']", 1, "b", 30], ["#tsort", 2, "b", 30], ["#l-tasks .row:has([data-id='t4'])", 3, "bd", 26]]},
    {"id": "habitudes", "go": "location.hash='#objectifs';route();", "scroll": "#l-habits",
     "marks": [["#l-habits .hab .credit", 1, "h", 22], ["#l-habits .hab .wkg", 2, "b", 0], ["#l-habits .hab:nth-child(2) .wkc.cur", 3, "b", 28]]},
    {"id": "objectifs", "go": "location.hash='#objectifs';route();document.querySelector('[data-act=goal-fold][data-id=g1]').click();", "scroll": "#l-goals",
     "marks": [["#l-goals .goal.open .pct", 1, "h", 26], ["#l-goals .goal.open .when b", 2, "d", 40], ["#l-goals .goal.open .addstep", 3, "dedans"]]},
    {"id": "edt", "go": "location.hash='#jour';state.jmode='edt';route();",
     "marks": [["#jseg [data-v='edt']", 1, "b", 26], ["#l-jour .crow.now", 2, "bd", 22], ["#week", 3, "b", 0]]},
    {"id": "brouillon", "go": "location.hash='#brouillon';route();",
     "marks": [["#nb-list .search", 1, "dedans"], ["#nb-folders", 2, "b", 0], ["#l-notes .nwrap", 3, "dedans"]]},
    {"id": "compte", "go": "location.hash='#jour';state.jmode='jour';route();document.getElementById('ac-btn').click();setTimeout(()=>{const b=document.querySelector('#sheet [data-act=ac-form]');if(b)b.click();},700);", "wait": 2000, "y": 144,
     "marks": [["#sheet [data-act='ac-oauth'][data-v='google']", 1, "dedans"], ["#sheet input[type=email]", 2, "dedans"], ["#sheet .stack [type=submit]", 3, "dedans"]]},
    # Réglages › Claude, ouvert, avec un compte connecté fictif (le faux Supabase n'a pas d'OAuth : pas de liste d'accès)
    {"id": "claude", "go": "location.hash='#jour';state.jmode='jour';route();setOpen.claude=true;document.getElementById('ac-btn').click();"
           "setTimeout(()=>{SU={id:'demo',email:'lea@exemple.fr'};CLAUDE_URL='https://jnhykrfvoqyjbajmcwny.supabase.co/functions/v1/closer-mcp';renderSheet();const r=document.querySelector('#sheet [data-act=cl-open]');if(r)document.getElementById('sheet').scrollTop=r.offsetTop-16;},600);", "wait": 1400,
     "marks": [["#sheet [data-act='cl-open']", 1, "dedans"], ["#sheet .sdetail ol li:first-child", 2, "g", 0], ["#sheet .sdetail code", 3, "hd", 22]]},
]


def main():
    from PIL import Image
    from playwright.sync_api import sync_playwright
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_address[1]}/index.html"
    chrome = os.environ.get("CHROME", "")
    with sync_playwright() as p:
        b = p.chromium.launch(**({"executable_path": chrome} if chrome else {}))
        for theme in ("clair", "sombre"):
            c = b.new_context(viewport={"width": W, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                              locale="fr-FR", timezone_id="Europe/Paris", color_scheme="light" if theme == "clair" else "dark")
            c.route("**/vendor/supabase-js-*.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=MOCK_SB))
            c.route(SB + "/**", lambda r: r.fulfill(status=200, content_type="application/json", body="{}"))
            c.add_init_script("window.__CLOSER_TEST=1;window.__CLOSER_NOSTATS=1;window.__CLOSER_CFG=" + json.dumps({"url": SB, "key": "demo", "contact": ""}) + ";")
            pg = c.new_page()
            pg.clock.set_fixed_time(NOW)
            pg.goto(url)
            pg.evaluate("""(a)=>{localStorage.clear();localStorage.setItem('cap-items-v1',JSON.stringify(a.items));
              localStorage.setItem('closer-theme',a.dark?'dark':'light');localStorage.setItem('closer-onboard-off','1');
              localStorage.setItem('closer-tour','1');localStorage.setItem('closer-prov',JSON.stringify({google:true}));localStorage.setItem('closer-last-export','2026-12-01');
              localStorage.setItem('closer-cours',JSON.stringify({u:hsh(a.u),at:Date.now(),ev:a.cours}));}""",
                        {"items": ITEMS, "dark": theme == "sombre", "u": ITEMS[0][1]["cours"], "cours": COURS})
            pg.reload()
            pg.wait_for_timeout(800)
            for s in SHOTS:
                if only and s["id"] not in only:
                    continue
                pg.evaluate("()=>{const m=document.getElementById('guide-marks');if(m)m.remove();if(typeof sheet!=='undefined'&&sheet)closeSheet();scrollTo(0,0);}")
                pg.wait_for_timeout(250)
                pg.evaluate("()=>{" + s["go"] + "}")
                pg.wait_for_timeout(s.get("wait", 700))
                if s.get("scroll"):
                    pg.evaluate("(q)=>{const e=document.querySelector(q);if(e)scrollTo({top:e.getBoundingClientRect().top+scrollY-70,behavior:'instant'});}", s["scroll"])
                    pg.wait_for_timeout(300)
                y = s.get("y", 0)
                if not BRUT and s["marks"]:
                    miss = pg.evaluate(MARK_JS, {"marks": s["marks"], "color": COLOR})
                    if miss:
                        print("repère introuvable :", s["id"], miss)
                png = pg.screenshot(clip={"x": 0, "y": y, "width": W, "height": H}, animations="disabled")
                f = OUT / f"{s['id']}-{theme}.webp"
                Image.open(io.BytesIO(png)).save(f, "WEBP", quality=82, method=6)
                print(f"{f.relative_to(ROOT)}  {f.stat().st_size // 1024} Ko")
            c.close()
        b.close()
    srv.shutdown()


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


if __name__ == "__main__":
    main()
