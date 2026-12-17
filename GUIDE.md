# Guide pas à pas : chaîne CI + GitOps sur Kubernetes (Windows)

Ce guide t'accompagne du PC vide jusqu'à la démo finale. Suis les parties **dans l'ordre**.
Chaque partie se termine par un **✅ Résultat attendu** : ne passe à la suite que si tu l'obtiens.

> Toutes les commandes se tapent dans le **terminal Ubuntu** (WSL), pas dans PowerShell,
> sauf indication contraire.

---

## Partie 0 : ce que tu vas construire

```
 Toi : git push
   │
   ▼
 GitHub Actions (CI)  ─ teste le code, construit l'image Docker, l'envoie sur Docker Hub
   │                    puis écrit la nouvelle version dans k8s/dev/deployment.yaml
   ▼
 GitHub (dépôt Git)   ─ contient "l'état souhaité" de DEV et de PROD
   │
   ▼
 Argo CD (dans ton cluster) ─ lit GitHub toutes les 60 s et met le cluster à jour
   │
   ├──► namespace dev   (1 pod)  → http://localhost:30080  (page verte)
   └──► namespace prod  (2 pods) → http://localhost:30081  (page bleue)

 Prometheus + Grafana ─ mesurent et affichent l'état du cluster et de l'application
```

**Le principe GitOps :** on ne tape jamais de commande pour déployer. On modifie un fichier dans Git,
et Argo CD rend le cluster identique à ce qui est écrit dans Git.

---

## Partie 1 : préparer Windows (environ 45 min, une seule fois)

### 1.1 Vérifier la virtualisation
Gestionnaire des tâches → **Performance** → **Processeur** → la ligne **Virtualisation** doit indiquer **Activé**.
Sinon, il faut l'activer dans le BIOS du PC (cherche « activer virtualisation BIOS » + la marque de ton PC).

### 1.2 Installer WSL2 et Ubuntu
Dans **PowerShell en administrateur** :
```powershell
wsl --install -d Ubuntu
```
Redémarre le PC. Au premier lancement d'**Ubuntu** (menu Démarrer), choisis un nom d'utilisateur et un mot de passe Linux.

### 1.3 Limiter la mémoire utilisée par WSL
Crée le fichier `C:\Users\<ton-nom>\.wslconfig` (avec le Bloc-notes) contenant :
```
[wsl2]
memory=8GB
```
Puis dans PowerShell : `wsl --shutdown`.

### 1.4 Installer Docker Desktop
1. Télécharge et installe **Docker Desktop** : https://www.docker.com/products/docker-desktop/
2. Ouvre Docker Desktop → **Settings** → **Resources** → **WSL integration** → active **Ubuntu** → *Apply & restart*.
3. Dans le terminal Ubuntu :
   ```bash
   docker run --rm hello-world
   ```

### 1.5 Installer les outils dans Ubuntu
```bash
# git, curl, unzip et GitHub CLI
sudo apt update && sudo apt install -y git curl unzip gh

# kind (crée le cluster Kubernetes local)
curl -Lo ./kind https://kind.sigs.k8s.io/dl/v0.33.0/kind-linux-amd64
chmod +x kind && sudo mv kind /usr/local/bin/

# kubectl (pilote le cluster)
curl -LO "https://dl.k8s.io/release/$(curl -Ls https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
sudo install -m 0755 kubectl /usr/local/bin/kubectl && rm kubectl

# helm (installe Prometheus et Grafana)
curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash
```

✅ **Résultat attendu** : ces commandes affichent toutes une version, sans erreur :
```bash
docker --version && kind version && kubectl version --client && helm version --short && gh --version
```

---

## Partie 2 : créer les comptes (15 min)

