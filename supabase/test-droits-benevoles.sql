-- Test des postes de bénévoles réglables par match. Lancé sur une base de test, jamais sur la vraie.
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'admin@t.fr', '{"prenom":"Admin"}'),
 ('00000000-0000-0000-0000-00000000000d', 'dir@t.fr', '{"prenom":"Dir"}'),
 ('00000000-0000-0000-0000-00000000000c', 'coach@t.fr', '{"prenom":"Coach"}'),
 ('00000000-0000-0000-0000-000000000013', 'coach13@t.fr', '{"prenom":"Coach13"}'),
 ('00000000-0000-0000-0000-000000000001', 'membre@t.fr', '{"prenom":"Membre"}'),
 ('00000000-0000-0000-0000-000000000002', 'attente@t.fr', '{"prenom":"Attente"}');
update public.profils set statut = 'valide' where id <> '00000000-0000-0000-0000-000000000002';
update public.profils set role = 'dirigeant' where id = '00000000-0000-0000-0000-00000000000d';
insert into public.adhesions (user_id, categorie, fonction) values
 ('00000000-0000-0000-0000-00000000000c', 'Seniors', 'coach'),
 ('00000000-0000-0000-0000-000000000013', 'U13', 'coach'),
 ('00000000-0000-0000-0000-000000000001', 'Seniors', 'joueur');
insert into public.matchs (id, type, categorie, equipe, adversaire, domicile, competition, jour) values
 ('00000000-0000-0000-0000-0000000000f1', 'Match', 'Seniors', 'Seniors 1', 'Gannat', true, 'D2', current_date + 5),
 ('00000000-0000-0000-0000-0000000000f2', 'Événement', null, '', 'Loto du club', true, '', current_date + 9);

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
\set C '00000000-0000-0000-0000-00000000000c'
\set C13 '00000000-0000-0000-0000-000000000013'
\set M '00000000-0000-0000-0000-000000000001'
\set W '00000000-0000-0000-0000-000000000002'
\set F1 '00000000-0000-0000-0000-0000000000f1'
\set F2 '00000000-0000-0000-0000-0000000000f2'
\set etat 'select format(''%s | buvette=%s transport=%s'', public.postes_requis(m), public.places_poste(m, ''Buvette''), public.places_poste(m, ''Transport'')) from public.matchs m where id = '

select 'B1 par défaut (attendu {Buvette,"Arbitre de touche","Arbitre central"} buvette=2, transport hors liste)', pg_temp.comme(:'M', :'etat' || quote_literal(:'F1'));

-- Qui peut changer les postes
select 'B2 membre change les postes (attendu 0)', pg_temp.comme(:'M', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":5}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B3 compte en attente (attendu 0)', pg_temp.comme(:'W', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":5}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B4 coach U13 sur un match Seniors (attendu 0)', pg_temp.comme(:'C13', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":5}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B5 coach Seniors (attendu 1)', pg_temp.comme(:'C', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":3},{"poste":"Transport","places":2}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B6 après (attendu {Buvette,Transport} buvette=3 transport=2)', pg_temp.comme(:'M', :'etat' || quote_literal(:'F1'));
select 'B7 coach Seniors sur un événement du club (attendu 0)', pg_temp.comme(:'C', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":1}]' where id = %L returning 1) select count(*) from u$q$, :'F2'));
select 'B8 dirigeant sur un événement du club (attendu 1)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":4},{"poste":"Installation","places":6}]' where id = %L returning 1) select count(*) from u$q$, :'F2'));

