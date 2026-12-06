// Tests de la fonction « closer-cours » (emploi du temps importé depuis un lien iCal).
// La vraie fonction est chargée telle quelle ; seuls le réseau (fetch) et Deno.serve sont simulés.
// Lancer depuis la racine du dépôt :  deno test --no-check --import-map=tests/push/import_map.json --allow-env tests/push/
let handler: (r: Request) => Promise<Response>;
Object.defineProperty(Deno, "serve", { value: (h: typeof handler) => { handler = h; return {}; }, configurable: true, writable: true });
const F = await import("../../supabase/functions/closer-cours/index.ts");

function eq(a: unknown, b: unknown, what: string) {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error(`${what}\n  obtenu : ${A}\n  attendu : ${B}`);
}
function ok(c: unknown, what: string) { if (!c) throw new Error(what); }
const NOW = Date.parse("2026-12-06T10:00:00+01:00");
const cal = (...evs: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//test//FR", ...evs, "END:VCALENDAR"].join("\r\n");
const ev = (...l: string[]) => ["BEGIN:VEVENT", ...l, "END:VEVENT"].join("\r\n");

Deno.test("heures en UTC (Z) converties à l'heure de Paris", () => {
  const c = F.coursFrom(cal(ev("UID:1", "DTSTART:20261207T073000Z", "DTEND:20261207T090000Z", "SUMMARY:Finance d'entreprise", "LOCATION:Salle A201")), "Europe/Paris", NOW);
  eq(c, [{ d: "2026-12-07", s: "08:30", e: "10:00", t: "Finance d'entreprise", l: "Salle A201" }], "cours");
});

Deno.test("TZID Europe/Paris, lignes repliées, caractères protégés, alarme ignorée", () => {
  const c = F.coursFrom(cal([
    "BEGIN:VEVENT", "UID:2", "DTSTART;TZID=Europe/Paris:20261208T140000", "DTEND;TZID=Europe/Paris:20261208T153000",
    "SUMMARY:Strat\\, marchés", "LOCATION:Campus Lyon\\; bât", " iment B", "BEGIN:VALARM", "SUMMARY:Rappel", "END:VALARM", "END:VEVENT",
  ].join("\r\n")), "Europe/Paris", NOW);
  eq(c.length, 1, "un seul cours");
  eq([c[0].s, c[0].e, c[0].t, c[0].l], ["14:00", "15:30", "Strat, marchés", "Campus Lyon; bâtiment B"], "champs");
});

Deno.test("nom de fuseau Windows et TZID entre guillemets", () => {
  const c = F.coursFrom(cal(
    ev("UID:3", "DTSTART;TZID=Romance Standard Time:20261209T100000", "DURATION:PT2H", "SUMMARY:Droit"),
    ev("UID:3b", 'DTSTART;TZID="Europe/London":20261209T090000', "DTEND;TZID=\"Europe/London\":20261209T100000", "SUMMARY:Anglais"),
  ), "Europe/Paris", NOW);
  eq(c.map((x) => [x.t, x.s, x.e]), [["Anglais", "10:00", "11:00"], ["Droit", "10:00", "12:00"]], "heures (même heure : ordre alphabétique)");
});

Deno.test("cours répétés chaque semaine, avec séance supprimée, déplacée et annulée", () => {
  const c = F.coursFrom(cal(
    ev("UID:s", "DTSTART;TZID=Europe/Paris:20261130T083000", "DTEND;TZID=Europe/Paris:20261130T100000", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=8",
      "EXDATE;TZID=Europe/Paris:20261209T083000", "SUMMARY:Marketing"),
    ev("UID:s", "RECURRENCE-ID;TZID=Europe/Paris:20261214T083000", "DTSTART;TZID=Europe/Paris:20261214T130000", "DTEND;TZID=Europe/Paris:20261214T143000", "SUMMARY:Marketing (déplacé)"),
    ev("UID:x", "DTSTART;TZID=Europe/Paris:20261210T100000", "DTEND;TZID=Europe/Paris:20261210T110000", "STATUS:CANCELLED", "SUMMARY:Annulé"),
  ), "Europe/Paris", NOW);
  eq(c.map((x) => x.d + " " + x.s + " " + x.t), [
    "2026-11-30 08:30 Marketing", "2026-12-02 08:30 Marketing", "2026-12-07 08:30 Marketing",
    "2026-12-14 13:00 Marketing (déplacé)", "2026-12-16 08:30 Marketing", "2026-12-21 08:30 Marketing", "2026-12-23 08:30 Marketing",
  ], "séances (8 au total, 9 déc. supprimée, 14 déc. déplacée)");
});

Deno.test("changement d'heure : un cours à 9 h reste à 9 h après le 28 mars", () => {
  const now = Date.parse("2027-03-20T10:00:00+01:00");
  const c = F.coursFrom(cal(ev("UID:d", "DTSTART;TZID=Europe/Paris:20270322T090000", "DTEND;TZID=Europe/Paris:20270322T100000", "RRULE:FREQ=WEEKLY;UNTIL=20270405T235959Z", "SUMMARY:Compta")), "Europe/Paris", now);
  eq(c.map((x) => x.d + " " + x.s), ["2027-03-22 09:00", "2027-03-29 09:00", "2027-04-05 09:00"], "heures");
});

Deno.test("journée entière et période de plusieurs jours", () => {
  const c = F.coursFrom(cal(
    ev("UID:a", "DTSTART;VALUE=DATE:20261211", "DTEND;VALUE=DATE:20261212", "SUMMARY:Séminaire"),
    ev("UID:b", "DTSTART;VALUE=DATE:20261214", "DTEND;VALUE=DATE:20261216", "SUMMARY:Partiels"),
  ), "Europe/Paris", NOW);
  eq(c, [{ d: "2026-12-11", a: true, t: "Séminaire" }, { d: "2026-12-14", a: true, t: "Partiels" }, { d: "2026-12-15", a: true, t: "Partiels" }], "journées");
});

Deno.test("seulement de J-7 à J+70, et triés par jour puis heure", () => {
  const c = F.coursFrom(cal(
    ev("UID:v", "DTSTART:20261101T080000Z", "DTEND:20261101T090000Z", "SUMMARY:Trop vieux"),
    ev("UID:f", "DTSTART:20270601T080000Z", "DTEND:20270601T090000Z", "SUMMARY:Trop loin"),
    ev("UID:q2", "DTSTART:20261207T130000Z", "DTEND:20261207T140000Z", "SUMMARY:B"),
    ev("UID:q1", "DTSTART:20261207T080000Z", "DTEND:20261207T090000Z", "SUMMARY:A"),
  ), "Europe/Paris", NOW);
  eq(c.map((x) => x.t), ["A", "B"], "fenêtre et ordre");
});

Deno.test("liens refusés : http, adresse IP, nom interne, identifiants, port", () => {
  for (const u of ["http://ecole.fr/a.ics", "https://127.0.0.1/a.ics", "https://localhost/a.ics", "https://srv.internal/a.ics", "https://a:b@ecole.fr/a.ics", "https://ecole.fr:8443/a.ics", "ftp://ecole.fr/a.ics", "nimporte quoi", 42])
    ok(!F.safeUrl(u), "devrait être refusé : " + u);
  eq(F.safeUrl("webcal://p01-caldav.icloud.com/published/2/abc")?.href, "https://p01-caldav.icloud.com/published/2/abc", "webcal accepté");
  ok(F.safeUrl("https://calendar.google.com/calendar/ical/x%40gmail.com/private-abc/basic.ics"), "Google accepté");
});

const realFetch = globalThis.fetch;
function fakeNet(routes: Record<string, () => Response>) {
  globalThis.fetch = ((u: string | URL) => {
    const k = String(u); const f = routes[k];
    return Promise.resolve(f ? f() : new Response("introuvable", { status: 404 }));
  }) as typeof fetch;
}
const post = (body: unknown) => handler(new Request("https://x/closer-cours", { method: "POST", body: JSON.stringify(body) }));

Deno.test("la fonction : lit le lien, ne renvoie que les cours", async () => {
  const ics = cal(ev("UID:1", "DTSTART:" + new Date(Date.now() + 864e5).toISOString().slice(0, 10).replace(/-/g, "") + "T080000Z", "DURATION:PT1H", "SUMMARY:Finance"));
  fakeNet({ "https://ecole.fr/edt.ics": () => new Response(ics, { headers: { "Content-Type": "text/calendar" } }) });
  try {
    const r = await post({ url: "https://ecole.fr/edt.ics", tz: "Europe/Paris" });
    eq(r.status, 200, "statut");
    const j = await r.json();
    eq([j.n, j.cours[0].t, Object.keys(j).sort()], [1, "Finance", ["cours", "n"]], "réponse");
    ok(r.headers.get("Access-Control-Allow-Origin"), "CORS");
  } finally { globalThis.fetch = realFetch; }
});

Deno.test("la fonction : refus et erreurs", async () => {
  fakeNet({
    "https://ecole.fr/page.html": () => new Response("<html>bonjour</html>"),
    "https://ecole.fr/redir.ics": () => new Response(null, { status: 302, headers: { Location: "http://169.254.169.254/latest" } }),
    "https://ecole.fr/gros.ics": () => new Response("BEGIN:VCALENDAR\r\n" + "X".repeat(4 * 1024 * 1024)),
    "https://ecole.fr/bon.ics": () => new Response(null, { status: 301, headers: { Location: "/vrai.ics" } }),
    "https://ecole.fr/vrai.ics": () => new Response(cal()),
  });
  try {
    eq((await post({ url: "http://ecole.fr/a.ics" })).status, 400, "http refusé");
    eq((await post({ url: "https://ecole.fr/page.html" })).status, 422, "pas un calendrier");
    eq((await post({ url: "https://ecole.fr/redir.ics" })).status, 502, "redirection vers une adresse interne refusée");
    eq((await post({ url: "https://ecole.fr/gros.ics" })).status, 502, "fichier trop gros");
    eq((await post({ url: "https://ecole.fr/bon.ics" })).status, 200, "redirection sûre suivie");
    eq((await handler(new Request("https://x/closer-cours", { method: "GET" }))).status, 405, "GET refusé");
    eq((await handler(new Request("https://x/closer-cours", { method: "OPTIONS" }))).status, 204, "pré-vérification CORS");
  } finally { globalThis.fetch = realFetch; }
});
