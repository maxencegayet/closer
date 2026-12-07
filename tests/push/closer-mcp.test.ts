// Tests du connecteur Claude « closer-mcp » (serveur MCP). La vraie fonction est chargée telle quelle ;
// Supabase est simulé (tests/push/faux-supabase.ts, avec les règles d'accès par compte), fetch aussi (emploi du temps).
// Lancer depuis la racine du dépôt :  deno test --no-check --import-map=tests/push/import_map.json --allow-env tests/push/
import { db, reset } from "./faux-supabase.ts";
let handler: (r: Request) => Promise<Response>;
Object.defineProperty(Deno, "serve", { value: (h: typeof handler) => { handler = h; return {}; }, configurable: true, writable: true });
const F = await import("../../supabase/functions/closer-mcp/index.ts");

function eq(a: unknown, b: unknown, what: string) {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error(`${what}\n  obtenu : ${A}\n  attendu : ${B}`);
}
function ok(c: unknown, what: string) { if (!c) throw new Error(what); }
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const jwt = (sub: string, client_id?: string) => `${b64({ alg: "HS256" })}.${b64({ sub, client_id })}.ok`;
const A = jwt("u1", "claude"), B = jwt("u2", "claude");
let n = 0;
async function rpc(method: string, params: unknown = {}, tok = A) {
  const r = await handler(new Request("https://x.supabase.co/functions/v1/closer-mcp", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }),
  }));
  return { status: r.status, body: r.status === 202 ? null : await r.json(), headers: r.headers };
}
// deno-lint-ignore no-explicit-any
async function call(name: string, args: any = {}, tok = A): Promise<any> {
  const r = await rpc("tools/call", { name, arguments: args }, tok);
  const res = r.body.result;
  if (res.isError) return { erreur: res.content[0].text };
  return JSON.parse(res.content[0].text);
}
const items = (uid: string) => db.closer_items.filter((r) => r.user_id === uid);
const TODAY = F.todayIn("Europe/Paris");

Deno.test("sans jeton : 401 avec l'adresse de découverte OAuth", async () => {
  reset();
  const r = await handler(new Request("https://x.supabase.co/functions/v1/closer-mcp", { method: "POST", body: "{}" }));
  eq(r.status, 401, "statut");
  ok(/resource_metadata="[^"]+\/closer-mcp\/\.well-known\/oauth-protected-resource"/.test(r.headers.get("www-authenticate") || ""), "en-tête WWW-Authenticate");
  const m = await (await handler(new Request("https://x.supabase.co/functions/v1/closer-mcp/.well-known/oauth-protected-resource"))).json();
  ok(m.authorization_servers[0].endsWith("/auth/v1"), "serveur d'autorisation Supabase Auth");
});

Deno.test("jeton de session ordinaire (sans client_id) ou faux : refusé", async () => {
  reset();
  eq((await rpc("tools/list", {}, jwt("u1"))).status, 401, "session de l'appli");
  eq((await rpc("tools/list", {}, "a.b.c")).status, 401, "jeton illisible");
  eq((await rpc("tools/list", {}, `${b64({})}.${b64({ sub: "u1", client_id: "x" })}.faux`)).status, 401, "signature refusée par Supabase");
});

Deno.test("initialize, notifications et liste des outils", async () => {
  reset();
  const i = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  eq(i.body.result.protocolVersion, "2025-06-18", "version demandée reprise");
  ok(i.body.result.capabilities.tools, "outils annoncés");
  const r = await handler(new Request("https://x/functions/v1/closer-mcp", { method: "POST", headers: { Authorization: "Bearer " + A }, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) }));
  eq(r.status, 202, "notification : 202 sans corps");
  const t = (await rpc("tools/list")).body.result.tools;
  ok(t.length >= 15, "au moins 15 outils");
  ok(t.find((x: { name: string }) => x.name === "supprimer_element").annotations.destructiveHint, "suppression marquée destructrice");
  ok(t.every((x: { inputSchema: { type: string } }) => x.inputSchema.type === "object"), "schémas objets");
  eq((await rpc("inconnue")).body.error.code, -32601, "méthode inconnue");
});

