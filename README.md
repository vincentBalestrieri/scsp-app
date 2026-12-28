# Appli SCSP

Application web (installable sur téléphone) du **Sporting Club Saint-Pourcinois** :
une seule appli pour les joueurs, les parents, les coachs et les dirigeants.

- **Discussions** : un fil Général, un fil Bureau (dirigeants) et un fil par catégorie.
  Un parent de U13 ne voit que Général et U13. Plus des groupes (créés par les administrateurs) et des messages privés.
- **Mentions et notifications** : « @Prénom Nom » prévient la personne ; chaque téléphone peut recevoir une notification
  pour les messages de ses discussions (réglable dans « Mon profil »).
- **Calendrier** de toutes les équipes, importé de la FFF, avec résultats.
- **Convocations** par catégorie : le coach convoque, les parents (ou le joueur) répondent Présent ou Absent.
- **Bénévoles** : par défaut, à domicile, buvette, arbitre de touche (foot à 11) et arbitre central si aucun arbitre n'est désigné ;
  à l'extérieur, arbitre de touche. Le coach de la catégorie ou un dirigeant change les postes d'un match
  (buvette, arbitres, délégué, goûter, transport ou un poste libre) et leur nombre de places, ou revient aux postes par défaut.
- **Minibus** (SCSP1, SCSP2) : les jours choisis (samedi et dimanche par défaut), ils partent automatiquement
  avec les déplacements les plus lointains (distance calculée d'après l'adresse du lieu, Géoplateforme de l'IGN) ;
  un dirigeant change l'attribution, réserve pour autre chose ou déclare un minibus indisponible. Pour conduire,
  il faut un permis envoyé en photo et vérifié par un dirigeant. Les tickets d'essence sont envoyés en photo
  pour être remboursés. Permis et tickets : vus seulement par la personne et les dirigeants (stockage privé « documents »).
- **Comptes validés par un dirigeant**, droits par catégorie (joueur, parent, coach).

## Organisation

| Dossier | Contenu |
| --- | --- |
| `docs/` | L'appli (HTML, CSS, JavaScript sans framework), publiée par GitHub Pages |
| `docs/config.js` | Adresse et clé publique (« publishable ») du projet Supabase |
| `supabase/schema.sql` | Tables, droits (Row Level Security), règles des bénévoles et des minibus |
| `supabase/calendrier.sql` | Calendrier FFF 2026-2027 (déc. 2026 à mai 2027) |
| `supabase/classements.sql` | Classements FFF de chaque équipe, mis à jour avec le calendrier |
| `supabase/functions/notifier/` | Fonction Supabase qui envoie les notifications (Web Push), et son test |

## Mise en place

1. **Supabase** (région West EU, Paris) : dans l'éditeur SQL, exécuter `supabase/schema.sql`,
   puis `supabase/calendrier.sql` et `supabase/classements.sql`. Les scripts peuvent être relancés sans perte de données.
2. **Authentication > Sign In / Providers > Email** : désactiver « Confirm email »
   (les comptes sont validés par un dirigeant dans l'appli).
3. **Authentication > URL Configuration** : mettre l'adresse GitHub Pages de l'appli dans « Site URL »
   et dans « Redirect URLs ».
4. Renseigner `docs/config.js` avec l'URL du projet et la clé publishable.
5. **GitHub Pages** : publier la branche `main`, dossier `/docs`.
6. Le **premier compte créé devient administrateur** : le créer avant de partager le lien.
7. **Notifications** : Edge Functions > « Deploy a new function » > Via Editor, nom `notifier`, coller
   `supabase/functions/notifier/index.ts`, déployer, puis couper « Verify JWT » dans les réglages de la fonction.
   Aucune clé à saisir : la fonction crée ses clés (VAPID) au premier appel et les garde dans la table `notif_cles`.

## Mettre à jour le calendrier

Onglet **Bureau > Mettre à jour le calendrier FFF** : importer un CSV
`date;heure;equipe;type;terrain;adversaire;competition;lieu;arbitre_designe;buts_scsp;buts_adv;fff`.
Les nouveaux matchs sont ajoutés, les autres mis à jour sans effacer ce que le club a saisi.

## Crédits

- [supabase-js](https://github.com/supabase/supabase-js) 2.120.0 (licence MIT), copié dans `docs/vendor/`.
- Police Bebas Neue (SIL Open Font License 1.1).
