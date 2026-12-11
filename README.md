# Président — jeu de cartes multijoueur en ligne

Le Président se joue dans le navigateur, entre amis, de 4 à 15 joueurs, sans inscription. Un
joueur crée un salon, partage le code ou le lien, règle les paramètres puis lance la partie.

- Le serveur fait autorité : distribution, validation des coups, plis, classement et échanges
  sont calculés côté serveur. Le client affiche et envoie des intentions.
- Chaque joueur ne reçoit que ses propres cartes ; il voit le nombre de cartes des autres.
- Temps réel par WebSocket (Socket.IO). Reconnexion automatique avec sa place et sa main.
- Variantes : Révolution, Interdit de finir sur la carte la plus forte, Carré coupe tout,
  Suites. Délai de jeu réglable (15 s par défaut).

Les règles retenues dans les cas ambigus sont décrites dans
[docs/rules-edge-cases.md](docs/rules-edge-cases.md).

## Structure

```
packages/engine     moteur de règles pur (aucune dépendance), testé unitairement
packages/protocol   schémas zod et contrats d'événements partagés client/serveur
apps/server         Node + Socket.IO : salons, sessions, minuteurs, fichiers statiques
apps/web            React + Vite : accueil, salon d'attente, table, échange, fins de manche
e2e                 scénarios Playwright à 4 joueurs (bureau et mobile)
deploy              compose de production (VPS lbjr.io, Traefik)
docs                cas limites des règles, ADR
```

## Prérequis

- Node.js 24 (voir `.nvmrc`) et npm 11.
- Docker, seulement pour construire l'image de production.

## Installation

```bash
npm ci
```

## Lancement en local

### Mode développement (rechargement à chaud)

```bash
npm run dev
```

- Serveur de jeu : http://localhost:3000 (Socket.IO, `/healthz`).
- Front Vite : **http://localhost:5173**. Vite relaie `/socket.io` vers le serveur.

Le front est aussi exposé sur le réseau local : depuis un téléphone sur le même Wi‑Fi, ouvrir
`http://<ip-du-mac>:5173`.

### Mode production local

```bash
npm run build
PORT=3000 STATIC_DIR=apps/web/dist npm start
```

Puis ouvrir http://localhost:3000.

## Tester à plusieurs en local

La session d'un joueur est gardée **par onglet** (`sessionStorage`). On peut donc jouer à
plusieurs dans un même navigateur :

1. Lancer `npm run dev` et ouvrir http://localhost:5173.
2. Onglet 1 : saisir un pseudo, **Créer un salon**. Copier le lien affiché (`/r/CODE`).
3. Onglets 2, 3 et 4 : coller le lien, choisir un pseudo différent, **Rejoindre**.
4. Onglet 1 (hôte) : régler les paramètres, puis **Lancer la partie**.
5. Jouer à tour de rôle en passant d'un onglet à l'autre. L'onglet dont c'est le tour affiche
   « À toi de jouer ! ».

Astuces :

- Recharger un onglet en pleine partie reprend la même place et la même main.
- Un joueur parti (onglet fermé, autre appareil) revient en rejoignant le salon avec **le même
  pseudo** : il retrouve sa place et sa main, tant que sa place est déconnectée.
- Pour garder les 4 joueurs visibles en même temps, utiliser 4 fenêtres côte à côte, ou une
  fenêtre normale et des fenêtres de navigation privée.
- Désactiver le **Délai pour jouer** dans les paramètres pour tester sans être pressé.
- Après la fermeture d'un onglet, l'accueil propose « Reprendre ma partie » (dernière session
  du navigateur).

## Tests

```bash
npm test                 # tests unitaires et d'intégration de tous les paquets
npm run test:coverage    # avec seuils bloquants : moteur 95 %, serveur 85 %, web 70 %
npm run test:e2e         # Playwright : partie complète à 4 joueurs, reconnexion, pseudo pris
npm run lint && npm run typecheck && npm run format:check
```

Avant le premier `test:e2e` : `npx playwright install chromium`.

## Déploiement

Cible : `https://president.lbjr.io`, VPS lbjr.io derrière Traefik, stack `/opt/stacks/president`.
Voir [docs/adr/0002-deploiement.md](docs/adr/0002-deploiement.md).

1. **CI** (`.github/workflows/ci.yml`), à chaque push et pull request : format, lint, types,
   tests avec couverture, build, e2e. Sur `main`, publie l'image
   `ghcr.io/jeremie80/plateau_president:<sha>`.
2. **CD** (`.github/workflows/cd.yml`), lancé à la main : Actions → CD → Run workflow (SHA vide =
   dernier commit de `main`, un ancien SHA = retour arrière). Le CD vérifie que la CI de ce SHA
   est verte, envoie `deploy/compose.yml`, puis déploie. `deploy.sh` attend le healthcheck et
   revient à la version précédente en cas d'échec.

Mise en place initiale (DNS, clé SSH, secrets, dossier sur le VPS) :
[docs/mise-en-place.md](docs/mise-en-place.md).

Variables d'environnement du serveur :

| Variable     | Rôle                              | Défaut                           |
| ------------ | --------------------------------- | -------------------------------- |
| `PORT`       | port d'écoute HTTP et WebSocket   | `3000`                           |
| `STATIC_DIR` | dossier du front compilé à servir | aucun (dev : Vite sert le front) |

L'application n'a ni secret ni base de données : le `.env` du VPS ne contient que les variables
gérées par `deploy.sh`.

### Construire et lancer l'image à la main

```bash
docker build -t president:local .
docker run --rm -p 3000:3000 president:local
```
