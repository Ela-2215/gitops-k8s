#!/usr/bin/env bash
# Relance le cluster après un ./scripts/stop.sh ou un redémarrage du PC
docker start gitops-control-plane
echo "Démarrage en cours (1 à 2 minutes)..."
sleep 20
kubectl wait --for=condition=Ready nodes --all --timeout=180s
kubectl get pods -A
