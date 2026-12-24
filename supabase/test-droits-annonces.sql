-- Test des annonces à l'ouverture. Lancé sur une base de test, jamais sur la vraie.
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'admin@t.fr', '{"prenom":"Admin"}'),
 ('00000000-0000-0000-0000-00000000000d', 'dir@t.fr', '{"prenom":"Dir"}'),
 ('00000000-0000-0000-0000-000000000001', 'membre@t.fr', '{"prenom":"Membre"}'),
 ('00000000-0000-0000-0000-00000000000f', 'attente@t.fr', '{"prenom":"EnAttente"}');
update public.profils set statut = 'valide' where id <> '00000000-0000-0000-0000-00000000000f';
update public.profils set role = 'dirigeant' where id = '00000000-0000-0000-0000-00000000000d';
create or replace function pg_temp.comme(u text, requete text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', u, true);
  set local role authenticated;
  begin
    execute requete into r;
  exception when others then
    r := 'REFUS : ' || sqlerrm;
  end;
  reset role;
  return coalesce(r, '(rien)');
end $$;
\set A '00000000-0000-0000-0000-00000000000a'
\set D '00000000-0000-0000-0000-00000000000d'
\set M '00000000-0000-0000-0000-000000000001'
\set W '00000000-0000-0000-0000-00000000000f'
\set voit 'select coalesce(string_agg(titre, '','' order by id), ''(aucune)'') from public.annonces'
select '1. Admin écrit 3 annonces', pg_temp.comme(:'A', $q$with x as (insert into public.annonces (type, titre, texte, jusqu_au, active) values
  ('info', 'Info', 'Texte', null, true), ('nouveautes', 'Nouveautes', '- un\n- deux', null, true),
  ('info', 'Passee', 'Vieille', current_date - 1, true), ('info', 'Arretee', 'Stop', null, false) returning 1) select count(*)::text from x$q$);
select '2. Auteur rempli', string_agg(distinct (auteur = :'A')::text, ',') from public.annonces;
select '3. Membre voit', pg_temp.comme(:'M', :'voit');
select '4. Dirigeant voit', pg_temp.comme(:'D', :'voit');
select '5. En attente voit', pg_temp.comme(:'W', :'voit');
select '6. Admin voit tout', pg_temp.comme(:'A', :'voit');
select '7. Dirigeant écrit', pg_temp.comme(:'D', $q$with x as (insert into public.annonces (titre, texte) values ('Pirate', 'x') returning 1) select count(*)::text from x$q$);
select '8. Membre modifie', pg_temp.comme(:'M', $q$with x as (update public.annonces set titre = 'Pirate' returning 1) select count(*)::text from x$q$);
select '9. Membre supprime', pg_temp.comme(:'M', $q$with x as (delete from public.annonces returning 1) select count(*)::text from x$q$);
select '10. Admin arrête « Info »', pg_temp.comme(:'A', $q$with x as (update public.annonces set active = false where titre = 'Info' returning 1) select count(*)::text from x$q$);
select '11. Membre voit ensuite', pg_temp.comme(:'M', :'voit');
select '12. Admin change l''auteur', pg_temp.comme(:'A', format($q$with x as (update public.annonces set auteur = %L returning 1) select count(*)::text from x$q$, :'M'));
select '13. Admin supprime « Passee »', pg_temp.comme(:'A', $q$with x as (delete from public.annonces where titre = 'Passee' returning 1) select count(*)::text from x$q$);
select '14. Admin en mode membre voit', pg_temp.comme(:'A', 'select public.pause_mes_droits(true)::text') || ' / ' || pg_temp.comme(:'A', :'voit');
select '15. Admin en mode membre écrit', pg_temp.comme(:'A', $q$with x as (insert into public.annonces (titre, texte) values ('Pause', 'x') returning 1) select count(*)::text from x$q$);
select '16. Titre vide refusé', pg_temp.comme(:'A', 'select public.pause_mes_droits(false)::text') || ' / ' || pg_temp.comme(:'A', $q$with x as (insert into public.annonces (titre, texte) values ('', 'x') returning 1) select count(*)::text from x$q$);
