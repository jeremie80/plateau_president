# ADR 0001 — Stack technique

- Date : 2026-12-11
- Statut : accepté

## Contexte

Jeu de cartes multijoueur en temps réel, serveur faisant autorité, mains secrètes, minuteurs
côté serveur, sans comptes ni base de données.

## Décision

- TypeScript strict partout, monorepo npm workspaces :
  `packages/engine` (règles pures), `packages/protocol` (schémas zod, contrats d'événements),
  `apps/server` (Node 24 + Socket.IO), `apps/web` (React 19 + Vite).
- État des parties en mémoire dans le processus serveur.
- Un seul conteneur : le serveur sert le front compilé et le WebSocket (même origine, pas de CORS).

## Écarts signalés

- **Pas de Supabase** (stack habituelle) : Realtime ne donne ni autorité serveur, ni état privé
  par joueur, ni minuteurs sans aller-retour en base. Un serveur de jeu à état est plus simple
  et plus sûr ici.
- **TypeScript 6.0 et non 7.0** : typescript-eslint 8.75 exige `typescript < 6.1`.
- **Override npm `ws` ^8.23.2** : `engine.io-client` (client Socket.IO, tests et navigateur)
  fixe `ws ~8.21.0`, touché par GHSA-37g9-w4hg-h9qr. La 8.23 corrige la faille sans rupture d'API.
- **Dépendances du front en `devDependencies`** : React et le client Socket.IO sont compilés
  dans le bundle Vite ; les garder hors de l'image de production.

## Conséquences

- Un redémarrage du serveur perd les parties en cours (accepté).
- Une seule instance possible (pas d'état partagé) : suffisant pour un usage entre amis.
