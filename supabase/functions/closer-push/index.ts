// Closer · fonction « closer-push » (Supabase Edge Function).
// Appelée chaque minute par pg_cron. Envoie :
//   - les rappels des tâches qui ont une heure (le jour J, à l'heure dite, une seule fois) ;
//   - les rappels des habitudes qui ont une heure (chaque jour où elles ne sont pas encore faites) ;
//   - le récap du matin et le récap du soir (ce qui est prévu demain), aux heures choisies dans les Réglages de Closer ;
//   - (6 déc.) l'emploi du temps : un rappel avant chaque cours (prefs.coursRap minutes avant, avec la salle) et une
//     notification quand un cours des 7 prochains jours change d'horaire ou de salle, est annulé ou ajouté.
//     Le serveur relit l'emploi du temps au plus toutes les 3 h par la fonction closer-cours et garde les cours des
//     15 prochains jours dans closer_cours_cache (jamais le lien : seulement son empreinte, pour savoir s'il a changé).
// GET  -> renvoie la clé publique (et crée les clés au tout premier appel).
// POST {"test": "<endpoint>"} + jeton de l'utilisateur connecté -> notification d'essai à SON appareil.
// POST (pg_cron) + en-tête x-closer-cron = closer_push_config.cron_key -> envoi des rappels.
// Sécurité (26 nov.) : l'adresse de la fonction est publique ; sans la clé du cron, personne ne peut lancer
// les envois, et l'essai n'est possible que pour un appareil du compte connecté.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

// Clé serveur fournie automatiquement par Supabase (ancien ou nouveau format de clés)
function serverKey() {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    return (keys.default || Object.values(keys)[0]) as string;
  } catch { return ""; }
}
const sb = createClient(Deno.env.get("SUPABASE_URL")!, serverKey());
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

// Clés VAPID : créées une fois, rangées dans closer_push_config (illisible depuis les téléphones).
let CRON_KEY = "";   // clé partagée avec pg_cron (supabase/securite.sql), lue avec les clés VAPID
async function vapid() {
  let { data } = await sb.from("closer_push_config").select("public_key,private_key,cron_key").eq("id", 1).maybeSingle();
  if (!data) {
    const k = webpush.generateVAPIDKeys();
    await sb.from("closer_push_config").insert({ id: 1, public_key: k.publicKey, private_key: k.privateKey });
    ({ data } = await sb.from("closer_push_config").select("public_key,private_key,cron_key").eq("id", 1).single());
  }
  CRON_KEY = (data as { cron_key?: string }).cron_key || "";
  webpush.setVapidDetails("mailto:closer.todo.app@gmail.com", data!.public_key, data!.private_key);
  return data!.public_key as string;
}
// comparaison en temps constant (ne laisse pas deviner la clé caractère par caractère)
function same(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// Date et heure locales d'un fuseau : { date: "2026-11-24", hm: "08:05" }
function local(tz: string) {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date());
  } catch { return local("Europe/Paris"); }
  const g = (t: string) => parts.find((p) => p.type === t)!.value;
  return { date: `${g("year")}-${g("month")}-${g("day")}`, hm: `${g("hour")}:${g("minute")}` };
}
const mins = (hm: string) => +hm.slice(0, 2) * 60 + +hm.slice(3, 5);
const isHM = (s: unknown) => typeof s === "string" && /^\d\d:\d\d$/.test(s);
// lundi de la semaine d'une date « AAAA-MM-JJ »
function monday(date: string) {
  const d = new Date(date + "T12:00:00Z"), k = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - k);
  return d.toISOString().slice(0, 10);
}