Deno.test("ajouter un devoir : format identique à l'appli, visible dans la journée", async () => {
  reset();
  const r = await call("ajouter_tache", { titre: "exercices 3 à 5", matiere: "maths", date: TODAY, heure: "18:00" });
  const row = items("u1")[0];
  eq([row.data.kind, row.data.cat, row.data.subject, row.data.title, row.data.due, row.data.time, row.data.done, row.deleted], ["task", "Devoir", "Maths", "Exercices 3 à 5", TODAY, "18:00", false, false], "élément enregistré");
  ok(/^l[a-z0-9]+$/.test(r.ajoute.id), "identifiant façon Closer");
  const j = await call("voir_journee");
  eq(j.a_faire.map((x: { titre: string }) => x.titre), ["Exercices 3 à 5"], "dans la journée");
  eq(j.a_faire[0].type, "devoir", "type");
});

Deno.test("un compte ne voit ni ne modifie les éléments d'un autre", async () => {
  reset();
  const { ajoute } = await call("ajouter_tache", { titre: "secret" }, A);
  eq((await call("lister_taches", {}, B)).total, 0, "liste de B vide");
  ok((await call("cocher_tache", { id: ajoute.id }, B)).erreur, "B ne peut pas cocher la tâche de A");
  ok((await call("supprimer_element", { id: ajoute.id }, B)).erreur, "B ne peut pas la supprimer");
  eq(items("u1")[0].data.done, false, "intacte");
});

Deno.test("cocher une tâche qui se répète : copie faite + prochaine date", async () => {
  reset();
  const { ajoute } = await call("ajouter_tache", { titre: "sport", date: TODAY, repetition: "chaque_semaine" });
  const r = await call("cocher_tache", { id: ajoute.id });
  eq(r.prochaine_fois.date, F.shift(TODAY, 7), "prochaine date");
  eq(items("u1").length, 2, "une copie « faite » en plus");
  const done = items("u1").find((x) => x.data.done)!;
  eq([done.data.doneOn, "rep" in done.data], [TODAY, false], "copie faite sans répétition");
});

Deno.test("habitudes : série, annulation, hebdomadaire", async () => {
  reset();
  const { ajoutee } = await call("ajouter_habitude", { titre: "lire", jours: [1, 2, 3, 4, 5, 6, 7] });
  eq(ajoutee.rythme, "chaque jour", "7 jours = chaque jour");
  let r = await call("cocher_habitude", { id: ajoutee.id });
  eq([r.habitude.faite_aujourdhui, r.habitude.serie], [true, 1], "cochée");
  eq((await call("cocher_habitude", { id: ajoutee.id })).inchange.serie, 1, "deux fois : inchangé");
  r = await call("cocher_habitude", { id: ajoutee.id, fait: false });
  eq([r.habitude.faite_aujourdhui, r.habitude.serie], [false, 0], "annulée");
  const w = (await call("ajouter_habitude", { titre: "course", fois_par_semaine: 3 })).ajoutee;
  eq((await call("cocher_habitude", { id: w.id })).habitude.fois_cette_semaine, 1, "hebdo");
});

Deno.test("objectifs : échéance au dernier jour du mois, étapes, tâches reliées", async () => {
  reset();
  const g = (await call("ajouter_objectif", { titre: "toeic", echeance: "2027-02", etapes: ["s'inscrire", "réviser"] })).ajoute;
  eq(items("u1")[0].data.target, "2027-02-28", "fin février");
  await call("ajouter_tache", { titre: "acheter le livre", objectif_id: g.id });
  ok((await call("ajouter_tache", { titre: "x", objectif_id: "nexistepas" })).erreur, "objectif inconnu refusé");
  await call("modifier_objectif", { id: g.id, cocher_etape: 1 });
  const l = (await call("lister_objectifs")).objectifs[0];
  eq([l.etapes[0].faite, l.etapes[1].faite, l.taches_reliees.length], [true, false, 1], "étapes et tâche reliée");
});

