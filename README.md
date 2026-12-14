<div align="center">

<img src="icon-192.png" width="88" alt="Icône de Closer">

# Closer

**Agenda, tâches, devoirs, habitudes et objectifs, réunis dans une seule application web.**
Pensée pour le téléphone, installable, utilisable hors connexion, avec ou sans compte.

[![Tests](https://github.com/maxencegayet/closer/actions/workflows/tests.yml/badge.svg)](https://github.com/maxencegayet/closer/actions/workflows/tests.yml)
![PWA installable](https://img.shields.io/badge/PWA-installable-111111)
![Sans framework](https://img.shields.io/badge/JavaScript-sans%20framework-111111)
![Supabase](https://img.shields.io/badge/Supabase-Auth%20%C2%B7%20PostgreSQL%20%C2%B7%20Edge%20Functions-111111)
![Accessibilité](https://img.shields.io/badge/accessibilit%C3%A9-WCAG%202.1%20AA-111111)

[**Ouvrir l'application**](https://maxencegayet.github.io/closer/) · [Connecteur Claude](https://maxencegayet.github.io/closer/claude.html) · [Historique des versions](CHANGELOG.md) · [Architecture](docs/ARCHITECTURE.md) · [Sécurité](SECURITY.md)

</div>

<table>
  <tr>
    <td align="center"><img src="docs/captures/jour-clair.webp" width="250" alt="Écran Jour"><br><sub><b>Jour</b> : ce qui reste aujourd'hui</sub></td>
    <td align="center"><img src="docs/captures/taches-clair.webp" width="250" alt="Écran Tâches"><br><sub><b>Tâches</b> et devoirs, par période</sub></td>
    <td align="center"><img src="docs/captures/edt-clair.webp" width="250" alt="Emploi du temps"><br><sub><b>Emploi du temps</b> importé (iCal)</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/captures/objectifs-clair.webp" width="250" alt="Objectifs"><br><sub><b>Objectifs</b> reliés aux tâches</sub></td>
    <td align="center"><img src="docs/captures/brouillon-clair.webp" width="250" alt="Brouillon"><br><sub><b>Brouillon</b> : notes, photos, liens</sub></td>
    <td align="center"><img src="docs/captures/jour-sombre.webp" width="250" alt="Thème sombre"><br><sub>Thème <b>sombre</b></sub></td>
  </tr>
</table>

## En bref

| | |
|---|---|
| **Problème** | Cours, job étudiant, habitudes et objectifs étaient éparpillés entre plusieurs applications |
| **Réponse** | Un seul écran qui répond à une question : *que me reste-t-il à faire aujourd'hui ?* |
| **Utilisation** | Utilisée par son auteur sur iPhone et sur Mac depuis novembre 2026 |
| **Technique** | HTML, CSS et JavaScript sans framework ; Supabase (authentification, PostgreSQL avec RLS, 3 fonctions Edge en TypeScript) ; service worker |
| **Qualité** | Tests automatiques à chaque envoi, dans Chromium et WebKit (Safari) : plus de 400 vérifications de bout en bout, 46 tests des fonctions serveur, accessibilité, poids, vitesse d'ouverture |
| **Rythme** | Plus de 110 commits depuis le 15 novembre 2026, avec des mises en ligne plusieurs fois par semaine |

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Architecture](#architecture)
- [Choix techniques](#choix-techniques)
- [Lancer le projet en local](#lancer-le-projet-en-local)
- [Données et confidentialité](#données-et-confidentialité)
- [Démarche](#démarche)
- [Limites connues](#limites-connues)
- [Auteur](#auteur)

## Fonctionnalités

### Organisation

- **Jour** : ce qui reste aujourd'hui (tâches et habitudes), une barre d'avancement et une bande des 7 prochains jours ; ajout direct sur le jour touché.
- **Tâches** : tâches et devoirs dans un même onglet (filtre « Devoirs »), sections par période (aujourd'hui, demain, cette semaine, plus tard), tri par catégorie ou matière, rangement manuel, recherche dès 6 tâches.
- **Habitudes** : chaque jour, certains jours de la semaine ou un nombre de fois par semaine, avec série en cours, record et bilan des 4 dernières semaines.
- **Objectifs** : échéance, compte à rebours, étapes et tâches reliées dans une seule liste ; les objectifs atteints sont rangés à part.
- **Bilan de la semaine** : tâches faites (comparées à la semaine précédente), habitudes tenues, retards.
- **Emploi du temps** : import du lien iCal de l'école, de Google Agenda ou de Calendrier Apple ; vue dédiée, devoir créé depuis un cours, cours modifiés signalés, rappel avant chaque cours.
- **Brouillon** : notes façon Notes d'iPhone (dossiers, épingles), texte enrichi, liens, photos (légende, recadrer et pivoter, deux par ligne, déplacer par appui long, zoom à deux doigts), fichiers joints, recherche surlignée.

### Compte et synchronisation

- **Sans compte** : tout reste dans le navigateur de l'appareil.
- **Compte facultatif** : connexion sans mot de passe (code à 6 chiffres par e-mail, « Continuer avec Google », Apple dès qu'il est activé) ou avec mot de passe ; synchronisation automatique entre téléphone et ordinateur ; suppression du compte en un geste.
- **Sauvegarde** : export et import dans un fichier ; copie de secours hebdomadaire côté serveur.

### Notifications

- Rappel à l'heure choisie pour une tâche ou une habitude, récap du matin et du soir, rappel avant chaque cours, envoyés en Web Push par une fonction Supabase (sans service tiers).

### Closer dans Claude

- Un **serveur MCP** (`closer-mcp`) s'ajoute dans Claude comme connecteur personnalisé. Après connexion avec son compte Closer (OAuth 2.1), on peut demander à Claude d'ajouter un devoir, de cocher une tâche ou de résumer sa journée. Chaque requête passe par le jeton de l'utilisateur et les règles d'accès de la base. Présentation : [claude.html](https://maxencegayet.github.io/closer/claude.html).

### Confort

- **Installable** sur l'écran d'accueil, ouverture instantanée depuis la copie locale, fonctionnement hors connexion.
- **Guide d'utilisation** avec captures annotées, présentation au premier lancement, bulles d'aide à la demande.
- **Apparence** claire, sombre ou automatique, et **six univers** de couleurs et de matières (grès, chêne, marbre, albâtre, terre cuite, ardoise), contrastes vérifiés automatiquement.
- **Mises à jour** signalées par un bandeau « Nouvelle version » ; **Une remarque ?** pour envoyer un avis depuis l'appli.

## Architecture

```mermaid
flowchart LR
  U["Téléphone ou ordinateur<br/>(appli installée)"] --> L[("localStorage<br/>données sur l'appareil")]
  U --> SW["Service worker<br/>hors ligne, mises à jour"]
  U -- "compte facultatif" --> SB["Supabase<br/>Auth · PostgreSQL · RLS · Storage"]
  SB --> PUSH["closer-push<br/>notifications Web Push"]
  SB --> COURS["closer-cours<br/>lecture iCal"]
  CRON["pg_cron<br/>chaque minute"] --> PUSH
  C["Claude"] -- "MCP · OAuth 2.1" --> MCP["closer-mcp"]
  MCP --> SB
```

Le détail fichier par fichier, la règle de mise en ligne et les tests sont dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Choix techniques

| Sujet | Choix |
|---|---|
| Interface | HTML, CSS et JavaScript, sans framework ni étape de compilation : un fichier JavaScript par domaine (dossier `js/`) |
| Stockage | `localStorage` sur l'appareil, toujours ; le compte s'y ajoute sans le remplacer |
| Comptes | Supabase : authentification, base PostgreSQL, règles d'accès par utilisateur (RLS) |
| Synchronisation | Élément par élément : seuls les éléments modifiés partent ; les suppressions se propagent ; l'heure de modification est posée par le serveur. Conflit sur une note : les deux versions sont gardées |
| Erreurs | Gardées sur l'appareil et remontées anonymement (message nettoyé, désactivable) pour repérer un bug avant qu'il soit signalé |
| Hors ligne | Manifeste et service worker : ouverture depuis la copie locale, réseau ensuite |
| Qualité | Playwright (Chromium et WebKit), Deno pour les fonctions serveur, ESLint, axe-core (WCAG 2.1 AA), budgets de poids et de vitesse, GitHub Actions |
| Sécurité | Politique de sécurité du contenu stricte, aucun code chargé depuis un site externe, limites côté serveur : voir [SECURITY.md](SECURITY.md) |

## Lancer le projet en local

```bash
git clone https://github.com/maxencegayet/closer.git
cd closer
python3 -m http.server 8766    # puis ouvrir http://localhost:8766
```

Sans compte, l'appli fonctionne entièrement en local. Pour les comptes, exécuter les scripts de `supabase/` dans un projet Supabase et déployer les fonctions de `supabase/functions/` (ordre et détails dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).

Tests :

```bash
pip install playwright && python3 -m playwright install chromium webkit
python3 tests/smoke.py                      # Chromium
ENGINE=webkit python3 tests/smoke.py        # moteur de Safari
deno test --no-check --import-map=tests/push/import_map.json --allow-env tests/push/
```

## Données et confidentialité

- **Sans compte**, rien ne quitte l'appareil.
- **Avec un compte**, l'adresse e-mail et les éléments sont stockés dans Supabase ; chaque compte ne peut lire que ses propres données.
- **Statistiques anonymes** : un identifiant tiré au hasard sur l'appareil, sans lien avec le compte ni le contenu, et seulement 4 événements (`open` une fois par jour, `first_item`, `active`, `signup`). Désactivables dans **Réglages › Préférences**.

## Démarche

J'ai conçu ce projet en dirigeant un assistant IA (Claude, d'Anthropic) : j'ai défini le besoin, les fonctionnalités et la direction visuelle, testé chaque version sur mon usage réel, puis fait corriger et évoluer l'application par itérations (critique d'ergonomie, refonte de la navigation, sauvegarde, comptes et synchronisation, notifications, emploi du temps, connecteur Claude). Le code a été généré par l'IA sous ma direction.

## Limites connues

- Si une même tâche ou un même objectif est modifié sur deux appareils hors connexion, la version de l'appareil qui se synchronise en dernier est conservée (pour les notes, les deux versions sont gardées).
- Les fichiers JavaScript partagent des variables globales (pas de modules) : simple à lire et sans outil, au prix d'un ordre de chargement à respecter.
- Les notifications demandent un compte et, sur iPhone, Closer ajouté à l'écran d'accueil (iOS 16.4 ou plus).

## Auteur

**Maxence Gayet** · étudiant en BBA à emlyon business school · [github.com/maxencegayet](https://github.com/maxencegayet)

Le code est publié pour consultation ; aucune licence n'est accordée pour l'instant (tous droits réservés).
