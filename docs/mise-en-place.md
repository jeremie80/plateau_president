# À créer par vous — president

Claude Code ne crée ni DNS, ni secret, ni rien sur le VPS. Voici tout ce qu'il faut,
dans l'ordre. Cocher au fur et à mesure.

| Élément      | Valeur                                             |
| ------------ | -------------------------------------------------- |
| Projet       | `president`                                        |
| URL          | https://president.lbjr.io                          |
| Dépôt        | `jeremie80/plateau-president`                      |
| Image        | `ghcr.io/jeremie80/plateau-president` (minuscules) |
| Dossier VPS  | `/opt/stacks/president`                            |
| Base         | aucune (`postgres`, `mariadb` ou aucune)           |
| Port interne | 3000                                               |
| Mémoire      | 512m                                               |

## 0. Place disponible

```bash
ssh monvps 'free -h'
```

- [ ] colonne `available` supérieure à 1 Go (sinon me prévenir avant d'aller plus loin)

## 1. DNS Cloudflare

- [ ] Enregistrement **A** · nom `president` · contenu `152.228.200.213` · proxy **désactivé** (nuage gris, DNS only)
- [ ] Vérifier : `dig +short president.lbjr.io` répond `152.228.200.213`
- Après validation du site seulement : nuage orange possible, mode SSL/TLS **Full (strict)**.

Le certificat est déjà couvert par le wildcard `*.lbjr.io` de Traefik.

## 2. Clé SSH dédiée au projet (sur le Mac)

```bash
ssh-keygen -t ed25519 -N "" -C ci-president -f ~/.ssh/ci-president
```

## 3. Sur le VPS (en `debian`)

```bash
# Dossier de la stack, propriété de deploy
sudo install -d -o deploy -g deploy -m 750 /opt/stacks/president

# .env (modèle : templates/env.example) — droits 600
sudo -u deploy -e /opt/stacks/president/.env
sudo chmod 600 /opt/stacks/president/.env

# Clé CI bridée : coller la clé publique ~/.ssh/ci-president.pub à la place de AAAA…
sudo -u deploy -e /home/deploy/.ssh/authorized_keys
#   command="/opt/stacks/bin/deploy-gate.sh president",restrict ssh-ed25519 AAAA… ci-president

# Version des scripts attendue : 1.0.0
/opt/stacks/bin/deploy.sh version
```

Pas de base de données : dans le `.env`, garder `DEPLOY_DB_ENGINE=none` et laisser `IMAGE_TAG=` vide.

Test depuis le Mac :

```bash
ssh -i ~/.ssh/ci-president deploy@152.228.200.213 version
```

- [ ] répond `deploy-gate 1.0.0` et `deploy.sh 1.0.0`

## 4. Secrets du dépôt GitHub

Settings → Secrets and variables → Actions → **Repository secrets** :

| Secret                | Valeur                                                    |
| --------------------- | --------------------------------------------------------- |
| `VPS_HOST`            | `152.228.200.213`                                         |
| `VPS_USER`            | `deploy`                                                  |
| `VPS_SSH_KEY`         | contenu complet de `~/.ssh/ci-president` (clé **privée**) |
| `VPS_SSH_KNOWN_HOSTS` | sortie de `ssh-keyscan -t ed25519 152.228.200.213`        |
| `VPS_SSH_PORT`        | seulement si le port SSH n'est pas 22                     |

Contrôler l'empreinte avant de coller `VPS_SSH_KNOWN_HOSTS` :

```bash
ssh-keyscan -t ed25519 152.228.200.213 | ssh-keygen -lf -
ssh monvps 'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub'   # doit être identique
```

## 5. Paquet GHCR

Après le premier passage vert de la CI sur `main` :

- [ ] github.com → Packages → `plateau-president` → Package settings : le dépôt `jeremie80/plateau-president`
      apparaît dans « Manage Actions access » avec le rôle **Read** au minimum.

## 6. Gestionnaire de mots de passe

- [ ] mots de passe de base et secrets applicatifs irremplaçables copiés
- [ ] la clé `~/.ssh/ci-president` peut être supprimée du Mac une fois le secret créé
      (une nouvelle clé se régénère en cas de besoin)

## 7. Premier déploiement

Actions → **CD** → Run workflow · branche `main` · SHA vide.
Le résumé du job donne le SHA déployé ; l'historique est dans
`/opt/stacks/president/deploiements.log`.

## 8. Avant tout : créer le dépôt GitHub

`gh` n'est pas installé sur le Mac : créer à la main le dépôt **public**
`jeremie80/plateau-president` (sans README ni .gitignore), puis :

```bash
git remote add origin git@github.com:jeremie80/plateau-president.git
git push -u origin main
```

## Contenu du `.env` sur le VPS

```
IMAGE_TAG=
DEPLOY_DB_ENGINE=none
DEPLOY_DB_NAME=
DEPLOY_DB_USER=
DEPLOY_DB_PASSWORD=
```
