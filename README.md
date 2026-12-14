# Closer

Une application web personnelle pour organiser ses journées : agenda sur 7 jours, tâches, devoirs, habitudes et objectifs long terme, dans une seule page.

Elle fonctionne **sans compte** (données dans le navigateur de l'appareil) ou **avec un compte facultatif** pour retrouver ses éléments sur tous ses appareils.

**Application :** https://maxencegayet.github.io/closer/

## Pourquoi ce projet

Les applications existantes (to-do, agenda, suivi d'habitudes) séparaient ce que je voulais voir au même endroit : mes cours, mon job étudiant, mes habitudes et mes objectifs. J'ai donc défini mon propre outil, centré sur une question : que me reste-t-il à faire aujourd'hui ?

## Fonctionnalités

- **Jour** : ce qui reste aujourd'hui (tâches et habitudes), une barre d'avancement et une bande des 7 prochains jours.
- **Tâches** : un seul onglet pour les tâches et les devoirs (filtre « Devoirs »), sections par période (aujourd'hui, demain, cette semaine, plus tard) repliables, date et catégorie alignées à droite comme sur un relevé, tri par catégorie ou matière, rangement manuel, recherche (titre, note, matière ou catégorie) dès 6 tâches.
- **Habitudes** : chaque jour, certains jours de la semaine (ex. lundi, mercredi, vendredi) ou un nombre de fois par semaine (ex. 3 séances), avec série en cours, record et bilan des 4 dernières semaines.
- **Objectifs** : repliables, avec échéance, compte à rebours et une seule liste pour les étapes et les tâches reliées ; les objectifs atteints sont rangés à part.
- **Bilan de la semaine** : tâches faites (comparées à la semaine précédente), habitudes tenues, retards ; dans les Réglages, et sur le Jour le dimanche.
- **Brouillon** : notes façon Notes d'iPhone (dossiers, épingles), texte enrichi (gras, italique, surligneurs), liens, photos et fichiers joints (photo insérée au curseur, deux par ligne, légende, recadrer et pivoter, déplacer par appui long, zoom à deux doigts), recherche avec le mot surligné dans la liste et dans la note.
- **Compte facultatif** : connexion sans mot de passe (code à 6 chiffres reçu par e-mail, « Continuer avec Google » ou « avec Apple » dès que le fournisseur est activé dans Supabase), ou par e-mail et mot de passe ; synchronisation automatique entre téléphone et ordinateur, suppression du compte en un geste.
- **Sauvegarde** : export et import des données dans un fichier ; avec un compte, copie de secours hebdomadaire côté serveur.
- **Une remarque ?** : un avis envoyé depuis les Réglages en une ligne (ou par e-mail prérempli).
- **Mises à jour** : un bandeau « Nouvelle version » apparaît dès qu'une version est mise en ligne.
- **Installable** : s'ajoute à l'écran d'accueil du téléphone et s'ouvre hors connexion.
- **Notifications** : rappel à l'heure choisie pour une tâche ou une habitude, récap du matin et récap du soir (ce qui est prévu demain), envoyés par une fonction Supabase (Web Push, sans service tiers).
- **Emploi du temps** : import du lien iCal (.ics) de l'école, de Google Agenda ou de Calendrier Apple (fonction Supabase `closer-cours`) ; vue « Emploi du temps » sur le Jour, devoir créé depuis un cours, cours modifiés signalés, rappel avant chaque cours. Closer n'exporte plus ses tâches vers un calendrier (retiré le 6 déc. 2026).
- **Connecteur Claude** : un serveur MCP (fonction Supabase `closer-mcp`) que l'on ajoute dans Claude comme connecteur personnalisé ; on se connecte avec son compte Closer (serveur OAuth 2.1 de Supabase Auth, page `autoriser.html`), puis Claude peut lister, ajouter, cocher ou supprimer tâches, devoirs, habitudes, objectifs et notes, et lire l'emploi du temps. Chaque requête passe par le jeton de l'utilisateur (règles RLS), avec des limites propres au connecteur dans la base (`supabase/connecteur-claude.sql`). Page publique de présentation : [`claude.html`](https://maxencegayet.github.io/closer/claude.html) (3 étapes, exemples de demandes), reprise dans le guide.
- **Guide d'utilisation** : dans les Réglages, chaque fonction expliquée avec une capture annotée (repères numérotés et légendes) ; courte présentation au premier lancement (4 écrans, qu'on peut passer, terminée par « Par quoi commencer ? » : une tâche, une habitude ou l'emploi du temps en un toucher) et bulles d'aide (une fois sur les boutons clés de chaque écran), seulement si on les active dans le guide. Les captures sont fabriquées depuis l'appli par `guide/fabriquer.py`, à relancer après un changement d'interface.
- **Apparence** : clair par défaut, sombre ou automatique (comme le téléphone), au choix dans les Réglages.
- **Univers** : six ambiances de couleurs, chacune avec sa matière (grès, chêne, marbre, albâtre, terre cuite, ardoise), déclinées dans toute l'appli, en clair comme en sombre ; contrastes vérifiés automatiquement.

## Choix techniques

| Sujet | Choix |
|---|---|
| Interface | HTML, CSS et JavaScript, sans framework ni étape de compilation : la page, deux feuilles de style et un fichier JavaScript par domaine (dossier `js/`) |
| Stockage | `localStorage` sur l'appareil, toujours ; le compte s'y ajoute sans le remplacer |
| Comptes et synchro | Supabase (projet dédié à Closer) : authentification, base PostgreSQL, règles d'accès par utilisateur (RLS) |
| Synchronisation | Élément par élément : seuls les éléments modifiés sont envoyés ; les suppressions se propagent ; l'heure de modification est posée par le serveur pour ne pas dépendre de l'horloge des appareils. En cas de conflit sur une note, les deux versions sont gardées ; une modification l'emporte sur une suppression |
| Erreurs | Gardées sur l'appareil (20 dernières) et jointes au message « Donner mon avis » ; remontées anonymement (message nettoyé, désactivable) pour repérer un bug avant qu'il soit signalé ; alerte si la mémoire de l'appareil est pleine |
| Hors ligne | Manifeste + service worker (réseau d'abord, cache en secours) |
| Qualité | Tests automatiques à chaque envoi sur GitHub : l'appli dans Chromium et dans WebKit, le moteur de Safari (Playwright), la fusion de la synchro cas par cas, et la fonction de notifications avec un faux Supabase (Deno) ; puis contrôles de qualité : relecture du JavaScript (ESLint), accessibilité (axe-core, WCAG 2.1 AA), budgets de poids, vitesse et stabilité à l'ouverture, fiche des Réglages qui glisse sans être redessinée (`tests/fluidite.py`), liens des feuilles de style |
| Accessibilité | Pensée d'abord pour le téléphone, utilisable au clavier, respecte « réduire les animations » |

## Structure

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

## Données et confidentialité

- **Sans compte**, rien ne quitte l'appareil.
- **Avec un compte**, l'adresse e-mail et les éléments sont stockés dans Supabase ; chaque compte ne peut lire que ses propres données.
- **Statistiques anonymes** : un identifiant tiré au hasard sur l'appareil, sans lien avec le compte ni le contenu, et seulement 4 événements (`open` une fois par jour, `first_item`, `active`, `signup`). Désactivables dans **Réglages › Préférences**.

## Démarche

J'ai conçu ce projet en dirigeant un assistant IA (Claude, d'Anthropic) : j'ai défini le besoin, les fonctionnalités et la direction visuelle, testé chaque version sur mon usage réel, puis fait corriger et évoluer l'application par itérations (critique d'ergonomie, refonte de la navigation, sauvegarde, comptes et synchronisation). Le code a été généré par l'IA sous ma direction.

## Limites connues

- Si une même tâche ou un même objectif est modifié sur deux appareils hors connexion, la version de l'appareil qui se synchronise en dernier est conservée (pour les notes, les deux versions sont gardées).
- Les fichiers JavaScript partagent des variables globales (pas de modules) : simple à lire et sans outil, au prix d'un ordre de chargement à respecter.
- Les notifications demandent un compte et, sur iPhone, Closer ajouté à l'écran d'accueil (iOS 16.4 ou plus).

## Sécurité

| Où | Protection |
|---|---|
| Page | Politique de sécurité du contenu (`index.html`) : scripts de l'appli seulement (aucun script en ligne, aucun `eval`), échanges réseau limités à Closer et à son Supabase, aucun objet ni cadre |
| Code tiers | Bibliothèque Supabase hébergée dans `vendor/` (copie figée, fabriquée par `outils/supabase-js.sh`, empreinte SHA-256 vérifiée par les tests) : rien n'est chargé depuis un site externe |
| Données | Règles d'accès Supabase (chacun ne lit et ne modifie que ses propres éléments, photos et appareils) ; tailles maximales et plafond de 20 000 éléments par compte (`supabase/securite.sql`) |
| Texte enrichi | Les notes sont reconstruites balise par balise avant affichage (liste blanche) ; liens limités à http/https |
| Import | Chaque élément d'une sauvegarde est contrôlé (identifiant, type connu, taille, profondeur, clés piégées) ; les éléments douteux sont écartés |
| Notifications | La fonction `closer-push` n'envoie les rappels que sur appel de pg_cron avec une clé secrète ; l'essai n'est possible que pour un appareil du compte connecté |
| Anonyme | Statistiques et erreurs anonymes à débit limité côté serveur |
| Contrôles | `tests/qualite.py` vérifie à chaque envoi : politique en place et respectée sur tous les écrans, envoi vers un site tiers bloqué, aucun code externe, empreinte de `vendor/` |