Deno.test("supprimer : marqué supprimé (corbeille de l'appli), préférences intouchables", async () => {
  reset();
  db.closer_items.push({ user_id: "u1", id: "prefs", data: { kind: "prefs", cats: ["Perso"] }, deleted: false });
  const { ajoute } = await call("ajouter_tache", { titre: "à jeter" });
  await call("supprimer_element", { id: ajoute.id });
  const row = items("u1").find((x) => x.id === ajoute.id)!;
  eq([row.deleted, row.data], [true, null], "ligne marquée supprimée");
  ok((await call("supprimer_element", { id: "prefs" })).erreur, "prefs refusées");
  ok((await call("modifier_tache", { id: "prefs", titre: "x" })).erreur, "prefs refusées (modif)");
  eq(items("u1").find((x) => x.id === "prefs")!.deleted, false, "prefs intactes");
});

Deno.test("entrées contrôlées : dates, heures, titres vides, identifiants", async () => {
  reset();
  ok((await call("ajouter_tache", { titre: "  " })).erreur, "titre vide");
  ok((await call("ajouter_tache", { titre: "x", date: "demain" })).erreur, "date invalide");
  ok((await call("ajouter_tache", { titre: "x", date: TODAY, heure: "25:00" })).erreur, "heure invalide");
  ok((await call("cocher_tache", { id: "../../etc" })).erreur, "identifiant invalide");
  const t = (await call("ajouter_tache", { titre: "x", heure: "10:00", repetition: "chaque_jour" })).ajoute;
  eq([t.heure, t.repetition], [undefined, undefined], "sans date : ni heure ni répétition (comme l'appli)");
  const long = (await call("ajouter_tache", { titre: "a".repeat(5000) })).ajoute;
  eq(long.titre.length, 200, "titre coupé");
});

Deno.test("notes du Brouillon : écrire, lister, lire", async () => {
  reset();
  const { note_creee } = await call("ecrire_note", { titre: "Idées", texte: "ligne 1\nligne 2", dossier: "Cours" });
  const d = items("u1")[0].data;
  eq([d.kind, d.folder, d.text, d.pinned], ["note", "Cours", "ligne 1\nligne 2", false], "note au format de l'appli");
  eq((await call("lister_notes", { recherche: "ligne 2" })).total, 1, "recherche");
  eq((await call("lire_note", { id: note_creee.id })).texte, "ligne 1\nligne 2", "lecture");
});

Deno.test("emploi du temps : lu par closer-cours avec le lien des préférences", async () => {
  reset();
  eq(typeof (await call("voir_emploi_du_temps")).emploi_du_temps, "string", "non relié");
  db.closer_items.push({ user_id: "u1", id: "prefs", data: { kind: "prefs", cours: "https://ecole.example/edt.ics" }, deleted: false });
  const vrai = globalThis.fetch;
  let envoye = "";
  globalThis.fetch = (async (_u: string, o: RequestInit) => { envoye = String(o.body); return new Response(JSON.stringify({ cours: [{ d: TODAY, s: "08:30", e: "10:00", t: "Finance", l: "A201" }, { d: F.shift(TODAY, 30), s: "08:30", e: "10:00", t: "Loin" }] })); }) as typeof fetch;
  try {
    const r = await call("voir_emploi_du_temps");
    eq(r.cours.map((c: { cours: string; salle: string }) => [c.cours, c.salle]), [["Finance", "A201"]], "cours de la semaine seulement");
    ok(envoye.includes("ecole.example"), "lien transmis à closer-cours");
    eq((await call("voir_journee")).cours.length, 1, "dans la journée");
  } finally { globalThis.fetch = vrai; }
});

Deno.test("dates : répétitions mensuelles et jour de travail", () => {
  eq(F.stepRep("2027-01-31", "month", 31), "2027-02-28", "31 janvier -> 28 février");
  eq(F.stepRep("2026-12-11", "wdays"), "2026-12-14", "vendredi -> lundi");
  eq(F.nextDue("2026-12-01", "week", undefined, "2026-12-20"), "2026-12-22", "rattrape la semaine à venir");
});
