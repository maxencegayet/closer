// Closer · fonction « closer-cours » (Supabase Edge Function), 6 déc. 2026 (audit n° 5, action 1).
// Lit l'emploi du temps d'un étudiant depuis un lien iCal (.ics) : école (ex. EM Lyon), Google Agenda, Calendrier Apple…
// Un navigateur ne peut pas lire directement un fichier .ics d'un autre site (CORS) : cette fonction le fait à sa place.
//
//   POST { url: "https://…ics", tz: "Europe/Paris" }
//   -> 200 { cours: [{ d: "2026-12-07", s: "08:30", e: "10:00", t: "Finance", l: "Salle 201" }, …], n: 12 }
//      (d = jour, s/e = début/fin à l'heure de « tz », a: true = toute la journée ; du jour -7 au jour +70)
//   -> 400 lien refusé · 422 pas un calendrier · 502 site injoignable
//
// Prudences : le lien n'est jamais enregistré ni écrit dans les journaux (il donne accès à l'emploi du temps) ;
// https seulement, pas d'adresse IP ni de nom interne, 3 redirections au plus, 10 s et 3 Mo au plus ;
// la réponse ne contient que les cours lus, jamais le fichier : la fonction ne peut pas servir à lire d'autres pages.
// À déployer avec « Verify JWT » désactivé : l'appli envoie sa clé publique (sb_publishable_…), qui n'est pas un JWT.

const PAST = 7, AHEAD = 70, MAX_BYTES = 3 * 1024 * 1024, TIMEOUT = 10_000, MAX_OUT = 3000;
const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": Deno.env.get("CLOSER_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

/* ---------- lien accepté ---------- */
export function safeUrl(raw: unknown): URL | null {
  if (typeof raw !== "string" || raw.length > 2000) return null;
  let s = raw.trim();
  if (/^webcals?:\/\//i.test(s)) s = s.replace(/^webcals?:/i, "https:");
  let u: URL;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":") || h.startsWith("[")) return null;   // pas d'adresse IP
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|svc|cluster)$/.test(h) || h.endsWith(".supabase.co") && h.split(".").length > 3) return null;
  return u;
}

/* ---------- lecture du fichier .ics ---------- */
type Prop = { name: string; params: Record<string, string>; value: string };
type Ev = { uid: string; start?: Prop; end?: Prop; dur?: string; t: string; l: string; status: string; rrule?: string; exdates: Prop[]; rid?: Prop };

