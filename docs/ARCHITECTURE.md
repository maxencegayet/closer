# Architecture de Closer

[← Retour au README](../README.md)

## Mettre en place Supabase

1. Créer un projet Supabase dédié.
2. Dans **SQL Editor**, exécuter `closer.sql` en premier, puis `notifications.sql`, `photos.sql`, `erreurs.sql`, `emploi-du-temps.sql`, `archive.sql`, `remarques.sql`, `activation.sql`, puis `securite.sql`, `fonctions-internes.sql` et `connecteur-claude.sql` (ces trois derniers après tous les autres ; ils sont relançables sans risque).
3. Déployer les fonctions `closer-push`, `closer-cours` et `closer-mcp` (`supabase/functions/`), puis exécuter `notifications-cron.sql`.
4. Coller les e-mails de `supabase/emails/` dans **Authentication › Emails**.
5. Renseigner l'adresse et la clé publique du projet (`SB_URL`, `SB_KEY`) dans `js/sync.js`.

`point-du-dimanche.sql` et `restauration.sql` sont des requêtes à lancer au besoin, pas des scripts de mise en place.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | La page, sa politique de sécurité et le numéro de version (`<meta name="closer-version">`, lu par `js/tete.js` dans `APPV`) |
| `css/closer.css` | Styles, thème clair et sombre (couleurs regroupées en variables), règles d'usage des univers |
| `css/univers.css`, `js/univers.js`, `matieres/` | Couleurs et matières des univers : **fabriqués** par `outils/univers.py`, ne pas modifier à la main |
| `outils/univers.py` | Fabrique les univers et contrôle les contrastes (`--verifier` : vérifie qu'ils sont à jour) |
| `js/base.js` | Constantes, état, outils, journal des erreurs, stockage local, lignes de liste |
| `js/vues.js` | Écrans Jour, Tâches, Objectifs, habitudes |
| `js/brouillon.js` | Brouillon : liste, recherche surlignée, éditeur |
| `js/liens.js`, `js/photo-edit.js`, `js/photo-zoom.js` | Brouillon : liens dans les notes ; photos (légende, recadrer et pivoter, déplacer, deux par ligne) ; plein écran avec zoom à deux doigts |
| `js/fiche.js` | Fiche d'ajout et de modification |
| `js/actions.js` | Rendu, navigation, actions au toucher |
| `js/sync.js` | Mises à jour, compte et synchronisation Supabase |
| `js/cours.js`, `js/cours-suivi.js` | Emploi du temps importé (iCal) ; cours modifiés, fiche d'un cours, rappel avant chaque cours |
| `js/reglages.js` | Réglages (connexion, « Une remarque ? », quoi de neuf) et statistiques |
| `js/claude.js` | Réglages › Claude : ajouter le connecteur, accès donnés, « Retirer l'accès » |
| `js/guide.js`, `guide/` | Guide d'utilisation, présentation du premier lancement, bulles d'aide ; captures fabriquées par `guide/fabriquer.py` |
| `js/demarrage.js` | Geste de fermeture des fiches et lancement (chargé en dernier) |
| `js/tete.js` | Lu avant tout le reste : thème et univers posés sans clignotement, numéro de version |
| `claude.html`, `js/claude-page.js` | Page publique du connecteur Claude |
| `autoriser.html`, `js/autoriser.js` | Page d'autorisation OAuth du connecteur Claude (chargée seule) |
| `apercu.png`, `apercu/fabriquer.py` | Image d'aperçu affichée quand on partage le lien |
| `sw.js` | Mode hors ligne (dont les matières, liste tenue à jour par `outils/univers.py`), mises à jour, notifications |
| `splash/` | Écrans de lancement iPhone, un par taille d'écran, fabriqués par `splash/fabriquer.py` |
| `supabase/closer.sql` | Tables, règles d'accès, suppression de compte et statistiques (à exécuter une fois dans Supabase) |
| `supabase/erreurs.sql` | Table des erreurs remontées (anonymes, gardées 90 jours) et requête pour les lire |
| `supabase/notifications.sql`, `notifications-cron.sql` | Abonnements aux notifications ; appel de `closer-push` chaque minute (pg_cron) |
| `supabase/photos.sql` | Stockage privé des photos et fichiers du Brouillon (un dossier par compte) |
| `supabase/emploi-du-temps.sql` | Cours des 15 prochains jours gardés côté serveur, pour les rappels et les changements |
| `supabase/securite.sql`, `fonctions-internes.sql` | Limites de taille et de débit, plafond d'éléments, fonctions internes non appelables |
| `supabase/connecteur-claude.sql` | Règles et limites du connecteur Claude |
| `supabase/archive.sql`, `restauration.sql` | Copie de secours hebdomadaire (4 dernières gardées) et remise d'éléments depuis cette copie |
| `supabase/remarques.sql`, `activation.sql`, `point-du-dimanche.sql` | Remarques envoyées depuis l'appli, mesure anonyme de l'activation, requête du point hebdomadaire |
| `supabase/functions/closer-push/` | Rappels, récaps du matin et du soir, rappels de cours (Web Push) |
| `supabase/functions/closer-mcp/` | Serveur MCP du connecteur Claude |
| `supabase/functions/closer-cours/` | Lit un emploi du temps iCal (.ics) pour l'appli et pour les rappels de cours |
| `supabase/emails/` | Les 4 e-mails de connexion (à coller dans Supabase › Authentication › Emails) |
| `tests/smoke.py` | Tests de fumée, avec un faux Supabase (aucun réseau nécessaire) ; `ENGINE=webkit` pour le moteur de Safari |
| `tests/qualite.py` | Contrôles de qualité, lancés à la fin de `smoke.py` (ESLint, axe-core, poids, vitesse, univers à jour) ; règles ESLint dans `tests/eslint.config.mjs` |
| `tests/ouverture.py` | Ouverture depuis la copie locale : contenu complet dès le premier affichage, en moins de 600 ms |
| `tests/fluidite.py` | La fiche des Réglages glisse sans être redessinée, même si une synchro se termine pendant l'animation |
| `tests/push/` | Tests des fonctions `closer-push` (notifications) et `closer-cours` (emploi du temps) (faux Supabase, faux service de notifications, horloge réglable) |
| `.github/workflows/tests.yml` | Lance les tests à chaque envoi sur GitHub (onglet Actions) |

À chaque mise en ligne : changer `<meta name="closer-version">` dans `index.html` et `VERSION` dans `sw.js` (les deux identiques, vérifié par `tests/qualite.py`). Closer s'ouvre depuis la copie gardée sur l'appareil : sans ce changement, la nouvelle version n'arriverait jamais.

## Tests

```
python3 -m http.server 8766 &
python3 tests/smoke.py
ENGINE=webkit python3 tests/smoke.py          # moteur de Safari (python -m playwright install webkit)
python3 tests/ouverture.py
python3 tests/fluidite.py
deno test --no-check --import-map=tests/push/import_map.json --allow-env tests/push/
```

Vérifie notamment : fonctionnement sans compte, conflit de synchronisation sur une note, onglet Tâches avec le filtre Devoirs, recherche surlignée, mode sombre, création de compte (mot de passe trop faible refusé), envoi des éléments locaux à la première connexion, récupération sur un second appareil, propagation d'un ajout et d'une suppression, déconnexion sans perte de données, statistiques désactivables, suppression du compte, bandeau de nouvelle version ; fusion de la synchro cas par cas (modifié ici, ailleurs, des deux côtés, supprimé d'un côté, plus de 500 lignes, envoi en échec) ; rappels de tâches et d'habitudes, récap du matin, fuseau horaire, appareil désabonné.
