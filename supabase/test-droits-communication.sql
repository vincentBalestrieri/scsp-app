-- Droit communication (Vince, 26/12) : Général et Communication en plus de ses catégories, plus les autres catégories.
-- Lancé sur une base de test, jamais sur la vraie.
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'admin@t.fr', '{"prenom":"Admin"}'),
 ('00000000-0000-0000-0000-00000000000c', 'com@t.fr', '{"prenom":"Com"}'),
 ('00000000-0000-0000-0000-000000000001', 'u13@t.fr', '{"prenom":"ParentU13"}');
update public.profils set statut = 'valide';
update public.profils set communication = true where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c');
insert into public.adhesions (user_id, categorie, fonction) values
 ('00000000-0000-0000-0000-00000000000a', 'Seniors', 'joueur'),
 ('00000000-0000-0000-0000-00000000000c', 'U11', 'parent'),
 ('00000000-0000-0000-0000-000000000001', 'U13', 'parent');
insert into public.messages (fil, user_id, texte) values
 ('general', '00000000-0000-0000-0000-00000000000a', 'g'), ('bureau', '00000000-0000-0000-0000-00000000000a', 'b'),
 ('communication', '00000000-0000-0000-0000-00000000000a', 'c'), ('Seniors', '00000000-0000-0000-0000-00000000000a', 's'),
 ('U11', '00000000-0000-0000-0000-00000000000c', 'u11'), ('U13', '00000000-0000-0000-0000-000000000001', 'u13');
insert into public.messages (fil, user_id, texte, photo) values
 ('U13', '00000000-0000-0000-0000-000000000001', '', '00000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111_800x600.jpg');
insert into storage.objects (bucket_id, name, owner) values ('photos', '00000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111_800x600.jpg', '00000000-0000-0000-0000-000000000001');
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
\set fils 'select string_agg(distinct fil, '','' order by fil) from public.messages'
\set photos 'select count(*)::text from storage.objects where bucket_id = ''photos'''
select '1. Com (parent U11) lit', pg_temp.comme('00000000-0000-0000-0000-00000000000c', :'fils');
select '2. Com voit la photo U13', pg_temp.comme('00000000-0000-0000-0000-00000000000c', :'photos');
select '3. Com écrit en U13', pg_temp.comme('00000000-0000-0000-0000-00000000000c', $q$with x as (insert into public.messages (fil, texte) values ('U13', 'x') returning 1) select count(*)::text from x$q$);
select '4. Admin + com (joueur Seniors) lit', pg_temp.comme('00000000-0000-0000-0000-00000000000a', :'fils');
select '5. Parent U13 (sans droit) lit', pg_temp.comme('00000000-0000-0000-0000-000000000001', :'fils');
select '6. Parent U13 voit sa photo', pg_temp.comme('00000000-0000-0000-0000-000000000001', :'photos');