export function unfold(txt: string): string[] {
  return txt.replace(/\r\n|\r/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}
export function parseLine(line: string): Prop | null {
  // NOM;PARAM=valeur;PARAM="va:leur":VALEUR  (le premier « : » hors guillemets sépare la valeur)
  let i = 0, q = false;
  for (; i < line.length; i++) { const c = line[i]; if (c === '"') q = !q; else if (c === ":" && !q) break; }
  if (i >= line.length) return null;
  const head = line.slice(0, i), value = line.slice(i + 1);
  const parts: string[] = []; let cur = ""; q = false;
  for (const c of head) { if (c === '"') { q = !q; cur += c; } else if (c === ";" && !q) { parts.push(cur); cur = ""; } else cur += c; }
  parts.push(cur);
  const params: Record<string, string> = {};
  for (const p of parts.slice(1)) { const k = p.indexOf("="); if (k > 0) params[p.slice(0, k).toUpperCase()] = p.slice(k + 1).replace(/^"|"$/g, ""); }
  return { name: parts[0].toUpperCase(), params, value };
}
const unesc = (s: string) => s.replace(/\\[nN]/g, " ").replace(/\\([,;\\])/g, "$1").replace(/\s+/g, " ").trim();

export function parseIcs(txt: string): Ev[] {
  const out: Ev[] = []; let ev: Ev | null = null, depth = 0;
  for (const line of unfold(txt)) {
    if (!line) continue;
    const p = parseLine(line); if (!p) continue;
    if (p.name === "BEGIN") { if (p.value.toUpperCase() === "VEVENT" && depth === 0) ev = { uid: "", t: "", l: "", status: "", exdates: [] }; else if (ev) depth++; continue; }
    if (p.name === "END") { if (ev && depth > 0) depth--; else if (ev && p.value.toUpperCase() === "VEVENT") { out.push(ev); ev = null; } continue; }
    if (!ev || depth > 0) continue;   // VALARM et autres sous-blocs ignorés
    switch (p.name) {
      case "UID": ev.uid = p.value.trim(); break;
      case "DTSTART": ev.start = p; break;
      case "DTEND": ev.end = p; break;
      case "DURATION": ev.dur = p.value.trim(); break;
      case "SUMMARY": ev.t = unesc(p.value).slice(0, 200); break;
      case "LOCATION": ev.l = unesc(p.value).slice(0, 120); break;
      case "STATUS": ev.status = p.value.trim().toUpperCase(); break;
      case "RRULE": ev.rrule = p.value.trim(); break;
      case "EXDATE": ev.exdates.push(p); break;
      case "RECURRENCE-ID": ev.rid = p; break;
    }
  }
  return out;
}

/* ---------- heures et fuseaux ---------- */
// Noms Windows (Outlook, Exchange) les plus courants -> noms IANA
const WIN: Record<string, string> = {
  "romance standard time": "Europe/Paris", "w. europe standard time": "Europe/Berlin", "central europe standard time": "Europe/Budapest",
  "gmt standard time": "Europe/London", "utc": "UTC", "eastern standard time": "America/New_York", "pacific standard time": "America/Los_Angeles",
};
function zoneOk(tz: string) { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } }
export function ianaZone(tzid: string | undefined, fallback: string) {
  if (!tzid) return fallback;
  const t = tzid.replace(/^\/+/, "").replace(/^.*?(?=[A-Z][a-z]+\/[A-Z])/, "");   // « /mozilla.org/…/Europe/Paris » -> « Europe/Paris »
  if (zoneOk(t)) return t;
  return WIN[tzid.toLowerCase()] || fallback;
}
type Wall = { y: number; m: number; d: number; h: number; mi: number };
const fmtCache: Record<string, Intl.DateTimeFormat> = {};
function partsIn(ms: number, tz: string): Wall {
  const f = fmtCache[tz] ||= new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const o: Record<string, number> = {};
  for (const p of f.formatToParts(new Date(ms))) if (p.type !== "literal") o[p.type] = +p.value;
  return { y: o.year, m: o.month, d: o.day, h: o.hour % 24, mi: o.minute };
}
const wallMs = (w: Wall) => Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi);
// heure murale dans « tz » -> instant (deux passes : juste aussi aux changements d'heure)
export function wallToMs(w: Wall, tz: string) {
  const guess = wallMs(w);
  let ms = guess - (wallMs(partsIn(guess, tz)) - guess);
  ms = guess - (wallMs(partsIn(ms, tz)) - ms);
  return ms;
}
type When = { wall: Wall; tz: string | null; allDay: boolean };   // tz null = « Z » (UTC)
function readWhen(p: Prop | undefined, fallback: string): When | null {
  if (!p) return null;
  const v = p.value.trim(), m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(v);
  if (!m) return null;
  const wall = { y: +m[1], m: +m[2], d: +m[3], h: m[4] ? +m[4] : 0, mi: m[5] ? +m[5] : 0 };
  if (!m[4]) return { wall, tz: fallback, allDay: true };
  return { wall, tz: m[7] ? null : ianaZone(p.params.TZID, fallback), allDay: false };
}
const whenMs = (w: When) => w.tz === null ? wallMs(w.wall) : wallToMs(w.wall, w.tz);
function durMs(s: string | undefined) {
  const m = s && /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s);
  if (!m) return null;
  return (m[1] === "-" ? -1 : 1) * ((+(m[2] || 0) * 7 + +(m[3] || 0)) * 864e5 + +(m[4] || 0) * 36e5 + +(m[5] || 0) * 6e4 + +(m[6] || 0) * 1e3);
}

