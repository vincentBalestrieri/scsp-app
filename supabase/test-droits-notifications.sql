-- Mentions @ et notifications sur le téléphone (Vince, 26/12).
-- Lancé sur une base de test, jamais sur la vraie.
\set ON_ERROR_STOP 1
-- a = administrateur, d = dirigeant, 1 2 3 = membres validés, 4 = en attente.
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'admin@t.fr', '{"prenom":"Admin","nom":"Club"}'),
 ('00000000-0000-0000-0000-00000000000d', 'dir@t.fr', '{"prenom":"Dir","nom":"Igeant"}'),
 ('00000000-0000-0000-0000-000000000001', 'm1@t.fr', '{"prenom":"Un","nom":"Membre"}'),
 ('00000000-0000-0000-0000-000000000002', 'm2@t.fr', '{"prenom":"Deux","nom":"Membre"}'),
 ('00000000-0000-0000-0000-000000000003', 'm3@t.fr', '{"prenom":"Trois","nom":"Membre"}'),
 ('00000000-0000-0000-0000-000000000004', 'm4@t.fr', '{"prenom":"Quatre","nom":"Attente"}');
update public.profils p set statut = 'valide', prenom = u.raw_user_meta_data ->> 'prenom', nom = u.raw_user_meta_data ->> 'nom'
  from auth.users u where u.id = p.id and p.id <> '00000000-0000-0000-0000-000000000004';
update public.profils set statut = 'en_attente', prenom = 'Quatre', nom = 'Attente' where id = '00000000-0000-0000-0000-000000000004';
update public.profils set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a';
update public.profils set role = 'dirigeant' where id = '00000000-0000-0000-0000-00000000000d';
insert into public.adhesions (user_id, categorie, fonction) values
 ('00000000-0000-0000-0000-000000000001', 'U13', 'joueur'),
 ('00000000-0000-0000-0000-000000000002', 'U13', 'parent'),
 ('00000000-0000-0000-0000-000000000003', 'U11', 'parent'),
 ('00000000-0000-0000-0000-000000000003', 'Seniors F', 'joueur'),
 ('00000000-0000-0000-0000-000000000002', 'Seniors F', 'coach');
insert into public.groupes (nom, description, cree_par) values ('Éducateurs', '', '00000000-0000-0000-0000-00000000000a');
insert into public.groupe_membres (groupe_id, user_id) select id, u::uuid from public.groupes,
  unnest(array['00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000001']) u;

-- Un téléphone chacun (M2 en a deux, dont un en anglais). Clés factices au bon format.
create or replace function pg_temp.k(c text) returns text language sql as $$ select 'B' || repeat(c, 86) $$;
create or replace function pg_temp.a(c text) returns text language sql as $$ select repeat(c, 22) $$;
insert into public.push_abonnements (endpoint, user_id, p256dh, auth, langue) values
 ('https://fcm.googleapis.com/fcm/send/A', '00000000-0000-0000-0000-00000000000a', pg_temp.k('a'), pg_temp.a('a'), 'fr'),
 ('https://fcm.googleapis.com/fcm/send/D', '00000000-0000-0000-0000-00000000000d', pg_temp.k('d'), pg_temp.a('d'), 'fr'),
 ('https://web.push.apple.com/M1', '00000000-0000-0000-0000-000000000001', pg_temp.k('b'), pg_temp.a('b'), 'fr'),
 ('https://web.push.apple.com/M2', '00000000-0000-0000-0000-000000000002', pg_temp.k('c'), pg_temp.a('c'), 'fr'),
 ('https://updates.push.services.mozilla.com/wpush/v2/M2', '00000000-0000-0000-0000-000000000002', pg_temp.k('e'), pg_temp.a('e'), 'en'),
 ('https://fcm.googleapis.com/fcm/send/M3', '00000000-0000-0000-0000-000000000003', pg_temp.k('f'), pg_temp.a('f'), 'fr'),
 ('https://fcm.googleapis.com/fcm/send/M4', '00000000-0000-0000-0000-000000000004', pg_temp.k('g'), pg_temp.a('g'), 'fr');

