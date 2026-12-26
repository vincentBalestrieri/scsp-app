-- Groupes de discussion et messages privés (Vince, 26/12).
-- Lancé sur une base de test, jamais sur la vraie.
\set ON_ERROR_STOP 1
-- a = administrateur, d = dirigeant, 1 2 3 = membres.
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'admin@t.fr', '{"prenom":"Admin"}'),
 ('00000000-0000-0000-0000-00000000000d', 'dir@t.fr', '{"prenom":"Dir"}'),
 ('00000000-0000-0000-0000-000000000001', 'm1@t.fr', '{"prenom":"M1"}'),
 ('00000000-0000-0000-0000-000000000002', 'm2@t.fr', '{"prenom":"M2"}'),
 ('00000000-0000-0000-0000-000000000003', 'm3@t.fr', '{"prenom":"M3"}');
update public.profils set statut = 'valide';
update public.profils set role = 'dirigeant' where id = '00000000-0000-0000-0000-00000000000d';
insert into public.groupes (nom, description, cree_par) values ('Éducateurs', 'Les coachs', '00000000-0000-0000-0000-00000000000a');
insert into public.groupe_membres (groupe_id, user_id) select id, u::uuid from public.groupes,
  unnest(array['00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000001']) u;
insert into public.messages (fil, user_id, texte)
  select 'groupe:' || id, '00000000-0000-0000-0000-00000000000d', 'réunion mardi' from public.groupes;
