#!/usr/bin/env bash
# Étape 3 : installe Argo CD et crée les applications DEV et PROD
set -euo pipefail
cd "$(dirname "$0")/.."

ARGOCD_VERSION="v3.6.1"

if grep -q "GITHUB_USER" argocd/app-dev.yaml; then
  echo "Lance d'abord : ./scripts/configure.sh <utilisateur-github> <utilisateur-dockerhub>"
  exit 1
fi

# 1. Installation officielle d'Argo CD
kubectl create namespace argocd --dry-run=client -o yaml | kubectl apply -f -
kubectl apply -n argocd --server-side --force-conflicts \
  -f "https://raw.githubusercontent.com/argoproj/argo-cd/${ARGOCD_VERSION}/manifests/install.yaml"

# 2. Réglages pour un usage local :
#    - interface web en HTTP (pas d'avertissement de certificat dans le navigateur)
#    - Argo CD vérifie le dépôt Git toutes les 60 s (au lieu de 3 min)
kubectl -n argocd patch configmap argocd-cmd-params-cm --type merge -p '{"data":{"server.insecure":"true"}}'
kubectl -n argocd patch configmap argocd-cm --type merge -p '{"data":{"timeout.reconciliation":"60s"}}'

# 3. Interface web accessible sur http://localhost:30880
kubectl -n argocd patch service argocd-server --type merge \
  -p '{"spec":{"type":"NodePort","ports":[{"name":"http","port":80,"targetPort":8080,"nodePort":30880},{"name":"https","port":443,"targetPort":8080}]}}'

# 4. Redémarrage pour prendre en compte les réglages, puis attente
kubectl -n argocd rollout restart deployment argocd-server argocd-repo-server
kubectl -n argocd rollout restart statefulset argocd-application-controller
kubectl -n argocd rollout status deployment argocd-server --timeout=5m
kubectl -n argocd rollout status deployment argocd-repo-server --timeout=5m
kubectl -n argocd rollout status statefulset argocd-application-controller --timeout=5m

# 5. Applications GitOps : DEV et PROD
kubectl apply -f argocd/app-dev.yaml -f argocd/app-prod.yaml

PASSWORD=$(kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 --decode)
echo
echo "Argo CD : http://localhost:30880"
echo "  utilisateur  : admin"
echo "  mot de passe : ${PASSWORD}"
