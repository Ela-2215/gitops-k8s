#!/usr/bin/env bash
# Remplace les noms d'exemple par TES comptes GitHub et Docker Hub.
# Utilisation : ./scripts/configure.sh <utilisateur-github> <utilisateur-dockerhub>
set -euo pipefail
cd "$(dirname "$0")/.."

if [ $# -ne 2 ]; then
  echo "Utilisation : ./scripts/configure.sh <utilisateur-github> <utilisateur-dockerhub>"
  exit 1
fi
GITHUB_USER="$1"
DOCKERHUB_USER="$2"

# Les noms d'utilisateur ne contiennent que des lettres, chiffres, tirets, points ou "_"
for name in "$GITHUB_USER" "$DOCKERHUB_USER"; do
  if ! echo "$name" | grep -Eq '^[A-Za-z0-9._-]+$'; then
    echo "Nom d'utilisateur invalide : $name"
    exit 1
  fi
done

sed -i "s#GITHUB_USER#${GITHUB_USER}#g" argocd/app-dev.yaml argocd/app-prod.yaml
sed -i "s#DOCKERHUB_USER#${DOCKERHUB_USER}#g" k8s/dev/deployment.yaml k8s/prod/deployment.yaml

echo "Configuration terminée :"
grep -h "repoURL" argocd/app-dev.yaml
grep -h "image:" k8s/dev/deployment.yaml
