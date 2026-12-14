# Sécurité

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

## Signaler un problème de sécurité

Merci de ne pas ouvrir d'issue publique. Écrire plutôt depuis l'onglet **Security › Report a vulnerability** de ce dépôt (signalement privé), avec les étapes pour reproduire le problème.