create or replace function pg_temp.comme(u text, requete text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', u, true);
  set local role authenticated;
  begin execute requete into r; exception when others then r := 'REFUS : ' || sqlerrm; end;
  reset role;
  perform set_config('request.jwt.claim.sub', '', true);
  return coalesce(r, '(rien)');
end $$;
-- Poste un message (comme la base le ferait pour l'appli : les règles d'écriture sont testées ailleurs) et rend son numéro.
create or replace function pg_temp.poste(u text, f text, t text, ment text[] default '{}', il_y_a interval default '0') returns bigint
language sql as $$
  insert into public.messages (fil, user_id, texte, mentions, cree_le) values (f, u::uuid, t, ment::uuid[], now () - il_y_a) returning id
$$;
-- Ce que la fonction « notifier » enverrait pour un message : téléphone | titre | texte, trié.
create or replace function pg_temp.envoi(id bigint) returns text language sql as $$
  select coalesce(string_agg(regexp_replace(endpoint, '^https://[^/]+/(fcm/send/|wpush/v2/)?', '') || ' (' || langue || ') | ' || titre || ' | ' || texte,
                             E'\n   ' order by endpoint), '(personne)')
    from public.notifications_a_envoyer (id)
$$;
\set A '00000000-0000-0000-0000-00000000000a'
\set D '00000000-0000-0000-0000-00000000000d'
\set M1 '00000000-0000-0000-0000-000000000001'
\set M2 '00000000-0000-0000-0000-000000000002'
\set M3 '00000000-0000-0000-0000-000000000003'
\set M4 '00000000-0000-0000-0000-000000000004'
\set p12 'prive:00000000-0000-0000-0000-000000000001:00000000-0000-0000-0000-000000000002'

select '01. U13 : M1 cite M2 et M3 (M3 hors U13)', pg_temp.envoi(pg_temp.poste(:'M1', 'U13', 'Rdv 9h @Deux Membre @Trois Membre', array[:'M2', :'M3']));
select '02. Le même message, demandé une 2e fois', pg_temp.envoi((select max(id) from public.messages));
select '03. U13 sans @ : les autres membres U13', pg_temp.envoi(pg_temp.poste(:'M1', 'U13', 'Merci à tous'));
select '04. Groupe : D écrit, cite Admin (pas membre)', pg_temp.envoi(pg_temp.poste(:'D', (select 'groupe:' || id from public.groupes), 'Réunion mardi', array[:'A']));
select '05. Groupe : M1 cite D', pg_temp.envoi(pg_temp.poste(:'M1', (select 'groupe:' || id from public.groupes), 'OK pour moi @Dir Igeant', array[:'D']));
select '06. Privé M1 vers M2', pg_temp.envoi(pg_temp.poste(:'M1', :'p12', 'Tu viens samedi ?'));
create or replace function pg_temp.photo(u text, f text) returns bigint language sql as $$
  insert into public.messages (fil, user_id, texte, photo)
  values (f, u::uuid, '', u || '/22222222-2222-2222-2222-222222222222_800x600.jpg') returning id
$$;
select '07. Privé M2 vers M1, photo seule', pg_temp.envoi(pg_temp.photo(:'M2', :'p12'));
select '08. Général : M2 cite M3 et M4 (en attente)', pg_temp.envoi(pg_temp.poste(:'M2', 'general', 'Bienvenue @Trois Membre', array[:'M3', :'M4']));
select '09. Bureau : D cite M1 (pas dirigeant) et Admin', pg_temp.envoi(pg_temp.poste(:'D', 'bureau', 'Vu avec @Admin Club', array[:'M1', :'A']));
update public.profils set pause_droits = true where id = :'A';
select '10. Bureau : Admin en mode membre, cité', pg_temp.envoi(pg_temp.poste(:'D', 'bureau', 'Encore @Admin Club', array[:'A']));
update public.profils set pause_droits = false where id = :'A';
select '11. Message d''il y a 20 minutes', pg_temp.envoi(pg_temp.poste(:'M1', :'p12', 'vieux', '{}', '20 minutes'));
select '12. Seniors F : M3 cite M2 (coach)', pg_temp.envoi(pg_temp.poste(:'M3', 'Seniors F', 'Coach, je serai en retard @Deux Membre', array[:'M2']));
select '12b. Général sans @ (M4 en attente)', pg_temp.envoi(pg_temp.poste(:'M3', 'general', 'Bonne année'));
select '12c. Bureau sans @', pg_temp.envoi(pg_temp.poste(:'D', 'bureau', 'Ordre du jour'));
select '13. L''auteur se cite lui-même', pg_temp.envoi(pg_temp.poste(:'M1', 'general', 'moi @Un Membre', array[:'M1']));
select '14. Après coup, la base reprend son identité', coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), '(vide)')
  || ' / ' || coalesce(nullif(current_setting('request.jwt.claims', true), ''), '(vide)');

