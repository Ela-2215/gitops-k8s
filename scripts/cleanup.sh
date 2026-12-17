#!/usr/bin/env bash
# Supprime complètement le cluster (à la fin du projet)
read -r -p "Supprimer définitivement le cluster 'gitops' ? [o/N] " answer
if [ "$answer" = "o" ] || [ "$answer" = "O" ]; then
  kind delete cluster --name gitops
else
  echo "Annulé."
fi
