-- Closer · connecteur Claude (7 déc. 2026). À exécuter une fois dans Supabase › SQL Editor, APRÈS les autres scripts.
-- Relançable sans risque. Rien de ce qui existe n'est effacé.
--
-- Pourquoi : quand un utilisateur relie Closer à Claude, Supabase Auth (serveur OAuth 2.1) donne à Claude un jeton
-- au nom de cet utilisateur. Ce jeton marche aussi directement sur l'API de la base, pas seulement par la fonction
-- closer-mcp. Les limites doivent donc être posées ici, dans la base. Un jeton OAuth se reconnaît à son claim
-- « client_id » (absent des sessions ordinaires de l'appli).
--
-- Avec un jeton OAuth :
--   - closer_items : lecture de ses éléments (préférences comprises, pour l'emploi du temps) ; écriture seulement
--     des tâches, habitudes, objectifs et notes, jamais des préférences ; pas d'effacement définitif
--     (une suppression marque l'élément « supprimé » : il part dans la corbeille de l'appli) ;
--   - notifications (closer_push), photos et fichiers (seau closer-photos), suppression du compte : interdits.
-- Les sessions ordinaires de l'appli ne changent pas.

create or replace function public.closer_oauth() returns boolean language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'client_id', '') <> '';
$$;

-- 1. Éléments
drop policy if exists "connecteur : ecrire" on public.closer_items;
drop policy if exists "connecteur : modifier" on public.closer_items;
drop policy if exists "connecteur : pas d'effacement" on public.closer_items;
create policy "connecteur : ecrire" on public.closer_items as restrictive for insert to authenticated
  with check (not public.closer_oauth()
              or (id <> 'prefs' and (deleted or data ->> 'kind' in ('task','daily','weekly','goal','note'))));
create policy "connecteur : modifier" on public.closer_items as restrictive for update to authenticated
  using (not public.closer_oauth() or (id <> 'prefs' and (data is null or data ->> 'kind' in ('task','daily','weekly','goal','note'))))
  with check (not public.closer_oauth()
              or (id <> 'prefs' and (deleted or data ->> 'kind' in ('task','daily','weekly','goal','note'))));
create policy "connecteur : pas d'effacement" on public.closer_items as restrictive for delete to authenticated
  using (not public.closer_oauth());

-- 2. Notifications
drop policy if exists "connecteur : pas les notifications" on public.closer_push;
create policy "connecteur : pas les notifications" on public.closer_push as restrictive for all to authenticated
  using (not public.closer_oauth()) with check (not public.closer_oauth());

-- 3. Photos et fichiers du Brouillon
drop policy if exists "closer-photos : pas le connecteur" on storage.objects;
create policy "closer-photos : pas le connecteur" on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'closer-photos' or not public.closer_oauth())
  with check (bucket_id <> 'closer-photos' or not public.closer_oauth());

-- 4. « Supprimer mon compte » : seulement depuis l'appli
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.closer_oauth() then
    raise exception 'Closer : le compte se supprime depuis l''appli' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ===== Vérification =====
select (select count(*) from pg_policies where policyname like 'connecteur%' or policyname = 'closer-photos : pas le connecteur') as regles;  -- 5 attendues
