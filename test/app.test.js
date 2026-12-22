const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'artemotion-'));
process.env.DATA_DIR = dossier;
const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const { db } = require('../config/database');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const images = () => fs.readdirSync(path.join(dossier, 'uploads')).length;
const carte = async (agent) => (await agent.get('/api/carte').expect(200)).body;
const dernier = (d, type) => d.noeuds.filter((n) => n.type === type).pop();
const theme = (d, nom) => d.noeuds.find((n) => n.type === 'theme' && n.titre === nom);

async function membre(pseudo) {
  const agent = request.agent(app);
  await agent.post('/inscription').type('form').send({ pseudo, motDePasse: 'motdepasse1' }).expect(302);
  return agent;
}

describe('Artemotion', () => {
  let alice; let bob; let admin;
  const visiteur = request(app);

  before(async () => {
    alice = await membre('alice');
    bob = await membre('bob');
    User.create({ pseudo: 'chef', motDePasse: 'motdepasse1', role: 'admin' });
    admin = request.agent(app);
    await admin.post('/connexion').type('form').send({ pseudo: 'chef', motDePasse: 'motdepasse1' }).expect(302);
  });
  after(() => { db.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

  it('affiche les sept thèmes et toutes les pages', async () => {
    const d = await carte(visiteur);
    assert.deepStrictEqual(d.noeuds.filter((n) => n.type === 'theme').map((n) => n.titre),
      ['amour', 'joie', 'corps', 'pieds', 'mains', 'western', 'policier']);
    for (const url of ['/', '/oeuvres', '/posts', '/oeuvres/1', '/oeuvres/1/panneau', '/themes/1/panneau', '/connexion', '/inscription']) {
      await visiteur.get(url).expect(200);
    }
    for (const url of ['/oeuvres/create', '/posts/create', '/comments', '/comments/create']) await alice.get(url).expect(200);
    await visiteur.get('/rien').expect(404);
    await visiteur.get('/oeuvres/999').expect(404);
  });

  it('refuse les visiteurs, les mauvais mots de passe et les autres sites', async () => {
    await visiteur.post('/posts').expect(302).expect('Location', '/connexion');
    await visiteur.post('/api/positions').send({}).expect(401);
    await visiteur.post('/connexion').type('form').send({ pseudo: 'alice', motDePasse: 'non' }).expect(422);
    await alice.post('/deconnexion').set('Origin', 'https://ailleurs.example').expect(403);
  });

  it('gère une œuvre et la relie à ses thèmes', async () => {
    const amour = theme(await carte(alice), 'amour');
    const id = amour.cle.split('-')[1];
    const fiche = { auteur: 'Stendhal', titre: 'De l’amour', edition: 'Mongie', date: '1822', support: 'Livre', themes: id };
    await alice.post('/oeuvres').type('form').send({ ...fiche, themes: [] }).expect(422);
    await alice.post('/oeuvres').type('form').send(fiche).expect(302);
    const o = dernier({ noeuds: (await carte(alice)).noeuds.filter((n) => n.titre === 'De l’amour') }, 'oeuvre');
    assert.deepStrictEqual(o.themes, [amour.cle]);
    const url = `/oeuvres/${o.cle.split('-')[1]}`;
    await bob.post(`${url}/update`).type('form').send(fiche).expect(403);
    await alice.get(`${url}/update`).expect(200);
    await alice.post(`${url}/update`).type('form').send({ ...fiche, date: '1853' }).expect(302);
    await visiteur.get(url).expect(/1853/);
    await bob.post(`${url}/delete`).expect(403);
    await alice.post(`${url}/delete`).expect(302);
    await visiteur.get(url).expect(404);
  });

  it('gère les posts texte, lien et image', async () => {
    await alice.post('/posts').field({ titre: 'T', type: 'lien', url: 'javascript:alert(1)' }).expect(422);
    await alice.post('/posts').field({ titre: 'T', type: 'image' }).attach('image', Buffer.from('<svg onload=alert(1)>'), 'x.png').expect(422);
    await alice.post('/posts').field({ titre: 'T', type: 'image' }).attach('image', Buffer.alloc(6e6), 'x.png').expect(422, /5 Mo/);
    await alice.post('/posts').field({ titre: '<b>Photo</b>', type: 'image' }).attach('image', PNG, 'x.png').expect(302);
    assert.strictEqual(images(), 1);
    const id = dernier(await carte(alice), 'post').cle.split('-')[1];
    await visiteur.get(`/posts/${id}`).expect(200, /&lt;b&gt;Photo/);
    await bob.get(`/posts/${id}/update`).expect(403);
    await alice.get(`/posts/${id}/update`).expect(200);
    await alice.post(`/posts/${id}/update`).field({ titre: 'Lien', type: 'lien', url: 'https://example.org' }).expect(302);
    assert.strictEqual(images(), 0);
    await bob.post(`/posts/${id}/delete`).expect(403);
    await alice.post(`/posts/${id}/delete`).expect(302);
  });

  it('gère, déplace et relie un commentaire', async () => {
    await alice.post('/comments').type('form').send({ texte: '', oeuvre_id: 1 }).expect(422);
    await alice.post('/comments').type('form').send({ texte: 'Superbe', oeuvre_id: 1 }).expect('Location', '/oeuvres/1');
    let d = await carte(alice);
    const c = dernier(d, 'comment');
    const url = `/comments/${c.cle.split('-')[1]}`;
    assert.strictEqual(c.parent, 'oeuvre-1');
    await bob.post(`${url}/update`).type('form').send({ texte: 'non' }).expect(403);
    await bob.post(`${url}/delete`).expect(403);
    await alice.get(`${url}/update`).expect(200);
    await alice.post(`${url}/update`).type('form').send({ texte: 'Sublime' }).expect(302);
    await visiteur.get(`${url}/panneau`).expect(/Sublime/);

    await bob.post('/api/positions').send({ cle: c.cle, x: 5, y: 5 }).expect(403);
    await alice.post('/api/positions').send({ cle: c.cle, x: 'a', y: 5 }).expect(422);
    await alice.post('/api/positions').send({ cle: c.cle, x: 1234, y: -50 }).expect(204);
    assert.strictEqual(dernier(await carte(bob), 'comment').x, 1234);

    // Le sens du tracé n'a pas d'importance ; seul l'auteur du commentaire peut le relier.
    await alice.post('/api/traits').field({ source: 'theme-1', cible: c.cle, type: 'aucun' }).expect(201);
    await alice.post('/api/traits').field({ source: c.cle, cible: 'oeuvre-2', type: 'aucun' }).expect(201);
    await bob.post('/api/traits').field({ source: c.cle, cible: 'theme-2', type: 'aucun' }).expect(403);
    d = await carte(alice);
    assert.strictEqual(d.traits.length, 2);
    await alice.post(`${url}/delete`).expect(302);
    assert.strictEqual((await carte(alice)).traits.length, 0);
  });

  it('relie deux thèmes avec un texte, un lien ou une image', async () => {
    const base = { source: 'theme-1', cible: 'theme-2' };
    await alice.post('/api/traits').field({ ...base, type: 'texte', texte: 'Proches' }).expect(201);
    await alice.post('/api/traits').field({ ...base, type: 'lien', url: 'https://example.org' }).expect(201);
    await alice.post('/api/traits').field({ ...base, type: 'image' }).attach('image', PNG, 'x.png').expect(201);
    await alice.post('/api/traits').field({ ...base, cible: 'theme-1', type: 'aucun' }).expect(422);
    await alice.post('/api/traits').field({ source: 'oeuvre-1', cible: 'oeuvre-2', type: 'aucun' }).expect(422);
    const { traits } = await carte(alice);
    assert.strictEqual(traits.length, 3);
    await bob.delete(`/api/traits/${traits[2].id}`).expect(403);
    await alice.delete(`/api/traits/${traits[2].id}`).expect(204);
    assert.strictEqual(images(), 0);
  });

  it('laisse l’administrateur supprimer post, thème et compte', async () => {
    await bob.get('/admin').expect(403);
    await bob.post('/admin/themes/1/delete').expect(403);
    await bob.post('/admin/users/1/delete').expect(403);
    await admin.get('/admin').expect(200);

    await bob.post('/posts').field({ titre: 'A', type: 'texte', texte: 'a' }).expect(302);
    await admin.post(`/posts/${dernier(await carte(bob), 'post').cle.split('-')[1]}/delete`).expect(302);
    await bob.post('/posts').field({ titre: 'B', type: 'image' }).attach('image', PNG, 'x.png').expect(302);
    const post = dernier(await carte(bob), 'post').cle;
    await bob.post('/api/traits').field({ source: post, cible: 'theme-3', type: 'image' }).attach('image', PNG, 'x.png').expect(201);

    await admin.post('/admin/themes').type('form').send({ nom: 'Rêve' }).expect(302);
    await admin.post('/admin/themes').type('form').send({ nom: 'rêve' }).expect(422);
    await admin.post('/admin/themes/1/delete').expect(302);
    let d = await carte(admin);
    assert.ok(!theme(d, 'amour') && theme(d, 'rêve'));
    assert.strictEqual(d.traits.length, 1);

    await admin.post(`/admin/users/${User.findByPseudo('chef').id}/delete`).expect(422);
    await admin.post(`/admin/users/${User.findByPseudo('bob').id}/delete`).expect(302);
    d = await carte(admin);
    assert.ok(!d.noeuds.some((n) => n.type === 'post'));
    assert.strictEqual(d.traits.length, 0);
    assert.strictEqual(images(), 0);
    await bob.get('/posts/create').expect('Location', '/connexion');
  });
});
