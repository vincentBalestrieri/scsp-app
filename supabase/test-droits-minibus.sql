-- Test des droits de la section Minibus. Lancé sur une base de test, jamais sur la vraie.
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'admin@t.fr', '{"prenom":"Admin"}'),
 ('00000000-0000-0000-0000-00000000000d', 'dir@t.fr', '{"prenom":"Dir"}'),
 ('00000000-0000-0000-0000-00000000000c', 'coach@t.fr', '{"prenom":"Coach"}'),
 ('00000000-0000-0000-0000-000000000001', 'membre@t.fr', '{"prenom":"Membre"}'),
 ('00000000-0000-0000-0000-000000000002', 'membre2@t.fr', '{"prenom":"Membre2"}'),
 ('00000000-0000-0000-0000-000000000009', 'attente@t.fr', '{"prenom":"Attente"}');
update public.profils set statut = 'valide' where id <> '00000000-0000-0000-0000-000000000009';
update public.profils set role = 'dirigeant' where id = '00000000-0000-0000-0000-00000000000d';
insert into public.adhesions (user_id, categorie, fonction) values
 ('00000000-0000-0000-0000-00000000000c', 'Seniors', 'coach'),
 ('00000000-0000-0000-0000-000000000001', 'Seniors', 'joueur');
insert into public.matchs (id, type, categorie, equipe, adversaire, domicile, competition, jour, km) values
 ('00000000-0000-0000-0000-0000000000f1', 'Match', 'Seniors', 'Seniors 1', 'Gannat', false, 'D2', current_date + 5, 30),
 ('00000000-0000-0000-0000-0000000000f2', 'Match', 'U13', 'U13', 'Vichy', false, '', current_date + 5, 25);
grant select, insert, delete on storage.objects to authenticated;
create policy objets_vus on storage.objects for select to authenticated using (false);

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
\set M '00000000-0000-0000-0000-000000000001'
\set M2 '00000000-0000-0000-0000-000000000002'
\set W '00000000-0000-0000-0000-000000000009'
\set F1 '00000000-0000-0000-0000-0000000000f1'
\set F2 '00000000-0000-0000-0000-0000000000f2'
\set compte 'with u as (%s returning 1) select count(*)::text from u'

-- Minibus et réglages
select 'N1 compte en attente lit les minibus (attendu 0)', pg_temp.comme(:'W', 'select count(*)::text from public.minibus');
select 'N2 membre lit les minibus (attendu 2 : SCSP1,SCSP2)', pg_temp.comme(:'M', 'select count(*) || '' : '' || string_agg(id, '','' order by ordre) from public.minibus');
select 'N3 membre renomme un minibus (attendu 0)', pg_temp.comme(:'M', format(:'compte', $q$update public.minibus set nom = 'X' where id = 'SCSP1'$q$));
select 'N4 dirigeant renomme un minibus (attendu 0 : réservé aux administrateurs)', pg_temp.comme(:'D', format(:'compte', $q$update public.minibus set nom = 'X' where id = 'SCSP1'$q$));
select 'N5 admin renomme un minibus (attendu 1)', pg_temp.comme(:'A', format(:'compte', $q$update public.minibus set nom = 'Minibus 1' where id = 'SCSP1'$q$));
select 'N6 jours par défaut (attendu {6,7})', (select jours::text from public.minibus_reglages);
select 'N7 membre change les jours (attendu 0)', pg_temp.comme(:'M', format(:'compte', $q$update public.minibus_reglages set jours = '{6}'$q$));
select 'N8 dirigeant change les jours (attendu 1)', pg_temp.comme(:'D', format(:'compte', $q$update public.minibus_reglages set jours = '{3,6,7}'$q$));
select 'N9 jour 8 (attendu REFUS)', pg_temp.comme(:'D', format(:'compte', $q$update public.minibus_reglages set jours = '{8}'$q$));

