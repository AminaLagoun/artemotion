// Point de départ : « npm start » lance ce fichier, qui ouvre le site sur un port (une « porte » de l'ordinateur).
// Il utilise app.js (le site) et la base `db`, pour la fermer proprement à l'arrêt.

const app = require('./app');
const { db } = require('./config/database');

// Le port est 3000, sauf si le réglage PORT en demande un autre.
const port = Number(process.env.PORT) || 3000;
// En ligne, HOST=127.0.0.1 réserve l'accès direct au proxy HTTPS du serveur.
const serveur = app.listen(port, process.env.HOST, () => console.log(`Artemotion : http://localhost:${port}`));

/** Arrêt demandé par le système : on finit les réponses en cours, puis on ferme la base. */
function arreter() {
  serveur.close(() => { db.close(); process.exit(0); });
  serveur.closeIdleConnections();
  setTimeout(() => process.exit(0), 5000).unref();
}
// SIGTERM : le serveur demande l'arrêt. SIGINT : quelqu'un a appuyé sur Ctrl + C.
process.on('SIGTERM', arreter);
process.on('SIGINT', arreter);
