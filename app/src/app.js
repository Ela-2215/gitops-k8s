'use strict';

const os = require('os');
const express = require('express');

// Valeurs fournies par Kubernetes (variables d'environnement)
const APP_VERSION = process.env.APP_VERSION || 'dev';
const APP_ENV = process.env.APP_ENV || 'local';

// Couleur du bandeau selon l'environnement : vert = DEV, bleu = PROD
const COLORS = { dev: '#2e7d32', prod: '#1565c0', local: '#616161' };

// Empêche qu'un texte saisi dans le formulaire soit interprété comme du code HTML
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// Vérifie les données d'un étudiant. Renvoie un message d'erreur, ou null si tout est correct.
function validerEtudiant(nom, classe) {
  if (typeof nom !== 'string' || nom.trim().length < 2 || nom.trim().length > 60) {
    return 'Le nom doit contenir entre 2 et 60 caractères.';
  }
  if (typeof classe !== 'string' || classe.trim().length < 1 || classe.trim().length > 20) {
    return 'La classe doit contenir entre 1 et 20 caractères.';
  }
  return null;
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.urlencoded({ extended: false, limit: '10kb' })); // données du formulaire
  app.use(express.json({ limit: '10kb' }));                        // données JSON (API)

  // ---- Les étudiants sont gardés en mémoire (pas de base de données) ----
  // Ils sont donc remis à zéro quand l'application redémarre.
  let prochainId = 4;
  const etudiants = [
    { id: 1, nom: 'Amine Ben Salah', classe: 'SR' },
    { id: 2, nom: 'Sarra Trabelsi', classe: 'RST' },
    { id: 3, nom: 'Youssef Gharbi', classe: 'SR' },
  ];

  function ajouterEtudiant(nom, classe) {
    const etudiant = { id: prochainId++, nom: nom.trim(), classe: classe.trim() };
    etudiants.push(etudiant);
    return etudiant;
  }

  function supprimerEtudiant(id) {
    const index = etudiants.findIndex((e) => e.id === id);
    if (index === -1) return false;
    etudiants.splice(index, 1);
    return true;
  }

  // ---- Compteur de requêtes (lu par Prometheus sur /metrics) ----
  const requestCount = {}; // clé : "GET|200" -> nombre de requêtes
  app.use((req, res, next) => {
    res.on('finish', () => {
      const key = `${req.method}|${res.statusCode}`;
      requestCount[key] = (requestCount[key] || 0) + 1;
    });
    next();
  });

  // ---- Page web : liste des étudiants + formulaire d'ajout ----
  function page(erreur) {
    const color = COLORS[APP_ENV] || COLORS.local;
    const lignes = etudiants.map((e) => `
        <tr>
          <td>${escapeHtml(e.nom)}</td>
          <td>${escapeHtml(e.classe)}</td>
          <td>
            <form method="post" action="/etudiants/${e.id}/supprimer">
              <button class="supprimer" type="submit">Supprimer</button>
            </form>
          </td>
        </tr>`).join('');

    const parClasse = {};
    for (const e of etudiants) {
      const classe = e.classe.toUpperCase();
      parClasse[classe] = (parClasse[classe] || 0) + 1;
    }
    const cartes = Object.entries(parClasse).map(([classe, nombre]) => `
      <div class="carte"><b>${nombre}</b>${escapeHtml(classe)}</div>`).join('');

    return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Liste des étudiants — ISET'Com</title>
  <style>
    body { font-family: sans-serif; margin: 0; background: #f4f6f8; color: #222; }
    .bandeau { background: ${color}; color: white; padding: 12px 24px; display: flex; gap: 24px; flex-wrap: wrap; }
    main { max-width: 760px; margin: 32px auto; background: white; padding: 24px 32px; border-radius: 8px; }
    h1 { margin-top: 0; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0 24px; }
    th, td { text-align: left; padding: 8px; border-bottom: 1px solid #ddd; }
    form.ajout { display: flex; gap: 8px; flex-wrap: wrap; }
    input { padding: 8px; border: 1px solid #bbb; border-radius: 4px; }
    button { padding: 8px 14px; border: 0; border-radius: 4px; background: ${color}; color: white; cursor: pointer; }
    button.supprimer { background: #c62828; padding: 4px 10px; }
    .erreur { color: #c62828; font-weight: bold; }
    .resume { display: flex; gap: 16px; flex-wrap: wrap; margin: 16px 0; }
    .carte { flex: 1; padding: 16px; border-radius: 8px; background: ${color}; color: white; text-align: center; }
    .carte b { display: block; font-size: 2.2em; }
    footer { text-align: center; color: #666; font-size: 0.9em; }
  </style>
</head>
<body>
  <div class="bandeau">
    <span>Environnement : <b>${escapeHtml(APP_ENV.toUpperCase())}</b></span>
    <span>Version : <b>${escapeHtml(APP_VERSION)}</b></span>
    <span>Pod : ${escapeHtml(os.hostname())}</span>
  </div>
  <main>
    <h1>Liste des étudiants — ISET'Com</h1>
    <div class="resume">
      <div class="carte"><b>${etudiants.length}</b>Total</div>${cartes}
    </div>
    <table>
      <thead><tr><th>Nom</th><th>Classe</th><th></th></tr></thead>
      <tbody>${lignes}</tbody>
    </table>
    <h2>Ajouter un étudiant</h2>
    ${erreur ? `<p class="erreur">${escapeHtml(erreur)}</p>` : ''}
    <form class="ajout" method="post" action="/etudiants">
      <input name="nom" placeholder="Nom et prénom" required maxlength="60">
      <input name="classe" placeholder="Classe (ex : SR ou RST)" required maxlength="20">
      <button type="submit">Ajouter</button>
    </form>
  </main>
  <footer>
    <p>Version 2 : mise à jour automatique avec GitOps</p>
  </footer>
</body>
</html>`;
  }

  app.get('/', (req, res) => res.send(page()));

  // Formulaire d'ajout
  app.post('/etudiants', (req, res) => {
    const { nom, classe } = req.body || {};
    const erreur = validerEtudiant(nom, classe);
    if (erreur) return res.status(400).send(page(erreur));
    ajouterEtudiant(nom, classe);
    return res.redirect(303, '/'); // retour à la liste
  });

  // Bouton "Supprimer"
  app.post('/etudiants/:id/supprimer', (req, res) => {
    supprimerEtudiant(Number(req.params.id));
    res.redirect(303, '/');
  });

  // ---- API JSON (utilisée par les tests, ou par une autre application) ----
  app.get('/api/etudiants', (req, res) => res.json(etudiants));

  app.post('/api/etudiants', (req, res) => {
    const { nom, classe } = req.body || {};
    const erreur = validerEtudiant(nom, classe);
    if (erreur) return res.status(400).json({ error: erreur });
    return res.status(201).json(ajouterEtudiant(nom, classe));
  });

  app.delete('/api/etudiants/:id', (req, res) => {
    if (!supprimerEtudiant(Number(req.params.id))) {
      return res.status(404).json({ error: 'Étudiant introuvable' });
    }
    return res.status(204).end();
  });

  // ---- Informations sur l'application ----
  app.get('/api/info', (req, res) => {
    res.json({ app: 'demo-app', version: APP_VERSION, environment: APP_ENV, pod: os.hostname() });
  });

  // ---- Santé : utilisée par Kubernetes pour savoir si le pod fonctionne ----
  app.get('/health', (req, res) => res.json({ status: 'UP' }));

  // ---- Métriques au format Prometheus ----
  app.get('/metrics', (req, res) => {
    const lines = [
      '# HELP http_requests_total Nombre total de requêtes HTTP reçues',
      '# TYPE http_requests_total counter',
    ];
    for (const [key, value] of Object.entries(requestCount)) {
      const [method, code] = key.split('|');
      lines.push(`http_requests_total{method="${method}",code="${code}"} ${value}`);
    }
    lines.push('# HELP etudiants_total Nombre d\'étudiants enregistrés dans ce pod');
    lines.push('# TYPE etudiants_total gauge');
    lines.push(`etudiants_total ${etudiants.length}`);
    lines.push('# HELP app_info Version et environnement de l\'application');
    lines.push('# TYPE app_info gauge');
    lines.push(`app_info{version="${APP_VERSION}",environment="${APP_ENV}"} 1`);
    res.type('text/plain').send(lines.join('\n') + '\n');
  });

  // ---- Route inconnue ----
  app.use((req, res) => res.status(404).json({ error: 'Route introuvable' }));

  return app;
}

module.exports = { createApp };