-- Choix des dirigeants
select 'N10 membre réserve un minibus (attendu REFUS)', pg_temp.comme(:'M', format(:'compte', format($q$insert into public.minibus_resas (jour, minibus, match_id) values (current_date + 5, 'SCSP1', %L)$q$, :'F2')));
select 'N11 coach réserve un minibus (attendu REFUS)', pg_temp.comme(:'C', format(:'compte', format($q$insert into public.minibus_resas (jour, minibus, match_id) values (current_date + 5, 'SCSP1', %L)$q$, :'F1')));
select 'N12 dirigeant donne SCSP1 aux U13 (attendu 1)', pg_temp.comme(:'D', format(:'compte', format($q$insert into public.minibus_resas (jour, minibus, match_id) values (current_date + 5, 'SCSP1', %L)$q$, :'F2')));
select 'N13 match d''un autre jour (attendu REFUS)', pg_temp.comme(:'D', format(:'compte', format($q$insert into public.minibus_resas (jour, minibus, match_id) values (current_date + 6, 'SCSP1', %L)$q$, :'F2')));
select 'N14 sans match ni motif (attendu REFUS)', pg_temp.comme(:'D', format(:'compte', $q$insert into public.minibus_resas (jour, minibus, motif) values (current_date + 6, 'SCSP2', '   ')$q$));
select 'N15 avec un motif (attendu 1)', pg_temp.comme(:'D', format(:'compte', $q$insert into public.minibus_resas (jour, minibus, motif) values (current_date + 6, 'SCSP2', '  Au garage ')$q$));
select 'N16 motif nettoyé, auteur noté (attendu Au garage | t)', (select motif || ' | ' || (par = :'D')::text from public.minibus_resas where jour = current_date + 6);
select 'N17 dirigeant déplace le match U13 (attendu ok)', pg_temp.comme(:'D', format($q$update public.matchs set jour = current_date + 12 where id = %L returning 'ok'$q$, :'F2'));
select 'N17b son choix de minibus a disparu (attendu 0)', (select count(*) from public.minibus_resas where match_id = :'F2');
update public.matchs set jour = current_date + 5 where id = :'F2';