-- Réglages : M2 coupe les privés et le Général, M1 coupe le groupe et les @.
select '15. M2 coupe privés et Général', pg_temp.comme(:'M2', 'with x as (insert into public.notif_reglages (prives, coupes) values (false, ''{general}'') returning 1) select count(*)::text from x');
select '16. M1 coupe le groupe et les @', pg_temp.comme(:'M1', format('with x as (insert into public.notif_reglages (mentions, coupes) values (false, array[%L]) returning 1) select count(*)::text from x', (select 'groupe:' || id from public.groupes)));
select '17. Privé M1 vers M2 (privés coupés)', pg_temp.envoi(pg_temp.poste(:'M1', :'p12', 'Allô ?'));
select '18. M2 cité en U13 (privés coupés seulement)', pg_temp.envoi(pg_temp.poste(:'M1', 'U13', '@Deux Membre ?', array[:'M2']));
select '18b. Général sans @ (M2 l''a coupé)', pg_temp.envoi(pg_temp.poste(:'M1', 'general', 'Qui vient ?'));
select '18c. Général, M2 cité (coupé mais cité)', pg_temp.envoi(pg_temp.poste(:'M1', 'general', 'Toi @Deux Membre ?', array[:'M2']));
select '19. Groupe : D écrit et cite M1 (tout coupé)', pg_temp.envoi(pg_temp.poste(:'D', (select 'groupe:' || id from public.groupes), '@Un Membre tu as vu ?', array[:'M1']));
select '20. M1 remet les @', pg_temp.comme(:'M1', 'with x as (update public.notif_reglages set mentions = true where user_id = auth.uid () returning 1) select count(*)::text from x');
select '21. Groupe : D cite M1 (groupe coupé, @ remis)', pg_temp.envoi(pg_temp.poste(:'D', (select 'groupe:' || id from public.groupes), '@Un Membre et maintenant ?', array[:'M1']));
select '21b. Groupe : D écrit sans @ (groupe coupé)', pg_temp.envoi(pg_temp.poste(:'D', (select 'groupe:' || id from public.groupes), 'Rappel'));
select '22. M1 crée des réglages pour M2', pg_temp.comme(:'M1', format('insert into public.notif_reglages (user_id) values (%L) returning 1', :'M2'));
select '23. M1 change les réglages de M2', pg_temp.comme(:'M1', 'with x as (update public.notif_reglages set prives = true where user_id <> auth.uid () returning 1) select count(*)::text from x');
select '24. M1 voit les réglages de', pg_temp.comme(:'M1', 'select count(*)::text from public.notif_reglages');

