-- =====================================================================
-- Appli SCSP : base de données (Supabase / PostgreSQL)
-- À exécuter une fois dans l'éditeur SQL du projet Supabase.
-- Le script peut être relancé sans danger : il ne supprime aucune donnée.
-- =====================================================================

-- ---------- Tables ----------

-- Catégories : une par groupe d'âge, avec un fil de discussion chacune.
-- « En veille » : pas d'équipe engagée pour le moment (la catégorie reste prête à redémarrer).
create table if not exists public.categories (
  id text primary key,
  nom text not null,
  ordre int not null default 0
);
alter table public.categories add column if not exists en_veille boolean not null default false;

insert into public.categories (id, nom, ordre, en_veille) values
  ('Seniors', 'Seniors', 1, false),
  ('Seniors F', 'Seniors féminines', 2, false),
  ('U18', 'U18', 3, true),
  ('U15', 'U15', 4, false),
  ('U15F', 'U15 féminines', 5, false),
  ('U13', 'U13', 6, false),
  ('U11', 'U11', 7, false),
  ('U9', 'U9', 8, false),
  ('U7', 'U7', 9, false),
  ('Foot Baby', 'Foot Baby', 10, false)
on conflict (id) do update set ordre = excluded.ordre;

-- Profils : un par compte. Le premier compte créé devient administrateur.
create table if not exists public.profils (
  id uuid primary key references auth.users (id) on delete cascade,
  prenom text not null default '',
  nom text not null default '',
  demande text not null default '',
  role text not null default 'membre' check (role in ('membre', 'dirigeant', 'admin')),
  statut text not null default 'en_attente' check (statut in ('en_attente', 'valide', 'refuse')),
  cree_le timestamptz not null default now()
);
-- Droit « communication » : accès à la discussion Communication (posts Facebook/Instagram, affiches).
-- Indépendant du rôle : un parent, un joueur ou un coach peut l'avoir ; un dirigeant ne l'a que s'il se le donne.
alter table public.profils add column if not exists communication boolean not null default false;
-- Mode membre (Vince, 24/12) : un dirigeant ou un administrateur peut mettre ses droits en pause
-- pour utiliser l'appli comme un simple membre (joueur, parent, coach), puis les reprendre lui-même.
-- Le rôle ne change pas : il est seulement ignoré pendant la pause (fonction pause_mes_droits).
alter table public.profils add column if not exists pause_droits boolean not null default false;

-- Adhésions : à quelles catégories un compte a accès, et à quel titre.
create table if not exists public.adhesions (
  user_id uuid not null references public.profils (id) on delete cascade,
  categorie text not null references public.categories (id) on delete cascade,
  fonction text not null check (fonction in ('joueur', 'parent', 'coach')),
  primary key (user_id, categorie, fonction)
);

-- Joueurs : avec ou sans compte (les enfants n'ont pas de compte, leurs parents si).
create table if not exists public.joueurs (
  id uuid primary key default gen_random_uuid(),
  categorie text not null references public.categories (id),
  prenom text not null,
  nom text not null default '',
  numero int,
  poste text not null default '',
  compte uuid references public.profils (id) on delete set null,
  cree_le timestamptz not null default now()
);

-- Responsables : les parents d'un joueur.
create table if not exists public.responsables (
  joueur_id uuid not null references public.joueurs (id) on delete cascade,
  user_id uuid not null references public.profils (id) on delete cascade,
  primary key (joueur_id, user_id)
);

-- Matchs, plateaux, tournois et événements du club.
create table if not exists public.matchs (
  id uuid primary key default gen_random_uuid(),
  fff text unique,
  type text not null default 'Match' check (type in ('Match', 'Plateau', 'Tournoi', 'Événement')),
  categorie text references public.categories (id),
  equipe text not null default '',
  adversaire text not null default '',
  domicile boolean not null default true,
  competition text not null default '',
  jour date not null,
  heure time,
  rdv time,
  lieu text not null default '',
  arbitre_designe boolean not null default false,
  buts_pour int check (buts_pour >= 0),
  buts_contre int check (buts_contre >= 0),
  note text not null default '',
  maj_le timestamptz not null default now()
);
create index if not exists matchs_jour on public.matchs (jour);

-- Postes de bénévoles choisis pour un match par son coach ou un dirigeant :
-- [{"poste": "Buvette", "places": 2}, …], 12 postes au plus, de 1 à 20 places chacun.
-- Vide (null) : les postes par défaut (voir postes_requis).
create or replace function public.postes_valides (j jsonb) returns boolean
language plpgsql immutable as $$
declare
  x jsonb;
  nom text;
  vus text[] := '{}';
begin
  if j is null then
    return true;
  end if;
  if jsonb_typeof (j) <> 'array' or jsonb_array_length (j) > 12 then
    return false;
  end if;
  for x in select e from jsonb_array_elements (j) e loop
    if jsonb_typeof (x) <> 'object' or jsonb_typeof (x -> 'poste') is distinct from 'string'
       or jsonb_typeof (x -> 'places') is distinct from 'number' then
      return false;
    end if;
    if (select count(*) from jsonb_object_keys (x)) <> 2 then
      return false;
    end if;
    nom := x ->> 'poste';
    if nom <> btrim (nom) or char_length (nom) not between 1 and 40 or nom ~ '[[:cntrl:]]' then
      return false;
    end if;
    if (x ->> 'places') !~ '^[0-9]{1,2}$' or (x ->> 'places')::int not between 1 and 20 then
      return false;
    end if;
    if lower (nom) = any (vus) then
      return false;
    end if;
    vus := vus || lower (nom);
  end loop;
  return true;
end $$;

alter table public.matchs add column if not exists postes jsonb;
alter table public.matchs drop constraint if exists matchs_postes;
alter table public.matchs add constraint matchs_postes check (public.postes_valides (postes));

-- Convocations : une ligne par joueur convoqué, avec sa réponse.
create table if not exists public.convocations (
  match_id uuid not null references public.matchs (id) on delete cascade,
  joueur_id uuid not null references public.joueurs (id) on delete cascade,
  reponse text check (reponse in ('present', 'absent')),
  repondu_par uuid references public.profils (id) on delete set null,
  repondu_le timestamptz,
  primary key (match_id, joueur_id)
);

-- Bénévolat : qui tient quel poste sur quel match.
create table if not exists public.benevolat (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matchs (id) on delete cascade,
  poste text not null,
  user_id uuid not null default auth.uid () references public.profils (id) on delete cascade,
  cree_le timestamptz not null default now(),
  unique (match_id, poste, user_id)
);

-- Messages des fils de discussion : 'general', 'bureau', 'communication' ou l'id d'une catégorie.
-- Un message porte un texte, une photo (chemin dans le stockage « photos »), ou les deux.
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  fil text not null,
  user_id uuid not null default auth.uid () references public.profils (id) on delete cascade,
  texte text not null default '',
  photo text,
  cree_le timestamptz not null default now()
);
alter table public.messages add column if not exists photo text;
alter table public.messages alter column texte set default '';
alter table public.messages drop constraint if exists messages_texte_check;
alter table public.messages drop constraint if exists messages_contenu;
alter table public.messages add constraint messages_contenu check (
  char_length(texte) <= 2000 and (char_length(texte) >= 1 or photo is not null));
alter table public.messages drop constraint if exists messages_photo_format;
alter table public.messages add constraint messages_photo_format check (
  photo is null or photo ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}_[0-9]{1,5}x[0-9]{1,5}\.jpg$');
create index if not exists messages_fil on public.messages (fil, cree_le desc);
create index if not exists messages_photo on public.messages (photo) where photo is not null;

-- Entraînements : une ligne par séance. Les séances programmées ensemble (chaque semaine…)
-- partagent le même numéro de série, pour les modifier ou les supprimer d'un coup.
create table if not exists public.entrainements (
  id uuid primary key default gen_random_uuid(),
  categorie text not null references public.categories (id) on delete cascade,
  serie uuid,
  jour date not null,
  heure time not null,
  fin time,
  lieu text not null default '',
  note text not null default '',
  annule boolean not null default false,
  maj_le timestamptz not null default now()
);
create index if not exists entrainements_jour on public.entrainements (jour);
create index if not exists entrainements_serie on public.entrainements (serie);

-- Présences aux entraînements : tous les joueurs de la catégorie sont attendus ;
-- une ligne n'existe que quand quelqu'un a répondu (le joueur, un parent ou le coach).
create table if not exists public.presences (
  entrainement_id uuid not null references public.entrainements (id) on delete cascade,
  joueur_id uuid not null references public.joueurs (id) on delete cascade,
  reponse text not null check (reponse in ('present', 'absent')),
  repondu_par uuid references public.profils (id) on delete set null,
  repondu_le timestamptz not null default now(),
  primary key (entrainement_id, joueur_id)
);

