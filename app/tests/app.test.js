'use strict';

// Tests automatiques, lancés par "npm test" (localement et dans GitHub Actions)
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/app');

let server;
let baseUrl;

// Démarre l'application sur un port libre avant les tests
before(() => new Promise((resolve) => {
  server = createApp().listen(0, () => {
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    resolve();
  });
}));

after(() => server.close());

// Envoie le formulaire d'ajout comme le ferait le navigateur
function envoyerFormulaire(nom, classe) {
  return fetch(`${baseUrl}/etudiants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ nom, classe }),
    redirect: 'manual',
  });
}

test('la page d\'accueil affiche la liste des étudiants', async () => {
  const res = await fetch(`${baseUrl}/`);
  assert.strictEqual(res.status, 200);
  const html = await res.text();
  assert.match(html, /Liste des étudiants/);
  assert.match(html, /Amine Ben Salah/);
});

test('le formulaire ajoute un étudiant', async () => {
  const res = await envoyerFormulaire('Leila Mansour', 'SR');
  assert.strictEqual(res.status, 303); // redirection vers la liste
  const html = await (await fetch(`${baseUrl}/`)).text();
  assert.match(html, /Leila Mansour/);
});

test('le formulaire refuse un nom vide', async () => {
  const res = await envoyerFormulaire('', 'SR');
  assert.strictEqual(res.status, 400);
  assert.match(await res.text(), /Le nom doit contenir/);
});

test('le code HTML saisi n\'est pas exécuté (protection XSS)', async () => {
  await envoyerFormulaire('<script>alert(1)</script>', 'RST');
  const html = await (await fetch(`${baseUrl}/`)).text();
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.match(html, /&lt;script&gt;/);
});

test('l\'API ajoute puis supprime un étudiant', async () => {
  const ajout = await fetch(`${baseUrl}/api/etudiants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nom: 'Karim Jaziri', classe: 'RST' }),
  });
  assert.strictEqual(ajout.status, 201);
  const etudiant = await ajout.json();

  const suppression = await fetch(`${baseUrl}/api/etudiants/${etudiant.id}`, { method: 'DELETE' });
  assert.strictEqual(suppression.status, 204);

  const liste = await (await fetch(`${baseUrl}/api/etudiants`)).json();
  assert.ok(!liste.some((e) => e.id === etudiant.id));
});

test('/health renvoie UP', async () => {
  const res = await fetch(`${baseUrl}/health`);
  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual(await res.json(), { status: 'UP' });
});

test('/api/info renvoie la version et l\'environnement', async () => {
  const body = await (await fetch(`${baseUrl}/api/info`)).json();
  assert.strictEqual(body.app, 'demo-app');
  assert.ok(body.version);
  assert.ok(body.environment);
});

test('/metrics expose les métriques Prometheus', async () => {
  const text = await (await fetch(`${baseUrl}/metrics`)).text();
  assert.match(text, /http_requests_total/);
  assert.match(text, /etudiants_total/);
  assert.match(text, /app_info/);
});

test('une route inconnue renvoie 404', async () => {
  const res = await fetch(`${baseUrl}/nexiste-pas`);
  assert.strictEqual(res.status, 404);
});

test('la page affiche le nombre d\'étudiants par classe', async () => {
  await envoyerFormulaire('Test Classe', 'ZZ9');
  const html = await (await fetch(`${baseUrl}/`)).text();
  assert.match(html, /<b>1<\/b>ZZ9/);
});
