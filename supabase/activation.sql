-- Closer · mesure de l'activation (audit n° 5, 2 déc. 2026). Exécuté le 2 déc.
-- Ajoute l'événement anonyme « sheet_open » : la fiche d'ajout a été ouverte au moins une fois sur cet appareil.
-- Le retour le lendemain (« J+1 ») se calcule à partir des « open » existants : voir point-du-dimanche.sql.
alter table public.closer_events drop constraint if exists closer_events_ev_check;
alter table public.closer_events add constraint closer_events_ev_check
  check (ev = any (array['open','first_item','active','signup','sheet_open']));
