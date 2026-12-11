# ADR 0002 — Déploiement sur le VPS lbjr.io

- Date : 2026-12-11
- Statut : accepté

## Décision

Convention de la skill `github-actions-cicd` : image `ghcr.io/jeremie80/plateau_president:<sha>`
publiée par la CI sur `main`, déployée par `cd.yml` en `workflow_dispatch` uniquement, stack
`/opt/stacks/president`, Traefik (wildcard porté par l'entrypoint), `president.lbjr.io`.

## Pas d'environnement de préproduction

Le VPS est le seul environnement. Compensations :

- CI bloquante : format, lint, types, tests unitaires avec seuils de couverture
  (moteur 95 %, serveur 85 %, web 70 %), build, e2e Playwright à 4 joueurs ;
- HEALTHCHECK `/healthz` et retour arrière automatique par `deploy.sh` ;
- 5 images gardées, retour manuel par SHA via le CD ;
- SHA journalisé dans `deploiements.log`.
- Pas de dump : aucune base (`DEPLOY_DB_ENGINE=none`).

## Écarts

- **Dépôt public** : l'approbation d'environnement serait possible, mais le CD reste en
  `workflow_dispatch` pour garder la même convention que les autres projets du VPS.
- **E2E en CI** dans le conteneur officiel `mcr.microsoft.com/playwright` (aucun `apt`),
  conformément à la note du vault sur les pannes de miroirs Ubuntu.
- **WebSocket** : Traefik v3 relaie l'Upgrade nativement ; aucun label dédié.
