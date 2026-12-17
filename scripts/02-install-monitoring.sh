#!/usr/bin/env bash
# Étape 2 : installe Prometheus + Grafana (chart Helm kube-prometheus-stack) et le dashboard de l'application
set -euo pipefail
cd "$(dirname "$0")/.."

helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update

helm upgrade --install monitoring prometheus-community/kube-prometheus-stack \
  --namespace monitoring --create-namespace \
  --values monitoring/values.yaml \
  --wait --timeout 10m

kubectl apply -f monitoring/dashboard-demo-app.yaml

echo
echo "Grafana    : http://localhost:30300   (admin / admin123)"
echo "Prometheus : http://localhost:30900"
