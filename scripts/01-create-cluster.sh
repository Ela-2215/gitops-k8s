#!/usr/bin/env bash
# Étape 1 : crée le cluster Kubernetes local avec Kind
set -euo pipefail
cd "$(dirname "$0")/.."

# Image Kubernetes v1.37.0 (kind v0.33.0), épinglée pour que le résultat soit toujours le même
NODE_IMAGE="kindest/node:v1.37.0@sha256:a1ed56cfb0e7b93589bdf97c8cd566405a265939e3620fc4f5de89adff580ae5"

if kind get clusters 2>/dev/null | grep -qx gitops; then
  echo "Le cluster 'gitops' existe déjà."
else
  kind create cluster --config kind/kind-config.yaml --image "$NODE_IMAGE"
fi

echo
kubectl cluster-info --context kind-gitops
kubectl get nodes