-- Permis et conducteurs
select 'N18 conduire sans permis (attendu REFUS permis)', pg_temp.comme(:'M', format(:'compte', $q$insert into public.minibus_conducteurs (jour, minibus) values (current_date + 5, 'SCSP1')$q$));
select 'N19 permis dans le dossier d''un autre (attendu REFUS)', pg_temp.comme(:'M', format(:'compte', format($q$insert into public.permis (fichier) values (%L)$q$, :'M2' || '/permis/a1.jpg')));
select 'N20 compte en attente envoie un permis (attendu REFUS)', pg_temp.comme(:'W', format(:'compte', format($q$insert into public.permis (fichier) values (%L)$q$, :'W' || '/permis/a1.jpg')));
select 'N21 membre envoie son permis déjà « vérifié » (attendu 1)', pg_temp.comme(:'M', format(:'compte', format($q$insert into public.permis (fichier, verifie) values (%L, true)$q$, :'M' || '/permis/a1.jpg')));
select 'N22 mais il reste à vérifier (attendu false)', (select verifie::text from public.permis where user_id = :'M');
select 'N23 le membre se vérifie lui-même (attendu REFUS)', pg_temp.comme(:'M', format(:'compte', format($q$update public.permis set verifie = true where user_id = %L$q$, :'M')));
select 'N24 un autre membre voit le permis (attendu 0)', pg_temp.comme(:'M2', 'select count(*)::text from public.permis');
select 'N25 le coach voit le permis (attendu 0)', pg_temp.comme(:'C', 'select count(*)::text from public.permis');
select 'N26 le dirigeant voit le permis (attendu 1)', pg_temp.comme(:'D', 'select count(*)::text from public.permis');
select 'N27 le dirigeant le vérifie (attendu 1)', pg_temp.comme(:'D', format(:'compte', format($q$update public.permis set verifie = true where user_id = %L$q$, :'M')));
select 'N28 vérifié par le dirigeant (attendu true | t)', (select verifie::text || ' | ' || (verifie_par = :'D')::text from public.permis where user_id = :'M');
select 'N29 le membre conduit SCSP1 (attendu 1)', pg_temp.comme(:'M', format(:'compte', $q$insert into public.minibus_conducteurs (jour, minibus) values (current_date + 5, 'SCSP1')$q$));
select 'N30 deuxième conducteur sur SCSP1 (attendu REFUS)', pg_temp.comme(:'A', format(:'compte', $q$insert into public.minibus_conducteurs (jour, minibus, user_id) values (current_date + 5, 'SCSP1', '00000000-0000-0000-0000-000000000001')$q$));
select 'N31 un membre inscrit quelqu''un d''autre (attendu REFUS)', pg_temp.comme(:'M2', format(:'compte', format($q$insert into public.minibus_conducteurs (jour, minibus, user_id) values (current_date + 5, 'SCSP2', %L)$q$, :'M')));
select 'N32 le dirigeant inscrit le membre sur SCSP2 (attendu 1)', pg_temp.comme(:'D', format(:'compte', format($q$insert into public.minibus_conducteurs (jour, minibus, user_id) values (current_date + 9, 'SCSP2', %L)$q$, :'M')));
select 'N33 date passée (attendu REFUS)', pg_temp.comme(:'M', format(:'compte', $q$insert into public.minibus_conducteurs (jour, minibus) values (current_date - 1, 'SCSP2')$q$));
select 'N34 un autre membre retire le conducteur (attendu 0)', pg_temp.comme(:'M2', format(:'compte', $q$delete from public.minibus_conducteurs where minibus = 'SCSP1'$q$));
select 'N35 le conducteur se retire (attendu 1)', pg_temp.comme(:'M', format(:'compte', $q$delete from public.minibus_conducteurs where jour = current_date + 5 and minibus = 'SCSP1'$q$));
select 'N36 nouveau fichier (attendu 1)', pg_temp.comme(:'M', format(:'compte', format($q$update public.permis set fichier = %L where user_id = %L$q$, :'M' || '/permis/b2.jpg', :'M')));
select 'N36b il est de nouveau à vérifier (attendu false)', (select verifie::text from public.permis where user_id = :'M');
select 'N37 fichier mal nommé (attendu REFUS)', pg_temp.comme(:'M', format(:'compte', format($q$update public.permis set fichier = %L where user_id = %L$q$, :'M' || '/frais/b2.jpg', :'M')));