-- Téléphones : chacun les siens.
select '25. M2 voit ses téléphones', pg_temp.comme(:'M2', 'select count(*)::text from public.push_abonnements');
select '26. M1 ajoute un téléphone directement', pg_temp.comme(:'M1', format('insert into public.push_abonnements (endpoint, p256dh, auth) values (''https://fcm.googleapis.com/fcm/send/X'', %L, %L) returning 1', pg_temp.k('x'), pg_temp.a('x')));
select '27. M1 enregistre son téléphone', pg_temp.comme(:'M1', format('select public.enregistrer_abonnement (''https://fcm.googleapis.com/fcm/send/M1b'', %L, %L, ''en'')::text', pg_temp.k('x'), pg_temp.a('x')));
select '28. M1 reprend le téléphone de M3', pg_temp.comme(:'M1', format('select public.enregistrer_abonnement (''https://fcm.googleapis.com/fcm/send/M3'', %L, %L, ''fr'')::text', pg_temp.k('f'), pg_temp.a('f')));
select '29. Téléphones de M1 / M3', (select count(*) from public.push_abonnements where user_id = :'M1') || ' / ' || (select count(*) from public.push_abonnements where user_id = :'M3');
select '30. Adresse hors services connus', pg_temp.comme(:'M1', format('select public.enregistrer_abonnement (''https://pirate.example/x'', %L, %L, ''fr'')::text', pg_temp.k('x'), pg_temp.a('x')));
select '31. Clés mal formées', pg_temp.comme(:'M1', 'select public.enregistrer_abonnement (''https://fcm.googleapis.com/fcm/send/Z'', ''abc'', ''def'', ''fr'')::text');
select '32. Compte en attente enregistre', pg_temp.comme(:'M4', format('select public.enregistrer_abonnement (''https://fcm.googleapis.com/fcm/send/M4b'', %L, %L, ''fr'')::text', pg_temp.k('x'), pg_temp.a('x')));
select '33. M1 retire un téléphone de M2', pg_temp.comme(:'M1', 'with x as (delete from public.push_abonnements where user_id <> auth.uid () returning 1) select count(*)::text from x');
select '34. M1 retire le sien', pg_temp.comme(:'M1', 'with x as (delete from public.push_abonnements where endpoint = ''https://fcm.googleapis.com/fcm/send/M1b'' returning 1) select count(*)::text from x');
select '35. M1 modifie l''adresse d''un téléphone', pg_temp.comme(:'M1', 'with x as (update public.push_abonnements set langue = ''en'' returning 1) select count(*)::text from x');

-- Ce qui reste fermé à l'appli.
select '36. M1 lit les clés de l''appli', pg_temp.comme(:'M1', 'select count(*)::text from public.notif_cles');
select '37. M1 lit les messages annoncés', pg_temp.comme(:'M1', 'select count(*)::text from public.notifs_faites');
select '38. M1 lit les essais', pg_temp.comme(:'M1', 'select count(*)::text from public.notif_essais');
select '39. M1 demande qui prévenir', pg_temp.comme(:'M1', 'select count(*)::text from public.notifications_a_envoyer (1)');
select '40. M1 lance un essai à envoyer', pg_temp.comme(:'M1', 'select count(*)::text from public.essai_a_envoyer (1)');
select '41. M1 lit le nom d''un groupe', pg_temp.comme(:'M1', 'select public.nom_fil_notif (''groupe:1'', ''fr'')');

-- Notification d'essai.
select '42. M1 : essai sur le téléphone de M2', pg_temp.comme(:'M1', 'select public.demander_essai (''https://web.push.apple.com/M2'')::text');
select '43. M2 : essai sur son téléphone', pg_temp.comme(:'M2', 'select (public.demander_essai (''https://web.push.apple.com/M2'') > 0)::text');
select '44. M2 : 2e essai tout de suite', pg_temp.comme(:'M2', 'select public.demander_essai (''https://web.push.apple.com/M2'')::text');
select '45. Essai envoyé', (select string_agg(endpoint || ' | ' || titre, ', ') from public.essai_a_envoyer ((select max(id) from public.notif_essais)));
select '46. Le même essai, 2e fois', (select count(*)::text from public.essai_a_envoyer ((select max(id) from public.notif_essais)));

-- Mentions limitées à 20 par message.
create or replace function pg_temp.tente(requete text) returns text language plpgsql as $$
declare r text;
begin
  begin execute requete into r; exception when others then r := 'REFUS : ' || sqlerrm; end;
  return coalesce(r, '(rien)');
end $$;
select '47. 21 mentions dans un message', pg_temp.tente(format('select pg_temp.poste(%L, ''general'', ''x'', array_fill(%L::text, array[21]))::text', :'M1', :'M2'));
select '48. 20 mentions dans un message', pg_temp.tente(format('select (pg_temp.poste(%L, ''general'', ''x'', array_fill(%L::text, array[20])) > 0)::text', :'M1', :'M2'));
