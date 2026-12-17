#!/usr/bin/env bash
# Met le cluster en pause pour libérer la RAM (tout est conservé)
docker stop gitops-control-plane
echo "Cluster arrêté. Pour le relancer : ./scripts/start.sh"