-- Tickets d'essence
select 'N38 membre demande un remboursement « déjà remboursé » (attendu 1)', pg_temp.comme(:'M', format(:'compte', format($q$insert into public.frais (jour, minibus, montant, fichier, statut) values (current_date - 1, 'SCSP1', 42.5, %L, 'rembourse')$q$, :'M' || '/frais/t1.jpg')));
select 'N39 mais elle est en attente (attendu demande)', (select statut from public.frais where user_id = :'M');
select 'N40 montant nul (attendu REFUS)', pg_temp.comme(:'M', format(:'compte', format($q$insert into public.frais (jour, montant, fichier) values (current_date, 0, %L)$q$, :'M' || '/frais/t2.jpg')));
select 'N41 ticket daté de demain (attendu REFUS)', pg_temp.comme(:'M', format(:'compte', format($q$insert into public.frais (jour, montant, fichier) values (current_date + 1, 10, %L)$q$, :'M' || '/frais/t2.jpg')));
select 'N42 ticket dans le dossier d''un autre (attendu REFUS)', pg_temp.comme(:'M', format(:'compte', format($q$insert into public.frais (jour, montant, fichier) values (current_date, 10, %L)$q$, :'M2' || '/frais/t2.jpg')));
select 'N43 un autre membre voit la demande (attendu 0)', pg_temp.comme(:'M2', 'select count(*)::text from public.frais');
select 'N44 le membre se rembourse lui-même (attendu 0)', pg_temp.comme(:'M', format(:'compte', $q$update public.frais set statut = 'rembourse'$q$));
select 'N45 le dirigeant change le montant (attendu REFUS)', pg_temp.comme(:'D', format(:'compte', $q$update public.frais set montant = 999$q$));
select 'N46 le dirigeant rembourse (attendu 1)', pg_temp.comme(:'D', format(:'compte', $q$update public.frais set statut = 'rembourse', reponse = 'Virement fait'$q$));
select 'N46b remboursée, par qui et quand (attendu rembourse | true)', (select statut || ' | ' || (traite_par = :'D' and traite_le is not null)::text from public.frais where user_id = :'M');
select 'N47 demande traitée : le membre ne la supprime plus (attendu 0)', pg_temp.comme(:'M', format(:'compte', $q$delete from public.frais$q$));
select 'N48 demande en attente : il la supprime (attendu 1 puis 1)', pg_temp.comme(:'M', format(:'compte', format($q$insert into public.frais (jour, montant, fichier) values (current_date, 12, %L)$q$, :'M' || '/frais/t3.jpg')))
  || ' puis ' || pg_temp.comme(:'M', format(:'compte', $q$delete from public.frais where statut = 'demande'$q$));

-- Stockage « documents »
select 'N49 membre dépose dans son dossier permis (attendu 1)', pg_temp.comme(:'M', format(:'compte', format($q$insert into storage.objects (bucket_id, name) values ('documents', %L)$q$, :'M' || '/permis/c3.jpg')));
select 'N50 dans le dossier d''un autre (attendu REFUS)', pg_temp.comme(:'M', format(:'compte', format($q$insert into storage.objects (bucket_id, name) values ('documents', %L)$q$, :'M2' || '/permis/c3.jpg')));
select 'N51 dans un autre sous-dossier (attendu REFUS)', pg_temp.comme(:'M', format(:'compte', format($q$insert into storage.objects (bucket_id, name) values ('documents', %L)$q$, :'M' || '/autre/c3.jpg')));
select 'N52 compte en attente dépose (attendu REFUS)', pg_temp.comme(:'W', format(:'compte', format($q$insert into storage.objects (bucket_id, name) values ('documents', %L)$q$, :'W' || '/permis/c3.jpg')));
select 'N53 un autre membre lit le document (attendu 0)', pg_temp.comme(:'M2', $q$select count(*)::text from storage.objects where bucket_id = 'documents'$q$);
select 'N54 le dirigeant lit le document (attendu 1)', pg_temp.comme(:'D', $q$select count(*)::text from storage.objects where bucket_id = 'documents'$q$);
select 'N55 le coach supprime le document (attendu 0)', pg_temp.comme(:'C', format(:'compte', $q$delete from storage.objects where bucket_id = 'documents'$q$));
select 'N56 le membre supprime son document (attendu 1)', pg_temp.comme(:'M', format(:'compte', $q$delete from storage.objects where bucket_id = 'documents'$q$));

-- Mode membre : un dirigeant en pause ne vérifie plus
update public.profils set pause_droits = true where id = :'D';
select 'N57 dirigeant en pause vérifie un permis (attendu 0)', pg_temp.comme(:'D', format(:'compte', format($q$update public.permis set verifie = true where user_id = %L$q$, :'M')));
select 'N58 dirigeant en pause réserve un minibus (attendu REFUS)', pg_temp.comme(:'D', format(:'compte', $q$insert into public.minibus_resas (jour, minibus, motif) values (current_date + 7, 'SCSP1', 'Tournoi')$q$));
update public.profils set pause_droits = false where id = :'D';