/* ---------- répétitions (RRULE) : quotidiennes, hebdomadaires (BYDAY), mensuelles, annuelles ---------- */
const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
function addWall(w: Wall, days: number, months = 0): Wall {
  const t = new Date(Date.UTC(w.y, w.m - 1 + months, w.d + days, w.h, w.mi));
  if (months && t.getUTCDate() !== w.d) return { ...w, d: 99 };   // 31 du mois dans un mois plus court : sauté
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: w.h, mi: w.mi };
}
const dow = (w: Wall) => new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay();
export function expand(start: When, rrule: string | undefined, untilMs: number): Wall[] {
  if (!rrule) return [start.wall];
  const r: Record<string, string> = {};
  for (const kv of rrule.split(";")) { const i = kv.indexOf("="); if (i > 0) r[kv.slice(0, i).toUpperCase()] = kv.slice(i + 1); }
  const freq = (r.FREQ || "").toUpperCase(), iv = Math.max(1, +r.INTERVAL || 1), count = r.COUNT ? +r.COUNT : Infinity;
  let until = untilMs;
  if (r.UNTIL) { const u = readWhen({ name: "UNTIL", params: {}, value: r.UNTIL }, start.tz || "UTC"); if (u) until = Math.min(until, u.allDay ? whenMs({ ...u, wall: { ...u.wall, h: 23, mi: 59 } }) : whenMs(u)); }
  const byday = (r.BYDAY || "").split(",").map((x) => DAYS.indexOf(x.replace(/^[+-]?\d+/, "").toUpperCase())).filter((x) => x >= 0);
  const out: Wall[] = [], ms = (w: Wall) => whenMs({ ...start, wall: w });
  const push = (w: Wall) => { if (w.d === 99) return true; if (ms(w) > until || out.length >= count) return false; out.push(w); return true; };
  if (freq === "DAILY") { for (let k = 0; out.length < count && k < 5000; k++) if (!push(addWall(start.wall, k * iv))) break; }
  else if (freq === "WEEKLY") {
    const days = byday.length ? byday : [dow(start.wall)];
    const monday = addWall(start.wall, -((dow(start.wall) + 6) % 7));
    outer: for (let wk = 0; wk < 1000; wk++) {
      for (const d of [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))) {
        const w = addWall(monday, wk * 7 * iv + (d + 6) % 7);
        if (ms(w) < ms(start.wall)) continue;
        if (!push(w)) break outer;
      }
    }
  } else if (freq === "MONTHLY") { for (let k = 0; out.length < count && k < 600; k++) if (!push(addWall(start.wall, 0, k * iv))) break; }
  else if (freq === "YEARLY") { for (let k = 0; out.length < count && k < 50; k++) if (!push(addWall(start.wall, 0, k * 12 * iv))) break; }
  else out.push(start.wall);
  return out;
}

/* ---------- les cours, dans le fuseau de l'appareil ---------- */
export type Cours = { d: string; s?: string; e?: string; a?: true; t: string; l?: string };
const z = (n: number) => String(n).padStart(2, "0");
const day = (w: Wall) => `${w.y}-${z(w.m)}-${z(w.d)}`, hm = (w: Wall) => `${z(w.h)}:${z(w.mi)}`;