-- Idées et problèmes remontés par les membres (bulle 💡 de l'appli) : seuls les administrateurs les lisent.
create table if not exists public.retours (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid () references public.profils (id) on delete set null,
  type text not null check (type in ('idee', 'probleme')),
  texte text not null check (char_length(texte) between 1 and 2000),
  page text not null default '' check (char_length(page) <= 100),
  traite boolean not null default false,
  cree_le timestamptz not null default now()
);

-- Annonces à l'ouverture de l'appli (Vince, 24/12) : une info importante, ou les nouveautés de l'appli.
-- Écrites par les administrateurs. Chaque membre validé voit celles en cours, une fois, en ouvrant l'appli
-- (ce qui a été vu est gardé sur le téléphone). « jusqu_au » : dernier jour d'affichage (facultatif).
create table if not exists public.annonces (
  id bigint generated always as identity primary key,
  type text not null default 'info' check (type in ('info', 'nouveautes')),
  titre text not null check (char_length(titre) between 1 and 120),
  texte text not null check (char_length(texte) between 1 and 3000),
  jusqu_au date,
  active boolean not null default true,
  auteur uuid default auth.uid () references public.profils (id) on delete set null,
  cree_le timestamptz not null default now()
);

-- Classements FFF : un par équipe (« Seniors 1 », « U13 2 »…), recopiés de la FFF avec le calendrier
-- (supabase/classements.sql). lignes = [{rang, equipe, pts, j, g, n, p, f, pen, bp, bc}, …] dans l'ordre FFF.
create table if not exists public.classements (
  equipe text primary key,
  categorie text references public.categories (id),
  competition text not null default '',
  lignes jsonb not null default '[]'::jsonb check (jsonb_typeof(lignes) = 'array'),
  maj_le timestamptz not null default now()
);

-- Coordonnées : le téléphone de chaque compte, facultatif, saisi par la personne dans « Mon profil » (Vince, 23/12).
-- Rangé à part des profils, que tout le club lit : ici seules quelques personnes le voient (voir voit_coordonnees).
create table if not exists public.coordonnees (
  user_id uuid primary key default auth.uid () references public.profils (id) on delete cascade,
  telephone text not null check (char_length(telephone) between 1 and 25),
  maj_le timestamptz not null default now()
);

-- Groupes de discussion (Vince, 26/12) : créés par les administrateurs, qui choisissent leurs membres.
-- Leur discussion s'appelle « groupe:<id> » dans la table messages ; seuls les membres du groupe la lisent.
create table if not exists public.groupes (
  id bigint generated always as identity primary key,
  nom text not null check (char_length(nom) between 1 and 60),
  description text not null default '' check (char_length(description) <= 300),
  cree_par uuid default auth.uid () references public.profils (id) on delete set null,
  cree_le timestamptz not null default now()
);
create table if not exists public.groupe_membres (
  groupe_id bigint not null references public.groupes (id) on delete cascade,
  user_id uuid not null references public.profils (id) on delete cascade,
  primary key (groupe_id, user_id)
);
create index if not exists groupe_membres_user on public.groupe_membres (user_id);

-- Messages privés (Vince, 26/12) : chacun peut écrire à la personne de son choix.
-- La discussion s'appelle « prive:<id1>:<id2> » (les deux comptes, dans l'ordre) : elle n'est lue que par
-- ces deux personnes, pas même par les administrateurs.
-- Blocages : tant que l'une des deux bloque l'autre, aucune ne peut écrire dans leur discussion privée.
create table if not exists public.blocages (
  user_id uuid not null default auth.uid () references public.profils (id) on delete cascade,
  bloque uuid not null references public.profils (id) on delete cascade,
  cree_le timestamptz not null default now(),
  primary key (user_id, bloque),
  check (user_id <> bloque)
);

-- Discussions privées supprimées (Vince, 26/12 : « pouvoir supprimer les discussions, seules celles du club restent fixes »).
-- Chacun retire une discussion privée de sa liste : les messages jusqu'à jusqu_a ne s'affichent plus chez lui,
-- l'autre personne garde les siens. Un nouveau message fait revenir la discussion, avec seulement la suite.
-- (Pour un groupe, un membre le quitte ; un administrateur peut le supprimer pour tout le monde.)
create table if not exists public.effacements (
  user_id uuid not null default auth.uid () references public.profils (id) on delete cascade,
  fil text not null,
  jusqu_a bigint not null,
  primary key (user_id, fil)
);

-- Mentions et notifications sur le téléphone (Vince, 26/12 : « @ une personne et qu'elle reçoive une notification,
-- ou quand un message est envoyé dans un groupe dont elle fait partie »).
-- Les personnes citées avec @ dans un message (l'appli les retrouve dans le texte au moment de l'envoi).
alter table public.messages add column if not exists mentions uuid[] not null default '{}';
alter table public.messages drop constraint if exists messages_mentions;
alter table public.messages add constraint messages_mentions check (cardinality(mentions) <= 20);

-- Téléphones (et navigateurs) qui ont accepté les notifications : l'adresse que le service de notifications
-- du téléphone (Apple, Google, Mozilla, Microsoft) a donnée, et les clés pour chiffrer ce qu'on lui envoie.
-- Effacée quand la personne coupe les notifications de ce téléphone ou s'y déconnecte.
create table if not exists public.push_abonnements (
  endpoint text primary key,
  user_id uuid not null default auth.uid () references public.profils (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  langue text not null default 'fr',
  cree_le timestamptz not null default now(),
  constraint push_endpoint check (char_length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'),
  constraint push_cles check (p256dh ~ '^[A-Za-z0-9_-]{86,88}={0,2}$' and auth ~ '^[A-Za-z0-9_-]{22,24}={0,2}$'),
  constraint push_langue check (langue in ('fr', 'en'))
);
create index if not exists push_abonnements_user on public.push_abonnements (user_id);

-- Ce que chacun veut recevoir (pas de ligne = tout) : les @, les messages privés, et chaque discussion du club
-- ou de groupe, sauf celles qu'il a coupées (Vince, 26/12 : « faire pareil pour les discussions du club »).
-- Une discussion coupée prévient quand même d'un @.
create table if not exists public.notif_reglages (
  user_id uuid primary key default auth.uid () references public.profils (id) on delete cascade,
  mentions boolean not null default true,
  prives boolean not null default true,
  coupes text[] not null default '{}' check (cardinality(coupes) <= 200),
  maj_le timestamptz not null default now()
);

-- Messages déjà annoncés : chacun ne l'est qu'une fois (l'appli de l'auteur demande l'envoi juste après l'avoir posté).
create table if not exists public.notifs_faites (
  message_id bigint primary key references public.messages (id) on delete cascade,
  le timestamptz not null default now()
);

-- Notifications d'essai demandées depuis « Mon profil ».
create table if not exists public.notif_essais (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid () references public.profils (id) on delete cascade,
  endpoint text not null,
  envoye boolean not null default false,
  cree_le timestamptz not null default now()
);

-- Clés de l'appli pour les notifications (norme VAPID) : créées par la fonction « notifier » à son premier appel.
-- Personne ne les saisit ni ne les lit dans l'appli : seule la fonction y accède.
create table if not exists public.notif_cles (
  id int primary key default 1 check (id = 1),
  publique text not null,
  privee jsonb not null,
  cree_le timestamptz not null default now()
);

-- ---------- Minibus (Vince, 28/12) ----------
-- Les minibus du club. Chaque samedi et dimanche (jours réglables), ils vont automatiquement aux déplacements
-- les plus lointains (matchs.km) ; un dirigeant peut changer. Un conducteur doit avoir envoyé son permis,
-- vérifié par un dirigeant. Les conducteurs envoient leurs tickets d'essence pour être remboursés.
create table if not exists public.minibus (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,20}$'),
  nom text not null default '' check (char_length (nom) <= 60),
  places int not null default 9 check (places between 2 and 9),
  ordre int not null default 1,
  actif boolean not null default true
);
insert into public.minibus (id, nom, ordre) values ('SCSP1', 'SCSP1', 1), ('SCSP2', 'SCSP2', 2)
on conflict (id) do nothing;

-- Distance d'un déplacement, en km depuis le stade de la Moutte (à vol d'oiseau), pour choisir les plus lointains.
alter table public.matchs add column if not exists km int;
alter table public.matchs drop constraint if exists matchs_km;
alter table public.matchs add constraint matchs_km check (km is null or km between 0 and 2000);

