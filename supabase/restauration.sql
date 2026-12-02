-- Closer · remettre des éléments depuis la copie hebdomadaire (audit n° 5, action 9).
-- Essai à blanc fait le 2 déc. 2026 sur la copie du 30 nov. : un élément supprimé est bien revenu (deleted = false)
-- et son heure de modification a avancé, donc les appareils du compte le reçoivent à la synchro suivante.
-- (L'essai a été annulé : rien n'a changé dans les données.)
-- À coller dans Supabase › SQL Editor. Remplacer les valeurs entre < >. Ne jamais lancer sans relire.

-- 1. Voir les copies disponibles (4 au plus, une par lundi)
select archived_on, count(*) as lignes, count(distinct user_id) as comptes
from public.closer_items_archive group by 1 order by 1 desc;

-- 2. Trouver le compte (par e-mail) puis les éléments perdus : présents dans la copie, supprimés ou absents aujourd'hui
-- select id from auth.users where email = '<e-mail>';
-- select a.id, a.data->>'kind' as genre, a.data->>'title' as titre, i.deleted as supprime_aujourdhui
-- from public.closer_items_archive a left join public.closer_items i on i.user_id = a.user_id and i.id = a.id
-- where a.archived_on = '<AAAA-MM-JJ>' and a.user_id = '<uuid>' and not a.deleted and (i.id is null or i.deleted);

-- 3. Remettre UN élément (ou enlever « and id = … » pour tout le compte : écrase les modifications faites depuis la copie)
-- insert into public.closer_items (user_id, id, data, deleted)
--   select user_id, id, data, deleted from public.closer_items_archive
--   where archived_on = '<AAAA-MM-JJ>' and user_id = '<uuid>' and id = '<id>'
-- on conflict (user_id, id) do update set data = excluded.data, deleted = excluded.deleted;
-- Le déclencheur closer_items_touch avance updated_at : l'appareil reçoit l'élément à sa prochaine synchro.
-- Les photos des notes ne sont pas dans la copie : elles restent dans le seau « closer-photos » tant qu'une note y renvoie (1 h de grâce).