insert into public.messages (fil, user_id, texte) values
 ('prive:00000000-0000-0000-0000-000000000001:00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'salut M2'),
 ('prive:00000000-0000-0000-0000-000000000001:00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'salut M1'),
 ('prive:00000000-0000-0000-0000-000000000001:00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000001', 'question au dirigeant');
insert into public.messages (fil, user_id, texte, photo) values
 ('prive:00000000-0000-0000-0000-000000000001:00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', '',
  '00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222_800x600.jpg');
insert into storage.objects (bucket_id, name, owner) values
 ('photos', '00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222_800x600.jpg', '00000000-0000-0000-0000-000000000001');
grant select on storage.objects to authenticated;

create or replace function pg_temp.comme(u text, requete text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', u, true);
  set local role authenticated;
  begin execute requete into r; exception when others then r := 'REFUS : ' || sqlerrm; end;
  reset role;
  return coalesce(r, '(rien)');
end $$;
-- Les fils lus, avec des noms courts (les identifiants raccourcis à leur dernier caractère).
\set fils 'select string_agg(f, '','' order by f) from (select distinct regexp_replace(fil, ''0{8}-0{4}-0{4}-0{4}-0{11}'', '''', ''g'') f from public.messages) x'
\set ecrit 'with x as (insert into public.messages (fil, texte) values (%L, ''x'') returning 1) select count(*)::text from x'
\set p12 'prive:00000000-0000-0000-0000-000000000001:00000000-0000-0000-0000-000000000002'
\set p23 'prive:00000000-0000-0000-0000-000000000002:00000000-0000-0000-0000-000000000003'
\set p32 'prive:00000000-0000-0000-0000-000000000003:00000000-0000-0000-0000-000000000002'
\set p13 'prive:00000000-0000-0000-0000-000000000001:00000000-0000-0000-0000-000000000003'
\set A '00000000-0000-0000-0000-00000000000a'
\set D '00000000-0000-0000-0000-00000000000d'
\set M1 '00000000-0000-0000-0000-000000000001'
\set M2 '00000000-0000-0000-0000-000000000002'
\set M3 '00000000-0000-0000-0000-000000000003'

select '01. M1 (groupe + 3 privés) lit', pg_temp.comme(:'M1', :'fils');
select '02. M2 lit', pg_temp.comme(:'M2', :'fils');
select '03. Admin (pas dans le groupe) lit', pg_temp.comme(:'A', :'fils');
select '04. Admin voit groupes / membres', pg_temp.comme(:'A', 'select count(*) || '' / '' || (select count(*) from public.groupe_membres) from public.groupes');
select '05. M2 voit groupes / membres', pg_temp.comme(:'M2', 'select count(*) || '' / '' || (select count(*) from public.groupe_membres) from public.groupes');
select '06. M1 voit groupes / membres', pg_temp.comme(:'M1', 'select count(*) || '' / '' || (select count(*) from public.groupe_membres) from public.groupes');
select '07. M2 écrit dans le groupe', pg_temp.comme(:'M2', format(:'ecrit', (select 'groupe:' || id from public.groupes limit 1)));
select '08. M1 écrit dans le groupe', pg_temp.comme(:'M1', format(:'ecrit', (select 'groupe:' || id from public.groupes limit 1)));
select '09. M2 écrit à M3', pg_temp.comme(:'M2', format(:'ecrit', :'p23'));
select '10. M2 écrit à M3 (ordre inversé)', pg_temp.comme(:'M2', format(:'ecrit', :'p32'));
select '11. M2 écrit entre M1 et M3', pg_temp.comme(:'M2', format(:'ecrit', :'p13'));
select '12. Fil privé mal formé', pg_temp.comme(:'M2', format(:'ecrit', 'prive:abc:def'));
select '13. Fil de groupe mal formé', pg_temp.comme(:'M2', format(:'ecrit', 'groupe:abc'));
select '14. M1 crée un groupe', pg_temp.comme(:'M1', $q$with x as (insert into public.groupes (nom) values ('X') returning 1) select count(*)::text from x$q$);
select '15. Dirigeant crée un groupe', pg_temp.comme(:'D', $q$with x as (insert into public.groupes (nom) values ('X') returning 1) select count(*)::text from x$q$);
select '16. Admin crée un groupe', pg_temp.comme(:'A', $q$with x as (insert into public.groupes (nom) values ('Buvette') returning 1) select count(*)::text from x$q$);
select '17. Admin y ajoute M2 et M3', pg_temp.comme(:'A', $q$with x as (insert into public.groupe_membres (groupe_id, user_id) select id, u::uuid from public.groupes, unnest(array['00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003']) u where nom = 'Buvette' returning 1) select count(*)::text from x$q$);
select '18. M2 renomme son groupe', pg_temp.comme(:'M2', $q$with x as (update public.groupes set nom = 'Pirate' where nom = 'Buvette' returning 1) select count(*)::text from x$q$);
select '19. M2 s''ajoute au groupe Éducateurs', pg_temp.comme(:'M2', format($q$with x as (insert into public.groupe_membres (groupe_id, user_id) values (%s, '00000000-0000-0000-0000-000000000002') returning 1) select count(*)::text from x$q$, (select id from public.groupes where nom = 'Éducateurs')));
select '20. Admin renomme le groupe', pg_temp.comme(:'A', $q$with x as (update public.groupes set nom = 'Buvette du samedi' where nom = 'Buvette' returning 1) select count(*)::text from x$q$);
select '21. M2 bloque M1', pg_temp.comme(:'M2', format($q$with x as (insert into public.blocages (bloque) values (%L) returning 1) select count(*)::text from x$q$, :'M1'));
select '22. M1 écrit à M2 (bloqué)', pg_temp.comme(:'M1', format(:'ecrit', :'p12'));
select '23. M2 écrit à M1 (qu''il bloque)', pg_temp.comme(:'M2', format(:'ecrit', :'p12'));
select '24. M1 lit encore M2', pg_temp.comme(:'M1', format('select count(*)::text from public.messages where fil = %L', :'p12'));
select '25. Blocages vus par M1 / M2', pg_temp.comme(:'M1', 'select count(*)::text from public.blocages') || ' / ' || pg_temp.comme(:'M2', 'select count(*)::text from public.blocages');
select '26. M1 retire le blocage de M2', pg_temp.comme(:'M1', 'with x as (delete from public.blocages returning 1) select count(*)::text from x');
select '27. M2 débloque M1', pg_temp.comme(:'M2', 'with x as (delete from public.blocages returning 1) select count(*)::text from x');
select '28. M1 réécrit à M2', pg_temp.comme(:'M1', format(:'ecrit', :'p12'));
select '29. Dirigeant supprime le message de M1 en privé', pg_temp.comme(:'D', $q$with x as (delete from public.messages where texte = 'question au dirigeant' returning 1) select count(*)::text from x$q$);
select '30. Dirigeant supprime un message de M1 dans le groupe', pg_temp.comme(:'D', $q$with x as (delete from public.messages where fil like 'groupe:%' and user_id = '00000000-0000-0000-0000-000000000001' returning 1) select count(*)::text from x$q$);
select '31. M2 voit la photo privée de M1', pg_temp.comme(:'M2', 'select count(*)::text from storage.objects');
select '32. Admin voit la photo privée de M1', pg_temp.comme(:'A', 'select count(*)::text from storage.objects');
update public.profils set statut = 'refuse' where id = :'M3';
select '33. M2 écrit à M3 (refusé)', pg_temp.comme(:'M2', format(:'ecrit', :'p23'));
select '34. M2 lit encore M3', pg_temp.comme(:'M2', format('select count(*)::text from public.messages where fil = %L', :'p23'));
update public.profils set pause_droits = true where id = :'A';
select '35. Admin en mode membre voit groupes', pg_temp.comme(:'A', 'select count(*)::text from public.groupes');
update public.profils set pause_droits = false where id = :'A';
select '36. Admin supprime Éducateurs', pg_temp.comme(:'A', $q$with x as (delete from public.groupes where nom = 'Éducateurs' returning 1) select count(*)::text from x$q$);
select '37. Messages du groupe restants', (select count(*)::text from public.messages m where m.fil like 'groupe:%' and not exists (select 1 from public.groupes g where 'groupe:' || g.id = m.fil));
select '38. Membres du groupe restants', (select count(*)::text from public.groupe_membres gm where not exists (select 1 from public.groupes g where g.id = gm.groupe_id));
-- Supprimer une discussion (Vince, 26/12) : effacer un privé pour soi, quitter un groupe.
\set eff 'with x as (insert into public.effacements (fil, jusqu_a) values (%L, %s) on conflict (user_id, fil) do update set jusqu_a = excluded.jusqu_a returning jusqu_a) select string_agg(jusqu_a::text, '','') from x'
select '39. M1 supprime sa discussion avec M2', pg_temp.comme(:'M1', format(:'eff', :'p12', 5));
select '40. M1 la supprime à nouveau (plus loin)', pg_temp.comme(:'M1', format(:'eff', :'p12', 9));
select '41. M1 supprime la discussion M2-M3', pg_temp.comme(:'M1', format(:'eff', :'p23', 9));
select '42. Effacements vus par M1 / M2', pg_temp.comme(:'M1', 'select count(*)::text from public.effacements') || ' / ' || pg_temp.comme(:'M2', 'select count(*)::text from public.effacements');
select '43. M2 lit toujours la discussion avec M1', pg_temp.comme(:'M2', format('select count(*)::text from public.messages where fil = %L', :'p12'));
select '44. M2 retire M3 du groupe', pg_temp.comme(:'M2', format($q$with x as (delete from public.groupe_membres where user_id = %L returning 1) select count(*)::text from x$q$, :'M3'));
select '45. M2 quitte le groupe', pg_temp.comme(:'M2', format($q$with x as (delete from public.groupe_membres where user_id = %L returning 1) select count(*)::text from x$q$, :'M2'));
select '46. M2 voit encore des groupes', pg_temp.comme(:'M2', 'select count(*)::text from public.groupes');
select '47. Membres restants (M3)', (select count(*)::text from public.groupe_membres);