1. **GitHub** : crée un compte sur https://github.com si tu n'en as pas.
2. **Docker Hub** : crée un compte sur https://hub.docker.com.
3. **Token Docker Hub** (GitHub Actions s'en sert pour publier les images) :
   Docker Hub → ton avatar → **Account settings** → **Personal access tokens** → **Generate new token**,
   description `github-actions`, permissions **Read & Write** → **Generate**.
   **Copie le token tout de suite** (il ne sera plus affiché) et garde-le dans un endroit sûr.

✅ **Résultat attendu** : tu as ton nom d'utilisateur GitHub, ton nom d'utilisateur Docker Hub et un token Docker Hub.

---

## Partie 3 : récupérer et configurer le projet (10 min)

### 3.1 Copier le projet dans Ubuntu
Télécharge `gitops-k8s.zip` dans ton dossier Téléchargements de Windows, puis dans Ubuntu :
```bash
cd ~
cp /mnt/c/Users/<ton-nom-windows>/Downloads/gitops-k8s.zip .
unzip gitops-k8s.zip
cd gitops-k8s
```
> Travaille toujours dans `~/gitops-k8s` (côté Ubuntu), pas dans un dossier Windows : c'est plus rapide
> et ça évite les problèmes de fins de ligne dans les scripts.

### 3.2 Mettre tes noms d'utilisateur dans les fichiers
```bash
chmod +x scripts/*.sh
./scripts/configure.sh <utilisateur-github> <utilisateur-dockerhub>
```

✅ **Résultat attendu** : le script affiche une ligne `repoURL: https://github.com/<toi>/gitops-k8s.git`
et une ligne `image: <toi-dockerhub>/demo-app:0.0.0`.

---

## Partie 4 : comprendre Docker avec l'application (20 min)

L'application est une petite page web : **verte en DEV**, **bleue en PROD**, avec le numéro de version.
Ouvre `app/src/app.js` et `app/Dockerfile` pour lire leurs commentaires.

```bash
# Lancer les tests sans installer Node.js (dans un conteneur temporaire)
docker run --rm -v "$PWD/app":/app -w /app node:24-alpine sh -c "npm ci && npm test"

# Construire l'image Docker
docker build -t demo-app:test app/

# Lancer un conteneur à partir de l'image
docker run --rm -p 3000:3000 -e APP_ENV=dev -e APP_VERSION=essai demo-app:test
```
Ouvre http://localhost:3000 dans ton navigateur, puis arrête le conteneur avec `Ctrl + C`.

✅ **Résultat attendu** : `# pass 5` pour les tests, puis une page verte « Environnement : DEV — Version : essai ».

---

## Partie 5 : mettre le projet sur GitHub et lancer la CI (20 min)

### 5.1 Se connecter à GitHub
```bash
git config --global user.name "Ton Nom"
git config --global user.email "ton-email@exemple.com"
gh auth login        # choisis : GitHub.com → HTTPS → Yes → Login with a web browser
```

### 5.2 Créer le dépôt (sans l'envoyer tout de suite)
```bash
git init -b main
git add .
git commit -m "Projet GitOps : version initiale"
gh repo create gitops-k8s --public --source=. --remote=origin
```

### 5.3 Donner à GitHub Actions l'accès à Docker Hub
```bash
gh variable set DOCKERHUB_USERNAME --body "<utilisateur-dockerhub>"
gh secret set DOCKERHUB_TOKEN        # colle ton token Docker Hub puis Entrée
```
> Autre méthode : sur GitHub, dans ton dépôt → **Settings** → **Secrets and variables** → **Actions**
> → onglet *Variables* pour `DOCKERHUB_USERNAME`, onglet *Secrets* pour `DOCKERHUB_TOKEN`.

### 5.4 Envoyer le code : la CI démarre toute seule
```bash
git push -u origin main
```
Sur GitHub, ouvre l'onglet **Actions** : le workflow **« CI - build, tests et publication »** tourne.
Clique dessus pour voir les 7 étapes s'exécuter.

✅ **Résultat attendu** :
- le workflow est **vert** ✔ ;
- sur Docker Hub, un dépôt `demo-app` contient l'image `1.0.1` ;
- sur GitHub, un nouveau commit **`deploy(dev): .../demo-app:1.0.1`** a été créé par `github-actions[bot]`.

> ⚠️ **Règle importante** : la CI écrit dans le dépôt. Avant chaque nouvelle modification,
> récupère toujours ses changements avec **`git pull`**.

---

## Partie 6 : première promotion en PROD (5 min)

Sur GitHub → onglet **Actions** → à gauche **« Promotion en PROD »** → bouton **Run workflow** → laisse le champ vide → **Run workflow**.

(Ou en ligne de commande : `gh workflow run "Promotion en PROD"`.)

✅ **Résultat attendu** : un commit **`deploy(prod): .../demo-app:1.0.1`** apparaît.
Les dossiers `k8s/dev` et `k8s/prod` contiennent maintenant la même version.

---

## Partie 7 : créer le cluster Kubernetes (10 min)

```bash
git pull
./scripts/01-create-cluster.sh
```
Kind crée un « ordinateur virtuel » (un conteneur Docker nommé `gitops-control-plane`) qui contient Kubernetes.

✅ **Résultat attendu** : `kubectl get nodes` affiche `gitops-control-plane   Ready`.

---

## Partie 8 : installer Prometheus et Grafana (10 min)

```bash
./scripts/02-install-monitoring.sh
```

✅ **Résultat attendu** : http://localhost:30300 affiche Grafana (identifiant `admin`, mot de passe `admin123`).
On l'installe **avant** Argo CD, car l'application utilise un « ServiceMonitor », un objet que Prometheus apporte.

---

## Partie 9 : installer Argo CD, le cœur du GitOps (10 min)

```bash
./scripts/03-install-argocd.sh
```
Le script affiche à la fin le **mot de passe** d'Argo CD. Ouvre http://localhost:30880 (identifiant `admin`).

Tu vois deux cartes : **demo-app-dev** et **demo-app-prod**. Clique sur l'une d'elles : Argo CD dessine
les objets Kubernetes créés (Deployment → ReplicaSet → Pods, Service, ServiceMonitor).

✅ **Résultat attendu** :
- les deux applications sont **Synced** (synchronisées) et **Healthy** (en bonne santé) ;
- http://localhost:30080 affiche la **page verte DEV** en version `1.0.1` ;
- http://localhost:30081 affiche la **page bleue PROD** en version `1.0.1`.

```bash
kubectl get pods -n dev     # 1 pod
kubectl get pods -n prod    # 2 pods
```

---

## Partie 10 : le cycle GitOps complet (la démo principale)

1. Modifie le message de la page d'accueil dans `app/src/app.js`, par exemple la ligne :
   ```js
   <p>Déployée automatiquement avec GitHub Actions + Argo CD (GitOps)</p>
   ```
   en `<p>Ma première mise à jour GitOps !</p>`.
2. Envoie la modification :
   ```bash
   git pull
   git add app/src/app.js
   git commit -m "Nouveau message d'accueil"
   git push
   ```
3. Observe :
   - **GitHub Actions** : la CI construit et publie la version `1.0.2` ;
   - **Argo CD** : moins d'une minute plus tard, `demo-app-dev` passe en *OutOfSync*, puis se synchronise ;
     tu peux aussi cliquer sur **Refresh** pour ne pas attendre ;
   - **http://localhost:30080** : la nouvelle version s'affiche en DEV ;
   - **http://localhost:30081** : la PROD reste en `1.0.1`, car elle n'a pas encore été validée.
4. Tu es satisfaite de la DEV ? Lance **« Promotion en PROD »** (partie 6) : la PROD passe en `1.0.2`.

✅ **Résultat attendu** : tu as mis en ligne une nouvelle version **sans taper une seule commande `kubectl`**.

---

## Partie 11 : retour arrière (rollback)

Une version pose problème en PROD ? Deux méthodes :

- **Avec le bouton** : Actions → **Promotion en PROD** → Run workflow → version = `1.0.1`.
- **Méthode Git pure** : on annule le commit de déploiement.
  ```bash
  git pull
  git log --oneline -5                 # repère le commit "deploy(prod): ..."
  git revert <identifiant-du-commit> --no-edit
  git push
  ```

✅ **Résultat attendu** : Argo CD remet automatiquement l'ancienne version en PROD.

---

## Partie 12 : l'auto-réparation (selfHeal)

Quelqu'un modifie le cluster « à la main », sans passer par Git :
```bash
kubectl scale deployment demo-app -n prod --replicas=5
kubectl get pods -n prod -w          # Ctrl + C pour quitter
```

✅ **Résultat attendu** : en quelques secondes, Argo CD remet **2 pods**, comme écrit dans Git.
Git reste la seule source de vérité.

---

## Partie 13 : la supervision avec Grafana

1. Génère un peu de trafic :
   ```bash
   for i in $(seq 1 300); do curl -s localhost:30080/ >/dev/null; curl -s localhost:30081/ >/dev/null; sleep 0.2; done
   ```
2. Dans Grafana (http://localhost:30300) → **Dashboards** :
   - **« demo-app — DEV et PROD »** : pods prêts, version déployée, requêtes par seconde, erreurs, CPU, mémoire, redémarrages ;
   - **« Kubernetes / Compute Resources / Namespace (Pods) »** : consommation par namespace (choisis `dev` ou `prod` en haut) ;
   - **« Node Exporter / Nodes »** : état de la machine (CPU, RAM, disque).
3. Dans Prometheus (http://localhost:30900) → **Status** → **Targets** : les cibles `demo-app` de `dev` et `prod` doivent être **UP**.

---

## Partie 14 : arrêter et relancer

```bash
./scripts/stop.sh      # libère la RAM, tout est conservé
./scripts/start.sh     # relance (1 à 2 minutes)
```
Tu peux aussi quitter Docker Desktop, puis lancer `wsl --shutdown` dans PowerShell pour récupérer toute la RAM.

---

## Partie 15 : dépannage

| Problème | Solution |
|---|---|
| `docker: command not found` dans Ubuntu | Docker Desktop → Settings → Resources → WSL integration → active Ubuntu |
| La CI échoue à l'étape 5 (Docker Hub) | vérifie la variable `DOCKERHUB_USERNAME` et le secret `DOCKERHUB_TOKEN` (token en *Read & Write*) |
| La CI échoue à l'étape 7 (`git push`) | relance le workflow (Actions → *Re-run jobs*) |
| `git push` refusé (*rejected*) | fais `git pull` puis recommence le `git push` |
| Pods en `ImagePullBackOff` | l'image n'existe pas sur Docker Hub : vérifie le nom dans `k8s/*/deployment.yaml` et que la CI est verte |
| Argo CD affiche *Unknown* ou une erreur de dépôt | le dépôt doit être **public** ; vérifie `repoURL` dans `argocd/*.yaml`, puis `kubectl apply -f argocd/` |
| Argo CD ne voit pas le changement | bouton **Refresh** dans l'interface, ou attends 60 secondes |
| Une page `localhost:30xxx` ne s'ouvre pas | `docker ps` doit montrer `gitops-control-plane` ; sinon `./scripts/start.sh` |
| `bad interpreter: /bin/bash^M` | le projet a été ouvert côté Windows : refais la partie 3.1 dans Ubuntu |
| PC lent | `./scripts/stop.sh` quand tu ne travailles pas ; ferme les onglets inutiles du navigateur |

---

## Partie 16 : correspondance avec le cahier des charges (pour le rapport)

| Travail demandé | Réalisation | Fichiers |
|---|---|---|
| 1. Cluster Kind + namespaces Dev/Prod | cluster `gitops`, namespaces `dev` et `prod` | `kind/kind-config.yaml`, `k8s/dev`, `k8s/prod` |
| 2. CI : build et tests | GitHub Actions : `npm ci` + 5 tests | `.github/workflows/ci.yml`, `app/tests/` |
| 2. Images Docker + publication | build et push sur Docker Hub, version `1.0.<n>` | `app/Dockerfile`, `ci.yml` |
| 3. Manifests dans Git | état souhaité de chaque environnement | `k8s/dev/*.yaml`, `k8s/prod/*.yaml` |
| 3. Argo CD + synchronisation automatique | 2 Applications, `automated` + `prune` + `selfHeal` | `argocd/*.yaml`, `scripts/03-install-argocd.sh` |
| 3. Déploiement Dev et Prod | DEV automatique, PROD par promotion validée | `ci.yml`, `promote-prod.yml` |
| 4. Prometheus | collecte des métriques du cluster et de `/metrics` | `monitoring/values.yaml`, `k8s/*/servicemonitor.yaml` |
| 4. Grafana + dashboards | dashboards cluster + dashboard applicatif | `monitoring/dashboard-demo-app.yaml` |
| 5. Documentation du workflow | CI → Registry → Git → Argo CD → Kubernetes | ce guide, `README.md` |

### Captures d'écran à prendre au fur et à mesure
1. Workflow CI vert avec ses 7 étapes (partie 5)
2. Image `demo-app` et ses versions sur Docker Hub
3. Commit automatique `deploy(dev): ...` dans l'historique GitHub
4. Workflow « Promotion en PROD » (partie 6)
5. `kubectl get nodes` et `kubectl get pods -n dev / -n prod`
6. Argo CD : les deux applications *Synced / Healthy*, et l'arbre des ressources
7. Pages DEV (verte) et PROD (bleue) avec des versions différentes (partie 10)
8. Argo CD pendant une synchronisation (*OutOfSync* → *Synced*)
9. Rollback et auto-réparation (parties 11 et 12)
10. Dashboards Grafana et cibles Prometheus *UP* (partie 13)

### Pistes d'amélioration (perspectives du rapport)
- Analyse de vulnérabilités des images avec **Trivy** dans la CI.
- Règles de sécurité Kubernetes avec **Kyverno**.
- **Kustomize** ou **Helm** pour éviter de dupliquer les manifests entre Dev et Prod.
- Synchronisation manuelle de la PROD dans Argo CD ou branche Git dédiée, avec *Pull Request* obligatoire.
- Alertes Grafana (e-mail ou Slack) en cas de panne.
