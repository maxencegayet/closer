-- Closer · emploi du temps côté serveur (6 déc. 2026) : rappel avant chaque cours et changements annoncés.
-- La fonction closer-push relit l'emploi du temps (par closer-cours) au plus toutes les 3 h et garde ici
-- les cours des 15 prochains jours, pour repérer les changements d'une lecture à l'autre.
-- Le lien iCal n'est jamais rangé ici : seulement son empreinte SHA-256 (h), pour savoir s'il a changé.
-- Pas de règle d'accès : seule la fonction (clé serveur) y touche.
create table if not exists public.closer_cours_cache (
  user_id uuid primary key references auth.users(id) on delete cascade,
  h text not null,
  at timestamptz not null default now(),
  cours jsonb not null default '[]'::jsonb
);
alter table public.closer_cours_cache enable row level security;

-- 6 déc. 2026 : l'export des tâches vers un calendrier (closer-ics) est retiré.
drop function if exists public.closer_ics_token(boolean);
drop table if exists public.closer_ics;
