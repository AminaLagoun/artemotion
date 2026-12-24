const app = require('./app');
const { db } = require('./config/database');

const port = Number(process.env.PORT) || 3000;
// En ligne, HOST=127.0.0.1 réserve l'accès direct au proxy HTTPS du serveur.
const serveur = app.listen(port, process.env.HOST, () => console.log(`Artemotion : http://localhost:${port}`));

/** Arrêt demandé par le système : on finit les réponses en cours, puis on ferme la base. */
function arreter() {
  serveur.close(() => { db.close(); process.exit(0); });
  serveur.closeIdleConnections();
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', arreter);
process.on('SIGINT', arreter);
