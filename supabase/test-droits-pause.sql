-- Test du mode membre (pause des droits). Lancé sur une base de test, jamais sur la vraie.
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'admin@t.fr', '{"prenom":"Admin"}'),
 ('00000000-0000-0000-0000-00000000000d', 'dir@t.fr', '{"prenom":"Dir"}'),
 ('00000000-0000-0000-0000-000000000001', 'membre@t.fr', '{"prenom":"Membre"}');
update public.profils set statut = 'valide';
update public.profils set role = 'dirigeant' where id = '00000000-0000-0000-0000-00000000000d';
insert into public.adhesions (user_id, categorie, fonction) values
 ('00000000-0000-0000-0000-00000000000a', 'Seniors', 'joueur'),
 ('00000000-0000-0000-0000-000000000001', 'U13', 'joueur');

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
\set etat 'select format(''admin=%s dirigeant=%s bureau=%s seniors=%s u13=%s'', public.est_admin(), public.est_dirigeant(), public.peut_lire_fil(''bureau''), public.peut_lire_fil(''Seniors''), public.peut_lire_fil(''U13''))'

select '1. Admin normal', pg_temp.comme(:'A', :'etat');
select '2. Admin passe en mode membre', pg_temp.comme(:'A', 'select public.pause_mes_droits(true)::text');
select '3. Admin en pause', pg_temp.comme(:'A', :'etat');
select '4. En pause : liste des comptes', pg_temp.comme(:'A', 'select count(*)::text from public.liste_comptes()');
select '5. En pause : valider un compte', pg_temp.comme(:'A', format('select public.gerer_compte(%L, ''refuse'', null)::text', :'M'));
select '6. En pause : modifier une catégorie', pg_temp.comme(:'A', 'with x as (update public.categories set nom = ''X'' where id = ''U7'' returning 1) select count(*)::text from x');
select '7. En pause : voit son profil en pause', pg_temp.comme(:'A', format('select pause_droits::text from public.profils where id = %L', :'A'));
select '8. En pause, seul admin : supprimer son compte', pg_temp.comme(:'A', 'select public.supprimer_mon_compte()::text');
select '9. Admin reprend ses droits', pg_temp.comme(:'A', 'select public.pause_mes_droits(false)::text');
select '10. Admin de retour', pg_temp.comme(:'A', :'etat');
select '11. Membre essaie le mode membre', pg_temp.comme(:'M', 'select public.pause_mes_droits(true)::text');
select '12. Membre essaie de se mettre admin', pg_temp.comme(:'M', format('with x as (update public.profils set role = ''admin'' where id = %L returning 1) select count(*)::text from x', :'M'));
select '13. Admin change pause_droits en direct', pg_temp.comme(:'A', format('with x as (update public.profils set pause_droits = true where id = %L returning 1) select count(*)::text from x', :'A'));
select '14. Dirigeant passe en mode membre', pg_temp.comme(:'D', 'select public.pause_mes_droits(true)::text');
select '15. Dirigeant en pause', pg_temp.comme(:'D', :'etat');
select '16. Admin repasse le dirigeant membre', pg_temp.comme(:'A', format('select public.gerer_compte(%L, null, ''membre'')::text', :'D'));
select '17. Pause effacée au changement de rôle', role || ' pause=' || pause_droits from public.profils where id = :'D';
select '18. Admin non en pause après tout ça', pause_droits::text from public.profils where id = :'A';