-- Listes refusées
select 'B9 0 place (attendu REFUS)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":0}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B10 21 places (attendu REFUS)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":21}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B11 2,5 places (attendu REFUS)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":2.5}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B12 places en texte (attendu REFUS)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":"2"}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B13 même poste deux fois (attendu REFUS)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":2},{"poste":"buvette","places":1}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B14 nom vide (attendu REFUS)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = '[{"poste":"","places":1}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B15 espaces autour du nom (attendu REFUS)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = '[{"poste":" Buvette","places":1}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B16 nom de 41 caractères (attendu REFUS)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = jsonb_build_array(jsonb_build_object('poste', repeat('x', 41), 'places', 1)) where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B17 13 postes (attendu REFUS)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = (select jsonb_agg(jsonb_build_object('poste', 'P' || i, 'places', 1)) from generate_series(1, 13) i) where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B18 12 postes (attendu 1)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = (select jsonb_agg(jsonb_build_object('poste', 'P' || i, 'places', 1)) from generate_series(1, 12) i) where id = %L returning 1) select count(*) from u$q$, :'F2'));
select 'B19 clé en trop (attendu REFUS)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":1,"x":1}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B20 pas une liste (attendu REFUS)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = '{"poste":"Buvette","places":1}' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B21 liste vide acceptée (attendu 1)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = '[]' where id = %L returning 1) select count(*) from u$q$, :'F2'));
select 'B22 liste vide : aucun poste (attendu {} buvette=0 transport=0)', pg_temp.comme(:'M', :'etat' || quote_literal(:'F2'));
select 'B23 F1 inchangé après les refus (attendu {Buvette,Transport} buvette=3 transport=2)', pg_temp.comme(:'M', :'etat' || quote_literal(:'F1'));

-- Inscriptions avec les postes choisis
select 'B24 membre au transport (attendu ok)', pg_temp.comme(:'M', format($q$insert into public.benevolat (match_id, poste) values (%L, 'Transport') returning 'ok'$q$, :'F1'));
select 'B25 coach U13 au transport (attendu ok)', pg_temp.comme(:'C13', format($q$insert into public.benevolat (match_id, poste) values (%L, 'Transport') returning 'ok'$q$, :'F1'));
select 'B26 3e au transport (attendu REFUS déjà pourvu)', pg_temp.comme(:'A', format($q$insert into public.benevolat (match_id, poste) values (%L, 'Transport') returning 'ok'$q$, :'F1'));
select 'B27 arbitre central retiré de la liste (attendu REFUS pas demandé)', pg_temp.comme(:'A', format($q$insert into public.benevolat (match_id, poste) values (%L, 'Arbitre central') returning 'ok'$q$, :'F1'));
select 'B28 buvette 3 places (attendu ok ok ok REFUS)', pg_temp.comme(:'A', format($q$insert into public.benevolat (match_id, poste) values (%L, 'Buvette') returning 'ok'$q$, :'F1'))
  || ' ' || pg_temp.comme(:'D', format($q$insert into public.benevolat (match_id, poste) values (%L, 'Buvette') returning 'ok'$q$, :'F1'))
  || ' ' || pg_temp.comme(:'C', format($q$insert into public.benevolat (match_id, poste) values (%L, 'Buvette') returning 'ok'$q$, :'F1'))
  || ' ' || pg_temp.comme(:'M', format($q$insert into public.benevolat (match_id, poste) values (%L, 'Buvette') returning 'ok'$q$, :'F1'));
select 'B29 transport ramené à 1 alors que 2 inscrits (attendu 1)', pg_temp.comme(:'C', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":3},{"poste":"Transport","places":1}]' where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B30 les 2 inscrits restent (attendu 2)', (select count(*) from public.benevolat where match_id = :'F1' and poste = 'Transport');
select 'B31 retour aux postes par défaut (attendu 1)', pg_temp.comme(:'C', format($q$with u as (update public.matchs set postes = null where id = %L returning 1) select count(*) from u$q$, :'F1'));
select 'B32 après (attendu {Buvette,"Arbitre de touche","Arbitre central"} buvette=2, transport hors liste)', pg_temp.comme(:'M', :'etat' || quote_literal(:'F1'));
select 'B33 arbitre central de nouveau demandé (attendu ok)', pg_temp.comme(:'A', format($q$insert into public.benevolat (match_id, poste) values (%L, 'Arbitre central') returning 'ok'$q$, :'F1'));
select 'B34 buvette par défaut déjà à 3 inscrits sur 2 (attendu REFUS déjà pourvu)', pg_temp.comme(:'M', format($q$insert into public.benevolat (match_id, poste) values (%L, 'Buvette') returning 'ok'$q$, :'F1'));

-- Mode membre : un dirigeant en pause ne change plus les postes d'un événement du club
update public.profils set pause_droits = true where id = :'D';
select 'B35 dirigeant en pause sur l''événement (attendu 0)', pg_temp.comme(:'D', format($q$with u as (update public.matchs set postes = '[{"poste":"Buvette","places":1}]' where id = %L returning 1) select count(*) from u$q$, :'F2'));
update public.profils set pause_droits = false where id = :'D';
select 'B36 contrôles directs (attendu t f f t)', public.postes_valides(null) || ' ' || public.postes_valides('[{"poste":"A\nB","places":1}]') || ' ' || public.postes_valides('[1]') || ' ' || public.postes_valides('[{"poste":"Goûter des U7","places":20}]');