-- Jours où les minibus sont attribués automatiquement (1 = lundi … 7 = dimanche).
create table if not exists public.minibus_reglages (
  id int primary key default 1 check (id = 1),
  jours int[] not null default '{6,7}' check (jours <@ '{1,2,3,4,5,6,7}'::int[] and cardinality (jours) <= 7),
  maj_le timestamptz not null default now()
);
insert into public.minibus_reglages (id) values (1) on conflict (id) do nothing;

-- Choix d'un dirigeant pour un minibus un jour donné : un match (ou événement) de ce jour,
-- ou une autre raison (réservé pour…, au garage…). Sans ligne : attribution automatique.
create table if not exists public.minibus_resas (
  jour date not null,
  minibus text not null references public.minibus (id) on delete cascade,
  match_id uuid references public.matchs (id) on delete cascade,
  motif text not null default '' check (char_length (motif) <= 80),
  par uuid default auth.uid () references public.profils (id) on delete set null,
  maj_le timestamptz not null default now(),
  primary key (jour, minibus),
  check (match_id is not null or char_length (btrim (motif)) >= 1)
);

-- Conducteur d'un minibus un jour donné (un par minibus et par jour).
create table if not exists public.minibus_conducteurs (
  jour date not null,
  minibus text not null references public.minibus (id) on delete cascade,
  user_id uuid not null default auth.uid () references public.profils (id) on delete cascade,
  cree_le timestamptz not null default now(),
  primary key (jour, minibus)
);

-- Permis de conduire : une photo par personne, dans le stockage privé « documents » (<id du compte>/permis/…).
-- Vue seulement par la personne et les dirigeants ; un dirigeant le marque vérifié.
create table if not exists public.permis (
  user_id uuid primary key default auth.uid () references public.profils (id) on delete cascade,
  fichier text not null,
  envoye_le timestamptz not null default now(),
  verifie boolean not null default false,
  verifie_par uuid references public.profils (id) on delete set null,
  verifie_le timestamptz,
  check (fichier ~ ('^' || user_id::text || '/permis/[A-Za-z0-9_-]{1,60}[.]jpg$'))
);

-- Tickets d'essence : demande de remboursement avec la photo du ticket (<id du compte>/frais/…).
create table if not exists public.frais (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid () references public.profils (id) on delete cascade,
  jour date not null,
  minibus text references public.minibus (id) on delete set null,
  montant numeric(7, 2) not null check (montant > 0 and montant <= 1000),
  fichier text not null,
  note text not null default '' check (char_length (note) <= 300),
  statut text not null default 'demande' check (statut in ('demande', 'rembourse', 'refuse')),
  reponse text not null default '' check (char_length (reponse) <= 300),
  traite_par uuid references public.profils (id) on delete set null,
  traite_le timestamptz,
  cree_le timestamptz not null default now(),
  check (fichier ~ ('^' || user_id::text || '/frais/[A-Za-z0-9_-]{1,60}[.]jpg$'))
);
create index if not exists frais_user on public.frais (user_id);

-- ---------- Accès de l'API ----------
-- Donné explicitement : le projet n'ouvre pas les nouvelles tables à l'API automatiquement.
-- Ce que chacun peut voir ou modifier est ensuite limité par les règles (RLS) plus bas.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on
  public.categories, public.profils, public.adhesions, public.joueurs, public.responsables,
  public.matchs, public.convocations, public.benevolat, public.messages,
  public.entrainements, public.presences, public.retours, public.classements, public.coordonnees,
  public.annonces, public.groupes, public.groupe_membres, public.blocages, public.effacements,
  public.minibus, public.minibus_reglages, public.minibus_resas, public.minibus_conducteurs, public.permis, public.frais
  to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ---------- Fonctions d'accès ----------

create or replace function public.est_valide () returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profils where id = auth.uid () and statut = 'valide');
$$;

create or replace function public.est_dirigeant () returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profils
                 where id = auth.uid () and statut = 'valide' and role in ('dirigeant', 'admin')
                   and not pause_droits);
$$;

create or replace function public.est_admin () returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profils
                 where id = auth.uid () and statut = 'valide' and role = 'admin'
                   and not pause_droits);
$$;

-- Droit communication : donné par un dirigeant (fonction gerer_communication).
-- Être dirigeant ne le donne pas : un dirigeant qui fait la communication se le donne en plus.
create or replace function public.est_comm () returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profils
                 where id = auth.uid () and statut = 'valide' and communication);
$$;

