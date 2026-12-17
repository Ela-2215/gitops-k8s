# Chaîne d'intégration continue et de déploiement GitOps sur Kubernetes

Projet PFA : une application conteneurisée est construite et testée automatiquement (**GitHub Actions**),
publiée sur **Docker Hub**, puis déployée par **Argo CD** sur un cluster **Kind** local,
dans deux environnements séparés **Dev** et **Prod**. **Prometheus** et **Grafana** assurent la supervision.

```
 git push ──► GitHub Actions (CI) ──► Docker Hub
                  │  tests, build, push
                  ▼
        k8s/dev/deployment.yaml mis à jour dans Git
                  │
                  ▼
 Argo CD (dans le cluster) détecte le changement ──► namespace dev  (http://localhost:30080)
                  │
 "Promotion en PROD" (bouton dans GitHub Actions) ──► namespace prod (http://localhost:30081)
                  │
 Prometheus + Grafana surveillent le cluster et l'application (http://localhost:30300)
```

## Arborescence

```
.
├── app/                       # application Node.js + tests + Dockerfile
├── .github/workflows/
│   ├── ci.yml                 # CI : tests → image Docker → Docker Hub → mise à jour de k8s/dev
│   └── promote-prod.yml       # promotion manuelle d'une version vers k8s/prod
├── k8s/
│   ├── dev/                   # état souhaité de l'environnement DEV  (1 pod)
│   └── prod/                  # état souhaité de l'environnement PROD (2 pods)
├── argocd/                    # applications Argo CD (une par environnement)
├── kind/kind-config.yaml      # cluster local à 1 nœud
├── monitoring/                # valeurs Prometheus/Grafana + dashboard de l'application
└── scripts/                   # installation pas à pas
```

## Démarrage rapide (dans le terminal Ubuntu de WSL)

```bash
./scripts/configure.sh <utilisateur-github> <utilisateur-dockerhub>
git add . && git commit -m "Configuration" && git push   # la CI publie la version 1.0.x en DEV
# GitHub → Actions → "Promotion en PROD" → Run workflow   (copie la version en PROD)

./scripts/01-create-cluster.sh
./scripts/02-install-monitoring.sh
./scripts/03-install-argocd.sh
```

| Service | Adresse | Identifiants |
|---|---|---|
| Application DEV | http://localhost:30080 | — |
| Application PROD | http://localhost:30081 | — |
| Argo CD | http://localhost:30880 | `admin` / affiché par le script 03 |
| Grafana | http://localhost:30300 | `admin` / `admin123` |
| Prometheus | http://localhost:30900 | — |

Secrets à créer dans GitHub (Settings → Secrets and variables → Actions) :
- variable `DOCKERHUB_USERNAME` : ton nom d'utilisateur Docker Hub ;
- secret `DOCKERHUB_TOKEN` : un access token Docker Hub (droits *Read & Write*).

## Commandes utiles

```bash
kubectl get pods -n dev               # pods de l'environnement DEV
kubectl get pods -n prod              # pods de l'environnement PROD
kubectl get applications -n argocd    # état de synchronisation Argo CD
./scripts/stop.sh                     # met le cluster en pause (libère la RAM)
./scripts/start.sh                    # le relance
```

**Retour arrière (rollback)** : GitHub → Actions → « Promotion en PROD » → Run workflow, en indiquant une ancienne version (ex : `1.0.2`).
Autre méthode GitOps : `git revert` du commit `deploy(prod): ...`, puis `git push`.