export function coursFrom(txt: string, tz: string, nowMs = Date.now()): Cours[] {
  if (!zoneOk(tz)) tz = "Europe/Paris";
  const today = partsIn(nowMs, tz), from = wallToMs({ ...today, h: 0, mi: 0 }, tz) - PAST * 864e5, to = from + (PAST + AHEAD) * 864e5;
  const evs = parseIcs(txt);
  // remplacements d'une séance d'une série (RECURRENCE-ID) : « uid|instant d'origine »
  const moved = new Set<string>();
  for (const e of evs) if (e.rid) { const w = readWhen(e.rid, tz); if (w) moved.add(e.uid + "|" + whenMs(w)); }
  const out: Cours[] = [];
  for (const e of evs) {
    if (e.status === "CANCELLED") continue;
    const st = readWhen(e.start, tz); if (!st) continue;
    const en = readWhen(e.end, tz), len = en ? whenMs(en) - whenMs(st) : (durMs(e.dur) ?? (st.allDay ? 864e5 : 0));
    const ex = new Set<number>(), exDays = new Set<string>();   // EXDATE précise (instant) ou jour entier
    for (const p of e.exdates) for (const v of p.value.split(",")) { const w = readWhen({ ...p, value: v.trim() }, st.tz || tz); if (w) { if (w.allDay) exDays.add(day(w.wall)); else ex.add(whenMs(w)); } }
    for (const w of expand(st, e.rid ? undefined : e.rrule, to)) {
      const t0 = whenMs({ ...st, wall: w });
      if (t0 + Math.max(len, 0) < from || t0 > to || ex.has(t0) || exDays.has(day(w))) continue;
      if (!e.rid && e.rrule && moved.has(e.uid + "|" + t0)) continue;
      const title = e.t || "Cours";
      if (st.allDay) {
        const n = Math.max(1, Math.round(len / 864e5));
        for (let k = 0; k < n && k < 31; k++) out.push({ d: day(addWall(w, k)), a: true, t: title, ...(e.l ? { l: e.l } : {}) });
        continue;
      }
      const a = partsIn(t0, tz), b = partsIn(t0 + Math.max(len, 0), tz);
      out.push({ d: day(a), s: hm(a), ...(len > 0 && day(a) === day(b) ? { e: hm(b) } : {}), t: title, ...(e.l ? { l: e.l } : {}) });
      if (out.length > MAX_OUT) break;
    }
  }
  const lo = day(partsIn(from, tz)), hi = day(partsIn(to, tz));
  return out.filter((c) => c.d >= lo && c.d <= hi)
    .sort((x, y) => x.d.localeCompare(y.d) || (x.a ? -1 : 0) - (y.a ? -1 : 0) || (x.s || "").localeCompare(y.s || "") || x.t.localeCompare(y.t))
    .slice(0, MAX_OUT);
}

/* ---------- téléchargement prudent ---------- */
async function download(u: URL): Promise<string> {
  let url = u;
  for (let hop = 0; hop < 4; hop++) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT);
    try {
      const r = await fetch(url, { redirect: "manual", signal: ctl.signal, headers: { "Accept": "text/calendar, text/plain, */*", "User-Agent": "Closer-calendrier/1.0" } });
      if (r.status >= 300 && r.status < 400) {
        const next = safeUrl(new URL(r.headers.get("location") || "", url).href);
        await r.body?.cancel();
        if (!next) throw new Error("redirection refusée");
        url = next; continue;
      }
      if (!r.ok || !r.body) throw new Error("statut " + r.status);
      const reader = r.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        size += value.length; if (size > MAX_BYTES) { await reader.cancel(); throw new Error("fichier trop gros"); }
        chunks.push(value);
      }
      const all = new Uint8Array(size); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      return new TextDecoder().decode(all);
    } finally { clearTimeout(timer); }
  }
  throw new Error("trop de redirections");
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "POST attendu" }, 405);
  let body: { url?: unknown; tz?: unknown };
  try { body = await req.json(); } catch { return json({ error: "corps illisible" }, 400); }
  const u = safeUrl(body.url);
  if (!u) return json({ error: "lien refusé : il doit commencer par https:// (ou webcal://)" }, 400);
  const tz = typeof body.tz === "string" && zoneOk(body.tz) ? body.tz : "Europe/Paris";
  let txt: string;
  try { txt = await download(u); }
  catch (e) { console.log("closer-cours : téléchargement impossible (" + ((e as Error).name === "AbortError" ? "délai dépassé" : (e as Error).message) + ")"); return json({ error: "site injoignable" }, 502); }
  if (!/BEGIN:VCALENDAR/i.test(txt.slice(0, 4096))) return json({ error: "ce lien ne donne pas un calendrier (.ics)" }, 422);
  const cours = coursFrom(txt, tz);
  return json({ cours, n: cours.length });
}

Deno.serve(handle);