create or replace function public.dans_categorie (cat text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_valide () and exists (
    select 1 from public.adhesions where user_id = auth.uid () and categorie = cat);
$$;

create or replace function public.est_coach (cat text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_valide () and exists (
    select 1 from public.adhesions
    where user_id = auth.uid () and categorie = cat and fonction = 'coach');
$$;

-- Qui voit le téléphone d'un compte : la personne elle-même, les dirigeants, les coachs des catégories
-- dont elle est membre, et les membres des catégories qu'elle encadre (pour joindre son coach).
create or replace function public.voit_coordonnees (u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_valide () and (
    u = auth.uid ()
    or public.est_dirigeant ()
    or exists (select 1 from public.adhesions a where a.user_id = u and public.est_coach (a.categorie))
    or exists (select 1 from public.adhesions a where a.user_id = u and a.fonction = 'coach' and public.dans_categorie (a.categorie)));
$$;

-- Membre du groupe dont la discussion est f (« groupe:<id> »). Comparé en texte : rien à convertir.
create or replace function public.dans_groupe (f text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_valide () and exists (
    select 1 from public.groupe_membres where 'groupe:' || groupe_id = f and user_id = auth.uid ());
$$;

-- Discussion privée « prive:<id1>:<id2> » (id1 avant id2) dont le compte connecté est l'une des deux personnes.
create or replace function public.dans_prive (f text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    f ~ '^prive:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and split_part(f, ':', 2) collate "C" < split_part(f, ':', 3) collate "C"
    and auth.uid ()::text in (split_part(f, ':', 2), split_part(f, ':', 3)), false);
$$;

-- Écrire en privé : l'autre personne a un compte validé, et aucune des deux n'a bloqué l'autre.
create or replace function public.peut_ecrire_prive (f text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  autre uuid;
begin
  if not public.est_valide () or not public.dans_prive (f) then
    return false;
  end if;
  autre := (case when split_part(f, ':', 2) = auth.uid ()::text then split_part(f, ':', 3) else split_part(f, ':', 2) end)::uuid;
  return exists (select 1 from public.profils where id = autre and statut = 'valide')
     and not exists (select 1 from public.blocages
                     where (user_id = auth.uid () and bloque = autre) or (user_id = autre and bloque = auth.uid ()));
end $$;

-- Qui écrit dans quel fil : le général pour tous, le bureau pour les dirigeants,
-- la communication pour ceux qui ont le droit communication,
-- le fil d'une catégorie pour ses membres seulement (joueurs, parents, coachs),
-- un groupe pour ses membres, une discussion privée pour ses deux personnes (Vince, 26/12).
-- Un dirigeant n'entre dans le fil d'une catégorie que s'il en est membre (Vince, 20/12).
create or replace function public.peut_ecrire_fil (f text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_valide () and (
    f = 'general'
    or (f = 'bureau' and public.est_dirigeant ())
    or (f = 'communication' and public.est_comm ())
    or (f like 'groupe:%' and public.dans_groupe (f))
    or (f like 'prive:%' and public.peut_ecrire_prive (f))
    or (f not in ('bureau', 'communication') and f not like 'groupe:%' and f not like 'prive:%'
        and public.dans_categorie (f)));
$$;

-- Qui lit quel fil : ceux qui peuvent y écrire, et eux seuls. Le droit communication ne donne plus
-- la lecture des discussions des catégories (Vince, 26/12) : il a Général et Communication (et Bureau s'il est dirigeant).
-- Une discussion privée reste lisible par ses deux personnes même quand elles ne peuvent plus y écrire (blocage, compte refusé).
create or replace function public.peut_lire_fil (f text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.peut_ecrire_fil (f) or (public.est_valide () and public.dans_prive (f));
$$;

-- Une photo du stockage est visible par ceux qui lisent la discussion où elle a été envoyée.
create or replace function public.peut_voir_photo (chemin text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.messages m where m.photo = chemin and public.peut_lire_fil (m.fil));
$$;

-- Le compte connecté est-il parent (responsable) de ce joueur ?
create or replace function public.est_responsable (j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_valide () and exists (
    select 1 from public.responsables where joueur_id = j and user_id = auth.uid ());
$$;

-- Ce joueur est-il le compte connecté lui-même ?
create or replace function public.est_moi (j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_valide () and exists (
    select 1 from public.joueurs where id = j and compte = auth.uid ());
$$;

-- Le compte connecté est-il coach de la catégorie de ce joueur ?
create or replace function public.coach_du_joueur (j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.joueurs where id = j and public.est_coach (categorie));
$$;

-- Catégorie d'une séance d'entraînement.
create or replace function public.cat_entrainement (e uuid) returns text
language sql stable security definer set search_path = public as $$
  select categorie from public.entrainements where id = e;
$$;

-- Foot à 11 : il faut un arbitre de touche.
create or replace function public.foot_a_11 (m public.matchs) returns boolean
language sql stable as $$
  select coalesce(m.categorie, '') not in ('U13', 'U11', 'U9', 'U7', 'Foot Baby')
     and m.equipe not in ('Seniors F8', 'Seniors F2')
     and m.competition !~* '(^|[^A-Z0-9])A 8([^0-9]|$)';
$$;

-- Postes de bénévoles demandés pour un match : ceux choisis par son coach ou un dirigeant (matchs.postes),
-- sinon par défaut : à domicile, buvette, arbitre de touche, arbitre central si aucun arbitre n'est désigné ;
-- à l'extérieur : arbitre de touche.
create or replace function public.postes_requis (m public.matchs) returns text[]
language sql stable as $$
  select case
    when m.postes is not null then
      array (select e.x ->> 'poste' from jsonb_array_elements (m.postes) with ordinality as e (x, i) order by e.i)
    when m.type = 'Événement' then array['Installation', 'Buvette', 'Rangement']
    when m.type <> 'Match' then case when m.domicile then array['Buvette'] else array[]::text[] end
    else array_remove(array[
      case when m.domicile then 'Buvette' end,
      case when public.foot_a_11 (m) then 'Arbitre de touche' end,
      case when m.domicile and not m.arbitre_designe then 'Arbitre central' end
    ], null)
  end;
$$;

create or replace function public.places_poste (p text) returns int
language sql immutable as $$
  select case p when 'Buvette' then 2 when 'Installation' then 3 when 'Rangement' then 3 else 1 end;
$$;

-- Places d'un poste pour ce match : celles choisies, sinon le nombre par défaut.
create or replace function public.places_poste (m public.matchs, p text) returns int
language sql stable as $$
  select case
    when m.postes is null then public.places_poste (p)
    else coalesce ((select (e ->> 'places')::int from jsonb_array_elements (m.postes) e where e ->> 'poste' = p limit 1), 0)
  end;
$$;

-- ---------- Déclencheurs ----------

-- Profil créé automatiquement à l'inscription.
create or replace function public.nouveau_compte () returns trigger
language plpgsql security definer set search_path = public as $$
declare
  premier boolean;
begin
  select not exists (select 1 from public.profils) into premier;
  insert into public.profils (id, prenom, nom, demande, role, statut)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'prenom', ''), 60),
    left(coalesce(new.raw_user_meta_data ->> 'nom', ''), 60),
    left(coalesce(new.raw_user_meta_data ->> 'demande', ''), 300),
    case when premier then 'admin' else 'membre' end,
    case when premier then 'valide' else 'en_attente' end);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.nouveau_compte ();

-- Inscription à un poste : seulement les postes demandés, dans la limite des places.
create or replace function public.verifier_benevolat () returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m public.matchs;
  n int;
begin
  perform pg_advisory_xact_lock(hashtext(new.match_id::text || new.poste));
  select * into m from public.matchs where id = new.match_id;
  if not found then
    raise exception 'Match introuvable';
  end if;
  if not (new.poste = any (public.postes_requis (m))) then
    raise exception 'Ce poste n''est pas demandé pour ce match';
  end if;
  select count(*) into n from public.benevolat where match_id = new.match_id and poste = new.poste;
  if n >= public.places_poste (m, new.poste) then
    raise exception 'Ce poste est déjà pourvu';
  end if;
  return new;
end $$;

drop trigger if exists benevolat_verif on public.benevolat;
create trigger benevolat_verif
  before insert on public.benevolat
  for each row execute function public.verifier_benevolat ();

-- Réponse à une convocation : on garde qui a répondu et quand.
create or replace function public.trace_reponse () returns trigger
language plpgsql as $$
begin
  if new.reponse is distinct from old.reponse then
    new.repondu_par := auth.uid ();
    new.repondu_le := now();
  end if;
  return new;
end $$;

drop trigger if exists convocation_reponse on public.convocations;
create trigger convocation_reponse
  before update on public.convocations
  for each row execute function public.trace_reponse ();

-- Un groupe supprimé emporte sa discussion.
create or replace function public.groupe_supprime () returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.messages where fil = 'groupe:' || old.id;
  return old;
end $$;
drop trigger if exists groupe_supprime on public.groupes;
create trigger groupe_supprime
  after delete on public.groupes
  for each row execute function public.groupe_supprime ();

-- Réponse à un entraînement : le joueur doit être de la catégorie, la séance pas annulée ;
-- on garde qui a répondu et quand.
create or replace function public.verifier_presence () returns trigger
language plpgsql security definer set search_path = public as $$
declare
  e public.entrainements;
  j public.joueurs;
begin
  select * into e from public.entrainements where id = new.entrainement_id;
  select * into j from public.joueurs where id = new.joueur_id;
  if e.id is null or j.id is null or j.categorie <> e.categorie then
    raise exception 'Ce joueur n''est pas dans cette catégorie';
  end if;
  if e.annule then
    raise exception 'Cette séance est annulée';
  end if;
  new.repondu_par := auth.uid ();
  new.repondu_le := now();
  return new;
end $$;

drop trigger if exists presence_verif on public.presences;
create trigger presence_verif
  before insert or update on public.presences
  for each row execute function public.verifier_presence ();

-- ---------- Gestion des comptes par les dirigeants ----------

create or replace function public.gerer_compte (cible uuid, nouveau_statut text, nouveau_role text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  actuel public.profils;
begin
  if not public.est_dirigeant () then
    raise exception 'Réservé aux dirigeants';
  end if;
  select * into actuel from public.profils where id = cible;
  if not found then
    raise exception 'Compte introuvable';
  end if;
  if (actuel.role in ('dirigeant', 'admin') or nouveau_role in ('dirigeant', 'admin'))
     and not public.est_admin () then
    raise exception 'Seul un administrateur peut gérer les dirigeants';
  end if;
  if cible = auth.uid () and nouveau_role is distinct from actuel.role and nouveau_role is not null then
    raise exception 'Vous ne pouvez pas changer votre propre rôle';
  end if;
  update public.profils
     set statut = coalesce(nouveau_statut, statut),
         role = coalesce(nouveau_role, role),
         -- un changement de rôle repart sans pause
         pause_droits = case when nouveau_role is not null and nouveau_role <> role then false else pause_droits end
   where id = cible;
end $$;

revoke all on function public.gerer_compte (uuid, text, text) from public, anon;
grant execute on function public.gerer_compte (uuid, text, text) to authenticated;

-- Donner ou retirer le droit communication : réservé aux dirigeants.
create or replace function public.gerer_communication (cible uuid, actif boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.est_dirigeant () then
    raise exception 'Réservé aux dirigeants';
  end if;
  update public.profils set communication = coalesce(actif, false) where id = cible;
  if not found then
    raise exception 'Compte introuvable';
  end if;
end $$;

revoke all on function public.gerer_communication (uuid, boolean) from public, anon;
grant execute on function public.gerer_communication (uuid, boolean) to authenticated;

-- Mode membre : mettre ses propres droits de dirigeant ou d'administrateur en pause, ou les reprendre.
-- Seul le compte lui-même le fait, à tout moment, même pendant la pause.
create or replace function public.pause_mes_droits (actif boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profils set pause_droits = coalesce(actif, false)
   where id = auth.uid () and statut = 'valide' and role in ('dirigeant', 'admin');
  if not found then
    raise exception 'Réservé aux dirigeants et aux administrateurs';
  end if;
end $$;

revoke all on function public.pause_mes_droits (boolean) from public, anon;
grant execute on function public.pause_mes_droits (boolean) to authenticated;

-- Liste des comptes pour les dirigeants (avec l'email et la demande d'inscription).
create or replace function public.liste_comptes ()
returns table (id uuid, prenom text, nom text, email text, demande text,
               role text, statut text, cree_le timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_dirigeant () then
    raise exception 'Réservé aux dirigeants';
  end if;
  return query
    select p.id, p.prenom, p.nom, u.email::text, p.demande, p.role, p.statut, p.cree_le
      from public.profils p join auth.users u on u.id = p.id
     order by p.statut = 'en_attente' desc, p.nom, p.prenom;
end $$;

revoke all on function public.liste_comptes () from public, anon;
grant execute on function public.liste_comptes () to authenticated;

-- Chacun peut supprimer son compte et ses données (RGPD).
create or replace function public.supprimer_mon_compte ()
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid () is null then
    raise exception 'Non connecté';
  end if;
  -- (le rôle lui-même, pas est_admin () : un administrateur en mode membre reste administrateur)
  if exists (select 1 from public.profils where id = auth.uid () and role = 'admin' and statut = 'valide')
     and (select count(*) from public.profils where role = 'admin' and statut = 'valide') = 1 then
    raise exception 'Vous êtes le seul administrateur : nommez-en un autre avant de supprimer votre compte';
  end if;
  delete from auth.users where id = auth.uid ();
end $$;

revoke all on function public.supprimer_mon_compte () from public, anon;
grant execute on function public.supprimer_mon_compte () to authenticated;

-- ---------- Notifications sur le téléphone (Vince, 26/12) ----------
-- L'appli envoie un message, puis demande à la fonction « notifier » (supabase/functions/notifier) de l'annoncer.
-- La fonction appelle notifications_a_envoyer, qui décide qui prévenir, et envoie. Ces fonctions-là ne sont pas
-- ouvertes à l'appli (voir plus bas) : seule la fonction « notifier », branchée directement sur la base, les appelle.

-- Ce téléphone accepte les notifications : on garde son adresse pour le compte connecté (s'il servait à un autre
-- compte avant, celui-ci n'y reçoit plus rien). 10 appareils au plus par personne : les plus anciens sont oubliés.
create or replace function public.enregistrer_abonnement (p_endpoint text, p_p256dh text, p_auth text, p_langue text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.est_valide () then
    raise exception 'Compte pas encore validé';
  end if;
  delete from public.push_abonnements where endpoint = p_endpoint;
  insert into public.push_abonnements (endpoint, user_id, p256dh, auth, langue)
    values (p_endpoint, auth.uid (), p_p256dh, p_auth, case when p_langue = 'en' then 'en' else 'fr' end);
  delete from public.push_abonnements a
   where a.user_id = auth.uid ()
     and a.endpoint not in (select b.endpoint from public.push_abonnements b
                             where b.user_id = auth.uid () order by b.cree_le desc limit 10);
end $$;

-- Notification d'essai sur ce téléphone (bouton du profil) : une toutes les 20 secondes au plus.
create or replace function public.demander_essai (p_endpoint text)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  n bigint;
begin
  if not exists (select 1 from public.push_abonnements where endpoint = p_endpoint and user_id = auth.uid ())
     or not public.est_valide () then
    raise exception 'Activez d''abord les notifications sur ce téléphone';
  end if;
  if exists (select 1 from public.notif_essais where user_id = auth.uid () and cree_le > now () - interval '20 seconds') then
    raise exception 'Patientez quelques secondes avant un nouvel essai';
  end if;
  delete from public.notif_essais where cree_le < now () - interval '1 day';
  insert into public.notif_essais (user_id, endpoint) values (auth.uid (), p_endpoint) returning id into n;
  return n;
end $$;

-- Nom d'une discussion dans une notification, en français ou en anglais.
create or replace function public.nom_fil_notif (f text, langue text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when f = 'general' then case langue when 'en' then 'General' else 'Général' end
    when f = 'bureau' then case langue when 'en' then 'Committee' else 'Bureau' end
    when f = 'communication' then case langue when 'en' then 'Media' else 'Communication' end
    when f like 'groupe:%' then coalesce((select g.nom from public.groupes g where 'groupe:' || g.id = f), 'Groupe')
    when f like 'prive:%' then case langue when 'en' then 'Private chat' else 'Discussion privée' end
    else coalesce((select case when langue = 'en' and c.nom = 'Seniors féminines' then 'Women''s seniors'
                               when langue = 'en' and c.nom = 'U15 féminines' then 'U15 girls'
                               else c.nom end
                     from public.categories c where c.id = f), f)
  end;
$$;

-- Qui prévenir d'un nouveau message, et quoi lui dire (une ligne par téléphone) :
--  * les personnes citées avec @, dans n'importe quelle discussion ;
--  * l'autre personne d'une discussion privée ;
--  * pour une discussion du club ou un groupe : ceux qui la lisent et ne l'ont pas coupée.
-- Jamais l'auteur, jamais quelqu'un qui ne peut pas lire la discussion (mêmes règles que l'appli : on se met à sa place),
-- et selon ses réglages. Un message n'est annoncé qu'une fois, et seulement dans les 10 minutes qui suivent son envoi.
create or replace function public.notifications_a_envoyer (p_message bigint)
returns table (endpoint text, p256dh text, auth text, langue text, titre text, texte text, fil text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  m public.messages;
  n int;
  nom_auteur text;
  prenom_auteur text;
  extrait text;
  sep text;
  r record;
  a record;
  avant_sub text := current_setting('request.jwt.claim.sub', true);
  avant_claims text := current_setting('request.jwt.claims', true);
begin
  select * into m from public.messages where id = p_message;
  if not found or m.cree_le < now () - interval '10 minutes' then
    return;
  end if;
  insert into public.notifs_faites (message_id) values (p_message) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then
    return;
  end if;
  delete from public.notifs_faites where le < now () - interval '2 days';

  select coalesce(nullif(trim(coalesce(p.prenom, '') || ' ' || coalesce(p.nom, '')), ''), 'SCSP'),
         coalesce(nullif(p.prenom, ''), nullif(p.nom, ''), 'SCSP')
    into nom_auteur, prenom_auteur
    from public.profils p where p.id = m.user_id;
  extrait := case when m.texte = '' then '📷 Photo' else left(regexp_replace(m.texte, '\s+', ' ', 'g'), 180) end;

  for r in
    select distinct on (x.u) x.u, x.motif
      from (select unnest(m.mentions) as u, 'mention'::text as motif, 1 as rang
            union all
            select v::uuid, 'prive', 0
              from unnest(array[split_part(m.fil, ':', 2), split_part(m.fil, ':', 3)]) v
             where m.fil ~ '^prive:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            union all
            -- discussion du club ou groupe : tous ceux qui ont un téléphone abonné (qui la lit : vérifié plus bas)
            select distinct pa.user_id, 'discussion', 2 from public.push_abonnements pa
             where m.fil not like 'prive:%') x
     where x.u <> m.user_id
       and exists (select 1 from public.push_abonnements pa where pa.user_id = x.u)
     order by x.u, x.rang
  loop
    if exists (select 1 from public.notif_reglages g
                where g.user_id = r.u
                  and (case r.motif when 'mention' then not g.mentions
                                    when 'prive' then not g.prives
                                    else m.fil = any (g.coupes) end)) then
      continue;
    end if;
    -- À la place de cette personne : peut-elle lire la discussion ?
    perform set_config('request.jwt.claim.sub', r.u::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', r.u, 'role', 'authenticated')::text, true);
    if not public.peut_lire_fil (m.fil) then
      continue;
    end if;
    for a in select pa.endpoint, pa.p256dh, pa.auth, pa.langue from public.push_abonnements pa where pa.user_id = r.u loop
      endpoint := a.endpoint;
      p256dh := a.p256dh;
      auth := a.auth;
      langue := a.langue;
      fil := m.fil;
      sep := case a.langue when 'en' then ': ' else ' : ' end;
      if r.motif = 'prive' then
        titre := nom_auteur;
        texte := extrait;
      elsif r.motif = 'discussion' then
        titre := public.nom_fil_notif (m.fil, a.langue);
        texte := prenom_auteur || sep || extrait;
      else
        titre := nom_auteur || case a.langue when 'en' then ' mentioned you' else ' vous a mentionné' end;
        texte := public.nom_fil_notif (m.fil, a.langue) || sep || extrait;
      end if;
      return next;
    end loop;
  end loop;
  perform set_config('request.jwt.claim.sub', coalesce(avant_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(avant_claims, ''), true);
end $$;

-- La notification d'essai demandée depuis un téléphone : envoyée une fois, à ce téléphone seulement.
create or replace function public.essai_a_envoyer (p_essai bigint)
returns table (endpoint text, p256dh text, auth text, langue text, titre text, texte text, fil text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  e public.notif_essais;
begin
  update public.notif_essais ne set envoye = true
   where ne.id = p_essai and not ne.envoye and ne.cree_le > now () - interval '5 minutes'
  returning ne.* into e;
  if e.id is null then
    return;
  end if;
  return query
    select pa.endpoint, pa.p256dh, pa.auth, pa.langue,
           case pa.langue when 'en' then 'Notifications are on' else 'Notifications activées' end,
           case pa.langue when 'en' then 'New messages in your chats will show up here.'
                else 'Les nouveaux messages de vos discussions s''afficheront ici.' end,
           null::text
      from public.push_abonnements pa
     where pa.endpoint = e.endpoint and pa.user_id = e.user_id;
end $$;

-- ---------- Droits (Row Level Security) ----------

alter table public.categories enable row level security;
alter table public.profils enable row level security;
alter table public.adhesions enable row level security;
alter table public.joueurs enable row level security;
alter table public.responsables enable row level security;
alter table public.matchs enable row level security;
alter table public.convocations enable row level security;
alter table public.benevolat enable row level security;
alter table public.messages enable row level security;
alter table public.entrainements enable row level security;
alter table public.presences enable row level security;
alter table public.retours enable row level security;
alter table public.annonces enable row level security;
alter table public.classements enable row level security;
alter table public.coordonnees enable row level security;
alter table public.groupes enable row level security;
alter table public.groupe_membres enable row level security;
alter table public.blocages enable row level security;
alter table public.effacements enable row level security;
alter table public.push_abonnements enable row level security;
alter table public.notif_reglages enable row level security;
alter table public.notifs_faites enable row level security;
alter table public.notif_essais enable row level security;
alter table public.notif_cles enable row level security;

-- Catégories
drop policy if exists categories_lire on public.categories;
create policy categories_lire on public.categories for select to authenticated using (true);
drop policy if exists categories_admin on public.categories;
create policy categories_admin on public.categories for all to authenticated
  using (public.est_admin ()) with check (public.est_admin ());

-- Profils : chacun voit le sien ; les membres validés voient les noms des autres.
drop policy if exists profils_lire on public.profils;
create policy profils_lire on public.profils for select to authenticated
  using (id = auth.uid () or public.est_valide ());
drop policy if exists profils_modifier on public.profils;
create policy profils_modifier on public.profils for update to authenticated
  using (id = auth.uid ()) with check (id = auth.uid ());
revoke insert, update, delete on public.profils from anon, authenticated;
grant update (prenom, nom) on public.profils to authenticated;
-- La demande d'inscription n'est lisible que par les dirigeants (fonction liste_comptes).
revoke select on public.profils from anon, authenticated;
grant select (id, prenom, nom, role, statut, cree_le, communication, pause_droits) on public.profils to authenticated;

-- Adhésions : gérées par les dirigeants.
drop policy if exists adhesions_lire on public.adhesions;
create policy adhesions_lire on public.adhesions for select to authenticated
  using (user_id = auth.uid () or public.est_dirigeant () or public.dans_categorie (categorie));
drop policy if exists adhesions_gerer on public.adhesions;
create policy adhesions_gerer on public.adhesions for all to authenticated
  using (public.est_dirigeant () or (fonction <> 'coach' and public.est_coach (categorie)))
  with check (public.est_dirigeant () or (fonction <> 'coach' and public.est_coach (categorie)));

-- Joueurs : visibles dans leur catégorie, gérés par les coachs et les dirigeants.
drop policy if exists joueurs_lire on public.joueurs;
create policy joueurs_lire on public.joueurs for select to authenticated
  using (public.est_dirigeant () or public.dans_categorie (categorie)
         or (public.est_valide () and compte = auth.uid ()) or public.est_responsable (id));
drop policy if exists joueurs_gerer on public.joueurs;
create policy joueurs_gerer on public.joueurs for all to authenticated
  using (public.est_dirigeant () or public.est_coach (categorie))
  with check (public.est_dirigeant () or public.est_coach (categorie));

-- Responsables
drop policy if exists responsables_lire on public.responsables;
create policy responsables_lire on public.responsables for select to authenticated
  using (user_id = auth.uid () or public.est_dirigeant () or public.coach_du_joueur (joueur_id));
drop policy if exists responsables_gerer on public.responsables;
create policy responsables_gerer on public.responsables for all to authenticated
  using (public.est_dirigeant () or public.coach_du_joueur (joueur_id))
  with check (public.est_dirigeant () or public.coach_du_joueur (joueur_id));

-- Coordonnées : lues selon voit_coordonnees ; chacun écrit ou efface seulement son propre numéro.
drop policy if exists coordonnees_lire on public.coordonnees;
create policy coordonnees_lire on public.coordonnees for select to authenticated
  using (public.voit_coordonnees (user_id));
drop policy if exists coordonnees_gerer on public.coordonnees;
create policy coordonnees_gerer on public.coordonnees for all to authenticated
  using (user_id = auth.uid ()) with check (user_id = auth.uid ());

-- Classements : tout le club les voit ; les dirigeants les mettent à jour.
drop policy if exists classements_lire on public.classements;
create policy classements_lire on public.classements for select to authenticated
  using (public.est_valide ());
drop policy if exists classements_gerer on public.classements;
create policy classements_gerer on public.classements for all to authenticated
  using (public.est_dirigeant ()) with check (public.est_dirigeant ());

-- Matchs : tout le club voit le calendrier ; coachs et dirigeants le modifient.
drop policy if exists matchs_lire on public.matchs;
create policy matchs_lire on public.matchs for select to authenticated
  using (public.est_valide ());
drop policy if exists matchs_gerer on public.matchs;
create policy matchs_gerer on public.matchs for all to authenticated
  using (public.est_dirigeant () or (categorie is not null and public.est_coach (categorie)))
  with check (public.est_dirigeant () or (categorie is not null and public.est_coach (categorie)));

-- Convocations : visibles dans la catégorie ; les coachs convoquent ;
-- les parents et le joueur lui-même répondent.
drop policy if exists convocations_lire on public.convocations;
create policy convocations_lire on public.convocations for select to authenticated
  using (public.est_dirigeant ()
         or exists (select 1 from public.matchs m where m.id = match_id and public.dans_categorie (m.categorie))
         or public.est_responsable (joueur_id) or public.est_moi (joueur_id));
drop policy if exists convocations_ajouter on public.convocations;
create policy convocations_ajouter on public.convocations for insert to authenticated
  with check (public.est_dirigeant ()
         or exists (select 1 from public.matchs m where m.id = match_id and public.est_coach (m.categorie)));
drop policy if exists convocations_retirer on public.convocations;
create policy convocations_retirer on public.convocations for delete to authenticated
  using (public.est_dirigeant ()
         or exists (select 1 from public.matchs m where m.id = match_id and public.est_coach (m.categorie)));
drop policy if exists convocations_repondre on public.convocations;
create policy convocations_repondre on public.convocations for update to authenticated
  using (public.est_dirigeant ()
         or exists (select 1 from public.matchs m where m.id = match_id and public.est_coach (m.categorie))
         or public.est_responsable (joueur_id) or public.est_moi (joueur_id))
  with check (true);
revoke update on public.convocations from anon, authenticated;
grant update (reponse) on public.convocations to authenticated;

-- Bénévolat : tout membre validé s'inscrit lui-même ; il se désinscrit, ou un dirigeant le retire.
drop policy if exists benevolat_lire on public.benevolat;
create policy benevolat_lire on public.benevolat for select to authenticated
  using (public.est_valide ());
drop policy if exists benevolat_inscrire on public.benevolat;
create policy benevolat_inscrire on public.benevolat for insert to authenticated
  with check (public.est_valide () and (user_id = auth.uid () or public.est_dirigeant ()));
drop policy if exists benevolat_retirer on public.benevolat;
create policy benevolat_retirer on public.benevolat for delete to authenticated
  using (user_id = auth.uid () or public.est_dirigeant ());
revoke update on public.benevolat from anon, authenticated;

-- Messages
drop policy if exists messages_lire on public.messages;
create policy messages_lire on public.messages for select to authenticated
  using (public.peut_lire_fil (fil));
drop policy if exists messages_ecrire on public.messages;
create policy messages_ecrire on public.messages for insert to authenticated
  with check (user_id = auth.uid () and public.peut_ecrire_fil (fil)
              and (photo is null or split_part(photo, '/', 1) = auth.uid ()::text));
drop policy if exists messages_supprimer on public.messages;
-- Dans une discussion privée, chacun ne supprime que ses propres messages.
create policy messages_supprimer on public.messages for delete to authenticated
  using (user_id = auth.uid () or (public.est_dirigeant () and fil not like 'prive:%'));
revoke update on public.messages from anon, authenticated;

-- Entraînements : visibles dans la catégorie ; les coachs et les dirigeants les programment.
drop policy if exists entrainements_lire on public.entrainements;
create policy entrainements_lire on public.entrainements for select to authenticated
  using (public.est_dirigeant () or public.dans_categorie (categorie));
drop policy if exists entrainements_gerer on public.entrainements;
create policy entrainements_gerer on public.entrainements for all to authenticated
  using (public.est_dirigeant () or public.est_coach (categorie))
  with check (public.est_dirigeant () or public.est_coach (categorie));

-- Présences : visibles dans la catégorie ; le joueur, ses parents et le coach répondent.
drop policy if exists presences_lire on public.presences;
create policy presences_lire on public.presences for select to authenticated
  using (public.est_dirigeant () or public.dans_categorie (public.cat_entrainement (entrainement_id))
         or public.est_responsable (joueur_id) or public.est_moi (joueur_id));
drop policy if exists presences_repondre on public.presences;
create policy presences_repondre on public.presences for all to authenticated
  using (public.est_dirigeant () or public.est_coach (public.cat_entrainement (entrainement_id))
         or public.est_responsable (joueur_id) or public.est_moi (joueur_id))
  with check (public.est_dirigeant () or public.est_coach (public.cat_entrainement (entrainement_id))
         or public.est_responsable (joueur_id) or public.est_moi (joueur_id));

-- Photos des discussions : stockage privé « photos ». Chacun dépose dans son dossier (<id du compte>/…) ;
-- une photo se voit seulement par ceux qui lisent la discussion où elle a été envoyée (un dirigeant
-- ne voit donc pas les photos des catégories dont il n'est pas membre). L'auteur ou un dirigeant la supprime.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists photos_lire on storage.objects;
create policy photos_lire on storage.objects for select to authenticated
  using (bucket_id = 'photos' and ((storage.foldername (name))[1] = auth.uid ()::text
         or public.peut_voir_photo (name)));
drop policy if exists photos_deposer on storage.objects;
create policy photos_deposer on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername (name))[1] = auth.uid ()::text and public.est_valide ());
drop policy if exists photos_supprimer on storage.objects;
create policy photos_supprimer on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and ((storage.foldername (name))[1] = auth.uid ()::text or public.est_dirigeant ()));

-- Les fonctions utilisées par les règles doivent pouvoir être appelées par les membres connectés.
-- Idées et problèmes : chaque membre validé en envoie ; seuls les administrateurs les lisent, les traitent ou les suppriment.
drop policy if exists retours_envoyer on public.retours;
create policy retours_envoyer on public.retours for insert to authenticated
  with check (public.est_valide () and user_id = auth.uid () and not traite);
drop policy if exists retours_lire on public.retours;
create policy retours_lire on public.retours for select to authenticated
  using (public.est_admin ());
drop policy if exists retours_traiter on public.retours;
create policy retours_traiter on public.retours for update to authenticated
  using (public.est_admin ()) with check (public.est_admin ());
drop policy if exists retours_supprimer on public.retours;
create policy retours_supprimer on public.retours for delete to authenticated
  using (public.est_admin ());
revoke update on public.retours from anon, authenticated;
grant update (traite) on public.retours to authenticated;

-- Annonces : les membres validés lisent celles en cours ; les administrateurs les voient toutes et les gèrent.
drop policy if exists annonces_lire on public.annonces;
create policy annonces_lire on public.annonces for select to authenticated
  using (public.est_admin ()
         or (public.est_valide () and active
             and (jusqu_au is null or jusqu_au >= (now () at time zone 'Europe/Paris')::date)));
drop policy if exists annonces_gerer on public.annonces;
create policy annonces_gerer on public.annonces for all to authenticated
  using (public.est_admin ()) with check (public.est_admin ());
revoke update on public.annonces from anon, authenticated;
grant update (type, titre, texte, jusqu_au, active) on public.annonces to authenticated;

-- Groupes de discussion : les administrateurs les créent, choisissent les membres et voient la liste de tous les groupes ;
-- un membre voit ses groupes et qui en fait partie. Les messages d'un groupe : ses membres seulement (peut_lire_fil),
-- un administrateur qui n'en est pas membre ne les lit pas.
drop policy if exists groupes_lire on public.groupes;
create policy groupes_lire on public.groupes for select to authenticated
  using (public.est_admin () or public.dans_groupe ('groupe:' || id));
drop policy if exists groupes_gerer on public.groupes;
create policy groupes_gerer on public.groupes for all to authenticated
  using (public.est_admin ()) with check (public.est_admin ());
revoke update on public.groupes from anon, authenticated;
grant update (nom, description) on public.groupes to authenticated;
drop policy if exists groupe_membres_lire on public.groupe_membres;
create policy groupe_membres_lire on public.groupe_membres for select to authenticated
  using (public.est_admin () or public.dans_groupe ('groupe:' || groupe_id));
drop policy if exists groupe_membres_gerer on public.groupe_membres;
create policy groupe_membres_gerer on public.groupe_membres for all to authenticated
  using (public.est_admin ()) with check (public.est_admin ());
revoke update on public.groupe_membres from anon, authenticated;
-- Un membre peut quitter un groupe (retirer le groupe de ses discussions) ; un administrateur pourra l'y remettre.
drop policy if exists groupe_membres_quitter on public.groupe_membres;
create policy groupe_membres_quitter on public.groupe_membres for delete to authenticated
  using (user_id = auth.uid ());

-- Discussions privées supprimées : chacun ne voit et ne gère que les siennes, sur ses propres discussions privées.
drop policy if exists effacements_lire on public.effacements;
create policy effacements_lire on public.effacements for select to authenticated
  using (user_id = auth.uid ());
drop policy if exists effacements_ajouter on public.effacements;
create policy effacements_ajouter on public.effacements for insert to authenticated
  with check (user_id = auth.uid () and public.est_valide () and public.dans_prive (fil));
drop policy if exists effacements_modifier on public.effacements;
create policy effacements_modifier on public.effacements for update to authenticated
  using (user_id = auth.uid ()) with check (user_id = auth.uid () and public.dans_prive (fil));
drop policy if exists effacements_retirer on public.effacements;
create policy effacements_retirer on public.effacements for delete to authenticated
  using (user_id = auth.uid ());

-- Blocages : chacun voit, ajoute et retire les siens ; personne d'autre ne les voit.
drop policy if exists blocages_lire on public.blocages;
create policy blocages_lire on public.blocages for select to authenticated
  using (user_id = auth.uid ());
drop policy if exists blocages_ajouter on public.blocages;
create policy blocages_ajouter on public.blocages for insert to authenticated
  with check (user_id = auth.uid () and public.est_valide ());
drop policy if exists blocages_retirer on public.blocages;
create policy blocages_retirer on public.blocages for delete to authenticated
  using (user_id = auth.uid ());
revoke update on public.blocages from anon, authenticated;

-- Notifications : chacun voit et retire ses téléphones (l'ajout passe par enregistrer_abonnement), et gère ses réglages.
-- Les messages déjà annoncés, les essais et les clés de l'appli ne sont pas ouverts à l'appli (seulement à la fonction « notifier »).
drop policy if exists push_abonnements_lire on public.push_abonnements;
create policy push_abonnements_lire on public.push_abonnements for select to authenticated
  using (user_id = auth.uid ());
drop policy if exists push_abonnements_retirer on public.push_abonnements;
create policy push_abonnements_retirer on public.push_abonnements for delete to authenticated
  using (user_id = auth.uid ());
grant select, delete on public.push_abonnements to authenticated;
revoke insert, update on public.push_abonnements from anon, authenticated;
drop policy if exists notif_reglages_lire on public.notif_reglages;
create policy notif_reglages_lire on public.notif_reglages for select to authenticated
  using (user_id = auth.uid ());
drop policy if exists notif_reglages_ajouter on public.notif_reglages;
create policy notif_reglages_ajouter on public.notif_reglages for insert to authenticated
  with check (user_id = auth.uid () and public.est_valide ());
drop policy if exists notif_reglages_modifier on public.notif_reglages;
create policy notif_reglages_modifier on public.notif_reglages for update to authenticated
  using (user_id = auth.uid ()) with check (user_id = auth.uid ());
grant select, insert, update on public.notif_reglages to authenticated;
revoke all on public.notifs_faites, public.notif_essais, public.notif_cles from anon, authenticated;

-- ---------- Minibus : règles ----------
-- Permis vérifié par un dirigeant : condition pour conduire un minibus.
create or replace function public.permis_verifie (u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.permis where user_id = u and verifie);
$$;

-- Un choix de dirigeant pour un match doit être le jour de ce match ; un match déplacé perd ses choix.
create or replace function public.verifier_resa_minibus () returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.match_id is not null and not exists (select 1 from public.matchs where id = new.match_id and jour = new.jour) then
    raise exception 'Ce match n''a pas lieu ce jour-là';
  end if;
  new.motif := btrim (new.motif);
  new.par := auth.uid ();
  new.maj_le := now();
  return new;
end $$;
drop trigger if exists minibus_resas_verif on public.minibus_resas;
create trigger minibus_resas_verif
  before insert or update on public.minibus_resas
  for each row execute function public.verifier_resa_minibus ();

create or replace function public.match_deplace_minibus () returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.jour is distinct from old.jour then
    delete from public.minibus_resas where match_id = new.id and jour <> new.jour;
  end if;
  return new;
end $$;
drop trigger if exists matchs_minibus on public.matchs;
create trigger matchs_minibus
  after update of jour on public.matchs
  for each row execute function public.match_deplace_minibus ();

-- Conducteur : seulement avec un permis vérifié, pour aujourd'hui ou plus tard.
create or replace function public.verifier_conducteur () returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.jour < (now () at time zone 'Europe/Paris')::date then
    raise exception 'Cette date est passée';
  end if;
  if not public.permis_verifie (new.user_id) then
    raise exception 'Permis pas encore vérifié : envoyez-le depuis la page Minibus, un dirigeant le vérifiera';
  end if;
  return new;
end $$;
drop trigger if exists minibus_conducteurs_verif on public.minibus_conducteurs;
create trigger minibus_conducteurs_verif
  before insert on public.minibus_conducteurs
  for each row execute function public.verifier_conducteur ();

-- Permis : un nouveau fichier est à vérifier de nouveau ; seul un dirigeant le marque vérifié.
create or replace function public.trace_permis () returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.envoye_le := now();
    new.verifie := false;
    new.verifie_par := null;
    new.verifie_le := null;
    return new;
  end if;
  if new.user_id <> old.user_id then
    raise exception 'Modification refusée';
  end if;
  if new.fichier is distinct from old.fichier then
    new.envoye_le := now();
    new.verifie := false;
    new.verifie_par := null;
    new.verifie_le := null;
  elsif new.verifie is distinct from old.verifie then
    if not public.est_dirigeant () then
      raise exception 'Seul un dirigeant vérifie un permis';
    end if;
    new.verifie_par := case when new.verifie then auth.uid () end;
    new.verifie_le := case when new.verifie then now () end;
  end if;
  return new;
end $$;
drop trigger if exists permis_trace on public.permis;
create trigger permis_trace
  before insert or update on public.permis
  for each row execute function public.trace_permis ();

-- Frais : une demande arrive « en attente » ; un dirigeant la marque remboursée ou refusée.
create or replace function public.trace_frais () returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.statut := 'demande';
    new.reponse := '';
    new.traite_par := null;
    new.traite_le := null;
    new.cree_le := now();
    if new.jour > (now () at time zone 'Europe/Paris')::date or new.jour < (now () at time zone 'Europe/Paris')::date - 366 then
      raise exception 'Date du ticket invalide';
    end if;
    return new;
  end if;
  if new.statut is distinct from old.statut then
    new.traite_par := case when new.statut = 'demande' then null else auth.uid () end;
    new.traite_le := case when new.statut = 'demande' then null else now () end;
  end if;
  return new;
end $$;
drop trigger if exists frais_trace on public.frais;
create trigger frais_trace
  before insert or update on public.frais
  for each row execute function public.trace_frais ();

alter table public.minibus enable row level security;
alter table public.minibus_reglages enable row level security;
alter table public.minibus_resas enable row level security;
alter table public.minibus_conducteurs enable row level security;
alter table public.permis enable row level security;
alter table public.frais enable row level security;

drop policy if exists minibus_lire on public.minibus;
create policy minibus_lire on public.minibus for select to authenticated using (public.est_valide ());
drop policy if exists minibus_gerer on public.minibus;
create policy minibus_gerer on public.minibus for all to authenticated
  using (public.est_admin ()) with check (public.est_admin ());

drop policy if exists minibus_reglages_lire on public.minibus_reglages;
create policy minibus_reglages_lire on public.minibus_reglages for select to authenticated using (public.est_valide ());
drop policy if exists minibus_reglages_modifier on public.minibus_reglages;
create policy minibus_reglages_modifier on public.minibus_reglages for update to authenticated
  using (public.est_dirigeant ()) with check (public.est_dirigeant ());
revoke insert, update, delete on public.minibus_reglages from anon, authenticated;
grant update (jours) on public.minibus_reglages to authenticated;

drop policy if exists minibus_resas_lire on public.minibus_resas;
create policy minibus_resas_lire on public.minibus_resas for select to authenticated using (public.est_valide ());
drop policy if exists minibus_resas_gerer on public.minibus_resas;
create policy minibus_resas_gerer on public.minibus_resas for all to authenticated
  using (public.est_dirigeant ()) with check (public.est_dirigeant ());

drop policy if exists minibus_conducteurs_lire on public.minibus_conducteurs;
create policy minibus_conducteurs_lire on public.minibus_conducteurs for select to authenticated using (public.est_valide ());
drop policy if exists minibus_conducteurs_ajouter on public.minibus_conducteurs;
create policy minibus_conducteurs_ajouter on public.minibus_conducteurs for insert to authenticated
  with check (public.est_valide () and (user_id = auth.uid () or public.est_dirigeant ()));
drop policy if exists minibus_conducteurs_retirer on public.minibus_conducteurs;
create policy minibus_conducteurs_retirer on public.minibus_conducteurs for delete to authenticated
  using (user_id = auth.uid () or public.est_dirigeant ());
revoke update on public.minibus_conducteurs from anon, authenticated;

drop policy if exists permis_lire on public.permis;
create policy permis_lire on public.permis for select to authenticated
  using (user_id = auth.uid () or public.est_dirigeant ());
drop policy if exists permis_envoyer on public.permis;
create policy permis_envoyer on public.permis for insert to authenticated
  with check (user_id = auth.uid () and public.est_valide ());
drop policy if exists permis_modifier on public.permis;
create policy permis_modifier on public.permis for update to authenticated
  using (user_id = auth.uid () or public.est_dirigeant ())
  with check (user_id = auth.uid () or public.est_dirigeant ());
drop policy if exists permis_supprimer on public.permis;
create policy permis_supprimer on public.permis for delete to authenticated
  using (user_id = auth.uid () or public.est_dirigeant ());
revoke update on public.permis from anon, authenticated;
grant update (fichier, verifie) on public.permis to authenticated;

drop policy if exists frais_lire on public.frais;
create policy frais_lire on public.frais for select to authenticated
  using (user_id = auth.uid () or public.est_dirigeant ());
drop policy if exists frais_envoyer on public.frais;
create policy frais_envoyer on public.frais for insert to authenticated
  with check (user_id = auth.uid () and public.est_valide ());
drop policy if exists frais_traiter on public.frais;
create policy frais_traiter on public.frais for update to authenticated
  using (public.est_dirigeant ()) with check (public.est_dirigeant ());
drop policy if exists frais_retirer on public.frais;
create policy frais_retirer on public.frais for delete to authenticated
  using (user_id = auth.uid () and statut = 'demande');
revoke update on public.frais from anon, authenticated;
grant update (statut, reponse) on public.frais to authenticated;

-- Stockage privé « documents » : permis et tickets, chacun dans son dossier ;
-- vus par la personne et les dirigeants ; supprimés par la personne ou un dirigeant.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists documents_lire on storage.objects;
create policy documents_lire on storage.objects for select to authenticated
  using (bucket_id = 'documents' and ((storage.foldername (name))[1] = auth.uid ()::text or public.est_dirigeant ()));
drop policy if exists documents_deposer on storage.objects;
create policy documents_deposer on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername (name))[1] = auth.uid ()::text
              and (storage.foldername (name))[2] in ('permis', 'frais') and public.est_valide ());
drop policy if exists documents_supprimer on storage.objects;
create policy documents_supprimer on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and ((storage.foldername (name))[1] = auth.uid ()::text or public.est_dirigeant ()));

grant execute on all functions in schema public to authenticated;
-- Réservées à la fonction « notifier » : qui prévenir, et quoi lui dire.
revoke execute on function public.notifications_a_envoyer (bigint), public.essai_a_envoyer (bigint),
  public.nom_fil_notif (text, text) from public, anon, authenticated;

-- Rien pour les visiteurs non connectés.
revoke all on all tables in schema public from anon;

-- ---------- Temps réel (discussions, groupes, convocations, bénévoles, calendrier, entraînements) ----------

do $$
declare
  t text;
begin
  foreach t in array array['messages', 'convocations', 'benevolat', 'matchs', 'entrainements', 'presences', 'groupes', 'groupe_membres',
                           'minibus_resas', 'minibus_conducteurs'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
