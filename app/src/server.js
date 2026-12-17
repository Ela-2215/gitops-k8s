'use strict';

const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;

const server = createApp().listen(PORT, () => {
  console.log(`demo-app démarrée sur le port ${PORT}`);
});

// Kubernetes envoie SIGTERM avant d'arrêter un pod : on ferme proprement
process.on('SIGTERM', () => {
  console.log('Arrêt demandé, fermeture du serveur...');
  server.close(() => process.exit(0));
});