type Sub = { endpoint: string; user_id: string; p256dh: string; auth: string; tz: string; morning: string | null; last_morning: string | null; evening?: string | null };
// lendemain d'une date « AAAA-MM-JJ »
function nextDay(date: string) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
// habitudes « certains jours » : d.days = jours prévus (1 = lundi … 7 = dimanche) ; absent = chaque jour
const isoDow = (date: string) => ((new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7) + 1;
const hasDays = (d: { days?: unknown }) => Array.isArray(d.days) && d.days.length > 0 && d.days.length < 7;
const habDue = (d: { days?: number[] }, date: string) => !hasDays(d) || d.days!.includes(isoDow(date));
function prevDue(d: { days?: number[] }, date: string) {
  let x = date;
  for (let i = 0; i < 7; i++) { const t = new Date(x + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - 1); x = t.toISOString().slice(0, 10); if (habDue(d, x)) return x; }
  return x;
}
const capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const short = (s: string) => (s.length > 28 ? s.slice(0, 27).trimEnd() + "…" : s);
type Msg = { title: string; body: string; tag: string; url: string };

/* ---------- emploi du temps ---------- */
type Cours = { d: string; s?: string; e?: string; t: string; l?: string; a?: boolean };
type Chg = { k: "mod" | "new" | "del"; x: Cours; was?: { s: string; e: string; l: string } };
const COURS_EVERY = 3 * 3600e3, COURS_DAYS = 15, CHG_DAYS = 7;
async function sha(s: string) {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}
function addDays(date: string, n: number) {
  const d = new Date(date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
function keyed(l: Cours[], from: string, to: string) {
  const m = new Map<string, Cours>(), n: Record<string, number> = {};
  for (const x of l) {
    if (!x || x.d < from || x.d > to || typeof x.t !== "string") continue;
    const b = x.d + "|" + x.t; n[b] = (n[b] || 0) + 1; m.set(b + "|" + n[b], x);
  }
  return m;
}
// changements entre deux lectures (même logique que l'appli, js/cours-suivi.js), sur les 7 prochains jours
export function coursChanges(old: Cours[], cur: Cours[], today: string): Chg[] {
  const to = addDays(today, CHG_DAYS), O = keyed(old, today, to), N = keyed(cur, today, to), out: Chg[] = [];
  const daysO = new Set([...O.values()].map((x) => x.d));
  for (const [k, x] of N) {
    const o = O.get(k);
    if (o) {
      if ((o.s || "") !== (x.s || "") || (o.e || "") !== (x.e || "") || (o.l || "") !== (x.l || "")) out.push({ k: "mod", x, was: { s: o.s || "", e: o.e || "", l: o.l || "" } });
    } else if (daysO.has(x.d)) out.push({ k: "new", x });
  }
  for (const [k, o] of O) if (!N.has(k)) out.push({ k: "del", x: o, was: { s: o.s || "", e: o.e || "", l: o.l || "" } });
  return out.sort((a, b) => a.x.d.localeCompare(b.x.d) || (a.x.s || "").localeCompare(b.x.s || ""));
}
const DOW = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
function dayTxt(d: string, today: string) {
  if (d === today) return "aujourd'hui";
  if (d === addDays(today, 1)) return "demain";
  return DOW[new Date(d + "T12:00:00Z").getUTCDay()] + " " + +d.slice(8, 10);
}
export function chgText(c: Chg, today: string) {
  const x = c.x, j = dayTxt(x.d, today);
  if (c.k === "del") return `${x.t} (${j}) annulé`;
  if (c.k === "new") return `${x.t} (${j}, ${x.s || "journée"}) ajouté`;
  const w = c.was!, p: string[] = [];
  if (w.s !== (x.s || "")) p.push(`${x.s || "?"} au lieu de ${w.s || "?"}`);
  if (w.l !== (x.l || "")) p.push(x.l ? `en ${x.l}` : "sans salle");
  if (!p.length) p.push(`fin à ${x.e || "?"}`);
  return `${x.t} (${j}) : ${p.join(", ")}`;
}
// lit l'emploi du temps par la fonction closer-cours (même lecture que l'appli)
async function readCours(url: string, tz: string): Promise<Cours[] | null> {
  try {
    const r = await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/closer-cours", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, tz }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return Array.isArray(j.cours) ? j.cours : null;
  } catch { return null; }
}
// les cours du compte (cache de 3 h) et les changements repérés à cette lecture
async function coursOf(uid: string, url: string, tz: string, today: string): Promise<{ cours: Cours[]; chg: Chg[] }> {
  const h = await sha(url);
  const { data: c } = await sb.from("closer_cours_cache").select("h,at,cours").eq("user_id", uid).maybeSingle();
  const fresh = c && c.h === h && Date.now() - new Date(c.at).getTime() < COURS_EVERY;
  if (fresh) return { cours: c!.cours || [], chg: [] };
  const got = await readCours(url, tz);
  if (!got) return { cours: c && c.h === h ? c.cours || [] : [], chg: [] };   // site injoignable : on garde l'ancienne lecture
  const cours = got.filter((x) => x && x.d >= today && x.d <= addDays(today, COURS_DAYS));
  const chg = c && c.h === h ? coursChanges(c.cours || [], cours, today) : [];
  const row = { user_id: uid, h, at: new Date().toISOString(), cours };
  if (c) await sb.from("closer_cours_cache").update(row).eq("user_id", uid);
  else await sb.from("closer_cours_cache").insert(row);
  return { cours, chg };
}

async function send(sub: Sub, m: Msg) {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(m), { TTL: 3600, urgency: "high" });
    return true;
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await sb.from("closer_push").delete().eq("endpoint", sub.endpoint); // appareil désabonné
    console.error("envoi", code, (e as Error).message);
    return false;
  }
}

// Marque un envoi ; renvoie false s'il avait déjà été fait (deux appels simultanés n'envoient qu'une fois).
async function claim(user_id: string, item_id: string, slot: string) {
  const { error } = await sb.from("closer_push_sent").insert({ user_id, item_id, slot });
  return !error;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const publicKey = await vapid();
  if (req.method === "GET") return json({ publicKey });

  let body: { test?: string } = {};
  try { body = await req.json(); } catch { /* appel du cron : corps vide */ }

  // Notification d'essai : seulement pour un appareil du compte connecté (jeton de session vérifié)
  if (body.test) {
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: who } = jwt ? await sb.auth.getUser(jwt) : { data: null };
    const uid = who?.user?.id;
    if (!uid) return json({ ok: false, error: "connexion requise" }, 401);
    const { data: s } = await sb.from("closer_push").select("*").eq("endpoint", body.test).eq("user_id", uid).maybeSingle();
    if (!s) return json({ ok: false, error: "appareil inconnu" }, 404);
    const ok = await send(s as Sub, { title: "Closer", body: "Les notifications fonctionnent.", tag: "test", url: "./#jour" });
    return json({ ok });
  }

  // Envoi des rappels : réservé à pg_cron, qui présente la clé partagée
  if (CRON_KEY && !same(req.headers.get("x-closer-cron") || "", CRON_KEY)) return json({ ok: false, error: "refusé" }, 401);

  const { data: subs } = await sb.from("closer_push").select("*");
  const byUser = new Map<string, Sub[]>();
  for (const s of (subs || []) as Sub[]) byUser.set(s.user_id, [...(byUser.get(s.user_id) || []), s]);

  let sent = 0;
  for (const [uid, list] of byUser) {
    const L = local(list[0].tz || "Europe/Paris"), now = mins(L.hm);
    const { data: rows } = await sb.from("closer_items").select("id,data")
      .eq("user_id", uid).eq("deleted", false).in("data->>kind", ["task", "daily", "weekly", "prefs"]);
    const all = (rows || []).filter((r) => r.data);
    const open = all.filter((r) => r.data.kind === "task" && !r.data.done);
    const habits = all.filter((r) => r.data.kind === "daily" || r.data.kind === "weekly");
    const msgs: Msg[] = [];

    // Emploi du temps : rappels avant les cours et changements (seulement si un lien iCal est enregistré)
    const prefs = all.find((r) => r.data.kind === "prefs")?.data || {};
    let todayCours: Cours[] = [];
    if (typeof prefs.cours === "string" && prefs.cours) {
      const { cours, chg } = await coursOf(uid, prefs.cours, list[0].tz || "Europe/Paris", L.date);
      todayCours = cours.filter((x) => x.d === L.date);
      const rap = [5, 10, 15, 30].includes(prefs.coursRap) ? prefs.coursRap as number : 0;
      if (rap) for (const x of todayCours) {
        if (x.a || !isHM(x.s)) continue;
        const left = mins(x.s!) - now;
        if (left > rap || left <= 0) continue;   // dans les « rap » minutes avant le début (rattrape un appel manqué)
        if (!(await claim(uid, "cours", `${x.d} ${x.s} ${x.t}`.slice(0, 200)))) continue;
        msgs.push({ title: `${left <= 1 ? "Maintenant" : "Dans " + left + " min"} : ${short(x.t)}`, body: x.s + (x.e ? " – " + x.e : "") + (x.l ? " · " + x.l : ""), tag: "c-" + x.d + x.s, url: "./#jour" });
      }
      if (chg.length) {
        const txt = chg.map((c) => chgText(c, L.date));
        if (await claim(uid, "edt", `${L.date} ${(await sha(txt.join("\n"))).slice(0, 16)}`)) {
          msgs.push({ title: chg.length > 1 ? `Emploi du temps : ${chg.length} changements` : "Emploi du temps modifié",
            body: txt.slice(0, 3).join(" · ") + (chg.length > 3 ? " …" : ""), tag: "edt", url: "./#jour/" + chg[0].x.d });
        }
      }
    }

    // Rappels à l'heure : le jour J, dans l'heure qui suit l'heure prévue (rattrape un appel manqué)
    for (const r of open) {
      const d = r.data;
      if (d.due !== L.date || !isHM(d.time)) continue;
      const late = now - mins(d.time);
      if (late < 0 || late > 60) continue;
      if (!(await claim(uid, r.id, `${d.due} ${d.time}`))) continue;
      const t = String(d.title || "Tâche");
      msgs.push({ title: t.charAt(0).toUpperCase() + t.slice(1), body: `Rappel de ${d.time}${d.cat === "Devoir" && d.subject ? " · " + d.subject : ""}`, tag: "t-" + r.id, url: "./#ouvrir/" + encodeURIComponent(r.id) });
    }

    // Rappels des habitudes : chaque jour à l'heure dite, tant que ce n'est pas fait
    const mon = monday(L.date);
    for (const r of habits) {
      const d = r.data;
      if (!isHM(d.time)) continue;
      const late = now - mins(d.time);
      if (late < 0 || late > 60) continue;
      const dones: string[] = Array.isArray(d.dones) ? d.dones : [];
      let body = "À faire aujourd'hui";
      if (d.kind === "daily") {
        if (!habDue(d, L.date)) continue; // pas prévue aujourd'hui
        if (d.lastDone === L.date || dones.includes(L.date)) continue;
        // la série ne compte que si la dernière fois était le jour prévu précédent
        if ((d.streak || 0) > 1 && d.lastDone === prevDue(d, L.date)) body = hasDays(d) ? `Garde ta série : ${d.streak} fois de suite` : `Garde ta série de ${d.streak} jours`;
      } else {
        if (dones.includes(L.date)) continue;
        const n = dones.filter((x) => x >= mon && x <= L.date).length, target = d.target || 1;
        if (n >= target) continue;
        body = `${n} sur ${target} cette semaine`;
      }
      if (!(await claim(uid, r.id, `${L.date} ${d.time}`))) continue;
      const t = String(d.title || "Habitude");
      msgs.push({ title: t.charAt(0).toUpperCase() + t.slice(1), body, tag: "h-" + r.id, url: "./#ouvrir/" + encodeURIComponent(r.id) });
    }

    // Récap du matin : une fois par jour, à l'heure choisie (ou jusqu'à 2 h après)
    const m = list.find((s) => isHM(s.morning))?.morning;
    if (m && now >= mins(m) && now - mins(m) <= 120 && list.every((s) => s.last_morning !== L.date)) {
      await sb.from("closer_push").update({ last_morning: L.date }).eq("user_id", uid);
      const today = open.filter((r) => r.data.due === L.date).length;
      const late = open.filter((r) => typeof r.data.due === "string" && r.data.due && r.data.due < L.date).length;
      const nc = todayCours.length, first = todayCours.find((x) => !x.a && isHM(x.s));
      if ((today || late || nc) && (await claim(uid, "matin", L.date))) {
        const parts: string[] = [];
        if (nc) parts.push(`${nc} cours${first ? " (premier à " + first.s + (first.l ? ", " + first.l : "") + ")" : ""}`);
        if (today) parts.push(`${today} ${today > 1 ? "tâches" : "tâche"} pour aujourd'hui`);
        if (late) parts.push(`${late} en retard`);
        const b = parts.length > 2 ? parts.slice(0, -1).join(", ") + " et " + parts[parts.length - 1] : parts.join(" et ");
        msgs.push({ title: "Ta journée", body: b.charAt(0).toUpperCase() + b.slice(1) + ".", tag: "matin", url: "./#jour" });
      }
    }

    // Récap du soir : ce qui est prévu demain, une fois par soir, à l'heure choisie (ou jusqu'à 2 h après).
    // (colonne « evening » : si elle n'existe pas encore dans la base, il n'y a simplement pas de récap du soir)
    const ev = list.find((s) => isHM(s.evening))?.evening;
    if (ev && now >= mins(ev) && now - mins(ev) <= 120) {
      const tmw = nextDay(L.date);
      const next = open.filter((r) => r.data.due === tmw)
        .sort((a, b) => (b.data.prio ? 1 : 0) - (a.data.prio ? 1 : 0) || String(a.data.time || "99").localeCompare(String(b.data.time || "99")));
      if (next.length && (await claim(uid, "soir", L.date))) {
        const names = next.slice(0, 3).map((r) => short(capFirst(String(r.data.title || "Tâche"))));
        const rest = next.length - names.length;
        const list2 = rest > 0 ? names.join(", ") + ` et ${rest} ${rest > 1 ? "autres" : "autre"}` : names.length > 1 ? names.slice(0, -1).join(", ") + " et " + names[names.length - 1] : names[0];
        msgs.push({ title: next.length > 1 ? `Demain : ${next.length} tâches` : "Demain : 1 tâche", body: list2 + ".", tag: "soir", url: "./#jour/" + tmw });
      }
    }

    for (const msg of msgs) for (const s of list) if (await send(s, msg)) sent++;
  }

  // Ménage : on ne garde pas l'historique des envois au-delà de 30 jours
  await sb.from("closer_push_sent").delete().lt("sent_at", new Date(Date.now() - 30 * 864e5).toISOString());
  return json({ ok: true, sent });
});
